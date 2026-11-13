import { z } from 'zod';

const ROLES = ['GARCOM', 'COZINHA', 'BARMAN'];

export const createStaffSchema = z.object({
  name: z.string().trim().min(2, 'Nome é obrigatório').max(120),
  role: z.enum(ROLES, { message: 'Função deve ser GARCOM, COZINHA ou BARMAN' }),
  phone: z.string().trim().min(8, 'Telefone é obrigatório').max(20)
});

export const assignStaffSchema = z.object({
  staffMemberId: z.string().uuid('ID do profissional inválido'),
  assignedRole: z.enum(ROLES).optional()
});

export const respondInviteSchema = z.object({
  status: z.enum(['CONFIRMADO', 'RECUSADO'], {
    message: 'Status deve ser CONFIRMADO ou RECUSADO'
  })
});
