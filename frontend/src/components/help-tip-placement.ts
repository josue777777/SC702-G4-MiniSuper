/**
 * Dónde abrir el globo de la ayuda «?» (HelpTip) sin mover la pantalla ni la
 * ventana. Es solo cálculo, sin React, para poder probarlo aparte.
 */

/** Aire entre el globo y el «?», y entre el globo y el borde de la pantalla. */
const GAP = 8;
const MARGIN = 12;

/** Dónde se dibuja el globo, en coordenadas de la pantalla. */
export interface HelpTipPlacement {
  top: number;
  left: number;
  /** Alto máximo: si no cabe ni arriba ni abajo, el globo lleva su propio scroll. */
  maxHeight: number;
}

/**
 * Elige dónde abrir el globo sin mover la pantalla ni la ventana: debajo del
 * «?» si cabe; si no, encima; si no cabe en ninguno, del lado con más espacio
 * y con scroll propio. De lado, se corre lo justo para no salirse.
 *
 * @example
 * // «?» al pie de una pantalla de 800 px de alto: el globo se abre hacia arriba.
 * placeHelpTip({ top: 700, bottom: 722, left: 100 }, { width: 380, height: 150 }, { width: 1200, height: 800 });
 * // → { top: 542, left: 92, maxHeight: 680 }
 */
export function placeHelpTip(
  anchor: { top: number; bottom: number; left: number },
  panel: { width: number; height: number },
  viewport: { width: number; height: number },
): HelpTipPlacement {
  const below = viewport.height - anchor.bottom - GAP - MARGIN;
  const above = anchor.top - GAP - MARGIN;
  const left = Math.max(MARGIN, Math.min(anchor.left - GAP, viewport.width - panel.width - MARGIN));

  if (panel.height <= below || below >= above) {
    return { top: anchor.bottom + GAP, left, maxHeight: below };
  }

  const height = Math.min(panel.height, above);

  return { top: anchor.top - GAP - height, left, maxHeight: above };
}
