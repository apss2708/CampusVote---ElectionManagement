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
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '24h';

// In-memory token revocation list (in production, use Redis)
const revokedTokens = new Set();

/**
 * Revoke a JWT token (logout)
 */
exports.revokeToken = (token) => {
    revokedTokens.add(token);
};

/**
 * Check if a token is revoked
 */
exports.isTokenRevoked = (token) => {
    return revokedTokens.has(token);
};

/**
 * Authentication middleware - Verify JWT token
 */
exports.authenticate = (req, res, next) => {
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
        if (exports.isTokenRevoked(token)) {
            clearAuthCookies(res);
            return res.status(401).json({
                error: 'Token revoked',
                message: 'Please login again',
                code: 'TOKEN_REVOKED',
            });
        }

        // Verify token
        const decoded = jwt.verify(token, JWT_SECRET);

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
    return jwt.sign(payload, JWT_SECRET, {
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
