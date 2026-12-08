const PRIVATE_OR_LOOPBACK_PATTERNS = [
  /^localhost$/i,
  /^127\.\d+\.\d+\.\d+$/,
  /^0\.0\.0\.0$/,
  /^10\.\d+\.\d+\.\d+$/,
  /^192\.168\.\d+\.\d+$/,
  /^169\.254\.\d+\.\d+$/,
  /^172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+$/,
  /^\[?::1\]?$/,
  /^\[?(fc|fd|fe80)[0-9a-f:]*\]?$/i,
  /\.local$/i,
  /\.internal$/i,
];

const DANGEROUS_SCHEME_REGEX = /^(javascript|data|vbscript|file|blob):/i;
const SAFE_LOCAL_ASSET_REGEX = /^\/(assets|src\/assets)\/[a-zA-Z0-9_./-]+$/;
const SAFE_INTERNAL_ROUTE_REGEX = /^\/(?!\/)[^\s"'<>\\]*$/;
const VALID_EMAIL_REGEX = /^[^\s@<>()[\]\\,;:\"]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

const memoryCooldownMap = new Map<string, number>();

export function isPrivateOrLoopbackHost(hostname: string): boolean {
  const cleanHost = hostname.trim().toLowerCase();
  if (!cleanHost) return true;
  return PRIVATE_OR_LOOPBACK_PATTERNS.some((pattern) => pattern.test(cleanHost));
}

export function isSafeLocalAssetPath(url?: string | null): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > 500) return false;
  if (trimmed.includes('..') || trimmed.startsWith('//')) return false;
  return SAFE_LOCAL_ASSET_REGEX.test(trimmed);
}

export function isValidHttpsUrl(url?: string | null, maxLen = 4000): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > maxLen) return false;
  if (DANGEROUS_SCHEME_REGEX.test(trimmed)) return false;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    if (isPrivateOrLoopbackHost(parsed.hostname)) return false;
    return true;
  } catch {
    return false;
  }
}

export function isValidImageUrl(url?: string | null, maxLen = 4000): boolean {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  if (!trimmed || trimmed.length > maxLen) return false;
  if (DANGEROUS_SCHEME_REGEX.test(trimmed)) return false;
  if (isSafeLocalAssetPath(trimmed)) return true;
  return isValidHttpsUrl(trimmed, maxLen);
}

export function sanitizeImageUrl(url?: string | null, fallback = ''): string {
  if (!url || typeof url !== 'string') return fallback;
  const trimmed = url.trim();
  return isValidImageUrl(trimmed) ? trimmed : fallback;
}

export function sanitizeExternalUrl(url?: string | null, fallback = ''): string {
  if (!url || typeof url !== 'string') return fallback;
  const trimmed = url.trim();
  if (!trimmed || DANGEROUS_SCHEME_REGEX.test(trimmed)) return fallback;

  if (isValidHttpsUrl(trimmed, 2048)) {
    return trimmed;
  }

  // Upgrade http:// links from older admin entries only if host is valid & public
  if (/^http:\/\//i.test(trimmed)) {
    const upgraded = `https://${trimmed.slice(7)}`;
    if (isValidHttpsUrl(upgraded, 2048)) {
      return upgraded;
    }
  }

  return fallback;
}

export function sanitizeInternalOrExternalLink(url?: string | null, fallback = '/menu'): string {
  if (!url || typeof url !== 'string') return fallback;
  const trimmed = url.trim();
  if (!trimmed || DANGEROUS_SCHEME_REGEX.test(trimmed) || trimmed.length > 1000) {
    return fallback;
  }
  if (SAFE_INTERNAL_ROUTE_REGEX.test(trimmed)) {
    return trimmed;
  }
  return sanitizeExternalUrl(trimmed, fallback);
}

export function sanitizeGoogleMapsEmbedUrl(url?: string | null, fallback = ''): string {
  if (!url || typeof url !== 'string') return fallback;
  const trimmed = url.trim();
  if (!isValidHttpsUrl(trimmed, 1500)) return fallback;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    const isGoogleMapsHost =
      host === 'www.google.com' || host === 'google.com' || host === 'maps.google.com';
    if (!isGoogleMapsHost) return fallback;
    if (!parsed.pathname.startsWith('/maps')) return fallback;
    return trimmed;
  } catch {
    return fallback;
  }
}

export function isValidEmail(email?: string | null): boolean {
  if (!email || typeof email !== 'string') return false;
  const trimmed = email.trim();
  if (!trimmed || trimmed.length > 120) return false;
  return VALID_EMAIL_REGEX.test(trimmed);
}

export function isSafeRedirectPath(path?: string | null): boolean {
  if (!path || typeof path !== 'string') return false;
  const trimmed = path.trim();
  if (!trimmed || trimmed.length > 300) return false;
  return SAFE_INTERNAL_ROUTE_REGEX.test(trimmed);
}

export function sanitizeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const trimmedLeft = raw.replace(/^[\u0000-\u0020]+/, '');
  const needsFormulaGuard =
    /^[=+\-@\t\r\n]/.test(raw) || /^[=+\-@\t\r\n]/.test(trimmedLeft);
  const guarded = needsFormulaGuard ? `'${raw}` : raw;
  return `"${guarded.replace(/"/g, '""')}"`;
}

export function downloadCsvSafely(filename: string, headers: string[], rows: unknown[][]): void {
  const lines = [
    headers.map((h) => sanitizeCsvCell(h)).join(','),
    ...rows.map((row) => row.map((cell) => sanitizeCsvCell(cell)).join(',')),
  ];
  const csvContent = `\uFEFF${lines.join('\r\n')}`;
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', blobUrl);
  link.setAttribute('download', filename.replace(/[^a-zA-Z0-9._-]/g, '_'));
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(blobUrl), 1000);
}

export function getRemainingCooldownSeconds(actionKey: string, cooldownMs: number): number {
  const storageKey = `toc_cd_${actionKey}`;
  const now = Date.now();
  let lastTs = memoryCooldownMap.get(storageKey) || 0;

  try {
    const stored = sessionStorage.getItem(storageKey);
    if (stored) {
      const parsed = Number(stored);
      if (Number.isFinite(parsed)) {
        lastTs = Math.max(lastTs, parsed);
      }
    }
  } catch {
    // Ignore storage access errors in restricted contexts
  }

  const elapsed = now - lastTs;
  if (lastTs > 0 && elapsed < cooldownMs) {
    return Math.ceil((cooldownMs - elapsed) / 1000);
  }
  return 0;
}

export function markClientCooldown(actionKey: string): void {
  const storageKey = `toc_cd_${actionKey}`;
  const now = Date.now();
  memoryCooldownMap.set(storageKey, now);
  try {
    sessionStorage.setItem(storageKey, String(now));
  } catch {
    // Ignore storage access errors
  }
}
