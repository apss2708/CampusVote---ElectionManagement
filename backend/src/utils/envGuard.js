/**
 * Startup environment guard.
 *
 * Historically every secret had a hardcoded fallback
 * ('your-secret-key-change-in-production', 'changeme_secure_password', …),
 * so a deployment that forgot to set an env var silently ran with secrets
 * that anyone can read in this repository. In production the server now
 * refuses to start until the required values are provided explicitly.
 *
 * Development / test behaviour is unchanged: looping fallbacks keep local
 * work friction-free, but they are gated behind NODE_ENV !== 'production'.
 */

const KNOWN_DEFAULT_SECRETS = new Set([
    'your-secret-key-change-in-production',
    'change-me-csrf-secret',
    'change-me',
    'changeme',
    'changeme_secure_password',
    'changeme_mongo_password',
    'ml-internal-secret',
    'secret',
    'dev-only-jwt-secret-do-not-use-in-production',
    'dev-only-csrf-secret-do-not-use-in-production',
]);

const isProduction = (env = process.env) => env.NODE_ENV === 'production';

const present = (env, key) => {
    const value = env[key];
    return typeof value === 'string' && value.trim().length > 0;
};

const usableSecret = (env, key) => present(env, key) && !KNOWN_DEFAULT_SECRETS.has(env[key].trim());

/**
 * Throws (listing variable NAMES only, never values) when a production
 * boot would otherwise fall back to a default secret or credential.
 */
function assertStartupEnv(env = process.env) {
    if (!isProduction(env)) return;

    const missing = [];

    for (const key of ['JWT_SECRET', 'CSRF_SECRET', 'ENCRYPTION_MASTER_KEY', 'AADHAAR_HMAC_KEY']) {
        if (!usableSecret(env, key)) missing.push(key);
    }
    if (!present(env, 'DATABASE_URL') && !usableSecret(env, 'POSTGRES_PASSWORD')) {
        missing.push('DATABASE_URL (or POSTGRES_PASSWORD)');
    }
    if (!present(env, 'MONGODB_URI') && !usableSecret(env, 'MONGODB_PASSWORD')) {
        missing.push('MONGODB_URI (or MONGODB_PASSWORD)');
    }

    if (missing.length) {
        throw new Error(
            `Missing required environment variables in production: ${missing.join(', ')}. ` +
            'Refusing to start with default secrets.'
        );
    }
}

/**
 * Secret value for a subsystem: the real env value when set, a clearly
 * dev-only fallback outside production, and '' in production (the startup
 * guard is expected to have thrown before this matters — signing with an
 * empty secret would fail verification rather than silently succeed).
 */
function secretOrDev(env, key, devFallback) {
    if (present(env, key)) return env[key];
    return isProduction(env) ? '' : devFallback;
}

module.exports = { assertStartupEnv, isProduction, secretOrDev, KNOWN_DEFAULT_SECRETS };
