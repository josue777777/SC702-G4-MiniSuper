/** Pruebas de validación del historial de compras por cliente (HU-36). */
import { describe, expect, it } from 'vitest';
import { customerHistoryQuerySchema } from './customers.validator.js';

describe('HU-36: consulta del historial del cliente', () => {
  it('usa la primera página y acepta cada categoría con página entera', () => {
    expect(customerHistoryQuerySchema.parse({})).toEqual({ page: 1 });
    expect(customerHistoryQuerySchema.parse({ type: '', page: '1' })).toEqual({
      type: undefined,
      page: 1,
    });
    expect(customerHistoryQuerySchema.parse({ type: 'CREDIT_PENDING', page: '2' })).toEqual({
      type: 'CREDIT_PENDING',
      page: 2,
    });
  });

  it.each([
    { type: 'OTRO' },
    { page: '0' },
    { page: '1.5' },
    { page: '1000001' },
    { pageSize: '4' },
    { businessId: 'negocio-ajeno' },
  ])('rechaza parámetros no admitidos: %j', (query) => {
    expect(customerHistoryQuerySchema.safeParse(query).success).toBe(false);
  });
});
