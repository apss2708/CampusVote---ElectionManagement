const jwt = require('jsonwebtoken');
const { secretOrDev, isProduction } = require('../utils/envGuard.js');
const { getCookieToken, clearAuthCookies } = require('../utils/sessionCookie.js');

// Fail fast in production: assertStartupEnv() in server.js normally throws
// first; this throw covers any other entry point that imports the middleware
// directly (scripts, tests). Dev/test keep a clearly-marked local fallback.
if (isProduction() && !process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET is required in production');
}
const JWT_SECRET = secretOrDev(process.env, 'JWT_SECRET', 'dev-only-jwt-secret-do-not-use-in-production');
// Short-lived access tokens; sessions are kept alive by rotating
// refresh tokens (see services/refreshToken.service.js).
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '15m';

// Persistent (DB-backed) token revocation: survives restarts and works
// across instances. Keyed by SHA-256(token); raw JWTs are never stored.
// Refresh rotation lives in services/refreshToken.service.js (hashed,
// single-use, family reuse detection); access tokens are short-lived.
const crypto = require('crypto');
const { Op } = require('sequelize');

const hashToken = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');

exports.revokeToken = async (token) => {
    if (!token) return;
    const { RevokedToken } = require('../models/index.js');
    let expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    try {
        const decoded = jwt.decode(token);
        if (decoded && Number.isFinite(decoded.exp)) {
            expiresAt = new Date(decoded.exp * 1000);
        }
    } catch { /* keep default expiry */ }
    await RevokedToken.upsert(
        { token_hash: hashToken(token), expires_at: expiresAt },
        { conflictFields: ['token_hash'] }
    );
    // Opportunistic cleanup of expired rows.
    await RevokedToken.destroy({ where: { expires_at: { [Op.lt]: new Date() } } }).catch(() => {});
};

exports.isTokenRevoked = async (token) => {
    if (!token) return true;
    try {
        const { RevokedToken } = require('../models/index.js');
        const row = await RevokedToken.findByPk(hashToken(token));
        if (!row) return false;
        if (row.expires_at && new Date(row.expires_at) < new Date()) return false;
        return true;
    } catch {
        // Fail closed: if revocation state cannot be checked, treat the
        // token as revoked rather than resurrecting logged-out sessions.
        return true;
    }
};

/**
 * Authentication middleware - Verify JWT token
 */
exports.authenticate = async (req, res, next) => {
    try {
        // Bearer header (API clients/tests) or HttpOnly session cookie
        // (browser). Cookie clearing on dead-token failures below ensures
        // a stale cookie cannot cause a permanent 401 loop in browsers.
        const authHeader = req.headers.authorization;
        const token = (authHeader && authHeader.startsWith('Bearer '))
            ? authHeader.substring(7)
            : getCookieToken(req);

        if (!token) {
            return res.status(401).json({
                error: 'Authentication required',
                message: 'No token provided',
                code: 'MISSING_TOKEN',
            });
        }

        // Check if token is revoked
        if (await exports.isTokenRevoked(token)) {
            clearAuthCookies(res);
            return res.status(401).json({
                error: 'Token revoked',
                message: 'Please login again',
                code: 'TOKEN_REVOKED',
            });
        }

        // Verify token (same issuer/audience contract as verifyToken and
        // tokens minted by generateToken — a token minted for another
        // service/audience must never authenticate here).
        const decoded = jwt.verify(token, JWT_SECRET, {
            issuer: 'campusvote-api',
            audience: 'campusvote-client',
        });

        // Attach user info to request
        req.user = decoded;
        req.token = token;

        next();
    } catch (error) {
        if (error.name === 'TokenExpiredError') {
            clearAuthCookies(res);
            return res.status(401).json({
                error: 'Token expired',
                message: 'Please login again',
                code: 'TOKEN_EXPIRED',
            });
        }

        if (error.name === 'JsonWebTokenError') {
            clearAuthCookies(res);
            return res.status(401).json({
                error: 'Invalid token',
                message: 'Authentication failed',
                code: 'INVALID_TOKEN',
            });
        }

        return res.status(500).json({
            error: 'Authentication error',
            message: 'Internal authentication error',
            code: 'AUTH_ERROR',
        });
    }
};

/**
 * Role-based authorization middleware
 */
exports.authorize = (...allowedRoles) => {
    return (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({
                error: 'Authentication required',
                code: 'MISSING_TOKEN',
            });
        }

        const normalizedRoles = allowedRoles.flat();
        const hasRole = normalizedRoles.includes(req.user.role);

        if (!hasRole) {
            return res.status(403).json({
                error: 'Access denied',
                message: `Required roles: ${normalizedRoles.join(', ')}`,
                code: 'INSUFFICIENT_ROLE',
            });
        }

        next();
    };
};

/**
 * Generate JWT token
 */
exports.generateToken = (payload) => {
    // jti is load-bearing: without it, two logins for the same subject in
    // the same second mint byte-identical tokens, so revoking one (logout)
    // silently revokes the other session too.
    return jwt.sign({ ...payload, jti: payload.jti || crypto.randomUUID() }, JWT_SECRET, {
        expiresIn: JWT_EXPIRES_IN,
        issuer: 'campusvote-api',
        audience: 'campusvote-client',
    });
};

/**
 * Verify JWT token
 */
exports.verifyToken = (token) => {
    try {
        return jwt.verify(token, JWT_SECRET, {
            issuer: 'campusvote-api',
            audience: 'campusvote-client',
        });
    } catch (error) {
        throw new Error('Invalid or expired token');
    }
};

/**
 * Verify a manually-presented token exactly like `authenticate` does:
 * signature + issuer/audience/expiry AND DB-backed revocation.
 * Manual consumers (GET /auth/verify, admin-register elevation check)
 * must use this — plain verifyToken would still accept a logged-out
 * (revoked) SUPER_ADMIN token. Fail-closed on revocation-store errors
 * (isTokenRevoked already returns true on error).
 */
exports.verifyTokenWithRevocation = async (token) => {
    if (await exports.isTokenRevoked(token)) {
        throw new Error('Token revoked');
    }
    return exports.verifyToken(token);
};
