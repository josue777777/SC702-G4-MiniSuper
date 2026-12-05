/**
 * A dónde lleva cada alerta para resolverla, sin React. Las listas de
 * «Vencidos y por vencer» (HU-09) y «Stock bajo» (HU-08) no son solo para
 * mirar: cada producto tiene su acción, que abre la pantalla donde se
 * resuelve con el producto ya elegido. Nada se guarda desde la alerta: la
 * persona revisa y confirma allá.
 *
 * - Vencido o por vencer → Movimientos, «− Egreso» de ese producto y ese lote.
 * - Stock bajo → Pedidos, «Sugerencia de pedido» en el proveedor del producto.
 */

/**
 * «− Egreso» de un lote que vence: Movimientos con el producto, la ventana de
 * egreso abierta y el lote elegido. `desde=panel` hace que «Cancelar» vuelva
 * al panel principal.
 *
 * @example
 * exitPath({ productId: 'p1', lotId: 'l1' }, true);
 * // '/movimientos?productId=p1&egreso=1&lote=l1&desde=panel'
 * exitPath({ productId: 'p1', lotId: 'l1' }, false);
 * // '/movimientos?productId=p1&egreso=1&lote=l1'
 */
export function exitPath(alert: { productId: string; lotId: string }, fromPanel: boolean): string {
  const query = new URLSearchParams({ productId: alert.productId, egreso: '1', lote: alert.lotId });

  if (fromPanel) {
    query.set('desde', 'panel');
  }

  return `/movimientos?${query.toString()}`;
}

/**
 * «Pedir» un producto en su mínimo: Pedidos con la «Sugerencia de pedido»
 * (HU-23) abierta en el proveedor de ese producto y el producto buscado.
 *
 * @example orderSuggestionPath('p1'); // '/orders?sugerir=p1'
 */
export function orderSuggestionPath(productId: string): string {
  return `/orders?${new URLSearchParams({ sugerir: productId }).toString()}`;
}
