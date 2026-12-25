const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const { secretOrDev, isProduction } = require('../utils/envGuard.js');
const { getCookieToken } = require('../utils/sessionCookie.js');

if (isProduction() && !process.env.CSRF_SECRET) {
    throw new Error('CSRF_SECRET is required in production');
}
const csrfSecret = secretOrDev(process.env, 'CSRF_SECRET', 'dev-only-csrf-secret-do-not-use-in-production');
// Kept in sync with auth.middleware.js (same envGuard dev fallback).
const jwtSecret = secretOrDev(process.env, 'JWT_SECRET', 'dev-only-jwt-secret-do-not-use-in-production');

const makeCsrfToken = (user) => {
    const subject = user?.voterId || user?.adminId || user?.username || 'anonymous';
    const identity = `${subject}:${user?.role || ''}:${user?.adminRole || ''}`;
    return crypto.createHmac('sha256', csrfSecret).update(identity).digest('hex');
};

const csrfEnforced = () =>
    ['1', 'true', 'yes', 'on'].includes(String(process.env.ENFORCE_CSRF || (process.env.NODE_ENV === 'production')).toLowerCase());

const timingSafeEqualStr = (a, b) => {
    const ba = Buffer.from(String(a));
    const bb = Buffer.from(String(b));
    return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
};

const isBearerClient = (req) => /^Bearer\s+/i.test(req.headers.authorization || '');

const deny = (res) => res.status(403).json({
    success: false,
    error: 'CSRF validation failed',
    code: 'CSRF_VALIDATION_FAILED',
});

/**
 * Per-route CSRF check (back-compat layer). Policy: enforced for
 * cookie-authenticated requests in production (or ENFORCE_CSRF);
 * bearer-token clients are exempt by design (they are not ambient-
 * credential browser sessions), as are safe methods.
 */
const csrfProtection = (req, res, next) => {
    if (!csrfEnforced()) return next();
    if (isBearerClient(req)) return next();
    if (!req.user) return next();
    const token = req.headers['x-csrf-token'];
    if (!token || !timingSafeEqualStr(token, makeCsrfToken(req.user))) {
        return deny(res);
    }
    return next();
};

// Pre-auth endpoints: no session exists yet to abuse. Login CSRF (forcing
// a victim into the attacker's account) is mitigated by the authenticated
// response setting fresh cookies for the credentials just presented; the
// refresh endpoint is itself protected by the rotating-token reuse logic.
const CSRF_EXEMPT_PATHS = new Set([
    '/api/v1/auth/login-email',
    '/api/v1/auth/login-aadhaar',
    '/api/v1/auth/admin/login',
    '/api/v1/auth/refresh',
    '/api/v1/auth/signup-voter',
    // Explicit non-browser bearer exchange: sets no cookies, so there is
    // no ambient credential to abuse; Origin validation still applies
    // at the route (preAuthBrowserGuard).
    '/api/v1/auth/token-exchange',
// '/api/v1/auth/register-voter' — retired; no exemption
]);

const trustedOrigins = () => {
    const configured = (process.env.CORS_ORIGIN || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    return configured.length > 0 ? configured : [
        'http://localhost:3000', 'http://localhost:3001', 'http://localhost:3002',
        'http://127.0.0.1:3000', 'http://127.0.0.1:3001', 'http://127.0.0.1:3002',
    ];
};

const isTrustedOrigin = (origin) => {
    if (!origin) return false;
    if (trustedOrigins().includes(origin)) return true;
    // Local development convenience only; never in production.
    if (!isProduction() && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return true;
    return false;
};

/**
 * Login-CSRF / credential-endpoint guard for pre-auth routes that SET
 * cookies (login, signup, refresh) or mint tokens (token-exchange).
 * Browsers always send Origin on POSTs; non-browser clients send none
 * and are allowed through (they hold no ambient victim session to ride).
 * A present-but-untrusted Origin, or Fetch Metadata claiming a
 * cross-site request with no trusted Origin, is denied. Non-JSON
 * bodies (classic form-encoded login CSRF) are denied too.
 */
const preAuthBrowserGuard = (req, res, next) => {
    const contentType = String(req.headers['content-type'] || '');
    if (contentType && !contentType.includes('application/json')) {
        return res.status(415).json({
            success: false,
            error: 'Content-Type must be application/json',
            code: 'UNSUPPORTED_MEDIA_TYPE',
        });
    }
    const origin = req.headers.origin;
    const fetchSite = String(req.headers['sec-fetch-site'] || '').toLowerCase();
    if (origin && !isTrustedOrigin(origin)) {
        return res.status(403).json({
            success: false,
            error: 'Origin not allowed',
            code: 'ORIGIN_NOT_ALLOWED',
        });
    }
    if (fetchSite === 'cross-site' && origin && !isTrustedOrigin(origin)) {
        return res.status(403).json({
            success: false,
            error: 'Cross-site credential request denied',
            code: 'ORIGIN_NOT_ALLOWED',
        });
    }
    if (fetchSite === 'cross-site' && !origin) {
        return res.status(403).json({
            success: false,
            error: 'Cross-site credential request denied',
            code: 'ORIGIN_NOT_ALLOWED',
        });
    }
    return next();
};

/**
 * Central guard for cookie-authenticated unsafe requests, independent of
 * role (voter/admin/supervisor alike). Bearer clients pass through;
 * requests without an auth cookie pass through to authenticate/exempt
 * handlers. Mounted at /api/v1 before the routers.
 */
const csrfCookieGuard = (req, res, next) => {
    if (!csrfEnforced()) return next();
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    const path = (req.originalUrl || '').split('?')[0];
    if (CSRF_EXEMPT_PATHS.has(path)) return next();
    if (isBearerClient(req)) return next();

    const cookieToken = getCookieToken(req);
    if (!cookieToken) return next();

    let user;
    try {
        user = jwt.verify(cookieToken, jwtSecret, {
            issuer: 'campusvote-api',
            audience: 'campusvote-client',
        });
    } catch {
        return next(); // authenticate will reject with its own 401
    }
    const provided = req.headers['x-csrf-token'];
    if (!provided || !timingSafeEqualStr(provided, makeCsrfToken(user))) {
        return deny(res);
    }
    return next();
};

module.exports = {
    csrfProtection,
    csrfCookieGuard,
    makeCsrfToken,
    CSRF_EXEMPT_PATHS,
    preAuthBrowserGuard,
    isTrustedOrigin,
};
