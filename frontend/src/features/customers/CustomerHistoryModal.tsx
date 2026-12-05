/**
 * Historial de compras de un cliente (HU-36): lista de cuatro por página,
 * filtros separados para contado y fiados, y acceso al detalle reutilizado.
 *
 * Cada dato en su columna, sin frases: «Tipo» (Contado con su medio de pago
 * debajo, o Fiado), «Estado» (el de la venta y, si es fiado, el del fiado
 * apilados) y «Pendiente» (lo que se debe, con «Abonado ₡X» debajo).
 */
import { useEffect, useState } from 'react';
import { Modal } from '../../components/Modal';
import { Pagination } from '../../components/Pagination';
import { ApiError } from '../../services/api-client';
import { customersService } from '../../services/sales.service';
import type {
  Customer,
  CustomerCreditStatus,
  CustomerHistorySale,
  CustomerHistoryType,
  CustomerHistoryPage,
} from '../../types/sales';
import { formatMoney } from '../products/money';
import { SaleDetailModal } from '../sales/SaleDetailModal';
import { SaleProductsModal } from '../sales/SaleProductsModal';
import { formatSaleDateTime, saleStatusLabel, STATUS_TONES } from '../sales/sale-format';
import { PAYMENT_LABELS } from '../sales/payment-labels';

interface CustomerHistoryModalProps {
  customer: Customer;
  onClose: () => void;
}

const CREDIT_STATUS: Record<CustomerCreditStatus, { label: string; tone: string }> = {
  PENDING: { label: 'Pendiente', tone: 'badge--warning' },
  PARTIAL: { label: 'Pago parcial', tone: 'badge--warning' },
  SETTLED: { label: 'Pagado', tone: 'badge--ok' },
};

const HISTORY_TYPES: { value: CustomerHistoryType | ''; label: string }[] = [
  { value: '', label: 'Todas las compras' },
  { value: 'CASH', label: 'Al contado' },
  { value: 'CREDIT_PENDING', label: 'Fiados pendientes' },
  { value: 'CREDIT_SETTLED', label: 'Fiados pagados' },
];

/**
 * Consulta y presenta el historial completo de compras del cliente elegido.
 *
 * @param props.customer Cliente seleccionado en la lista de clientes.
 * @param props.onClose Cierra esta ventana y vuelve a la lista.
 */
export function CustomerHistoryModal({ customer, onClose }: CustomerHistoryModalProps) {
  const [type, setType] = useState<CustomerHistoryType | ''>('');
  const [page, setPage] = useState(1);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    key: string;
    data?: CustomerHistoryPage;
    error?: string;
  } | null>(null);
  const [shown, setShown] = useState<CustomerHistoryPage>();
  const [productsOf, setProductsOf] = useState<CustomerHistorySale | null>(null);
  const [detailSaleId, setDetailSaleId] = useState<string | null>(null);
  const key = `${customer.id}/${type}/${page}/${attempt}`;

  useEffect(() => {
    let cancelled = false;
    customersService
      .history(customer.id, page, type === '' ? undefined : type)
      .then((data) => {
        if (!cancelled) {
          setResult({ key, data });
          setShown(data);
        }
      })
      .catch((caught: unknown) => {
        if (!cancelled) {
          setResult({
            key,
            error:
              caught instanceof ApiError
                ? caught.message
                : 'No se pudo cargar el historial del cliente.',
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [customer.id, page, type, key]);

  const error = result?.key === key ? result.error : undefined;
  const data = error === undefined ? shown : undefined;
  const busy = result?.key !== key;
  const pageCount =
    data === undefined ? 1 : Math.max(1, Math.ceil(data.matchingCount / data.pageSize));
  const from =
    data === undefined || data.sales.length === 0 ? 0 : (data.page - 1) * data.pageSize + 1;
  const to = data === undefined ? 0 : from + data.sales.length - 1;

  return (
    <Modal title={`Historial de ${customer.name}`} onClose={onClose} size="wide">
      <label className="toolbar__filter">
        <span>Tipo de compra</span>
        <select
          aria-label="Filtrar compras del cliente"
          value={type}
          onChange={(event) => {
            setType(event.target.value as CustomerHistoryType | '');
            setPage(1);
          }}
        >
          {HISTORY_TYPES.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>

      {error === undefined ? null : (
        <div className="alert alert--error" role="alert">
          {error}{' '}
          <button type="button" className="button" onClick={() => setAttempt((value) => value + 1)}>
            Reintentar
          </button>
        </div>
      )}
      {data === undefined && error === undefined ? (
        <p className="muted" role="status">
          Cargando historial…
        </p>
      ) : null}
      {data === undefined ? null : data.sales.length === 0 ? (
        <p className="muted" role="status">
          {type === '' && data.matchingCount === 0
            ? 'Este cliente no tiene compras registradas'
            : 'No hay compras de este tipo para este cliente.'}
        </p>
      ) : (
        <div className={busy ? 'table-wrapper table-wrapper--busy' : 'table-wrapper'}>
          <table className="table" aria-label="Historial de compras del cliente" aria-busy={busy}>
            <thead>
              <tr>
                <th>N.º</th>
                <th>Fecha</th>
                <th>Productos</th>
                <th>Tipo</th>
                <th>Estado</th>
                <th className="table__number">Pendiente</th>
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
                    <td className="table__code">{formatSaleDateTime(sale.createdAt)}</td>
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
                    <td>
                      {sale.credit === null ? (
                        <>
                          <span className="badge badge--muted">Contado</span>
                          <span className="muted cell-note">
                            {PAYMENT_LABELS[sale.paymentMethod]}
                          </span>
                        </>
                      ) : (
                        <span className="badge badge--warning">Fiado</span>
                      )}
                    </td>
                    <td>
                      <div className="cell-stack">
                        <span className={`badge ${STATUS_TONES[sale.status]}`}>
                          {saleStatusLabel(sale.status)}
                        </span>
                        {sale.credit === null ? null : (
                          <span className={`badge ${CREDIT_STATUS[sale.credit.status].tone}`}>
                            {sale.credit.status === 'SETTLED' && sale.credit.paidAmount === '0.00'
                              ? 'Sin saldo'
                              : CREDIT_STATUS[sale.credit.status].label}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="table__number">
                      {sale.credit === null ? (
                        <span className="muted">—</span>
                      ) : (
                        <>
                          {sale.credit.pendingAmount === '0.00' ? (
                            <span className="muted">{formatMoney(sale.credit.pendingAmount)}</span>
                          ) : (
                            <strong>{formatMoney(sale.credit.pendingAmount)}</strong>
                          )}
                          <span className="muted cell-note">
                            Abonado {formatMoney(sale.credit.paidAmount)}
                          </span>
                        </>
                      )}
                    </td>
                    <td className="table__number">
                      <strong>{formatMoney(sale.total)}</strong>
                      {sale.total === sale.originalTotal ? null : (
                        <span className="muted cell-note">
                          de {formatMoney(sale.originalTotal)}
                        </span>
                      )}
                    </td>
                    <td className="table__number">
                      <button
                        type="button"
                        className="button"
                        aria-label={`Ver detalle de la venta ${sale.number}`}
                        onClick={() => setDetailSaleId(sale.id)}
                      >
                        Ver venta
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {data === undefined ? null : (
        <Pagination
          page={data.page}
          pageCount={pageCount}
          total={data.matchingCount}
          from={from}
          to={to}
          itemLabel="compras"
          label="Páginas del historial del cliente"
          busy={busy}
          onPage={setPage}
        />
      )}

      {productsOf === null ? null : (
        <SaleProductsModal
          saleNumber={productsOf.number}
          items={productsOf.items}
          onClose={() => setProductsOf(null)}
        />
      )}
      {detailSaleId === null ? null : (
        <SaleDetailModal saleId={detailSaleId} onClose={() => setDetailSaleId(null)} />
      )}
    </Modal>
  );
}
