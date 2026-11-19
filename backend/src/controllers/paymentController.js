import crypto from 'node:crypto';
import { query } from '../config/db.js';
import { AppError } from '../middlewares/errorHandler.js';
import { createPaymentSchema } from '../validators/paymentValidator.js';

export async function addPayment(req, res, next) {
  try {
    const eventId = req.params.id;
    const data = createPaymentSchema.parse(req.body);

    const eventRes = await query(
      'SELECT id, total_value, deposit_paid, status FROM events WHERE id = $1 AND user_id = $2',
      [eventId, req.userId]
    );
    if (eventRes.rows.length === 0) {
      throw new AppError('Evento não encontrado.', 404);
    }

    const ev = eventRes.rows[0];
    const totalValue = Number(ev.total_value);
    const currentPaid = Number(ev.deposit_paid);
    const nextPaid = Number((currentPaid + data.amount).toFixed(2));

    if (nextPaid > totalValue) {
      throw new AppError(
        `Pagamento excede o saldo restante (${(totalValue - currentPaid).toFixed(2)}).`,
        400
      );
    }

    const paymentId = crypto.randomUUID();
    const paidAt = new Date().toISOString();

    await query(
      `INSERT INTO event_payments (id, event_id, amount, method, note, paid_at)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [paymentId, eventId, data.amount, data.method, data.note || null, paidAt]
    );

    const nextStatus = ev.status === 'ORÇADO' ? 'SINAL_PAGO' : ev.status;
    await query(
      'UPDATE events SET deposit_paid = $1, status = $2 WHERE id = $3 AND user_id = $4',
      [nextPaid, nextStatus, eventId, req.userId]
    );

    return res.status(201).json({
      payment: {
        id: paymentId,
        amount: data.amount,
        method: data.method,
        note: data.note || '',
        paidAt
      },
      depositPaid: nextPaid,
      status: nextStatus
    });
  } catch (err) {
    return next(err);
  }
}

export async function deletePayment(req, res, next) {
  try {
    const { id: eventId, paymentId } = req.params;

    const eventRes = await query(
      'SELECT id, deposit_paid, status FROM events WHERE id = $1 AND user_id = $2',
      [eventId, req.userId]
    );
    if (eventRes.rows.length === 0) {
      throw new AppError('Evento não encontrado.', 404);
    }

    const payRes = await query(
      'SELECT id, amount FROM event_payments WHERE id = $1 AND event_id = $2',
      [paymentId, eventId]
    );
    if (payRes.rows.length === 0) {
      throw new AppError('Pagamento não encontrado.', 404);
    }

    const amountToRemove = Number(payRes.rows[0].amount);
    const currentPaid = Number(eventRes.rows[0].deposit_paid);
    const nextPaid = Math.max(0, Number((currentPaid - amountToRemove).toFixed(2)));
    const currentStatus = eventRes.rows[0].status;
    const nextStatus = nextPaid === 0 && currentStatus === 'SINAL_PAGO' ? 'ORÇADO' : currentStatus;

    await query('DELETE FROM event_payments WHERE id = $1 AND event_id = $2', [paymentId, eventId]);
    await query('UPDATE events SET deposit_paid = $1, status = $2 WHERE id = $3 AND user_id = $4', [
      nextPaid,
      nextStatus,
      eventId,
      req.userId
    ]);

    return res.json({ depositPaid: nextPaid, status: nextStatus });
  } catch (err) {
    return next(err);
  }
}
