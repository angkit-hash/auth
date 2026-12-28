import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { randomUUID } from 'node:crypto';
import { env } from '../config/env.js';
import { getDatabase, saveDatabase } from '../config/database.js';
import { OTP_PURPOSE, GENERIC_RESET_MESSAGE } from '../constants/auth.constants.js';
import { ApiError } from '../utils/api-error.js';
import { generateOtp, hashOtp, safeDigestEqual } from '../utils/otp.js';
import { sendOtpEmail } from './email.service.js';

const OTP_TTL_MS = env.OTP_TTL_MINUTES * 60 * 1000;
const now = () => new Date().toISOString();

function one(sql, params = []) {
  const statement = getDatabase().prepare(sql);
  try {
    statement.bind(params);
    return statement.step() ? statement.getAsObject() : null;
  } finally { statement.free(); }
}
function many(sql, params = []) {
  const statement = getDatabase().prepare(sql);
  try {
    statement.bind(params);
    const rows = [];
    while (statement.step()) rows.push(statement.getAsObject());
    return rows;
  } finally { statement.free(); }
}
function run(sql, params = []) {
  getDatabase().run(sql, params);
}

async function issueChallenge({ userId, email, purpose, suppressDeliveryErrors = false }) {
  const otp = generateOtp();
  const challengeId = randomUUID();
  const db = getDatabase();
  db.run('BEGIN IMMEDIATE');
  try {
    if (userId) run('DELETE FROM otp_challenges WHERE user_id = ? AND purpose = ?', [userId, purpose]);
    run(
      `INSERT INTO otp_challenges (id, challenge_id, user_id, otp_hash, expires_at, attempts, purpose, created_at)
       VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
      [randomUUID(), challengeId, userId ?? null, hashOtp(otp, env.OTP_PEPPER),
       new Date(Date.now() + OTP_TTL_MS).toISOString(), purpose, now()],
    );
    db.run('COMMIT');
    saveDatabase();
  } catch (error) {
    db.run('ROLLBACK');
    throw error;
  }

  if (email) {
    try {
      await sendOtpEmail(email, otp, purpose);
    } catch {
      run('DELETE FROM otp_challenges WHERE challenge_id = ?', [challengeId]);
      saveDatabase();
      if (!suppressDeliveryErrors) {
        throw new ApiError(503, 'Could not send your verification code. Please try again later.', 'EMAIL_DELIVERY_FAILED');
      }
    }
  }
  return challengeId;
}

async function consumeChallenge({ challengeId, otp, purpose }) {
  const invalidMessage = purpose === OTP_PURPOSE.PASSWORD_RESET
    ? 'This reset request is invalid or expired. Request a new code.'
    : 'This verification request is invalid. Sign in again.';
  const db = getDatabase();
  db.run('BEGIN IMMEDIATE');
  try {
    const challenge = one('SELECT * FROM otp_challenges WHERE challenge_id = ? AND purpose = ?', [challengeId, purpose]);
    if (!challenge) throw new ApiError(400, invalidMessage, 'OTP_INVALID');
    if (Date.parse(challenge.expires_at) <= Date.now()) {
      run('DELETE FROM otp_challenges WHERE id = ?', [challenge.id]);
      db.run('COMMIT'); saveDatabase();
      throw new ApiError(400, 'Code expired. Request a new code.', 'OTP_EXPIRED');
    }
    if (challenge.attempts >= env.OTP_MAX_ATTEMPTS) {
      run('DELETE FROM otp_challenges WHERE id = ?', [challenge.id]);
      db.run('COMMIT'); saveDatabase();
      throw new ApiError(429, 'Too many incorrect attempts. Request a new code.', 'OTP_ATTEMPTS_EXCEEDED');
    }
    const suppliedHash = hashOtp(otp, env.OTP_PEPPER);
    if (!safeDigestEqual(challenge.otp_hash, suppliedHash)) {
      const attempts = challenge.attempts + 1;
      if (attempts >= env.OTP_MAX_ATTEMPTS) run('DELETE FROM otp_challenges WHERE id = ?', [challenge.id]);
      else run('UPDATE otp_challenges SET attempts = ? WHERE id = ?', [attempts, challenge.id]);
      db.run('COMMIT'); saveDatabase();
      if (attempts >= env.OTP_MAX_ATTEMPTS) {
        throw new ApiError(429, 'Too many incorrect attempts. Request a new code.', 'OTP_ATTEMPTS_EXCEEDED');
      }
      throw new ApiError(401, 'Incorrect verification code.', 'OTP_INCORRECT');
    }
    run('DELETE FROM otp_challenges WHERE id = ?', [challenge.id]);
    db.run('COMMIT'); saveDatabase();
    return challenge;
  } catch (error) {
    // A COMMIT above closes the transaction; rollback only when still active.
    try { db.run('ROLLBACK'); } catch {}
    throw error;
  }
}

export async function register({ username, email, password }) {
  const passwordHash = await bcrypt.hash(password, env.BCRYPT_ROUNDS);
  const id = randomUUID();
  const timestamp = now();
  try {
    run(
      `INSERT INTO users (id, username, email, password_hash, token_version, role, email_verified, created_at, updated_at)
       VALUES (?, ?, ?, ?, 0, 'user', 0, ?, ?)`,
      [id, username.toLowerCase(), email.toLowerCase(), passwordHash, timestamp, timestamp],
    );
    const defaultRole = one('SELECT id FROM roles WHERE name = ?', ['user']);
    if (defaultRole) run('INSERT INTO user_roles(user_id, role_id, assigned_at) VALUES (?, ?, ?)', [id, defaultRole.id, timestamp]);
    saveDatabase();
    const challengeId = await issueChallenge({ userId: id, email: email.toLowerCase(), purpose: OTP_PURPOSE.REGISTRATION });
    return { message: 'Account created. Check your email for the verification code.', challengeId, email: email.toLowerCase() };
  } catch (error) {
    if (/UNIQUE constraint failed/i.test(error.message)) {
      throw new ApiError(409, 'That username or email is already registered.', 'ACCOUNT_ALREADY_EXISTS');
    }
    throw error;
  }
}

export async function login({ username, password }) {
  const user = one('SELECT * FROM users WHERE username = ? COLLATE NOCASE', [username]);
  const valid = user ? await bcrypt.compare(password, user.password_hash) : false;
  if (!valid) throw new ApiError(401, 'Invalid username or password.', 'INVALID_CREDENTIALS');
  if (user.email_verified === 0) throw new ApiError(403, 'Verify your email address before signing in. Use the resend verification code option.', 'EMAIL_NOT_VERIFIED');
  const challengeId = await issueChallenge({ userId: user.id, email: user.email, purpose: OTP_PURPOSE.LOGIN });
  const maskedEmail = user.email.replace(/^(.).+(@.*)$/, '$1•••$2');
  return { challengeId, message: `A verification code was sent to ${maskedEmail}.` };
}

export async function forgotPassword({ email }) {
  const user = one('SELECT id, email FROM users WHERE email = ? COLLATE NOCASE', [email]);
  const challengeId = await issueChallenge({
    ...(user ? { userId: user.id, email: user.email } : {}),
    purpose: OTP_PURPOSE.PASSWORD_RESET,
    suppressDeliveryErrors: true,
  });
  return { message: GENERIC_RESET_MESSAGE, challengeId };
}

export async function resetPassword({ challengeId, otp, newPassword }) {
  const challenge = await consumeChallenge({ challengeId, otp, purpose: OTP_PURPOSE.PASSWORD_RESET });
  if (!challenge.user_id) throw new ApiError(400, 'This reset request is invalid or expired. Request a new code.', 'OTP_INVALID');
  const passwordHash = await bcrypt.hash(newPassword, env.BCRYPT_ROUNDS);
  const db = getDatabase();
  db.run('BEGIN IMMEDIATE');
  try {
    // A successful password-reset OTP proves control of the registered email.
    // Complete email verification here so an account that reset its password
    // can sign in without getting trapped by the registration-verification gate.
    run('UPDATE users SET password_hash = ?, email_verified = 1, token_version = token_version + 1, updated_at = ? WHERE id = ?',
      [passwordHash, now(), challenge.user_id]);
    if (db.getRowsModified() !== 1) throw new ApiError(404, 'Account not found. Request a new password reset.', 'ACCOUNT_NOT_FOUND');
    run('DELETE FROM otp_challenges WHERE user_id = ?', [challenge.user_id]);
    db.run('COMMIT'); saveDatabase();
  } catch (error) {
    try { db.run('ROLLBACK'); } catch {}
    throw error;
  }
  return { message: 'Password updated successfully. You can now sign in with your new password.' };
}

export async function resendRegistrationOtp({ email }) {
  const user = one('SELECT id,email,email_verified FROM users WHERE email=? COLLATE NOCASE', [email]);
  if (!user || user.email_verified) return { message: 'If the account needs verification, a new code has been sent.' };
  await issueChallenge({ userId: user.id, email: user.email, purpose: OTP_PURPOSE.REGISTRATION });
  return { message: 'A new verification code has been sent to your email.' };
}

export async function verifyRegistrationOtp({ challengeId, otp }) {
  const challenge = await consumeChallenge({ challengeId, otp, purpose: OTP_PURPOSE.REGISTRATION });
  if (!challenge.user_id) throw new ApiError(400, 'This verification request is invalid. Register again.', 'OTP_INVALID');
  run('UPDATE users SET email_verified=1, updated_at=? WHERE id=?', [now(), challenge.user_id]);
  saveDatabase();
  return { message: 'Email verified. Your account is ready; you can now sign in.' };
}

export async function verifyLoginOtp({ challengeId, otp }) {
  const challenge = await consumeChallenge({ challengeId, otp, purpose: OTP_PURPOSE.LOGIN });
  const user = one('SELECT id, username, email, role, token_version FROM users WHERE id = ?', [challenge.user_id]);
  if (!user) throw new ApiError(401, 'Account not found.', 'ACCOUNT_NOT_FOUND');
  const token = jwt.sign(
    { sub: user.id, username: user.username, role: user.role ?? 'user', ver: user.token_version },
    env.JWT_SECRET,
    { expiresIn: env.JWT_EXPIRES_IN, issuer: 'northstar-api', audience: 'northstar-client' },
  );
  return {
    token, tokenType: 'Bearer', expiresIn: env.JWT_EXPIRES_IN,
    user: { id: user.id, username: user.username, email: user.email },
  };
}

export async function getCurrentUser(userId) {
  const user = one('SELECT id, username, email FROM users WHERE id = ?', [userId]);
  if (!user) throw new ApiError(401, 'Account not found.', 'ACCOUNT_NOT_FOUND');
  return { user: { id: user.id, username: user.username, email: user.email } };
}
