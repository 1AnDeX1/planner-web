const BACKSLASH = String.fromCharCode(92);

/**
 * Accepts a `returnUrl` only when it is an internal path, which prevents open redirects.
 * It must start with a single `/`; `//host`, `/\host`, absolute URLs (`https:`, `javascript:`),
 * backslashes and control characters are refused.
 * @returns the path to navigate to, or `null` when the value must not be used.
 */
export function sanitizeReturnUrl(value: string | null | undefined): string | null {
  if (typeof value !== 'string' || value.length === 0 || value.length > 2000) {
    return null;
  }
  if (!value.startsWith('/') || value.startsWith('//')) {
    return null;
  }
  for (const char of value) {
    const code = char.charCodeAt(0);
    if (char === BACKSLASH || code < 0x20 || code === 0x7f) {
      return null;
    }
  }
  return value;
}
