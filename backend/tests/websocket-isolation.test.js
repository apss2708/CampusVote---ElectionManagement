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
