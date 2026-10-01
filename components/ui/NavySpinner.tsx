export default function NavySpinner({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <span
      className={`inline-block animate-spin rounded-full border-2 border-indigo-950/20 border-t-indigo-950 ${className}`}
      aria-hidden
    />
  );
}
