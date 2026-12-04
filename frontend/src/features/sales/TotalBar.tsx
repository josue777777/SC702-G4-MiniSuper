/**
 * Barra fija con el total de la venta, para pantallas medianas (HU-16).
 *
 * En una tablet (~1024 px) la caja va en una sola columna y «Total a cobrar»
 * queda debajo del carrito: el cajero tendría que bajar en cada venta. Esta
 * barra lo deja siempre a la vista, abajo de la pantalla, pero SOLO mientras el
 * visor del cobro no se ve entero. En computadora el cobro está fijo a la derecha y la
 * barra nunca aparece.
 */
import { useEffect, useState } from 'react';
import { formatMoney } from '../products/money';

/** Id del visor «Total a cobrar» (CheckoutPanel): la barra lo observa. */
export const POS_DISPLAY_ID = 'pos-total-display';

interface TotalBarProps {
  total: string;
  units: number;
}

/**
 * «Total a cobrar» fijo abajo mientras el visor del cobro está fuera de la
 * pantalla. «Ir a cobrar» baja hasta el cobro (método de pago y Finalizar).
 */
export function TotalBar({ total, units }: TotalBarProps) {
  const [displayHidden, setDisplayHidden] = useState(false);

  useEffect(() => {
    const display = document.getElementById(POS_DISPLAY_ID);

    if (display === null || typeof IntersectionObserver === 'undefined') {
      return;
    }

    // Asomado a medias no cuenta: el total tiene que verse entero.
    const observer = new IntersectionObserver(
      ([entry]) => {
        setDisplayHidden(entry !== undefined && entry.intersectionRatio < 0.99);
      },
      { threshold: [0, 0.99, 1] },
    );

    observer.observe(display);

    return () => observer.disconnect();
  }, []);

  if (!displayHidden) {
    return null;
  }

  return (
    <div className="pos__total-bar" role="region" aria-label="Total de la venta">
      <span className="pos__display-label">Total a cobrar</span>
      <strong className="pos__total-bar-amount">{formatMoney(total)}</strong>
      <span className="pos__display-detail">
        {units === 0 ? 'Sin artículos' : `${units} artículo(s)`}
      </span>
      <button
        type="button"
        className="button pos__total-bar-go"
        onClick={() =>
          document
            .getElementById(POS_DISPLAY_ID)
            ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
        }
      >
        Ir a cobrar
      </button>
    </div>
  );
}
