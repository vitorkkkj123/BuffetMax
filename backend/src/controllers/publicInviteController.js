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
