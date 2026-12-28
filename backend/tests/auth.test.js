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

describe('Authentication API', () => {
    beforeAll(async () => {
        await seedCoreData();
    });

        it('should register a new voter', async () => {
            const response = await request(app)
            .post('/api/v1/auth/signup-voter')
                .send({
                    rollNumber: 'STU0001',
                    email: 'voter@example.com',
                    password: 'TestPass123',
                    fullName: 'Test Voter',
                    aadharNumber: '123456789012',
                });

            console.log('Response status:', response.status);
        console.log('Response body:', JSON.stringify(response.body, null, 2));
        expect(response.status).toBe(201);
        expect(response.body.success).toBe(true);
        expect(response.body.voter).toHaveProperty('voterId');
        });

        it('should reject duplicate Aadhar number', async () => {
        await request(app)
            .post('/api/v1/auth/signup-voter')
            .send({
                rollNumber: 'STU0003',
                email: 'dup2@example.com',
                password: 'DupPass456',
                fullName: 'Duplicate Voter 2',
                aadharNumber: '999999999999',
                districtId: DISTRICT_ID,
            });
            const response = await request(app)
                .post('/api/v1/auth/signup-voter')
                .send({
                    rollNumber: 'STU0004',
                    email: 'dup3@example.com',
                    password: 'DupPass789',
                    fullName: 'Duplicate Voter 2',
                    aadharNumber: '999999999999',
                    districtId: DISTRICT_ID,
                });

        console.log('Response:', JSON.stringify(response.body, null, 2));
            expect(response.status).toBe(409);
            expect(response.body.error).toBeDefined();
        });

    describe('POST /api/v1/auth/biometric (removed)', () => {
        it('no longer authenticates anyone', async () => {
            const response = await request(app)
                .post('/api/v1/auth/biometric')
                .send({
                    biometricTemplate: 'test_biometric_hash',
                    terminalId: TERMINAL_ID,
                });

            expect(response.status).toBe(404);
        });
    });

    describe('POST /api/v1/auth/admin/login', () => {
        it('should login admin with valid credentials', async () => {
            const response = await request(app)
                .post('/api/v1/auth/admin/login')
                .send({
                    username: 'admin',
                    password: 'admin123',
                });

            expect(response.status).toBe(200);
            expect(response.body.success).toBe(true);
            // Browser login is cookie-only: no JWT in JSON.
            expect(response.body.token).toBeUndefined();
            expect(cookieValueOf(response, 'auth_token')).toBeTruthy();
        });

        it('should reject invalid admin credentials', async () => {
            const response = await request(app)
                .post('/api/v1/auth/admin/login')
                .send({
                    username: 'admin',
                    password: 'wrongpassword',
                });

            expect(response.status).toBe(401);
        expect(response.body.error).toBeDefined();
        });
    });
});
describe('Retired POST /api/v1/auth/register-voter (Phase 3)', () => {
    it('returns 410 and cannot create an active/approved voter or claim an Aadhaar', async () => {
        const aadhaar = '777777777777';
        const before = await Voter.findOne({ where: { aadhar_hash: hashAadhaar(aadhaar) } });
        expect(before).toBeNull();

        const response = await request(app)
            .post('/api/v1/auth/register-voter')
            .send({
                aadharNumber: aadhaar,
                fullName: 'Legacy Squatter',
                districtId: DISTRICT_ID,
                rollNumber: 'STU0001',
            });

        expect(response.status).toBe(410);
        expect(response.body.code).toBe('REGISTRATION_RETIRED');
        const after = await Voter.findOne({ where: { aadhar_hash: hashAadhaar(aadhaar) } });
        expect(after).toBeNull();
    });
});
describe('Password change revokes all sessions', () => {
    it('kills refresh + access tokens; new password logs in', async () => {
        const passwordHash = await bcrypt.hash('OldPass1234', 12);
        const voter = await Voter.create({
            email: 'pwrevoke@example.com',
            password: passwordHash,
            full_name: 'Pw Revoke Voter',
            aadhar_hash: hashAadhaar('565656565656'),
            district_id: DISTRICT_ID,
            status: 'active',
            is_approved: true,
        });
        const agent = request.agent(app);
        const login = await agent
            .post('/api/v1/auth/login-email')
            .send({ email: 'pwrevoke@example.com', password: 'OldPass1234' });
        expect(login.status).toBe(200);

        const changed = await agent
            .post('/api/v1/auth/change-password')
            .send({ currentPassword: 'OldPass1234', newPassword: 'NewPass1234' });
        expect(changed.status).toBe(200);
        expect(changed.body.sessionsRevoked).toBe(true);

        const refresh = await agent.post('/api/v1/auth/refresh');
        expect(refresh.status).toBe(401);

        const relogin = await agent
            .post('/api/v1/auth/login-email')
            .send({ email: 'pwrevoke@example.com', password: 'NewPass1234' });
        expect(relogin.status).toBe(200);
    });
});
describe('Admin bootstrap gate (production)', () => {
    const origNodeEnv = process.env.NODE_ENV;
    const bootBody = (username) => ({
        username,
        email: `${username}@example.com`,
        password: 'Bootstrap123',
        role: 'SUPER_ADMIN',
    });

    beforeAll(async () => {
        await AdminUser.destroy({ where: {} });
        process.env.NODE_ENV = 'production';
        delete process.env.ADMIN_BOOTSTRAP_TOKEN;
    });

    afterAll(async () => {
        process.env.NODE_ENV = origNodeEnv;
        delete process.env.ADMIN_BOOTSTRAP_TOKEN;
        const passwordHash = await bcrypt.hash('admin123', 12);
        await AdminUser.create({
            username: 'admin',
            email: 'admin@example.com',
            password_hash: passwordHash,
            role: 'SUPER_ADMIN',
            district_id: DISTRICT_ID,
            is_active: true,
        });
    });

    it('is closed in production without a bootstrap token', async () => {
        const response = await request(app)
            .post('/api/v1/auth/admin/register')
            .set('x-forwarded-proto', 'https')
            .send(bootBody('bootone'));
        expect(response.status).toBe(403);
    });

    it('rejects a wrong bootstrap token', async () => {
        process.env.ADMIN_BOOTSTRAP_TOKEN = 'test-bootstrap-secret';
        const response = await request(app)
            .post('/api/v1/auth/admin/register')
            .set('x-forwarded-proto', 'https')
            .set('x-bootstrap-token', 'wrong-token')
            .send(bootBody('boottwo'));
        expect(response.status).toBe(403);
    });

    it('allows exactly one concurrent bootstrap with the correct token', async () => {
        process.env.ADMIN_BOOTSTRAP_TOKEN = 'test-bootstrap-secret';
        const [a, b] = await Promise.all([
            request(app).post('/api/v1/auth/admin/register').set('x-forwarded-proto', 'https').set('x-bootstrap-token', 'test-bootstrap-secret').send(bootBody('raceone')),
            request(app).post('/api/v1/auth/admin/register').set('x-forwarded-proto', 'https').set('x-bootstrap-token', 'test-bootstrap-secret').send(bootBody('racetwo')),
        ]);
        const statuses = [a.status, b.status].sort();
        expect(statuses).toEqual([201, 401]);
    });
});
