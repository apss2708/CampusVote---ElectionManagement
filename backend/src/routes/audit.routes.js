const express = require('express');
const AuditLog = require('../models/auditLog.model.js');
const { authenticate, authorize } = require('../middleware/auth.middleware.js');
const router = express.Router();

/**
 * @route   GET /api/v1/audit
 * @desc    Get audit logs with filters
 * @access  Admin only
 */
router.get('/', authenticate, authorize('admin', 'observer'), async (req, res) => {
    try {
        const {
            eventType,
            userId,
            startDate,
            endDate,
            limit = 100,
            offset = 0,
        } = req.query;

        // Build query
        const query = {};

        if (eventType) {
            query.event_type = eventType;
        }

        if (userId) {
            query.user_id = userId;
        }

        if (startDate || endDate) {
            query.timestamp = {};
            if (startDate) query.timestamp.$gte = new Date(startDate);
            if (endDate) query.timestamp.$lte = new Date(endDate);
        }

        // Execute query with pagination (Mongoose)
        const logs = await AuditLog.find(query)
            .sort({ timestamp: -1 })
            .limit(parseInt(limit))
            .skip(parseInt(offset))
            .lean();

        const total = await AuditLog.countDocuments(query);

        res.json({
            success: true,
            logs,
            pagination: {
                total,
                limit: parseInt(limit),
                offset: parseInt(offset),
                hasMore: total > (parseInt(offset) + parseInt(limit)),
            },
        });
    } catch (error) {
        console.error('Error fetching audit logs:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch audit logs',
            error: error.message,
        });
    }
});

/**
 * @route   GET /api/v1/audit/stats
 * @desc    Get audit log statistics
 * @access  Admin only
 */
router.get('/stats', authenticate, authorize('admin'), async (req, res) => {
    try {
        const { startDate, endDate } = req.query;

        const matchStage = {};
        if (startDate || endDate) {
            matchStage.timestamp = {};
            if (startDate) matchStage.timestamp.$gte = new Date(startDate);
            if (endDate) matchStage.timestamp.$lte = new Date(endDate);
        }

        // Aggregate statistics
        const stats = await AuditLog.aggregate([
            ...(Object.keys(matchStage).length > 0 ? [{ $match: matchStage }] : []),
            {
                $group: {
                    _id: '$event_type',
                    count: { $sum: 1 },
                    successCount: {
                        $sum: { $cond: [{ $eq: ['$success', true] }, 1, 0] },
                    },
                    failureCount: {
                        $sum: { $cond: [{ $eq: ['$success', false] }, 1, 0] },
                    },
                },
            },
            {
                $project: {
                    eventType: '$_id',
                    count: 1,
                    successCount: 1,
                    failureCount: 1,
                    successRate: {
                        $multiply: [
                            { $divide: ['$successCount', '$count'] },
                            100,
                        ],
                    },
                },
            },
        ]);

        res.json({
            success: true,
            stats,
        });
    } catch (error) {
        console.error('Error fetching audit stats:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch audit statistics',
            error: error.message,
        });
    }
});

/**
 * @route   GET /api/v1/audit/voter/:voterId
 * @desc    Get audit logs for specific voter
 * @access  Admin only
 */
router.get('/voter/:voterId', authenticate, authorize('admin'), async (req, res) => {
    try {
        const { voterId } = req.params;

        const logs = await AuditLog.find({
            $or: [
                { user_id: voterId },
                { 'metadata.voterId': voterId },
            ],
        })
            .sort({ timestamp: -1 })
            .limit(50)
            .lean();

        res.json({
            success: true,
            voterId,
            logs,
            count: logs.length,
        });
    } catch (error) {
        console.error('Error fetching voter audit logs:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to fetch voter audit logs',
            error: error.message,
        });
    }
});

/**
 * @route   POST /api/v1/audit
 * @desc    Create audit log entry (internal use)
 * @access  Private (system only)
 */
router.post('/', authenticate, authorize('admin'), async (req, res) => {
    try {
        const {
            eventType,
            action,
            success,
            metadata,
            details,
            errorMessage,
        } = req.body;

        // Actor identity is server-derived from the verified token — never
        // caller-supplied (a caller must not be able to attribute audit
        // entries to someone else or fabricate privileged actions).
        const rawDetails = details !== undefined ? details : metadata;
        if (rawDetails !== undefined && JSON.stringify(rawDetails).length > 10000) {
            return res.status(400).json({ success: false, message: 'Audit details too large (max 10000 bytes when serialized)' });
        }
        if (eventType !== undefined && typeof eventType !== 'string') {
            return res.status(400).json({ success: false, message: 'eventType must be a string' });
        }

        // `action` is required by the schema; `status` replaces the legacy
        // boolean `success`. Both legacy and current key names are accepted
        // so older clients keep working.
        const auditLog = await AuditLog.create({
            event_type: eventType,
            action: action || 'AUDIT_LOG_RECORDED',
            user_id: req.user.adminId || req.user.voterId || null,
            admin_id: req.user.adminId || undefined,
            ip_address: req.ip,
            user_agent: req.get('user-agent'),
            status: success === false ? 'failure' : 'success',
            details: rawDetails,
            error_message: errorMessage,
        });

        res.status(201).json({
            success: true,
            message: 'Audit log created',
            logId: auditLog.event_id || auditLog._id,
        });
    } catch (error) {
        console.error('Error creating audit log:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to create audit log',
            error: error.message,
        });
    }
});

/**
 * @route   POST /api/v1/audit/alerts
 * @desc    Receive fraud alert from ML Kafka consumer and broadcast via WebSocket
 * @access  Internal (ML service) — validated by ML_SERVICE_API_KEY header
 */
router.post('/alerts', async (req, res) => {
    // Lightweight internal-only auth — the ML consumer sends a shared secret.
    // No fallback: when ML_SERVICE_API_KEY is unset the endpoint is disabled
    // instead of trusting a key anyone can read in this repository.
    const internalKey = req.headers['x-ml-api-key'];
    const expectedKey = process.env.ML_SERVICE_API_KEY;
    if (!expectedKey) {
        return res.status(503).json({ success: false, message: 'ML alerts endpoint is not configured' });
    }
    if (internalKey !== expectedKey) {
        return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    try {
        const {
            alertType,
            severity,
            voteId,
            voterId,
            terminalId,
            district,
            electionId,
            reason,
            confidence,
            anomalyScore,
            detectedAt,
        } = req.body;

        // Persist as audit log (Mongoose)
        const auditLog = await AuditLog.create({
            event_type: alertType || 'FRAUD_DETECTED',
            action: 'FRAUD_ALERT',
            user_id: voterId || 'ml-service',
            ip_address: req.ip,
            user_agent: 'ml-kafka-consumer',
            status: 'failure',
            details: {
                voteId,
                terminalId,
                district,
                electionId,
                reason,
                confidence,
                anomalyScore,
                detectedAt,
            },
            error_message: reason,
        });

        // Broadcast alert to all connected WebSocket clients (dashboards)
        try {
            const { broadcastMessage } = require('../services/websocket.service.js');
            // Minimized broadcast: no voter/terminal identifiers (the full
            // record stays in the admin-only audit log). Audience is
            // admin/observer per websocket.service audience policy.
            broadcastMessage('FRAUD_ALERT', {
                alertId: auditLog.event_id || auditLog._id,
                severity,
                alertType,
                district,
                electionId,
                reason,
                confidence,
                detectedAt,
            }, undefined, district ? { districtId: district } : undefined);
        } catch (wsErr) {
            console.warn('WebSocket broadcast for alert failed:', wsErr.message);
        }

        res.status(201).json({
            success: true,
            message: 'Alert recorded and broadcasted',
            alertId: auditLog.event_id || auditLog._id,
        });
    } catch (error) {
        console.error('Error recording fraud alert:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to record alert',
            error: error.message,
        });
    }
});

module.exports = router;