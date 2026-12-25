const { WebSocketServer } = require('ws');
const logger = require('../utils/logger.js');
const { verifyToken, isTokenRevoked } = require('../middleware/auth.middleware.js');

let wss;

// Roles permitted to receive real-time telemetry (observer desk, voter
// status pushes, SOS alerts). Anything else — including a missing or
// malformed token — is refused at upgrade time.
const WS_ALLOWED_ROLES = new Set(['admin', 'observer', 'voter', 'supervisor', 'auditor']);

const tokenFromRequest = (req) => {
    const header = req.headers.authorization;
    if (typeof header === 'string' && header.startsWith('Bearer ')) {
        return header.slice(7);
    }
    try {
        const url = new URL(req.url, 'http://localhost');
        const queryToken = url.searchParams.get('token');
        if (queryToken) return queryToken;
    } catch { /* fall through to cookie check */ }
    const cookie = req.headers.cookie;
    if (typeof cookie === 'string') {
        for (const part of cookie.split(';')) {
            const [name, ...rest] = part.trim().split('=');
            if (name === 'auth_token') return decodeURIComponent(rest.join('='));
        }
    }
    return null;
};

const initWebSocketServer = (server) => {
    wss = new WebSocketServer({
        server,
        path: '/ws',
        verifyClient: (info, cb) => {
            const token = tokenFromRequest(info.req);
            if (!token) {
                return cb(false, 401, 'Authentication required');
            }
            // Revocation is DB-backed (async); resolve then decide.
            isTokenRevoked(token).then((revoked) => {
            if (revoked) {
                return cb(false, 401, 'Authentication required');
            }
            try {
                const payload = verifyToken(token);
                if (!WS_ALLOWED_ROLES.has(payload.role)) {
                    return cb(false, 403, 'Insufficient role');
                }
                info.req.user = payload;
                return cb(true);
            } catch {
                return cb(false, 401, 'Invalid token');
            }
            }).catch(() => cb(false, 401, 'Authentication required'));
        },
    });

    wss.on('connection', (ws, req) => {
        // Identity attached by verifyClient at upgrade; used for audience routing.
        ws.cvUser = req.user || null;
        logger.info('New WebSocket connection established', { ip: req.socket.remoteAddress });
        
        // Send initial connection success message
        ws.send(JSON.stringify({
            type: 'CONNECTION_SUCCESS',
            message: 'Connected to CampusVote WebSocket Server'
        }));

        // Send initial heartbeat
        ws.isAlive = true;
        ws.on('pong', () => { ws.isAlive = true; });

        ws.on('error', (error) => {
            logger.error('WebSocket connection error', { error: error.message });
        });

        ws.on('close', () => {
            logger.info('WebSocket connection closed');
        });
    });

    // Heartbeat ping every 30 seconds to keep connections alive
    const heartbeatInterval = setInterval(() => {
        wss.clients.forEach((ws) => {
            if (!ws.isAlive) {
                return ws.terminate();
            }
            ws.isAlive = false;
            ws.ping();
        });
    }, 30000);

    wss.on('close', () => {
        clearInterval(heartbeatInterval);
    });

    console.log(`\n📡 WebSocket Server initialized alongside HTTP server`);
    return wss;
};

/**
 * Audience policy per event type. Operational events never reach voter
 * clients; student-record events are admin-only. Default: admin+observer.
 */
const audienceForType = (type) => {
    if (type === 'SOS_ALERT') return ['admin', 'observer', 'supervisor'];
    if (type.startsWith('STUDENT_') || type.startsWith('STUDENTS_')) return ['admin'];
    return ['admin', 'observer'];
};

/**
 * Tenant scope check for a connected client. SUPER_ADMIN sees all.
 * When scope.adminId is set, only that admin (or SUPER_ADMIN) receives;
 * when scope.districtId is set, only clients whose token carries that
 * district (or SUPER_ADMIN) receive. No scope = role audience only
 * (used for minimized, non-personal events like VOTE_CAST counts).
 */
const isClientInScope = (user, scope) => {
    if (!scope) return true;
    if (!user) return false;
    if (user.adminRole === 'SUPER_ADMIN') return true;
    if (scope.adminId && user.adminId !== scope.adminId) return false;
    if (scope.districtId && user.districtId !== scope.districtId) return false;
    return true;
};

/**
 * Broadcasts a message to connected clients in the event's audience
 * AND tenant scope.
 * @param {string} type - Event type (e.g., 'VOTE_CAST', 'FRAUD_ALERT')
 * @param {Object} payload - Data payload to send (allowlisted DTOs only)
 * @param {string[]} [audienceRoles] - override audience (defaults per type)
 * @param {{adminId?: string, districtId?: string}} [scope] - tenant scope
 */
const broadcastMessage = (type, payload, audienceRoles, scope) => {
    if (!wss) {
        logger.warn('WebSocket server not initialized; cannot broadcast message');
        return;
    }
    const audience = audienceRoles || audienceForType(type);

    const message = JSON.stringify({
        type,
        timestamp: new Date().toISOString(),
        payload
    });

    let clientCount = 0;
    wss.clients.forEach((client) => {
        if (client.readyState === 1 && audience.includes(client.cvUser?.role) && isClientInScope(client.cvUser, scope)) { // 1 = OPEN
            client.send(message);
            clientCount++;
        }
    });

    logger.info('WebSocket broadcast sent', { type, clientsMessaged: clientCount, audience });
};

/**
 * Broadcasts updated vote tally for an election
 * @param {string} electionId - The election identifier
 * @param {Object} tally - { candidateId: voteCount, ... }
 */
const broadcastVoteTally = (electionId, tally) => {
    broadcastMessage('VOTE_TALLY', { electionId, tally });
};

/**
 * Broadcasts a new blockchain block event
 * @param {Object} blockData - { blockNumber, hash, timestamp, transactionCount }
 */
const broadcastBlockEvent = (blockData) => {
    broadcastMessage('BLOCK_MINED', blockData);
};

/**
 * Broadcasts a fraud/anomaly alert
 * @param {Object} alert - { type, severity, message, department, terminalId }
 */
const broadcastAlert = (alert) => {
    broadcastMessage('FRAUD_ALERT', alert);
};

/**
 * Broadcasts a single vote cast event
 * @param {Object} voteData - { electionId, candidateId, department, terminalId }
 */
const broadcastVoteCast = (voteData) => {
    broadcastMessage('VOTE_CAST', voteData);
};

module.exports = {
    initWebSocketServer,
    audienceForType,
    broadcastMessage,
    broadcastVoteTally,
    broadcastBlockEvent,
    broadcastAlert,
    broadcastVoteCast,
    isClientInScope,
};
