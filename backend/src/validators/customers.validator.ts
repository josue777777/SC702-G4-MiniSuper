/** Validación de altas de clientes e historial paginado (HU-18, HU-36). */
import { z } from 'zod';

/** Esquemas Zod de clientes, fiados e historial de compras (HU-18, HU-36). */

const MAX_PAGE = 1_000_000;

/** Historial dentro de una ventana: cuatro compras por página. */
export const CUSTOMER_HISTORY_PAGE_SIZE = 4;

export const createCustomerSchema = z.object({
  name: z
    .string({ error: 'El nombre es obligatorio.' })
    .trim()
    .min(1, 'El nombre no puede estar vacío.')
    .max(120, 'El nombre no puede superar 120 caracteres.'),
  phone: z
    .string({ error: 'El teléfono debe ser texto.' })
    .trim()
    .max(30, 'El teléfono no puede superar 30 caracteres.')
    .nullish()
    .transform((value) => (value === undefined || value === null || value === '' ? null : value)),
});

export type CreateCustomerInput = z.infer<typeof createCustomerSchema>;

/** Query de `GET /api/customers/:id/history`; el negocio nunca viene del cliente. */
export const customerHistoryQuerySchema = z
  .object({
    type: z
      .enum(['CASH', 'CREDIT_PENDING', 'CREDIT_SETTLED'])
      .optional()
      .or(z.literal(''))
      .transform((value) => (value === '' ? undefined : value)),
    page: z.coerce
      .number({ error: 'La página debe ser un número.' })
      .int('La página debe ser un número entero.')
      .min(1, 'La página mínima es 1.')
      .max(MAX_PAGE, `La página máxima es ${MAX_PAGE}.`)
      .default(1),
  })
  .strict();

export type CustomerHistoryQueryInput = z.infer<typeof customerHistoryQuerySchema>;
