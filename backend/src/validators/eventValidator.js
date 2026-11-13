import { z } from 'zod';

const EVENT_STATUSES = ['ORÇADO', 'SINAL_PAGO', 'SEMANA_EVENTO', 'CONCLUIDO'];

export const createEventSchema = z.object({
  title: z.string().trim().min(2, 'Título do evento é obrigatório').max(150),
  clientName: z.string().trim().min(2, 'Nome do cliente é obrigatório').max(120),
  clientPhone: z.string().trim().max(20).optional().default(''),
  eventDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data deve estar no formato YYYY-MM-DD'),
  setupTime: z.string().trim().max(10).optional().default('15:00'),
  startTime: z.string().trim().max(10).optional().default('19:00'),
  location: z.string().trim().min(2, 'Local é obrigatório').max(200),
  guestsCount: z.coerce.number().int().min(1, 'Mínimo de 1 convidado'),
  menuSummary: z.string().trim().max(2000).optional().default(''),
  operationalNotes: z.string().trim().max(2000).optional().default(''),
  totalValue: z.coerce.number().min(0, 'Valor total não pode ser negativo'),
  depositPaid: z.coerce.number().min(0).optional().default(0),
  slotsWaiter: z.coerce.number().int().min(0).optional().default(0),
  slotsKitchen: z.coerce.number().int().min(0).optional().default(0),
  slotsBar: z.coerce.number().int().min(0).optional().default(0),
  quote: z
    .object({
      packageName: z.string().trim().min(1).max(100),
      pricePerGuest: z.coerce.number().min(0),
      extras: z
        .array(
          z.object({
            label: z.string(),
            amount: z.coerce.number().min(0)
          })
        )
        .optional()
        .default([]),
      extrasTotal: z.coerce.number().min(0).optional().default(0),
      depositPercentage: z.coerce.number().min(0).max(1).optional().default(0.5),
      calculatedTotal: z.coerce.number().min(0)
    })
    .optional()
});

export const updateEventSchema = z
  .object({
    title: z.string().trim().min(2).max(150).optional(),
    clientName: z.string().trim().min(2).max(120).optional(),
    clientPhone: z.string().trim().max(20).optional(),
    eventDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    setupTime: z.string().trim().max(10).optional(),
    startTime: z.string().trim().max(10).optional(),
    location: z.string().trim().min(2).max(200).optional(),
    guestsCount: z.coerce.number().int().min(1).optional(),
    menuSummary: z.string().trim().max(2000).optional(),
    operationalNotes: z.string().trim().max(2000).optional(),
    status: z.enum(EVENT_STATUSES).optional(),
    totalValue: z.coerce.number().min(0).optional(),
    depositPaid: z.coerce.number().min(0).optional(),
    slotsWaiter: z.coerce.number().int().min(0).optional(),
    slotsKitchen: z.coerce.number().int().min(0).optional(),
    slotsBar: z.coerce.number().int().min(0).optional()
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Informe ao menos um campo para atualizar.'
  });
