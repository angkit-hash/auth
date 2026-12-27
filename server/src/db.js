import initSqlJs from 'sql.js';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(here, '../data');
const dbFile = path.join(dataDir, 'auth.sqlite');
fs.mkdirSync(dataDir, { recursive: true });

// sql.js is SQLite compiled to WebAssembly, so Windows does not need C++ build tools.
const SQL = await initSqlJs({ locateFile: (file) => require.resolve(`sql.js/dist/${file}`) });
const database = fs.existsSync(dbFile)
  ? new SQL.Database(new Uint8Array(fs.readFileSync(dbFile)))
  : new SQL.Database();
database.run('PRAGMA foreign_keys = ON');

database.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE COLLATE NOCASE,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
  CREATE TABLE IF NOT EXISTS otp_challenges (
    id TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    otp_hash TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    purpose TEXT NOT NULL DEFAULT 'login'
  );
`);

// Upgrade databases created by earlier versions of the starter.
const otpColumns = database.exec('PRAGMA table_info(otp_challenges)')[0]?.values?.map((row) => row[1]) ?? [];
if (!otpColumns.includes('purpose')) {
  database.run("ALTER TABLE otp_challenges ADD COLUMN purpose TEXT NOT NULL DEFAULT 'login'");
  persist();
}

function persist() {
  const bytes = database.export();
  fs.writeFileSync(dbFile, Buffer.from(bytes));
}

const db = {
  exec(sql) {
    database.exec(sql);
    persist();
  },
  prepare(sql) {
    return {
      get(...params) {
        const statement = database.prepare(sql);
        try {
          statement.bind(params);
          return statement.step() ? statement.getAsObject() : undefined;
        } finally {
          statement.free();
        }
      },
      all(...params) {
        const statement = database.prepare(sql);
        const rows = [];
        try {
          statement.bind(params);
          while (statement.step()) rows.push(statement.getAsObject());
          return rows;
        } finally {
          statement.free();
        }
      },
      run(...params) {
        database.run(sql, params);
        const result = {
          changes: database.getRowsModified(),
          lastInsertRowid: database.exec('SELECT last_insert_rowid() AS id')[0]?.values[0]?.[0] ?? 0
        };
        persist();
        return result;
      }
    };
  }
};

export default db;
