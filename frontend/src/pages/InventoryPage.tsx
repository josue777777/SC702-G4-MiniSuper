import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Modal } from '../components/Modal';
import { PhysicalCountSection } from '../features/inventory/PhysicalCountSection';
import { ProductsSection } from '../features/products/ProductsSection';
import { PageHeader } from '../components/PageHeader';

/** La ayuda «?» de Inventario (docs/PANTALLAS.md, regla 8). */
const INVENTORY_HELP = (
  <>
    <p>Es el catálogo del negocio: cada producto con su precio, su costo y cuánto hay.</p>
    <ul>
      <li>
        Marque un producto (clic en su fila) para modificarlo o desactivarlo con la barra de abajo.
      </li>
      <li>
        <strong>Desactivar</strong> lo saca de la caja sin perder su historial; borrar solo se puede
        si nunca se movió.
      </li>
      <li>
        <strong>Stock mínimo:</strong> al llegar ahí, el Panel principal avisa que hay que pedir.
      </li>
      <li>
        Todo cambio de stock (entradas, ventas, salidas, conteo físico) queda registrado en
        Movimientos.
      </li>
    </ul>
  </>
);

/**
 * Ventana de inventario (HU-01 … HU-10): la lista general de productos con
 * búsqueda y filtro; en ventanas modales, crear y modificar productos (con su
 * mínimo, HU-08, y su vencimiento, HU-09), el conteo físico (HU-10) y el
 * reporte imprimible. Las cantidades del día a día no se cambian aquí: entran
 * por pedidos y ventas, y se consultan en el Kardex.
 *
 * `?conteo=1` abre directo la ventana de conteo físico: así llega el atajo
 * «Hacer un conteo físico» de la barra de comandos (Ctrl + K).
 */
export function InventoryPage() {
  const [params, setParams] = useSearchParams();
  const [countOpen, setCountOpen] = useState(() => params.get('conteo') === '1');

  function closeCount(): void {
    setCountOpen(false);

    // Sin el parámetro, recargar la página no vuelve a abrir la ventana.
    if (params.has('conteo')) {
      setParams({}, { replace: true });
    }
  }
  /** Un conteo cambia el stock: al confirmarlo, la lista se vuelve a cargar. */
  const [productsVersion, setProductsVersion] = useState(0);

  return (
    <>
      <PageHeader icon="box" title="Inventario" help={INVENTORY_HELP}>
        Administre productos y existencias. Use el lector para identificarlos en ventas y conteos
        físicos.
      </PageHeader>
      {/* HU-01 … HU-05: lista de productos; crear, modificar y desactivar en modales. */}
      <ProductsSection
        refreshKey={productsVersion}
        tools={
          <button type="button" className="button button--tool" onClick={() => setCountOpen(true)}>
            Conteo físico
          </button>
        }
      />

      {/* HU-10: conteo de inventario físico. */}
      {countOpen ? (
        <Modal title="Conteo físico" size="wide" onClose={closeCount}>
          <PhysicalCountSection
            onCountRegistered={() => setProductsVersion((version) => version + 1)}
          />
        </Modal>
      ) : null}
    </>
  );
}
