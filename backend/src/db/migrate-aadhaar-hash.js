/**
 * One-off data migration: replace voters.aadhar_number (plaintext) with
 * voters.aadhar_hash (keyed HMAC-SHA256, see utils/aadhaar.js).
 *
 * Idempotent: safe to re-run. Requires AADHAAR_HMAC_KEY in the
 * environment (the same key the server will use afterwards — losing or
 * rotating it invalidates Aadhaar login lookups; email/roll login is
 * unaffected).
 *
 * Usage:
 *   AADHAAR_HMAC_KEY=... node src/db/migrate-aadhaar-hash.js
 * (local .env is loaded automatically)
 */
require('dotenv').config({ path: require('path').resolve(__dirname, '../../.env') });

const { Pool } = require('pg');
const { hashAadhaar, aadhaarHmacKey } = require('../utils/aadhaar.js');

const pool = new Pool(
    process.env.DATABASE_URL
        ? {
            connectionString: process.env.DATABASE_URL,
            ssl: { rejectUnauthorized: false },
            max: 5,
        }
        : {
            host: process.env.POSTGRES_HOST || 'localhost',
            port: process.env.POSTGRES_PORT || 5432,
            database: process.env.POSTGRES_DB || 'election_db',
            user: process.env.POSTGRES_USER || 'election_admin',
            password: process.env.POSTGRES_PASSWORD || 'changeme_secure_password',
            max: 5,
        }
);

async function columnExists(client, column) {
    const { rows } = await client.query(
        "SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='voters' AND column_name=$1 LIMIT 1",
        [column]
    );
    return rows.length > 0;
}

async function main() {
    // Fails loudly in production when the key is missing.
    aadhaarHmacKey();

    const client = await pool.connect();
    try {
        await client.query('BEGIN');

        const hasNumber = await columnExists(client, 'aadhar_number');
        const hasHash = await columnExists(client, 'aadhar_hash');

        if (hasNumber) {
            // Bounded-context views over voters depend on every column;
            // drop them (the app recreates them on boot) so the plaintext
            // column can be dropped.
            await client.query(`
                DO $$
                DECLARE r record;
                BEGIN
                    FOR r IN
                        SELECT schemaname, viewname FROM pg_views
                        WHERE schemaname NOT IN ('public', 'pg_catalog', 'information_schema')
                    LOOP
                        EXECUTE format('DROP VIEW IF EXISTS %I.%I CASCADE', r.schemaname, r.viewname);
                    END LOOP;
                END $$;
            `);
        }

        if (!hasHash) {
            await client.query('ALTER TABLE voters ADD COLUMN aadhar_hash VARCHAR(64)');
            console.log('Added voters.aadhar_hash');
        }

        if (hasNumber) {
            const { rows } = await client.query('SELECT voter_id, aadhar_number FROM voters WHERE aadhar_number IS NOT NULL');
            let updated = 0;
            for (const row of rows) {
                const hash = hashAadhaar(row.aadhar_number);
                if (hash) {
                    await client.query('UPDATE voters SET aadhar_hash = $1 WHERE voter_id = $2', [hash, row.voter_id]);
                    updated += 1;
                }
            }
            await client.query('ALTER TABLE voters DROP COLUMN aadhar_number');
            console.log(`Backfilled ${updated} aadhar_hash values; dropped aadhar_number`);
        } else {
            console.log('aadhar_number already absent — nothing to backfill');
        }

        await client.query(
            'CREATE UNIQUE INDEX IF NOT EXISTS voters_aadhar_hash_unique_idx ON voters (aadhar_hash)'
        );

        await client.query('COMMIT');
        console.log('✅ Aadhaar HMAC migration complete');
    } catch (error) {
        await client.query('ROLLBACK');
        console.error('❌ Aadhaar HMAC migration failed and was rolled back:', error.message);
        process.exitCode = 1;
    } finally {
        client.release();
        await pool.end();
    }
}

main();
