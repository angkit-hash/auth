import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import initSqlJs from 'sql.js';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const databasePath = path.resolve(here, '../../', env.SQLITE_PATH);
let SQL;
let database;

function persist() {
  fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  fs.writeFileSync(databasePath, Buffer.from(database.export()));
}

export async function connectDatabase() {
  SQL ??= await initSqlJs({ locateFile: () => require.resolve('sql.js/dist/sql-wasm.wasm') });
  fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  if (fs.existsSync(databasePath)) {
    database = new SQL.Database(new Uint8Array(fs.readFileSync(databasePath)));
  } else {
    database = new SQL.Database();
  }
  database.run('PRAGMA foreign_keys = ON;');
  database.run('PRAGMA journal_mode = MEMORY;');
  database.run(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL COLLATE NOCASE UNIQUE,
      email TEXT NOT NULL COLLATE NOCASE UNIQUE,
      password_hash TEXT NOT NULL,
      token_version INTEGER NOT NULL DEFAULT 0,
      role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user','admin')),
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS otp_challenges (
      id TEXT PRIMARY KEY,
      challenge_id TEXT NOT NULL UNIQUE,
      user_id TEXT NULL REFERENCES users(id) ON DELETE CASCADE,
      otp_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      purpose TEXT NOT NULL CHECK(purpose IN ('login','registration','password_reset')),
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_otp_user_purpose ON otp_challenges(user_id, purpose);
    CREATE INDEX IF NOT EXISTS idx_otp_expiry ON otp_challenges(expires_at);
  `);
  // Upgrade older OTP tables whose CHECK constraint did not include registration.
  const otpSchema = database.exec("SELECT sql FROM sqlite_master WHERE type='table' AND name='otp_challenges'")[0]?.values?.[0]?.[0] ?? '';
  if (otpSchema && !otpSchema.includes('registration')) {
    database.run(`CREATE TABLE otp_challenges_new (
      id TEXT PRIMARY KEY, challenge_id TEXT NOT NULL UNIQUE,
      user_id TEXT NULL REFERENCES users(id) ON DELETE CASCADE,
      otp_hash TEXT NOT NULL, expires_at TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      purpose TEXT NOT NULL CHECK(purpose IN ('login','registration','password_reset')),
      created_at TEXT NOT NULL
    )`);
    database.run(`INSERT INTO otp_challenges_new (id,challenge_id,user_id,otp_hash,expires_at,attempts,purpose,created_at)
      SELECT id,challenge_id,user_id,otp_hash,expires_at,attempts,purpose,created_at FROM otp_challenges`);
    database.run('DROP TABLE otp_challenges');
    database.run('ALTER TABLE otp_challenges_new RENAME TO otp_challenges');
    database.run('CREATE INDEX IF NOT EXISTS idx_otp_user_purpose ON otp_challenges(user_id,purpose)');
    database.run('CREATE INDEX IF NOT EXISTS idx_otp_expiry ON otp_challenges(expires_at)');
  }
  // Add columns introduced by this version without discarding existing SQLite accounts.
  const columns = database.exec('PRAGMA table_info(users)')[0]?.values?.map((row) => row[1]) ?? [];
  if (!columns.includes('email_verified')) database.run('ALTER TABLE users ADD COLUMN email_verified INTEGER NOT NULL DEFAULT 1');
  if (!columns.includes('token_version')) database.run('ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0');
  if (!columns.includes('role')) database.run("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user','admin'))");
  if (!columns.includes('created_at')) database.run("ALTER TABLE users ADD COLUMN created_at TEXT NOT NULL DEFAULT ''");
  if (!columns.includes('updated_at')) database.run("ALTER TABLE users ADD COLUMN updated_at TEXT NOT NULL DEFAULT ''");
  database.run('DELETE FROM otp_challenges WHERE expires_at <= ?', [new Date().toISOString()]);
  persist();
  logger.info('SQLite database connected', { database: path.basename(databasePath) });
}

export function getDatabase() {
  if (!database) throw new Error('SQLite database is not initialized.');
  return database;
}

export function saveDatabase() {
  if (!database) throw new Error('SQLite database is not initialized.');
  persist();
}

export function isDatabaseReady() {
  return Boolean(database);
}

export async function disconnectDatabase() {
  if (database) {
    persist();
    database.close();
    database = undefined;
  }
}
