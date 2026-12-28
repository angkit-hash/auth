import * as rbac from '../services/rbac.service.js';
import { getDatabase, saveDatabase } from '../config/database.js';
import { asyncHandler } from '../utils/async-handler.js';
import { ApiError } from '../utils/api-error.js';

export const roles=asyncHandler(async(_req,res)=>res.json({roles:rbac.listRoles(),permissions:rbac.listPermissions()}));
export const createRole=asyncHandler(async(req,res)=>res.status(201).json({role:rbac.createRole(req.body||{})}));
export const updateRole=asyncHandler(async(req,res)=>res.json({role:rbac.updateRole(req.params.roleId,req.body||{})}));
export const deleteRole=asyncHandler(async(req,res)=>{rbac.deleteRole(req.params.roleId);res.json({message:'Role deleted.'});});
export const assignRoles=asyncHandler(async(req,res)=>{
  const {roles}=req.body||{}; const authorization=rbac.assignRoles(req.params.userId,roles,req.auth.userId);
  const db=getDatabase(); db.run('UPDATE users SET token_version=token_version+1, role=? WHERE id=?',[authorization.roles.includes('admin')||authorization.roles.includes('super-admin')?'admin':'user',req.params.userId]); saveDatabase();
  res.json({message:'Roles assigned. The user must sign in again.',authorization});
});
export const users=asyncHandler(async(_req,res)=>{
  const db=getDatabase(); const s=db.prepare('SELECT id,username,email,role,created_at,updated_at FROM users ORDER BY created_at DESC LIMIT 200');
  try {const users=[];while(s.step()){const u=s.getAsObject();users.push({...u,...rbac.getUserAuthorization(u.id)});}res.json({users,limit:200});}finally{s.free();}
});
export const myAccess=asyncHandler(async(req,res)=>res.json({user:{id:req.auth.userId,username:req.auth.username,email:req.auth.email},roles:req.auth.roles,permissions:req.auth.permissions}));
