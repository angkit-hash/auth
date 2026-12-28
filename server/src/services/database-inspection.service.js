import { getDatabase } from '../config/database.js';

function rows(sql) {
  const statement = getDatabase().prepare(sql);
  try {
    const result = [];
    while (statement.step()) result.push(statement.getAsObject());
    return result;
  } finally { statement.free(); }
}

export function inspectDatabase() {
  const tableNames = rows(
    "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
  ).map((row) => row.name);

  const tables = tableNames.map((name) => ({
    name,
    rowCount: rows(`SELECT COUNT(*) AS count FROM "${name}"`)[0].count,
  }));

  // Deliberately omit password_hash, otp_hash, bearer tokens and all secret material.
  const users = rows(`
    SELECT id, username, email, role, token_version, created_at, updated_at
    FROM users ORDER BY created_at DESC LIMIT 100
  `);
  const roles = rows('SELECT id, name, description, is_system, created_at, updated_at FROM roles ORDER BY name');
  const userRoles = rows(`
    SELECT ur.user_id, u.username, r.name AS role, ur.assigned_at, ur.assigned_by
    FROM user_roles ur JOIN users u ON u.id=ur.user_id JOIN roles r ON r.id=ur.role_id
    ORDER BY ur.assigned_at DESC LIMIT 200
  `);
  const rolePermissions = rows(`
    SELECT r.name AS role, p.code AS permission FROM role_permissions rp
    JOIN roles r ON r.id=rp.role_id JOIN permissions p ON p.id=rp.permission_id
    ORDER BY r.name,p.code
  `);
  const otpChallenges = rows(`
    SELECT id, challenge_id, user_id, purpose, expires_at, attempts, created_at
    FROM otp_challenges ORDER BY created_at DESC LIMIT 100
  `);

  return {
    database: 'SQLite',
    tables,
    records: { users, otpChallenges, roles, userRoles, rolePermissions },
    limits: { users: 100, otpChallenges: 100, userRoles: 200 },
    security: 'Sensitive fields such as password hashes and OTP hashes are never returned.',
  };
}
