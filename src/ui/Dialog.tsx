import { useEffect, useRef, type ReactNode } from "react";
import { Button } from "./Button";

interface DialogProps {
  title: string;
  closeLabel?: string;
  onClose: () => void;
  children: ReactNode;
}

/** Wird durch Einbinden geöffnet und durch Entfernen geschlossen. */
export function Dialog({ title, closeLabel = "Schließen", onClose, children }: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    dialog?.showModal();
    // Ohne diesen Schritt springt der Browser zum Knopf am Ende und der Anfang ist nicht sichtbar.
    titleRef.current?.focus();
    return () => dialog?.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-label={title}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="m-auto max-h-[85dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-xl bg-surface p-5 text-left text-base font-normal text-ink backdrop:bg-black/50"
    >
      <h2 ref={titleRef} tabIndex={-1} className="mb-3 text-xl font-semibold outline-none">
        {title}
      </h2>
      {children}
      <Button variant="primary" className="mt-5 w-full" onClick={onClose}>
        {closeLabel}
      </Button>
    </dialog>
  );
}
