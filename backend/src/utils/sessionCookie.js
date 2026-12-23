/**
 * Session cookie helpers.
 *
 * The JWT lives in an HttpOnly cookie (`auth_token`) so browser JavaScript
 * (and therefore any XSS) cannot read or exfiltrate it. The CSRF token is
 * a separate, readable cookie (`csrf_token`) that the frontend echoes in
 * the X-CSRF-Token header (double-submit pattern, value also HMAC-bound
 * to the admin identity server-side).
 *
 * Production serves the API and SPA from different sites (Render/Vercel),
 * so cookies need SameSite=None + Secure there; local development is
 * same-site and uses Lax.
 */

const AUTH_COOKIE = 'auth_token';
const CSRF_COOKIE = 'csrf_token';
const REFRESH_COOKIE = 'refresh_token';
const REFRESH_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

const isProduction = () => process.env.NODE_ENV === 'production';

function baseOptions() {
    return {
        path: '/',
        sameSite: isProduction() ? 'none' : 'lax',
        secure: isProduction(),
        maxAge: 24 * 60 * 60 * 1000,
    };
}

function setAuthCookie(res, token) {
    res.cookie(AUTH_COOKIE, token, { ...baseOptions(), httpOnly: true });
}

function setCsrfCookie(res, value) {
    res.cookie(CSRF_COOKIE, value, { ...baseOptions(), httpOnly: false });
}

// Refresh cookie is scoped to the auth endpoints so it is not sent with
// ordinary API calls; browsers still send it to /api/v1/auth/refresh.
function refreshCookieOptions() {
    return { ...baseOptions(), httpOnly: true, path: '/api/v1/auth', maxAge: REFRESH_MAX_AGE_MS };
}

function setRefreshCookie(res, token) {
    res.cookie(REFRESH_COOKIE, token, refreshCookieOptions());
}

function clearAuthCookies(res) {
    res.clearCookie(AUTH_COOKIE, { ...baseOptions(), httpOnly: true });
    res.clearCookie(CSRF_COOKIE, { ...baseOptions(), httpOnly: false });
    res.clearCookie(REFRESH_COOKIE, refreshCookieOptions());
}

function parseCookies(req) {
    const header = req?.headers?.cookie;
    const out = {};
    if (typeof header !== 'string') return out;
    for (const part of header.split(';')) {
        const idx = part.indexOf('=');
        if (idx < 1) continue;
        const name = part.slice(0, idx).trim();
        const value = part.slice(idx + 1).trim();
        try { out[name] = decodeURIComponent(value); } catch { out[name] = value; }
    }
    return out;
}

function getCookieToken(req) {
    return parseCookies(req)[AUTH_COOKIE] || null;
}

function getRefreshToken(req) {
    return parseCookies(req)[REFRESH_COOKIE] || null;
}

module.exports = { AUTH_COOKIE, CSRF_COOKIE, REFRESH_COOKIE, setAuthCookie, setCsrfCookie, setRefreshCookie, clearAuthCookies, parseCookies, getCookieToken, getRefreshToken };
