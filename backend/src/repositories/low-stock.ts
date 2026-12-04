/**
 * Filtro de «stock bajo» en la base (HU-08, HU-23): un solo lugar para la regla,
 * que usan las alertas de Inventario y la sugerencia de pedido. Así las dos
 * pantallas nunca discrepan sobre qué producto está bajo.
 */
import { prisma } from '../config/prisma.js';
import type { Prisma } from '../generated/prisma/client.js';

/**
 * Productos activos del negocio que llegaron a su mínimo o bajaron de él. Un
 * mínimo de 0 significa que el dueño no lo definió: esos nunca están bajos. Es la
 * misma regla que `isLowStock` (inventory.service.ts), pero la compara PostgreSQL
 * columna contra columna, sin traer todo el catálogo.
 *
 * @example
 * // stock 2 / mín 10 → sí · stock 5 / mín 5 → sí · stock 0 / mín 0 → no · stock 6 / mín 5 → no
 * prisma.product.findMany({ where: lowStockWhere(businessId) });
 */
export function lowStockWhere(businessId: string): Prisma.ProductWhereInput {
  return {
    businessId,
    isActive: true,
    minStock: { gt: 0 },
    stock: { lte: prisma.product.fields.minStock },
  };
}
