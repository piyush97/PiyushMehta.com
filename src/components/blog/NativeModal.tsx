import React, { useEffect, useRef } from 'react';

/**
 * Native modal <dialog> for article demos. `showModal()` gives the inert page, focus containment,
 * Escape/back-gesture dismissal and focus return to the invoker; render it only while open.
 */
export default function NativeModal({
  labelledBy,
  onClose,
  className = '',
  children,
}: {
  labelledBy: string;
  onClose: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const pressedOutside = useRef(false);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  // closedby="any" fallback (Safari): close only when both press and release land outside the box.
  const lightDismissFallback =
    typeof HTMLDialogElement !== 'undefined' && !('closedBy' in HTMLDialogElement.prototype);
  const isOutside = (e: React.PointerEvent<HTMLDialogElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby={labelledBy}
      className={`native-modal bg-surface-100 rounded-lg w-[calc(100%-2rem)] max-h-[80vh] overflow-y-auto p-0 m-auto ${className}`}
      {...({ closedby: 'any' } as Record<string, string>)}
      onClose={onClose}
      onPointerDown={(e) => {
        pressedOutside.current = lightDismissFallback && isOutside(e);
      }}
      onPointerUp={(e) => {
        if (pressedOutside.current && isOutside(e)) e.currentTarget.close();
        pressedOutside.current = false;
      }}
    >
      {children}
    </dialog>
  );
}

/** Close button for NativeModal: a dialog-method form, so no handler is needed. */
export function NativeModalClose({ label }: { label: string }) {
  return (
    <form method="dialog">
      <button
        type="submit"
        aria-label={label}
        className="inline-flex items-center justify-center min-w-11 min-h-11 text-text-secondary hover:text-text-primary text-2xl"
      >
        <span aria-hidden="true">×</span>
      </button>
    </form>
  );
}
