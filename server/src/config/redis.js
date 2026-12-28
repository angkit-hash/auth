import { createClient } from 'redis';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

export async function connectRedis() {
  if (!env.REDIS_URL) {
    if (env.IS_PRODUCTION) {
      logger.warn('REDIS_URL is not configured; rate limits use per-process memory storage. Configure Redis when running multiple API replicas.');
    }
    return null;
  }

  const client = createClient({ url: env.REDIS_URL });
  client.on('error', (error) => logger.error('Redis client error', { message: error.message }));
  await client.connect();
  logger.info('Redis connected');
  return client;
}

export async function disconnectRedis(client) {
  if (client?.isOpen) await client.quit();
}
