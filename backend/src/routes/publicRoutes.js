import { Router } from 'express';
import { getContractByToken, getInviteByToken, respondToInvite } from '../controllers/publicInviteController.js';

const router = Router();

router.get('/invites/:token', getInviteByToken);
router.patch('/invites/:token', respondToInvite);
router.get('/contracts/:token', getContractByToken);

export default router;
