import { Router } from 'express';
import { createStaff, listStaff } from '../controllers/staffController.js';
import { authMiddleware } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(authMiddleware);

router.get('/', listStaff);
router.post('/', createStaff);

export default router;
