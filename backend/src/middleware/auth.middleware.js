const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '24h';

// Security warning if using default secret in non-dev environments
if (JWT_SECRET === 'your-secret-key-change-in-production' && process.env.NODE_ENV !== 'development') {
    console.warn('⚠️  SECURITY WARNING: Using default JWT_SECRET in production! Set JWT_SECRET environment variable.');
}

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
        // Get token from header
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith('Bearer ')) {
            return res.status(401).json({
                error: 'Authentication required',
                message: 'No token provided',
                code: 'MISSING_TOKEN',
            });
        }

        const token = authHeader.substring(7); // Remove 'Bearer ' prefix

        // Check if token is revoked
        if (exports.isTokenRevoked(token)) {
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
            return res.status(401).json({
                error: 'Token expired',
                message: 'Please login again',
                code: 'TOKEN_EXPIRED',
            });
        }

        if (error.name === 'JsonWebTokenError') {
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
