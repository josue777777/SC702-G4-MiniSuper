/**
 * Historial del día (HU-20), usando los tonos de estado compartidos con HU-36.
 */
import { useEffect, useState } from 'react';
import { FilterField, FilterStatus } from '../../components/FilterBar';
import { HelpTip } from '../../components/HelpTip';
import { Pagination } from '../../components/Pagination';
import { ApiError } from '../../services/api-client';
import { salesService } from '../../services/sales.service';
import type { DailySalesHistory, PaymentMethod } from '../../types/sales';
import { formatMoney } from '../products/money';
import { PAYMENT_LABELS } from './payment-labels';
import { SaleAdjustmentModal } from './SaleAdjustmentModal';
import { SaleDetailModal } from './SaleDetailModal';
import { SaleProductsModal } from './SaleProductsModal';
import { dayAdjustments, formatSaleTime, saleStatusLabel, STATUS_TONES } from './sale-format';

/** Venta de la página, tal como llega del historial. */
type HistorySale = DailySalesHistory['sales'][number];

interface SalesHistoryProps {
  version: number;
  onOpenReceipt: (saleId: string) => void;
  onAdjustmentComplete: () => void;
}

/**
 * Historial del día (HU-20), con las mismas piezas que el resto de las tablas
 * (Pedidos, Proveedores):
 *
 * - Filtros arriba, en el mismo panel que Reportes (`FilterField`): se aplican
 *   solos (día y método de pago); a la derecha, el estado («Al día») y «↻ Actualizar».
 * - Los totales del día, independientes de la página y del método, en el mismo
 *   panel de cifras de Reportes (`.report-totals` + `.stat-tile`): el total
 *   efectivo grande y, al lado, el original, lo devuelto o anulado y cuántas ventas.
 * - Una fila por venta, en orden: N.º, hora, cliente, productos, pago, estado
 *   (insignia con su palabra) y total. En la celda de productos va el primero y,
 *   si hay más, «+N más», que abre SOLO esa lista en una ventana (regla 4: la
 *   fila no crece). El detalle completo es «Ver venta»: ahí están «Abrir
 *   comprobante» y «Anular o devolver» (una sola acción por fila, sin repetir).
 * - Páginas de 15 armadas en el servidor (`Pagination`, regla 2); mientras llega
 *   otra página o filtro se ve la anterior atenuada (no salta).
 */
export function SalesHistory({ version, onOpenReceipt, onAdjustmentComplete }: SalesHistoryProps) {
  const [date, setDate] = useState(() =>
    new Date().toLocaleDateString('en-CA', { timeZone: 'America/Costa_Rica' }),
  );
  const [filter, setFilter] = useState<PaymentMethod | ''>('');
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    data?: DailySalesHistory;
    error?: string;
  } | null>(null);
  const [adjustmentSaleId, setAdjustmentSaleId] = useState<string | null>(null);
  const [detailSaleId, setDetailSaleId] = useState<string | null>(null);
  /** Venta cuyos productos se ven («+N más»). */
  const [productsOf, setProductsOf] = useState<HistorySale | null>(null);
  /** La última página que llegó: se sigue viendo, atenuada, mientras llega la nueva. */
  const [shown, setShown] = useState<DailySalesHistory | undefined>(undefined);
  const key = `${date}/${filter}/${page}/${version}/${attempt}`;

  useEffect(() => {
    let cancelled = false;
    salesService
      .dailyHistory(date, page, filter === '' ? undefined : filter)
      .then((data) => {
        if (!cancelled) {
          setResult({ key, data });
          setShown(data);
        }
      })
      .catch((caught: unknown) => {
        if (!cancelled)
          setResult({
            key,
            error: caught instanceof ApiError ? caught.message : 'No se pudo cargar el historial.',
          });
      });
    return () => {
      cancelled = true;
    };
  }, [date, page, filter, key]);

  const error = result?.key === key ? result.error : undefined;
  // Mientras llega lo nuevo, lo anterior (atenuado); con un error, nada.
  const data = error === undefined ? shown : undefined;
  const busy = result?.key !== key;
  const pageCount =
    data === undefined ? 1 : Math.max(1, Math.ceil(data.matchingCount / data.pageSize));
  const from =
    data === undefined || data.sales.length === 0 ? 0 : (data.page - 1) * data.pageSize + 1;
  const to = data === undefined ? 0 : from + data.sales.length - 1;

  return (
    <section className="card" aria-labelledby="sales-history-title">
      <header className="card__header">
        <h2 id="sales-history-title">Historial de ventas</h2>
      </header>
      <div className="filter-bar card" role="group" aria-label="Filtros del historial de ventas">
        <div className="filter-bar__row">
          <FilterField id="sales-history-date" label="Día (Costa Rica)">
            <input
              id="sales-history-date"
              type="date"
              aria-label="Día del historial"
              value={date}
              required
              onChange={(event) => {
                if (event.target.value) {
                  setDate(event.target.value);
                  setPage(1);
                }
              }}
            />
          </FilterField>
          <FilterField id="sales-history-method" label="Método de pago">
            <select
              id="sales-history-method"
              aria-label="Filtrar por método de pago"
              value={filter}
              onChange={(event) => {
                setFilter(event.target.value as PaymentMethod | '');
                setPage(1);
              }}
            >
              <option value="">Todos</option>
              {(Object.keys(PAYMENT_LABELS) as PaymentMethod[]).map((method) => (
                <option key={method} value={method}>
                  {PAYMENT_LABELS[method]}
                </option>
              ))}
            </select>
          </FilterField>
          <div className="filter-bar__end">
            <FilterStatus
              sync={busy ? 'pending' : error === undefined ? 'done' : 'invalid'}
              invalidText="No se pudo actualizar"
            />
            <button
              type="button"
              className="button"
              aria-label="Actualizar historial"
              title="Volver a consultar el día"
              onClick={() => setAttempt(attempt + 1)}
            >
              ↻ Actualizar
            </button>
          </div>
        </div>
      </div>
      {error === undefined ? null : (
        <div className="alert alert--error" role="alert">
          {error}{' '}
          <button type="button" className="button" onClick={() => setAttempt(attempt + 1)}>
            Reintentar
          </button>
        </div>
      )}
      {data === undefined && error === undefined ? (
        <p className="muted" role="status">
          Cargando ventas…
        </p>
      ) : null}
      {data === undefined ? null : (
        <>
          <div className="report-totals" role="status" aria-label="Totales del día">
            <div className="stat-tile stat-tile--primary">
              <div className="title-with-help">
                <span className="stat-tile__label">Total efectivo del día</span>
                <HelpTip label="¿Qué incluye este total?">
                  <p>
                    Descuenta devoluciones y anulaciones, e incluye fiados: no equivale a dinero
                    cobrado.
                  </p>
                  <p>Abarca todo el día, sin depender del filtro ni de la página.</p>
                </HelpTip>
              </div>
              <strong className="stat-tile__value">{formatMoney(data.day.total)}</strong>
            </div>
            <div className="report-totals__secondary">
              <div className="stat-tile stat-tile--secondary">
                <span className="stat-tile__label">Total original</span>
                <strong className="stat-tile__value">{formatMoney(data.day.originalTotal)}</strong>
              </div>
              <div className="stat-tile stat-tile--secondary">
                <span className="stat-tile__label">Devoluciones y anulaciones</span>
                <strong className="stat-tile__value">
                  {formatMoney(dayAdjustments(data.day.originalTotal, data.day.total))}
                </strong>
              </div>
              <div className="stat-tile stat-tile--secondary">
                <span className="stat-tile__label">Ventas registradas</span>
                <strong className="stat-tile__value">{data.day.saleCount}</strong>
              </div>
            </div>
          </div>
          {data.sales.length === 0 ? (
            <p className="muted">
              {filter === ''
                ? 'No hay ventas registradas en este día.'
                : `No hay ventas pagadas con ${PAYMENT_LABELS[filter].toLowerCase()} en este día.`}
            </p>
          ) : (
            <div className={busy ? 'table-wrapper table-wrapper--busy' : 'table-wrapper'}>
              <table className="table" aria-label="Historial de ventas" aria-busy={busy}>
                <thead>
                  <tr>
                    <th>N.º</th>
                    <th>Hora</th>
                    <th>Cliente</th>
                    <th>Productos</th>
                    <th>Pago</th>
                    <th>Estado</th>
                    <th className="table__number">Total</th>
                    <th>
                      <span className="visually-hidden">Acciones</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.sales.map((sale) => {
                    const [first] = sale.items;
                    const more = sale.items.length - 1;

                    return (
                      <tr key={sale.id}>
                        <td className="table__code">
                          <strong>#{sale.number}</strong>
                        </td>
                        <td className="table__code">{formatSaleTime(sale.createdAt)}</td>
                        <td>{sale.customer?.name ?? '—'}</td>
                        <td>
                          {first === undefined ? '—' : `${first.name} × ${first.quantity}`}
                          {more <= 0 ? null : (
                            <>
                              {' '}
                              <button
                                type="button"
                                className="badge badge--button"
                                aria-label={`Ver los ${sale.items.length} productos de la venta ${sale.number}`}
                                onClick={() => setProductsOf(sale)}
                              >
                                +{more} más
                              </button>
                            </>
                          )}
                        </td>
                        <td>{PAYMENT_LABELS[sale.paymentMethod]}</td>
                        <td>
                          <span className={`badge ${STATUS_TONES[sale.status]}`}>
                            {saleStatusLabel(sale.status)}
                          </span>
                        </td>
                        <td className="table__number">
                          <strong>{formatMoney(sale.total)}</strong>
                          {sale.total === sale.originalTotal ? null : (
                            <span className="muted sales-history__original">
                              de {formatMoney(sale.originalTotal)}
                            </span>
                          )}
                        </td>
                        <td className="table__number">
                          <div className="row-actions">
                            <button
                              type="button"
                              className="button"
                              aria-label={`Ver detalle de la venta ${sale.number}`}
                              onClick={() => setDetailSaleId(sale.id)}
                            >
                              Ver venta
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <Pagination
            page={data.page}
            pageCount={pageCount}
            total={data.matchingCount}
            from={from}
            to={to}
            itemLabel="ventas"
            label="Páginas del historial"
            busy={busy}
            onPage={setPage}
          />
        </>
      )}
      {productsOf === null ? null : (
        <SaleProductsModal
          saleNumber={productsOf.number}
          items={productsOf.items}
          onClose={() => setProductsOf(null)}
        />
      )}
      {detailSaleId === null ? null : (
        <SaleDetailModal
          saleId={detailSaleId}
          onClose={() => setDetailSaleId(null)}
          onOpenReceipt={onOpenReceipt}
          onAdjust={(saleId) => {
            setDetailSaleId(null);
            setAdjustmentSaleId(saleId);
          }}
        />
      )}
      {adjustmentSaleId === null ? null : (
        <SaleAdjustmentModal
          saleId={adjustmentSaleId}
          onClose={() => setAdjustmentSaleId(null)}
          onSaved={() => {
            setAdjustmentSaleId(null);
            onAdjustmentComplete();
          }}
        />
      )}
    </section>
  );
}
