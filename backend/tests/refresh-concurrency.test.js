/**
 * Concurrent rotation of the SAME refresh token (two tabs racing):
 * exactly one may succeed; the loser must trigger reuse handling that
 * revokes the whole family (strict posture — the frontend serializes
 * legitimate multi-tab refreshes with the Web Locks API so this path
 * means replay, not a race between honest tabs).
 */
process.env.NODE_ENV = 'test';
process.env.USE_SQLITE = 'true';
process.env.SQLITE_STORAGE = '/tmp/cv-refresh-concurrency.sqlite';

const fs = require('fs');
try { fs.unlinkSync(process.env.SQLITE_STORAGE); } catch { /* fresh */ }

const { sequelize } = require('../src/db/index.js');
const { RefreshToken } = require('../src/models/index.js');
const { issueRefreshToken, rotateRefreshToken } = require('../src/services/refreshToken.service.js');

const VOTER_ID = '11111111-1111-4111-8111-111111111111';

describe('concurrent refresh rotation', () => {
    beforeAll(async () => {
        await sequelize.sync({ force: true });
    });

    afterAll(async () => {
        await sequelize.close();
    });

    it('exactly one of two simultaneous rotations succeeds and the family ends revoked', async () => {
        const issued = await issueRefreshToken({ subjectType: 'voter', subjectId: VOTER_ID });

        const results = await Promise.allSettled([
            rotateRefreshToken(issued.token),
            rotateRefreshToken(issued.token),
        ]);

        const fulfilled = results.filter((r) => r.status === 'fulfilled');
        const rejected = results.filter((r) => r.status === 'rejected');
        expect(fulfilled).toHaveLength(1);
        expect(rejected).toHaveLength(1);
        expect(rejected[0].reason.code).toBe('REFRESH_REUSE_DETECTED');

        // Strict posture: the loser's reuse detection revokes the whole
        // family, including the winner's freshly issued successor.
        const familyRows = await RefreshToken.findAll({ where: { family_id: issued.familyId } });
        expect(familyRows.length).toBeGreaterThanOrEqual(2);
        expect(familyRows.every((r) => r.revoked_at)).toBe(true);

        // And the winner's successor is therefore also dead.
        await expect(rotateRefreshToken(fulfilled[0].value.token))
            .rejects.toMatchObject({ code: 'REFRESH_REUSE_DETECTED' });
    });

    it('sequential rotation still works for a single client', async () => {
        const issued = await issueRefreshToken({ subjectType: 'voter', subjectId: VOTER_ID });
        const once = await rotateRefreshToken(issued.token);
        const twice = await rotateRefreshToken(once.token);
        expect(twice.token).toBeTruthy();
        expect(twice.familyId).toBe(issued.familyId);
    });
});
