/**
 * Pruebas de `planPrincipalCost` (HU-02, HU-39): guardar un producto nunca
 * pisa lo que cobra un proveedor con un precio que nadie escribió.
 */
import { describe, expect, it } from 'vitest';
import { planPrincipalCost } from './principal-cost.js';

describe('planPrincipalCost', () => {
  it('un precio de compra nuevo queda en el producto y en su principal', () => {
    expect(
      planPrincipalCost(
        { cost: '980.00', supplierId: 'A' },
        { cost: '1000.00', supplierId: 'A' },
        '980.00',
      ),
    ).toEqual({ productCost: '1000.00', supplierCost: '1000.00' });
  });

  it('otro principal que ya lo vende: el producto pasa a su costo y no se toca', () => {
    expect(
      planPrincipalCost(
        { cost: '980.00', supplierId: 'A' },
        { cost: '980.00', supplierId: 'B' },
        '950.00',
      ),
    ).toEqual({ productCost: '950.00', supplierCost: null });
  });

  it('otro principal que todavía no lo vende: se crea con el precio del producto', () => {
    expect(
      planPrincipalCost(
        { cost: '980.00', supplierId: 'A' },
        { cost: '980.00', supplierId: 'B' },
        null,
      ),
    ).toEqual({ productCost: '980.00', supplierCost: null });
  });

  it('el mismo principal sin tocar el precio conserva lo que cobra', () => {
    expect(
      planPrincipalCost(
        { cost: '980.00', supplierId: 'A' },
        { cost: '980.00', supplierId: 'A' },
        '900.00',
      ),
    ).toEqual({ productCost: '980.00', supplierCost: null });
  });

  it('«980» y «980.00» son el mismo precio', () => {
    expect(
      planPrincipalCost(
        { cost: '980.00', supplierId: 'A' },
        { cost: '980', supplierId: 'A' },
        null,
      ),
    ).toEqual({ productCost: '980', supplierCost: null });
  });

  it('un producto sin principal adopta el costo del que se elige', () => {
    expect(
      planPrincipalCost(
        { cost: '980.00', supplierId: null },
        { cost: '980.00', supplierId: 'B' },
        '950.00',
      ),
    ).toEqual({ productCost: '950.00', supplierCost: null });
  });
});
