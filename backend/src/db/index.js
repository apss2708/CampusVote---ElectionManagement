const { Sequelize } = require('sequelize');
const pg = require('pg');
const mongoose = require('mongoose');
const { createClient } = require('redis');
const dotenv = require('dotenv');

dotenv.config({ path: require('path').resolve(__dirname, '../../.env') });

// PostgreSQL Connection — supports both DATABASE_URL (Neon/Supabase) and individual env vars
const DATABASE_URL = process.env.DATABASE_URL || null;

let sequelizeOptions = {
    dialect: 'postgres',
    dialectModule: pg,
    logging: process.env.NODE_ENV === 'development' ? console.log : false,
    pool: {
        max: 10,
        min: 0,
        acquire: 30000,
        idle: 10000,
    },
    define: {
        timestamps: true,
        underscored: true,
        freezeTableName: true,
    },
};

// Neon and other cloud Postgres providers require SSL. NOTE: `require: true`
// inside the ssl object breaks pg when combined with a connection URL, and
// options.url is ignored when the constructor args are undefined — so the
// URI is passed as the first constructor argument further below.
if (DATABASE_URL) {
    // Verify the provider certificate (Neon/public CAs validate against
    // the system bundle). Local dev does not use DATABASE_URL, so the
    // no-SSL host branch below is unaffected. DATABASE_SSL=false is a
    // local/CI-only opt-out for Postgres without TLS (see db/migrate.js).
    if (process.env.DATABASE_SSL !== 'false') {
        sequelizeOptions.dialectOptions = {
            ssl: {
                rejectUnauthorized: true,
            },
        };
    }
} else {
    sequelizeOptions.host = process.env.POSTGRES_HOST || 'localhost';
    sequelizeOptions.port = process.env.POSTGRES_PORT || 5432;
    sequelizeOptions.database = process.env.POSTGRES_DB || 'election_db';
    sequelizeOptions.username = process.env.POSTGRES_USER || 'election_admin';
    // Dev-only fallback; assertStartupEnv() refuses to boot production
    // without POSTGRES_PASSWORD (or DATABASE_URL).
    sequelizeOptions.password = process.env.POSTGRES_PASSWORD || 'changeme_secure_password';
}

const forceSqlite = String(process.env.USE_SQLITE || '').toLowerCase() === 'true';
const useSqlite = forceSqlite || (process.env.NODE_ENV === 'development' && !DATABASE_URL && !process.env.POSTGRES_HOST);

if (useSqlite) {
    console.log('⚠️  Using SQLite for development...');
    sequelizeOptions = {
        dialect: 'sqlite',
        storage: process.env.SQLITE_STORAGE || './election_db.sqlite',
        logging: false,
        define: {
            timestamps: true,
            underscored: true,
            freezeTableName: true,
        },
    };
}

const sequelize = DATABASE_URL && !useSqlite
    ? new Sequelize(DATABASE_URL, sequelizeOptions)
    : new Sequelize(
        process.env.POSTGRES_DB || 'election_db',
        process.env.POSTGRES_USER || 'election_admin',
        // Same dev-only fallback as above; production is guarded at startup.
        process.env.POSTGRES_PASSWORD || 'changeme_secure_password',
        sequelizeOptions
    );

const postgresEnabled = !useSqlite;

// MongoDB Connection with Mongoose — supports MongoDB Atlas URI.
// The changeme_* password fallback is dev-only; in production the startup
// guard requires MONGODB_URI or MONGODB_PASSWORD before this module loads.
const mongoURI = process.env.MONGODB_URI || `mongodb://${process.env.MONGODB_USER || 'mongo_admin'}:${process.env.MONGODB_PASSWORD || 'changeme_mongo_password'}@${process.env.MONGODB_HOST || 'localhost'}:${process.env.MONGODB_PORT || 27017}/${process.env.MONGODB_DB || 'election_logs'}?authSource=admin`;

mongoose.set('strictQuery', false);

const connectMongoDB = async () => {
    try {
        await mongoose.connect(mongoURI, {
            maxPoolSize: 10,
            serverSelectionTimeoutMS: 10000,
            socketTimeoutMS: 45000,
        });
        console.log('✅ MongoDB connected successfully');
    } catch (error) {
        console.error('❌ MongoDB connection error:', error.message);
        if (process.env.NODE_ENV === 'production') {
            throw error;
        } else {
            console.warn('⚠️  MongoDB failed (dev context preserved)');
        }
    }
};

// Redis Connection for Caching — supports Upstash REST URL or direct Redis
const REDIS_URL = process.env.REDIS_URL || null;

const redisClient = REDIS_URL
    ? createClient({ url: REDIS_URL })
    : createClient({
        socket: {
            host: process.env.REDIS_HOST || 'localhost',
            port: process.env.REDIS_PORT || 6379,
            connectTimeout: 2000,
        },
        password: process.env.REDIS_PASSWORD,
    });

redisClient.on('error', (err) => {
    if (process.env.NODE_ENV !== 'development') {
        console.error('Redis Client Error:', err);
    }
});

const connectRedis = async () => {
    try {
        await redisClient.connect();
        console.log('✅ Redis connected successfully');
    } catch (error) {
        if (process.env.NODE_ENV === 'development') {
            console.warn('⚠️  Redis connection failed (optional in development)');
        } else {
            console.error('❌ Redis connection error:', error.message);
            throw error;
        }
    }
};

const ensureSchemaCompatibility = async () => {
    const qi = sequelize.getQueryInterface();
    const dialect = sequelize.getDialect();

    const ensureColumn = async (tableName, columnName, definition) => {
        let table;
        try {
            table = await qi.describeTable(tableName);
        } catch (error) {
            // The table lives in a bounded-context schema (voter_service,
            // election_service, vote_service) or does not exist yet.
            // sequelize.sync() has already created it from the model, so
            // there is nothing left to reconcile here.
            console.warn(`⚠️  Skipping column check for ${tableName}: ${error.message}`);
            return;
        }
        if (!table[columnName]) {
            await qi.addColumn(tableName, columnName, definition);
            console.log(`✅ Added missing column ${tableName}.${columnName}`);
        }
    };

    try {
        await qi.describeTable('admin_users');
    } catch {
        await qi.createTable('admin_users', {
            admin_id: {
                type: Sequelize.UUID,
                primaryKey: true,
                allowNull: false,
                defaultValue: Sequelize.UUIDV4,
            },
            username: {
                type: Sequelize.STRING(255),
                allowNull: false,
                unique: true,
            },
            email: {
                type: Sequelize.STRING(255),
                allowNull: false,
                unique: true,
            },
            password_hash: {
                type: Sequelize.STRING(255),
                allowNull: false,
            },
            role: {
                type: Sequelize.STRING(50),
                allowNull: false,
                defaultValue: 'ELECTION_OFFICER',
            },
            district_id: {
                type: Sequelize.UUID,
                allowNull: true,
            },
            is_active: {
                type: Sequelize.BOOLEAN,
                allowNull: false,
                defaultValue: true,
            },
            last_login: {
                type: Sequelize.DATE,
                allowNull: true,
            },
            created_at: {
                type: Sequelize.DATE,
                allowNull: false,
                defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
            },
            updated_at: {
                type: Sequelize.DATE,
                allowNull: false,
                defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
            },
        });
        console.log('✅ Created missing table admin_users');
    }

    await ensureColumn('students', 'admin_id', {
        type: Sequelize.UUID,
        allowNull: true,
    });
    await ensureColumn('voters', 'admin_id', {
        type: Sequelize.UUID,
        allowNull: true,
    });
    await ensureColumn('voters', 'email', {
        type: Sequelize.STRING(255),
        allowNull: true,
    });
    await ensureColumn('voters', 'password', {
        type: Sequelize.STRING(255),
        allowNull: true,
    });
    await ensureColumn('voters', 'is_approved', {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
    });
    await ensureColumn('voters', 'is_biometric_registered', {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
    });
    await ensureColumn('voters', 'aadhaar_verified', {
        type: Sequelize.BOOLEAN,
        allowNull: false,
        defaultValue: false,
    });
    await ensureColumn('voters', 'device_id', {
        type: Sequelize.STRING(255),
        allowNull: true,
    });
    await ensureColumn('elections', 'created_by_admin_id', {
        type: Sequelize.UUID,
        allowNull: true,
    });
    await ensureColumn('elections', 'eligibility_rules', {
        type: Sequelize.JSON,
        allowNull: true,
    });
    await ensureColumn('elections', 'runoff_config', {
        type: Sequelize.JSON,
        allowNull: true,
    });
    await ensureColumn('voters', 'date_of_birth', {
        type: Sequelize.DATEONLY,
        allowNull: true,
    });
    await ensureColumn('voters', 'party_affiliation', {
        type: Sequelize.STRING(100),
        allowNull: true,
    });
    await ensureColumn('voters', 'state', {
        type: Sequelize.STRING(100),
        allowNull: true,
    });
    await ensureColumn('voters', 'location_meta', {
        type: Sequelize.JSON,
        allowNull: true,
    });
    await ensureColumn('students', 'section', {
        type: Sequelize.STRING(20),
        allowNull: true,
    });
    await ensureColumn('students', 'class_name', {
        type: Sequelize.STRING(50),
        allowNull: true,
    });
    await ensureColumn('students', 'academic_year', {
        type: Sequelize.INTEGER,
        allowNull: true,
    });
    await ensureColumn('students', 'semester', {
        type: Sequelize.INTEGER,
        allowNull: true,
    });
    await ensureColumn('voters', 'section', {
        type: Sequelize.STRING(20),
        allowNull: true,
    });
    await ensureColumn('voters', 'class_name', {
        type: Sequelize.STRING(50),
        allowNull: true,
    });
    await ensureColumn('voters', 'academic_year', {
        type: Sequelize.INTEGER,
        allowNull: true,
    });
    await ensureColumn('candidates', 'runoff_status', {
        type: Sequelize.STRING(20),
        allowNull: false,
        defaultValue: 'active',
    });

    if (dialect === 'postgres') {
        try {
            await sequelize.query(
                "UPDATE voters SET status = LOWER(status) WHERE status IS NOT NULL;"
            );
            await sequelize.query(
                "UPDATE voters SET status = 'pending' WHERE status IS NULL OR status NOT IN ('pending', 'active', 'suspended', 'deceased');"
            );
            await sequelize.query(`
                DO $$
                BEGIN
                    IF EXISTS (
                        SELECT 1
                        FROM pg_constraint
                        WHERE conname = 'voters_status_check'
                    ) THEN
                        ALTER TABLE voters DROP CONSTRAINT voters_status_check;
                    END IF;
                END
                $$;
            `);
            await sequelize.query(`
                ALTER TABLE voters
                ADD CONSTRAINT voters_status_check
                CHECK (status IN ('pending', 'active', 'suspended', 'deceased'));
            `);
            await sequelize.query(
                "ALTER TABLE voters ALTER COLUMN status SET DEFAULT 'pending';"
            );
            console.log('✅ Ensured voters status compatibility for pending approval workflow');
        } catch (error) {
            console.warn('⚠️ Could not normalize voters status constraint:', error.message);
        }
    }

    try {
        await qi.describeTable('vote_nonces');
    } catch {
        await qi.createTable('vote_nonces', {
            nonce_id: {
                type: Sequelize.UUID,
                primaryKey: true,
                allowNull: false,
                defaultValue: Sequelize.UUIDV4,
            },
            voter_id: {
                type: Sequelize.UUID,
                allowNull: false,
            },
            election_id: {
                type: Sequelize.UUID,
                allowNull: false,
            },
            nonce: {
                type: Sequelize.STRING(128),
                allowNull: false,
            },
            used_at: {
                type: Sequelize.DATE,
                allowNull: false,
                defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
            },
            created_at: {
                type: Sequelize.DATE,
                allowNull: false,
                defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
            },
            updated_at: {
                type: Sequelize.DATE,
                allowNull: false,
                defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
            },
        });
        console.log('✅ Created missing table vote_nonces');
    }

    const addIndexIfMissing = async (table, fields, options = {}) => {
        const indexName = options.name || `${table}_${fields.join('_')}_idx`;
        try {
            await qi.addIndex(table, fields, { ...options, name: indexName });
            console.log(`✅ Added index ${indexName}`);
        } catch {
            // likely already exists
        }
    };

    await addIndexIfMissing('participations', ['voter_id', 'election_id'], {
        unique: true,
        name: 'participations_voter_election_unique_idx',
    });
    await addIndexIfMissing('voters', ['email'], {
        unique: true,
        name: 'voters_email_unique_idx',
    });
    await addIndexIfMissing('voters', ['roll_number'], {
        unique: true,
        name: 'voters_roll_number_unique_idx',
    });
    await addIndexIfMissing('ballots', ['receipt_hash'], {
        unique: dialect !== 'sqlite',
        name: 'ballots_receipt_hash_idx',
    });
    await addIndexIfMissing('ballots', ['election_id', 'candidate_id'], {
        name: 'ballots_election_candidate_idx',
    });
    await addIndexIfMissing('vote_nonces', ['voter_id', 'election_id', 'nonce'], {
        unique: true,
        name: 'vote_nonces_voter_election_nonce_unique_idx',
    });

    try {
        await qi.describeTable('poll_approvals');
    } catch {
        await qi.createTable('poll_approvals', {
            approval_id: {
                type: Sequelize.UUID,
                primaryKey: true,
                allowNull: false,
                defaultValue: Sequelize.UUIDV4,
            },
            election_id: {
                type: Sequelize.UUID,
                allowNull: false,
            },
            requested_status: {
                type: Sequelize.STRING(20),
                allowNull: false,
            },
            requested_by_admin_id: {
                type: Sequelize.UUID,
                allowNull: false,
            },
            approver_admin_ids: {
                type: Sequelize.JSON,
                allowNull: false,
                defaultValue: [],
            },
            required_approvals: {
                type: Sequelize.INTEGER,
                allowNull: false,
                defaultValue: 2,
            },
            status: {
                type: Sequelize.STRING(20),
                allowNull: false,
                defaultValue: 'PENDING',
            },
            notes: {
                type: Sequelize.TEXT,
                allowNull: true,
            },
            created_at: {
                type: Sequelize.DATE,
                allowNull: false,
                defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
            },
            updated_at: {
                type: Sequelize.DATE,
                allowNull: false,
                defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
            },
        });
        console.log('✅ Created missing table poll_approvals');
    }

    try {
        await qi.describeTable('outbox_events');
    } catch {
        await qi.createTable('outbox_events', {
            event_id: {
                type: Sequelize.UUID,
                primaryKey: true,
                allowNull: false,
                defaultValue: Sequelize.UUIDV4,
            },
            aggregate_type: {
                type: Sequelize.STRING(64),
                allowNull: false,
            },
            aggregate_id: {
                type: Sequelize.STRING(128),
                allowNull: false,
            },
            event_type: {
                type: Sequelize.STRING(64),
                allowNull: false,
            },
            payload: {
                type: Sequelize.JSON,
                allowNull: false,
            },
            status: {
                type: Sequelize.STRING(20),
                allowNull: false,
                defaultValue: 'PENDING',
            },
            retry_count: {
                type: Sequelize.INTEGER,
                allowNull: false,
                defaultValue: 0,
            },
            last_error: {
                type: Sequelize.TEXT,
                allowNull: true,
            },
            next_attempt_at: {
                type: Sequelize.DATE,
                allowNull: false,
                defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
            },
            processed_at: {
                type: Sequelize.DATE,
                allowNull: true,
            },
            created_at: {
                type: Sequelize.DATE,
                allowNull: false,
                defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
            },
            updated_at: {
                type: Sequelize.DATE,
                allowNull: false,
                defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
            },
        });
        console.log('✅ Created missing table outbox_events');
    }

    try {
        await qi.describeTable('dead_letter_events');
    } catch {
        await qi.createTable('dead_letter_events', {
            dead_letter_id: {
                type: Sequelize.UUID,
                primaryKey: true,
                allowNull: false,
                defaultValue: Sequelize.UUIDV4,
            },
            source_event_id: {
                type: Sequelize.UUID,
                allowNull: true,
            },
            source_table: {
                type: Sequelize.STRING(64),
                allowNull: false,
                defaultValue: 'outbox_events',
            },
            event_type: {
                type: Sequelize.STRING(64),
                allowNull: false,
            },
            payload: {
                type: Sequelize.JSON,
                allowNull: false,
            },
            error_message: {
                type: Sequelize.TEXT,
                allowNull: false,
            },
            failure_count: {
                type: Sequelize.INTEGER,
                allowNull: false,
                defaultValue: 1,
            },
            resolved: {
                type: Sequelize.BOOLEAN,
                allowNull: false,
                defaultValue: false,
            },
            resolved_at: {
                type: Sequelize.DATE,
                allowNull: true,
            },
            created_at: {
                type: Sequelize.DATE,
                allowNull: false,
                defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
            },
            updated_at: {
                type: Sequelize.DATE,
                allowNull: false,
                defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
            },
        });
        console.log('✅ Created missing table dead_letter_events');
    }

    try {
        await qi.describeTable('vote_saga_status');
    } catch {
        await qi.createTable('vote_saga_status', {
            saga_id: {
                type: Sequelize.UUID,
                primaryKey: true,
                allowNull: false,
                defaultValue: Sequelize.UUIDV4,
            },
            vote_id: {
                type: Sequelize.UUID,
                allowNull: false,
                unique: true,
            },
            voter_id: {
                type: Sequelize.UUID,
                allowNull: false,
            },
            election_id: {
                type: Sequelize.UUID,
                allowNull: false,
            },
            outbox_event_id: {
                type: Sequelize.UUID,
                allowNull: true,
            },
            current_state: {
                type: Sequelize.STRING(20),
                allowNull: false,
                defaultValue: 'PENDING',
            },
            last_error: {
                type: Sequelize.TEXT,
                allowNull: true,
            },
            state_updated_at: {
                type: Sequelize.DATE,
                allowNull: false,
                defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
            },
            created_at: {
                type: Sequelize.DATE,
                allowNull: false,
                defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
            },
            updated_at: {
                type: Sequelize.DATE,
                allowNull: false,
                defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
            },
        });
        console.log('✅ Created missing table vote_saga_status');
    }

    try {
        await qi.describeTable('candidate_applications');
    } catch {
        await qi.createTable('candidate_applications', {
            application_id: {
                type: Sequelize.UUID,
                primaryKey: true,
                allowNull: false,
                defaultValue: Sequelize.UUIDV4,
            },
            election_id: {
                type: Sequelize.UUID,
                allowNull: false,
            },
            applicant_name: {
                type: Sequelize.STRING(255),
                allowNull: false,
            },
            student_id: {
                type: Sequelize.STRING(64),
                allowNull: false,
            },
            email: {
                type: Sequelize.STRING(255),
                allowNull: true,
            },
            phone: {
                type: Sequelize.STRING(32),
                allowNull: true,
            },
            department: {
                type: Sequelize.STRING(128),
                allowNull: true,
            },
            year: {
                type: Sequelize.STRING(32),
                allowNull: true,
            },
            cgpa: {
                type: Sequelize.DECIMAL(4, 2),
                allowNull: true,
            },
            manifesto: {
                type: Sequelize.TEXT,
                allowNull: true,
            },
            requested_party_name: {
                type: Sequelize.STRING(255),
                allowNull: true,
            },
            requested_party_symbol: {
                type: Sequelize.STRING(255),
                allowNull: true,
            },
            requested_district_id: {
                type: Sequelize.UUID,
                allowNull: true,
            },
            status: {
                type: Sequelize.STRING(20),
                allowNull: false,
                defaultValue: 'PENDING',
            },
            reviewed_by_admin_id: {
                type: Sequelize.UUID,
                allowNull: true,
            },
            review_notes: {
                type: Sequelize.TEXT,
                allowNull: true,
            },
            created_at: {
                type: Sequelize.DATE,
                allowNull: false,
                defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
            },
            updated_at: {
                type: Sequelize.DATE,
                allowNull: false,
                defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
            },
        });
        console.log('✅ Created missing table candidate_applications');
    }

    try {
        await qi.describeTable('polling_booths');
    } catch {
        await qi.createTable('polling_booths', {
            booth_id: {
                type: Sequelize.UUID,
                primaryKey: true,
                allowNull: false,
                defaultValue: Sequelize.UUIDV4,
            },
            election_id: {
                type: Sequelize.UUID,
                allowNull: false,
            },
            district_id: {
                type: Sequelize.UUID,
                allowNull: true,
            },
            booth_code: {
                type: Sequelize.STRING(80),
                allowNull: false,
            },
            venue_name: {
                type: Sequelize.STRING(255),
                allowNull: false,
            },
            room_label: {
                type: Sequelize.STRING(100),
                allowNull: true,
            },
            capacity: {
                type: Sequelize.INTEGER,
                allowNull: true,
            },
            status: {
                type: Sequelize.STRING(40),
                allowNull: false,
                defaultValue: 'PLANNED',
            },
            created_by: {
                type: Sequelize.UUID,
                allowNull: true,
            },
            created_at: {
                type: Sequelize.DATE,
                allowNull: true,
                defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
            },
            updated_at: {
                type: Sequelize.DATE,
                allowNull: true,
                defaultValue: Sequelize.literal('CURRENT_TIMESTAMP'),
            },
        });
        console.log('✅ Created missing table polling_booths');
    }

    await addIndexIfMissing('outbox_events', ['status', 'next_attempt_at'], {
        name: 'outbox_events_status_next_attempt_idx',
    });
    await addIndexIfMissing('dead_letter_events', ['resolved', 'created_at'], {
        name: 'dead_letter_events_resolved_created_idx',
    });
    await addIndexIfMissing('vote_saga_status', ['current_state', 'state_updated_at'], {
        name: 'vote_saga_status_state_time_idx',
    });
    await addIndexIfMissing('candidate_applications', ['election_id', 'status'], {
        name: 'candidate_applications_election_status_idx',
    });
    await addIndexIfMissing('candidate_applications', ['student_id', 'election_id'], {
        name: 'candidate_applications_student_election_idx',
    });
    await addIndexIfMissing('polling_booths', ['election_id'], {
        name: 'idx_polling_booths_election_id',
    });
    await addIndexIfMissing('polling_booths', ['district_id'], {
        name: 'idx_polling_booths_district_id',
    });
    await addIndexIfMissing('polling_booths', ['status'], {
        name: 'idx_polling_booths_status',
    });

    if (dialect === 'postgres') {
        const schemaToTables = {
            voter: ['voters', 'students'],
            election: [
                'elections',
                'candidates',
                'poll_approvals',
                'candidate_applications',
                'polling_booths',
            ],
            vote: [
                'participations',
                'ballots',
                'vote_nonces',
                'outbox_events',
                'dead_letter_events',
                'vote_saga_status',
                'ballot_tokens',
                'manual_override_requests',
                'custody_events',
            ],
        };

        const publicTableExists = async (tableName) => {
            try {
                await qi.describeTable(tableName);
                return true;
            } catch {
                return false;
            }
        };

        for (const [schemaName, tables] of Object.entries(schemaToTables)) {
            await sequelize.query(`CREATE SCHEMA IF NOT EXISTS "${schemaName}"`);
            for (const tableName of tables) {
                if (!(await publicTableExists(tableName))) {
                    continue;
                }
                await sequelize.query(`
                    CREATE OR REPLACE VIEW "${schemaName}"."${tableName}" AS
                    SELECT * FROM public."${tableName}"
                `);
            }
        }
        console.log('✅ Bounded context schemas/views ensured');
    }
};

const ensureBootstrapAdmin = async () => {
    const bcrypt = require('bcrypt');
    const { AdminUser } = require('../models/index.js');

    const username = process.env.ADMIN_USERNAME;
    const password = process.env.ADMIN_PASSWORD;
    const email = process.env.ADMIN_EMAIL || 'admin@election.local';
    if (!username || !password) {
        return;
    }

    const existing = await AdminUser.findOne({ where: { username } });
    if (existing) {
        return;
    }

    const passwordHash = await bcrypt.hash(password, 12);
    await AdminUser.create({
        username,
        email,
        password_hash: passwordHash,
        role: 'SUPER_ADMIN',
        is_active: true,
    });
    console.log(`✅ Bootstrapped admin user '${username}' from environment`);
};

const testPostgresConnection = async () => {
    if (!postgresEnabled) {
        console.log('ℹ️  PostgreSQL disabled (SQLite mode) — skipping connection test');
        return;
    }
    try {
        await sequelize.authenticate();
        console.log('✅ PostgreSQL connected successfully');
    } catch (error) {
        console.error('❌ PostgreSQL connection error:', error.message);
        throw error;
    }
};

/**
 * Creates the bounded-context schemas if they are configured to something
 * other than `public` (see contexts/context.config.js). With the default
 * configuration every model lives in `public`, so this is a no-op — it only
 * matters for deployments that maintain a custom schema-per-context layout.
 */
const ensureContextSchemas = async () => {
    if (sequelize.getDialect() !== 'postgres') return;

    const { CONTEXT_SCHEMAS } = require('../contexts/context.config.js');
    const schemas = [...new Set(Object.values(CONTEXT_SCHEMAS).filter(Boolean))]
        .filter((schema) => schema !== 'public');

    if (schemas.length === 0) return;

    for (const schema of schemas) {
        await sequelize.query(`CREATE SCHEMA IF NOT EXISTS "${schema}"`);
    }
    console.log(`✅ Context schemas ready: ${schemas.join(', ')}`);
};

/**
 * Creates the relations that sequelize.sync() cannot order correctly on its own:
 *
 *   1. districts - District is registered *after* Voter/Candidate in
 *      models/index.js, but those tables carry FKs to it, so it has to
 *      exist before the full sync runs.
 *   2. iot_terminals — has no Sequelize model at all, yet ballots
 *      declares a foreign key to it.
 *   3. admin_users - registered even later (8th), while elections, students
 *      and most assignment tables already reference it.
 *
 * Everything else is owned by a model and is created by sync() below, which
 * guarantees the tables carry every column the models expect.
 */
const ensurePrerequisiteTables = async () => {
    if (sequelize.getDialect() !== 'postgres') return;

    const { District, AdminUser } = require('../models/index.js');
    await District.sync();
    await AdminUser.sync();

    await sequelize.query(`
        CREATE TABLE IF NOT EXISTS iot_terminals (
            terminal_id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
            mac_address VARCHAR(17) UNIQUE NOT NULL,
            district_id UUID REFERENCES districts(district_id) ON DELETE SET NULL,
            location VARCHAR(255),
            status VARCHAR(50) DEFAULT 'ACTIVE',
            firmware_version VARCHAR(50),
            last_heartbeat TIMESTAMP,
            registered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    `);
};

const initializeDatabases = async () => {
    console.log('🔌 Initializing database connections...');

    // Guarantee every model is registered before we sync — server.js and
    // db:seed both reach this point through different import orders.
    require('../models/index.js');

    await testPostgresConnection();

    // Create any missing model tables BEFORE reconciling columns.
    // sequelize.sync() (without `alter`) only creates tables that do not
    // exist yet, so it is a no-op on an established database and is what
    // makes a brand-new database (e.g. a fresh Neon branch) bootable.
    await ensureContextSchemas();
    await ensurePrerequisiteTables();
    // Schema ownership: production schema is created only by the explicit
    // release step (npm run db:sync -> db:migrate -> db:aadhaar -> start).
    // Server boot never mutates schema in production. Dev/test keeps
    // convenient auto-sync.
    const forceSync = process.env.CAMPUSVOTE_FORCE_SYNC === '1';
    if (process.env.NODE_ENV === 'production' && !forceSync) {
        console.log('ℹ️  Production: schema sync skipped (run npm run db:sync as the release step)');
    } else {
        await sequelize.sync();
        console.log('✅ Sequelize models synced');
    }
    // ensureSchemaCompatibility adds columns/tables if missing — only safe
    // to run in dev/test or when FORCE_SYNC=1. Production schema changes
    // must come through versioned migrations.
    if (process.env.NODE_ENV !== 'production' || forceSync) {
        await ensureSchemaCompatibility();
    }

    if (process.env.CAMPUSVOTE_SCHEMA_ONLY === '1') {
        // Release-step schema sync only: MongoDB (audit) and Redis
        // (cache) are not needed to create/migrate the Postgres schema.
        console.log('ℹ️  Schema-only init: skipping MongoDB/Redis connections');
    } else if (process.env.NODE_ENV === 'development') {
        connectMongoDB().catch(() => console.warn('⚠️ MongoDB failed (dev context preserved)'));
        connectRedis().catch(() => console.warn('⚠️ Redis failed (dev context preserved)'));
    } else {
        await connectMongoDB();
        await connectRedis();
    }

    await ensureBootstrapAdmin();
    console.log('✅ Database initialization sequence completed');
};

const closeDatabases = async () => {
    console.log('🔌 Closing database connections...');
    await sequelize.close();
    await mongoose.connection.close();
    await redisClient.quit();
    console.log('✅ All database connections closed');
};

module.exports = {
    initializeDatabases,
    closeDatabases,
    sequelize,
    mongoose,
    redisClient
};
