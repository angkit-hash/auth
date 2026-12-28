import { connectDatabase, getDatabase, disconnectDatabase, saveDatabase } from '../config/database.js';
import { initializeRbac, assignRoles } from '../services/rbac.service.js';
const email=process.argv[2]?.trim().toLowerCase();
if(!email){console.error('Usage: npm run make-super-admin -- user@example.com');process.exit(1);}
try{
 await connectDatabase(); initializeRbac(); const db=getDatabase(); const s=db.prepare('SELECT id FROM users WHERE email=? COLLATE NOCASE'); s.bind([email]); const user=s.step()?s.getAsObject():null; s.free();
 if(!user) throw new Error(`No account found for ${email}. Register it first.`);
 assignRoles(user.id,['super-admin'],'system-cli'); db.run("UPDATE users SET role='admin',token_version=token_version+1 WHERE id=?",[user.id]); saveDatabase();
 console.log(`Super Admin role granted to ${email}. Sign in again.`);
}catch(e){console.error(e.message);process.exitCode=1;}finally{await disconnectDatabase();}
