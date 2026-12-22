/**
 * Deep redaction for logs and audit payloads.
 *
 * Any object key whose name looks credential-bearing (password, token,
 * secret, authorization, cookie, aadhaar/aadhar, biometric, api key,
 * otp, pin) has its value replaced before data reaches a log line or
 * the audit collection. Matching is case-insensitive substring, which
 * errs on the side of hiding too much — acceptable for diagnostics.
 */

const REDACTED = '[REDACTED]';
const SENSITIVE_KEY = /password|passwd|secret|token|authorization|cookie|aadhaar|aadhar|biometric|api[_-]?key|otp|\bpin\b/i;
const MAX_DEPTH = 8;

function redactValue(value, depth = 0) {
    if (value === null || value === undefined) return value;
    if (depth > MAX_DEPTH) return REDACTED;
    if (Array.isArray(value)) {
        return value.map((item) => redactValue(item, depth + 1));
    }
    if (value instanceof Date) return value;
    if (typeof value === 'object') {
        const out = {};
        for (const [key, val] of Object.entries(value)) {
            out[key] = SENSITIVE_KEY.test(key) ? REDACTED : redactValue(val, depth + 1);
        }
        return out;
    }
    return value;
}

module.exports = { redactValue, REDACTED, SENSITIVE_KEY };
