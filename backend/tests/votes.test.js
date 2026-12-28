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
