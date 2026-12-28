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

describe('HttpOnly cookie session', () => {
    let agent;
    let cookieVoterId;

    beforeAll(async () => {
        const passwordHash = await bcrypt.hash('CookiePass123', 12);
        const voter = await Voter.create({
            email: 'cookie@example.com',
            password: passwordHash,
            full_name: 'Cookie Voter',
            aadhar_hash: hashAadhaar('121212121212'),
            district_id: DISTRICT_ID,
            status: 'active',
            is_approved: true,
        });
        cookieVoterId = voter.voter_id;
        agent = request.agent(app);
    });

    it('login sets an HttpOnly auth_token cookie', async () => {
        const response = await agent
            .post('/api/v1/auth/login-email')
            .send({ email: 'cookie@example.com', password: 'CookiePass123' });

        expect(response.status).toBe(200);
        expect(response.body.token).toBeUndefined();
        const setCookie = (response.headers['set-cookie'] || []).join('; ');
        expect(setCookie).toContain('auth_token=');
        expect(setCookie).toContain('HttpOnly');
    });

    it('cookie alone authenticates a protected route (no Authorization header)', async () => {
        const response = await agent
            .get(`/api/v1/votes/status/${cookieVoterId}/${ELECTION_ID}`);

        expect(response.status).toBe(200);
        expect(response.body.hasVoted).toBe(false);
    });

    it('logout clears the cookie and ends the session', async () => {
        const relogin = await agent
            .post('/api/v1/auth/login-email')
            .send({ email: 'cookie@example.com', password: 'CookiePass123' });
        // The pre-logout credential is the cookie's JWT value itself.
        const bearerToken = cookieValueOf(relogin, 'auth_token');
        expect(bearerToken).toBeTruthy();

        const out = await agent.post('/api/v1/auth/logout');
        expect(out.status).toBe(200);
        const setCookie = (out.headers['set-cookie'] || []).join('; ');
        expect(setCookie).toMatch(/auth_token=;|auth_token=.*Max-Age=0|auth_token=.*Expires=Thu, 01 Jan 1970/);

        const after = await agent.get(`/api/v1/votes/status/${cookieVoterId}/${ELECTION_ID}`);
        expect(after.status).toBe(401);

        // Revocation persists in the database (survives restarts), not memory:
        const revokedCount = await RevokedToken.count();
        expect(revokedCount).toBeGreaterThan(0);

        // ...and the pre-logout bearer token stays rejected even though
        // it is nowhere in this process's memory any more.
        const reused = await request(app)
            .get(`/api/v1/votes/status/${cookieVoterId}/${ELECTION_ID}`)
            .set('Authorization', `Bearer ${bearerToken}`);
        expect(reused.status).toBe(401);
    });
});
describe('Refresh-token rotation', () => {
    const refreshCookieOf = (res) => {
        const all = (res.headers['set-cookie'] || []).join('; ');
        const m = all.match(/refresh_token=([^;]+)/);
        return m ? m[1] : null;
    };

    it('login issues a refresh cookie and rotation replaces it', async () => {
        const agent = request.agent(app);
        const login = await agent
            .post('/api/v1/auth/login-email')
            .send({ email: 'cookie@example.com', password: 'CookiePass123' });
        expect(login.status).toBe(200);
        const refresh1 = refreshCookieOf(login);
        expect(refresh1).toBeTruthy();
        expect((login.headers['set-cookie'] || []).join('; ')).toContain('refresh_token=');
        expect((login.headers['set-cookie'] || []).join('; ')).toContain('HttpOnly');

        const rotated = await agent.post('/api/v1/auth/refresh');
        expect(rotated.status).toBe(200);
        const refresh2 = refreshCookieOf(rotated);
        expect(refresh2).toBeTruthy();
        expect(refresh2).not.toBe(refresh1);
        expect(rotated.body.token).toBeUndefined();

        // Reusing the rotated-out token is detected as reuse and kills
        // the whole family (including the freshly issued token).
        const reuse = await request(app)
            .post('/api/v1/auth/refresh')
            .set('Cookie', `refresh_token=${refresh1}`);
        expect(reuse.status).toBe(401);
        expect(reuse.body.code).toBe('REFRESH_REUSE_DETECTED');

        const afterReuse = await agent.post('/api/v1/auth/refresh');
        expect(afterReuse.status).toBe(401);
    });

    it('logout revokes the refresh family', async () => {
        const agent = request.agent(app);
        const login = await agent
            .post('/api/v1/auth/login-email')
            .send({ email: 'cookie@example.com', password: 'CookiePass123' });
        expect(login.status).toBe(200);
        const out = await agent.post('/api/v1/auth/logout');
        expect(out.status).toBe(200);
        const refresh = await agent.post('/api/v1/auth/refresh');
        expect(refresh.status).toBe(401);
    });
});
describe('Explicit bearer token-exchange (non-browser flow)', () => {
    it('mints a voter Bearer token and sets no session cookies', async () => {
        const response = await request(app)
            .post('/api/v1/auth/token-exchange')
            .send({ email: 'cookie@example.com', password: 'CookiePass123' });

        expect(response.status).toBe(200);
        expect(response.body.token).toBeTruthy();
        expect(response.body.tokenType).toBe('Bearer');
        const setCookie = (response.headers['set-cookie'] || []).join('; ');
        expect(setCookie).not.toContain('auth_token=');
        expect(setCookie).not.toContain('refresh_token=');

        // The minted token authenticates API routes.
        const check = await request(app)
            .get('/api/v1/auth/verify')
            .set('Authorization', `Bearer ${response.body.token}`);
        expect(check.status).toBe(200);
        expect(check.body.valid).toBe(true);
    });

    it('mints an admin Bearer token from username credentials', async () => {
        const token = await adminBearerToken();
        expect(token).toBeTruthy();
    });

    it('rejects wrong passwords', async () => {
        const response = await request(app)
            .post('/api/v1/auth/token-exchange')
            .send({ email: 'cookie@example.com', password: 'WrongPass123' });
        expect(response.status).toBe(401);
    });
});
describe('Login-CSRF pre-auth guard (Origin / content-type)', () => {
    it('rejects credential posts from an untrusted Origin', async () => {
        const response = await request(app)
            .post('/api/v1/auth/login-email')
            .set('Origin', 'https://evil.example.com')
            .send({ email: 'cookie@example.com', password: 'CookiePass123' });
        expect(response.status).toBe(403);
        expect(response.body.code).toBe('ORIGIN_NOT_ALLOWED');
    });

    it('rejects non-JSON credential posts (form-encoded login CSRF shape)', async () => {
        const response = await request(app)
            .post('/api/v1/auth/login-email')
            .set('Content-Type', 'application/x-www-form-urlencoded')
            .send('email=cookie%40example.com&password=CookiePass123');
        expect(response.status).toBe(415);
    });
});
describe('GET /auth/verify honors DB revocation (manual JWT consumer)', () => {
    it('a revoked SUPER_ADMIN token is invalid at /verify, not just on protected routes', async () => {
        const token = generateToken({
            adminId: '99999999-9999-4999-8999-999999999999',
            role: 'admin',
            adminRole: 'SUPER_ADMIN',
            districtId: DISTRICT_ID,
        });
        const ok = await request(app)
            .get('/api/v1/auth/verify')
            .set('Authorization', `Bearer ${token}`);
        expect(ok.status).toBe(200);
        expect(ok.body.valid).toBe(true);

        await revokeToken(token);
        const revoked = await request(app)
            .get('/api/v1/auth/verify')
            .set('Authorization', `Bearer ${token}`);
        expect(revoked.status).toBe(401);
        expect(revoked.body.valid).toBe(false);
    });
});
