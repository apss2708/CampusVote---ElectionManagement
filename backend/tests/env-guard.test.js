/**
 * Startup secret guard: production must fail fast instead of silently
 * falling back to known default secrets.
 */
const { assertStartupEnv } = require('../src/utils/envGuard');

const prodBase = {
    NODE_ENV: 'production',
    JWT_SECRET: 'prod-jwt-secret-value',
    CSRF_SECRET: 'prod-csrf-secret-value',
    ENCRYPTION_MASTER_KEY: 'prod-encryption-key-value',
    AADHAAR_HMAC_KEY: 'prod-aadhaar-hmac-key-value',
    DATABASE_URL: 'postgresql://user:pass@host/db',
    MONGODB_URI: 'mongodb+srv://user:pass@host/db',
};

describe('assertStartupEnv', () => {
    it('passes in production when all required secrets are set', () => {
        expect(() => assertStartupEnv({ ...prodBase })).not.toThrow();
    });

    it('throws in production when a required secret is missing', () => {
        const env = { ...prodBase };
        delete env.JWT_SECRET;
        expect(() => assertStartupEnv(env)).toThrow(/JWT_SECRET/);
    });

    it('throws in production when a known default secret value is used', () => {
        expect(() => assertStartupEnv({ ...prodBase, CSRF_SECRET: 'change-me-csrf-secret' }))
            .toThrow(/CSRF_SECRET/);
        expect(() => assertStartupEnv({ ...prodBase, JWT_SECRET: 'your-secret-key-change-in-production' }))
            .toThrow(/JWT_SECRET/);
    });

    it('requires database credentials in production (no changeme defaults)', () => {
        const env = { ...prodBase };
        delete env.DATABASE_URL;
        expect(() => assertStartupEnv(env)).toThrow(/POSTGRES_PASSWORD|DATABASE_URL/);

        const env2 = { ...prodBase };
        delete env2.MONGODB_URI;
        expect(() => assertStartupEnv(env2)).toThrow(/MONGODB_URI|MONGODB_PASSWORD/);
    });

    it('does not throw outside production (local dev / tests keep working)', () => {
        expect(() => assertStartupEnv({ NODE_ENV: 'development' })).not.toThrow();
        expect(() => assertStartupEnv({ NODE_ENV: 'test' })).not.toThrow();
        expect(() => assertStartupEnv({})).not.toThrow();
    });

    it('error message never leaks secret values', () => {
        const env = { ...prodBase, JWT_SECRET: undefined };
        try {
            assertStartupEnv(env);
            throw new Error('should have thrown');
        } catch (err) {
            expect(err.message).not.toContain('prod-csrf-secret-value');
        }
    });
});
