"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { FileUpload } from "@/components/ui/file-upload";
import { GlowingEffect } from "@/components/ui/glowing-effect";
import { OrganicButton } from "@/components/ui/organic-button";
import { GooeyInput } from "@/components/ui/gooey-input";
import { Button as StatefulButton } from "@/components/ui/stateful-button";
import { Plus } from "lucide-react";
import { ConfirmDialog } from "@/components/dashboard/RowActions";
import BrandLoader from "@/components/ui/BrandLoader";

type CatalogueTypeRow = { id: string; name: string; slug: string };
type CategoryRow = { id: string; name: string; slug: string; typeId: string; typeName: string };
type BrandRow = {
  id: string;
  name: string;
  logoUrl: string | null;
  types: { id: string; name: string; slug: string }[];
};
type DialogState =
  | { kind: "type"; mode: "create" }
  | { kind: "brand"; mode: "create" }
  | { kind: "brand"; mode: "edit"; brand: BrandRow }
  | { kind: "category"; mode: "create" }
  | { kind: "category"; mode: "edit"; category: CategoryRow };

const fieldClass =
  "w-full rounded-full border border-indigo-950/10 bg-ivory px-4 py-2.5 text-sm text-indigo-950 outline-none transition placeholder:text-indigo-950/30 focus:border-gold-500";

export default function DashboardCategoriesPage() {
  const [rows, setRows] = useState<CategoryRow[]>([]);
  const [brands, setBrands] = useState<BrandRow[]>([]);
  const [types, setTypes] = useState<CatalogueTypeRow[]>([]);
  const [brandQuery, setBrandQuery] = useState("");
  const [categoryQuery, setCategoryQuery] = useState("");
  const [typeQuery, setTypeQuery] = useState("");
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [draftName, setDraftName] = useState("");
  const [draftSlug, setDraftSlug] = useState("");
  const [draftTypeId, setDraftTypeId] = useState("");
  const [draftTypeIds, setDraftTypeIds] = useState<string[]>([]);
  const [brandFiles, setBrandFiles] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);
  savingRef.current = saving;
  const [error, setError] = useState<string | null>(null);
  const [typesLoading, setTypesLoading] = useState(true);
  const [brandsLoading, setBrandsLoading] = useState(true);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [pendingDelete, setPendingDelete] = useState<{ kind: "brand" | "category"; id: string; name: string } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/categories");
    const body = (await res.json().catch(() => null)) as CategoryRow[] | { error?: string } | null;
    if (!res.ok || !Array.isArray(body)) {
      throw new Error(!Array.isArray(body) ? body?.error ?? "Could not load categories" : "Could not load categories");
    }
    setRows(body);
  }, []);

  const loadTypes = useCallback(async () => {
    const res = await fetch("/api/catalogue-types");
    const body = (await res.json().catch(() => null)) as CatalogueTypeRow[] | { error?: string } | null;
    if (!res.ok || !Array.isArray(body)) {
      throw new Error(!Array.isArray(body) ? body?.error ?? "Could not load types" : "Could not load types");
    }
    setTypes(body);
  }, []);

  const defaultTypeId = useCallback(
    (current?: string) => current || types.find((type) => type.slug === "home_appliance")?.id || types[0]?.id || "",
    [types]
  );

  const loadBrands = useCallback(async () => {
    const res = await fetch("/api/brands");
    const body = (await res.json().catch(() => null)) as BrandRow[] | { error?: string } | null;
    if (!res.ok || !Array.isArray(body)) {
      throw new Error(!Array.isArray(body) ? body?.error ?? "Could not load brands" : "Could not load brands");
    }
    setBrands(body);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const run = (task: () => Promise<void>, done: () => void) => {
      task()
        .catch((err: unknown) => {
          if (!cancelled) setError(err instanceof Error ? err.message : "Could not load organisation");
        })
        .finally(() => {
          if (!cancelled) done();
        });
    };
    run(loadTypes, () => setTypesLoading(false));
    run(loadBrands, () => setBrandsLoading(false));
    run(load, () => setCategoriesLoading(false));
    return () => {
      cancelled = true;
    };
  }, [load, loadBrands, loadTypes]);

  const openTypeDialog = () => {
    setError(null);
    setDraftName("");
    setDraftSlug("");
    setDialog({ kind: "type", mode: "create" });
  };

  const openBrandDialog = (brand?: BrandRow) => {
    setError(null);
    setDraftName(brand?.name ?? "");
    setDraftTypeIds(brand?.types.map((type) => type.id) ?? [defaultTypeId()].filter(Boolean));
    setBrandFiles([]);
    setDialog(brand ? { kind: "brand", mode: "edit", brand } : { kind: "brand", mode: "create" });
  };

  const openCategoryDialog = (category?: CategoryRow) => {
    setError(null);
    setDraftName(category?.name ?? "");
    setDraftTypeId(defaultTypeId(category?.typeId));
    setDialog(category ? { kind: "category", mode: "edit", category } : { kind: "category", mode: "create" });
  };

  const closeDialog = useCallback(() => {
    if (savingRef.current) return;
    setDialog(null);
    setDraftName("");
    setDraftSlug("");
    setDraftTypeId("");
    setDraftTypeIds([]);
    setBrandFiles([]);
  }, []);

  const uploadLogo = async (file: File) => {
    const data = new FormData();
    data.set("file", file);
    data.set("purpose", "brand");
    const res = await fetch("/api/upload", { method: "POST", body: data });
    const body = (await res.json().catch(() => null)) as { url?: string; error?: string } | null;
    if (!res.ok || !body?.url) throw new Error(body?.error ?? "Could not upload logo");
    return body.url;
  };

  const savedKind = useRef<"brand" | "category" | "type" | null>(null);

  const saveType = async () => {
    if (!dialog || dialog.kind !== "type") throw new Error("Could not save type");
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/catalogue-types", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: draftName, slug: draftSlug }),
      });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) throw new Error(body?.error ?? "Could not save type");
      savedKind.current = "type";
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not save type";
      setError(message);
      throw err instanceof Error ? err : new Error(message);
    } finally {
      setSaving(false);
    }
  };

  const saveBrand = async () => {
    if (!dialog || dialog.kind !== "brand") throw new Error("Could not save brand");
    setSaving(true);
    setError(null);
    try {
      if (draftTypeIds.length === 0) throw new Error("Choose at least one type");
      const payload: { name: string; logoUrl?: string; typeIds: string[] } = { name: draftName, typeIds: draftTypeIds };
      if (brandFiles[0]) payload.logoUrl = await uploadLogo(brandFiles[0]);
      const editing = dialog.mode === "edit";
      const res = await fetch(editing ? `/api/brands/${dialog.brand.id}` : "/api/brands", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) throw new Error(body?.error ?? "Could not save brand");
      savedKind.current = "brand";
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not save brand";
      setError(message);
      throw err instanceof Error ? err : new Error(message);
    } finally {
      setSaving(false);
    }
  };

  const saveCategory = async () => {
    if (!dialog || dialog.kind !== "category") throw new Error("Could not save category");
    setSaving(true);
    setError(null);
    try {
      const editing = dialog.mode === "edit";
      const res = await fetch(editing ? `/api/categories/${dialog.category.id}` : "/api/categories", {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: draftName, typeId: draftTypeId }),
      });
      const body = (await res.json().catch(() => null)) as { error?: string } | null;
      if (!res.ok) throw new Error(body?.error ?? "Could not save category");
      savedKind.current = "category";
    } catch (err) {
      const message = err instanceof Error ? err.message : "Could not save category";
      setError(message);
      throw err instanceof Error ? err : new Error(message);
    } finally {
      setSaving(false);
    }
  };

  const removeBrand = async (id: string) => {
    const res = await fetch(`/api/brands/${id}`, { method: "DELETE" });
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    if (!res.ok) throw new Error(body?.error ?? "Could not delete brand");
    await loadBrands();
  };

  const removeCategory = async (id: string) => {
    const res = await fetch(`/api/categories/${id}`, { method: "DELETE" });
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    if (!res.ok) throw new Error(body?.error ?? "Could not delete category");
    await load();
  };

  const confirmDelete = async () => {
    if (!pendingDelete) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      if (pendingDelete.kind === "brand") await removeBrand(pendingDelete.id);
      else await removeCategory(pendingDelete.id);
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : "Could not delete");
      throw err;
    } finally {
      setDeleting(false);
    }
  };

  const visibleTypes = types.filter((type) =>
    type.name.toLowerCase().includes(typeQuery.trim().toLowerCase())
  );
  const visibleBrands = brands.filter((brand) =>
    brand.name.toLowerCase().includes(brandQuery.trim().toLowerCase())
  );
  const visibleCategories = rows.filter((category) =>
    category.name.toLowerCase().includes(categoryQuery.trim().toLowerCase())
  );

  return (
    <div className="px-4 py-8 sm:px-8 sm:py-12">
      <h1 className="font-display text-4xl tracking-tight text-indigo-950">Types, categories & brands</h1>
      {error && !dialog && <p className="mt-6 text-sm text-rust">{error}</p>}

      <section className="mt-8 overflow-hidden rounded-3xl border border-indigo-950/10 bg-white">
        <SectionToolbar
          title="Types"
          search={
            <GooeyInput
              placeholder="Search..."
              value={typeQuery}
              onValueChange={setTypeQuery}
              tone="light"
            />
          }
          action={
            <OrganicButton
              label="Add type"
              size="sm"
              icon={<Plus className="organic-icon" />}
              onClick={openTypeDialog}
            />
          }
        />
        <PillGrid
          loading={typesLoading}
          count={visibleTypes.length}
          empty="No types yet."
          noMatch={types.length > 0 && visibleTypes.length === 0}
          noMatchCopy="No type matches that search."
        >
          {visibleTypes.map((type) => (
            <GlowPill key={type.id}>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ivory font-display text-[0.7rem] text-gold-700">
                {type.name.slice(0, 1)}
              </span>
              <span className="min-w-0 flex-1 truncate text-sm text-indigo-950">{type.name}</span>
            </GlowPill>
          ))}
        </PillGrid>
      </section>

      <section className="mt-8 overflow-hidden rounded-3xl border border-indigo-950/10 bg-white">
        <SectionToolbar
          title="Brands"
          search={
            <GooeyInput
              placeholder="Search..."
              value={brandQuery}
              onValueChange={setBrandQuery}
              tone="light"
            />
          }
          action={
            <OrganicButton
              label="Add brand"
              size="sm"
              icon={<Plus className="organic-icon" />}
              onClick={() => openBrandDialog()}
            />
          }
        />
        <PillGrid
          loading={brandsLoading}
          count={visibleBrands.length}
          empty="No brands yet."
          noMatch={brands.length > 0 && visibleBrands.length === 0}
          noMatchCopy="No brand matches that search."
        >
          {visibleBrands.map((brand) => (
            <GlowPill key={brand.id}>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full bg-ivory">
                {brand.logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={brand.logoUrl} alt="" className="h-4 w-4 object-contain" />
                ) : (
                  <span className="font-display text-[0.7rem] text-gold-700">{brand.name.slice(0, 1)}</span>
                )}
              </span>
              <span className="min-w-0 flex-1 truncate text-sm text-indigo-950">
                {brand.name}
                <span className="text-indigo-950/40"> · {brand.types.map((type) => type.name).join(", ") || "No type"}</span>
              </span>
              <PillActions
                label={brand.name}
                onEdit={() => openBrandDialog(brand)}
                onDelete={() => {
                  setDeleteError(null);
                  setPendingDelete({ kind: "brand", id: brand.id, name: brand.name });
                }}
              />
            </GlowPill>
          ))}
        </PillGrid>
      </section>

      <section className="mt-8 overflow-hidden rounded-3xl border border-indigo-950/10 bg-white">
        <SectionToolbar
          title="Categories"
          search={
            <GooeyInput
              placeholder="Search..."
              value={categoryQuery}
              onValueChange={setCategoryQuery}
              tone="light"
            />
          }
          action={
            <OrganicButton
              label="Add category"
              size="sm"
              icon={<Plus className="organic-icon" />}
              onClick={() => openCategoryDialog()}
            />
          }
        />
        <PillGrid
          loading={categoriesLoading}
          count={visibleCategories.length}
          empty="No categories yet."
          noMatch={rows.length > 0 && visibleCategories.length === 0}
          noMatchCopy="No category matches that search."
        >
          {visibleCategories.map((category) => (
            <GlowPill key={category.id}>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-ivory font-display text-[0.7rem] text-gold-700">
                {category.name.slice(0, 1)}
              </span>
              <span className="min-w-0 flex-1 truncate text-sm text-indigo-950">
                {category.name}
                <span className="text-indigo-950/40"> · {category.typeName}</span>
              </span>
              <PillActions
                label={category.name}
                onEdit={() => openCategoryDialog(category)}
                onDelete={() => {
                  setDeleteError(null);
                  setPendingDelete({ kind: "category", id: category.id, name: category.name });
                }}
              />
            </GlowPill>
          ))}
        </PillGrid>
      </section>

      {pendingDelete && (
        <ConfirmDialog
          title={pendingDelete.kind === "category" ? "Delete this category?" : "Delete this brand?"}
          body={
            pendingDelete.kind === "category"
              ? `${pendingDelete.name} can only be deleted when no products still use it.`
              : `${pendingDelete.name} can only be deleted when no products still use it.`
          }
          confirmLabel={pendingDelete.kind === "category" ? "Delete category" : "Delete brand"}
          pending={deleting}
          error={deleteError}
          onConfirm={() => confirmDelete()}
          onClose={() => {
            if (!deleting) setPendingDelete(null);
          }}
        />
      )}

      {dialog && (
        <EditorDialog
          title={
            dialog.kind === "type"
              ? "New type"
              : dialog.kind === "brand"
                ? dialog.mode === "edit"
                  ? "Edit brand"
                  : "New brand"
                : dialog.mode === "edit"
                  ? "Edit category"
                  : "New category"
          }
          onClose={closeDialog}
        >
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
            }}
          >
            <input
              className={fieldClass}
              placeholder={dialog.kind === "brand" ? "Brand name" : dialog.kind === "type" ? "Type name" : "Category name"}
              aria-label={dialog.kind === "brand" ? "Brand name" : dialog.kind === "type" ? "Type name" : "Category name"}
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              autoFocus
            />
            {dialog.kind === "type" && (
              <input
                className={fieldClass}
                placeholder="Slug (optional)"
                aria-label="Type slug"
                value={draftSlug}
                onChange={(e) => setDraftSlug(e.target.value)}
              />
            )}
            {dialog.kind === "category" && (
              <label className="block text-[0.7rem] font-medium uppercase tracking-[0.14em] text-gold-700">
                Type
                <select className={`${fieldClass} mt-1.5`} value={draftTypeId} onChange={(e) => setDraftTypeId(e.target.value)}>
                  <option value="">Select a type</option>
                  {types.map((type) => (
                    <option key={type.id} value={type.id}>
                      {type.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {dialog.kind === "brand" && (
              <fieldset>
                <legend className="text-[0.7rem] font-medium uppercase tracking-[0.14em] text-gold-700">Types</legend>
                <div className="mt-2 space-y-2">
                  {types.map((type) => (
                    <label key={type.id} className="flex items-center gap-2 text-sm text-indigo-950">
                      <input
                        type="checkbox"
                        checked={draftTypeIds.includes(type.id)}
                        onChange={() => {
                          setDraftTypeIds((current) =>
                            current.includes(type.id) ? current.filter((id) => id !== type.id) : [...current, type.id]
                          );
                        }}
                      />
                      {type.name}
                    </label>
                  ))}
                </div>
                <p className="mt-2 text-xs text-indigo-950/45">A brand can belong to more than one type.</p>
              </fieldset>
            )}
            {dialog.kind === "brand" && (
              <div className="space-y-3">
                {dialog.mode === "edit" && dialog.brand.logoUrl && (
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full bg-ivory">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={dialog.brand.logoUrl} alt="" className="h-6 w-6 object-contain" />
                    </span>
                    <p className="text-xs text-indigo-950/45">Current logo. Add a file below to replace it.</p>
                  </div>
                )}
                <div className="max-w-xs overflow-hidden rounded-2xl border border-dashed border-indigo-950/15 bg-ivory">
                  <FileUpload key={`${dialog.mode}-${dialog.mode === "edit" ? dialog.brand.id : "new"}`} maxFiles={1} allowSvg onChange={setBrandFiles} />
                </div>
              </div>
            )}
            {error && <p className="text-sm text-rust">{error}</p>}
            <div className="flex items-center justify-center gap-4 pt-1">
              <StatefulButton
                type="submit"
                className="bg-indigo-950 px-5 py-2.5 text-sm tracking-wide text-ivory hover:bg-indigo-900"
                onClick={async () => {
                  if (dialog.kind === "brand") await saveBrand();
                  else if (dialog.kind === "type") await saveType();
                  else await saveCategory();
                }}
                onComplete={() => {
                  window.setTimeout(() => {
                    const kind = savedKind.current;
                    setDialog(null);
                    setDraftName("");
                    setDraftSlug("");
                    setDraftTypeId("");
                    setDraftTypeIds([]);
                    setBrandFiles([]);
                    if (kind === "brand") void loadBrands();
                    else if (kind === "type") void loadTypes();
                    else void load();
                  }, 600);
                }}
              >
                Save
              </StatefulButton>
              <button type="button" onClick={closeDialog} className="text-sm text-indigo-950/45" disabled={saving}>
                Cancel
              </button>
            </div>
          </form>
        </EditorDialog>
      )}
    </div>
  );
}

function GlowPill({ children }: { children: ReactNode }) {
  return (
    <li className="list-none min-w-0">
      <div className="relative h-full rounded-2xl p-px">
        <GlowingEffect
          blur={2}
          inactiveZone={0.01}
          proximity={48}
          spread={32}
          variant="navy"
          glow
          disabled={false}
          movementDuration={5}
          borderWidth={1}
        />
        <div className="relative z-[1] flex min-w-0 items-center gap-2 rounded-[14px] border border-indigo-950/10 bg-white px-2.5 py-2">
          {children}
        </div>
      </div>
    </li>
  );
}

function SectionToolbar({ title, search, action }: { title: string; search: ReactNode; action: ReactNode }) {
  return (
    <div className="grid grid-cols-[1fr_auto] items-center gap-3 border-b border-indigo-950/10 px-6 py-5 sm:grid-cols-[1fr_auto_auto] sm:px-8">
      <h2 className="font-display text-2xl text-indigo-950">{title}</h2>
      <div className="col-span-2 col-start-1 row-start-2 sm:col-span-1 sm:col-start-2 sm:row-start-1">{search}</div>
      <div className="col-start-2 row-start-1 justify-self-end sm:col-start-3">{action}</div>
    </div>
  );
}

function PillGrid({
  loading,
  count,
  empty,
  noMatch,
  noMatchCopy,
  children,
}: {
  loading: boolean;
  count: number;
  empty: string;
  noMatch: boolean;
  noMatchCopy: string;
  children: ReactNode;
}) {
  if (loading) {
    return (
      <div className="px-6 py-8 sm:px-8">
        <BrandLoader compact label="Loading" />
      </div>
    );
  }

  return (
    <div className="max-h-72 overflow-y-auto px-6 py-4 sm:px-8">
      {count === 0 && !noMatch && <p className="py-8 text-sm text-indigo-950/45">{empty}</p>}
      {noMatch && <p className="py-8 text-sm text-indigo-950/45">{noMatchCopy}</p>}
      <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">{children}</ul>
    </div>
  );
}

function PillActions({ label, onEdit, onDelete }: { label: string; onEdit: () => void; onDelete: () => void }) {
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
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-indigo-950/45 hover:bg-ivory hover:text-indigo-950"
      >
        <span className="flex flex-col items-center gap-[3px]" aria-hidden>
          <span className="h-[3px] w-[3px] rounded-full bg-current" />
          <span className="h-[3px] w-[3px] rounded-full bg-current" />
          <span className="h-[3px] w-[3px] rounded-full bg-current" />
        </span>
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
              Edit
            </button>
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

function EditorDialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = previous;
    };
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
      <button type="button" aria-label="Close dialog" className="absolute inset-0 bg-indigo-950/40" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative max-h-[85vh] w-full max-w-md overflow-y-auto rounded-3xl border border-indigo-950/10 bg-white p-6 shadow-xl"
      >
        <h3 className="font-display text-2xl text-indigo-950">{title}</h3>
        <div className="mt-5">{children}</div>
      </div>
    </div>,
    document.body
  );
}
