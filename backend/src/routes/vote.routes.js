const express = require('express');
const crypto = require('crypto');
const fabricService = require('../services/fabricService.js');
const { Voter, Participation, Ballot, Election } = require('../models/index.js');
const { voteLimiter, resultsLimiter, verifyLimiter } = require('../middleware/rateLimit.middleware.js');
const { authenticate, authorize } = require('../middleware/auth.middleware.js');
const { validateVoteCast, handleValidationErrors } = require('../middleware/validation.middleware.js');
const logger = require('../utils/logger.js');
const { publishTelemetry } = require('../services/kafkaProducer.js');
const { broadcastMessage } = require('../services/websocket.service.js');
const { redisClient } = require('../db/index.js');
const AuditLog = require('../models/auditLog.model.js');

const router = express.Router();

const voteContextService = require('../contexts/vote/vote-context.service.js');

/**
 * POST /api/v1/votes/sos
 * Emergency/SOS from terminal UI (voter or admin authenticated)
 */
router.post('/sos', authenticate, async (req, res) => {
    try {
        const {
            terminalId = 'TERM-WEB-001',
            electionId = null,
            districtId = null,
            reason = 'HELP_REQUEST',
            message = 'Voter requested assistance',
        } = req.body || {};

        const payload = {
            terminalId,
            electionId,
            districtId,
            reason,
            message,
            raisedBy: req.user?.voterId || req.user?.adminId || 'unknown',
            timestamp: new Date().toISOString(),
        };

        try {
            // Broadcast copy excludes raisedBy (voter identity); the full
            // payload is retained in the admin-only audit record below.
            const { raisedBy, ...broadcastPayload } = payload;
            // District-scoped when known: responders in other districts
            // (and other tenants' admins) do not receive the alert.
            broadcastMessage('SOS_ALERT', broadcastPayload, undefined,
                payload.districtId ? { districtId: payload.districtId } : undefined);
        } catch (error) {
            logger.warn('Failed to broadcast SOS alert over WebSocket', { error: error.message });
        }

        logger.warn('SOS_ALERT_RAISED', payload);
        try {
            await AuditLog.create({
                event_type: 'SOS_ALERT',
                action: 'SOS_TRIGGERED',
                user_id: String(payload.raisedBy),
                terminal_id: String(payload.terminalId),
                election_id: payload.electionId ? String(payload.electionId) : undefined,
                details: payload,
                status: 'pending',
            });
        } catch (error) {
            logger.warn('Failed to persist SOS alert audit record', { error: error.message });
        }
        return res.status(201).json({ success: true, message: 'SOS alert sent', alert: payload });
    } catch (error) {
        return res.status(500).json({ success: false, error: 'Failed to send SOS alert', message: error.message });
    }
});

/**
 * POST /api/v1/votes/cast
 * Cast a vote
 */
router.post('/cast', authenticate, authorize('voter'), voteLimiter, validateVoteCast, handleValidationErrors, async (req, res) => {
    // The voter identity comes from the verified token, never the body.
    // A mismatched body voterId is an explicit rejection rather than a
    // silent override, so clients/verifier tooling notice the contract.
    const voterId = req.user?.voterId;
    if (!voterId) {
        return res.status(401).json({ error: 'Authentication required', code: 'MISSING_TOKEN' });
    }
    if (req.body?.voterId && req.body.voterId !== voterId) {
        return res.status(403).json({
            error: 'voterId in body does not match authenticated voter',
            code: 'VOTER_MISMATCH',
        });
    }

    logger.info('VOTE_CAST_REQUEST', {
        electionId: req.body.electionId,
        terminalId: req.body.terminalId,
    });

    try {
        const {
            electionId,
            candidateId,
            district,
            terminalId,
            zkpCommitment,
            encryptedVote,
            nonce,
            timestamp,
            ranking
        } = req.body;

        // Validate required fields (voterId is supplied by the token above)
        if (!electionId || !candidateId || !district || !terminalId) {
            return res.status(400).json({
                error: 'Missing required fields',
                required: ['electionId', 'candidateId', 'district', 'terminalId'],
            });
        }

        // Use VoteService for the full business logic (ZKP, Encryption, Fabric, SQL, Kafka)
        const result = await voteContextService.castVote({
            voterId,
            electionId,
            candidateId,
            districtId: district,
            terminalId,
            zkpCommitment,
            encryptedVote,
            nonce,
            timestamp: timestamp || Date.now(),
            ranking: Array.isArray(ranking) ? ranking : null,
        });

        res.status(201).json({
            success: true,
            message: 'Vote cast successfully',
            voteId: result.voteId,
            receipt: result.receipt,
        });

    } catch (error) {
        logger.error('Vote casting error:', error.message);

        const status = error.message.includes('already voted') ? 409 : 500;
        res.status(status).json({
            error: 'Vote casting failed',
            message: error.message,
        });
    }
});

/**
 * GET /api/v1/votes/status/:voterId/:electionId
 * Check voter status
 */
router.get('/status/:voterId/:electionId', authenticate, async (req, res) => {
    try {
        const { voterId, electionId } = req.params;

        // Participation status is personal data: voters may only query
        // themselves; admins may query anyone within their scope.
        const isSelf = req.user?.role === 'voter' && req.user?.voterId === voterId;
        const isAdmin = req.user?.role === 'admin';
        if (!isSelf && !isAdmin) {
            return res.status(403).json({ error: 'Access denied', code: 'INSUFFICIENT_ROLE' });
        }

        // Non-SUPER_ADMIN admins can only see participation for voters
        // in their own district.
        let targetVoter = null;
        if (isAdmin && req.user?.adminRole !== 'SUPER_ADMIN') {
            targetVoter = await Voter.findByPk(voterId);
            if (!targetVoter || targetVoter.district_id !== req.user?.districtId) {
                return res.status(403).json({ error: 'Access denied', code: 'INSUFFICIENT_ROLE' });
            }
        }

        // Check database
        const voter = await Voter.findByPk(voterId);
        if (!voter) {
            return res.status(404).json({
                error: 'Voter not found',
            });
        }

        const participation = await Participation.findOne({
            where: { voter_id: voterId, election_id: electionId },
        });

        // Check blockchain
        let blockchainStatus;
        try {
            blockchainStatus = await fabricService.checkVoterStatus(voterId, electionId);
        } catch (error) {
            // Voter might not be registered on blockchain yet
            blockchainStatus = null;
        }

        res.json({
            voterId,
            electionId,
            hasVoted: !!participation, // per-election; voter.has_voted is voter-wide legacy
            participation: participation ? {
                participatedAt: participation.participated_at,
            } : null,
            blockchainStatus,
        });

    } catch (error) {
        console.error('Status check error:', error.message);
        res.status(500).json({
            error: 'Failed to check status',
            message: error.message,
        });
    }
});

/**
 * GET /api/v1/votes/results/:electionId
 * Get election results
 */
router.get('/results/:electionId', resultsLimiter, async (req, res) => {
    try {
        const { electionId } = req.params;

        // Same publication policy as /results/:id, enforced before cache.
        const light = await Election.findByPk(electionId, {
            attributes: ['election_id', 'name', 'status'],
        });
        if (!light) {
            return res.status(404).json({ success: false, error: 'Election not found' });
        }
        if (light.status !== 'COMPLETED') {
            return res.status(403).json({
                success: false,
                error: 'Results are not yet published',
                code: 'RESULTS_NOT_PUBLISHED',
                electionId: light.election_id,
                electionName: light.name,
                status: String(light.status || '').toLowerCase(),
            });
        }
        // Distinct from the /api/v1/results/:id key: the two endpoints return
        // different payload shapes, so sharing a key served one the other's body.
        const cacheKey = `results:votes:${electionId}`;

        try {
            const cached = await redisClient.get(cacheKey);
            if (cached) {
                return res.json(JSON.parse(cached));
            }
        } catch (cacheErr) {
            logger.warn('Vote results cache read failed', { error: cacheErr.message });
        }

        // Ledger when reachable, otherwise tally the ballots actually
        // recorded. This call was previously unguarded, so an unavailable
        // Fabric network turned a public results request into a 500.
        let results = [];
        try {
            results = await fabricService.getResults(electionId);
        } catch (ledgerErr) {
            logger.warn('Vote results ledger unavailable, tallying from database', {
                electionId,
                error: ledgerErr.message,
            });
            const rows = await Ballot.findAll({
                attributes: [
                    'candidate_id',
                    [require('sequelize').fn('COUNT', require('sequelize').col('candidate_id')), 'vote_count'],
                ],
                where: { election_id: electionId },
                group: ['candidate_id'],
                raw: true,
            });
            results = rows.map((r) => ({ candidateId: r.candidate_id, voteCount: Number(r.vote_count) || 0 }));
        }

        // Get election details from database
        const election = await Election.findByPk(electionId);

        const totalVotesCast = await Ballot.count({ where: { election_id: electionId } });

        const payload = {
            election: election ? {
                id: election.election_id,
                name: election.name,
                type: election.election_type,
                status: String(election.status || '').toLowerCase(),
                totalVotesCast,
            } : null,
            blockchainResults: results,
            timestamp: new Date().toISOString(),
        };

        try {
            await redisClient.set(cacheKey, JSON.stringify(payload), { EX: Number(process.env.RESULTS_CACHE_TTL_SEC || 15) });
        } catch (cacheErr) {
            logger.warn('Vote results cache write failed', { error: cacheErr.message });
        }

        res.json(payload);

    } catch (error) {
        console.error('Results retrieval error:', error.message);
        res.status(500).json({
            error: 'Failed to get results',
            message: error.message,
        });
    }
});

/**
 * GET /api/v1/votes/verify/:receiptId
 * Verify a vote receipt against the stored ballot record
 */
router.get('/verify/:receiptId', verifyLimiter, async (req, res) => {
    try {
        const { receiptId } = req.params;

        const result = await voteContextService.verifyReceipt(receiptId);

        if (!result.verified) {
            return res.status(404).json({
                success: false,
                verified: false,
                error: result.error || 'Receipt not found.',
            });
        }

        res.json({
            success: true,
            ...result,
        });

    } catch (error) {
        console.error('Verification error:', error.message);
        res.status(500).json({
            success: false,
            verified: false,
            error: 'Verification failed. Please try again.',
        });
    }
});

/**
 * GET /api/v1/votes/:voteId
 * Get specific vote details (for verification)
 */
router.get('/:voteId', authenticate, authorize('admin', 'observer'), async (req, res) => {
    try {
        const { voteId } = req.params;

        const vote = await fabricService.getVoteById(voteId);

        res.json({
            vote,
            timestamp: new Date().toISOString(),
        });

    } catch (error) {
        console.error('Vote retrieval error:', error.message);
        res.status(404).json({
            error: 'Vote not found',
            message: error.message,
        });
    }
});

module.exports = router;
