"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";

export function PillSelect({
  id,
  value,
  onChange,
  options,
  ariaLabel,
  fullWidth = false,
  disabled = false,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  ariaLabel: string;
  /** Field width follows its parent, and the menu stays inside that width. */
  fullWidth?: boolean;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const selected = options.find((option) => option.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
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
    <div ref={rootRef} className={fullWidth ? "relative w-full" : "relative"}>
      <button
        id={id}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => {
          if (!disabled) setOpen((current) => !current);
        }}
        className={
          fullWidth
            ? "flex w-full items-center justify-between gap-2 rounded-lg border border-indigo-950/15 bg-ivory px-3 py-2.5 text-left text-sm text-indigo-950 outline-none focus:border-gold-500 disabled:opacity-60"
            : "inline-flex items-center gap-1.5 rounded-full border border-indigo-950/15 bg-white py-2 pl-4 pr-3 text-sm text-indigo-950 outline-none focus:border-gold-500 disabled:opacity-60"
        }
      >
        <span className={fullWidth ? "min-w-0 truncate" : undefined}>{selected?.label}</span>
        <ChevronDown className="h-4 w-4 shrink-0 text-indigo-950/55" strokeWidth={2.25} />
      </button>
      {open && (
        <ul
          role="listbox"
          aria-label={ariaLabel}
          className={`absolute left-0 z-40 mt-2 max-h-64 overflow-auto rounded-2xl border border-indigo-950/10 bg-white py-1 shadow-lg ${
            fullWidth ? "w-full" : "min-w-full"
          }`}
        >
          {options.map((option) => (
            <li key={option.value}>
              <button
                type="button"
                role="option"
                aria-selected={option.value === value}
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
                className={`block w-full px-4 py-2 text-left text-sm hover:bg-ivory ${
                  fullWidth ? "whitespace-normal" : "whitespace-nowrap"
                } ${option.value === value ? "text-indigo-950" : "text-indigo-950/70"}`}
              >
                {option.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
