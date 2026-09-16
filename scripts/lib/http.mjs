const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * GET a URL as bytes with exponential backoff on 5xx/429 and network errors.
 * @returns {Promise<Uint8Array>}
 */
export async function fetchWithRetry(url, { retries = 6, baseDelayMs = 800, timeoutMs = 60_000 } = {}) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
      if (res.ok) return new Uint8Array(await res.arrayBuffer());
      if (res.status >= 500 || res.status === 429) {
        lastError = new Error(`HTTP ${res.status} for ${url}`);
      } else {
        throw new Error(`HTTP ${res.status} for ${url}`);
      }
    } catch (e) {
      if (e instanceof Error && /^HTTP 4/.test(e.message)) throw e;
      lastError = e;
    }
    if (attempt < retries) await sleep(baseDelayMs * 2 ** attempt + Math.random() * 200);
  }
  throw lastError ?? new Error(`failed to fetch ${url}`);
}

/** Runs `worker(item)` over `items` with at most `limit` in flight. */
export async function mapLimit(items, limit, worker) {
  const results = new Array(items.length);
  let next = 0;
  async function lane() {
    while (next < items.length) {
      const i = next++;
      results[i] = await worker(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, lane));
  return results;
}
