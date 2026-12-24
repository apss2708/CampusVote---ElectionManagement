const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const dotenv = require('dotenv');
const { initializeDatabases, closeDatabases, sequelize, mongoose, redisClient } = require('./db/index.js');

// Load environment variables
dotenv.config();

// Fail fast in production when secrets/credentials are missing instead of
// silently falling back to defaults baked into this repository.
const { assertStartupEnv } = require('./utils/envGuard.js');
assertStartupEnv();

// Import routes
const authRoutes = require('./routes/auth.routes.js');
const voteRoutes = require('./routes/vote.routes.js');
const electionRoutes = require('./routes/election.routes.js');
const candidateRoutes = require('./routes/candidate.routes.js');
const resultsRoutes = require('./routes/results.routes.js');
const auditRoutes = require('./routes/audit.routes.js');
const voterRoutes = require('./routes/voter.routes.js');
const studentRoutes = require('./routes/student.routes.js');
const operationsRoutes = require('./routes/operations.routes.js');
const verificationRoutes = require('./routes/verification.routes.js');
const ballotRoutes = require('./routes/ballot.routes.js');
const custodyRoutes = require('./routes/custody.routes.js');
const eligibilityRoutes = require('./routes/eligibility.routes.js');
const supervisorRoutes = require('./routes/supervisor.routes.js');

const app = express();
const PORT = process.env.PORT || 3000;

// Security middleware
app.use(helmet());
app.use(helmet.crossOriginEmbedderPolicy({ policy: 'require-corp' }));
app.use(helmet.crossOriginOpenerPolicy({ policy: 'same-origin' }));
app.use(helmet.crossOriginResourcePolicy({ policy: 'same-site' }));
app.use(helmet.referrerPolicy({ policy: 'strict-origin-when-cross-origin' }));

// Enforce HTTPS in production
// Trust exactly one proxy hop (the platform router). `true` would trust any
// client-supplied X-Forwarded-For, letting a caller rotate the header to
// evade per-IP rate limits and to spoof req.ip in the audit log.
app.set('trust proxy', 1);
app.use((req, res, next) => {
    if (process.env.NODE_ENV === 'production' && !req.secure && req.get('x-forwarded-proto') !== 'https') {
        return res.redirect(`https://${req.get('host')}${req.originalUrl}`);
    }
    next();
});

// CORS configuration
const corsOrigins = process.env.CORS_ORIGIN
    ? process.env.CORS_ORIGIN.split(',')
    : ['http://localhost:3000', 'http://localhost:3001', 'http://localhost:3002'];
const corsOptions = {
    origin: corsOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'X-CSRF-Token'],
    exposedHeaders: ['X-Total-Count'],
    maxAge: 86400,
};
app.use(cors(corsOptions));

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

const logger = require('./utils/logger.js');

app.use((req, res, next) => {
  logger.info('API_REQUEST', {
    method: req.method,
    path: req.path,
    ip: req.ip,
    timestamp: new Date().toISOString()
  });
  next();
});

// Health check endpoint
app.get('/health', (req, res) => {
    res.json({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        service: 'election-management-api',
        version: '1.0.0',
    });
});

app.get('/ready', async (req, res) => {
    // Readiness = mandatory dependencies actually reachable. Postgres is
    // always mandatory; MongoDB/Redis are mandatory only when configured
    // via env (production deployments set them). Booleans only — no
    // connection strings or internals in the body.
    const checks = { postgres: false };
    try {
        await sequelize.authenticate();
        checks.postgres = true;
    } catch { /* reported below */ }

    const mongoConfigured = Boolean(process.env.MONGODB_URI) || process.env.NODE_ENV === 'production';
    if (mongoConfigured) {
        checks.mongodb = mongoose.connection.readyState === 1;
    }

    if (process.env.REDIS_URL && redisClient) {
        try {
            checks.redis = (await redisClient.ping()) === 'PONG';
        } catch {
            checks.redis = false;
        }
    }

    const ready = checks.postgres
        && (checks.mongodb === undefined || checks.mongodb)
        && (checks.redis === undefined || checks.redis);

    res.status(ready ? 200 : 503).json({
        status: ready ? 'ready' : 'not_ready',
        timestamp: new Date().toISOString(),
        service: 'election-management-api',
        checks,
    });
});

// Central CSRF guard for cookie-authenticated unsafe requests (all roles;
// bearer clients exempt by policy — see middleware/csrf.middleware.js).
const { csrfCookieGuard } = require('./middleware/csrf.middleware.js');
app.use('/api/v1', csrfCookieGuard);

// Mount API routes
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/votes', voteRoutes);
app.use('/api/v1/elections', electionRoutes);
app.use('/api/v1/candidates', candidateRoutes);
app.use('/api/v1/results', resultsRoutes);
app.use('/api/v1/audit', auditRoutes);
app.use('/api/v1/voters', voterRoutes);
app.use('/api/v1/students', studentRoutes);
app.use('/api/v1/operations', operationsRoutes);
app.use('/api/v1/verification', verificationRoutes);
app.use('/api/v1/ballots', ballotRoutes);
app.use('/api/v1/custody', custodyRoutes);
app.use('/api/v1/eligibility', eligibilityRoutes);
app.use('/api/v1/supervisor', supervisorRoutes);

// API root endpoint
app.get('/api/v1', (req, res) => {
    res.json({
        message: 'Election Management System API v1',
        endpoints: {
            auth: '/api/v1/auth',
            votes: '/api/v1/votes',
            candidates: '/api/v1/candidates',
            elections: '/api/v1/elections',
        },
    });
});

// 404 handler
app.use((req, res) => {
    res.status(404).json({
        error: {
            message: 'Route not found',
            status: 404,
            path: req.path,
        },
    });
});

// Initialize databases and start server
const startServer = async () => {
    try {
        await initializeDatabases();

        const server = app.listen(PORT, '0.0.0.0', () => {
            console.log(`\n🚀 Server running on port ${PORT}`);
            console.log(`   Health check: http://localhost:${PORT}/health`);
            console.log(`   API endpoint: http://localhost:${PORT}/api/v1`);
        });

        // Real-time telemetry socket. It was previously never initialized,
        // so broadcasts silently went nowhere; it now starts authenticated
        // (verifyClient in websocket.service.js) on path /ws.
        const { initWebSocketServer } = require('./services/websocket.service.js');
        initWebSocketServer(server);
    } catch (error) {
        if (error.code === 'EADDRINUSE') {
            console.error(`❌ Port ${PORT} is already in use.`);
        } else {
            console.error('❌ Failed to start server:', error.message);
            console.error(error.stack);
        }
        process.exit(1);
    }
};

// Graceful shutdown
process.on('SIGTERM', async () => {
    console.log('\n🛑 SIGTERM received, shutting down...');
    await closeDatabases();
    process.exit(0);
});

process.on('SIGINT', async () => {
    console.log('\n🛑 SIGINT received, shutting down...');
    await closeDatabases();
    process.exit(0);
});

if (require.main === module) {
    startServer();
}

module.exports = app;
module.exports.startServer = startServer;
