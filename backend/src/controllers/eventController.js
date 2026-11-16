import crypto from 'node:crypto';
import { query } from '../config/db.js';
import { AppError } from '../middlewares/errorHandler.js';
import { createEventSchema, updateEventSchema } from '../validators/eventValidator.js';

function mapEventRow(row) {
  return {
    id: row.id,
    userId: row.user_id,
    title: row.title,
    clientName: row.client_name,
    clientPhone: row.client_phone,
    eventDate: row.event_date instanceof Date ? row.event_date.toISOString().slice(0, 10) : String(row.event_date).slice(0, 10),
    setupTime: row.setup_time,
    startTime: row.start_time,
    location: row.location,
    guestsCount: Number(row.guests_count),
    menuSummary: row.menu_summary,
    operationalNotes: row.operational_notes,
    status: row.status,
    totalValue: Number(row.total_value),
    depositPaid: Number(row.deposit_paid),
    slotsWaiter: Number(row.slots_waiter),
    slotsKitchen: Number(row.slots_kitchen),
    slotsBar: Number(row.slots_bar),
    publicToken: row.public_token || null,
    createdAt: row.created_at
  };
}

export async function listEvents(req, res, next) {
  try {
    const { status, search } = req.query;
    const params = [req.userId];
    let sql = `
      SELECT e.*,
        (SELECT COUNT(*) FROM event_staff_assignments a WHERE a.event_id = e.id AND a.confirmation_status = 'CONFIRMADO') AS confirmed_staff_count
      FROM events e
      WHERE e.user_id = $1
    `;

    if (status && status !== 'ALL') {
      params.push(status);
      sql += ` AND e.status = $${params.length}`;
    }

    if (search && String(search).trim() !== '') {
      params.push(`%${String(search).trim().toLowerCase()}%`);
      const idx = params.length;
      sql += ` AND (LOWER(e.title) LIKE $${idx} OR LOWER(e.client_name) LIKE $${idx} OR LOWER(e.location) LIKE $${idx})`;
    }

    sql += ' ORDER BY e.event_date ASC, e.created_at DESC';

    const result = await query(sql, params);
    const events = result.rows.map((row) => ({
      ...mapEventRow(row),
      confirmedStaffCount: Number(row.confirmed_staff_count || 0)
    }));

    return res.json({ events });
  } catch (err) {
    return next(err);
  }
}

export async function checkDateConflict(req, res, next) {
  try {
    const date = String(req.query.date || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      throw new AppError('Parâmetro date inválido. Use YYYY-MM-DD.', 400);
    }

    const result = await query(
      `SELECT id, title, status, location
       FROM events
       WHERE user_id = $1 AND event_date = $2 AND status IN ('SINAL_PAGO', 'SEMANA_EVENTO')`,
      [req.userId, date]
    );

    return res.json({
      hasConflict: result.rows.length > 0,
      conflicts: result.rows
    });
  } catch (err) {
    return next(err);
  }
}

export async function getEventById(req, res, next) {
  try {
    const { id } = req.params;
    const eventResult = await query(
      'SELECT * FROM events WHERE id = $1 AND user_id = $2',
      [id, req.userId]
    );

    if (eventResult.rows.length === 0) {
      throw new AppError('Evento não encontrado.', 404);
    }

    const eventRow = eventResult.rows[0];
    if (!eventRow.public_token) {
      const generatedToken = crypto.randomUUID();
      await query('UPDATE events SET public_token = $1 WHERE id = $2', [generatedToken, id]);
      eventRow.public_token = generatedToken;
    }

    const quotesResult = await query(
      'SELECT * FROM quotes WHERE event_id = $1 ORDER BY created_at DESC',
      [id]
    );

    const paymentsResult = await query(
      'SELECT id, amount, method, note, paid_at FROM event_payments WHERE event_id = $1 ORDER BY paid_at DESC',
      [id]
    );

    const assignmentsResult = await query(
      `SELECT a.id, a.staff_member_id, a.assigned_role, a.confirmation_status, a.invite_token, a.responded_at,
              s.name AS staff_name, s.phone AS staff_phone
       FROM event_staff_assignments a
       JOIN staff_members s ON s.id = a.staff_member_id
       WHERE a.event_id = $1
       ORDER BY a.assigned_role ASC, s.name ASC`,
      [id]
    );

    return res.json({
      event: mapEventRow(eventRow),
      quotes: quotesResult.rows.map((q) => ({
        id: q.id,
        packageName: q.package_name,
        pricePerGuest: Number(q.price_per_guest),
        extras: typeof q.extras_json === 'string' ? JSON.parse(q.extras_json) : q.extras_json,
        extrasTotal: Number(q.extras_total),
        depositPercentage: Number(q.deposit_percentage),
        calculatedTotal: Number(q.calculated_total),
        createdAt: q.created_at
      })),
      payments: paymentsResult.rows.map((p) => ({
        id: p.id,
        amount: Number(p.amount),
        method: p.method,
        note: p.note || '',
        paidAt: p.paid_at
      })),
      assignments: assignmentsResult.rows.map((a) => ({
        id: a.id,
        staffMemberId: a.staff_member_id,
        staffName: a.staff_name,
        staffPhone: a.staff_phone,
        assignedRole: a.assigned_role,
        confirmationStatus: a.confirmation_status,
        inviteToken: a.invite_token,
        respondedAt: a.responded_at
      }))
    });
  } catch (err) {
    return next(err);
  }
}

export async function createEvent(req, res, next) {
  try {
    const data = createEventSchema.parse(req.body);

    let effectiveTotal = data.totalValue;
    if (data.quote) {
      const serverExtrasTotal = (data.quote.extras || []).reduce(
        (sum, item) => sum + Number(item.amount || 0),
        0
      );
      const effectiveExtrasTotal = data.quote.extrasTotal ?? serverExtrasTotal;
      effectiveTotal = Number(
        (data.guestsCount * data.quote.pricePerGuest + effectiveExtrasTotal).toFixed(2)
      );
    }

    if (data.depositPaid > effectiveTotal) {
      throw new AppError('O valor pago de sinal não pode ser maior que o valor total do evento.', 400);
    }

    const eventId = crypto.randomUUID();
    const publicToken = crypto.randomUUID();
    const initialStatus = data.depositPaid > 0 ? 'SINAL_PAGO' : 'ORÇADO';

    await query(
      `INSERT INTO events (
        id, user_id, title, client_name, client_phone, event_date, setup_time, start_time,
        location, guests_count, menu_summary, operational_notes, status,
        total_value, deposit_paid, slots_waiter, slots_kitchen, slots_bar, public_token
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)`,
      [
        eventId,
        req.userId,
        data.title,
        data.clientName,
        data.clientPhone || null,
        data.eventDate,
        data.setupTime,
        data.startTime,
        data.location,
        data.guestsCount,
        data.menuSummary || null,
        data.operationalNotes || null,
        initialStatus,
        effectiveTotal,
        data.depositPaid,
        data.slotsWaiter,
        data.slotsKitchen,
        data.slotsBar,
        publicToken
      ]
    );

    if (data.quote) {
      const quoteId = crypto.randomUUID();
      await query(
        `INSERT INTO quotes (
          id, event_id, package_name, price_per_guest, extras_json, extras_total, deposit_percentage, calculated_total
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          quoteId,
          eventId,
          data.quote.packageName,
          data.quote.pricePerGuest,
          JSON.stringify(data.quote.extras || []),
          data.quote.extrasTotal,
          data.quote.depositPercentage,
          effectiveTotal
        ]
      );
    }

    const created = await query('SELECT * FROM events WHERE id = $1', [eventId]);
    return res.status(201).json({ event: mapEventRow(created.rows[0]) });
  } catch (err) {
    return next(err);
  }
}

export async function updateEvent(req, res, next) {
  try {
    const { id } = req.params;
    const data = updateEventSchema.parse(req.body);

    const existing = await query('SELECT * FROM events WHERE id = $1 AND user_id = $2', [id, req.userId]);
    if (existing.rows.length === 0) {
      throw new AppError('Evento não encontrado.', 404);
    }

    const current = existing.rows[0];
    const nextTotal = data.totalValue !== undefined ? data.totalValue : Number(current.total_value);
    const nextDeposit = data.depositPaid !== undefined ? data.depositPaid : Number(current.deposit_paid);
    if (nextDeposit > nextTotal) {
      throw new AppError('O valor pago não pode ultrapassar o valor total do evento.', 400);
    }

    const columnMap = {
      title: 'title',
      clientName: 'client_name',
      clientPhone: 'client_phone',
      eventDate: 'event_date',
      setupTime: 'setup_time',
      startTime: 'start_time',
      location: 'location',
      guestsCount: 'guests_count',
      menuSummary: 'menu_summary',
      operationalNotes: 'operational_notes',
      status: 'status',
      totalValue: 'total_value',
      depositPaid: 'deposit_paid',
      slotsWaiter: 'slots_waiter',
      slotsKitchen: 'slots_kitchen',
      slotsBar: 'slots_bar'
    };

    const setClauses = [];
    const params = [];

    for (const [key, value] of Object.entries(data)) {
      if (value !== undefined && columnMap[key]) {
        params.push(value);
        setClauses.push(`${columnMap[key]} = $${params.length}`);
      }
    }

    params.push(id, req.userId);
    const idIdx = params.length - 1;
    const userIdx = params.length;

    await query(
      `UPDATE events SET ${setClauses.join(', ')} WHERE id = $${idIdx} AND user_id = $${userIdx}`,
      params
    );

    const updated = await query('SELECT * FROM events WHERE id = $1', [id]);
    return res.json({ event: mapEventRow(updated.rows[0]) });
  } catch (err) {
    return next(err);
  }
}

export async function deleteEvent(req, res, next) {
  try {
    const { id } = req.params;
    const existing = await query('SELECT id FROM events WHERE id = $1 AND user_id = $2', [id, req.userId]);
    if (existing.rows.length === 0) {
      throw new AppError('Evento não encontrado.', 404);
    }

    await query('DELETE FROM events WHERE id = $1 AND user_id = $2', [id, req.userId]);
    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
}
