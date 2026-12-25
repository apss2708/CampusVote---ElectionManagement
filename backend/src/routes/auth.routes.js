const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { Op } = require('sequelize');
const { Voter, Student, AdminUser } = require('../models/index.js');
const { generateToken, verifyTokenWithRevocation, authenticate, authorize, revokeToken } = require('../middleware/auth.middleware.js');
const { validateVoterSignup, validateAdminLogin, validateAdminRegister, handleValidationErrors } = require('../middleware/validation.middleware.js');
const { authLimiter } = require('../middleware/rateLimit.middleware.js');
const { makeCsrfToken, csrfProtection, preAuthBrowserGuard } = require('../middleware/csrf.middleware.js');
const { getPermissionsForAdminRole, getRoleClaimForAdminRole } = require('../modules/rbac/permissionMap.js');
const logger = require('../utils/logger.js');
const { hashAadhaar, normalizeAadhaar } = require('../utils/aadhaar.js');
const { setAuthCookie, setCsrfCookie, setRefreshCookie, clearAuthCookies, getRefreshToken, getCookieToken } = require('../utils/sessionCookie.js');
const { issueRefreshToken, rotateRefreshToken, revokeFamilyByToken, revokeAllForSubject } = require('../services/refreshToken.service.js');
const { sequelize } = require('../db/index.js');
const { isProduction } = require('../utils/envGuard.js');

const router = express.Router();

const ADMIN_ROLES = new Set([
    'SUPER_ADMIN',
    'ELECTION_OFFICER',
    'TECHNICAL_ADMIN',
    'OBSERVER',
    'SUPERVISOR',
    'AUDITOR',
]);

const buildAdminToken = (admin) => {
    const roleClaim = getRoleClaimForAdminRole(admin.role);
    return generateToken({
        adminId: admin.admin_id,
        username: admin.username,
        email: admin.email,
        role: roleClaim,
        adminRole: admin.role,
        districtId: admin.district_id || null,
        permissions: getPermissionsForAdminRole(admin.role),
    });
};

const getScopedAdminFilter = (req) => {
    if (req.user?.adminRole === 'SUPER_ADMIN') {
        return {};
    }
    if (req.user?.adminId) {
        return { admin_id: req.user.adminId };
    }
    return {};
};

const resolveAdminFromStudent = async (rollNumber) => {
    if (!rollNumber) return null;
    const student = await Student.findOne({
        where: { roll_number: rollNumber },
        attributes: ['admin_id'],
    });
    return student?.admin_id || null;
};

/**
 * POST /api/v1/auth/register-voter
 * Retired — no longer accepts new voter registrations.
 * Institutional signup uses the pending-approval workflow instead;
 * this endpoint is kept only to return a deliberate 410 so that
 * older clients do not silently succeed in creating voters.
 */
router.post('/register-voter', async (req, res) => {
    return res.status(410).json({
        success: false,
        error: 'Voter registration endpoint retired',
        code: 'REGISTRATION_RETIRED',
        message: 'Voter registration is handled by the institutional signup workflow. '
            + 'This endpoint no longer creates accounts.',
    });
});

/**
 * POST /api/v1/auth/login-email
 * Voter login with email and password
 */
router.post('/login-email', authLimiter, preAuthBrowserGuard, async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                error: 'Missing credentials',
                required: ['email', 'password'],
            });
        }

        const voter = await Voter.findOne({ where: { email } });
        if (!voter) {
            return res.status(404).json({
                code: 'VOTER_NOT_FOUND',
                error: 'No account found with this email. Please register first.',
            });
        }

        const isValid = voter.password ? await bcrypt.compare(password, voter.password) : false;
        if (!isValid) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        if (voter.status !== 'active') {
            return res.status(403).json({
                code: 'APPROVAL_PENDING',
                error: 'Approval pending',
            });
        }

        const token = generateToken({
            voterId: voter.voter_id,
            districtId: voter.district_id,
            adminId: voter.admin_id || null,
            role: 'voter',
        });

        setAuthCookie(res, token);
        const voterRefresh = await issueRefreshToken({ subjectType: 'voter', subjectId: voter.voter_id });
        setRefreshCookie(res, voterRefresh.token);
        const voterCsrfToken = makeCsrfToken({ voterId: voter.voter_id, role: 'voter' });
        setCsrfCookie(res, voterCsrfToken);
        res.json({
            success: true,
            message: 'Login successful',
            csrfToken: voterCsrfToken,
            user: {
                voterId: voter.voter_id,
                fullName: voter.full_name,
                email: voter.email,
                districtId: voter.district_id,
                adminId: voter.admin_id,
                hasVoted: voter.has_voted,
            },
        });
    } catch (error) {
        logger.error('EMAIL_LOGIN_ERROR', { error: error.message });
        res.status(500).json({ error: 'Login failed', message: error.message });
    }
});

/**
 * POST /api/v1/auth/login-aadhaar
 * Identify by Aadhaar number, then confirm with the account password.
 * Aadhaar alone never grants a session — it acts as a second username.
 */
router.post('/login-aadhaar', authLimiter, preAuthBrowserGuard, async (req, res) => {
    try {
        const raw = String(req.body.aadharNumber || req.body.aadhaarNumber || '').replace(/\s/g, '');
        const { password } = req.body;

        if (!/^\d{12}$/.test(raw)) {
            return res.status(400).json({ error: 'Aadhaar number must be 12 digits' });
        }
        if (!password) {
            return res.status(400).json({ error: 'Password is required' });
        }

        const voter = await Voter.findOne({ where: { aadhar_hash: hashAadhaar(raw) } });
        if (!voter) {
            return res.status(404).json({
                code: 'VOTER_NOT_FOUND',
                error: 'No account found with this Aadhaar number.',
            });
        }

        const isValid = voter.password ? await bcrypt.compare(password, voter.password) : false;
        if (!isValid) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        if (voter.status !== 'active') {
            return res.status(403).json({ code: 'APPROVAL_PENDING', error: 'Approval pending' });
        }

        const token = generateToken({
            voterId: voter.voter_id,
            districtId: voter.district_id,
            adminId: voter.admin_id || null,
            role: 'voter',
        });

        setAuthCookie(res, token);
        const voterRefresh = await issueRefreshToken({ subjectType: 'voter', subjectId: voter.voter_id });
        setRefreshCookie(res, voterRefresh.token);
        const voterCsrfToken = makeCsrfToken({ voterId: voter.voter_id, role: 'voter' });
        setCsrfCookie(res, voterCsrfToken);
        res.json({
            success: true,
            message: 'Login successful',
            csrfToken: voterCsrfToken,
            user: {
                voterId: voter.voter_id,
                fullName: voter.full_name,
                email: voter.email,
                districtId: voter.district_id,
                adminId: voter.admin_id,
                hasVoted: voter.has_voted,
            },
        });
    } catch (error) {
        logger.error('AADHAAR_LOGIN_ERROR', { error: error.message });
        res.status(500).json({ error: 'Login failed', message: error.message });
    }
});

/**
 * POST /api/v1/auth/admin/register
 * Register a new admin user (SUPER_ADMIN only). First-admin bootstrap
 * (empty table) is closed in production unless the caller presents
 * X-Bootstrap-Token matching ADMIN_BOOTSTRAP_TOKEN, and the
 * count-then-create sequence runs under an advisory/IMMEDIATE lock so
 * concurrent bootstrap attempts cannot both succeed.
 */
router.post('/admin/register', authLimiter, validateAdminRegister, handleValidationErrors, async (req, res) => {
    try {
        const { username, email, password, role = 'ELECTION_OFFICER', districtId } = req.body;

        if (!username || !email || !password) {
            return res.status(400).json({
                error: 'Missing required fields',
                required: ['username', 'email', 'password'],
            });
        }

        if (!ADMIN_ROLES.has(role)) {
            return res.status(400).json({
                error: 'Invalid role',
                validRoles: Array.from(ADMIN_ROLES),
            });
        }

        const passwordHash = await bcrypt.hash(password, 12);
        // Bounded busy-retry: on sqlite a concurrent BEGIN IMMEDIATE can
        // surface SQLITE_BUSY; on Postgres the advisory lock below waits.
        let outcome;
        for (let attempt = 0; attempt < 4; attempt += 1) {
          try {
            outcome = await sequelize.transaction(
            { transactionType: 'IMMEDIATE' },
            async (tx) => {
                if (sequelize.getDialect() === 'postgres') {
                    await sequelize.query(
                        "SELECT pg_advisory_xact_lock(hashtext('campusvote-admin-bootstrap'))",
                        { transaction: tx }
                    );
                }

                const totalAdmins = await AdminUser.count({ transaction: tx });
                if (totalAdmins === 0) {
                    if (isProduction()) {
                        const expected = process.env.ADMIN_BOOTSTRAP_TOKEN;
                        const provided = req.headers['x-bootstrap-token'];
                        if (!expected || !provided || provided !== expected) {
                            return { status: 403, body: { error: 'Bootstrap registration is closed' } };
                        }
                    }
                } else {
                    const authHeader = req.headers.authorization;
                    if (!authHeader || !authHeader.startsWith('Bearer ')) {
                        return { status: 401, body: { error: 'Authentication required' } };
                    }
                    let decoded;
                    try {
                        // Revocation-aware: a logged-out SUPER_ADMIN token
                        // must not elevate admin creation.
                        decoded = await verifyTokenWithRevocation(authHeader.substring(7));
                    } catch {
                        return { status: 401, body: { error: 'Invalid token' } };
                    }
                    if (decoded.role !== 'admin' || decoded.adminRole !== 'SUPER_ADMIN') {
                        return { status: 403, body: { error: 'Only SUPER_ADMIN can create admin accounts' } };
                    }
                }

                const existing = await AdminUser.findOne({
                    where: { [Op.or]: [{ username }, { email }] },
                    transaction: tx,
                });
                if (existing) {
                    return { status: 409, body: { error: 'Admin username/email already exists' } };
                }

                const admin = await AdminUser.create({
                    username,
                    email,
                    password_hash: passwordHash,
                    role,
                    district_id: districtId || null,
                    is_active: true,
                }, { transaction: tx });

                return {
                    status: 201,
                    body: {
                        success: true,
                        message: 'Admin created successfully',
                        admin: {
                            adminId: admin.admin_id,
                            username: admin.username,
                            email: admin.email,
                            role: admin.role,
                            districtId: admin.district_id,
                        },
                    },
                };
            }
            );
            break;
          } catch (error) {
            const busy = /locked|busy/i.test(error.message || '');
            if (!busy || attempt === 3) throw error;
            await new Promise((r) => setTimeout(r, 75 * (attempt + 1)));
          }
        }

        return res.status(outcome.status).json(outcome.body);
    } catch (error) {
        logger.error('ADMIN_REGISTER_ERROR', { error: error.message });
        return res.status(500).json({ error: 'Registration failed', message: error.message });
    }
});

/**
 * POST /api/v1/auth/admin/login
 * Admin login with username and password
 */
router.post('/admin/login', authLimiter, preAuthBrowserGuard, validateAdminLogin, handleValidationErrors, async (req, res) => {
    try {
        const { username, password } = req.body;

        if (!username || !password) {
            return res.status(400).json({
                error: 'Missing credentials',
                required: ['username', 'password'],
            });
        }

        const admin = await AdminUser.findOne({ where: { username } });
        if (!admin) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        if (!admin.is_active) {
            return res.status(403).json({ error: 'Admin account is inactive' });
        }

        const isValid = await bcrypt.compare(password, admin.password_hash);
        if (!isValid) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }

        await admin.update({ last_login: new Date() });
        const token = buildAdminToken(admin);
        const roleClaim = getRoleClaimForAdminRole(admin.role);
        const csrfToken = makeCsrfToken({
            adminId: admin.admin_id,
            username: admin.username,
            role: roleClaim,
            adminRole: admin.role,
        });

        setAuthCookie(res, token);
        setCsrfCookie(res, csrfToken);
        const adminRefresh = await issueRefreshToken({ subjectType: 'admin', subjectId: admin.admin_id });
        setRefreshCookie(res, adminRefresh.token);
        res.json({
            success: true,
            message: 'Admin login successful',
            csrfToken,
            user: {
                adminId: admin.admin_id,
                username: admin.username,
                email: admin.email,
                role: roleClaim,
                adminRole: admin.role,
                districtId: admin.district_id,
            },
        });
    } catch (error) {
        logger.error('ADMIN_LOGIN_ERROR', { error: error.message });
        res.status(500).json({ error: 'Login failed', message: error.message });
    }
});

/**
 * POST /api/v1/auth/token-exchange
 * Explicit NON-BROWSER bearer-token flow. Browser logins never return
 * a JWT in JSON (the HttpOnly cookie is the browser session); API
 * clients/scripting instead present credentials here and receive a
 * short-lived Bearer token, with NO cookies set. Accepts the same
 * credential shapes as the browser logins:
 *   { username, password }          -> admin
 *   { email, password }             -> voter (email)
 *   { aadharNumber, password }      -> voter (Aadhaar)
 * Rate-limited like login; Origin/content-type guarded like login.
 */
router.post('/token-exchange', authLimiter, preAuthBrowserGuard, async (req, res) => {
    try {
        const body = req.body || {};
        const password = body.password;
        if (!password) {
            return res.status(400).json({ error: 'Missing credentials', required: ['password'] });
        }

        // Admin shape
        if (body.username) {
            const admin = await AdminUser.findOne({ where: { username: body.username } });
            if (!admin || !admin.is_active || !(await bcrypt.compare(String(password), admin.password_hash))) {
                return res.status(401).json({ error: 'Invalid credentials' });
            }
            return res.json({
                success: true,
                token: buildAdminToken(admin),
                tokenType: 'Bearer',
                expiresIn: process.env.JWT_EXPIRES_IN || '15m',
                user: {
                    adminId: admin.admin_id,
                    username: admin.username,
                    role: getRoleClaimForAdminRole(admin.role),
                    adminRole: admin.role,
                },
            });
        }

        // Voter shapes: email or Aadhaar identifier + password
        const aadhaarRaw = String(body.aadharNumber || body.aadhaarNumber || '').replace(/\s/g, '');
        let voter = null;
        if (body.email) {
            voter = await Voter.findOne({ where: { email: body.email } });
        } else if (aadhaarRaw) {
            if (!/^\d{12}$/.test(aadhaarRaw)) {
                return res.status(400).json({ error: 'Aadhaar number must be 12 digits' });
            }
            voter = await Voter.findOne({ where: { aadhar_hash: hashAadhaar(aadhaarRaw) } });
        } else {
            return res.status(400).json({
                error: 'Missing credentials',
                required: ['username | email | aadharNumber', 'password'],
            });
        }

        const passwordOk = voter?.password
            ? await bcrypt.compare(String(password), voter.password)
            : false;
        if (!voter || !passwordOk) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }
        if (voter.status !== 'active') {
            return res.status(403).json({ code: 'APPROVAL_PENDING', error: 'Approval pending' });
        }

        return res.json({
            success: true,
            token: generateToken({
                voterId: voter.voter_id,
                districtId: voter.district_id,
                adminId: voter.admin_id || null,
                role: 'voter',
            }),
            tokenType: 'Bearer',
            expiresIn: process.env.JWT_EXPIRES_IN || '15m',
            user: { voterId: voter.voter_id, email: voter.email, role: 'voter' },
        });
    } catch (error) {
        logger.error('TOKEN_EXCHANGE_ERROR', { error: error.message });
        return res.status(500).json({ error: 'Token exchange failed' });
    }
});

/**
 * GET /api/v1/auth/verify
 * Verify JWT token validity
 */
router.get('/verify', async (req, res) => {
    try {
        const authHeader = req.headers.authorization;
        const token = (authHeader && authHeader.startsWith('Bearer '))
            ? authHeader.substring(7)
            : getCookieToken(req);
        if (!token) {
            return res.status(401).json({ valid: false, error: 'No token provided' });
        }

        // Same contract as protected routes: signature/issuer/audience/
        // expiry AND DB-backed revocation (a logged-out token is invalid
        // here too, not just on `authenticate` routes).
        const decoded = await verifyTokenWithRevocation(token);
        res.json({ valid: true, user: decoded });
    } catch (error) {
        res.status(401).json({ valid: false, error: error.message });
    }
});

/**
 * GET /api/v1/auth/csrf-token
 * Fresh CSRF token for the authenticated cookie session (SPA reloads
 * cannot read the API-domain cookie, so the token travels in JSON to
 * JS memory only — never localStorage).
 */
router.get('/csrf-token', authenticate, (req, res) => {
    res.json({ success: true, csrfToken: makeCsrfToken(req.user) });
});

/**
 * POST /api/v1/auth/refresh
 * Exchange the refresh cookie for a fresh access token (rotation:
 * the presented refresh token is single-use; reuse revokes the family).
 */
router.post('/refresh', authLimiter, preAuthBrowserGuard, async (req, res) => {
    try {
        const presented = getRefreshToken(req) || req.body?.refreshToken;
        const rotated = await rotateRefreshToken(presented);

        let token;
        let csrfUser;
        if (rotated.subjectType === 'voter') {
            const voter = await Voter.findByPk(rotated.subjectId);
            if (!voter || voter.status !== 'active') {
                return res.status(401).json({ error: 'Session subject no longer active', code: 'REFRESH_INVALID' });
            }
            token = generateToken({
                voterId: voter.voter_id,
                districtId: voter.district_id,
                adminId: voter.admin_id || null,
                role: 'voter',
            });
            csrfUser = { voterId: voter.voter_id, role: 'voter' };
        } else {
            const admin = await AdminUser.findByPk(rotated.subjectId);
            if (!admin || !admin.is_active) {
                return res.status(401).json({ error: 'Session subject no longer active', code: 'REFRESH_INVALID' });
            }
            token = buildAdminToken(admin);
            // Must match makeCsrfToken(req.user) derivation for admin JWTs
            // (subject adminId, role claim, adminRole) or the guard rejects.
            csrfUser = {
                adminId: admin.admin_id,
                username: admin.username,
                role: getRoleClaimForAdminRole(admin.role),
                adminRole: admin.role,
            };
        }

        setAuthCookie(res, token);
        setRefreshCookie(res, rotated.token);
        const csrfToken = makeCsrfToken(csrfUser);
        setCsrfCookie(res, csrfToken);
        return res.json({ success: true, csrfToken });
    } catch (error) {
        const status = error.code ? 401 : 500;
        return res.status(status).json({
            error: status === 401 ? 'Session refresh failed' : 'Login failed',
            code: error.code || 'REFRESH_INVALID',
            message: error.message,
        });
    }
});

/**
 * POST /api/v1/auth/logout
 * Revoke the current JWT token
 */
router.post('/logout', authenticate, async (req, res) => {
    try {
        let revocationError = null;
        try {
            await revokeToken(req.token);
        } catch (e) { revocationError = e; }
        const presentedRefresh = getRefreshToken(req) || req.body?.refreshToken;
        if (presentedRefresh) {
            try {
                await revokeFamilyByToken(presentedRefresh);
            } catch (e) { revocationError = revocationError || e; }
        }
        clearAuthCookies(res);
        if (revocationError) {
            return res.status(500).json({
                success: false,
                error: 'Logout incomplete: server-side session revocation failed',
                code: 'LOGOUT_REVOCATION_FAILED',
            });
        }
        res.json({
            success: true,
            message: 'Logged out successfully',
        });
    } catch (error) {
        res.status(500).json({
            error: 'Logout failed',
            message: error.message,
        });
    }
});

// After a credential change every existing session for the principal is
// revoked (refresh families + current access token) and cookies cleared.
// The client must sign in again with the new password. Revocation failure
// is surfaced as 500 rather than silently reporting success.
async function revokeSessionsAfterPasswordChange(req, res, subjectType, subjectId) {
    try {
        await revokeAllForSubject(subjectType, subjectId);
        if (req.token) await revokeToken(req.token);
    } catch (error) {
        clearAuthCookies(res);
        return res.status(500).json({
            success: false,
            error: 'Password updated, but session revocation failed. Please sign in again.',
            code: 'SESSION_REVOCATION_FAILED',
        });
    }
    clearAuthCookies(res);
    return res.json({
        success: true,
        message: 'Password updated successfully. Please sign in again.',
        sessionsRevoked: true,
    });
}

/**
 * POST /api/v1/auth/change-password
 * Authenticated voter or admin changes their own password.
 */
router.post('/change-password', authenticate, async (req, res) => {
    try {
        const { currentPassword, newPassword } = req.body || {};

        if (!currentPassword || !newPassword) {
            return res.status(400).json({
                error: 'Missing credentials',
                message: 'Both current and new password are required.',
                required: ['currentPassword', 'newPassword'],
            });
        }

        const nextPassword = String(newPassword);
        if (nextPassword.length < 8 || nextPassword.length > 128) {
            return res.status(400).json({
                error: 'Invalid new password',
                message: 'New password must be 8-128 characters.',
            });
        }
        if (nextPassword === String(currentPassword)) {
            return res.status(400).json({
                error: 'Invalid new password',
                message: 'New password must be different from the current one.',
            });
        }

        const hashed = await bcrypt.hash(nextPassword, 12);

        if (req.user.voterId) {
            const voter = await Voter.findByPk(req.user.voterId);
            if (!voter) {
                return res.status(404).json({ error: 'Voter not found' });
            }
            const ok = voter.password
                ? await bcrypt.compare(String(currentPassword), voter.password)
                : false;
            if (!ok) {
                return res.status(401).json({
                    error: 'Incorrect password',
                    message: 'Your current password is incorrect.',
                });
            }
            voter.password = hashed;
            await voter.save();
            logger.info('VOTER_PASSWORD_CHANGED', { voterId: voter.voter_id });
            return revokeSessionsAfterPasswordChange(req, res, 'voter', voter.voter_id);
        }

        if (req.user.adminId) {
            const admin = await AdminUser.findByPk(req.user.adminId);
            if (!admin) {
                return res.status(404).json({ error: 'Admin not found' });
            }
            const ok = await bcrypt.compare(String(currentPassword), admin.password_hash);
            if (!ok) {
                return res.status(401).json({
                    error: 'Incorrect password',
                    message: 'Your current password is incorrect.',
                });
            }
            await admin.update({ password_hash: hashed });
            logger.info('ADMIN_PASSWORD_CHANGED', { adminId: admin.admin_id, by: admin.username });
            return revokeSessionsAfterPasswordChange(req, res, 'admin', admin.admin_id);
        }

        return res.status(403).json({ error: 'Not permitted' });
    } catch (error) {
        logger.error('CHANGE_PASSWORD_ERROR', { error: error.message });
        res.status(500).json({ error: 'Password change failed', message: error.message });
    }
});

/**
 * POST /api/v1/auth/signup-voter
 * Register a new voter via email/password. Saves as pending.
 */
router.post('/signup-voter', preAuthBrowserGuard, validateVoterSignup, handleValidationErrors, async (req, res) => {
    try {
        const { rollNumber, email, password, fullName, aadharNumber, districtId } = req.body;

        if (!email || !password || !fullName || !rollNumber) {
            return res.status(400).json({
                error: 'Missing required fields',
                required: ['rollNumber', 'email', 'password', 'fullName'],
            });
        }

        const student = await Student.findOne({ where: { roll_number: rollNumber } });
        if (!student) {
            return res.status(404).json({
                error: 'Student not found',
                message: 'Roll number not found in student database. Ask admin to add student first.',
            });
        }

        const existingByEmail = await Voter.findOne({ where: { email } });
        if (existingByEmail) {
            return res.status(409).json({
                error: 'Email already registered',
                message: 'An account with this email already exists.',
            });
        }

        const rawAadhaar = (aadharNumber || '').replace(/\s/g, '');
        if (rawAadhaar && rawAadhaar !== '000000000000') {
            const existingByAadhaar = await Voter.findOne({ where: { aadhar_hash: hashAadhaar(rawAadhaar) } });
            if (existingByAadhaar) {
                return res.status(409).json({
                    error: 'Aadhaar already registered',
                    message: 'This Aadhaar number is already linked to a voter.',
                });
            }
        }

        const passwordHash = await bcrypt.hash(password, 12);

        // A district UUID is optional: any other value (free text from old
        // clients, empty string) falls back to the default district below.
        const looksLikeUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
        let resolvedDistrictId = looksLikeUuid.test(String(districtId || '').trim())
            ? String(districtId).trim()
            : null;
        if (!resolvedDistrictId) {
            const { sequelize } = require('../db/index.js');
            const [districts] = await sequelize.query('SELECT district_id FROM districts LIMIT 1');
            resolvedDistrictId = districts[0]?.district_id;
        }

        if (!resolvedDistrictId) {
            return res.status(400).json({
                error: 'District required',
                message: 'No district available. Please contact your administrator.',
            });
        }

        const voter = await Voter.create({
            roll_number: rollNumber,
            email,
            password: passwordHash,
            full_name: fullName,
            aadhar_hash: rawAadhaar && rawAadhaar !== '000000000000' ? hashAadhaar(rawAadhaar) : null,
            district_id: resolvedDistrictId,
            admin_id: student.admin_id || null,
            status: 'pending',
            is_approved: false,
        });

        logger.info('VOTER_REGISTERED', {
            voterId: voter.voter_id,
            email,
            rollNumber,
            timestamp: new Date().toISOString(),
        });

        res.status(201).json({
            success: true,
            message: 'Registration successful. Awaiting admin approval.',
            voterId: voter.voter_id,
            voter: {
                voterId: voter.voter_id,
                fullName: voter.full_name,
                email: voter.email,
                rollNumber: voter.roll_number,
                adminId: voter.admin_id,
                status: voter.status,
                registrationDate: voter.registration_date,
            },
        });
    } catch (error) {
        logger.error('SIGNUP_VOTER_ERROR', { error: error.message });
        if (error.name === 'SequelizeUniqueConstraintError') {
            return res.status(409).json({
                error: 'Account already exists',
                message: 'A voter with this email or Aadhaar is already registered.',
            });
        }
        res.status(500).json({ error: 'Registration failed', message: error.message });
    }
});

/**
 * GET /api/v1/auth/registrations
 * Admin: Get voter registrations cross-referenced with students.
 */
router.get('/registrations', authenticate, authorize('admin'), async (req, res) => {
    try {
        const { status, search, limit = 50, offset = 0 } = req.query;
        const where = { ...getScopedAdminFilter(req) };

        if (status) where.status = status;
        if (search) {
            where[Op.or] = [
                { full_name: { [Op.like]: `%${search}%` } },
                { email: { [Op.like]: `%${search}%` } },
                { roll_number: { [Op.like]: `%${search}%` } },
            ];
        }

        const studentsWhere = { ...getScopedAdminFilter(req) };

        const [registeredVoters, totalStudents, totalRegistered, pendingCount, approvedCount] = await Promise.all([
            Voter.findAll({
                where,
                limit: parseInt(limit, 10),
                offset: parseInt(offset, 10),
                order: [['createdAt', 'DESC']],
                attributes: ['voter_id', 'roll_number', 'email', 'full_name', 'status', 'is_approved', 'registration_date', 'has_voted', 'admin_id', 'createdAt'],
            }),
            Student.count({ where: studentsWhere }),
            Voter.count({ where: getScopedAdminFilter(req) }),
            Voter.count({ where: { ...getScopedAdminFilter(req), status: 'pending' } }),
            Voter.count({ where: { ...getScopedAdminFilter(req), status: 'active' } }),
        ]);

        const registeredRollNumbers = registeredVoters.map((v) => v.roll_number).filter(Boolean);

        const unregisteredStudents = await Student.findAll({
            where: {
                ...studentsWhere,
                ...(registeredRollNumbers.length > 0 ? { roll_number: { [Op.notIn]: registeredRollNumbers } } : {}),
            },
            limit: 20,
            attributes: ['student_id', 'roll_number', 'name', 'department', 'course', 'admin_id'],
        });

        res.json({
            success: true,
            summary: {
                totalStudents,
                totalRegistered,
                pendingApproval: pendingCount,
                approved: approvedCount,
                notRegistered: Math.max(totalStudents - totalRegistered, 0),
            },
            registrations: registeredVoters,
            unregisteredStudents,
            pagination: {
                total: totalRegistered,
                limit: parseInt(limit, 10),
                offset: parseInt(offset, 10),
            },
        });
    } catch (error) {
        logger.error('REGISTRATIONS_FETCH_ERROR', { error: error.message });
        res.status(500).json({ error: 'Failed to fetch registrations', message: error.message });
    }
});

/**
 * PUT /api/v1/auth/registrations/:voterId/approve
 * Admin: Approve pending voter registration.
 */
router.put('/registrations/:voterId/approve', authenticate, authorize('admin'), csrfProtection, async (req, res) => {
    try {
        const { voterId } = req.params;
        const scoped = getScopedAdminFilter(req);

        const voter = await Voter.findOne({
            where: {
                voter_id: voterId,
                ...scoped,
            },
        });

        if (!voter) {
            return res.status(404).json({ error: 'Voter not found in your admin scope' });
        }

        voter.status = 'active';
        voter.is_approved = true;
        await voter.save();

        logger.info('VOTER_APPROVED', { voterId, approvedBy: req.user.username });

        res.json({
            success: true,
            message: 'Voter approved successfully.',
            voter: {
                voterId: voter.voter_id,
                status: voter.status,
                is_approved: voter.is_approved,
                adminId: voter.admin_id,
            },
        });
    } catch (error) {
        logger.error('VOTER_APPROVAL_ERROR', { error: error.message });
        res.status(500).json({ error: 'Approval failed', message: error.message });
    }
});

/**
 * POST /api/v1/auth/voters/bulk-validate
 * Validate bulk voter payload without inserting records
 */
router.post('/voters/bulk-validate', authenticate, authorize('admin'), async (req, res) => {
    try {
        const voters = Array.isArray(req.body?.voters) ? req.body.voters : [];
        if (!voters.length) {
            return res.status(400).json({ success: false, error: 'No voters provided' });
        }

        const errors = [];
        const normalized = voters.map((v, idx) => {
            const rollNumber = String(v.rollNumber || v.roll_number || '').trim().toUpperCase();
            const email = String(v.email || '').trim().toLowerCase();
            const fullName = String(v.fullName || v.full_name || '').trim();
            const aadharNumber = String(v.aadharNumber || v.aadhar_number || '').replace(/\s/g, '');
            const districtId = v.districtId || v.district_id || null;

            if (!rollNumber) errors.push({ row: idx + 1, field: 'rollNumber', message: 'Required' });
            if (!email || !email.includes('@')) errors.push({ row: idx + 1, field: 'email', message: 'Invalid email' });
            if (!fullName) errors.push({ row: idx + 1, field: 'fullName', message: 'Required' });
            if (aadharNumber && !/^\d{12}$/.test(aadharNumber)) errors.push({ row: idx + 1, field: 'aadharNumber', message: 'Must be 12 digits' });

            return { rollNumber, email, fullName, aadharNumber, districtId };
        });

        const duplicateRolls = normalized
            .map((v) => v.rollNumber)
            .filter((r, i, arr) => r && arr.indexOf(r) !== i);

        if (duplicateRolls.length) {
            duplicateRolls.forEach((roll) => errors.push({ row: null, field: 'rollNumber', message: `Duplicate in file: ${roll}` }));
        }

        const existingEmails = await Voter.findAll({
            where: { email: normalized.map((v) => v.email) },
            attributes: ['email'],
        });
        const existingEmailSet = new Set(existingEmails.map((v) => v.email));
        normalized.forEach((v, idx) => {
            if (existingEmailSet.has(v.email)) {
                errors.push({ row: idx + 1, field: 'email', message: 'Already registered' });
            }
        });

        res.json({
            success: true,
            summary: {
                total: voters.length,
                valid: Math.max(voters.length - errors.filter((e) => e.row).length, 0),
                errors: errors.length,
            },
            errors,
            normalized,
        });
    } catch (error) {
        res.status(500).json({ success: false, error: 'Bulk validation failed', message: error.message });
    }
});

/**
 * POST /api/v1/auth/voters/bulk-import
 * Bulk create pending voters (admin scoped)
 */
router.post('/voters/bulk-import', authenticate, authorize('admin'), csrfProtection, async (req, res) => {
    try {
        const voters = Array.isArray(req.body?.voters) ? req.body.voters : [];
        if (!voters.length) {
            return res.status(400).json({ success: false, error: 'No voters provided' });
        }

        const created = [];
        const rejected = [];

        for (const [idx, raw] of voters.entries()) {
            try {
                const rollNumber = String(raw.rollNumber || raw.roll_number || '').trim().toUpperCase();
                const email = String(raw.email || '').trim().toLowerCase();
                const fullName = String(raw.fullName || raw.full_name || '').trim();
                const districtId = raw.districtId || raw.district_id || null;
                const aadhar = String(raw.aadharNumber || raw.aadhar_number || '').replace(/\s/g, '');

                if (!rollNumber || !email || !fullName) {
                    throw new Error('Missing required fields');
                }

                const student = await Student.findOne({
                    where: {
                        roll_number: rollNumber,
                        ...(req.user.adminRole === 'SUPER_ADMIN' ? {} : { admin_id: req.user.adminId }),
                    },
                });
                if (!student) throw new Error('Student not found in your scope');

                const existing = await Voter.findOne({ where: { [Op.or]: [{ email }, { roll_number: rollNumber }] } });
                if (existing) throw new Error('Voter already exists');


                let resolvedDistrictId = districtId || req.user.districtId;
                if (!resolvedDistrictId) {
                    const { sequelize } = require('../db/index.js');
                    const [districts] = await sequelize.query('SELECT district_id FROM districts LIMIT 1');
                    resolvedDistrictId = districts[0]?.district_id;
                }
                if (!resolvedDistrictId) throw new Error('No valid district found');

                const voter = await Voter.create({
                    roll_number: rollNumber,
                    email,
                    password: await bcrypt.hash(raw.password || 'ChangeMe@123', 12),
                    full_name: fullName,
                    aadhar_hash: normalizeAadhaar(aadhar) ? hashAadhaar(aadhar) : null,
                            district_id: resolvedDistrictId,
                    admin_id: student.admin_id || req.user.adminId || null,
                    status: 'pending',
                    is_approved: false,
                });
                created.push(voter.voter_id);
            } catch (e) {
                rejected.push({ row: idx + 1, reason: e.message });
            }
        }

        res.status(201).json({
            success: true,
            message: 'Bulk import processed',
            createdCount: created.length,
            rejectedCount: rejected.length,
            created,
            rejected,
        });
    } catch (error) {
        res.status(500).json({ success: false, error: 'Bulk import failed', message: error.message });
    }
});

module.exports = router;
