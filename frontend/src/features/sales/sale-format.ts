/** Etiquetas, tonos y formatos de presentación de ventas. */
import type { SaleStatus } from '../../types/sales';

/** Tono de cada insignia de estado; siempre se presenta junto con su palabra. */
export const STATUS_TONES: Record<SaleStatus, string> = {
  COMPLETED: 'badge--ok',
  PARTIALLY_RETURNED: 'badge--warning',
  RETURNED: 'badge--muted',
  VOID: 'badge--error',
};

/** Devuelve la etiqueta en español del estado de una venta. */
export function saleStatusLabel(status: SaleStatus): string {
  return {
    COMPLETED: 'Completada',
    PARTIALLY_RETURNED: 'Con devolución',
    RETURNED: 'Devuelta',
    VOID: 'Anulada',
  }[status];
}

/** Formatea fecha y hora de una venta en la zona horaria del negocio. */
export function formatSaleDateTime(value: string): string {
  return new Date(value).toLocaleString('es-CR', {
    timeZone: 'America/Costa_Rica',
    hourCycle: 'h23',
  });
}

/**
 * Solo la hora de la venta, en Costa Rica (el día ya está en el filtro del
 * historial).
 *
 * @example formatSaleTime('2026-11-09T05:59:59.000Z'); // "23:59:59"
 */
export function formatSaleTime(value: string): string {
  return new Date(value).toLocaleTimeString('es-CR', {
    timeZone: 'America/Costa_Rica',
    hourCycle: 'h23',
  });
}

/**
 * Cuánto se descontó en el día por devoluciones y anulaciones: el total
 * original menos el efectivo, en céntimos para no arrastrar errores de coma
 * flotante. Nunca negativo.
 *
 * @example dayAdjustments('6900.00', '3900.00'); // '3000.00'
 * @example dayAdjustments('1500.00', '1500.00'); // '0.00'
 */
export function dayAdjustments(originalTotal: string, total: string): string {
  const cents = Math.round(Number(originalTotal) * 100) - Math.round(Number(total) * 100);

  return (Math.max(0, cents) / 100).toFixed(2);
}
