const express = require('express');
const { Election, Candidate, Ballot, Student } = require('../models/index.js');
const fabricService = require('../services/fabricService.js');
const { authenticate, authorize } = require('../middleware/auth.middleware.js');
const { resultsLimiter } = require('../middleware/rateLimit.middleware.js');
const { redisClient } = require('../db/index.js');
const logger = require('../utils/logger.js');
const runoffService = require('../services/runoffService.js');

const router = express.Router();

/**
 * Count ballots per candidate straight from ballots.
 *
 * Fabric is the configured source of truth when a network is reachable, but
 * when it is unavailable the previous code left `results` as an empty array,
 * so every candidate reported 0 votes even with ballots recorded in the
 * database. This is the real fallback the comments claimed to have.
 *
 * @returns {Promise<Array<{candidateId: string, voteCount: number}>>}
 */
const tallyFromDatabase = async (electionId) => {
    const rows = await Ballot.findAll({
        attributes: [
            'candidate_id',
            [require('sequelize').fn('COUNT', require('sequelize').col('candidate_id')), 'vote_count'],
        ],
        where: { election_id: electionId },
        group: ['candidate_id'],
        raw: true,
    });

    return rows.map((row) => ({
        candidateId: row.candidate_id,
        voteCount: Number(row.vote_count) || 0,
    }));
};

/**
 * Publication policy: public result counts exist only for COMPLETED
 * elections. Checked BEFORE any cache read or tally access, in every
 * public results handler (preview/export stay role-gated instead).
 */
const isPublished = (election) => Boolean(election) && election.status === 'COMPLETED';

/**
 * Object-level scope for privileged results access (preview/export):
 * SUPER_ADMIN may access any election; other admins/observers only
 * elections they created. Deny by default.
 */
const canAccessElectionResults = (req, election) => {
    if (!election) return false;
    if (req.user?.adminRole === 'SUPER_ADMIN') return true;
    return Boolean(req.user?.adminId) && election.created_by_admin_id === req.user.adminId;
};
const sendElectionAccessDenied = (res) => res.status(403).json({
    success: false,
    error: 'Access denied',
    code: 'INSUFFICIENT_ROLE',
});
const sendNotPublished = (res, election) => res.status(403).json({
    success: false,
    error: 'Results are not yet published',
    code: 'RESULTS_NOT_PUBLISHED',
    electionId: election.election_id,
    electionName: election.name,
    status: String(election.status || '').toLowerCase(),
});

/**
 * GET /api/v1/results/:electionId/preview
 * Preview results before certification (admin/observer only)
 */
router.get('/:electionId/preview', authenticate, authorize('admin', 'observer'), resultsLimiter, async (req, res) => {
    try {
        const { electionId } = req.params;
        const election = await Election.findByPk(electionId, {
            include: [{ model: Candidate, as: 'candidates' }],
        });
        if (!election) {
            return res.status(404).json({ success: false, error: 'Election not found' });
        }
        if (!canAccessElectionResults(req, election)) {
            return sendElectionAccessDenied(res);
        }

        let results = [];
        try {
            results = await fabricService.getResults(electionId);
        } catch (error) {
            logger.warn('Preview results tallying from database (ledger unavailable)', { electionId, error: error.message });
            results = await tallyFromDatabase(electionId);
        }

        const candidatesWithVotes = election.candidates.map((candidate) => {
            const result = results.find((r) => r.candidateId === candidate.candidate_id);
            return {
                candidate_id: candidate.candidate_id,
                full_name: candidate.full_name,
                party_name: candidate.party_name,
                voteCount: result ? result.voteCount : 0,
            };
        }).sort((a, b) => b.voteCount - a.voteCount);

        res.json({
            success: true,
            uncertified: true,
            election: {
                election_id: election.election_id,
                election_name: election.name,
                election_type: election.election_type,
                status: String(election.status || '').toLowerCase(),
            },
            preview: candidatesWithVotes,
        });
    } catch (error) {
        res.status(500).json({ success: false, error: 'Failed to preview results', message: error.message });
    }
});

/**
 * GET /api/v1/results/:electionId
 * Get election results
 * Public endpoint (no auth required for completed elections)
 */
router.get('/:electionId', resultsLimiter, async (req, res) => {
    try {
        const { electionId } = req.params;

        // Publication gate FIRST: state is checked before the cache, so a
        // cached payload can never resurrect counts for an election that
        // is active/cancelled (previously only PENDING was rejected, and
        // the cache was consulted before even that).
        const light = await Election.findByPk(electionId, {
            attributes: ['election_id', 'name', 'status'],
        });
        if (!light) {
            return res.status(404).json({
                success: false,
                error: 'Election not found',
            });
        }
        if (!isPublished(light)) {
            return sendNotPublished(res, light);
        }

        const cacheKey = `results:election:${electionId}`;
        try {
            const cached = await redisClient.get(cacheKey);
            if (cached) {
                return res.json(JSON.parse(cached));
            }
        } catch (cacheErr) {
            console.warn('Results cache read failed:', cacheErr.message);
        }

        const election = await Election.findByPk(electionId, {
            include: [{
                model: Candidate,
                as: 'candidates',
            }],
        });

        // Fetch results from the ledger when reachable, otherwise count the
        // ballots actually recorded in ballots. Leaving this as an
        // empty array on failure reported 0 votes for every candidate.
        let results = [];
        let source = 'ledger';
        try {
            results = await fabricService.getResults(electionId);
        } catch (blockchainError) {
            logger.warn('Ledger results unavailable, tallying from database', {
                electionId,
                error: blockchainError.message,
            });
            results = await tallyFromDatabase(electionId);
            source = 'database';
        }

        // Merge vote counts with candidate data
        const candidatesWithVotes = election.candidates.map(candidate => {
            const result = results.find(r => r.candidateId === candidate.candidate_id);
            return {
                candidate_id: candidate.candidate_id,
                full_name: candidate.full_name,
                party_name: candidate.party_name,
                party_symbol: candidate.party_symbol,
                candidate_photo: candidate.candidate_photo,
                voteCount: result ? result.voteCount : 0,
            };
        });

        // Sort by vote count descending
        candidatesWithVotes.sort((a, b) => b.voteCount - a.voteCount);

        // Calculate winner (if election completed)
        let winner = null;
        if (election.status === 'COMPLETED' && candidatesWithVotes.length > 0) {
            winner = candidatesWithVotes[0];
        }

        // Electorate = the seeded student roll; ballots cast = ballots.
        // Both were previously hardcoded to null, so the public page could
        // never show a turnout figure even when the numbers existed.
        const totalVotesCast = candidatesWithVotes.reduce((sum, c) => sum + (c.voteCount || 0), 0);
        let totalVoters = null;
        try {
            totalVoters = await Student.count();
        } catch (countErr) {
            logger.warn('Electorate count unavailable', { error: countErr.message });
        }
        const turnoutPercentage =
            totalVoters && totalVoters > 0
                ? Number(((totalVotesCast / totalVoters) * 100).toFixed(1))
                : null;

        const payload = {
            success: true,
            source,
            election: {
                election_id: election.election_id,
                election_name: election.name,
                election_type: election.election_type,
                status: String(election.status || '').toLowerCase(),
                start_date: election.start_date,
                end_date: election.end_date,
                runoff_config: election.runoff_config || null,
            },
            results: candidatesWithVotes,
            summary: {
                totalVoters,
                totalVotesCast,
                turnoutPercentage,
                winner: winner ? {
                    name: winner.full_name,
                    party: winner.party_name,
                    votes: winner.voteCount,
                } : null,
            },
        };

        try {
            payload.runoff = await runoffService.calculateRunoff(election);
        } catch (runoffErr) {
            logger.warn('Runoff calculation skipped', { electionId, error: runoffErr.message });
            payload.runoff = { mode: 'single_round', rounds: [], winner: null, eliminated: [] };
        }

        try {
            await redisClient.set(cacheKey, JSON.stringify(payload), { EX: Number(process.env.RESULTS_CACHE_TTL_SEC || 15) });
        } catch (cacheErr) {
            console.warn('Results cache write failed:', cacheErr.message);
        }

        res.json(payload);

    } catch (error) {
        console.error('Get results error:', error.message);
        res.status(500).json({
            success: false,
            error: 'Failed to retrieve results',
            message: error.message,
        });
    }
});

/**
 * GET /api/v1/results/:electionId/district/:districtId
 * Get election results by district
 */
router.get('/:electionId/district/:districtId', resultsLimiter, async (req, res) => {
    try {
        const { electionId, districtId } = req.params;

        // Verify election exists
        const election = await Election.findByPk(electionId);
        if (!election) {
            return res.status(404).json({
                success: false,
                error: 'Election not found',
            });
        }

        if (!isPublished(election)) {
            return sendNotPublished(res, election);
        }

        // Get candidates for this district
        const candidates = await Candidate.findAll({
            where: {
                election_id: electionId,
                district_id: districtId,
            },
        });

        // Fetch district results from blockchain
        let results = [];
        try {
            results = await fabricService.getResultsByDistrict(electionId, districtId);
        } catch (blockchainError) {
            console.error('Blockchain district results error:', blockchainError.message);
        }
        if (!results.length) {
            // Ledger disabled/unavailable: tally from ballots (was silently
            // reporting zeros for every district candidate).
            results = await tallyFromDatabase(electionId);
        }

        // Merge vote counts
        const candidatesWithVotes = candidates.map(candidate => {
            const result = results.find(r => r.candidateId === candidate.candidate_id);
            return {
                candidate_id: candidate.candidate_id,
                full_name: candidate.full_name,
                party_name: candidate.party_name,
                voteCount: result ? result.voteCount : 0,
            };
        });

        candidatesWithVotes.sort((a, b) => b.voteCount - a.voteCount);

        res.json({
            success: true,
            district_id: districtId,
            election_id: electionId,
            results: candidatesWithVotes,
        });

    } catch (error) {
        console.error('Get district results error:', error.message);
        res.status(500).json({
            success: false,
            error: 'Failed to retrieve district results',
            message: error.message,
        });
    }
});

/**
 * GET /api/v1/results/:electionId/runoff
 * Compute multi-round elimination breakdown when configured.
 */
router.get('/:electionId/runoff', resultsLimiter, async (req, res) => {
    try {
        const { electionId } = req.params;
        const election = await Election.findByPk(electionId);
        if (!election) {
            return res.status(404).json({ success: false, error: 'Election not found' });
        }
        if (!isPublished(election)) {
            return sendNotPublished(res, election);
        }

        const runoff = await runoffService.calculateRunoff(election);
        return res.json({
            success: true,
            election_id: election.election_id,
            runoff,
        });
    } catch (error) {
        return res.status(500).json({ success: false, error: 'Failed to compute runoff', message: error.message });
    }
});

/**
 * GET /api/v1/results/:electionId/export
 * Export election results as CSV (authenticated)
 */
router.get('/:electionId/export', authenticate, authorize('admin', 'observer'), resultsLimiter, async (req, res) => {
    try {
        const { electionId } = req.params;

        const election = await Election.findByPk(electionId, {
            include: [{
                model: Candidate,
                as: 'candidates',
            }],
        });

        if (!election) {
            return res.status(404).json({
                success: false,
                error: 'Election not found',
            });
        }
        if (!canAccessElectionResults(req, election)) {
            return sendElectionAccessDenied(res);
        }

        // Fetch results
        let results = [];
        try {
            results = await fabricService.getResults(electionId);
        } catch (blockchainError) {
            console.error('Blockchain results error:', blockchainError.message);
        }

        // Generate CSV
        const csvHeader = 'Candidate ID,Candidate Name,Party,Party Symbol,Vote Count\n';
        const csvRows = election.candidates.map(candidate => {
            const result = results.find(r => r.candidateId === candidate.candidate_id);
            const voteCount = result ? result.voteCount : 0;
            return `${candidate.candidate_id},"${candidate.full_name}","${candidate.party_name}","${candidate.party_symbol}",${voteCount}`;
        }).join('\n');

        const csv = csvHeader + csvRows;

        res.setHeader('Content-Type', 'text/csv');
        res.setHeader('Content-Disposition', `attachment; filename="${election.name}_results_${Date.now()}.csv"`);
        res.send(csv);

    } catch (error) {
        console.error('Export results error:', error.message);
        res.status(500).json({
            success: false,
            error: 'Failed to export results',
            message: error.message,
        });
    }
});

module.exports = router;
