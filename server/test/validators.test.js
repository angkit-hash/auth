import test from 'node:test';
import assert from 'node:assert/strict';
import { registerSchema, resetPasswordSchema, forgotPasswordSchema } from '../src/validators/auth.validators.js';

test('registration normalizes usernames and emails', () => {
  const result = registerSchema.parse({ username: 'NorthStar.User', email: 'Person@Example.com', password: 'a-secure-password-123' });
  assert.equal(result.username, 'northstar.user');
  assert.equal(result.email, 'person@example.com');
});

test('password validation rejects inputs that bcrypt would truncate', () => {
  const result = resetPasswordSchema.safeParse({ challengeId: '00000000-0000-4000-8000-000000000000', otp: '123456', newPassword: 'é'.repeat(40) });
  assert.equal(result.success, false);
});

test('forgot-password validation requires an email address', () => {
  assert.equal(forgotPasswordSchema.safeParse({ email: 'not-an-email' }).success, false);
});
