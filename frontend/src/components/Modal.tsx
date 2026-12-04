import { useEffect, useRef, type ReactNode } from 'react';
import { HelpTip } from './HelpTip';

interface ModalProps {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** `wide` para ventanas con tablas (conteo, vencimientos). */
  size?: 'normal' | 'wide';
  /**
   * La ayuda de la ventana (docs/PANTALLAS.md, regla 8): cómo se llena y qué
   * pasa al confirmar. Si se da, un «?» junto al título la abre; así la
   * ventana no lleva párrafos de explicación a la vista.
   */
  help?: ReactNode;
  /** La pregunta del «?» (por omisión, «¿Cómo funciona esta ventana?»). */
  helpLabel?: string;
}

/**
 * Ventana modal con barra de título y botón ×.
 *
 * Usa el `<dialog>` del navegador abierto con `showModal()`: así el navegador
 * se encarga del fondo oscuro, de cerrar con Esc y de que el foco no se escape
 * a la pantalla de atrás. Esc no cierra solo: avisa con `onClose` y es la
 * pantalla la que decide (por ejemplo, no cerrar mientras guarda). Solo cierra
 * el Esc de la propia ventana: cancelar el selector de archivos de un campo
 * dentro de ella no la cierra.
 *
 * Un campo con `data-autofocus` queda con el foco al abrirla (se puede
 * escribir de inmediato, sin el ratón). `autoFocus` de React no sirve aquí:
 * enfoca antes de que la ventana se abra.
 *
 * Con `help`, junto al título va el «?» de la ventana (`HelpTip`); Esc con la
 * ayuda abierta cierra solo la ayuda, no la ventana.
 *
 * @example
 * <Modal title="Registrar entrega" help={<p>Anote lo que realmente llegó.</p>} onClose={close}>
 *   …
 * </Modal>
 */
export function Modal({
  title,
  onClose,
  children,
  size = 'normal',
  help,
  helpLabel = '¿Cómo funciona esta ventana?',
}: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;

    if (dialog !== null && !dialog.open) {
      dialog.showModal();
      // `showModal()` deja el foco en el primer botón (la ×). Si un campo pide
      // el foco con `data-autofocus`, se le da: se puede escribir de inmediato.
      dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    }

    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className={size === 'wide' ? 'modal modal--wide' : 'modal'}
      aria-label={title}
      onCancel={(event) => {
        // Cancelar el selector de archivos de un <input type="file"> también
        // dispara «cancel», y sube hasta aquí: eso no es Esc y no cierra la ventana.
        if (event.target !== event.currentTarget) {
          return;
        }

        event.preventDefault();
        onClose();
      }}
    >
      <header className="modal__header">
        {help === undefined ? (
          <h2>{title}</h2>
        ) : (
          <div className="title-with-help">
            <h2>{title}</h2>
            <HelpTip label={helpLabel}>{help}</HelpTip>
          </div>
        )}
        <button type="button" className="modal__close" onClick={onClose} aria-label="Cerrar">
          ×
        </button>
      </header>
      <div className="modal__body">{children}</div>
    </dialog>
  );
}
