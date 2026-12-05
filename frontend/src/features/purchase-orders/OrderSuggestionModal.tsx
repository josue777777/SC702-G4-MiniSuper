/**
 * Ventana «Sugerencia de pedido» de Pedidos (HU-23): carga la sugerencia del
 * servidor y muestra, un proveedor a la vez, qué pedir, cuánto y cuánto cuesta.
 */
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { matchesSearch } from '../../components/list-search';
import { ListSearch } from '../../components/ListSearch';
import { Modal } from '../../components/Modal';
import { Pagination } from '../../components/Pagination';
import { MODAL_PAGE_SIZE, usePagination } from '../../components/use-pagination';
import { ApiError } from '../../services/api-client';
import { purchaseOrdersService } from '../../services/purchase-orders.service';
import type { OrderSuggestionGroup } from '../../types/purchase-orders';
import { useSession } from '../auth/session-context';
import { formatMoney } from '../products/money';
import { stockStatus } from '../products/stock-status';
import {
  findSuggestedProduct,
  groupKey,
  groupLabel,
  initialSuggestionQuantities,
} from './order-suggestion';
import {
  buildOrderLines,
  calculateOrderTotal,
  validateOrder,
  type QuantityInputs,
} from './purchase-order-form';

/** La ayuda «?» de «Sugerencia de pedido» (docs/PANTALLAS.md, regla 8). */
const SUGGESTION_HELP = (
  <ul>
    <li>
      Aparecen los productos en su mínimo o por debajo, los mismos de la alerta de stock bajo, un
      proveedor a la vez.
    </li>
    <li>
      Se le pide al proveedor principal del producto. Si no tiene principal y tiene varios, o
      ninguno activo, va a «Sin proveedor».
    </li>
    <li>
      «Sugerida» llena hasta el stock máximo; sin máximo, hasta pasar el mínimo por una unidad.
      Cambie la cantidad si quiere pedir otra.
    </li>
    <li>El total estimado es el del proveedor completo, aunque el buscador muestre menos.</li>
    <li>«Crear pedido» no guarda nada: abre «Nuevo pedido» ya lleno para revisarlo y generarlo.</li>
  </ul>
);

/** Mensaje cuando ningún producto está en su mínimo (HU-23: nunca una lista vacía). */
const NO_SUGGESTIONS = 'No hay sugerencias pendientes: ningún producto está por debajo del mínimo.';

type SuggestionState =
  | { phase: 'loading' }
  | { phase: 'failed'; message: string }
  | { phase: 'ready'; groups: OrderSuggestionGroup[] };

interface OrderSuggestionModalProps {
  /** Mientras se guarda un pedido no se puede crear otro ni cerrar la ventana. */
  busy: boolean;
  /**
   * Producto por el que se abrió («Pedir» en la alerta de stock bajo): se
   * elige su proveedor y se busca ese producto. Sin él, el primer proveedor.
   */
  focusProductId?: string | null;
  onCancel: () => void;
  /** «Crear pedido»: abre el formulario de pedido con este proveedor y estas cantidades. */
  onCreateOrder: (supplierId: string, quantities: QuantityInputs) => void;
}

/**
 * Ventana «Sugerencia de pedido» (HU-23): los productos en su mínimo o por
 * debajo (la regla de HU-08), un proveedor a la vez. Muestra stock, estado,
 * cantidad sugerida, costo acordado, subtotal y total estimado, para que el
 * dueño decida si pide y cuánto.
 *
 * Un proveedor puede tener decenas de productos en su mínimo: se ven de 4 en 4,
 * con buscador por nombre o código que filtra mientras se escribe. El buscador
 * solo cambia lo que se ve; el total estimado es siempre el del proveedor completo.
 *
 * Las cantidades se pueden cambiar; se guardan por producto, así que no se
 * pierden al cambiar de página, de búsqueda ni de proveedor. «Crear pedido» no guarda nada:
 * abre el formulario de pedido ya lleno (encima de esta ventana) para
 * confirmarlo. «Sin proveedor» no se puede pedir: lleva a Inventario.
 */
export function OrderSuggestionModal({
  busy,
  focusProductId = null,
  onCancel,
  onCreateOrder,
}: OrderSuggestionModalProps) {
  const { can } = useSession();
  const [state, setState] = useState<SuggestionState>({ phase: 'loading' });
  const [selectedKey, setSelectedKey] = useState('');
  const [quantities, setQuantities] = useState<QuantityInputs>({});
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    try {
      const groups = await purchaseOrdersService.suggestions();

      setState({ phase: 'ready', groups });
      setQuantities(initialSuggestionQuantities(groups));
      const focus = findSuggestedProduct(groups, focusProductId);
      const first = focus?.group ?? groups[0];
      setSelectedKey(first === undefined ? '' : groupKey(first));
      setSearch(focus?.productCode ?? '');
    } catch (error) {
      setState({
        phase: 'failed',
        message:
          error instanceof ApiError
            ? error.message
            : 'Ocurrió un error inesperado. Intente de nuevo.',
      });
    }
  }, [focusProductId]);

  useEffect(() => {
    void load();
  }, [load]);

  const groups = state.phase === 'ready' ? state.groups : [];
  const group = groups.find((candidate) => groupKey(candidate) === selectedKey);
  const items = group?.items ?? [];
  // El buscador solo cambia lo que se ve: el total y los errores son del proveedor completo.
  const visible = items.filter((item) => matchesSearch(search, item.productCode, item.productName));
  const pages = usePagination(visible, `${selectedKey}|${search}`, MODAL_PAGE_SIZE);
  const supplierId = group?.supplierId ?? null;

  // Solo cuenta lo escrito para este proveedor: un error en otro grupo no bloquea este.
  const groupQuantities: QuantityInputs = Object.fromEntries(
    items.map((item) => [item.productId, quantities[item.productId] ?? '']),
  );
  const lines = buildOrderLines(
    items.flatMap((item) =>
      item.unitCost === null
        ? []
        : [{ productId: item.productId, productName: item.productName, unitCost: item.unitCost }],
    ),
    groupQuantities,
  );
  const total = calculateOrderTotal(lines);
  const error = supplierId === null ? null : validateOrder(supplierId, groupQuantities, lines);

  function close(): void {
    // Mientras se guarda el pedido no se cierra: quedaría a medias.
    if (!busy) {
      onCancel();
    }
  }

  return (
    <Modal
      title="Sugerencia de pedido"
      size="wide"
      onClose={close}
      helpLabel="¿Cómo funciona la sugerencia?"
      help={SUGGESTION_HELP}
    >
      {state.phase === 'loading' ? <p className="muted">Cargando sugerencias…</p> : null}

      {state.phase === 'failed' ? (
        <div className="row-actions">
          <p className="form__error" role="alert">
            {state.message}
          </p>
          <button
            type="button"
            className="button"
            onClick={() => {
              setState({ phase: 'loading' });
              void load();
            }}
          >
            Reintentar
          </button>
        </div>
      ) : null}

      {state.phase === 'ready' && group === undefined ? (
        <p className="muted" role="status">
          {NO_SUGGESTIONS}
        </p>
      ) : null}

      {group === undefined ? null : (
        <>
          <div className="form__grid">
            <div className="form__field">
              <label htmlFor="suggestion-supplier">Proveedor</label>
              <select
                id="suggestion-supplier"
                value={selectedKey}
                onChange={(event) => {
                  // Otro proveedor tiene otros productos: se empieza sin búsqueda.
                  setSelectedKey(event.target.value);
                  setSearch('');
                }}
              >
                {groups.map((candidate) => (
                  <option key={groupKey(candidate)} value={groupKey(candidate)}>
                    {groupLabel(candidate)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="toolbar">
            <ListSearch
              value={search}
              onChange={setSearch}
              placeholder="Buscar por nombre o código"
              label="Buscar producto sugerido"
            />
          </div>
          {visible.length === 0 ? (
            <p className="muted" role="status">
              {`Ningún producto sugerido ${
                group.supplierName === null ? 'sin proveedor' : `de ${group.supplierName}`
              } coincide con «${search.trim()}».`}
            </p>
          ) : null}

          <div className="table-wrapper">
            <table className="table" aria-label="Productos sugeridos">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Producto</th>
                  <th className="table__number">Stock / Mín</th>
                  <th>Estado</th>
                  <th className="table__number">Sugerida</th>
                  {supplierId === null ? null : (
                    <>
                      <th className="table__number">Cantidad</th>
                      <th className="table__number">Costo</th>
                      <th className="table__number">Subtotal</th>
                    </>
                  )}
                </tr>
              </thead>
              <tbody>
                {pages.pageItems.map((item) => {
                  const status = stockStatus(item);
                  const line = lines.find((candidate) => candidate.productId === item.productId);

                  return (
                    <tr key={item.productId}>
                      <td className="table__code">{item.productCode}</td>
                      <td>{item.productName}</td>
                      <td className="table__number">
                        {item.stock} / {item.minStock}
                      </td>
                      <td>
                        <span className={`badge badge--${status.tone}`}>{status.label}</span>
                      </td>
                      <td className="table__number">{item.suggestedQuantity}</td>
                      {item.unitCost === null ? null : (
                        <>
                          <td className="table__number">
                            <input
                              className="order-quantity"
                              type="number"
                              min="1"
                              step="1"
                              inputMode="numeric"
                              aria-label={`Cantidad de ${item.productName}`}
                              value={quantities[item.productId] ?? ''}
                              onChange={(event) =>
                                setQuantities((current) => ({
                                  ...current,
                                  [item.productId]: event.target.value,
                                }))
                              }
                            />
                          </td>
                          <td className="table__number">{formatMoney(item.unitCost)}</td>
                          <td className="table__number">
                            {line === undefined ? '—' : formatMoney(line.subtotal)}
                          </td>
                        </>
                      )}
                    </tr>
                  );
                })}
              </tbody>
              {supplierId === null ? null : (
                <tfoot>
                  <tr>
                    <th colSpan={7} className="table__number">
                      Total estimado ({lines.length} producto(s))
                    </th>
                    <th className="table__number">{formatMoney(total)}</th>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
          <Pagination {...pages} itemLabel="productos" onPage={pages.setPage} />

          {supplierId === null ? (
            <div className="row-actions">
              <span className="muted hint">
                No hay un proveedor a quien pedirlos: no tienen proveedor activo, o tienen varios y
                ninguno es el principal. Elija su proveedor principal en Inventario.
              </span>
              {can('inventory.read') ? (
                <Link className="button" to="/inventory">
                  Ir a Inventario
                </Link>
              ) : null}
            </div>
          ) : null}

          {error === null ? null : (
            <p className="form__error" role="alert">
              {error}
            </p>
          )}
        </>
      )}

      <div className="form__actions modal__actions">
        {supplierId === null ? null : (
          <button
            type="button"
            className="button button--primary"
            disabled={busy || error !== null}
            onClick={() =>
              onCreateOrder(
                supplierId,
                Object.fromEntries(lines.map((line) => [line.productId, String(line.quantity)])),
              )
            }
          >
            Crear pedido a {group?.supplierName}
          </button>
        )}
        <button type="button" className="button" onClick={close} disabled={busy}>
          Cancelar
        </button>
      </div>
    </Modal>
  );
}
