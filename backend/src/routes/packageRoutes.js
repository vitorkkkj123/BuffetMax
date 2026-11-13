import { Router } from 'express';
import { createPackage, deletePackage, listPackages, updatePackage } from '../controllers/packageController.js';
import { authMiddleware } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(authMiddleware);

router.get('/', listPackages);
router.post('/', createPackage);
router.patch('/:id', updatePackage);
router.delete('/:id', deletePackage);

export default router;
