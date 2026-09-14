/** Safe client-facing copy for DB/driver failures (never leak SQL). */
export function publicDbError(err: unknown, fallback: string): { message: string; status: number } {
  const raw = err instanceof Error ? err.message : "";
  if (raw.includes("DATABASE_URL")) {
    return { message: raw, status: 503 };
  }
  if (raw.includes("image_url") || (raw.includes("column") && raw.includes("does not exist"))) {
    return {
      message: "Database is missing a recent migration. Run pnpm db:migrate, then reload.",
      status: 503,
    };
  }
  if (raw.startsWith("Failed query:")) {
    return { message: fallback, status: 500 };
  }
  return { message: raw || fallback, status: 500 };
}
