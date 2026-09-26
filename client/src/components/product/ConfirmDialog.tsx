import { useEffect, useId, useRef } from "react";

type Props = {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  busy?: boolean;
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

export default function ConfirmDialog({ open, title, description, confirmLabel, cancelLabel = "Cancel", busy = false, destructive = false, onConfirm, onCancel }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const descriptionId = useId();
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (open && !element.open) {
      returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      element.showModal();
      cancel.current?.focus();
    } else if (!open && element.open) {
      element.close();
      returnFocus.current?.focus();
    }
  }, [open]);
  useEffect(() => () => { if (dialog.current?.open) dialog.current.close(); returnFocus.current?.focus(); }, []);
  return <dialog ref={dialog} className="ui-dialog" onCancel={event => { event.preventDefault(); if (!busy) onCancel(); }} aria-labelledby={titleId} aria-describedby={descriptionId}>
    <h2 id={titleId}>{title}</h2>
    <p id={descriptionId}>{description}</p>
    <div className="ui-dialog-actions"><button ref={cancel} type="button" className="ui-button-secondary" disabled={busy} onClick={onCancel}>{cancelLabel}</button><button type="button" className={destructive ? "ui-button ui-button-danger" : "ui-button"} disabled={busy} onClick={onConfirm}>{busy ? "Working…" : confirmLabel}</button></div>
  </dialog>;
}
