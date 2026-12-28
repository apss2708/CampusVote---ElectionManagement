// Shared seed/helpers for the split API suites. Each suite file runs in
// its own Jest worker process with its own SQLite storage (see
// tests/setup-env.js), so seedCoreData()'s force-sync is suite-local.
const request = require('supertest');
const bcrypt = require('bcrypt');
const app = require('../../src/server');
const { sequelize } = require('../../src/db');
const { District, Election, Candidate, AdminUser, Student } = require('../../src/models/index.js');

const DISTRICT_ID = 'd4d5fa69-2142-4e26-b7aa-8e5177a3d7bb';
const ELECTION_ID = 'd290f1ee-6c54-4b01-90e6-d701748f0851';
const CANDIDATE_ID = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
const TERMINAL_ID = '11111111-2222-3333-4444-555555555555';

// Non-browser clients obtain a Bearer token via the explicit
// token-exchange flow (browser logins are cookie-only now).
async function adminBearerToken() {
    const res = await request(app)
        .post('/api/v1/auth/token-exchange')
        .send({ username: 'admin', password: 'admin123' });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
    return res.body.token;
}

const cookieValueOf = (res, name) => {
    const all = (res.headers['set-cookie'] || []).join('; ');
    const m = all.match(new RegExp(`${name}=([^;]+)`));
    return m ? m[1] : null;
};

async function seedCoreData() {
    await sequelize.sync({ force: true });

    await District.create({
        district_id: DISTRICT_ID,
        name: 'Test District',
        state: 'Maharashtra',
        country: 'India',
    });

    // signup-voter requires a pre-seeded Student row (roll number lookup).
    // Student model fields: name/department/course/program are NOT NULL.
    for (const [roll, name] of [
        ['STU0001', 'Test Voter'],
        ['STU0002', 'Vote Voter'],
        ['STU0003', 'Duplicate Voter'],
        ['STU0004', 'Duplicate Voter Two'],
        ['STU0005', 'Deferred Voter'],
    ]) {
        await Student.create({
            roll_number: roll,
            name,
            department: 'Computer Science',
            course: 'Computer Science',
            program: 'B.Tech',
            section: 'A',
        });
    }

    // iot_terminals has no Sequelize model and ensurePrerequisiteTables
    // is Postgres-only; voteService.resolveTerminalRef queries it on
    // every cast, so the test DB needs it created explicitly.
    await sequelize.query(`
        CREATE TABLE IF NOT EXISTS iot_terminals (
            terminal_id TEXT PRIMARY KEY,
            mac_address TEXT UNIQUE,
            district_id TEXT,
            location TEXT,
            status TEXT,
            firmware_version TEXT,
            last_heartbeat DATETIME,
            registered_at DATETIME,
            created_at DATETIME,
            updated_at DATETIME
        )
    `);
    await sequelize.query(
        `INSERT OR REPLACE INTO iot_terminals (terminal_id, district_id, status, created_at, updated_at)
         VALUES (:terminalId, :districtId, 'ACTIVE', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
        { replacements: { terminalId: TERMINAL_ID, districtId: DISTRICT_ID } },
    );

    const passwordHash = await bcrypt.hash('admin123', 12);
    await AdminUser.create({
        username: 'admin',
        email: 'admin@example.com',
        password_hash: passwordHash,
        role: 'SUPER_ADMIN',
        district_id: DISTRICT_ID,
        is_active: true,
    });

    await Election.create({
        election_id: ELECTION_ID,
        name: 'Test Election',
        description: 'Integration test election',
        election_type: 'INSTITUTIONAL',
        start_date: new Date(Date.now() - 60 * 60 * 1000),
        end_date: new Date(Date.now() + 60 * 60 * 1000),
        status: 'ACTIVE',
    });

    await Candidate.create({
        candidate_id: CANDIDATE_ID,
        election_id: ELECTION_ID,
        district_id: DISTRICT_ID,
        full_name: 'Candidate One',
        party_name: 'Student Front',
        party_symbol: 'SF',
        status: 'active',
    });
}

module.exports = {
    DISTRICT_ID,
    ELECTION_ID,
    CANDIDATE_ID,
    TERMINAL_ID,
    seedCoreData,
    adminBearerToken,
    cookieValueOf,
};
