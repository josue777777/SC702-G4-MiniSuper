/**
 * Ayuda a pedido (docs/PANTALLAS.md, regla 8): un botón redondo «?» junto a un
 * título que abre un globo con la explicación. La pantalla muestra solo lo
 * necesario; quien tiene la duda la resuelve con un clic, sin que el resto vea
 * párrafos que no pidió.
 */
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { placeHelpTip, type HelpTipPlacement } from './help-tip-placement';

interface HelpTipProps {
  /**
   * Lo que pregunta el botón, para el lector de pantalla y el globo
   * (por ejemplo, «¿Qué muestra este reporte?»).
   */
  label: string;
  /** La explicación: párrafos cortos o una lista. */
  children: ReactNode;
}

/**
 * El «?» y su globo. Se cierra con ✕, con Esc o tocando fuera, y el foco vuelve
 * al «?» para seguir con el teclado. Dentro de una ventana, Esc cierra la
 * ayuda y no la ventana. El globo flota encima de todo (`position: fixed`):
 * nunca agranda ni desplaza la ventana o la pantalla; si abajo no cabe, se abre
 * hacia arriba (`placeHelpTip`). El contenido se dibuja solo mientras está
 * abierto.
 *
 * Va AL LADO del título (dentro de `.title-with-help`), no dentro del `<h2>` o
 * `<h3>`: el globo lleva párrafos y listas.
 *
 * @example
 * <div className="title-with-help">
 *   <h3>Reporte de ventas</h3>
 *   <HelpTip label="¿Qué muestra este reporte?">
 *     <p>Todo lo vendido en el período, al contado y fiado.</p>
 *   </HelpTip>
 * </div>
 */
export function HelpTip({ label, children }: HelpTipProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const wrapper = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  const [placement, setPlacement] = useState<HelpTipPlacement | null>(null);

  // Ubica el globo junto al «?» antes de pintarlo, y lo sigue si la ventana o
  // la pantalla se desplazan o cambian de tamaño.
  useLayoutEffect(() => {
    if (!open) {
      setPlacement(null);
      return undefined;
    }

    function place(): void {
      const anchor = button.current?.getBoundingClientRect();
      const box = panel.current;

      if (anchor === undefined || box === null) {
        return;
      }

      setPlacement(
        placeHelpTip(
          anchor,
          { width: box.offsetWidth, height: box.scrollHeight },
          { width: window.innerWidth, height: window.innerHeight },
        ),
      );
    }

    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) {
      return undefined;
    }

    function close(): void {
      setOpen(false);
      button.current?.focus();
    }
    function onPointerDown(event: PointerEvent): void {
      if (!wrapper.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    function onKeyDown(event: KeyboardEvent): void {
      if (event.key === 'Escape') {
        // Dentro de una ventana (Modal), Esc cierra solo la ayuda: sin esto el
        // navegador también cerraría la ventana con lo que se estaba llenando.
        event.preventDefault();
        event.stopPropagation();
        close();
      }
    }

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  return (
    <div className="help-tip" ref={wrapper}>
      <button
        ref={button}
        type="button"
        className="help-tip__button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        title={label}
        onClick={() => setOpen((current) => !current)}
      >
        ?
      </button>
      {open ? (
        <div
          ref={panel}
          id={panelId}
          className="help-tip__panel"
          role="dialog"
          aria-label={label}
          style={panelStyle(placement)}
        >
          <div className="help-tip__head">
            <strong>{label}</strong>
            <button
              type="button"
              className="help-tip__close"
              aria-label="Cerrar ayuda"
              onClick={() => {
                setOpen(false);
                button.current?.focus();
              }}
            >
              ×
            </button>
          </div>
          <div className="help-tip__body">{children}</div>
        </div>
      ) : null}
    </div>
  );
}

/** Mientras no se sabe dónde va, el globo se mide sin verse (sin parpadeo). */
function panelStyle(placement: HelpTipPlacement | null): CSSProperties {
  if (placement === null) {
    return { top: 0, left: 0, visibility: 'hidden' };
  }

  return { top: placement.top, left: placement.left, maxHeight: placement.maxHeight };
}
