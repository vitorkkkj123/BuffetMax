import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler } from './middlewares/errorHandler.js';
import authRoutes from './routes/authRoutes.js';
import eventRoutes from './routes/eventRoutes.js';
import packageRoutes from './routes/packageRoutes.js';
import publicRoutes from './routes/publicRoutes.js';
import staffRoutes from './routes/staffRoutes.js';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.corsOrigin === '*' ? '*' : env.corsOrigin.split(',').map((s) => s.trim())
    })
  );
  app.use(express.json({ limit: '1mb' }));

  const isTest = env.nodeEnv === 'test';
  const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 30,
    skip: () => isTest,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Muitas tentativas de acesso. Aguarde alguns minutos e tente novamente.' }
  });

  const publicLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 60,
    skip: () => isTest,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Limite de requisições excedido. Tente novamente em instantes.' }
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'buffetmax-api' });
  });

  app.use('/api/auth', authLimiter, authRoutes);
  app.use('/api/events', eventRoutes);
  app.use('/api/packages', packageRoutes);
  app.use('/api/staff', staffRoutes);
  app.use('/api/public', publicLimiter, publicRoutes);

  app.use((_req, res) => {
    res.status(404).json({ error: 'Rota não encontrada.' });
  });

  app.use(errorHandler);

  return app;
}
