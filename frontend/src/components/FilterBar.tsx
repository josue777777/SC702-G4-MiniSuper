/**
 * Piezas del panel de filtros (`.filter-bar`) que comparten las pantallas que
 * filtran una vista de datos: Reportes, Historial de ventas e Historial de
 * pedidos (docs/PANTALLAS.md, regla 10). Así todas se ven y se comportan igual:
 * etiqueta arriba de cada campo y, a la derecha, el estado («Al día») y los
 * botones.
 */
import type { ReactNode } from 'react';

/** Si lo que se ve ya corresponde a los filtros, se está actualizando o hay un error. */
export type FilterSync = 'pending' | 'done' | 'invalid';

interface FilterFieldProps {
  /** `id` del campo: la etiqueta lo nombra con `htmlFor`. */
  id: string;
  label: string;
  /** Error junto al campo; sin error, no se muestra nada. */
  error?: string | undefined;
  /** Más ancho (buscadores, listas largas). */
  wide?: boolean;
  /** Más angosto (montos). */
  narrow?: boolean;
  children: ReactNode;
}

/**
 * Un campo del panel: la etiqueta pequeña arriba y el campo de 36 px abajo.
 *
 * @example
 * <FilterField id="orders-status" label="Estado">
 *   <select id="orders-status">…</select>
 * </FilterField>
 */
export function FilterField({
  id,
  label,
  error,
  wide = false,
  narrow = false,
  children,
}: FilterFieldProps) {
  return (
    <div
      className={`filter-bar__field${wide ? ' filter-bar__field--wide' : ''}${
        narrow ? ' filter-bar__field--narrow' : ''
      }`}
    >
      <label htmlFor={id}>{label}</label>
      {children}
      {error === undefined ? null : (
        <p id={`${id}-error`} className="form__error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

const SYNC_TEXT: Record<FilterSync, string> = {
  pending: 'Actualizando…',
  done: 'Al día',
  invalid: 'Revise los filtros',
};

/**
 * Punto de color y texto del estado: «Actualizando…», «Al día» o, si algo
 * falló, `invalidText`. Lo anuncia el lector de pantalla (`aria-live`). Las
 * pruebas E2E esperan `data-filter-sync="done"`.
 *
 * @example
 * <FilterStatus sync={busy ? 'pending' : 'done'} />
 */
export function FilterStatus({
  sync,
  invalidText = SYNC_TEXT.invalid,
}: {
  sync: FilterSync;
  invalidText?: string;
}) {
  return (
    <span
      className={`filter-bar__status filter-bar__status--${sync}`}
      aria-live="polite"
      data-filter-sync={sync}
    >
      {sync === 'invalid' ? invalidText : SYNC_TEXT[sync]}
    </span>
  );
}
