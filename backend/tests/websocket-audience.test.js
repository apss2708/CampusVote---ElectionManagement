const { audienceForType } = require('../src/services/websocket.service.js');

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
});
