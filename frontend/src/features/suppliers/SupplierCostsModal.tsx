import { Modal } from '../../components/Modal';
import { Pagination } from '../../components/Pagination';
import { MODAL_PAGE_SIZE, usePagination } from '../../components/use-pagination';
import { suppliersService } from '../../services/suppliers.service';
import { formatDateTime } from '../inventory/inventory-count';
import { useKeyedRequest } from '../kardex/use-keyed-request';
import { formatMoney } from '../products/money';
import { costBadge } from './cost-badge';

interface SupplierCostsModalProps {
  productId: string;
  productName: string;
  /**
   * «Usar como principal»: abre «Modificar producto» con ese proveedor ya
   * elegido; nada cambia hasta guardar. Sin ella (rol sin permiso para
   * modificar productos), el botón no aparece.
   */
  onUseAsPreferred?: (supplierId: string) => void;
  onClose: () => void;
}

/**
 * «Comparar costos» (HU-39): el costo de un producto con cada proveedor activo
 * que lo suministra, del más barato al más caro, para decidir a quién
 * comprarle en el próximo pedido.
 *
 * - Cada costo es el ÚLTIMO registrado (al editar el proveedor o con una
 *   compra directa) y dice cuándo se registró; se pide al abrir la ventana,
 *   así nunca muestra datos viejos.
 * - El más barato lleva «Más barato» y los demás, cuánto más cuestan; si varios
 *   empatan abajo, «Más barato (empate)», y si todos cuestan lo mismo,
 *   «Precios iguales» (`costBadge`).
 * - «Usar como principal» en cada proveedor que no lo es: abre «Modificar
 *   producto» con ese proveedor elegido, para revisar y guardar ahí.
 * - Con un solo proveedor lo dice en vez de una comparación vacía.
 * - De 4 en 4 (regla 2).
 */
export function SupplierCostsModal({
  productId,
  productName,
  onUseAsPreferred,
  onClose,
}: SupplierCostsModalProps) {
  const costs = useKeyedRequest(
    `costs:${productId}`,
    () => suppliersService.compareCosts(productId),
    'No se pudo cargar la comparación de costos.',
  );
  const suppliers = costs.phase === 'ready' ? costs.value.suppliers : [];
  const pages = usePagination(suppliers, productId, MODAL_PAGE_SIZE);

  return (
    <Modal
      title={`Comparar costos · ${productName}`}
      onClose={onClose}
      helpLabel="¿De dónde salen estos costos?"
      help={
        <ul>
          <li>
            Cada costo es el último registrado: el de Proveedores › Editar o el de la última compra
            directa (Movimientos › Ingreso).
          </li>
          <li>
            «Diferencia» es cuánto más cuesta que el más barato. Si varios empatan, dice «Más barato
            (empate)»; si todos cuestan igual, «Precios iguales».
          </li>
          <li>
            «Usar como principal» abre «Modificar producto» con ese proveedor elegido: nada cambia
            hasta «Guardar cambios».
          </li>
        </ul>
      }
    >
      {costs.phase === 'loading' ? (
        <p className="muted" role="status">
          Cargando costos…
        </p>
      ) : null}

      {costs.phase === 'failed' ? (
        <p className="alert alert--error" role="alert">
          {costs.message}
        </p>
      ) : null}

      {costs.phase === 'ready' && suppliers.length === 0 ? (
        <p className="muted" role="status">
          Ningún proveedor activo suministra este producto. Asócielo en Pedidos › Proveedores.
        </p>
      ) : null}

      {costs.phase === 'ready' && suppliers.length === 1 ? (
        <p className="muted" role="status">
          Solo {suppliers[0]?.supplierName} suministra este producto: no hay con quién comparar.
        </p>
      ) : null}

      {suppliers.length > 0 ? (
        <>
          <div className="table-wrapper">
            <table className="table" aria-label="Costos por proveedor">
              <thead>
                <tr>
                  <th>Proveedor</th>
                  <th className="table__number">Costo</th>
                  <th className="table__number">Diferencia</th>
                  <th>Actualizado</th>
                  {onUseAsPreferred === undefined ? null : <th aria-label="Acciones" />}
                </tr>
              </thead>
              <tbody>
                {pages.pageItems.map((item) => {
                  const badge = costBadge(item, suppliers);

                  return (
                    <tr key={item.supplierId}>
                      <td>
                        {item.supplierName}
                        {item.isPreferred ? (
                          <>
                            {' '}
                            <span className="badge badge--muted">Principal</span>
                          </>
                        ) : null}
                      </td>
                      <td className="table__number">{formatMoney(item.unitCost)}</td>
                      <td className="table__number">
                        {badge === null ? (
                          `+${formatMoney(item.difference)}`
                        ) : (
                          <span
                            className={`badge ${badge === 'Precios iguales' ? 'badge--muted' : 'badge--ok'}`}
                          >
                            {badge}
                          </span>
                        )}
                      </td>
                      <td className="table__code">{formatDateTime(item.updatedAt)}</td>
                      {onUseAsPreferred === undefined ? null : (
                        <td className="table__number">
                          {item.isPreferred ? null : (
                            <button
                              type="button"
                              className="button"
                              aria-label={`Usar ${item.supplierName} como proveedor principal`}
                              onClick={() => onUseAsPreferred(item.supplierId)}
                            >
                              Usar como principal
                            </button>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination {...pages} itemLabel="proveedores" onPage={pages.setPage} />
        </>
      ) : null}
    </Modal>
  );
}
