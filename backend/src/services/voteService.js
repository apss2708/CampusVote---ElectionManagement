/**
 * Vote Casting Service
 * Handles vote submission, blockchain integration, and offline reconciliation
 */

const { Voter, Election, Candidate, Participation, Ballot, VoteNonce, VoteSagaStatus } = require('../models/index.js');
const fabricService = require('./fabricService.js');
const eligibilityService = require('./eligibilityService.js');
const logger = require('../utils/logger.js');
const AuditLog = require('../models/auditLog.model.js');
const crypto = require('crypto');
const { sequelize, redisClient } = require('../db/index.js');
const reconciliationSaga = require('./reconciliationSaga.service.js');
const { voteCastLatencyMs, fabricFallbackTotal } = require('./observability.service.js');
const { getQualifiedTableName } = require('../contexts/context.config.js');

const isTruthy = (value, defaultValue = false) => {
    if (value === undefined || value === null) return defaultValue;
    return ['1', 'true', 'yes', 'on'].includes(String(value).toLowerCase());
};

class VoteService {
    /**
     * Election-state guard, checked before the transaction (fast fail)
     * and again inside it on a locked row (authoritative): an election
     * that closes between the two checks must not accept the ballot.
     */
    assertElectionOpen(election, now = new Date()) {
        if (!['ACTIVE', 'ACTIVE_POLLING'].includes(election.status)) {
            throw new Error(`Election is not accepting votes (status: ${election.status})`);
        }
        if (election.start_date && now < new Date(election.start_date)) {
            throw new Error('Voting has not started yet');
        }
        if (election.end_date && now > new Date(election.end_date)) {
            throw new Error('Voting period has ended');
        }
    }

    /**
     * Cast a vote
     * @param {Object} voteData - Vote information
     * @returns {Promise<Object>} Vote receipt
     */
    async castVote(voteData) {
        const startedAt = Date.now();
        const {
            voterId,
            electionId,
            candidateId,
            districtId,
            terminalId,
            timestamp,
            encryptedVote,
            zkpCommitment,
            nonce,
            ranking,
        } = voteData;

        // Declared outside the try so the catch block below can reference it:
        // it was originally scoped to the try, which made the failure path
        // throw "voteId is not defined" and hid the real error from the client.
        let voteId = null;
        let terminalRef = null;

        try {
            const enforceReplayProtection = isTruthy(process.env.ENFORCE_VOTE_REPLAY_PROTECTION, true);
            const allowedSkewMs = Number(process.env.VOTE_TIMESTAMP_WINDOW_MS || 5 * 60 * 1000);
            const nowMs = Date.now();
            const requestTs = Number(timestamp || nowMs);

            if (Number.isNaN(requestTs)) {
                throw new Error('Invalid vote timestamp');
            }

            if (enforceReplayProtection && Math.abs(nowMs - requestTs) > allowedSkewMs) {
                throw new Error('Vote timestamp outside allowed window');
            }

            const effectiveNonce = nonce || crypto.createHash('sha256')
                .update(`${voterId}:${electionId}:${candidateId}:${requestTs}:${terminalId}`)
                .digest('hex');

            const normalizedRanking = Array.isArray(ranking)
                ? ranking.map((item) => String(item)).filter(Boolean)
                : [];

            if (normalizedRanking.length > 0 && !normalizedRanking.includes(String(candidateId))) {
                throw new Error('Ranking payload must include selected candidateId');
            }

            // 0. Resolve the terminal for operational logging only. The
            // browser ballot sends a friendly alias ("TERM-WEB-001") with no
            // iot_terminals row behind it. Ballots no longer store a terminal
            // at all (it is a correlation signal); participations don't either.
            terminalRef = await this.resolveTerminalRef(terminalId, districtId);

            // 1. Verify election is active
            const election = await Election.findByPk(electionId);

            if (!election) {
                throw new Error('Election not found');
            }

            this.assertElectionOpen(election);

            // 2. Verify candidate exists in this election
            const candidate = await Candidate.findOne({
                where: { candidate_id: candidateId, election_id: electionId }
            });

            if (!candidate) {
                throw new Error('Invalid candidate for this election');
            }

            // 3. No ZKP verification: the previous implementation was a
            // SHA-256 commitment comparison, not a zero-knowledge proof, and
            // requiring it in production made every real vote fail (the
            // frontend never sent a commitment). Commitment/encryptedVote
            // fields are accepted for compatibility and ignored.

            let receiptToken = null;
            let receiptHash = null;
            let blockchainTxId = null;
            let blockchainDeferred = false;
            let sagaStatus = null;

            // 4. Transactional section to avoid check-insert race windows.
            await sequelize.transaction(async (tx) => {
                const voter = await Voter.findByPk(voterId, {
                    transaction: tx,
                    lock: tx.LOCK.UPDATE,
                });

                if (!voter) throw new Error('Voter not found');
                if (voter.status !== 'active') throw new Error('Voter is not active');

                // Authoritative election-state recheck on a locked row:
                // the election may have closed after the pre-transaction
                // check above. Eligibility/admin-scope below use this row.
                const lockedElection = await Election.findByPk(electionId, {
                    transaction: tx,
                    lock: tx.LOCK.UPDATE,
                });
                if (!lockedElection) throw new Error('Election not found');
                this.assertElectionOpen(lockedElection);

                // Enforce admin-scoped election eligibility
                if (voter.admin_id && lockedElection.created_by_admin_id && voter.admin_id !== lockedElection.created_by_admin_id) {
                    throw new Error('Voter is not eligible for this election');
                }

                const eligibility = await eligibilityService.evaluateVoter(voter, lockedElection, {
                    districtId,
                    terminalId,
                });
                if (!eligibility.eligible) {
                    throw new Error(`Voter is not eligible for this election: ${eligibility.reasons.join('; ')}`);
                }

                const existingParticipation = await Participation.findOne({
                    where: { voter_id: voterId, election_id: electionId },
                    transaction: tx,
                    lock: tx.LOCK.UPDATE,
                });
                if (sequelize.getDialect() !== 'sqlite') {
                    const participationsTable = getQualifiedTableName('participations', sequelize.getDialect());
                    await sequelize.query(
                        `
                        SELECT voter_id
                        FROM ${participationsTable}
                        WHERE voter_id = :voterId AND election_id = :electionId
                        FOR UPDATE
                        `,
                        {
                            replacements: { voterId, electionId },
                            transaction: tx,
                        }
                    );
                }
                // Per-election participation is the only duplicate
                // criterion. voters.has_voted is a legacy voter-wide flag
                // (kept updated for display) and must NOT block voting in
                // a different election.
                if (existingParticipation) {
                    throw new Error('Voter has already voted in this election');
                }

                // Optional pre-flight ledger check (double-spend protection).
                // Fail CLOSED on an explicit "already voted" answer; only an
                // actual service error (unavailable/timeout) falls through
                // to the database participation check below. The previous
                // shape threw inside the try, so the catch swallowed the
                // double-vote rejection and continued — fail open.
                if (fabricService.isEnabled()) {
                    let chainStatus = null;
                    try {
                        chainStatus = await fabricService.checkVoterStatus(voterId, electionId);
                    } catch (chainCheckErr) {
                        logger.warn('Blockchain pre-check unavailable:', { error: chainCheckErr.message });
                    }
                    if (chainStatus?.hasVoted || chainStatus?.voted) {
                        throw new Error('DOUBLE_VOTE_ATTEMPT: voter already voted in this election (ledger record)');
                    }
                }

                if (enforceReplayProtection) {
                    const existingNonce = await VoteNonce.findOne({
                        where: { voter_id: voterId, election_id: electionId, nonce: effectiveNonce },
                        transaction: tx,
                        lock: tx.LOCK.UPDATE,
                    });
                    if (existingNonce) {
                        throw new Error('Replay detected: nonce already used');
                    }

                    await VoteNonce.create({
                        voter_id: voterId,
                        election_id: electionId,
                        nonce: effectiveNonce,
                        used_at: new Date(requestTs),
                    }, { transaction: tx });
                }

                // Participation and ballot are written atomically (same
                // transaction, same commit) but share no identifier: the
                // participation knows the voter, the ballot knows only the
                // election/choice/date. Neither references the other.
                const participation = await Participation.create({
                    voter_id: voterId,
                    election_id: electionId,
                    participated_at: new Date(requestTs),
                }, { transaction: tx });

                voteId = crypto.randomUUID(); // becomes ballots.ballot_id
                sagaStatus = await VoteSagaStatus.create({
                    ballot_id: voteId,
                    election_id: electionId,
                    current_state: 'PENDING',
                    state_updated_at: new Date(),
                }, { transaction: tx });

                // Receipt: a 256-bit random token shown once to the voter.
                // Only its SHA-256 is stored (on the ballot), so the stored
                // hash cannot be brute-forced back to a voter/choice pair
                // (the previous hash was derived from voter+choice+time).
                receiptToken = crypto.randomBytes(32).toString('hex');
                receiptHash = crypto.createHash('sha256').update(receiptToken).digest('hex');

                const castDate = new Date(requestTs).toISOString().slice(0, 10);
                if (fabricService.isEnabled()) {
                try {
                    // Unlinkable anchor ONLY: ballot id + election + receipt
                    // hash + day. No voter, candidate, terminal or precise
                    // timestamp ever reaches the ledger (see fabricService).
                    const blockchainTx = await fabricService.submitVote({
                        ballotId: voteId,
                        electionId,
                        receiptHash,
                        castDate,
                    });
                    blockchainTxId = blockchainTx?.txId || blockchainTx || null;
                    await sagaStatus.update({
                        current_state: 'BLOCKCHAIN_OK',
                        last_error: null,
                        state_updated_at: new Date(),
                    }, { transaction: tx });
                } catch (fabricErr) {
                    logger.warn('Blockchain unavailable, falling back to DB-only vote:', { error: fabricErr.message });
                    blockchainTxId = null;
                    blockchainDeferred = true;
                    fabricFallbackTotal.inc();
                    await sagaStatus.update({
                        current_state: 'PENDING',
                        last_error: `BLOCKCHAIN_DEFERRED:${fabricErr.message}`,
                        state_updated_at: new Date(),
                    }, { transaction: tx });
                }
                }

                const ballot = await Ballot.create({
                    ballot_id: voteId,
                    election_id: electionId,
                    candidate_id: candidateId,
                    receipt_hash: receiptHash,
                    cast_date: castDate,
                    ranking_payload: normalizedRanking.length > 0 ? normalizedRanking : null,
                }, { transaction: tx });

                await voter.update({ has_voted: true }, { transaction: tx });
                if (!blockchainDeferred) {
                    await sagaStatus.update({
                        current_state: 'SQL_OK',
                        last_error: null,
                        state_updated_at: new Date(),
                    }, { transaction: tx });
                }

                if (blockchainDeferred) {
                    // Retry payload is the same unlinkable anchor — never
                    // voter/candidate/participation identifiers (the
                    // previous payload re-linked them in outbox_events).
                    const outbox = await reconciliationSaga.enqueueVoteSync({
                        ballotId: ballot.ballot_id,
                        electionId,
                        receiptHash,
                        castDate,
                    }, tx);
                    await sagaStatus.update({
                        outbox_event_id: outbox.event_id,
                        state_updated_at: new Date(),
                    }, { transaction: tx });
                }
            });

            // 5. Post-commit blockchain consistency check (best-effort, only
            // when the ledger integration is explicitly enabled)
            if (fabricService.isEnabled()) {
            try {
                const chainStatusAfter = await fabricService.checkVoterStatus(voterId, electionId);
                if (chainStatusAfter && !(chainStatusAfter.hasVoted || chainStatusAfter.voted)) {
                    logger.warn('Possible chain/db mismatch after vote commit', { voterId, electionId, blockchainTxId });
                }
            } catch (error) {
                logger.warn('Blockchain post-check unavailable:', { error: error.message });
            }
            }

            // 6. Generate receipt (token is shown to the voter only here)
            const receipt = this.generateReceipt({
                voteId,
                electionId,
                timestamp: requestTs,
                verificationHash: receiptToken,
            });

            // 7. Async: fire telemetry + broadcast (non-fatal). These are
            // deliberately NOT awaited: the ballot is already committed,
            // and a slow/unavailable Kafka must not add seconds to the
            // voter's receipt latency (measured locally at ~1.8s mean
            // cast latency before this change). Aggregate telemetry only:
            // no voter id, ballot id, choice or nonce in the same payload
            // (that combination is a join key).
            try {
                const { publishTelemetry } = require('./kafkaProducer.js');
                publishTelemetry('election-telemetry', 'VOTE_CAST', {
                    electionId,
                    district: districtId,
                    timestamp: requestTs,
                }).catch((error) => logger.warn('Kafka telemetry publish skipped', { error: error.message }));
            } catch (error) {
                logger.warn('Kafka telemetry publish skipped', { error: error.message });
            }

            try {
                const { publishPartitionedIoTBroadcast } = require('./kafkaProducer.js');
                publishPartitionedIoTBroadcast({
                    electionId,
                    districtId,
                    messageType: 'IOT_VOTE_EVENT',
                    data: {
                        voteId,
                        terminalId,
                        timestamp: requestTs,
                    },
                }).catch((error) => logger.warn('Kafka IoT broadcast skipped', { error: error.message }));
            } catch (error) {
                logger.warn('Kafka IoT broadcast skipped', { error: error.message });
            }

            try {
                const { broadcastMessage } = require('./websocket.service.js');
                // No candidate or precise timing in live events (admin/observer audience only).
                broadcastMessage('VOTE_CAST', { electionId, castDate: new Date(requestTs).toISOString().slice(0, 10) });
            } catch (error) {
                logger.warn('WebSocket broadcast skipped', { error: error.message });
            }

            // Invalidate cached results for this election
            try {
                const electionCacheKey = `results:election:${electionId}`;
                await redisClient.del(electionCacheKey);
            } catch (cacheErr) {
                logger.warn('Failed to invalidate results cache', { error: cacheErr.message });
            }

            // 8. Audit log (MongoDB)
            try {
                await AuditLog.create({
                    event_type: 'VOTE_CAST',
                    action: 'CAST_VOTE',
                    user_id: voterId,
                    election_id: electionId,
                    terminal_id: terminalRef,
                    status: 'success',
                    // Participation audit only. Ballot identifiers, receipts
                    // and nonces must NOT be recorded under the voter id,
                    // or this log becomes the voter<->ballot join table.
                    details: {
                        participation_recorded: true,
                    },
                });
            } catch (auditErr) {
                logger.warn('Failed to write vote cast audit log', { error: auditErr.message });
            }
            try {
                if (!blockchainDeferred) {
                    await VoteSagaStatus.update(
                        { current_state: 'NOTIFIED', last_error: null, state_updated_at: new Date() },
                        { where: { ballot_id: voteId } }
                    );
                }
            } catch (sagaErr) {
                logger.warn('Failed to mark vote saga as NOTIFIED', { error: sagaErr.message });
            }

            voteCastLatencyMs.observe(Date.now() - startedAt);

            return {
                success: true,
                voteId,
                receipt,
            };

        } catch (error) {
            if (error.name === 'SequelizeUniqueConstraintError') {
                error.message = 'Voter has already voted in this election';
            }
            logger.error('Error casting vote:', { error: error.message });
            voteCastLatencyMs.observe(Date.now() - startedAt);

            // Log failed attempt
            try {
                await AuditLog.create({
                    event_type: 'VOTE_CAST_FAILED',
                    action: 'CAST_VOTE',
                    user_id: voterId,
                    election_id: electionId,
                    terminal_id: terminalRef || terminalId || null,
                    status: 'failure',
                    error_message: error.message,
                    details: { election_id: electionId, terminal_id: terminalRef || terminalId || null, error: error.message },
                });
            } catch (auditErr) {
                logger.warn('Failed to write vote cast failure audit log', { error: auditErr.message });
            }

            if (error.message && /insert|constraint|sequelize|sql/i.test(error.message)) {
                await reconciliationSaga.enqueueDeadLetter({
                    sourceEventId: null,
                    eventType: 'SQL_RECORD_FAILED',
                    payload: {
                        voterId,
                        electionId,
                        districtId,
                        terminalId,
                        nonce,
                        timestamp,
                    },
                    errorMessage: error.message,
                });
            }
            // (Saga FAILED marking removed: the saga row is created inside
            // the transaction that may have rolled back, so there is no
            // participation-keyed row to update on this path.)

            throw error;
        }
    }

    /**
     * Map a caller-supplied terminal identifier onto a row in iot_terminals.
     *
     * Physical kiosks register themselves and send their UUID. The browser
     * ballot sends an alias such as "TERM-WEB-001"; rather than rejecting the
     * vote, the alias is registered once as a web terminal for the district
     * (stable id derived from alias + district) and that UUID is returned.
     *
     * @param {string} terminalId UUID or alias from the request
     * @param {string} districtId district the ballot belongs to
     * @returns {Promise<string>} terminal_id UUID
     */
    async resolveTerminalRef(terminalId, districtId) {
        const raw = String(terminalId || '').trim();
        if (!raw) throw new Error('terminalId is required');

        const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

        if (UUID_RE.test(raw)) {
            const [rows] = await sequelize.query(
                'SELECT terminal_id FROM iot_terminals WHERE terminal_id = :id LIMIT 1',
                { replacements: { id: raw } },
            );
            if (rows.length) return rows[0].terminal_id;
        }

        // 17 chars, matching the mac_address column width.
        const macAddress = 'CV' + crypto.createHash('sha256')
            .update(`${raw}|${districtId || ''}`)
            .digest('hex')
            .slice(0, 15);

        const now = new Date();
        const generatedId = crypto.randomUUID();

        await sequelize.query(
            `INSERT INTO iot_terminals
                (terminal_id, mac_address, district_id, location, status, firmware_version, last_heartbeat, registered_at, created_at, updated_at)
             VALUES
                (:id, :mac, :district, 'Web ballot', 'ACTIVE', 'web', :now, :now, :now, :now)
             ON CONFLICT (mac_address) DO UPDATE SET
                last_heartbeat = EXCLUDED.last_heartbeat,
                updated_at = EXCLUDED.updated_at`,
            {
                replacements: {
                    id: generatedId,
                    mac: macAddress,
                    district: districtId || null,
                    now,
                },
            },
        );

        const [resolved] = await sequelize.query(
            'SELECT terminal_id FROM iot_terminals WHERE mac_address = :mac LIMIT 1',
            { replacements: { mac: macAddress } },
        );
        if (!resolved.length) throw new Error('Unable to register voting terminal');
        return resolved[0].terminal_id;
    }

    /**
     * Reconcile offline votes
     */
    async reconcileOfflineVotes(offlineVotes) {
        const results = { success: [], failed: [], duplicates: [] };

        for (const vote of offlineVotes) {
            try {
                const existing = await Participation.findOne({
                    where: { voter_id: vote.voterId, election_id: vote.electionId }
                });

                if (existing) {
                    results.duplicates.push({ voteId: vote.voteId, reason: 'Vote already processed' });
                    continue;
                }

                const result = await this.castVote(vote);
                results.success.push({ voteId: vote.voteId });

            } catch (error) {
                results.failed.push({ voteId: vote.voteId, reason: error.message });
            }
        }

        return results;
    }

    /**
     * Generate vote receipt
     */
    generateReceipt(voteInfo) {
        const { voteId, electionId, timestamp, verificationHash } = voteInfo;

        const receiptId = verificationHash
            ? verificationHash.toUpperCase()
            : crypto.createHash('sha256').update(voteId + timestamp.toString()).digest('hex').toUpperCase();

        return {
            receiptId,
            receiptShortId: receiptId.slice(0, 12),
            voteId,
            electionId,
            timestamp,
            qrCode: `RECEIPT|${receiptId}|${voteId}|${electionId}|${timestamp}`
        };
    }

    /**
     * Verify a vote receipt against the stored ballot hash.
     *
     * The voter presents the 64-char receipt token issued at cast time;
     * only its SHA-256 is stored (ballots.receipt_hash). The response
     * confirms recording and identifies the ballot by its random
     * ballot_id — it contains no voter, no choice, no terminal and no
     * precise timestamp, so verification cannot leak how anyone voted.
     */
    async verifyReceipt(receiptId) {
        try {
            const normalized = String(receiptId || '').toLowerCase();
            if (!/^[a-f0-9]{64}$/.test(normalized)) {
                return { verified: false, error: 'Invalid receipt format. Full 64-char hash required.' };
            }

            const receiptHash = crypto.createHash('sha256').update(normalized).digest('hex');
            // Legacy fallback: ballots backfilled by the 20261223 migration
            // carry their pre-migration verification_hash (the former
            // receipt id itself) in receipt_hash.
            const ballot = await Ballot.findOne({ where: { receipt_hash: receiptHash } })
                || await Ballot.findOne({ where: { receipt_hash: normalized } });
            if (!ballot) {
                return { verified: false, error: 'Receipt not found' };
            }

            return {
                verified: true,
                vote: {
                    ballotId: ballot.ballot_id,
                    electionId: ballot.election_id,
                    castDate: ballot.cast_date,
                },
            };
        } catch (error) {
            logger.error('Error verifying receipt:', { error: error.message });
            return { verified: false, error: error.message };
        }
    }
}

module.exports = new VoteService();
