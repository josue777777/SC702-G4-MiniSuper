/** Detalle paginado de una venta reutilizado en HU-20 y HU-36. */
import { useState } from 'react';
import { Modal } from '../../components/Modal';
import { Pagination } from '../../components/Pagination';
import { MODAL_PAGE_SIZE, usePagination } from '../../components/use-pagination';
import { formatMoney } from '../products/money';
import { PAYMENT_LABELS } from './payment-labels';
import { formatSaleDateTime, saleStatusLabel, STATUS_TONES } from './sale-format';
import { useReceipt } from './use-receipt';

/**
 * Detalle de una venta del historial (HU-20, HU-36). Arriba, el resumen como
 * panel de cifras (`.report-totals`, el mismo del historial y de Reportes): el
 * total en grande y, al lado, estado, pago, cliente, fecha y, si fue en
 * efectivo, lo recibido y el vuelto. Debajo, los productos y, solo si los hay,
 * las devoluciones y anulaciones, en tablas de 4 en 4 (`MODAL_PAGE_SIZE`): una
 * venta grande no estira la ventana.
 *
 * Desde aquí se abre el comprobante (HU-34) y, si la venta todavía se puede
 * corregir, «Anular o devolver» (HU-35): se decide viendo la venta completa, no
 * desde un botón suelto en la fila.
 */
export function SaleDetailModal({
  saleId,
  onClose,
  onOpenReceipt,
  onAdjust,
}: {
  saleId: string;
  onClose: () => void;
  onOpenReceipt?: (id: string) => void;
  /** Abre «Anular o devolver» de esta venta (HU-35). */
  onAdjust?: (id: string) => void;
}) {
  const [attempt, setAttempt] = useState(0);
  const state = useReceipt(saleId, attempt);
  const sale = state.phase === 'ready' ? state.sale : null;
  const items = usePagination(sale?.items ?? [], saleId, MODAL_PAGE_SIZE);
  const adjustments = usePagination(sale?.adjustments ?? [], saleId, MODAL_PAGE_SIZE);

  return (
    <Modal
      title={`Detalle de venta${sale === null ? '' : ` #${sale.number}`}`}
      onClose={onClose}
      size="wide"
    >
      {state.phase === 'loading' ? <p role="status">Cargando venta…</p> : null}
      {state.phase === 'error' ? (
        <p role="alert">
          {state.message}{' '}
          <button className="button" onClick={() => setAttempt(attempt + 1)}>
            Reintentar
          </button>
        </p>
      ) : null}
      {sale === null ? null : (
        <>
          {/* El resumen como panel de cifras (el mismo del historial y de Reportes). */}
          <div className="report-totals" aria-label="Resumen de la venta">
            <div className="stat-tile stat-tile--primary">
              <span className="stat-tile__label">Total</span>
              <strong className="stat-tile__value">{formatMoney(sale.total)}</strong>
              {sale.total === sale.originalTotal ? null : (
                <span className="stat-tile__detail">
                  de {formatMoney(sale.originalTotal)} original
                </span>
              )}
            </div>
            <div className="report-totals__secondary">
              <div className="stat-tile stat-tile--secondary">
                <span className="stat-tile__label">Estado</span>
                <span className={`badge ${STATUS_TONES[sale.status]}`}>
                  {saleStatusLabel(sale.status)}
                </span>
              </div>
              <div className="stat-tile stat-tile--secondary">
                <span className="stat-tile__label">Pago</span>
                <strong className="stat-tile__value">{PAYMENT_LABELS[sale.paymentMethod]}</strong>
              </div>
              <div className="stat-tile stat-tile--secondary">
                <span className="stat-tile__label">Cliente</span>
                <strong className="stat-tile__value">{sale.customer?.name ?? '—'}</strong>
              </div>
              <div className="stat-tile stat-tile--secondary">
                <span className="stat-tile__label">Fecha (Costa Rica)</span>
                <strong className="stat-tile__value">{formatSaleDateTime(sale.createdAt)}</strong>
              </div>
              {sale.cashReceived === null ? null : (
                <>
                  <div className="stat-tile stat-tile--secondary">
                    <span className="stat-tile__label">Recibido</span>
                    <strong className="stat-tile__value">{formatMoney(sale.cashReceived)}</strong>
                  </div>
                  <div className="stat-tile stat-tile--secondary">
                    <span className="stat-tile__label">Vuelto</span>
                    <strong className="stat-tile__value">
                      {formatMoney(sale.change ?? '0.00')}
                    </strong>
                  </div>
                </>
              )}
              {sale.customerBalance === null ? null : (
                <div className="stat-tile stat-tile--secondary">
                  <span className="stat-tile__label">Saldo del cliente</span>
                  <strong className="stat-tile__value">{formatMoney(sale.customerBalance)}</strong>
                </div>
              )}
            </div>
          </div>
          <div className="table-wrapper">
            <table className="table" aria-label="Detalle de productos vendidos">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Producto</th>
                  <th className="table__number">Cant.</th>
                  <th className="table__number">Devuelta</th>
                  <th className="table__number">Precio</th>
                  <th className="table__number">Subtotal</th>
                </tr>
              </thead>
              <tbody>
                {items.pageItems.map((item) => (
                  <tr key={item.id}>
                    <td className="table__code">{item.code}</td>
                    <td>{item.name}</td>
                    <td className="table__number">{item.quantity}</td>
                    <td className="table__number">
                      {item.returnedQuantity === 0 ? '—' : item.returnedQuantity}
                    </td>
                    <td className="table__number">{formatMoney(item.unitPrice)}</td>
                    <td className="table__number">{formatMoney(item.subtotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination {...items} itemLabel="productos" onPage={items.setPage} />
          {/* Los ajustes solo se muestran si los hay: el estado ya dice si no hubo. */}
          {sale.adjustments.length === 0 ? null : (
            <>
              <h3>Devoluciones y anulaciones</h3>
              <div className="table-wrapper">
                <table className="table" aria-label="Devoluciones y anulaciones de la venta">
                  <thead>
                    <tr>
                      <th>Tipo</th>
                      <th>Fecha</th>
                      <th>Motivo</th>
                      <th>Productos</th>
                      <th className="table__number">Monto</th>
                    </tr>
                  </thead>
                  <tbody>
                    {adjustments.pageItems.map((adjustment) => (
                      <tr key={adjustment.id}>
                        <td>
                          <span
                            className={`badge ${
                              adjustment.type === 'VOID' ? 'badge--error' : 'badge--warning'
                            }`}
                          >
                            {adjustment.type === 'VOID' ? 'Anulación' : 'Devolución'}
                          </span>
                        </td>
                        <td>{formatSaleDateTime(adjustment.createdAt)}</td>
                        <td>{adjustment.reason}</td>
                        <td>
                          {adjustment.items
                            .map((item) => `${item.productName} × ${item.quantity}`)
                            .join(', ')}
                        </td>
                        <td className="table__number">{formatMoney(adjustment.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination
                {...adjustments}
                itemLabel="ajustes"
                label="Páginas de ajustes"
                onPage={adjustments.setPage}
              />
            </>
          )}
          {onOpenReceipt === undefined && onAdjust === undefined ? null : (
            <div className="form__actions">
              {onOpenReceipt === undefined ? null : (
                <button
                  type="button"
                  className="button"
                  onClick={() => {
                    onClose();
                    onOpenReceipt(sale.id);
                  }}
                >
                  🧾 Abrir comprobante
                </button>
              )}
              {onAdjust !== undefined &&
              (sale.status === 'COMPLETED' || sale.status === 'PARTIALLY_RETURNED') ? (
                <button
                  type="button"
                  className="button"
                  aria-label={`Anular o devolver la venta ${sale.number}`}
                  onClick={() => onAdjust(sale.id)}
                >
                  Anular o devolver
                </button>
              ) : null}
            </div>
          )}
        </>
      )}
    </Modal>
  );
}
