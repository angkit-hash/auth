import { rateLimit } from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';

export function createRateLimiter({ redisClient, prefix, windowMs, limit }) {
  const options = {
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many requests. Please try again later.' },
  };

  if (redisClient) {
    options.store = new RedisStore({
      prefix: `northstar:ratelimit:${prefix}:`,
      sendCommand: (...args) => redisClient.sendCommand(args),
    });
  }

  return rateLimit(options);
}
