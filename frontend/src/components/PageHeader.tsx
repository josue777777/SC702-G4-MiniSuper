import type { ReactNode } from 'react';
import { NavIcon } from '../layouts/NavIcon';
import type { NavIconName } from '../layouts/navigation';
import { HelpTip } from './HelpTip';

interface PageHeaderProps {
  /** El ícono de la pantalla: el mismo dibujo que en el menú, cuando lo tiene. */
  icon: NavIconName;
  title: string;
  /** La frase que explica para qué sirve la pantalla. */
  children: ReactNode;
  /**
   * La ayuda de la pantalla (docs/PANTALLAS.md, regla 8): cómo se usa y los
   * conceptos que pueden confundir. Si se da, aparece un «?» junto al título
   * («¿Cómo funciona {title}?»); si no, no hay «?».
   */
  help?: ReactNode;
}

/**
 * Encabezado de TODAS las pantallas, igual en todas: a la izquierda un cuadro
 * en el oscuro del menú (`--color-sidebar`) con el ícono de la pantalla, y al
 * lado el título y su frase. El ícono ayuda a reconocer de un vistazo en qué
 * área se está (Movimientos ⇅, Inventario, Pedidos…). Es decorativo
 * (`aria-hidden`): el título sigue siendo el nombre de la pantalla.
 *
 * Con `help`, junto al título va el «?» de la pantalla (`HelpTip`).
 *
 * @example
 * <PageHeader icon="swap" title="Movimientos" help={<p>Cada fila es una entrada o una salida.</p>}>
 *   Entradas y salidas del inventario.
 * </PageHeader>
 */
export function PageHeader({ icon, title, children, help }: PageHeaderProps) {
  return (
    <header className="page-header">
      <span className="page-header__icon" aria-hidden="true">
        <NavIcon name={icon} size={24} />
      </span>
      <div className="page-header__text">
        {help === undefined ? (
          <h1>{title}</h1>
        ) : (
          <div className="title-with-help page-header__title">
            <h1>{title}</h1>
            <HelpTip label={`¿Cómo funciona ${title}?`}>{help}</HelpTip>
          </div>
        )}
        <p className="page-header__summary">{children}</p>
      </div>
    </header>
  );
}
