import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { randomInt, randomUUID, createHash, timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import db from './db.js';
import { sendOtp } from './mailer.js';

const app = express();
const PORT = Number(process.env.PORT || 4000);
const JWT_SECRET = process.env.JWT_SECRET || 'development-only-change-me';
const OTP_PEPPER = process.env.OTP_PEPPER || 'development-only-otp-pepper';
const OTP_TTL = Number(process.env.OTP_TTL_MINUTES || 5) * 60 * 1000;

if (process.env.NODE_ENV === 'production' && (JWT_SECRET.includes('development-only') || OTP_PEPPER.includes('development-only'))) {
  throw new Error('Set strong JWT_SECRET and OTP_PEPPER values in production.');
}

app.use(helmet());
app.use(cors({ origin: process.env.CLIENT_ORIGIN || 'http://localhost:5173' }));
app.use(express.json({ limit: '20kb' }));
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: 'draft-7', legacyHeaders: false });
app.use('/api/auth', authLimiter);

const registerSchema = z.object({
  username: z.string().trim().min(3).max(32).regex(/^[a-zA-Z0-9_.-]+$/),
  email: z.string().trim().email().max(254),
  password: z.string().min(10).max(128)
});
const loginSchema = z.object({ username: z.string().trim().min(1).max(32), password: z.string().min(1).max(128) });
const otpSchema = z.object({ challengeId: z.string().uuid(), otp: z.string().regex(/^\d{6}$/) });
const otpDigest = (otp) => createHash('sha256').update(`${otp}:${OTP_PEPPER}`).digest('hex');

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));

app.post('/api/auth/register', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Enter a valid username, email and password (at least 10 characters).' });
  const { username, email, password } = parsed.data;
  try {
    const passwordHash = await bcrypt.hash(password, 12);
    const result = db.prepare('INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)').run(username, email, passwordHash);
    return res.status(201).json({ message: 'Account created. You can now sign in.' , userId: result.lastInsertRowid });
  } catch (error) {
    if (String(error.code).startsWith('SQLITE_CONSTRAINT')) return res.status(409).json({ error: 'That username or email is already registered.' });
    console.error(error);
    return res.status(500).json({ error: 'Unable to create account.' });
  }
});

app.post('/api/auth/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Enter your username and password.' });
  const user = db.prepare('SELECT * FROM users WHERE username = ? COLLATE NOCASE').get(parsed.data.username);
  const valid = user ? await bcrypt.compare(parsed.data.password, user.password_hash) : false;
  if (!valid) return res.status(401).json({ error: 'Invalid username or password.' });

  const otp = String(randomInt(0, 1_000_000)).padStart(6, '0');
  const challengeId = randomUUID();
  const now = Date.now();
  db.prepare('DELETE FROM otp_challenges WHERE user_id = ?').run(user.id);
  db.prepare("INSERT INTO otp_challenges (id, user_id, otp_hash, expires_at, created_at, purpose) VALUES (?, ?, ?, ?, ?, 'login')")
    .run(challengeId, user.id, otpDigest(otp), now + OTP_TTL, now);
  try {
    await sendOtp(user.email, otp);
  } catch (error) {
    db.prepare('DELETE FROM otp_challenges WHERE id = ?').run(challengeId);
    console.error('OTP delivery failed:', error);
    return res.status(503).json({ error: 'Could not send your verification code. Please try again later.' });
  }
  return res.json({ challengeId, message: `A verification code was sent to ${user.email.replace(/^(.).+(@.*)$/, '$1•••$2')}.` });
});

// Start a password reset. Always return the same message so account existence
// cannot be discovered by probing email addresses.
app.post('/api/auth/forgot-password', async (req, res) => {
  const parsed = z.object({ email: z.string().trim().email().max(254) }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Enter a valid email address.' });
  const genericMessage = 'If an account exists for that email, a password reset code has been sent.';
  const user = db.prepare('SELECT id, email FROM users WHERE email = ? COLLATE NOCASE').get(parsed.data.email);
  if (!user) return res.json({ message: genericMessage });

  const otp = String(randomInt(0, 1_000_000)).padStart(6, '0');
  const challengeId = randomUUID();
  const now = Date.now();
  db.prepare("DELETE FROM otp_challenges WHERE user_id = ? AND purpose = 'password_reset'").run(user.id);
  db.prepare("INSERT INTO otp_challenges (id, user_id, otp_hash, expires_at, created_at, purpose) VALUES (?, ?, ?, ?, ?, 'password_reset')")
    .run(challengeId, user.id, otpDigest(otp), now + OTP_TTL, now);
  try {
    await sendOtp(user.email, otp, 'password_reset');
  } catch (error) {
    db.prepare('DELETE FROM otp_challenges WHERE id = ?').run(challengeId);
    console.error('Password reset email delivery failed:', error);
    return res.status(503).json({ error: 'Could not send a reset code. Please try again later.' });
  }
  return res.json({ message: genericMessage, challengeId });
});

app.post('/api/auth/reset-password', async (req, res) => {
  const parsed = z.object({
    challengeId: z.string().uuid(),
    otp: z.string().regex(/^\d{6}$/),
    newPassword: z.string().min(10).max(128)
  }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Enter the six-digit code and a password of at least 10 characters.' });
  const { challengeId, otp, newPassword } = parsed.data;
  const challenge = db.prepare("SELECT * FROM otp_challenges WHERE id = ? AND purpose = 'password_reset'").get(challengeId);
  if (!challenge) return res.status(400).json({ error: 'This reset request is invalid. Request a new code.' });
  if (Date.now() > challenge.expires_at) {
    db.prepare('DELETE FROM otp_challenges WHERE id = ?').run(challengeId);
    return res.status(400).json({ error: 'Code expired. Request a new password reset code.' });
  }
  if (challenge.attempts >= 5) {
    db.prepare('DELETE FROM otp_challenges WHERE id = ?').run(challengeId);
    return res.status(429).json({ error: 'Too many incorrect attempts. Request a new code.' });
  }
  const expected = Buffer.from(challenge.otp_hash, 'hex');
  const supplied = Buffer.from(otpDigest(otp), 'hex');
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
    db.prepare('UPDATE otp_challenges SET attempts = attempts + 1 WHERE id = ?').run(challengeId);
    return res.status(401).json({ error: 'Incorrect verification code.' });
  }
  const passwordHash = await bcrypt.hash(newPassword, 12);
  db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(passwordHash, challenge.user_id);
  db.prepare('DELETE FROM otp_challenges WHERE user_id = ?').run(challenge.user_id);
  return res.json({ message: 'Password updated successfully. You can now sign in with your new password.' });
});

app.post('/api/auth/verify-otp', (req, res) => {
  const parsed = otpSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Enter the six-digit verification code.' });
  const { challengeId, otp } = parsed.data;
  const challenge = db.prepare(`SELECT c.*, u.username, u.email FROM otp_challenges c JOIN users u ON u.id = c.user_id WHERE c.id = ? AND c.purpose = 'login'`).get(challengeId);
  if (!challenge) return res.status(400).json({ error: 'This verification request is invalid. Sign in again.' });
  if (Date.now() > challenge.expires_at) {
    db.prepare('DELETE FROM otp_challenges WHERE id = ?').run(challengeId);
    return res.status(400).json({ error: 'Code expired. Please sign in again.' });
  }
  if (challenge.attempts >= 5) {
    db.prepare('DELETE FROM otp_challenges WHERE id = ?').run(challengeId);
    return res.status(429).json({ error: 'Too many incorrect attempts. Please sign in again.' });
  }
  const expected = Buffer.from(challenge.otp_hash, 'hex');
  const supplied = Buffer.from(otpDigest(otp), 'hex');
  if (expected.length !== supplied.length || !timingSafeEqual(expected, supplied)) {
    db.prepare('UPDATE otp_challenges SET attempts = attempts + 1 WHERE id = ?').run(challengeId);
    return res.status(401).json({ error: 'Incorrect verification code.' });
  }
  db.prepare('DELETE FROM otp_challenges WHERE id = ?').run(challengeId);
  const token = jwt.sign({ sub: String(challenge.user_id), username: challenge.username }, JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || '1h' });
  return res.json({ token, user: { id: challenge.user_id, username: challenge.username, email: challenge.email } });
});

function requireAuth(req, res, next) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, '');
  if (!token) return res.status(401).json({ error: 'Authentication required.' });
  try { req.auth = jwt.verify(token, JWT_SECRET); next(); }
  catch { return res.status(401).json({ error: 'Session expired. Please sign in again.' }); }
}
app.get('/api/auth/me', requireAuth, (req, res) => {
  const user = db.prepare('SELECT id, username, email FROM users WHERE id = ?').get(Number(req.auth.sub));
  if (!user) return res.status(401).json({ error: 'Account not found.' });
  res.json({ user });
});

app.use((err, _req, res, _next) => { console.error(err); res.status(500).json({ error: 'Unexpected server error.' }); });
app.listen(PORT, () => console.log(`API ready at http://localhost:${PORT}`));
