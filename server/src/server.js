import { env } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { connectRedis, disconnectRedis } from './config/redis.js';
import { createApp } from './app.js';
import { logger } from './utils/logger.js';
import { initializeRbac } from './services/rbac.service.js';

let httpServer;
let redisClient;
let shuttingDown = false;

async function start() {
  await connectDatabase();
  initializeRbac();
  redisClient = await connectRedis();
  const app = createApp({ redisClient });

  httpServer = app.listen(env.PORT, () => {
    logger.info('Northstar API listening', { port: env.PORT, environment: env.NODE_ENV });
  });
  httpServer.keepAliveTimeout = 5_000;
  httpServer.headersTimeout = 10_000;
  httpServer.requestTimeout = 30_000;
}

async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info('Shutdown signal received', { signal });

  try {
    if (httpServer) {
      await new Promise((resolve) => httpServer.close(resolve));
    }
    await disconnectRedis(redisClient);
    await disconnectDatabase();
    logger.info('Shutdown complete');
    process.exit(0);
  } catch (error) {
    logger.error('Graceful shutdown failed', { message: error.message });
    process.exit(1);
  }
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));

start().catch((error) => {
  logger.error('Application startup failed', { message: error.message, stack: error.stack });
  process.exit(1);
});
