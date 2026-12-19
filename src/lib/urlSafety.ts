/**
 * Security helpers for sanitizing dynamic URLs and CSV exports.
 */

export function sanitizeHref(raw?: string | null, fallback = ''): string {
  const value = (raw || '').trim();
  if (!value) return fallback;

  // Allow safe relative paths (reject protocol-relative URLs like //evil.com)
  if (value.startsWith('/') && !value.startsWith('//')) {
    return value;
  }

  // Allow explicit safe hash links
  if (value.startsWith('#')) {
    return value;
  }

  // Reject control characters / whitespace obfuscation before scheme checks
  const cleaned = value.replace(/[\u0000-\u001F\u007F\s]+/g, '');
  if (/^(https?:|mailto:|tel:)/i.test(cleaned)) {
    try {
      if (/^https?:/i.test(cleaned)) {
        const parsed = new URL(value);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
          return parsed.href;
        }
        return fallback;
      }
      return value;
    } catch {
      return fallback;
    }
  }

  return fallback;
}

export function isSafeHttpOrRelativeUrl(raw?: string | null): boolean {
  const value = (raw || '').trim();
  if (!value) return true;
  if (value.startsWith('/') && !value.startsWith('//')) return true;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function escapeCsvCell(value: unknown): string {
  const str = value == null ? '' : String(value);
  // Neutralize spreadsheet formula injection (=, +, -, @, tab, CR)
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${neutralized.replace(/"/g, '""')}"`;
}
