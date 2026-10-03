export function pgErrorCode(err: unknown): string | undefined {
  let current: unknown = err;
  for (let i = 0; i < 6; i += 1) {
    if (!current || typeof current !== "object") return undefined;
    const rec = current as { code?: unknown; cause?: unknown };
    if (typeof rec.code === "string" && /^\d{5}$/.test(rec.code)) return rec.code;
    current = rec.cause;
  }
  return undefined;
}

export function isUniqueViolation(err: unknown): boolean {
  return pgErrorCode(err) === "23505";
}

export function isForeignKeyViolation(err: unknown): boolean {
  const code = pgErrorCode(err);
  // 23503 is a foreign-key violation. 23001 is the same refusal when the
  // constraint is ON DELETE RESTRICT, which is what the catalogue uses.
  return code === "23503" || code === "23001";
}
