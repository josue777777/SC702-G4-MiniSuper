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
