const { audienceForType, isClientInScope } = require('../src/services/websocket.service.js');

describe('WebSocket audience policy', () => {
    it('never includes voter clients by default', () => {
        for (const type of ['VOTE_CAST', 'VOTE_TALLY', 'FRAUD_ALERT', 'SOMETHING_ELSE']) {
            expect(audienceForType(type)).not.toContain('voter');
        }
    });

    it('vote and fraud events go to admin+observer', () => {
        expect(audienceForType('VOTE_CAST')).toEqual(['admin', 'observer']);
        expect(audienceForType('FRAUD_ALERT')).toEqual(['admin', 'observer']);
    });

    it('SOS also reaches supervisors (booth staff), never voters', () => {
        expect(audienceForType('SOS_ALERT')).toEqual(['admin', 'observer', 'supervisor']);
    });

    it('student-record events are admin-only', () => {
        expect(audienceForType('STUDENT_CREATED')).toEqual(['admin']);
        expect(audienceForType('STUDENT_DELETED')).toEqual(['admin']);
        expect(audienceForType('STUDENTS_REFRESHED')).toEqual(['admin']);
    });

    it('tenant scope: owning admin and SUPER_ADMIN pass, other admins do not', () => {
        const owner = { role: 'admin', adminId: 'A', adminRole: 'ELECTION_OFFICER', districtId: 'D1' };
        const other = { role: 'admin', adminId: 'B', adminRole: 'ELECTION_OFFICER', districtId: 'D1' };
        const sup = { role: 'admin', adminId: 'S', adminRole: 'SUPER_ADMIN', districtId: null };
        expect(isClientInScope(owner, { adminId: 'A' })).toBe(true);
        expect(isClientInScope(other, { adminId: 'A' })).toBe(false);
        expect(isClientInScope(sup, { adminId: 'A' })).toBe(true);
    });

    it('tenant scope: district scope admits only that district (or SUPER_ADMIN)', () => {
        const same = { role: 'admin', adminId: 'A', adminRole: 'ELECTION_OFFICER', districtId: 'D1' };
        const foreign = { role: 'admin', adminId: 'B', adminRole: 'ELECTION_OFFICER', districtId: 'D2' };
        const sup = { role: 'admin', adminId: 'S', adminRole: 'SUPER_ADMIN' };
        expect(isClientInScope(same, { districtId: 'D1' })).toBe(true);
        expect(isClientInScope(foreign, { districtId: 'D1' })).toBe(false);
        expect(isClientInScope(sup, { districtId: 'D1' })).toBe(true);
        expect(isClientInScope(same, undefined)).toBe(true);
        expect(isClientInScope(null, { districtId: 'D1' })).toBe(false);
    });
});
