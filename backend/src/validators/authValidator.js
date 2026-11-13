import { z } from 'zod';

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Nome deve ter pelo menos 2 caracteres').max(120),
  buffetName: z.string().trim().min(2, 'Nome do buffet deve ter pelo menos 2 caracteres').max(150),
  email: z.string().trim().email('E-mail inválido').max(150),
  password: z.string().min(6, 'Senha deve ter pelo menos 6 caracteres').max(100),
  phone: z.string().trim().max(20).optional().default('')
});

export const loginSchema = z.object({
  email: z.string().trim().email('E-mail inválido'),
  password: z.string().min(1, 'Senha é obrigatória')
});
