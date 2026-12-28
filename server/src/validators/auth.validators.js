import { z } from 'zod';

const emailSchema = z.string().trim().email('Enter a valid email address.').max(254).transform((value) => value.toLowerCase());
const usernameSchema = z.string().trim().min(3).max(32).regex(/^[a-zA-Z0-9_.-]+$/, 'Username can contain letters, numbers, dots, underscores and hyphens only.').transform((value) => value.toLowerCase());
const passwordSchema = z.string()
  .min(10, 'Password must be at least 10 characters long.')
  .max(128, 'Password cannot exceed 128 characters.')
  .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, 'Password must be no more than 72 UTF-8 bytes.');
const otpSchema = z.string().regex(/^\d{6}$/, 'Enter the six-digit verification code.');

export const registerSchema = z.object({
  username: usernameSchema,
  email: emailSchema,
  password: passwordSchema,
}).strict();

export const loginSchema = z.object({
  username: z.string().trim().min(1).max(32).transform((value) => value.toLowerCase()),
  password: z.string().min(1).max(128),
}).strict();

export const resendRegistrationOtpSchema = z.object({ email: emailSchema }).strict();
export const forgotPasswordSchema = z.object({ email: emailSchema }).strict();
export const verifyOtpSchema = z.object({ challengeId: z.string().uuid(), otp: otpSchema }).strict();
export const resetPasswordSchema = z.object({
  challengeId: z.string().uuid(),
  otp: otpSchema,
  newPassword: passwordSchema,
}).strict();
