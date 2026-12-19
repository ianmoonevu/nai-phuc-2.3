/**
 * Lightweight client-side anti-spam guard: honeypot + per-form submission cooldown.
 * Note: Server-side RLS policies remain the authoritative security boundary.
 */

export interface FormGuardResult {
  allowed: boolean;
  silentDrop?: boolean;
  message?: string;
}

const STORAGE_PREFIX = 'hoki_form_last_submit_';

export function checkFormGuard(
  formKey: string,
  honeypotValue: string,
  cooldownMs: number = 15000,
  now: number = Date.now()
): FormGuardResult {
  if (honeypotValue && honeypotValue.trim().length > 0) {
    return { allowed: false, silentDrop: true };
  }

  try {
    if (typeof sessionStorage !== 'undefined') {
      const raw = sessionStorage.getItem(`${STORAGE_PREFIX}${formKey}`);
      if (raw) {
        const last = Number(raw);
        if (Number.isFinite(last) && now - last < cooldownMs) {
          const waitSec = Math.max(1, Math.ceil((cooldownMs - (now - last)) / 1000));
          return {
            allowed: false,
            message: `Please wait ${waitSec} seconds before submitting another request.`
          };
        }
      }
    }
  } catch {
    // sessionStorage may be disabled in private mode; allow submission
  }

  return { allowed: true };
}

export function recordFormSubmit(formKey: string, now: number = Date.now()): void {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(`${STORAGE_PREFIX}${formKey}`, String(now));
    }
  } catch {
    // ignore storage errors
  }
}
