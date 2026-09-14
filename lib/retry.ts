function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableHttp(status: number) {
  return status === 429 || status >= 500;
}

/**
 * Simple retry/backoff for outbound HTTP (SDD Resilience — not a circuit breaker).
 */
export async function withBackoff<T>(
  fn: () => Promise<T>,
  opts: { attempts?: number; baseMs?: number } = {}
): Promise<T> {
  const attempts = opts.attempts ?? 3;
  const baseMs = opts.baseMs ?? 400;
  let last: unknown;

  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (err) {
      last = err;
      const status = err instanceof PaychanguHttpError ? err.status : 0;
      const retryable = !(err instanceof PaychanguHttpError) || isRetryableHttp(status);
      if (!retryable || i === attempts - 1) throw err;
      await sleep(baseMs * 2 ** i);
    }
  }

  throw last;
}

export class PaychanguHttpError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body?: string
  ) {
    super(message);
    this.name = "PaychanguHttpError";
  }
}
