"use client";

import { X } from "lucide-react";

export function DialogClose({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Close"
      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-rust hover:bg-rust/10"
    >
      <X className="h-5 w-5" strokeWidth={2.5} />
    </button>
  );
}
