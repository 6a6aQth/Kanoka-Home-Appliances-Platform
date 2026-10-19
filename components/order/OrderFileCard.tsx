export default function OrderFileCard({
  orderKey,
  kind,
  title,
  onDelete,
  deleting,
}: {
  orderKey: string;
  kind: "proof" | "collection";
  title: string;
  onDelete?: () => void;
  deleting?: boolean;
}) {
  const viewHref = `/api/orders/${orderKey}/file?kind=${kind}&disposition=inline`;
  const downloadHref = `/api/orders/${orderKey}/file?kind=${kind}&disposition=attachment`;
  return (
    <div>
      <p className="text-sm font-medium text-indigo-950">{title}</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={viewHref} alt={title} className="mt-2 max-h-64 w-full rounded-xl object-contain" />
      <div className="mt-2 flex flex-wrap gap-3 text-sm">
        <a href={viewHref} target="_blank" rel="noreferrer" className="text-gold-700 hover:text-gold-600">
          View
        </a>
        <a href={downloadHref} className="text-gold-700 hover:text-gold-600">
          Download
        </a>
        {onDelete && (
          <button type="button" disabled={deleting} onClick={onDelete} className="text-rust disabled:opacity-50">
            {deleting ? "Deleting…" : "Delete"}
          </button>
        )}
      </div>
    </div>
  );
}
