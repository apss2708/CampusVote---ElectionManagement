// Runs before any test-file module loads (Jest setupFiles): pin the
// environment and give each Jest worker its own SQLite file so parallel
// suites cannot race on one shared database file.
const os = require('os');
const path = require('path');

process.env.NODE_ENV = 'test';
process.env.USE_SQLITE = 'true';
process.env.SQLITE_STORAGE = path.join(
    os.tmpdir(),
    `campusvote-test-${process.env.JEST_WORKER_ID || '1'}.sqlite`,
);
// Self-contained test secrets (CI may override with its own values).
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-only-jwt-secret';
process.env.CSRF_SECRET = process.env.CSRF_SECRET || 'test-only-csrf-secret';
process.env.ENCRYPTION_MASTER_KEY = process.env.ENCRYPTION_MASTER_KEY || 'test-only-encryption-key';
process.env.AADHAAR_HMAC_KEY = process.env.AADHAAR_HMAC_KEY || 'test-only-aadhaar-hmac-key';
