/**
 * Cálculos de la ventana «Sugerencia de pedido» (HU-23), sin React. Las líneas,
 * el total y la validación son los mismos del formulario de pedido
 * (`purchase-order-form.ts`); aquí solo vive lo propio de la sugerencia.
 */
import type { OrderSuggestionGroup } from '../../types/purchase-orders';
import type { QuantityInputs } from './purchase-order-form';

/** Valor del selector de proveedor para el grupo «Sin proveedor». */
export const NO_SUPPLIER = '__sin-proveedor__';

/**
 * Clave de un grupo en el selector: el id del proveedor o `NO_SUPPLIER`.
 *
 * @example groupKey({ supplierId: 'p1', … });   // "p1"
 * @example groupKey({ supplierId: null, … });   // "__sin-proveedor__"
 */
export function groupKey(group: Pick<OrderSuggestionGroup, 'supplierId'>): string {
  return group.supplierId ?? NO_SUPPLIER;
}

/**
 * Cantidades con que abre la ventana: la sugerida de cada producto que tiene a
 * quién pedirse. «Sin proveedor» no lleva cantidad: no se puede pedir.
 *
 * @example
 * initialSuggestionQuantities([
 *   { supplierId: 'p1', items: [{ productId: 'arroz', suggestedQuantity: 18 }] },
 *   { supplierId: null, items: [{ productId: 'sal', suggestedQuantity: 6 }] },
 * ]); // { arroz: '18' }
 */
export function initialSuggestionQuantities(groups: OrderSuggestionGroup[]): QuantityInputs {
  return Object.fromEntries(
    groups
      .filter((group) => group.supplierId !== null)
      .flatMap((group) =>
        group.items.map((item) => [item.productId, String(item.suggestedQuantity)]),
      ),
  );
}

/**
 * Nombre del grupo en el selector, con cuántos productos tiene.
 *
 * @example groupLabel({ supplierName: 'IMPERIAL', items: [a, b, c] }); // "IMPERIAL (3)"
 * @example groupLabel({ supplierName: null, items: [a, b] });          // "Sin proveedor (2)"
 */
export function groupLabel(group: Pick<OrderSuggestionGroup, 'supplierName' | 'items'>): string {
  return `${group.supplierName ?? 'Sin proveedor'} (${group.items.length})`;
}

/**
 * El grupo (proveedor) donde está un producto sugerido, y su código para
 * buscarlo: así «Pedir» en la alerta de stock bajo abre la sugerencia justo en
 * ese producto. `null` si no se pidió ninguno o ya no está en su mínimo.
 *
 * @example
 * findSuggestedProduct(
 *   [{ supplierId: 'p1', items: [{ productId: 'arroz', productCode: 'GRA-002' }] }],
 *   'arroz',
 * ); // { group: { supplierId: 'p1', … }, productCode: 'GRA-002' }
 * findSuggestedProduct(groups, null); // null
 */
export function findSuggestedProduct<
  G extends { items: { productId: string; productCode: string }[] },
>(groups: G[], productId: string | null): { group: G; productCode: string } | null {
  if (productId === null) {
    return null;
  }

  for (const group of groups) {
    const item = group.items.find((candidate) => candidate.productId === productId);

    if (item !== undefined) {
      return { group, productCode: item.productCode };
    }
  }

  return null;
}
