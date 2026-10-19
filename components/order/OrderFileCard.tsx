"use client";

import { MoreHorizontal } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export default function OrderFileCard({
  orderKey,
  kind,
  title,
  imageUrl,
  onDelete,
  deleting,
}: {
  orderKey: string;
  kind: "proof" | "collection";
  title: string;
  imageUrl?: string | null;
  onDelete?: () => void;
  deleting?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const proxy = `/api/orders/${orderKey}/file?kind=${kind}`;
  const direct = imageUrl?.startsWith("https://") ? imageUrl : "";
  const viewHref = direct || `${proxy}&disposition=inline`;
  const downloadHref = `${proxy}&disposition=attachment`;

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setOpen(false);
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
    <div>
      <p className="text-sm font-medium text-indigo-950">{title}</p>
      <div className="relative mt-2">
        {/* The stored file is a public image. The order file route is only for download. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={viewHref} alt={title} className="max-h-64 w-full rounded-xl object-contain" />
        <div ref={menuRef} className="absolute right-2 top-2">
          <button
            type="button"
            aria-label={`${title} actions`}
            aria-expanded={open}
            aria-haspopup="menu"
            onClick={() => setOpen((value) => !value)}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-ivory/95 text-indigo-950 shadow-plinth"
          >
            <MoreHorizontal className="h-4 w-4" />
          </button>
          {open && (
            <div role="menu" className="absolute right-0 z-20 mt-1 w-36 overflow-hidden rounded-2xl border border-indigo-950/10 bg-white py-1 shadow-xl">
              <a
                role="menuitem"
                href={viewHref}
                target="_blank"
                rel="noreferrer"
                onClick={() => setOpen(false)}
                className="block px-3 py-2 text-sm text-indigo-950 hover:bg-indigo-950/5"
              >
                View
              </a>
              <a
                role="menuitem"
                href={downloadHref}
                onClick={() => setOpen(false)}
                className="block px-3 py-2 text-sm text-indigo-950 hover:bg-indigo-950/5"
              >
                Download
              </a>
              {onDelete && (
                <button
                  type="button"
                  role="menuitem"
                  disabled={deleting}
                  onClick={() => {
                    setOpen(false);
                    onDelete();
                  }}
                  className="block w-full px-3 py-2 text-left text-sm text-rust hover:bg-rust/5 disabled:opacity-50"
                >
                  {deleting ? "Deleting…" : "Delete"}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
