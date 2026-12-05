import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { PurchaseOrderPayload, PurchaseOrderSummary } from '../../types/purchase-orders';
import { PurchaseOrderDetail } from './PurchaseOrderDetail';
import { PurchaseOrderForm } from './PurchaseOrderForm';
import { OrderProductsModal } from './OrderProductsModal';
import { OrderSuggestionModal } from './OrderSuggestionModal';
import { PurchaseOrderHistory } from './PurchaseOrderHistory';
import type { QuantityInputs } from './purchase-order-form';
import { usePurchaseOrders } from './use-purchase-orders';

/**
 * Pestaña «Pedidos» de la pantalla Pedidos: armar el pedido a un proveedor, su
 * PDF y el historial (HU-22, HU-24), la sugerencia de pedido (HU-23) y registrar
 * lo que llega (HU-38). Con `?pedido=<id>` en la dirección se abre «Ver pedido»
 * de ese pedido (así se vuelve desde Movimientos). Con `?sugerir=<producto>`
 * («Pedir» en la alerta de stock bajo del panel) se abre la sugerencia de
 * pedido en el proveedor de ese producto.
 *
 * «Crear pedido» de la sugerencia abre el formulario ENCIMA de la sugerencia:
 * «Cancelar» en el formulario vuelve a ella con lo escrito, y al guardar se
 * cierran las dos y se abre el pedido, como al crearlo desde «+ Nuevo pedido».
 */
export function OrdersSection() {
  const {
    phase,
    suppliers,
    orders,
    message,
    filter,
    setFilter,
    selected,
    notice,
    busy,
    reload,
    createOrder,
    openOrder,
    closeOrder,
    attachInvoice,
    registerDelivery,
    concludeOrder,
    dismissNotice,
  } = usePurchaseOrders();
  const [formOpen, setFormOpen] = useState(false);
  /** Ventana «Sugerencia de pedido» abierta (HU-23). */
  const [suggestOpen, setSuggestOpen] = useState(false);
  /** Proveedor y cantidades con que la sugerencia abre el formulario (HU-23). */
  const [prefill, setPrefill] = useState<{
    supplierId: string;
    quantities: QuantityInputs;
  } | null>(null);
  const formVisible = formOpen || prefill !== null;
  /** Pedido cuyos productos se están viendo («N productos» del historial). */
  const [productsOf, setProductsOf] = useState<PurchaseOrderSummary | null>(null);
  const [params, setParams] = useSearchParams();
  const orderParam = params.get('pedido');
  const suggestParam = params.get('sugerir');
  /** Producto que pidió la alerta de stock bajo: la sugerencia abre en su proveedor. */
  const [focusProductId, setFocusProductId] = useState<string | null>(null);

  // Al volver de Movimientos (por ejemplo, «Cancelar» en la carga de un pedido),
  // `?pedido=<id>` reabre «Ver pedido» de ese pedido, de donde se venía.
  useEffect(() => {
    if (orderParam !== null) {
      void openOrder(orderParam);
      setParams({}, { replace: true });
    }
  }, [orderParam, openOrder, setParams]);

  // «Pedir» desde la alerta de stock bajo: la sugerencia abierta en ese producto.
  useEffect(() => {
    if (suggestParam !== null) {
      setFocusProductId(suggestParam);
      setSuggestOpen(true);
      setParams({}, { replace: true });
    }
  }, [suggestParam, setParams]);

  async function handleSubmit(payload: PurchaseOrderPayload): Promise<void> {
    if (await createOrder(payload)) {
      setFormOpen(false);
      setPrefill(null);
      setSuggestOpen(false);
      setFocusProductId(null);
    }
  }

  return (
    <>
      <div className="toolbar">
        {/* Las dos acciones van juntas (PANTALLAS.md, regla 5): nunca queda una suelta. */}
        <div className="toolbar__actions">
          <button
            type="button"
            className="button"
            disabled={busy || formVisible || suggestOpen || phase !== 'ready'}
            onClick={() => {
              closeOrder();
              setSuggestOpen(true);
            }}
          >
            ✨ Sugerir pedido
          </button>
          <button
            type="button"
            className="button button--primary"
            disabled={busy || formVisible || suggestOpen || phase !== 'ready'}
            onClick={() => {
              closeOrder();
              setFormOpen(true);
            }}
          >
            + Nuevo pedido
          </button>
        </div>
      </div>

      {/*
        Con el formulario abierto, el error se ve dentro de su ventana; con un
        pedido abierto, todos los avisos se ven dentro de «Ver pedido».
      */}
      {notice === null || selected !== null || (formVisible && notice.kind === 'error') ? null : (
        <p className={`alert alert--${notice.kind}`} role="status">
          {notice.text}
          <button
            type="button"
            className="alert__close"
            onClick={dismissNotice}
            aria-label="Cerrar aviso"
          >
            ×
          </button>
        </p>
      )}

      {suggestOpen ? (
        <OrderSuggestionModal
          busy={busy}
          focusProductId={focusProductId}
          onCancel={() => {
            setSuggestOpen(false);
            setFocusProductId(null);
          }}
          onCreateOrder={(supplierId, quantities) => setPrefill({ supplierId, quantities })}
        />
      ) : null}

      {formVisible ? (
        <PurchaseOrderForm
          suppliers={suppliers}
          busy={busy}
          serverError={notice?.kind === 'error' ? notice.text : null}
          {...(prefill === null
            ? {}
            : { initialSupplierId: prefill.supplierId, initialQuantities: prefill.quantities })}
          onCancel={() => {
            // Desde la sugerencia, «Cancelar» vuelve a ella; si no, a Pedidos.
            setFormOpen(false);
            setPrefill(null);
            dismissNotice();
          }}
          onSubmit={(payload) => void handleSubmit(payload)}
        />
      ) : null}

      {selected === null ? null : (
        <PurchaseOrderDetail
          order={selected}
          busy={busy}
          onClose={closeOrder}
          notice={notice}
          onDismissNotice={dismissNotice}
          onAttachInvoice={(receiptId, invoiceNumber, file) =>
            attachInvoice(selected, receiptId, invoiceNumber, file)
          }
          onRegisterDelivery={(payload, invoice) => registerDelivery(selected, payload, invoice)}
          onConclude={() => concludeOrder(selected)}
        />
      )}

      {productsOf === null ? null : (
        <OrderProductsModal order={productsOf} onClose={() => setProductsOf(null)} />
      )}

      {phase === 'loading' ? <p className="card muted">Cargando pedidos…</p> : null}

      {phase === 'failed' ? (
        <section className="card">
          <header className="card__header">
            <h2>No se pudieron cargar los pedidos</h2>
            <button type="button" className="button" onClick={() => void reload()}>
              Reintentar
            </button>
          </header>
          <p className="muted">{message}</p>
        </section>
      ) : null}

      {phase === 'ready' ? (
        <PurchaseOrderHistory
          orders={orders}
          suppliers={suppliers}
          filter={filter}
          busy={busy}
          onFilterChange={setFilter}
          onShowProducts={setProductsOf}
          onOpen={(id) => {
            setFormOpen(false);
            void openOrder(id);
          }}
        />
      ) : null}
    </>
  );
}
