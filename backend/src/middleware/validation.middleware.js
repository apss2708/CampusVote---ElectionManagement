/**
 * Validation middleware for ElectionOS API
 * Centralized validation rules for all mutating endpoints
 */

const { body, param, query, validationResult } = require('express-validator');

/**
 * Handle validation errors — returns 400 with structured error details
 */
exports.handleValidationErrors = (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
        return res.status(400).json({
            error: 'Validation failed',
            code: 'VALIDATION_ERROR',
            details: errors.array().map((err) => ({
                field: err.param || err.path || 'unknown',
                message: err.msg,
                value: err.value,
            })),
        });
    }
    next();
};

/**
 * Vote cast validation
 */
exports.validateVoteCast = [
    body('voterId')
        // Identity is taken from the auth token (see vote.routes.js); the body
        // field is accepted only for backward-compatible clients and must be
        // a UUID when present. A mismatch with the token is rejected in-route.
        .optional()
        .isUUID().withMessage('voterId must be a valid UUID'),
    body('electionId')
        .notEmpty().withMessage('electionId is required')
        .isUUID().withMessage('electionId must be a valid UUID'),
    body('candidateId')
        .notEmpty().withMessage('candidateId is required')
        .isUUID().withMessage('candidateId must be a valid UUID'),
    body('district')
        .notEmpty().withMessage('district is required')
        .isUUID().withMessage('district must be a valid UUID'),
    body('biometricHash')
        .notEmpty().withMessage('biometricHash is required')
        .isLength({ min: 64, max: 64 }).withMessage('biometricHash must be a 64-character SHA-256 hash')
        .isHexadecimal().withMessage('biometricHash must be hexadecimal'),
    body('terminalId')
        .notEmpty().withMessage('terminalId is required'),
    body('zkpCommitment')
        .optional()
        .isString().withMessage('zkpCommitment must be a string'),
    body('encryptedVote')
        .optional()
        .isString().withMessage('encryptedVote must be a string'),
    body('nonce')
        .optional()
        .isString().withMessage('nonce must be a string'),
    exports.handleValidationErrors,
];

/**
 * Accept both snake_case and camelCase bodies.
 * The admin console posts snake_case (election_name, start_date, ...); older
 * clients post camelCase. Normalise once here so validators and handlers only
 * ever see one shape.
 */
const camelKeys = {
    election_name: 'electionName',
    election_type: 'electionType',
    start_date: 'startDate',
    end_date: 'endDate',
    eligibility_rules: 'eligibilityRules',
    runoff_config: 'runoffConfig',
};

exports.normalizeElectionBody = (req, _res, next) => {
    if (req.body && typeof req.body === 'object') {
        for (const [snake, camel] of Object.entries(camelKeys)) {
            if (req.body[snake] !== undefined && req.body[camel] === undefined) {
                req.body[camel] = req.body[snake];
            }
        }
    }
    next();
};

/**
 * Election creation validation
 */
exports.validateElectionCreate = [
    exports.normalizeElectionBody,
    body('electionName')
        .notEmpty().withMessage('electionName is required')
        .isLength({ min: 3, max: 255 }).withMessage('electionName must be 3-255 characters'),
    body('electionType')
        .notEmpty().withMessage('electionType is required')
        // Aliases are normalised to one of the four stored types by
        // ELECTION_TYPE_MAP in the route handler.
        .isIn([
            'NATIONAL', 'STATE', 'LOCAL', 'INSTITUTIONAL',
            'GENERAL', 'CAMPUS', 'DEPARTMENTAL', 'SPECIAL',
            'BY_ELECTION', 'BYELECTION', 'BY-ELECTION', 'SPECIAL/BY-ELECTION',
        ]).withMessage('Invalid election type'),
    body('startDate')
        .notEmpty().withMessage('startDate is required')
        .isISO8601().withMessage('startDate must be a valid ISO 8601 date'),
    body('endDate')
        .notEmpty().withMessage('endDate is required')
        .isISO8601().withMessage('endDate must be a valid ISO 8601 date')
        .custom((value, { req }) => {
            const start = req.body.startDate || req.body.start_date;
            if (new Date(value) <= new Date(start)) {
                throw new Error('endDate must be after startDate');
            }
            return true;
        }),
    body('description')
        .optional()
        .isLength({ max: 2000 }).withMessage('description must not exceed 2000 characters'),
    exports.handleValidationErrors,
];

/**
 * Election status update validation
 */
exports.validateElectionStatus = [
    body('status')
        .notEmpty().withMessage('status is required')
        .isIn(['upcoming', 'active', 'completed', 'cancelled']).withMessage('Invalid status'),
    exports.handleValidationErrors,
];

/**
 * Candidate registration validation
 */
exports.validateCandidateRegister = [
    body('electionId')
        .notEmpty().withMessage('electionId is required')
        .isUUID().withMessage('electionId must be a valid UUID'),
    body('fullName')
        .notEmpty().withMessage('fullName is required')
        .isLength({ min: 2, max: 255 }).withMessage('fullName must be 2-255 characters'),
    body('partyName')
        .notEmpty().withMessage('partyName is required')
        .isLength({ min: 1, max: 255 }).withMessage('partyName must not exceed 255 characters'),
    body('districtId')
        .optional({ nullable: true })
        .isUUID().withMessage('districtId must be a valid UUID'),
    body('partySymbol')
        .optional()
        .isLength({ max: 255 }).withMessage('partySymbol must not exceed 255 characters'),
    exports.handleValidationErrors,
];

/**
 * Voter signup validation
 */
exports.validateVoterSignup = [
    body('rollNumber')
        .notEmpty().withMessage('rollNumber is required')
        .isLength({ min: 3, max: 20 }).withMessage('rollNumber must be 3-20 characters')
        .isAlphanumeric().withMessage('rollNumber must be alphanumeric'),
    body('email')
        .notEmpty().withMessage('email is required')
        .isEmail().withMessage('Invalid email format')
        .normalizeEmail(),
    body('password')
        .notEmpty().withMessage('password is required')
        .isLength({ min: 8, max: 128 }).withMessage('password must be 8-128 characters'),
    body('fullName')
        .notEmpty().withMessage('fullName is required')
        .isLength({ min: 2, max: 255 }).withMessage('fullName must be 2-255 characters'),
    body('aadharNumber')
        .optional()
        .isLength({ min: 12, max: 12 }).withMessage('aadharNumber must be 12 digits')
        .isNumeric().withMessage('aadharNumber must be numeric'),
    body('districtId')
        // Optional: the signup handler falls back to the institution's
        // default district. Anything that is not a UUID (free text from
        // older clients, empty string) is discarded here rather than
        // rejected, so registration never fails on this field.
        .customSanitizer((value) => {
            const v = String(value == null ? '' : value).trim();
            return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
                ? v
                : undefined;
        })
        .optional({ values: 'falsy' })
        .isUUID().withMessage('districtId must be a valid UUID'),
    exports.handleValidationErrors,
];

/**
 * Voter biometric auth validation
 */
exports.validateBiometricAuth = [
    body('biometricTemplate')
        .notEmpty().withMessage('biometricTemplate is required'),
    body('terminalId')
        .notEmpty().withMessage('terminalId is required'),
    exports.handleValidationErrors,
];

/**
 * Admin login validation
 */
exports.validateAdminLogin = [
    body('username')
        .notEmpty().withMessage('username is required'),
    body('password')
        .notEmpty().withMessage('password is required'),
    exports.handleValidationErrors,
];

/**
 * Admin registration validation
 */
exports.validateAdminRegister = [
    body('username')
        .notEmpty().withMessage('username is required')
        .isLength({ min: 3, max: 50 }).withMessage('username must be 3-50 characters')
        .isAlphanumeric().withMessage('username must be alphanumeric'),
    body('email')
        .notEmpty().withMessage('email is required')
        .isEmail().withMessage('Invalid email format')
        .normalizeEmail(),
    body('password')
        .notEmpty().withMessage('password is required')
        .isLength({ min: 8, max: 128 }).withMessage('password must be 8-128 characters'),
    body('role')
        .optional()
        .isIn(['SUPER_ADMIN', 'ELECTION_OFFICER', 'TECHNICAL_ADMIN', 'OBSERVER', 'SUPERVISOR', 'AUDITOR']).withMessage('Invalid role'),
    exports.handleValidationErrors,
];

/**
 * MongoDB ObjectId validation for audit routes
 */
exports.validateObjectId = [
    param('id')
        .isMongoId().withMessage('Invalid ID format'),
    exports.handleValidationErrors,
];

/**
 * Pagination query validation
 */
exports.validatePagination = [
    query('limit')
        .optional()
        .isInt({ min: 1, max: 100 }).withMessage('limit must be between 1 and 100'),
    query('offset')
        .optional()
        .isInt({ min: 0 }).withMessage('offset must be a non-negative integer'),
    exports.handleValidationErrors,
];