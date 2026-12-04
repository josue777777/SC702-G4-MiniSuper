import { describe, expect, it } from 'vitest';
import {
  COFFEE_ID,
  FakePurchaseOrdersRepository,
  INACTIVE_SUPPLIER_ID,
  MISSING_ORDER_ID,
  NOT_SUPPLIED_ID,
  OTHER_SUPPLIER_ID,
  RICE_ID,
  SUPPLIER_ID,
} from '../testing/purchase-orders.repository.fake.js';
import type { CandidateSupplier, LowStockCandidate } from '../types/purchase-orders.js';
import {
  calculateTotal,
  chooseSupplier,
  PurchaseOrdersService,
  resolveReceiptLots,
  suggestedQuantity,
} from './purchase-orders.service.js';

/** Reglas de negocio de pedidos a proveedor (HU-22, HU-24), con el doble de repositorio. */

function setup() {
  const repository = new FakePurchaseOrdersRepository();

  return { repository, service: new PurchaseOrdersService(repository) };
}

describe('calculateTotal', () => {
  it('suma cantidad × costo sin errores de redondeo', () => {
    expect(
      calculateTotal([
        { quantity: 3, unitCost: '1000.50' },
        { quantity: 10, unitCost: '0.10' },
      ]),
    ).toBe('3002.50');
  });
});

describe('suggestedQuantity (HU-23)', () => {
  it('repone hasta el máximo cuando está definido por encima del mínimo', () => {
    expect(suggestedQuantity(2, 10, 20)).toBe(18);
  });

  it('sin máximo, repone hasta pasar el mínimo por una unidad', () => {
    expect(suggestedQuantity(5, 5, 0)).toBe(1);
    expect(suggestedQuantity(0, 5, 0)).toBe(6);
  });

  it('un máximo que no supera el mínimo no cuenta', () => {
    expect(suggestedQuantity(3, 10, 8)).toBe(8);
  });
});

describe('chooseSupplier (HU-23)', () => {
  const a: CandidateSupplier = {
    supplierId: SUPPLIER_ID,
    supplierName: 'Distribuidora Central',
    unitCost: '1000.50',
    isPreferred: false,
  };
  const b: CandidateSupplier = {
    supplierId: OTHER_SUPPLIER_ID,
    supplierName: 'Lácteos del Valle',
    unitCost: '690.00',
    isPreferred: false,
  };

  it('elige al proveedor principal', () => {
    expect(chooseSupplier([a, { ...b, isPreferred: true }])?.supplierId).toBe(OTHER_SUPPLIER_ID);
  });

  it('sin principal, elige al único proveedor activo', () => {
    expect(chooseSupplier([a])).toEqual(a);
  });

  it('con varios proveedores y ninguno principal, no adivina', () => {
    expect(chooseSupplier([a, b])).toBeNull();
  });

  it('sin proveedores activos, no hay a quién pedir', () => {
    expect(chooseSupplier([])).toBeNull();
  });
});

describe('PurchaseOrdersService.listSuggestions (HU-23)', () => {
  function candidate(
    productId: string,
    name: string,
    stock: number,
    suppliers: CandidateSupplier[],
  ): LowStockCandidate {
    return {
      productId,
      productCode: productId.slice(0, 4),
      productName: name,
      stock,
      minStock: 5,
      maxStock: 20,
      suppliers,
    };
  }

  const central = (unitCost: string): CandidateSupplier => ({
    supplierId: SUPPLIER_ID,
    supplierName: 'Distribuidora Central',
    unitCost,
    isPreferred: true,
  });

  it('agrupa por proveedor, calcula cantidades y total estimado, y deja «Sin proveedor» al final', async () => {
    const { repository, service } = setup();
    repository.lowStockCandidates = [
      candidate(NOT_SUPPLIED_ID, 'Azúcar 1 kg', 1, []),
      candidate(COFFEE_ID, 'Café molido 500 g', 17, [central('1000.50')]),
      candidate(RICE_ID, 'Arroz 1 kg', 2, [central('700.00')]),
    ];

    const groups = await service.listSuggestions();

    expect(groups).toEqual([
      {
        supplierId: SUPPLIER_ID,
        supplierName: 'Distribuidora Central',
        estimatedTotal: '15601.50',
        items: [
          expect.objectContaining({
            productId: COFFEE_ID,
            suggestedQuantity: 3,
            unitCost: '1000.50',
          }),
          expect.objectContaining({
            productId: RICE_ID,
            suggestedQuantity: 18,
            unitCost: '700.00',
          }),
        ],
      },
      {
        supplierId: null,
        supplierName: null,
        estimatedTotal: null,
        items: [
          expect.objectContaining({
            productId: NOT_SUPPLIED_ID,
            productName: 'Azúcar 1 kg',
            stock: 1,
            minStock: 5,
            maxStock: 20,
            suggestedQuantity: 19,
            unitCost: null,
          }),
        ],
      },
    ]);
  });

  it('sin productos en su mínimo devuelve una lista vacía', async () => {
    const { service } = setup();

    await expect(service.listSuggestions()).resolves.toEqual([]);
  });
});

describe('PurchaseOrdersService.createOrder (HU-24)', () => {
  it('usa el costo acordado con el proveedor y calcula el total', async () => {
    const { repository, service } = setup();

    const order = await service.createOrder({
      supplierId: SUPPLIER_ID,
      notes: null,
      items: [
        { productId: COFFEE_ID, quantity: 2 },
        { productId: RICE_ID, quantity: 5 },
      ],
    });

    expect(repository.createdPlans[0]?.items).toEqual([
      { productId: COFFEE_ID, quantity: 2, unitCost: '1000.50' },
      { productId: RICE_ID, quantity: 5, unitCost: '700.00' },
    ]);
    expect(order.total).toBe('5501.00');
    expect(order.status).toBe('PENDING');
  });

  it('responde 400 si el proveedor no existe o está inactivo', async () => {
    const { repository, service } = setup();

    await expect(
      service.createOrder({
        supplierId: INACTIVE_SUPPLIER_ID,
        notes: null,
        items: [{ productId: COFFEE_ID, quantity: 1 }],
      }),
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(repository.createdPlans).toEqual([]);
  });

  it('responde 400 si se pide un producto que ese proveedor no suministra', async () => {
    const { repository, service } = setup();

    await expect(
      service.createOrder({
        supplierId: SUPPLIER_ID,
        notes: null,
        items: [{ productId: NOT_SUPPLIED_ID, quantity: 1 }],
      }),
    ).rejects.toMatchObject({ statusCode: 400 });
    expect(repository.createdPlans).toEqual([]);
  });
});

describe('PurchaseOrdersService historial (HU-22)', () => {
  it('lista del más reciente al más antiguo y filtra por proveedor', async () => {
    const { service } = setup();
    const first = await service.createOrder({
      supplierId: SUPPLIER_ID,
      notes: null,
      items: [{ productId: COFFEE_ID, quantity: 1 }],
    });
    const second = await service.createOrder({
      supplierId: OTHER_SUPPLIER_ID,
      notes: null,
      items: [{ productId: RICE_ID, quantity: 1 }],
    });
    const third = await service.createOrder({
      supplierId: SUPPLIER_ID,
      notes: null,
      items: [{ productId: RICE_ID, quantity: 4 }],
    });

    expect((await service.listOrders({})).map((order) => order.id)).toEqual([
      third.id,
      second.id,
      first.id,
    ]);
    expect(
      (await service.listOrders({ supplierId: SUPPLIER_ID })).map((order) => order.id),
    ).toEqual([third.id, first.id]);
  });

  it('un proveedor sin pedidos devuelve una lista vacía', async () => {
    const { service } = setup();

    expect(await service.listOrders({ supplierId: OTHER_SUPPLIER_ID })).toEqual([]);
  });

  it('devuelve el detalle completo o 404 si no existe', async () => {
    const { service } = setup();
    const created = await service.createOrder({
      supplierId: SUPPLIER_ID,
      notes: 'Entregar el lunes',
      items: [{ productId: COFFEE_ID, quantity: 3 }],
    });

    expect(await service.getOrder(created.id)).toMatchObject({
      notes: 'Entregar el lunes',
      items: [{ productCode: 'P001', quantity: 3, unitCost: '1000.50', subtotal: '3001.50' }],
    });
    await expect(service.getOrder(MISSING_ORDER_ID)).rejects.toMatchObject({ statusCode: 404 });
  });
});

describe('resolveReceiptLots (HU-38)', () => {
  const milk = { productName: 'Leche 1 L', perishable: true };
  const soap = { productName: 'Detergente', perishable: false };
  const lot = (lotNumber: string, expirationDate: string | null, quantity: number) => ({
    lotNumber,
    expirationDate,
    quantity,
  });
  const resolve = (
    product: typeof milk,
    quantity: number,
    lots?: ReturnType<typeof lot>[],
  ): unknown => resolveReceiptLots(product, { quantity, lots }, 'F-120', '2026-11-08');

  it('lo que no vence y sin lote escrito: el lote es la factura y no lleva fecha', () => {
    expect(resolve(soap, 6)).toEqual([lot('F-120', null, 6)]);
    expect(resolve(soap, 6, [lot('', '2027-01-01', 6)])).toEqual([lot('F-120', null, 6)]);
  });

  it('lo que vence se acepta partido en varios lotes que suman lo que llegó', () => {
    expect(resolve(milk, 10, [lot('L-1', '2026-12-01', 6), lot(' L-2 ', '2026-12-15', 4)])).toEqual(
      [lot('L-1', '2026-12-01', 6), lot('L-2', '2026-12-15', 4)],
    );
  });

  it.each([
    [undefined, 'Indique el lote y la fecha de vencimiento de Leche 1 L.'],
    [[lot('', '2026-12-01', 10)], 'Indique el número de lote de Leche 1 L.'],
    [[lot('L-1', null, 10)], 'Indique la fecha de vencimiento del lote L-1 de Leche 1 L.'],
    [[lot('L-1', '2026-11-07', 10)], 'El lote L-1 de Leche 1 L ya estaba vencido cuando llegó.'],
    [
      [lot('L-1', '2026-12-01', 5), lot('l-1', '2026-12-02', 5)],
      'El lote l-1 de Leche 1 L está repetido.',
    ],
    [[lot('L-1', '2026-12-01', 8)], 'Los lotes de Leche 1 L suman 8, pero llegaron 10.'],
  ])('rechaza lotes que no cuadran (%#)', (lots, message) => {
    expect(() => resolve(milk, 10, lots)).toThrow(message);
  });
});
