import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import { createAuthRouter } from './routes/auth.routes.js';
import adminRouter from './routes/admin.routes.js';
import rbacRouter from './routes/rbac.routes.js';
import { requestContext } from './middlewares/request-context.middleware.js';
import { errorHandler, notFoundHandler } from './middlewares/error.middleware.js';
import { isDatabaseReady } from './config/database.js';
import { ApiError } from './utils/api-error.js';

export function createApp({ redisClient = null } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY_HOPS);

  app.use(requestContext);
  app.use(helmet());
  app.use(cors({
    origin(origin, callback) {
      if (!origin || env.CLIENT_ORIGINS.includes(origin)) return callback(null, true);
      return callback(new ApiError(403, 'Origin is not allowed by CORS.', 'CORS_ORIGIN_DENIED'));
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: false,
    maxAge: 600,
  }));
  app.use(express.json({ limit: '10kb', strict: true }));
  app.use(express.urlencoded({ extended: false, limit: '10kb' }));

  app.get('/api/health/live', (_req, res) => res.status(200).json({ status: 'ok' }));
  const readinessHandler = (_req, res) => {
    const databaseReady = isDatabaseReady();
    const redisConfigured = Boolean(redisClient);
    const redisReady = !redisConfigured || redisClient.isReady;
    const ready = databaseReady && redisReady;
    return res.status(ready ? 200 : 503).json({
      status: ready ? 'ready' : 'not_ready',
      dependencies: { sqlite: databaseReady ? 'connected' : 'unavailable', redis: redisConfigured ? (redisReady ? 'connected' : 'unavailable') : 'not_configured' },
    });
  };
  app.get('/api/health/ready', readinessHandler);
  app.get('/api/health', readinessHandler);

  app.use('/api/auth', createAuthRouter(redisClient));
  app.use('/api/admin', adminRouter);
  app.use('/api/rbac', rbacRouter);
  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
