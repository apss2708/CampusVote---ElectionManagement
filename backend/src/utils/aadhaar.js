/**
 * Aadhaar identifiers must never be stored (or logged) in raw form.
 * These helpers derive a keyed HMAC used for exact-match lookups, so
 * login-by-Aadhaar still works while a database leak does not reveal
 * anyone's Aadhaar number (and cannot be brute-forced across the
 * 12-digit space without the key).
 */
const crypto = require('crypto');
const { secretOrDev, isProduction } = require('./envGuard.js');

function aadhaarHmacKey() {
    if (isProduction() && !process.env.AADHAAR_HMAC_KEY) {
        // assertStartupEnv() normally throws at boot first; this keeps any
        // other entry point from silently hashing with a known key.
        throw new Error('AADHAAR_HMAC_KEY is required in production');
    }
    return secretOrDev(process.env, 'AADHAAR_HMAC_KEY', 'dev-only-aadhaar-hmac-key-do-not-use-in-production');
}

const normalize = (value) => String(value ?? '').replace(/\s/g, '');

/** 12-digit normalized Aadhaar, or null when the input is not one. */
function normalizeAadhaar(value) {
    const raw = normalize(value);
    return /^\d{12}$/.test(raw) ? raw : null;
}

/** Keyed HMAC-SHA256 (hex) of a normalized Aadhaar; null when invalid. */
function hashAadhaar(value, key = aadhaarHmacKey()) {
    const raw = normalizeAadhaar(value);
    if (!raw) return null;
    return crypto.createHmac('sha256', key).update(raw).digest('hex');
}

module.exports = { normalizeAadhaar, hashAadhaar, aadhaarHmacKey };
