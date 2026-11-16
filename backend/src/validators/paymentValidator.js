import { z } from 'zod';

export const createPaymentSchema = z.object({
  amount: z.coerce.number().positive('O valor do pagamento deve ser maior que zero'),
  method: z.enum(['PIX', 'CARTAO', 'DINHEIRO', 'TRANSFERENCIA'], {
    message: 'Método inválido. Use PIX, CARTAO, DINHEIRO ou TRANSFERENCIA'
  }),
  note: z.string().trim().max(255).optional().default('')
});
