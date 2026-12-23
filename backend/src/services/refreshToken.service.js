/**
 * Refresh-token service: opaque tokens, hashed at rest, single-use
 * with rotation and family-wide reuse detection.
 *
 * Access tokens are short-lived JWTs (15m by default); the refresh
 * token lives in an HttpOnly cookie scoped to /api/v1/auth and is
 * rotated on every use. Replaying a rotated-out token revokes the
 * entire family (all sessions descended from that login).
 */
const crypto = require('crypto');
const { RefreshToken } = require('../models/index.js');
const { sequelize } = require('../db/index.js');

const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const hashToken = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');
const generateToken = () => crypto.randomBytes(32).toString('hex');

class RefreshTokenError extends Error {
    constructor(message, code) {
        super(message);
        this.code = code;
    }
}

async function issueRefreshToken({ subjectType, subjectId, familyId = crypto.randomUUID() }) {
    const token = generateToken();
    const expiresAt = new Date(Date.now() + REFRESH_TTL_MS);
    await RefreshToken.create({
        token_hash: hashToken(token),
        family_id: familyId,
        subject_type: subjectType,
        subject_id: subjectId,
        expires_at: expiresAt,
    });
    return { token, familyId, expiresAt };
}

async function rotateRefreshToken(presented) {
    if (!presented) throw new RefreshTokenError('Refresh token is required', 'REFRESH_INVALID');

    // Reuse check OUTSIDE the rotation transaction: revoking a compromised
    // family must persist even though we then throw. (Inside a transaction,
    // the throw would roll the revocation back — the bug this avoids.)
    const existing = await RefreshToken.findByPk(hashToken(presented));
    if (existing && existing.revoked_at) {
        await RefreshToken.update(
            { revoked_at: new Date() },
            { where: { family_id: existing.family_id, revoked_at: null } }
        );
        throw new RefreshTokenError('Refresh token reuse detected; session family revoked', 'REFRESH_REUSE_DETECTED');
    }

    return sequelize.transaction(async (tx) => {
        const row = await RefreshToken.findByPk(hashToken(presented), {
            transaction: tx,
            lock: tx.LOCK.UPDATE,
        });
        if (!row) throw new RefreshTokenError('Refresh token not recognized', 'REFRESH_INVALID');
        if (row.revoked_at) {
            // Lost a concurrent rotation race; the winner already rotated.
            throw new RefreshTokenError('Refresh token reuse detected; session family revoked', 'REFRESH_REUSE_DETECTED');
        }
        if (new Date(row.expires_at) < new Date()) {
            throw new RefreshTokenError('Refresh token expired', 'REFRESH_EXPIRED');
        }

        const token = generateToken();
        const newHash = hashToken(token);
        const expiresAt = new Date(Date.now() + REFRESH_TTL_MS);
        await RefreshToken.create({
            token_hash: newHash,
            family_id: row.family_id,
            subject_type: row.subject_type,
            subject_id: row.subject_id,
            expires_at: expiresAt,
        }, { transaction: tx });
        await row.update(
            { revoked_at: new Date(), replaced_by_hash: newHash },
            { transaction: tx }
        );

        return {
            token,
            familyId: row.family_id,
            subjectType: row.subject_type,
            subjectId: row.subject_id,
        };
    });
}

async function revokeFamilyByToken(presented) {
    if (!presented) return;
    const row = await RefreshToken.findByPk(hashToken(presented)).catch(() => null);
    if (!row) return;
    await RefreshToken.update(
        { revoked_at: new Date() },
        { where: { family_id: row.family_id, revoked_at: null } }
    );
}

module.exports = { issueRefreshToken, rotateRefreshToken, revokeFamilyByToken, RefreshTokenError, REFRESH_TTL_MS };
