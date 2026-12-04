import { useState } from 'react';
import type {
  ReportColumn,
  ReportFilter,
  ReportKind,
  ReportSummary,
  ReportTotal,
} from '../../types/reports';
import { HelpTip } from '../../components/HelpTip';
import { ReportActions } from './ReportActions';
import { ReportChartView } from './ReportChartView';
import { ReportDetail } from './ReportDetail';
import { formatReportMoney } from './report-format';
import type { ExportNotice } from './use-commercial-report';

interface ReportResultViewProps {
  report: ReportSummary;
  /** Filtros con que se generó: «Ver detalle» pide sus páginas con los mismos. */
  filter: ReportFilter;
  /** Se está consultando con filtros nuevos: este resultado queda atenuado. */
  updating?: boolean;
  /** Columnas que el usuario dejó activas al personalizar (HU-40). */
  columns: ReportColumn[];
  exporting: boolean;
  notice: ExportNotice | null;
  onExport: () => void;
  onPdf: () => void;
  onCustomize: () => void;
  onDismissNotice: () => void;
}

/**
 * Cada reporte, en dos niveles (docs/PANTALLAS.md, regla 8):
 *
 * - `short`: una línea bajo el título, siempre visible.
 * - `answers`: la pregunta que responde y qué incluye, dentro del «?». Ventas y
 *   Ganancias salen de las mismas ventas, pero los fiados sin cobrar solo
 *   cuentan en Ventas: aquí se dice, para que se sepa cuál usar.
 */
const DESCRIPTIONS: Record<ReportKind, { short: string; answers: string }> = {
  sales: {
    short: 'Cuánto se vendió en el período.',
    answers:
      'Responde «¿cuánto se vendió?». Incluye todo lo del período, al contado y fiado aunque no se haya cobrado, ya restadas las devoluciones.',
  },
  profits: {
    short: 'Cuánto quedó después del costo, de lo ya cobrado.',
    answers:
      'Responde «¿cuánto quedó después de pagar la mercadería?». Solo cuenta lo ya cobrado: los fiados pendientes no entran hasta que se paguen, por eso puede ser menor que Ventas.',
  },
  'top-products': {
    short: 'Qué productos salen más.',
    answers:
      'Responde «¿qué productos salen más?». Los ordena por unidades vendidas en el período, ya restadas las devoluciones.',
  },
  'customer-debts': {
    short: 'Quién debe y cuánto, hoy.',
    answers:
      'Responde «¿quién debe y cuánto?». Son los saldos de hoy por ventas fiadas, sin importar el período elegido.',
  },
  'physical-counts': {
    short: 'Si lo contado cuadra con el sistema.',
    answers:
      'Responde «¿cuadra lo contado con el sistema?». Los conteos físicos del período y su diferencia en unidades y en dinero.',
  },
};

/**
 * Un reporte ya generado: filtros aplicados, totales, avisos y las filas (o el
 * estado vacío). Es el mismo resultado que recibe el Excel.
 *
 * Poco texto en pantalla (docs/PANTALLAS.md): el dato principal destacado y el
 * resto como detalle; los avisos solo cuando aplican a este resultado; y la
 * explicación del cálculo, con sus notas técnicas completas, a pedido en el «?».
 */
export function ReportResultView({
  report,
  filter,
  updating = false,
  columns,
  exporting,
  notice,
  onExport,
  onPdf,
  onCustomize,
  onDismissNotice,
}: ReportResultViewProps) {
  const appliedFilters = report.filters.filter((filter) => filter.isDefault !== true);
  const primary = report.totals.filter((total) => total.primary === true);
  const secondary = report.totals.filter((total) => total.primary !== true);
  // Abierto o cerrado se recuerda aquí: al aplicar un filtro el detalle se
  // vuelve a pedir, pero no se cierra en la cara del usuario.
  const [detailOpen, setDetailOpen] = useState(false);

  return (
    <div
      className={`report-result${updating ? ' report-result--updating' : ''}`}
      aria-busy={updating}
    >
      <header className="report-result__header">
        <div>
          <div className="title-with-help">
            <h3>{report.title}</h3>
            <HelpTip label="¿Qué muestra este reporte?">
              <p>{DESCRIPTIONS[report.kind].answers}</p>
              <ul>
                {report.help.map((text) => (
                  <li key={text}>{text}</li>
                ))}
              </ul>
              {/* El detalle completo para quien lo necesite; también va en el Excel. */}
              <details className="disclosure report-result__notices">
                <summary>Notas técnicas</summary>
                <ul>
                  {report.notices.map((text) => (
                    <li key={text}>{text}</li>
                  ))}
                </ul>
              </details>
            </HelpTip>
          </div>
          <p className="muted">{DESCRIPTIONS[report.kind].short}</p>
        </div>
        <ReportActions
          title={report.title}
          emptyReason={
            report.rowCount === 0 ? 'Sin datos: no hay nada que exportar con estos filtros.' : null
          }
          exportingExcel={exporting}
          onPdf={onPdf}
          onExcel={onExport}
          onCustomize={onCustomize}
        />
      </header>

      {notice === null ? null : (
        <div
          className={`alert ${notice.kind === 'success' ? 'alert--success' : 'alert--error'}`}
          role={notice.kind === 'success' ? 'status' : 'alert'}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            className="alert__close"
            aria-label="Cerrar aviso"
            onClick={onDismissNotice}
          >
            ×
          </button>
        </div>
      )}

      {/* Solo los filtros que se eligieron: los «Todas» o «Sin mínimo» no aportan. */}
      <p className="muted report-result__filters">
        {appliedFilters.map((filter) => `${filter.label}: ${filter.value}`).join(' · ')}
      </p>

      <div className="report-totals" aria-label="Totales del reporte">
        {primary.map((total) => (
          <div key={total.label} className="stat-tile stat-tile--primary">
            <span className="stat-tile__label">{total.label}</span>
            <strong className="stat-tile__value">{formatTotal(total)}</strong>
          </div>
        ))}
        {secondary.length === 0 ? null : (
          <div className="report-totals__secondary">
            {secondary.map((total) => (
              <div key={total.label} className="stat-tile stat-tile--secondary">
                <span className="stat-tile__label">{total.label}</span>
                <strong className="stat-tile__value">{formatTotal(total)}</strong>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Avisos que aplican a ESTE resultado: si aparecen, hay algo que revisar. */}
      {report.warnings.map((warning) => (
        <p key={warning} className="alert alert--warning" role="alert">
          {warning}
        </p>
      ))}

      {report.rowCount === 0 ? (
        <p className="muted" role="status">
          {report.emptyMessage}
        </p>
      ) : (
        <>
          {/* En pantalla, lo que ayuda a decidir: gráficos. El detalle va a pedido. */}
          <div className="report-charts">
            {report.charts.map((chart) => (
              <ReportChartView key={chart.id} chart={chart} />
            ))}
          </div>

          {/* Las filas se piden al abrir el detalle, de a una página. */}
          <ReportDetail
            key={report.generatedAt}
            report={report}
            filter={filter}
            columns={columns}
            open={detailOpen}
            onOpenChange={setDetailOpen}
          />
        </>
      )}
    </div>
  );
}

function formatTotal(total: ReportTotal): string | number {
  return total.money === true ? formatReportMoney(total.value) : total.value;
}
