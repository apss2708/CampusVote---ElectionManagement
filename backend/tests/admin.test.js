const request = require('supertest');
const bcrypt = require('bcrypt');
const app = require('../src/server');
const { sequelize } = require('../src/db');
const { District, Election, Candidate, AdminUser, Voter, RevokedToken, OutboxEvent, Participation, Student } = require('../src/models/index.js');
const { hashAadhaar } = require('../src/utils/aadhaar.js');
const { generateToken, revokeToken } = require('../src/middleware/auth.middleware.js');
const fabricService = require('../src/services/fabricService.js');
const AuditLogModel = require('../src/models/auditLog.model.js');
const voteService = require('../src/services/voteService.js');
const { DISTRICT_ID, ELECTION_ID, CANDIDATE_ID, TERMINAL_ID, seedCoreData, adminBearerToken, cookieValueOf } = require('./helpers/seed.js');

beforeAll(async () => {
    await seedCoreData();
});

afterAll(async () => {
    await sequelize.close();
});

describe('GET /api/v1/operations/dashboard', () => {
    it('returns 200 for an admin (regression: dropped voting_records refs)', async () => {
        const token = await adminBearerToken();

        const response = await request(app)
            .get('/api/v1/operations/dashboard')
            .set('Authorization', `Bearer ${token}`);

        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
        expect(response.body.terminalHealth.total).toBe(0);
        expect(Array.isArray(response.body.turnout.byDistrict)).toBe(true);
    }, 30000);
});
describe('GET /ready', () => {
    it('reports real dependency checks (no secrets in body)', async () => {
        const response = await request(app).get('/ready');

        expect(response.status).toBe(200);
        expect(response.body.status).toBe('ready');
        expect(response.body.checks.postgres).toBe(true);
        expect(JSON.stringify(response.body)).not.toMatch(/password|secret|token/i);
    });
});
describe('Audit actor derivation', () => {
    it('ignores caller-supplied userId/ip and records the token admin', async () => {
        const login = await request(app)
            .post('/api/v1/auth/admin/login')
            .send({ username: 'admin', password: 'admin123' });
        expect(login.status).toBe(200);
        const bearerToken = await adminBearerToken();

        const spy = jest.spyOn(AuditLogModel, 'create').mockResolvedValue({ event_id: 'evt-test-1' });
        try {
            const response = await request(app)
                .post('/api/v1/audit')
                .set('Authorization', `Bearer ${bearerToken}`)
                .send({
                    eventType: 'TEST_EVENT',
                    action: 'TEST_ACTION',
                    userId: 'spoofed-victim-id',
                    ipAddress: '203.0.113.99',
                    details: { note: 'hello' },
                });
            expect(response.status).toBe(201);
            const recorded = spy.mock.calls[0][0];
            expect(recorded.user_id).toBe(login.body.user.adminId);
            expect(recorded.user_id).not.toBe('spoofed-victim-id');
            expect(recorded.ip_address).not.toBe('203.0.113.99');
        } finally {
            spy.mockRestore();
        }
    });
});
describe('Voter response shaping (no credential material)', () => {
    it('admin voter list/detail/update never expose password or aadhar_hash', async () => {
        const passwordHash = await bcrypt.hash('ShapePass123', 12);
        const voter = await Voter.create({
            email: 'shape@example.com',
            password: passwordHash,
            full_name: 'Shape Voter',
            aadhar_hash: hashAadhaar('676767676767'),
            district_id: DISTRICT_ID,
            status: 'active',
            is_approved: true,
        });

        const login = await request(app)
            .post('/api/v1/auth/admin/login')
            .send({ username: 'admin', password: 'admin123' });
        expect(login.status).toBe(200);
        const auth = { Authorization: `Bearer ${await adminBearerToken()}` };

        const detail = await request(app).get(`/api/v1/voters/${voter.voter_id}`).set(auth);
        expect(detail.status).toBe(200);
        expect(detail.body.voter.password).toBeUndefined();
        expect(detail.body.voter.aadhar_hash).toBeUndefined();

        const list = await request(app).get('/api/v1/voters?search=shape@example.com').set(auth);
        expect(list.status).toBe(200);
        expect(list.body.voters.length).toBeGreaterThan(0);
        for (const row of list.body.voters) {
            expect(row.password).toBeUndefined();
            expect(row.aadhar_hash).toBeUndefined();
        }

        const updated = await request(app)
            .put(`/api/v1/voters/${voter.voter_id}`)
            .set(auth)
            .send({ status: 'active' });
        expect(updated.status).toBe(200);
        expect(updated.body.voter.password).toBeUndefined();
        expect(updated.body.voter.aadhar_hash).toBeUndefined();
    }, 30000);
});
describe('Object-level authorization: cross-tenant denial (Phase 4)', () => {
    const OTHER_DISTRICT_ID = 'e6d5fa69-2142-4e26-b7aa-8e5177a3d7cc';
    let officerId;
    let officerToken; // same-district, non-owner officer
    let foreignDistrictToken; // officer claiming another district
    let statusVoterId;

    beforeAll(async () => {
        const passwordHash = await bcrypt.hash('OfficerPass123', 12);
        const officer = await AdminUser.create({
            username: 'officer1',
            email: 'officer1@example.com',
            password_hash: passwordHash,
            role: 'ELECTION_OFFICER',
            district_id: DISTRICT_ID,
            is_active: true,
        });
        officerId = officer.admin_id;
        officerToken = generateToken({
            adminId: officerId, role: 'admin', adminRole: 'ELECTION_OFFICER', districtId: DISTRICT_ID,
        });
        foreignDistrictToken = generateToken({
            adminId: officerId, role: 'admin', adminRole: 'ELECTION_OFFICER', districtId: OTHER_DISTRICT_ID,
        });

        const voter = await Voter.create({
            email: 'scope@example.com',
            password: passwordHash,
            full_name: 'Scope Voter',
            aadhar_hash: hashAadhaar('888888888888'),
            district_id: DISTRICT_ID,
            status: 'active',
            is_approved: true,
        });
        statusVoterId = voter.voter_id;
    });

    it('non-owner officer cannot preview another admin\'s election', async () => {
        const response = await request(app)
            .get(`/api/v1/results/${ELECTION_ID}/preview`)
            .set('Authorization', `Bearer ${officerToken}`);
        expect(response.status).toBe(403);
    });

    it('non-owner officer cannot export another admin\'s election', async () => {
        const response = await request(app)
            .get(`/api/v1/results/${ELECTION_ID}/export`)
            .set('Authorization', `Bearer ${officerToken}`);
        expect(response.status).toBe(403);
    });

    it('non-owner officer cannot read status proposals for another admin\'s election', async () => {
        const response = await request(app)
            .get(`/api/v1/elections/${ELECTION_ID}/status/proposals`)
            .set('Authorization', `Bearer ${officerToken}`);
        expect(response.status).toBe(403);
    });

    it('owner officer CAN read proposals for their own election', async () => {
        const OWNED_ID = 'd290f1ee-6c54-4b01-90e6-d701748f0852';
        await Election.create({
            election_id: OWNED_ID,
            name: 'Officer Owned Election',
            election_type: 'INSTITUTIONAL',
            start_date: new Date(Date.now() - 3600e3),
            end_date: new Date(Date.now() + 3600e3),
            status: 'ACTIVE',
            created_by_admin_id: officerId,
        });
        const response = await request(app)
            .get(`/api/v1/elections/${OWNED_ID}/status/proposals`)
            .set('Authorization', `Bearer ${officerToken}`);
        expect(response.status).toBe(200);
        expect(response.body.success).toBe(true);
    });

    it('foreign-district officer cannot read participation status; same-district officer can', async () => {
        const foreign = await request(app)
            .get(`/api/v1/votes/status/${statusVoterId}/${ELECTION_ID}`)
            .set('Authorization', `Bearer ${foreignDistrictToken}`);
        expect(foreign.status).toBe(403);

        const sameDistrict = await request(app)
            .get(`/api/v1/votes/status/${statusVoterId}/${ELECTION_ID}`)
            .set('Authorization', `Bearer ${officerToken}`);
        expect(sameDistrict.status).toBe(200);
    });
});
describe('assertElectionOpen (in-transaction election-state guard)', () => {
    const now = new Date('2026-06-15T12:00:00Z');

    it('accepts an ACTIVE election inside its window', () => {
        expect(() => voteService.assertElectionOpen({
            status: 'ACTIVE',
            start_date: new Date('2026-06-01T00:00:00Z'),
            end_date: new Date('2026-06-30T00:00:00Z'),
        }, now)).not.toThrow();
    });

    it('rejects a COMPLETED election', () => {
        expect(() => voteService.assertElectionOpen({
            status: 'COMPLETED',
            start_date: new Date('2026-06-01T00:00:00Z'),
            end_date: new Date('2026-06-30T00:00:00Z'),
        }, now)).toThrow(/not accepting votes/);
    });

    it('rejects votes before start and after end', () => {
        expect(() => voteService.assertElectionOpen({
            status: 'ACTIVE',
            start_date: new Date('2026-06-16T00:00:00Z'),
            end_date: new Date('2026-06-30T00:00:00Z'),
        }, now)).toThrow(/not started/);
        expect(() => voteService.assertElectionOpen({
            status: 'ACTIVE',
            start_date: new Date('2026-06-01T00:00:00Z'),
            end_date: new Date('2026-06-14T00:00:00Z'),
        }, now)).toThrow(/has ended/);
    });
});
describe('Biometric verification endpoint (retired)', () => {
    it('POST /api/v1/verification/biometric is no longer mounted', async () => {
        const response = await request(app)
            .post('/api/v1/verification/biometric')
            .send({ sessionId: 'x', voterId: 'y', biometricTemplateHash: 'a'.repeat(64) });

        expect(response.status).toBe(404);
    });
});
describe('Mock blockchain route (removed)', () => {
    it('POST /api/blockchain/query is no longer mounted', async () => {
        const response = await request(app)
            .post('/api/blockchain/query')
            .send({ fcn: 'ReadVote', args: ['x'] });

        expect(response.status).toBe(404);
    });
});
