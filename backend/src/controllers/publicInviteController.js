import { query } from '../config/db.js';
import { AppError } from '../middlewares/errorHandler.js';
import { respondInviteSchema } from '../validators/staffValidator.js';

export async function getInviteByToken(req, res, next) {
  try {
    const { token } = req.params;
    const result = await query(
      `SELECT a.id, a.assigned_role, a.confirmation_status, a.responded_at,
              s.name AS staff_name,
              e.title AS event_title, e.event_date, e.setup_time, e.start_time, e.location,
              u.buffet_name
       FROM event_staff_assignments a
       JOIN staff_members s ON s.id = a.staff_member_id
       JOIN events e ON e.id = a.event_id
       JOIN users u ON u.id = e.user_id
       WHERE a.invite_token = $1`,
      [token]
    );

    if (result.rows.length === 0) {
      throw new AppError('Convite não encontrado ou expirado.', 404);
    }

    const row = result.rows[0];
    return res.json({
      invite: {
        staffName: row.staff_name,
        buffetName: row.buffet_name,
        eventTitle: row.event_title,
        eventDate: row.event_date instanceof Date ? row.event_date.toISOString().slice(0, 10) : String(row.event_date).slice(0, 10),
        setupTime: row.setup_time,
        startTime: row.start_time,
        location: row.location,
        assignedRole: row.assigned_role,
        confirmationStatus: row.confirmation_status,
        respondedAt: row.responded_at
      }
    });
  } catch (err) {
    return next(err);
  }
}

export async function respondToInvite(req, res, next) {
  try {
    const { token } = req.params;
    const data = respondInviteSchema.parse(req.body);

    const existing = await query(
      'SELECT id FROM event_staff_assignments WHERE invite_token = $1',
      [token]
    );
    if (existing.rows.length === 0) {
      throw new AppError('Convite não encontrado.', 404);
    }

    const nowIso = new Date().toISOString();
    await query(
      `UPDATE event_staff_assignments
       SET confirmation_status = $1, responded_at = $2
       WHERE invite_token = $3`,
      [data.status, nowIso, token]
    );

    return res.json({
      confirmationStatus: data.status,
      respondedAt: nowIso
    });
  } catch (err) {
    return next(err);
  }
}

export async function getContractByToken(req, res, next) {
  try {
    const { token } = req.params;
    const result = await query(
      `SELECT e.id, e.title, e.client_name, e.client_phone, e.event_date, e.setup_time, e.start_time,
              e.location, e.guests_count, e.menu_summary, e.status, e.total_value, e.deposit_paid, e.created_at,
              u.name AS owner_name, u.buffet_name, u.phone AS buffet_phone, u.email AS buffet_email
       FROM events e
       JOIN users u ON u.id = e.user_id
       WHERE e.public_token = $1`,
      [token]
    );

    if (result.rows.length === 0) {
      throw new AppError('Contrato ou proposta não encontrado.', 404);
    }

    const row = result.rows[0];
    const quotesRes = await query(
      'SELECT package_name, price_per_guest, extras_json, extras_total, deposit_percentage FROM quotes WHERE event_id = $1 ORDER BY created_at DESC LIMIT 1',
      [row.id]
    );
    const paymentsRes = await query(
      'SELECT amount, method, note, paid_at FROM event_payments WHERE event_id = $1 ORDER BY paid_at ASC',
      [row.id]
    );

    const quote = quotesRes.rows[0] || null;
    return res.json({
      contract: {
        buffetName: row.buffet_name,
        ownerName: row.owner_name,
        buffetPhone: row.buffet_phone || '',
        buffetEmail: row.buffet_email,
        title: row.title,
        clientName: row.client_name,
        clientPhone: row.client_phone || '',
        eventDate: row.event_date instanceof Date ? row.event_date.toISOString().slice(0, 10) : String(row.event_date).slice(0, 10),
        setupTime: row.setup_time || '-',
        startTime: row.start_time || '-',
        location: row.location,
        guestsCount: Number(row.guests_count),
        menuSummary: row.menu_summary || '',
        status: row.status,
        totalValue: Number(row.total_value),
        depositPaid: Number(row.deposit_paid),
        createdAt: row.created_at,
        quote: quote
          ? {
              packageName: quote.package_name,
              pricePerGuest: Number(quote.price_per_guest),
              extras: typeof quote.extras_json === 'string' ? JSON.parse(quote.extras_json) : quote.extras_json,
              extrasTotal: Number(quote.extras_total),
              depositPercentage: Number(quote.deposit_percentage)
            }
          : null,
        payments: paymentsRes.rows.map((p) => ({
          amount: Number(p.amount),
          method: p.method,
          note: p.note || '',
          paidAt: p.paid_at
        }))
      }
    });
  } catch (err) {
    return next(err);
  }
}
