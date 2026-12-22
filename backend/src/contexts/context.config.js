/**
 * Postgres schema used for each bounded context.
 *
 * These default to `public` because that is where sequelize.sync() creates
 * the tables. Earlier revisions pointed them at dedicated `*_service`
 * schemas that only held *views* over the public tables; that arrangement
 * cannot be bootstrapped by sync() (it tries to CREATE TABLE / index the
 * view) and gave no real isolation. Set the env vars to a custom schema
 * name if you maintain that layout yourself.
 */
const CONTEXT_SCHEMAS = {
    voter: process.env.VOTER_CONTEXT_SCHEMA || 'public',
    election: process.env.ELECTION_CONTEXT_SCHEMA || 'public',
    vote: process.env.VOTE_CONTEXT_SCHEMA || 'public',
};

const TABLE_CONTEXT_MAP = {
    voters: 'voter',
    students: 'voter',
    elections: 'election',
    candidates: 'election',
    candidate_applications: 'election',
    poll_approvals: 'election',
    polling_booths: 'election',
    supervisor_assignments: 'election',
    booth_device_assignments: 'election',
    participations: 'vote',
    ballots: 'vote',
    vote_nonces: 'vote',
    outbox_events: 'vote',
    dead_letter_events: 'vote',
    vote_saga_status: 'vote',
    booth_sessions: 'vote',
    ballot_tokens: 'vote',
    manual_override_requests: 'vote',
    vote_attempts: 'vote',
    custody_events: 'vote',
};

const getContextSchema = (context) => CONTEXT_SCHEMAS[context] || null;

const getSchemaForTable = (tableName) => {
    const context = TABLE_CONTEXT_MAP[tableName];
    return context ? getContextSchema(context) : null;
};

const getQualifiedTableName = (tableName, dialect = 'postgres') => {
    if (dialect !== 'postgres') return tableName;
    const schema = getSchemaForTable(tableName);
    return schema ? `${schema}.${tableName}` : tableName;
};

module.exports = {
    CONTEXT_SCHEMAS,
    TABLE_CONTEXT_MAP,
    getContextSchema,
    getSchemaForTable,
    getQualifiedTableName,
};
