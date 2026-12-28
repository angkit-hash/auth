import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { getDatabase } from '../config/database.js';
import { getUserAuthorization } from '../services/rbac.service.js';
import { ApiError } from '../utils/api-error.js';
import { asyncHandler } from '../utils/async-handler.js';

function findUser(id) {
  const statement=getDatabase().prepare('SELECT id,username,email,token_version FROM users WHERE id=?');
  try { statement.bind([id]); return statement.step()?statement.getAsObject():null; } finally { statement.free(); }
}
export const authenticate=asyncHandler(async(req,_res,next)=>{
  const match=(req.get('authorization')||'').match(/^Bearer\s+(.+)$/i);
  if(!match) throw new ApiError(401,'Authentication required.','AUTH_REQUIRED');
  let payload;
  try { payload=jwt.verify(match[1],env.JWT_SECRET,{issuer:'northstar-api',audience:'northstar-client'}); }
  catch { throw new ApiError(401,'Session expired. Please sign in again.','SESSION_INVALID'); }
  const user=findUser(payload.sub);
  if(!user||payload.ver!==user.token_version) throw new ApiError(401,'Session expired. Please sign in again.','SESSION_REVOKED');
  const authorization=getUserAuthorization(user.id);
  req.auth={...payload,userId:user.id,username:user.username,email:user.email,...authorization};
  next();
});
export function requirePermission(...required) {
  return (req,_res,next)=>{
    if(!required.length||!required.every(code=>req.auth?.permissions?.includes(code))) return next(new ApiError(403,'You do not have permission to perform this action.','PERMISSION_DENIED'));
    next();
  };
}
export function requireRole(...names) {
  return (req,_res,next)=>{
    if(!names.some(name=>req.auth?.roles?.includes(name))) return next(new ApiError(403,'Your role does not allow this action.','ROLE_REQUIRED'));
    next();
  };
}
// Backwards-compatible alias; database inspection now uses a granular permission.
export const requireAdmin=requirePermission('database.inspect');
