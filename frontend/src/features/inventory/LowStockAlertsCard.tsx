import { Pagination } from '../../components/Pagination';
import { MODAL_PAGE_SIZE, usePagination } from '../../components/use-pagination';
import { Link } from 'react-router-dom';
import { useSession } from '../auth/session-context';
import { orderSuggestionPath } from './alert-actions';
import { useLowStockAlerts } from './use-low-stock-alerts';

/**
 * Tarjeta de alertas de stock bajo del panel principal (HU-08).
 *
 * Solo muestra productos activos con un mínimo definido y stock igual o menor a
 * ese mínimo. Cuando se repone el stock, la siguiente consulta automática ya no
 * lo trae y la alerta desaparece.
 *
 * Cada producto tiene «Pedir» (con permiso `purchasing`): abre la «Sugerencia
 * de pedido» de Pedidos (HU-23) en su proveedor, con la cantidad sugerida, para
 * revisar y crear el pedido (`alert-actions.ts`).
 */
export function LowStockAlertsCard() {
  const { phase, alerts, message, reload } = useLowStockAlerts();
  // Se abre en una ventana desde el inicio: de 4 en 4 (regla 2).
  const pages = usePagination(alerts, alerts.length, MODAL_PAGE_SIZE);
  const canOrder = useSession().can('purchasing');

  return (
    <section className="card">
      <header className="card__header">
        <h2>Stock bajo</h2>
        {phase === 'ready' && alerts.length > 0 ? (
          <span className="badge badge--error">{alerts.length} producto(s)</span>
        ) : null}
      </header>

      {phase === 'loading' ? <p className="muted">Consultando el stock…</p> : null}

      {phase === 'failed' ? (
        <p className="alert alert--error">
          No se pudieron consultar las alertas: {message}
          <button type="button" className="button" onClick={() => void reload()}>
            Reintentar
          </button>
        </p>
      ) : null}

      {phase === 'ready' && alerts.length === 0 ? (
        <p className="muted">Ningún producto está en su mínimo de stock.</p>
      ) : null}

      {alerts.length > 0 ? (
        <div className="table-wrapper">
          <table className="table">
            <thead>
              <tr>
                <th>Código</th>
                <th>Producto</th>
                <th className="table__number">Stock</th>
                <th className="table__number">Mínimo</th>
                {canOrder ? <th aria-label="Acciones" /> : null}
              </tr>
            </thead>
            <tbody>
              {pages.pageItems.map((alert) => (
                <tr key={alert.productId}>
                  <td className="table__code">{alert.productCode}</td>
                  <td>{alert.productName}</td>
                  <td className="table__number">
                    <span className="badge badge--error">{alert.stock}</span>
                  </td>
                  <td className="table__number">{alert.minStock}</td>
                  {canOrder ? (
                    <td className="table__number">
                      <Link
                        className="button"
                        to={orderSuggestionPath(alert.productId)}
                        aria-label={`Pedir ${alert.productName}`}
                      >
                        Pedir
                      </Link>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {alerts.length > 0 ? (
        <Pagination {...pages} itemLabel="productos" onPage={pages.setPage} />
      ) : null}

      <p className="muted hint">
        Se actualiza sola.{' '}
        {canOrder
          ? '«Pedir» abre la sugerencia de pedido de su proveedor. Si el stock real es otro, '
          : 'Si el stock real es otro, '}
        registre un conteo en <Link to="/inventory">Inventario</Link>.
      </p>
    </section>
  );
}
