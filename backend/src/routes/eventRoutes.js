import { Router } from 'express';
import {
  checkDateConflict,
  createEvent,
  deleteEvent,
  getEventById,
  listEvents,
  updateEvent
} from '../controllers/eventController.js';
import { addPayment, deletePayment } from '../controllers/paymentController.js';
import { assignStaffToEvent, removeAssignment } from '../controllers/staffController.js';
import { authMiddleware } from '../middlewares/authMiddleware.js';

const router = Router();

router.use(authMiddleware);

router.get('/check-date', checkDateConflict);
router.get('/', listEvents);
router.post('/', createEvent);
router.get('/:id', getEventById);
router.patch('/:id', updateEvent);
router.delete('/:id', deleteEvent);

// Histórico de pagamentos do evento
router.post('/:id/payments', addPayment);
router.delete('/:id/payments/:paymentId', deletePayment);

// Escala de equipe vinculada ao evento
router.post('/:id/assignments', assignStaffToEvent);
router.delete('/:id/assignments/:assignmentId', removeAssignment);

export default router;
