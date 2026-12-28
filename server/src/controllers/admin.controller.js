import { inspectDatabase } from '../services/database-inspection.service.js';
import { asyncHandler } from '../utils/async-handler.js';

export const database = asyncHandler(async (_req, res) => {
  res.json({ database: inspectDatabase() });
});
