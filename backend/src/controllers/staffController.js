import crypto from 'node:crypto';
import { query } from '../config/db.js';
import { AppError } from '../middlewares/errorHandler.js';
import { assignStaffSchema, createStaffSchema } from '../validators/staffValidator.js';

export async function listStaff(req, res, next) {
  try {
    const result = await query(
      `SELECT id, name, role, phone, is_active, created_at
       FROM staff_members
       WHERE user_id = $1 AND is_active = $2
       ORDER BY role ASC, name ASC`,
      [req.userId, true]
    );
    return res.json({
      staff: result.rows.map((s) => ({
        id: s.id,
        name: s.name,
        role: s.role,
        phone: s.phone,
        isActive: Boolean(s.is_active),
        createdAt: s.created_at
      }))
    });
  } catch (err) {
    return next(err);
  }
}

export async function createStaff(req, res, next) {
  try {
    const data = createStaffSchema.parse(req.body);
    const id = crypto.randomUUID();

    await query(
      `INSERT INTO staff_members (id, user_id, name, role, phone)
       VALUES ($1, $2, $3, $4, $5)`,
      [id, req.userId, data.name, data.role, data.phone]
    );

    return res.status(201).json({
      staffMember: {
        id,
        name: data.name,
        role: data.role,
        phone: data.phone,
        isActive: true
      }
    });
  } catch (err) {
    return next(err);
  }
}

export async function assignStaffToEvent(req, res, next) {
  try {
    const eventId = req.params.id;
    const data = assignStaffSchema.parse(req.body);

    const eventCheck = await query('SELECT id FROM events WHERE id = $1 AND user_id = $2', [eventId, req.userId]);
    if (eventCheck.rows.length === 0) {
      throw new AppError('Evento não encontrado.', 404);
    }

    const staffCheck = await query(
      'SELECT id, name, role, phone FROM staff_members WHERE id = $1 AND user_id = $2 AND is_active = $3',
      [data.staffMemberId, req.userId, true]
    );
    if (staffCheck.rows.length === 0) {
      throw new AppError('Profissional não encontrado.', 404);
    }

    const existing = await query(
      'SELECT id FROM event_staff_assignments WHERE event_id = $1 AND staff_member_id = $2',
      [eventId, data.staffMemberId]
    );
    if (existing.rows.length > 0) {
      throw new AppError('Este profissional já está escalado neste evento.', 409);
    }

    const staff = staffCheck.rows[0];
    const assignmentId = crypto.randomUUID();
    const inviteToken = crypto.randomUUID();
    const assignedRole = data.assignedRole || staff.role;

    await query(
      `INSERT INTO event_staff_assignments (id, event_id, staff_member_id, assigned_role, confirmation_status, invite_token)
       VALUES ($1, $2, $3, $4, 'PENDENTE', $5)`,
      [assignmentId, eventId, staff.id, assignedRole, inviteToken]
    );

    return res.status(201).json({
      assignment: {
        id: assignmentId,
        staffMemberId: staff.id,
        staffName: staff.name,
        staffPhone: staff.phone,
        assignedRole,
        confirmationStatus: 'PENDENTE',
        inviteToken
      }
    });
  } catch (err) {
    return next(err);
  }
}

export async function removeAssignment(req, res, next) {
  try {
    const { id: eventId, assignmentId } = req.params;

    const eventCheck = await query('SELECT id FROM events WHERE id = $1 AND user_id = $2', [eventId, req.userId]);
    if (eventCheck.rows.length === 0) {
      throw new AppError('Evento não encontrado.', 404);
    }

    const deleted = await query(
      'DELETE FROM event_staff_assignments WHERE id = $1 AND event_id = $2',
      [assignmentId, eventId]
    );

    if (deleted.rowCount === 0) {
      throw new AppError('Escala não encontrada para este evento.', 404);
    }

    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
}
