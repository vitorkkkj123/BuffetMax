import { Router } from 'express';
import { getInviteByToken, respondToInvite } from '../controllers/publicInviteController.js';

const router = Router();

router.get('/invites/:token', getInviteByToken);
router.patch('/invites/:token', respondToInvite);

export default router;
