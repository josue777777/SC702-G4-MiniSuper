import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { disconnectPrisma, prisma } from '../config/prisma.js';
import { InventoryRepository } from './inventory.repository.js';
import { PurchaseOrdersRepository } from './purchase-orders.repository.js';

/**
 * SUGERENCIA DE PEDIDO (HU-23) contra PostgreSQL real: la base filtra los
 * productos en su mínimo o por debajo (la regla de HU-08) en una sola consulta,
 * con los proveedores activos de cada uno, y nunca mezcla negocios.
 *
 * Borra datos: solo corre si DATABASE_URL apunta a una base `*_test`.
 */
const databaseName = new URL(process.env['DATABASE_URL'] ?? 'postgresql://x/none').pathname;

const A = '0b000000-0000-4000-8000-0000000023a1';
const B = '0b000000-0000-4000-8000-0000000023b1';

interface SeedProduct {
  name: string;
  stock: number;
  minStock: number;
  maxStock?: number;
  isActive?: boolean;
  /** Proveedores que lo suministran: nombre, costo, si es principal y si está activo. */
  suppliers?: { name: string; unitCost: string; isPreferred: boolean; isActive?: boolean }[];
}

/** Crea los productos de un negocio con sus proveedores (los crea si faltan). */
async function seed(businessId: string, products: SeedProduct[]): Promise<void> {
  const category = await prisma.category.create({ data: { businessId, name: 'Abarrotes' } });

  for (const [index, item] of products.entries()) {
    const product = await prisma.product.create({
      data: {
        businessId,
        code: `P-${index + 1}`,
        name: item.name,
        price: '1000.00',
        cost: '500.00',
        stock: item.stock,
        minStock: item.minStock,
        maxStock: item.maxStock ?? 0,
        isActive: item.isActive ?? true,
        categoryId: category.id,
      },
    });

    for (const supplier of item.suppliers ?? []) {
      const saved = await prisma.supplier.upsert({
        where: { businessId_name: { businessId, name: supplier.name } },
        create: { businessId, name: supplier.name, isActive: supplier.isActive ?? true },
        update: {},
      });

      await prisma.supplierProduct.create({
        data: {
          supplierId: saved.id,
          productId: product.id,
          unitCost: supplier.unitCost,
          isPreferred: supplier.isPreferred,
        },
      });
    }
  }
}

describe.skipIf(!databaseName.endsWith('_test'))('Sugerencia de pedido (HU-23)', () => {
  beforeEach(async () => {
    await prisma.$executeRawUnsafe(
      'TRUNCATE "SaleAdjustmentItem", "SaleAdjustment", "SaleItem", "InventoryMovement", "CreditPayment", "Sale", "Customer", "PurchaseOrderItem", "PurchaseOrder", "SupplierProduct", "Supplier", "Product", "Category", "DocumentSequence" CASCADE',
    );

    for (const [id, name] of [
      [A, 'Negocio A (HU-23)'],
      [B, 'Negocio B (HU-23)'],
    ] as const) {
      await prisma.business.upsert({ where: { id }, create: { id, name }, update: {} });
    }

    await seed(A, [
      {
        name: 'Arroz 1 kg',
        stock: 2,
        minStock: 10,
        maxStock: 20,
        suppliers: [{ name: 'Distribuidora', unitCost: '600.00', isPreferred: true }],
      },
      // Exactamente en el mínimo: HU-08 ya lo marca «Bajo», así que se sugiere.
      { name: 'Leche 1 L', stock: 5, minStock: 5 },
      // Sin mínimo definido: aunque esté en 0, HU-08 no lo alerta.
      { name: 'Sal 1 kg', stock: 0, minStock: 0 },
      // Desactivado: ya no se repone.
      { name: 'Café 500 g', stock: 1, minStock: 5, isActive: false },
      // Su único proveedor está inactivo: se sugiere, pero sin proveedor.
      {
        name: 'Azúcar 1 kg',
        stock: 1,
        minStock: 5,
        suppliers: [{ name: 'Cerrada', unitCost: '400.00', isPreferred: true, isActive: false }],
      },
      // Por encima del mínimo.
      { name: 'Harina 1 kg', stock: 50, minStock: 5 },
    ]);
    await seed(B, [{ name: 'Frijoles 1 kg', stock: 0, minStock: 5 }]);
  });

  afterAll(async () => {
    await disconnectPrisma();
  });

  it('trae solo los productos activos en su mínimo o por debajo, con sus proveedores activos', async () => {
    const candidates = await new PurchaseOrdersRepository(A).listLowStockCandidates();

    expect(candidates.map((candidate) => candidate.productName)).toEqual([
      'Arroz 1 kg',
      'Azúcar 1 kg',
      'Leche 1 L',
    ]);
    expect(candidates[0]).toMatchObject({
      productCode: 'P-1',
      stock: 2,
      minStock: 10,
      maxStock: 20,
      suppliers: [
        {
          supplierId: expect.any(String),
          supplierName: 'Distribuidora',
          unitCost: '600.00',
          isPreferred: true,
        },
      ],
    });
    expect(candidates[1]?.suppliers).toEqual([]);
  });

  it('nunca trae productos de otro negocio', async () => {
    const candidates = await new PurchaseOrdersRepository(B).listLowStockCandidates();

    expect(candidates.map((candidate) => candidate.productName)).toEqual(['Frijoles 1 kg']);
  });

  it('las alertas de stock bajo (HU-08) usan el mismo filtro en la base', async () => {
    const levels = await new InventoryRepository(A).listStockLevels();

    expect(levels.map((level) => level.productName)).toEqual([
      'Arroz 1 kg',
      'Azúcar 1 kg',
      'Leche 1 L',
    ]);
  });
});
