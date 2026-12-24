import { ComponentType, lazy, LazyExoticComponent } from 'react';

const RELOAD_STORAGE_KEY = 'tea_oclock_chunk_reload_at';
const RELOAD_COOLDOWN_MS = 10_000;

export function isDynamicImportError(error: unknown): boolean {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
      ? error
      : String(error || '');
  const lower = message.toLowerCase();
  return (
    lower.includes('failed to fetch dynamically imported module') ||
    lower.includes('importing a module script failed') ||
    lower.includes('error loading dynamically imported module') ||
    lower.includes('chunkloaderror') ||
    lower.includes('loading chunk') ||
    lower.includes('unable to preload css')
  );
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function tryAutoReloadOnce(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = window.sessionStorage.getItem(RELOAD_STORAGE_KEY);
    const lastReloadAt = raw ? Number(raw) : 0;
    const now = Date.now();
    if (!Number.isFinite(lastReloadAt) || now - lastReloadAt > RELOAD_COOLDOWN_MS) {
      window.sessionStorage.setItem(RELOAD_STORAGE_KEY, String(now));
      window.location.reload();
      return true;
    }
  } catch {
    // Ignore sessionStorage access issues
  }
  return false;
}

/**
 * Wraps React.lazy with automatic retries on transient Vite/network chunk fetch failures
 * and a single guarded reload fallback if module hashes changed after a restart/deploy.
 */
export function lazyWithRetry<T extends ComponentType<any>>(
  importer: () => Promise<{ default: T }>
): LazyExoticComponent<T> {
  return lazy(async () => {
    const delays = [250, 700];
    let lastError: unknown;

    for (let attempt = 0; attempt <= delays.length; attempt += 1) {
      try {
        const mod = await importer();
        if (typeof window !== 'undefined') {
          try {
            window.sessionStorage.removeItem(RELOAD_STORAGE_KEY);
          } catch {
            // ignore
          }
        }
        return mod;
      } catch (err) {
        lastError = err;
        if (!isDynamicImportError(err) || attempt === delays.length) {
          break;
        }
        await wait(delays[attempt]);
      }
    }

    if (isDynamicImportError(lastError) && tryAutoReloadOnce()) {
      // Hold Suspense open briefly while browser executes full page reload
      return new Promise<{ default: T }>(() => {});
    }

    throw lastError;
  });
}
