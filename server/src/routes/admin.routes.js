import { Router } from 'express';
import { authenticate, requireAdmin } from '../middlewares/authenticate.middleware.js';
import * as adminController from '../controllers/admin.controller.js';

const router = Router();
router.get('/database', authenticate, requireAdmin, adminController.database);
export default router;
