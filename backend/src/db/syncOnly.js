/**
 * Schema bootstrap step for production deploys (`npm run db:sync`).
 *
 * Runs the same initialization the server performs at boot
 * (sequelize.sync + column/index upkeep + admin bootstrap + context
 * views) and exits, so migrations can run against a guaranteed-present
 * schema: on a fresh database sync creates the current tables and the
 * versioned migrations become no-ops; on an older database sync is
 * additive-only and the migrations perform the irreversible transforms
 * (see docs/security/migration-runbook.md). Idempotent by design.
 */
// This release step is the one sanctioned schema-sync in production.
process.env.CAMPUSVOTE_FORCE_SYNC = '1';
// Schema work needs PostgreSQL only. Skipping MongoDB/Redis keeps the
// release step usable in pre-deploy environments that provision just
// Postgres first (e.g. the CI migrations job), and a cache/audit outage
// must not block schema migration — the server boot still fails closed
// on those dependencies in production.
process.env.CAMPUSVOTE_SCHEMA_ONLY = '1';
const { initializeDatabases, closeDatabases } = require('./index.js');

(async () => {
    try {
        await initializeDatabases();
        console.log('✅ Schema sync step complete');
    } catch (error) {
        console.error('❌ Schema sync step failed:', error.message);
        process.exitCode = 1;
    } finally {
        await closeDatabases().catch(() => {});
    }
})();
