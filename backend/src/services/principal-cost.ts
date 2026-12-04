/**
 * Precio de compra al editar un producto (HU-02, HU-39): qué costo queda en el
 * producto y qué costo se escribe en la relación con su proveedor principal.
 *
 * La regla protege un dato que no es del formulario: lo que COBRA cada
 * proveedor (`SupplierProduct.unitCost`). Ese costo cambia con cada compra
 * (HU-38) o desde Proveedores, y Comparar costos lo usa (HU-39). Guardar un
 * producto nunca lo pisa con un valor que nadie escribió.
 */
import type { MoneyString, PrincipalCostPlan } from '../types/products.js';

/** El mismo monto escrito de dos formas («950» y «950.00») cuenta como igual. */
function sameAmount(left: string, right: string): boolean {
  return Math.round(Number(left) * 100) === Math.round(Number(right) * 100);
}

/**
 * Decide el precio de compra al guardar un producto.
 *
 * - **Se escribió otro precio de compra**: es lo que ahora cobra el principal;
 *   queda en el producto y en esa relación.
 * - **No se tocó y se eligió otro principal que ya lo vende**: el producto
 *   pasa a costar lo que cobra ese proveedor; su costo no se toca.
 * - **No se tocó y el principal no cambió** (o es uno que todavía no lo
 *   vendía): el producto conserva su precio y el costo del proveedor no se
 *   toca. Una relación nueva se crea con el precio del producto.
 *
 * El principal anterior nunca se toca: queda como secundario con su costo.
 *
 * @param saved Precio de compra guardado y el principal guardado.
 * @param submitted Precio de compra y proveedor que se enviaron.
 * @param chosenSupplierCost Lo que cobra el proveedor elegido, o `null` si todavía no lo vende.
 *
 * @example
 * // Cambio a Comercial del Valle (cobra ₡950) sin tocar el precio (₡980):
 * planPrincipalCost({ cost: '980.00', supplierId: 'A' }, { cost: '980.00', supplierId: 'B' }, '950.00');
 * // { productCost: '950.00', supplierCost: null }
 *
 * @example
 * // Solo se cambió el nombre; el principal cobra ₡900 desde la última compra:
 * planPrincipalCost({ cost: '980.00', supplierId: 'A' }, { cost: '980.00', supplierId: 'A' }, '900.00');
 * // { productCost: '980.00', supplierCost: null }  (el ₡900 se conserva)
 *
 * @example
 * // Se escribió un precio nuevo para el principal:
 * planPrincipalCost({ cost: '980.00', supplierId: 'A' }, { cost: '1000.00', supplierId: 'A' }, '980.00');
 * // { productCost: '1000.00', supplierCost: '1000.00' }
 */
export function planPrincipalCost(
  saved: { cost: MoneyString; supplierId: string | null },
  submitted: { cost: MoneyString; supplierId: string },
  chosenSupplierCost: MoneyString | null,
): PrincipalCostPlan {
  if (!sameAmount(saved.cost, submitted.cost)) {
    return { productCost: submitted.cost, supplierCost: submitted.cost };
  }

  if (submitted.supplierId !== saved.supplierId && chosenSupplierCost !== null) {
    return { productCost: chosenSupplierCost, supplierCost: null };
  }

  return { productCost: submitted.cost, supplierCost: null };
}
