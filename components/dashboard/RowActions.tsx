"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { MoreVertical } from "lucide-react";
import { Button as StatefulButton } from "@/components/ui/stateful-button";

export function RowActions({
  label,
  onEdit,
  onDelete,
  editLabel = "Edit",
  onUpdate,
  updateLabel = "Update",
}: {
  label: string;
  onEdit: () => void;
  onDelete: () => void;
  editLabel?: string;
  onUpdate?: () => void;
  updateLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ top: number; left: number } | null>(null);

  useEffect(() => {
    if (!open || !buttonRef.current) {
      setCoords(null);
      return;
    }
    const place = () => {
      const rect = buttonRef.current?.getBoundingClientRect();
      if (!rect) return;
      const menuWidth = 144;
      const left = Math.max(8, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 8));
      setCoords({ top: rect.bottom + 6, left });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      const target = event.target as Node;
      if (buttonRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-label={`${label} actions`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex h-8 w-8 items-center justify-center rounded-full text-indigo-950/50 hover:bg-indigo-950/5 hover:text-indigo-950"
      >
        <MoreVertical className="h-5 w-5" strokeWidth={2.25} />
      </button>
      {open &&
        coords &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{ top: coords.top, left: coords.left }}
            className="fixed z-50 w-36 overflow-hidden rounded-2xl border border-indigo-950/10 bg-white py-1 shadow-lg"
          >
            <button
              role="menuitem"
              type="button"
              className="block w-full px-4 py-2 text-left text-sm text-indigo-950 hover:bg-ivory"
              onClick={() => {
                setOpen(false);
                onEdit();
              }}
            >
              {editLabel}
            </button>
            {onUpdate && (
              <button
                role="menuitem"
                type="button"
                className="block w-full px-4 py-2 text-left text-sm text-indigo-950 hover:bg-ivory"
                onClick={() => {
                  setOpen(false);
                  onUpdate();
                }}
              >
                {updateLabel}
              </button>
            )}
            <button
              role="menuitem"
              type="button"
              className="block w-full px-4 py-2 text-left text-sm text-rust hover:bg-ivory"
              onClick={() => {
                setOpen(false);
                onDelete();
              }}
            >
              Delete
            </button>
          </div>,
          document.body
        )}
    </>
  );
}

export function ConfirmDialog({
  title,
  body,
  confirmLabel,
  pending,
  error,
  onConfirm,
  onClose,
}: {
  title: string;
  body: string;
  confirmLabel: string;
  pending?: boolean;
  error?: string | null;
  onConfirm: () => void | Promise<void>;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !pending) onClose();
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose, pending]);

  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center p-4 sm:items-center">
      <button type="button" aria-label="Close dialog" className="absolute inset-0 bg-indigo-950/50" onClick={() => !pending && onClose()} />
      <div role="dialog" aria-modal="true" aria-labelledby="confirm-title" className="relative w-full max-w-sm rounded-3xl border border-gold-500/30 bg-ivory p-6 shadow-plinth">
        <h2 id="confirm-title" className="font-display text-2xl text-indigo-950">
          {title}
        </h2>
        <p className="mt-3 text-sm leading-relaxed text-indigo-950/70">{body}</p>
        {error && <p className="mt-3 text-sm text-rust">{error}</p>}
        <div className="mt-6 flex justify-end gap-2">
          <button
            type="button"
            disabled={pending}
            onClick={onClose}
            className="rounded-full border border-indigo-950/15 bg-white px-4 py-2 text-sm font-medium text-indigo-950 disabled:opacity-50"
          >
            Cancel
          </button>
          <StatefulButton
            type="button"
            onClick={() => onConfirm()}
            onComplete={() => {
              window.setTimeout(onClose, 600);
            }}
            className="bg-rust px-4 py-2 text-ivory hover:bg-rust/90"
          >
            {confirmLabel}
          </StatefulButton>
        </div>
      </div>
    </div>,
    document.body
  );
}
