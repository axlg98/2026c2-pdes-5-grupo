import { Router } from 'express';
import { createAdminReportController } from '../controllers/adminReportController.js';
import { auth } from '../middlewares/auth.js';
import { requireRol } from '../middlewares/requireRol.js';
import { ROLES } from '../constants/roles.js';

export default function createAdminReportRouter(database) {
  const router = Router();
  const controller = createAdminReportController(database);

  router.use(auth, requireRol(ROLES.ADMIN));
  router.get('/', controller.obtenerReportes);

  return router;
}
