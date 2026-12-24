const express = require('express');
const { Op } = require('sequelize');
const crypto = require('crypto');
const { Voter, Participation, Election } = require('../models/index.js');
const { sequelize } = require('../db/index.js');
const { authenticate, authorize } = require('../middleware/auth.middleware.js');
const AuditLog = require('../models/auditLog.model.js');
const { hashAadhaar } = require('../utils/aadhaar.js');


const router = express.Router();
// Response shaping: credential material never leaves the server in a
// voter payload (password hash / Aadhaar HMAC stripped at serialization).
const publicVoter = (row) => {
    const obj = row && typeof row.toJSON === 'function' ? row.toJSON() : { ...row };
    delete obj.password;
    delete obj.aadhar_hash;
    return obj;
};

const getAdminScope = (req) => {
    if (req.user?.adminRole === 'SUPER_ADMIN') return {};
    if (req.user?.adminId) return { admin_id: req.user.adminId };
    return {};
};

/**
 * @route   GET /api/v1/voters
 * @desc    Get all voters (paginated)
 * @access  Admin only
 */
router.get('/', authenticate, authorize('admin'), async (req, res) => {
    try {
        const {
            status,
            districtId,
            limit = 50,
            offset = 0,
            search,
        } = req.query;

        const where = { ...getAdminScope(req) };

        if (status) {
            where.status = status;
        }

        if (districtId) {
            where.district_id = districtId;
        }

        if (search) {
            // Aadhaar numbers are stored as keyed HMACs, so a substring
            // search is impossible (by design — it would leak through
            // timing/oracle behaviour). A full 12-digit term matches by hash.
            const aadhaarHash = hashAadhaar(search);
            where[Op.or] = [
                ...(aadhaarHash ? [{ aadhar_hash: aadhaarHash }] : []),
                { email: { [Op.like]: `%${search}%` } },
            ];
        }

        const voters = await Voter.findAll({
            where,
            limit: parseInt(limit),
            offset: parseInt(offset),
            order: [['created_at', 'DESC']],
        });

        const total = await Voter.count({ where });

        res.json({
            success: true,
            voters: voters.map(publicVoter),
            pagination: {
                total,
                limit: parseInt(limit),
                offset: parseInt(offset),
            },
        });
    } catch (error) {
        console.error('Error fetching voters:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch voters',
            error: error.message,
        });
    }
});

/**
 * @route   GET /api/v1/voters/:voterId
 * @desc    Get voter details
 * @access  Admin or self
 */
router.get('/:voterId', authenticate, async (req, res) => {
    try {
        // :voterId is a UUID column; a non-UUID path segment made Postgres
        // throw a cast error and this handler answered 500 instead of 404.
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(req.params.voterId || ''))) {
            return res.status(404).json({ success: false, error: 'Voter not found' });
        }

        const { voterId } = req.params;

        // Check authorization (admin or self)
        if (req.user.role !== 'admin' && req.user.voterId !== voterId) {
            return res.status(403).json({
                success: false,
                message: 'Access denied',
            });
        }

        const voter = await Voter.findOne({
            where: req.user.role === 'admin'
                ? { voter_id: voterId, ...getAdminScope(req) }
                : { voter_id: voterId },
        });

        if (!voter) {
            return res.status(404).json({
                success: false,
                message: 'Voter not found',
            });
        }

        const voterData = publicVoter(voter);

        res.json({
            success: true,
            voter: voterData,
        });
    } catch (error) {
        console.error('Error fetching voter:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch voter details',
            error: error.message,
        });
    }
});

/**
 * @route   PUT /api/v1/voters/:voterId
 * @desc    Update voter details
 * @access  Admin only
 */
router.put('/:voterId', authenticate, authorize('admin'), async (req, res) => {
    try {
        const { voterId } = req.params;
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(voterId || ''))) {
            return res.status(404).json({ success: false, error: 'Voter not found' });
        }
        const {
            email,
            phoneNumber,
            districtId,
            status,
        } = req.body;

        const voter = await Voter.findOne({ where: { voter_id: voterId, ...getAdminScope(req) } });

        if (!voter) {
            return res.status(404).json({
                success: false,
                message: 'Voter not found',
            });
        }

        // Update allowed fields
        if (email) voter.email = email;
        if (phoneNumber) voter.phone_number = phoneNumber;
        if (districtId) voter.district_id = districtId;
        if (status) voter.status = status;

        await voter.save();

        // Log the update (best-effort: an audit-store outage must not
        // fail the already-saved update; consistent with other audit sites)
        try {
            await AuditLog.create({
                event_type: 'VOTER_UPDATE',
                action: 'UPDATE_VOTER',
                user_id: req.user.adminId || req.user.voterId,
                ip_address: req.ip,
                user_agent: req.get('user-agent'),
                status: 'success',
                details: {
                    voterId,
                    updatedFields: Object.keys(req.body),
                },
            });
        } catch (auditErr) {
            console.warn('Voter update audit write failed:', auditErr.message);
        }

        res.json({
            success: true,
            message: 'Voter updated successfully',
            voter: publicVoter(voter),
        });
    } catch (error) {
        console.error('Error updating voter:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to update voter',
            error: error.message,
        });
    }
});

/**
 * @route   GET /api/v1/voters/:voterId/voting-history
 * @desc    Get voter's voting history
 * @access  Admin or self
 */
router.get('/:voterId/voting-history', authenticate, async (req, res) => {
    try {
        const { voterId } = req.params;
        if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(voterId || ''))) {
            return res.status(404).json({ success: false, error: 'Voter not found' });
        }

        // Check authorization
        if (req.user.role !== 'admin' && req.user.voterId !== voterId) {
            return res.status(403).json({
                success: false,
                message: 'Access denied',
            });
        }

        // Participation history only — by construction it cannot
        // contain (or be joined to) ballot choices.
        const votingHistory = await Participation.findAll({
            where: { voter_id: voterId },
            include: [{
                model: Election,
                attributes: ['election_id', 'name', 'election_type', 'start_date', 'end_date'],
            }],
            order: [['participated_at', 'DESC']],
        });

        res.json({
            success: true,
            voterId,
            votingHistory,
            count: votingHistory.length,
        });
    } catch (error) {
        console.error('Error fetching voting history:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch voting history',
            error: error.message,
        });
    }
});

/**
 * @route   GET /api/v1/voters/stats/summary
 * @desc    Get voter statistics
 * @access  Admin only
 */
router.get('/stats/summary', authenticate, authorize('admin'), async (req, res) => {
    try {
        const scope = getAdminScope(req);
        const totalVoters = await Voter.count({ where: scope });
        const activeVoters = await Voter.count({ where: { ...scope, status: 'active' } });
        const blockedVoters = await Voter.count({ where: { ...scope, status: 'suspended' } });

        // Voters by district
        const votersByDistrict = await Voter.findAll({
            attributes: [
                'district_id',
                [sequelize.fn('COUNT', sequelize.col('voter_id')), 'count'],
            ],
            where: scope,
            group: ['district_id'],
        });

        res.json({
            success: true,
            stats: {
                total: totalVoters,
                active: activeVoters,
                blocked: blockedVoters,
                byDistrict: votersByDistrict,
            },
        });
    } catch (error) {
        console.error('Error fetching voter stats:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch voter statistics',
            error: error.message,
        });
    }
});

module.exports = router;
