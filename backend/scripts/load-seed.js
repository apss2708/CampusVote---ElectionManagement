/**
 * Disposable-database seeder for the Artillery load profile
 * (tests/load/load-test.yml). Creates one ACTIVE election, one
 * candidate, and N approved/active voters, then writes the CSV of
 * per-voter credentials the profile consumes.
 *
 * Safety: this script force-syncs (wipes) the configured database, so
 * it refuses to run unless ALLOW_LOAD_SEED=1 is set explicitly. Point
 * it only at a scratch database (local SQLite file or a CI service DB).
 *
 * Usage:
 *   ALLOW_LOAD_SEED=1 LOAD_VOTERS=3000 npm run db:load-seed
 */
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcrypt');
const { sequelize } = require('../src/db/index.js');
const { District, Election, Candidate, Voter } = require('../src/models/index.js');
const { hashAadhaar } = require('../src/utils/aadhaar.js');

const LOAD_PASSWORD = 'LoadPass123!';

async function main() {
  if (process.env.ALLOW_LOAD_SEED !== '1') {
    console.error('Refusing to run: set ALLOW_LOAD_SEED=1 against a disposable database.');
    process.exit(1);
  }

  const voterCount = Number(process.env.LOAD_VOTERS || 3000);
  const districtId = 'd4d5fa69-2142-4e26-b7aa-8e5177a3d7bb';
  const electionId = 'd290f1ee-6c54-4b01-90e6-d701748f0851';
  const candidateId = 'f47ac10b-58cc-4372-a567-0e02b2c3d479';
  const terminalId = '11111111-2222-3333-4444-555555555555';

  await sequelize.sync({ force: true });

  // iot_terminals has no model; voteService.resolveTerminalRef needs it
  // on every cast (Postgres gets it from ensurePrerequisiteTables).
  await sequelize.query(`
    CREATE TABLE IF NOT EXISTS iot_terminals (
      terminal_id TEXT PRIMARY KEY,
      mac_address TEXT UNIQUE,
      district_id TEXT,
      location TEXT,
      status TEXT,
      firmware_version TEXT,
      last_heartbeat TIMESTAMP,
      registered_at TIMESTAMP,
      created_at TIMESTAMP,
      updated_at TIMESTAMP
    )
  `);

  await District.create({
    district_id: districtId,
    name: 'Load Test District',
    state: 'Maharashtra',
    country: 'India',
  });

  const now = Date.now();
  await Election.create({
    election_id: electionId,
    name: 'Load Test Election',
    description: 'Seeded by scripts/load-seed.js for Artillery runs',
    election_type: 'INSTITUTIONAL',
    start_date: new Date(now - 5 * 60 * 1000),
    end_date: new Date(now + 2 * 60 * 60 * 1000),
    status: 'ACTIVE',
  });

  await Candidate.create({
    candidate_id: candidateId,
    election_id: electionId,
    district_id: districtId,
    full_name: 'Load Candidate',
    party_name: 'Load Front',
    party_symbol: 'LF',
    status: 'active',
  });

  // One precomputed hash for all load voters: bcrypt stays realistic
  // for login verification, without 3000 sequential hashes at seed time.
  const passwordHash = await bcrypt.hash(LOAD_PASSWORD, 12);
  const voters = [];
  for (let i = 1; i <= voterCount; i += 1) {
    voters.push({
      email: `load${i}@example.com`,
      password: passwordHash,
      full_name: `Load Voter ${i}`,
      aadhar_hash: hashAadhaar(String(900000000000 + i)),
      district_id: districtId,
      status: 'active',
      is_approved: true,
    });
  }
  for (let offset = 0; offset < voters.length; offset += 500) {
    await Voter.bulkCreate(voters.slice(offset, offset + 500), { validate: false });
  }

  const csvPath = path.join(__dirname, '..', 'tests', 'load', 'voters.csv');
  const lines = ['email,password,electionId,candidateId,districtId,terminalId'];
  for (let i = 1; i <= voterCount; i += 1) {
    lines.push(`load${i}@example.com,${LOAD_PASSWORD},${electionId},${candidateId},${districtId},${terminalId}`);
  }
  fs.writeFileSync(csvPath, `${lines.join('\n')}\n`);

  console.log(`Seeded district=${districtId} election=${electionId} candidate=${candidateId} voters=${voterCount}`);
  console.log(`Wrote ${csvPath}`);
}

main()
  .then(async () => {
    await sequelize.close();
  })
  .catch(async (error) => {
    console.error('Load seed failed:', error.message);
    await sequelize.close().catch(() => {});
    process.exit(1);
  });
