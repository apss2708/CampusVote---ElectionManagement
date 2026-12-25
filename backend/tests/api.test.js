process.env.NODE_ENV = 'test';
process.env.USE_SQLITE = 'true';

const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../src/server');
const { sequelize } = require('../src/db');
const { District, Election, Candidate, AdminUser, Voter, RevokedToken, OutboxEvent, Participation, Student } = require('../src/models/index.js');
const { hashAadhaar } = require('../src/utils/aadhaar.js');
const { generateToken, revokeToken } = require('../src/middleware/auth.middleware.js');
const fabricService = require('../src/services/fabricService.js');
const AuditLogModel = require('../src/models/auditLog.model.js');
const voteService = require('../src/services/voteService.js');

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

describe('Vote Casting API', () => {
    let voterToken;
    let voterId;
    let castReceiptId;
    let castVoteId;

    beforeAll(async () => {
        const register = await request(app)
            .post('/api/v1/auth/signup-voter')
            .send({
                rollNumber: 'STU0002',
                email: 'vote@example.com',
                password: 'VotePass123',
                fullName: 'Vote Voter',
                aadharNumber: '222222222222',
            });

        expect(register.status).toBe(201);
        voterId = register.body?.voter?.voterId;
        expect(voterId).toBeTruthy();
        // Institutional signup is pending-approval; casting requires active.
        await Voter.update(
            { status: 'active', is_approved: true },
            { where: { voter_id: voterId } },
        );

        // Issue a real voter JWT through the same signer login routes use.
        voterToken = generateToken({ voterId, districtId: DISTRICT_ID, role: 'voter' });
    });

    describe('POST /api/v1/votes/cast', () => {
        const ballotPayload = () => ({
            electionId: ELECTION_ID,
            candidateId: CANDIDATE_ID,
            district: DISTRICT_ID,
            terminalId: TERMINAL_ID,
        });

        it('rejects unauthenticated vote casting', async () => {
            const response = await request(app)
                .post('/api/v1/votes/cast')
                .send(ballotPayload());

            expect(response.status).toBe(401);
        });

        it('rejects a body voterId that does not match the token', async () => {
            const response = await request(app)
                .post('/api/v1/votes/cast')
                .set('Authorization', `Bearer ${voterToken}`)
                .send({ ...ballotPayload(), voterId: DISTRICT_ID });

            expect(response.status).toBe(403);
        });

        it('rejects when the ledger says the voter already voted (fail closed)', async () => {
            const enabledSpy = jest.spyOn(fabricService, 'isEnabled').mockReturnValue(true);
            const statusSpy = jest.spyOn(fabricService, 'checkVoterStatus').mockResolvedValue({ hasVoted: true });
            try {
                const response = await request(app)
                    .post('/api/v1/votes/cast')
                    .set('Authorization', `Bearer ${voterToken}`)
                    .send(ballotPayload());

                expect(response.status).toBe(409);
            } finally {
                enabledSpy.mockRestore();
                statusSpy.mockRestore();
            }
        }, 30000);

        it('should cast a vote successfully', async () => {
            const enabledSpy = jest.spyOn(fabricService, 'isEnabled').mockReturnValue(true);
            const statusSpy = jest.spyOn(fabricService, 'checkVoterStatus').mockResolvedValue({ hasVoted: false });
            const submitSpy = jest.spyOn(fabricService, 'submitVote').mockResolvedValue({ txId: 'tx-anchor-1' });
            let response;
            try {
                response = await request(app)
                    .post('/api/v1/votes/cast')
                    .set('Authorization', `Bearer ${voterToken}`)
                    .send(ballotPayload());
            } finally {
                // Ledger payload must be an unlinkable anchor: ballot id,
                // election and receipt hash ONLY — never voter/candidate.
                const ledgerPayload = submitSpy.mock.calls[0]?.[0] || {};
                expect(Object.keys(ledgerPayload).sort()).toEqual(['ballotId', 'castDate', 'electionId', 'receiptHash']);
                const serialized = JSON.stringify(ledgerPayload);
                expect(serialized).not.toContain(voterId);
                expect(serialized).not.toContain(CANDIDATE_ID);
                expect(serialized).not.toContain(TERMINAL_ID);
                enabledSpy.mockRestore();
                statusSpy.mockRestore();
                submitSpy.mockRestore();
            }

            console.log('FULL RESPONSE:', JSON.stringify(response.body, null, 2));
            expect(response.status).toBe(201);
            expect(response.body.success).toBe(true);
            expect(response.body).toHaveProperty('voteId');
            castVoteId = response.body.voteId;
            castReceiptId = response.body.receipt?.receiptId;
            expect(castReceiptId).toMatch(/^[A-F0-9]{64}$/);
            // No fabricated ledger/ZKP claims in the cast response.
            expect(response.body.blockchainTxId).toBeUndefined();
            expect(response.body.receipt.zkpCommitment).toBeUndefined();
            expect(response.body.receipt.blockchainTxId).toBeUndefined();
        }, 30000);

        it('should prevent double voting', async () => {
            const response = await request(app)
                .post('/api/v1/votes/cast')
                .set('Authorization', `Bearer ${voterToken}`)
                .send(ballotPayload());

            expect(response.status).toBe(409);
            expect(response.body.error).toBeDefined();
        }, 30000);

        it('deferred ledger outbox payload contains no voter/candidate linkage', async () => {
            const reg = await request(app)
                .post('/api/v1/auth/signup-voter')
                .send({
                    rollNumber: 'STU0005',
                    email: 'deferred@example.com',
                    password: 'DeferredPass123',
                    fullName: 'Deferred Voter',
                    aadharNumber: '444444444444',
                    districtId: DISTRICT_ID,
                });
            const voter2Id = reg.body?.voter?.voterId;
            expect(reg.status).toBe(201);
            expect(voter2Id).toBeTruthy();
            await Voter.update(
                { status: 'active', is_approved: true },
                { where: { voter_id: voter2Id } },
            );
            const token2 = generateToken({ voterId: voter2Id, districtId: DISTRICT_ID, role: 'voter' });

            const enabledSpy = jest.spyOn(fabricService, 'isEnabled').mockReturnValue(true);
            const statusSpy = jest.spyOn(fabricService, 'checkVoterStatus').mockResolvedValue({ hasVoted: false });
            const submitSpy = jest.spyOn(fabricService, 'submitVote').mockRejectedValue(new Error('fabric down'));
            try {
                const response = await request(app)
                    .post('/api/v1/votes/cast')
                    .set('Authorization', `Bearer ${token2}`)
                    .send({
                        electionId: ELECTION_ID,
                        candidateId: CANDIDATE_ID,
                        district: DISTRICT_ID,
                        terminalId: TERMINAL_ID,
                    });
                expect(response.status).toBe(201);

                const participation = await Participation.findOne({ where: { voter_id: voter2Id, election_id: ELECTION_ID } });
                expect(participation).toBeTruthy();

                const outbox = await OutboxEvent.findOne({
                    order: [['created_at', 'DESC']],
                });
                expect(outbox).toBeTruthy();
                const payloadJson = JSON.stringify(outbox.payload || {});
                expect(payloadJson).not.toContain(voter2Id);
                expect(payloadJson).not.toContain(CANDIDATE_ID);
                expect(payloadJson).not.toContain(participation.participation_id);
                expect(payloadJson).not.toContain(TERMINAL_ID);
                expect(outbox.payload.ballotId).toBe(response.body.voteId);
            } finally {
                enabledSpy.mockRestore();
                statusSpy.mockRestore();
                submitSpy.mockRestore();
            }
        }, 30000);
    });

    it('allows the same voter in a second election (has_voted is not global)', async () => {
        const ELECTION2_ID = '22222222-2222-4222-8222-222222222222';
        const CANDIDATE2_ID = '33333333-3333-4333-8333-333333333333';
        await Election.create({
            election_id: ELECTION2_ID,
            name: 'Second Test Election',
            description: 'Multi-election participation check',
            election_type: 'INSTITUTIONAL',
            start_date: new Date(Date.now() - 60 * 60 * 1000),
            end_date: new Date(Date.now() + 60 * 60 * 1000),
            status: 'ACTIVE',
            districtId: DISTRICT_ID,
        });
        await Candidate.create({
            candidate_id: CANDIDATE2_ID,
            election_id: ELECTION2_ID,
            district_id: DISTRICT_ID,
            full_name: 'Second Candidate',
            party_name: 'Other Front',
            party_symbol: 'OF',
            status: 'active',
        });

        const before = await request(app)
            .get(`/api/v1/votes/status/${voterId}/${ELECTION2_ID}`)
            .set('Authorization', `Bearer ${voterToken}`);
        expect(before.status).toBe(200);
        expect(before.body.hasVoted).toBe(false);

        const cast = await request(app)
            .post('/api/v1/votes/cast')
            .set('Authorization', `Bearer ${voterToken}`)
            .send({
                electionId: ELECTION2_ID,
                candidateId: CANDIDATE2_ID,
                district: DISTRICT_ID,
                terminalId: TERMINAL_ID,
            });
        expect(cast.status).toBe(201);

        const after = await request(app)
            .get(`/api/v1/votes/status/${voterId}/${ELECTION2_ID}`)
            .set('Authorization', `Bearer ${voterToken}`);
        expect(after.body.hasVoted).toBe(true);
    }, 30000);

    describe('GET /api/v1/votes/verify/:receiptId', () => {
        it('verifies a cast ballot receipt without leaking voter or choice', async () => {
            const response = await request(app)
                .get(`/api/v1/votes/verify/${castReceiptId}`);

            expect(response.status).toBe(200);
            expect(response.body.verified).toBe(true);
            expect(response.body.vote.ballotId).toBe(castVoteId);
            expect(response.body.vote.electionId).toBe(ELECTION_ID);
            expect(response.body.vote.castDate).toBeTruthy();
            // The whole point of the split: verification output must not
            // contain the voter, the chosen candidate, or a terminal.
            const serialized = JSON.stringify(response.body);
            expect(serialized).not.toContain(voterId);
            expect(serialized).not.toContain(CANDIDATE_ID);
            expect(serialized).not.toContain(TERMINAL_ID);
            expect(response.body.vote.candidateId).toBeUndefined();
            expect(response.body.vote.voterId).toBeUndefined();
        });

        it('rejects an unknown receipt', async () => {
            const response = await request(app)
                .get(`/api/v1/votes/verify/${'f'.repeat(64)}`);

            expect(response.status).toBe(404);
            expect(response.body.verified).toBe(false);
        });
    });

    describe('GET /api/v1/votes/status/:voterId/:electionId', () => {
        it('should return voter status', async () => {
            const response = await request(app)
                .get(`/api/v1/votes/status/${voterId}/${ELECTION_ID}`)
                .set('Authorization', `Bearer ${voterToken}`);

            expect(response.status).toBe(200);
            expect(response.body.hasVoted).toBe(true);
            expect(response.body.participation).toBeTruthy();
        });

        it('rejects unauthenticated status checks', async () => {
            const response = await request(app)
                .get(`/api/v1/votes/status/${voterId}/${ELECTION_ID}`);

            expect(response.status).toBe(401);
        });

        it('rejects status checks for another voter', async () => {
            const response = await request(app)
                .get(`/api/v1/votes/status/${DISTRICT_ID}/${ELECTION_ID}`)
                .set('Authorization', `Bearer ${voterToken}`);

            expect(response.status).toBe(403);
        });
    });

    describe('GET /api/v1/results/:electionId/export', () => {
        it('rejects export with a voter token', async () => {
            const response = await request(app)
                .get(`/api/v1/results/${ELECTION_ID}/export`)
                .set('Authorization', `Bearer ${voterToken}`);

            expect(response.status).toBe(403);
        });

        it('allows export with an admin token', async () => {
            const token = await adminBearerToken();

            const response = await request(app)
                .get(`/api/v1/results/${ELECTION_ID}/export`)
                .set('Authorization', `Bearer ${token}`);

            expect(response.status).toBe(200);
        });
    });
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

describe('CSRF guard (cookie sessions, all roles)', () => {
    let agent;
    let csrfToken;
    let csrfVoterId;
    let bearerVoterId;

    beforeAll(async () => {
        process.env.ENFORCE_CSRF = 'true';
        const passwordHash = await bcrypt.hash('CsrfPass123', 12);
        const v1 = await Voter.create({
            email: 'csrf@example.com',
            password: passwordHash,
            full_name: 'Csrf Voter',
            aadhar_hash: hashAadhaar('343434343434'),
            district_id: DISTRICT_ID,
            status: 'active',
            is_approved: true,
        });
        csrfVoterId = v1.voter_id;
        const v2 = await Voter.create({
            email: 'csrf2@example.com',
            password: passwordHash,
            full_name: 'Csrf Bearer Voter',
            aadhar_hash: hashAadhaar('454545454545'),
            district_id: DISTRICT_ID,
            status: 'active',
            is_approved: true,
        });
        bearerVoterId = v2.voter_id;
        agent = request.agent(app);
        const login = await agent
            .post('/api/v1/auth/login-email')
            .send({ email: 'csrf@example.com', password: 'CsrfPass123' });
        expect(login.status).toBe(200);
        csrfToken = login.body.csrfToken;
        expect(csrfToken).toBeTruthy();
    });

    afterAll(() => {
        delete process.env.ENFORCE_CSRF;
    });

    const castBody = () => ({
        electionId: ELECTION_ID,
        candidateId: CANDIDATE_ID,
        district: DISTRICT_ID,
        terminalId: TERMINAL_ID,
    });

    it('rejects cookie-authenticated cast without CSRF header', async () => {
        const response = await agent.post('/api/v1/votes/cast').send(castBody());
        expect(response.status).toBe(403);
        expect(response.body.code).toBe('CSRF_VALIDATION_FAILED');
    });

    it('rejects cookie-authenticated cast with a forged CSRF header', async () => {
        const response = await agent
            .post('/api/v1/votes/cast')
            .set('x-csrf-token', 'deadbeef'.repeat(8))
            .send(castBody());
        expect(response.status).toBe(403);
        expect(response.body.code).toBe('CSRF_VALIDATION_FAILED');
    });

    it('allows safe methods without CSRF header', async () => {
        const response = await agent.get(`/api/v1/votes/status/${csrfVoterId}/${ELECTION_ID}`);
        expect(response.status).toBe(200);
    });

    it('allows cookie cast with the issued CSRF token', async () => {
        const response = await agent
            .post('/api/v1/votes/cast')
            .set('x-csrf-token', csrfToken)
            .send(castBody());
        expect(response.status).toBe(201);
    }, 30000);

    it('bearer-token clients are exempt by policy (no CSRF header needed)', async () => {
        const token = generateToken({ voterId: bearerVoterId, districtId: DISTRICT_ID, role: 'voter' });
        const response = await request(app)
            .post('/api/v1/votes/cast')
            .set('Authorization', `Bearer ${token}`)
            .send(castBody());
        expect(response.status).toBe(201);
    }, 30000);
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

describe('Results publication policy', () => {
    it('public results are hidden until COMPLETED (all public endpoints), then visible, then hidden on CANCELLED', async () => {
        const pub = await request(app).get(`/api/v1/results/${ELECTION_ID}`);
        expect(pub.status).toBe(403);
        expect(pub.body.code).toBe('RESULTS_NOT_PUBLISHED');

        const legacy = await request(app).get(`/api/v1/votes/results/${ELECTION_ID}`);
        expect(legacy.status).toBe(403);
        expect(legacy.body.code).toBe('RESULTS_NOT_PUBLISHED');

        const district = await request(app).get(`/api/v1/results/${ELECTION_ID}/district/${DISTRICT_ID}`);
        expect(district.status).toBe(403);

        const runoff = await request(app).get(`/api/v1/results/${ELECTION_ID}/runoff`);
        expect(runoff.status).toBe(403);

        await Election.update({ status: 'COMPLETED' }, { where: { election_id: ELECTION_ID } });
        const published = await request(app).get(`/api/v1/results/${ELECTION_ID}`);
        expect(published.status).toBe(200);
        expect(published.body.success).toBe(true);
        const total = (published.body.results || []).reduce((sum, r) => sum + (r.voteCount || 0), 0);
        expect(total).toBeGreaterThan(0);

        const legacyPublished = await request(app).get(`/api/v1/votes/results/${ELECTION_ID}`);
        expect(legacyPublished.status).toBe(200);

        await Election.update({ status: 'CANCELLED' }, { where: { election_id: ELECTION_ID } });
        const afterCancel = await request(app).get(`/api/v1/results/${ELECTION_ID}`);
        expect(afterCancel.status).toBe(403);
        expect(afterCancel.body.code).toBe('RESULTS_NOT_PUBLISHED');

        await Election.update({ status: 'ACTIVE' }, { where: { election_id: ELECTION_ID } });
    }, 30000);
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

describe('Mock blockchain route (removed)', () => {
    it('POST /api/blockchain/query is no longer mounted', async () => {
        const response = await request(app)
            .post('/api/blockchain/query')
            .send({ fcn: 'ReadVote', args: ['x'] });

        expect(response.status).toBe(404);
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

describe('WebSocket tenant isolation (real sockets, Phase 5)', () => {
    const http = require('http');
    const WebSocket = require('ws');
    const { initWebSocketServer, broadcastMessage } = require('../src/services/websocket.service.js');

    const ADMIN_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    const ADMIN_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
    let server;
    let wss;
    let port;
    const clients = [];

    const connect = (token) => new Promise((resolve, reject) => {
        const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`, {
            headers: { Authorization: `Bearer ${token}` },
        });
        const received = [];
        ws.on('message', (data) => {
            try { received.push(JSON.parse(String(data))); } catch { /* ignore */ }
        });
        ws.on('open', () => resolve({ ws, received }));
        ws.on('error', reject);
        clients.push(ws);
    });

    const waitFor = async (received, type, timeoutMs = 3000) => {
        const start = Date.now();
        while (Date.now() - start < timeoutMs) {
            if (received.some((m) => m.type === type)) return true;
            await new Promise((r) => setTimeout(r, 25));
        }
        return received.some((m) => m.type === type);
    };

    beforeAll(async () => {
        server = http.createServer();
        wss = initWebSocketServer(server);
        await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
        port = server.address().port;
    });

    afterAll(async () => {
        clients.forEach((ws) => { try { ws.terminate(); } catch { /* gone */ } });
        if (wss) await new Promise((resolve) => wss.close(() => resolve()));
        await Promise.race([
            new Promise((resolve) => server.close(resolve)),
            new Promise((resolve) => setTimeout(resolve, 2000)),
        ]);
    });

    it('STUDENT_CREATED reaches only the owning admin (and SUPER_ADMIN), not another tenant admin', async () => {
        const a = await connect(generateToken({ adminId: ADMIN_A, role: 'admin', adminRole: 'ELECTION_OFFICER', districtId: DISTRICT_ID }));
        const b = await connect(generateToken({ adminId: ADMIN_B, role: 'admin', adminRole: 'ELECTION_OFFICER', districtId: DISTRICT_ID }));
        const sup = await connect(generateToken({ adminId: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc', role: 'admin', adminRole: 'SUPER_ADMIN', districtId: null }));

        broadcastMessage('STUDENT_CREATED', {
            student_id: 's1', roll_number: 'STU9001', name: 'Scoped Student',
            department: 'CS', course: 'B.Tech', program: 'Regular', admin_id: ADMIN_A,
        }, ['admin'], { adminId: ADMIN_A });

        expect(await waitFor(a.received, 'STUDENT_CREATED')).toBe(true);
        expect(await waitFor(sup.received, 'STUDENT_CREATED')).toBe(true);
        await new Promise((r) => setTimeout(r, 250));
        expect(b.received.some((m) => m.type === 'STUDENT_CREATED')).toBe(false);
    }, 15000);

    it('SOS_ALERT reaches only same-district clients (and SUPER_ADMIN)', async () => {
        const D1 = DISTRICT_ID;
        const D2 = 'e6d5fa69-2142-4e26-b7aa-8e5177a3d7cc';
        const a = await connect(generateToken({ adminId: ADMIN_A, role: 'admin', adminRole: 'ELECTION_OFFICER', districtId: D1 }));
        const b = await connect(generateToken({ adminId: ADMIN_B, role: 'admin', adminRole: 'ELECTION_OFFICER', districtId: D2 }));

        broadcastMessage('SOS_ALERT', { districtId: D1, reason: 'HELP_REQUEST' }, undefined, { districtId: D1 });

        expect(await waitFor(a.received, 'SOS_ALERT')).toBe(true);
        await new Promise((r) => setTimeout(r, 250));
        expect(b.received.some((m) => m.type === 'SOS_ALERT')).toBe(false);
    }, 15000);
});

afterAll(async () => {
    await sequelize.close();
});
