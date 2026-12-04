import { CustomersSection } from '../features/customers/CustomersSection';
import { PageHeader } from '../components/PageHeader';

/** La ayuda «?» de Clientes (docs/PANTALLAS.md, regla 8). */
const CUSTOMERS_HELP = (
  <>
    <ul>
      <li>
        <strong>Deuda</strong> = lo fiado (ya restadas las devoluciones) − lo abonado.
      </li>
      <li>
        <strong>Registrar abono:</strong> se aplica a los fiados más antiguos primero, o al que
        elija. No puede superar la deuda: no hay saldos a favor.
      </li>
      <li>Un fiado queda «Saldado» cuando lo abonado cubre su total.</li>
      <li>
        <strong>Ver historial</strong> muestra todas sus compras: al contado, fiados pendientes y
        fiados pagados.
      </li>
    </ul>
  </>
);

/**
 * Clientes, cuentas fiadas y abonos (HU-18, HU-19). Registrar abonos y ver la
 * cuenta de un cliente ya funcionan (HU-19), así que no figuran como pendientes. Lo
 * que falta de esta pantalla es el historial de compras del cliente (HU-36); el
 * reporte de deudas (HU-30) vive en Reportes.
 */
export function CustomersPage() {
  return (
    <>
      <PageHeader icon="users" title="Clientes" help={CUSTOMERS_HELP}>
        Contactos del negocio, control de las deudas por venta a crédito (fiado) y registro de
        abonos.
      </PageHeader>

      <CustomersSection />
    </>
  );
}
