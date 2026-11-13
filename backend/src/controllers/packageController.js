import crypto from 'node:crypto';
import { query } from '../config/db.js';
import { AppError } from '../middlewares/errorHandler.js';
import { createPackageSchema, updatePackageSchema } from '../validators/packageValidator.js';

export const DEFAULT_PACKAGES = [
  {
    name: 'Coquetel Clássico',
    description: 'Salgados finos, finger foods e bebidas não alcoólicas',
    pricePerGuest: 85
  },
  {
    name: 'Jantar Completo',
    description: 'Entradas, 2 pratos principais, guarnições e sobremesa',
    pricePerGuest: 135
  },
  {
    name: 'Churrasco Premium',
    description: 'Cortes nobres, buffet de saladas e guarnições',
    pricePerGuest: 155
  }
];

export async function seedDefaultPackagesForUser(userId) {
  for (const pkg of DEFAULT_PACKAGES) {
    await query(
      `INSERT INTO packages (id, user_id, name, description, price_per_guest)
       VALUES ($1, $2, $3, $4, $5)`,
      [crypto.randomUUID(), userId, pkg.name, pkg.description, pkg.pricePerGuest]
    );
  }
}

export async function listPackages(req, res, next) {
  try {
    const result = await query(
      `SELECT id, name, description, price_per_guest, created_at
       FROM packages
       WHERE user_id = $1 AND is_active = $2
       ORDER BY price_per_guest ASC, name ASC`,
      [req.userId, true]
    );

    return res.json({
      packages: result.rows.map((p) => ({
        id: p.id,
        name: p.name,
        description: p.description || '',
        pricePerGuest: Number(p.price_per_guest),
        createdAt: p.created_at
      }))
    });
  } catch (err) {
    return next(err);
  }
}

export async function createPackage(req, res, next) {
  try {
    const data = createPackageSchema.parse(req.body);
    const id = crypto.randomUUID();

    await query(
      `INSERT INTO packages (id, user_id, name, description, price_per_guest)
       VALUES ($1, $2, $3, $4, $5)`,
      [id, req.userId, data.name, data.description || null, data.pricePerGuest]
    );

    return res.status(201).json({
      pkg: {
        id,
        name: data.name,
        description: data.description || '',
        pricePerGuest: data.pricePerGuest
      }
    });
  } catch (err) {
    return next(err);
  }
}

export async function updatePackage(req, res, next) {
  try {
    const { id } = req.params;
    const data = updatePackageSchema.parse(req.body);

    const existing = await query('SELECT id FROM packages WHERE id = $1 AND user_id = $2 AND is_active = $3', [
      id,
      req.userId,
      true
    ]);
    if (existing.rows.length === 0) {
      throw new AppError('Pacote não encontrado.', 404);
    }

    const setClauses = [];
    const params = [];
    if (data.name !== undefined) {
      params.push(data.name);
      setClauses.push(`name = $${params.length}`);
    }
    if (data.description !== undefined) {
      params.push(data.description || null);
      setClauses.push(`description = $${params.length}`);
    }
    if (data.pricePerGuest !== undefined) {
      params.push(data.pricePerGuest);
      setClauses.push(`price_per_guest = $${params.length}`);
    }

    params.push(id, req.userId);
    await query(
      `UPDATE packages SET ${setClauses.join(', ')} WHERE id = $${params.length - 1} AND user_id = $${params.length}`,
      params
    );

    const updated = await query('SELECT id, name, description, price_per_guest FROM packages WHERE id = $1', [id]);
    const p = updated.rows[0];
    return res.json({
      pkg: {
        id: p.id,
        name: p.name,
        description: p.description || '',
        pricePerGuest: Number(p.price_per_guest)
      }
    });
  } catch (err) {
    return next(err);
  }
}

export async function deletePackage(req, res, next) {
  try {
    const { id } = req.params;
    const result = await query(
      'UPDATE packages SET is_active = $1 WHERE id = $2 AND user_id = $3 AND is_active = $4',
      [false, id, req.userId, true]
    );
    if (result.rowCount === 0) {
      throw new AppError('Pacote não encontrado.', 404);
    }
    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
}
