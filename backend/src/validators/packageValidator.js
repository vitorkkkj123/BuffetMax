import { z } from 'zod';

export const createPackageSchema = z.object({
  name: z.string().trim().min(2, 'Nome do pacote é obrigatório').max(100),
  description: z.string().trim().max(255).optional().default(''),
  pricePerGuest: z.coerce.number().min(0, 'Preço por convidado não pode ser negativo')
});

export const updatePackageSchema = createPackageSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  { message: 'Informe ao menos um campo para atualizar.' }
);
