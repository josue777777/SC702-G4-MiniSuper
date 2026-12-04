/**
 * Qué etiqueta lleva cada proveedor en «Comparar costos» (HU-39): solo uno es
 * «Más barato»; si varios empatan en el costo más bajo, se dice que es un
 * empate, y si todos cuestan lo mismo, que los precios son iguales.
 */
import type { SupplierCost } from '../../types/suppliers';

/** La insignia de la columna «Diferencia»; `null` = mostrar cuánto más cuesta. */
export type CostBadge = 'Más barato' | 'Más barato (empate)' | 'Precios iguales' | null;

/**
 * La insignia de un proveedor, mirando a todos los que se comparan. El servidor
 * marca `cheapest` en todos los que tienen el costo más bajo; aquí se distingue
 * si es uno solo, un empate o todos iguales.
 *
 * @example
 * // A ₡100, B ₡120          → A «Más barato», B null (+₡20)
 * // A ₡100, B ₡100, C ₡120  → A y B «Más barato (empate)», C null
 * // A ₡100, B ₡100          → A y B «Precios iguales»
 * costBadge(a, [a, b]);
 */
export function costBadge(
  item: Pick<SupplierCost, 'cheapest'>,
  all: Pick<SupplierCost, 'cheapest'>[],
): CostBadge {
  if (!item.cheapest) {
    return null;
  }

  const tied = all.filter((other) => other.cheapest).length;

  if (tied === 1) {
    return 'Más barato';
  }

  return tied === all.length ? 'Precios iguales' : 'Más barato (empate)';
}
