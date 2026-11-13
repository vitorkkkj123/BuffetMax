import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from './errorHandler.js';

export function authMiddleware(req, _res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(new AppError('Token de autenticação ausente ou inválido.', 401));
  }

  const token = authHeader.slice(7).trim();
  try {
    const payload = jwt.verify(token, env.jwtSecret);
    req.userId = payload.sub;
    return next();
  } catch {
    return next(new AppError('Sessão expirada ou token inválido. Faça login novamente.', 401));
  }
}
