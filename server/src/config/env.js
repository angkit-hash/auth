import 'dotenv/config';
import { z } from 'zod';

const emptyToUndefined = (value) => value === '' ? undefined : value;

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  SQLITE_PATH: z.string().trim().min(1).default('data/northstar.sqlite'),
  REDIS_URL: z.preprocess(emptyToUndefined, z.string().url().optional()),
  CLIENT_ORIGIN: z.string().trim().min(1).default('http://localhost:5173'),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(10).default(0),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must contain at least 32 characters.'),
  JWT_EXPIRES_IN: z.string().trim().min(1).default('1h'),
  OTP_PEPPER: z.string().min(32, 'OTP_PEPPER must contain at least 32 characters.'),
  OTP_TTL_MINUTES: z.coerce.number().int().min(2).max(15).default(5),
  OTP_MAX_ATTEMPTS: z.coerce.number().int().min(3).max(10).default(5),
  BCRYPT_ROUNDS: z.coerce.number().int().min(10).max(14).default(12),
  RESEND_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  RESEND_FROM: z.string().trim().min(3).default('Northstar <onboarding@resend.dev>'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
}).superRefine((values, context) => {
  if (values.NODE_ENV === 'production') {
    for (const key of ['JWT_SECRET', 'OTP_PEPPER']) {
      if (/replace|change-me|example|development|dev-only/i.test(values[key])) {
        context.addIssue({ code: z.ZodIssueCode.custom, path: [key], message: `${key} must be a generated secret, not a placeholder.` });
      }
    }
    if (!values.RESEND_API_KEY) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['RESEND_API_KEY'], message: 'RESEND_API_KEY is required in production.' });
    }
    if (/onboarding@resend\.dev/i.test(values.RESEND_FROM)) {
      context.addIssue({ code: z.ZodIssueCode.custom, path: ['RESEND_FROM'], message: 'Use a sender address on your own verified domain in production.' });
    }
  }
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  const details = parsed.error.issues.map((issue) => `- ${issue.path.join('.')}: ${issue.message}`).join('\\n');
  throw new Error(`Invalid environment configuration:\\n${details}`);
}

export const env = Object.freeze({
  ...parsed.data,
  CLIENT_ORIGINS: parsed.data.CLIENT_ORIGIN.split(',').map((origin) => origin.trim()).filter(Boolean),
  IS_PRODUCTION: parsed.data.NODE_ENV === 'production',
});
