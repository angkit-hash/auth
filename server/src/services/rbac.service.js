import { randomUUID } from 'node:crypto';
import { getDatabase, saveDatabase } from '../config/database.js';
import { ApiError } from '../utils/api-error.js';

const now = () => new Date().toISOString();
function rows(sql, params = []) { const s=getDatabase().prepare(sql); try { s.bind(params); const out=[]; while(s.step()) out.push(s.getAsObject()); return out; } finally { s.free(); } }
function one(sql, params = []) { return rows(sql, params)[0] ?? null; }
function run(sql, params = []) { getDatabase().run(sql, params); }

export const DEFAULT_PERMISSIONS = [
  ['users.read','View users'],['users.manage','Create, update and disable users'],
  ['roles.read','View roles and permissions'],['roles.manage','Create and manage roles'],
  ['users.assign_roles','Assign roles to users'],['database.inspect','Inspect safe database metadata'],
  ['profile.read','View own profile'],['profile.update','Update own profile'],
];

export function initializeRbac() {
  const db=getDatabase();
  db.run(`CREATE TABLE IF NOT EXISTS roles (id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE COLLATE NOCASE, description TEXT NOT NULL DEFAULT '', is_system INTEGER NOT NULL DEFAULT 0, created_at TEXT NOT NULL, updated_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS permissions (id TEXT PRIMARY KEY, code TEXT NOT NULL UNIQUE, description TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS role_permissions (role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE CASCADE, permission_id TEXT NOT NULL REFERENCES permissions(id) ON DELETE CASCADE, PRIMARY KEY(role_id, permission_id));
    CREATE TABLE IF NOT EXISTS user_roles (user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, role_id TEXT NOT NULL REFERENCES roles(id) ON DELETE CASCADE, assigned_at TEXT NOT NULL, assigned_by TEXT, PRIMARY KEY(user_id, role_id));
    CREATE INDEX IF NOT EXISTS idx_user_roles_role ON user_roles(role_id);`);
  for (const [code, description] of DEFAULT_PERMISSIONS) {
    if (!one('SELECT id FROM permissions WHERE code=?',[code])) run('INSERT INTO permissions(id,code,description,created_at) VALUES(?,?,?,?)',[randomUUID(),code,description,now()]);
  }
  const all=rows('SELECT id FROM permissions');
  const definitions={
    'super-admin':{description:'Unrestricted platform access',permissions:all.map(p=>p.id)},
    admin:{description:'Administrative access, excluding Super Admin control',permissions:all.filter((p)=>!['roles.manage'].includes(one('SELECT code FROM permissions WHERE id=?',[p.id])?.code)).map(p=>p.id)},
    manager:{description:'User viewing and permitted resource management',permissions:['users.read','roles.read','profile.read','profile.update']},
    user:{description:'Standard account access',permissions:['profile.read','profile.update']},
  };
  for (const [name, def] of Object.entries(definitions)) {
    let role=one('SELECT id FROM roles WHERE name=?',[name]);
    if (!role) { const id=randomUUID(); run('INSERT INTO roles(id,name,description,is_system,created_at,updated_at) VALUES(?,?,?,?,?,?)',[id,name,def.description,1,now(),now()]); role={id}; }
    for (const codeOrId of def.permissions) {
      const permissionId=codeOrId.includes('-') && codeOrId.length>30 ? codeOrId : one('SELECT id FROM permissions WHERE code=?',[codeOrId])?.id;
      if (permissionId && !one('SELECT role_id FROM role_permissions WHERE role_id=? AND permission_id=?',[role.id,permissionId])) run('INSERT INTO role_permissions(role_id,permission_id) VALUES(?,?)',[role.id,permissionId]);
    }
  }
  // Migrate the old single-role column into the new many-to-many assignment table.
  for (const user of rows('SELECT id, role FROM users')) {
    const roleName=user.role==='admin'?'admin':'user';
    const role=one('SELECT id FROM roles WHERE name=?',[roleName]);
    if (role && !one('SELECT user_id FROM user_roles WHERE user_id=? AND role_id=?',[user.id,role.id])) run('INSERT INTO user_roles(user_id,role_id,assigned_at) VALUES(?,?,?)',[user.id,role.id,now()]);
  }
  saveDatabase();
}

export function getUserAuthorization(userId) {
  const roles=rows('SELECT r.id,r.name FROM roles r JOIN user_roles ur ON ur.role_id=r.id WHERE ur.user_id=? ORDER BY r.name',[userId]);
  const permissions=rows('SELECT DISTINCT p.code FROM permissions p JOIN role_permissions rp ON rp.permission_id=p.id JOIN user_roles ur ON ur.role_id=rp.role_id WHERE ur.user_id=? ORDER BY p.code',[userId]).map(p=>p.code);
  return { roles:roles.map(r=>r.name), permissions };
}
export function listRoles() { return rows('SELECT id,name,description,is_system,created_at,updated_at FROM roles ORDER BY name').map(r=>({...r,permissions:rows('SELECT p.code,p.description FROM permissions p JOIN role_permissions rp ON rp.permission_id=p.id WHERE rp.role_id=? ORDER BY p.code',[r.id])})); }
export function listPermissions() { return rows('SELECT code,description FROM permissions ORDER BY code'); }
export function createRole({name,description='',permissions=[]}) {
  const clean=name.trim().toLowerCase();
  if (!/^[a-z][a-z0-9-]{1,39}$/.test(clean)) throw new ApiError(400,'Role name must be 2–40 characters using lowercase letters, numbers or hyphens.','ROLE_NAME_INVALID');
  if (one('SELECT id FROM roles WHERE name=?',[clean])) throw new ApiError(409,'Role already exists.','ROLE_EXISTS');
  const id=randomUUID(); run('INSERT INTO roles(id,name,description,is_system,created_at,updated_at) VALUES(?,?,?,?,?,?)',[id,clean,description,0,now(),now()]);
  setRolePermissions(id,permissions); saveDatabase(); return one('SELECT id,name,description,is_system FROM roles WHERE id=?',[id]);
}
function setRolePermissions(roleId,codes) {
  if (!Array.isArray(codes) || codes.some(c=>typeof c!=='string')) throw new ApiError(400,'permissions must be an array of permission codes.','PERMISSIONS_INVALID');
  if(codes.length>100) throw new ApiError(400,'A role can have at most 100 permissions.','PERMISSIONS_LIMIT');
  const unique=[...new Set(codes)];
  for (const code of unique) if (!one('SELECT id FROM permissions WHERE code=?',[code])) throw new ApiError(400,`Unknown permission: ${code}`,'PERMISSION_UNKNOWN');
  run('DELETE FROM role_permissions WHERE role_id=?',[roleId]);
  for (const code of unique) run('INSERT INTO role_permissions(role_id,permission_id) VALUES(?,?)',[roleId,one('SELECT id FROM permissions WHERE code=?',[code]).id]);
}
export function updateRole(roleId,{description,permissions}) {
  const role=one('SELECT * FROM roles WHERE id=?',[roleId]); if(!role) throw new ApiError(404,'Role not found.','ROLE_NOT_FOUND');
  if(role.is_system && permissions!==undefined) throw new ApiError(400,'Permissions on built-in system roles cannot be modified. Create a custom role instead.','SYSTEM_ROLE_PROTECTED');
  if(description!==undefined) run('UPDATE roles SET description=?,updated_at=? WHERE id=?',[description,now(),roleId]);
  if(permissions!==undefined) setRolePermissions(roleId,permissions);
  saveDatabase(); return listRoles().find(r=>r.id===roleId);
}
export function deleteRole(roleId) {
  const role=one('SELECT * FROM roles WHERE id=?',[roleId]); if(!role) throw new ApiError(404,'Role not found.','ROLE_NOT_FOUND');
  if(role.is_system) throw new ApiError(400,'System roles cannot be deleted.','SYSTEM_ROLE_PROTECTED');
  run('DELETE FROM roles WHERE id=?',[roleId]); saveDatabase();
}
export function assignRoles(userId,roleNames,actorId) {
  if(!Array.isArray(roleNames)||!roleNames.length||roleNames.some(n=>typeof n!=='string')) throw new ApiError(400,'Provide at least one role name.','ROLES_INVALID');
  if(!one('SELECT id FROM users WHERE id=?',[userId])) throw new ApiError(404,'User not found.','USER_NOT_FOUND');
  if(roleNames.length>10) throw new ApiError(400,'A user can have at most 10 roles.','ROLES_LIMIT');
  const roles=roleNames.map(name=>one('SELECT id,name FROM roles WHERE name=?',[name]));
  if(roles.some(r=>!r)) throw new ApiError(400,'One or more roles do not exist.','ROLE_UNKNOWN');
  const currentRoles=getUserAuthorization(userId).roles;
  if(userId===actorId && !roles.some(r=>r.name==='super-admin') && currentRoles.includes('super-admin')) throw new ApiError(400,'You cannot remove your own Super Admin role.','SELF_ROLE_CHANGE_BLOCKED');
  if(currentRoles.includes('super-admin') && !roles.some(r=>r.name==='super-admin') && !hasAnotherSuperAdmin(userId)) throw new ApiError(400,'At least one Super Admin must remain assigned.','LAST_SUPER_ADMIN_PROTECTED');
  const db=getDatabase(); db.run('BEGIN');
  try { run('DELETE FROM user_roles WHERE user_id=?',[userId]); for(const role of roles) run('INSERT INTO user_roles(user_id,role_id,assigned_at,assigned_by) VALUES(?,?,?,?)',[userId,role.id,now(),actorId]); db.run('COMMIT'); saveDatabase(); }
  catch(e){try{db.run('ROLLBACK')}catch{} throw e;}
  return getUserAuthorization(userId);
}
export function hasAnotherSuperAdmin(exceptUserId) { return Boolean(one("SELECT ur.user_id FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE r.name='super-admin' AND ur.user_id<>? LIMIT 1",[exceptUserId])); }
