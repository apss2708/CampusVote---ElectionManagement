const { redactValue, REDACTED } = require('../src/utils/redact');

describe('redactValue', () => {
    it('redacts sensitive keys at any depth', () => {
        const input = {
            user: 'u1',
            password: 'hunter2',
            nested: {
                Authorization: 'Bearer abc',
                list: [{ token: 't-1' }, { ok: 1 }],
                aadharNumber: '123456789012',
            },
        };
        const out = redactValue(input);
        expect(out.user).toBe('u1');
        expect(out.password).toBe(REDACTED);
        expect(out.nested.Authorization).toBe(REDACTED);
        expect(out.nested.list[0].token).toBe(REDACTED);
        expect(out.nested.list[1].ok).toBe(1);
        expect(out.nested.aadharNumber).toBe(REDACTED);
        // original untouched
        expect(input.password).toBe('hunter2');
    });

    it('is case-insensitive and matches substrings like csrfToken/apiKey', () => {
        const out = redactValue({ CSRF_TOKEN: 'x', apiKey: 'y', keep: 'z', mysecretstash: 'w' });
        expect(out.CSRF_TOKEN).toBe(REDACTED);
        expect(out.apiKey).toBe(REDACTED);
        expect(out.keep).toBe('z');
        expect(out.mysecretstash).toBe(REDACTED);
    });

    it('passes through primitives and caps depth', () => {
        expect(redactValue('plain')).toBe('plain');
        expect(redactValue(42)).toBe(42);
        expect(redactValue(null)).toBeNull();
        let deep = { password: 'x' };
        for (let i = 0; i < 20; i += 1) deep = { a: deep };
        expect(() => redactValue(deep)).not.toThrow();
    });
});
