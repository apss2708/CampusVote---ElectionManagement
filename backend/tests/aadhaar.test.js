const { hashAadhaar, normalizeAadhaar } = require('../src/utils/aadhaar');

describe('aadhaar hashing', () => {
    const KEY = 'unit-test-key';
    const AADHAAR = '123456789012';

    it('normalizes whitespace and rejects non-12-digit input', () => {
        expect(normalizeAadhaar('1234 5678 9012')).toBe(AADHAAR);
        expect(normalizeAadhaar('12345')).toBeNull();
        expect(normalizeAadhaar('abcdefghijkl')).toBeNull();
        expect(normalizeAadhaar(null)).toBeNull();
        expect(normalizeAadhaar(undefined)).toBeNull();
    });

    it('produces a deterministic 64-char hex HMAC', () => {
        const h1 = hashAadhaar(AADHAAR, KEY);
        const h2 = hashAadhaar('1234 5678 9012', KEY);
        expect(h1).toMatch(/^[a-f0-9]{64}$/);
        expect(h1).toBe(h2);
    });

    it('never equals or contains the raw number, and is key-dependent', () => {
        const h = hashAadhaar(AADHAAR, KEY);
        expect(h).not.toBe(AADHAAR);
        expect(h).not.toContain(AADHAAR);
        expect(hashAadhaar(AADHAAR, 'other-key')).not.toBe(h);
        expect(hashAadhaar('999999999999', KEY)).not.toBe(h);
    });

    it('returns null for invalid input instead of hashing garbage', () => {
        expect(hashAadhaar('not-a-number', KEY)).toBeNull();
        expect(hashAadhaar('', KEY)).toBeNull();
    });
});
