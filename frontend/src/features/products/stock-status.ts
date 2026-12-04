/**
 * Estado de las existencias de un producto con su palabra («Bien», «Bajo»,
 * «Agotado», «Sobre el máximo»). Lo comparten la ficha de Movimientos (HU-31) y
 * la sugerencia de pedido (HU-23): las dos pantallas dicen lo mismo de un producto.
 */

/** Estado de las existencias: una palabra y su tono de insignia. */
export interface StockStatus {
  label: 'Agotado' | 'Bajo' | 'Sobre el máximo' | 'Bien';
  tone: 'error' | 'warning' | 'ok';
}

/**
 * Cómo están las existencias de un producto, con la misma regla de la alerta
 * de stock bajo (HU-08): con mínimo, «Bajo» es estar en el mínimo o por debajo.
 *
 * @example stockStatus({ stock: 0, minStock: 5, maxStock: 0 });   // { label: 'Agotado', tone: 'error' }
 * @example stockStatus({ stock: 5, minStock: 5, maxStock: 0 });   // { label: 'Bajo', tone: 'warning' }
 * @example stockStatus({ stock: 70, minStock: 9, maxStock: 60 }); // { label: 'Sobre el máximo', tone: 'warning' }
 * @example stockStatus({ stock: 30, minStock: 9, maxStock: 60 }); // { label: 'Bien', tone: 'ok' }
 */
export function stockStatus(product: {
  stock: number;
  minStock: number;
  maxStock: number;
}): StockStatus {
  if (product.stock === 0) {
    return { label: 'Agotado', tone: 'error' };
  }

  if (product.minStock > 0 && product.stock <= product.minStock) {
    return { label: 'Bajo', tone: 'warning' };
  }

  if (product.maxStock > 0 && product.stock > product.maxStock) {
    return { label: 'Sobre el máximo', tone: 'warning' };
  }

  return { label: 'Bien', tone: 'ok' };
}
