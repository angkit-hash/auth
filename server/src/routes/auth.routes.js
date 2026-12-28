import { Router } from 'express';
import * as authController from '../controllers/auth.controller.js';
import { authenticate } from '../middlewares/authenticate.middleware.js';
import { createRateLimiter } from '../middlewares/rate-limit.middleware.js';

export function createAuthRouter(redisClient) {
  const router = Router();

  router.post('/register', createRateLimiter({ redisClient, prefix: 'register', windowMs: 60 * 60 * 1000, limit: 10 }), authController.register);
  router.post('/resend-registration-otp', createRateLimiter({ redisClient, prefix: 'resend-registration-otp', windowMs: 15 * 60 * 1000, limit: 5 }), authController.resendRegistrationOtp);
  router.post('/verify-registration-otp', createRateLimiter({ redisClient, prefix: 'verify-registration-otp', windowMs: 15 * 60 * 1000, limit: 10 }), authController.verifyRegistrationOtp);
  router.post('/login', createRateLimiter({ redisClient, prefix: 'login', windowMs: 15 * 60 * 1000, limit: 10 }), authController.login);
  router.post('/forgot-password', createRateLimiter({ redisClient, prefix: 'forgot-password', windowMs: 15 * 60 * 1000, limit: 5 }), authController.forgotPassword);
  router.post('/reset-password', createRateLimiter({ redisClient, prefix: 'reset-password', windowMs: 15 * 60 * 1000, limit: 10 }), authController.resetPassword);
  router.post('/verify-otp', createRateLimiter({ redisClient, prefix: 'verify-otp', windowMs: 15 * 60 * 1000, limit: 10 }), authController.verifyLoginOtp);
  router.get('/me', authenticate, authController.me);

  return router;
}
