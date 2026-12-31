import { useEffect, useId, useLayoutEffect, useRef, type ReactNode } from 'react';
import { ICON_TIP } from './icon-tip';

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
}

export function Modal({ isOpen, ...props }: ModalProps) {
  // Mounted only while open, so opening and closing are the mount and unmount.
  return isOpen ? <OpenModal {...props} /> : null;
}

/**
 * A native <dialog>, so the browser holds the focus inside it and sends Escape
 * to whichever dialog is on top. The element is the dimmed page; the card is in it.
 */
function OpenModal({ onClose, title, children }: Omit<ModalProps, 'isOpen'>) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  // Layout effect: its cleanup runs while the dialog is still on the page, and
  // the page behind takes focus again only once the dialog has been closed.
  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const opener = document.activeElement;
    if (!element.open) element.showModal();
    return () => {
      element.close();
      if (opener instanceof HTMLElement) opener.focus();
    };
  }, []);

  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = '';
    };
  }, []);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 m-0 flex h-full max-h-none w-full max-w-none items-center justify-center border-0 p-4 text-inherit bg-on-surface/40 dark:bg-[#040C12]/65 backdrop-blur-sm backdrop:bg-transparent"
      onClick={onClose}
      onCancel={(event) => {
        // A dialog opened from inside this one reports its own Escape up to here.
        if (event.target !== event.currentTarget) return;
        event.preventDefault();
        onClose();
      }}
    >
      <div
        className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-lowest p-6 shadow-[0_28px_80px_rgba(9,38,52,0.2)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4 border-b border-outline-variant pb-3">
          <h2 id={titleId} className="text-xl font-bold text-on-surface">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            data-tip="Close dialog"
            className={`relative min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg text-on-surface-variant hover:bg-surface-container-low transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-container ${ICON_TIP}`}
          >
            ✕
          </button>
        </div>
        <div className="text-on-surface-variant text-sm">{children}</div>
      </div>
    </dialog>
  );
}
