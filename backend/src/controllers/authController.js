import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { query } from '../config/db.js';
import { env } from '../config/env.js';
import { AppError } from '../middlewares/errorHandler.js';
import { loginSchema, registerSchema } from '../validators/authValidator.js';
import { seedDefaultPackagesForUser } from './packageController.js';

function signToken(userId) {
  return jwt.sign({ sub: userId }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
}

export async function register(req, res, next) {
  try {
    const data = registerSchema.parse(req.body);
    const normalizedEmail = data.email.toLowerCase();

    const existing = await query('SELECT id FROM users WHERE email = $1', [normalizedEmail]);
    if (existing.rows.length > 0) {
      throw new AppError('Já existe uma conta cadastrada com este e-mail.', 409);
    }

    const id = crypto.randomUUID();
    const passwordHash = await bcrypt.hash(data.password, 10);

    await query(
      `INSERT INTO users (id, name, buffet_name, email, password_hash, phone)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [id, data.name, data.buffetName, normalizedEmail, passwordHash, data.phone || null]
    );

    await seedDefaultPackagesForUser(id);

    const token = signToken(id);
    return res.status(201).json({
      token,
      user: {
        id,
        name: data.name,
        buffetName: data.buffetName,
        email: normalizedEmail,
        phone: data.phone || null
      }
    });
  } catch (err) {
    return next(err);
  }
}

export async function login(req, res, next) {
  try {
    const data = loginSchema.parse(req.body);
    const normalizedEmail = data.email.toLowerCase();

    const result = await query(
      'SELECT id, name, buffet_name, email, password_hash, phone FROM users WHERE email = $1',
      [normalizedEmail]
    );

    const user = result.rows[0];
    if (!user) {
      throw new AppError('E-mail ou senha inválidos.', 401);
    }

    const passwordMatches = await bcrypt.compare(data.password, user.password_hash);
    if (!passwordMatches) {
      throw new AppError('E-mail ou senha inválidos.', 401);
    }

    const token = signToken(user.id);
    return res.json({
      token,
      user: {
        id: user.id,
        name: user.name,
        buffetName: user.buffet_name,
        email: user.email,
        phone: user.phone
      }
    });
  } catch (err) {
    return next(err);
  }
}

export async function me(req, res, next) {
  try {
    const result = await query(
      'SELECT id, name, buffet_name, email, phone, created_at FROM users WHERE id = $1',
      [req.userId]
    );
    const user = result.rows[0];
    if (!user) {
      throw new AppError('Usuário não encontrado.', 404);
    }
    return res.json({
      user: {
        id: user.id,
        name: user.name,
        buffetName: user.buffet_name,
        email: user.email,
        phone: user.phone,
        createdAt: user.created_at
      }
    });
  } catch (err) {
    return next(err);
  }
}
