import { isAppError } from './app-error';

const MAX_LENGTH = 300;

/**
 * Patterns of data that must never reach a log, each with its replacement. The order matters: a
 * token that contains an e-mail-like part is removed as a token first.
 */
const REDACTIONS: readonly (readonly [RegExp, string])[] = [
  // A JWT (header.payload.signature, each part base64url) and an `Authorization` value.
  [/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, '[token]'],
  [/\b(Bearer|Basic)\s+[\w.~+/=-]+/gi, '$1 [token]'],
  [/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, '[email]'],
  // Any long opaque string (an access or refresh token, a key), but not a UUID: ids are technical.
  [
    /\b(?![0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b)[A-Za-z0-9_-]{32,}\b/gi,
    '[secret]',
  ],
  // Quoted text of some length: the title or description of a forecast, a name from a search.
  [/"[^"\n]{20,}"/g, '"[text]"'],
  [/'[^'\n]{20,}'/g, "'[text]'"],
];

/** Removes what must not be logged (tokens, e-mail addresses, long quoted texts) and caps the length. */
export function sanitizeForLog(text: string): string {
  let result = text.replace(/\s+/g, ' ').trim();
  for (const [pattern, replacement] of REDACTIONS) {
    result = result.replace(pattern, replacement);
  }
  return result.length > MAX_LENGTH ? `${result.slice(0, MAX_LENGTH)}…` : result;
}

/**
 * One safe line about an error: an `AppError` is described by its status, code and trace id only (it
 * carries nothing else by design); any other error by its class name and its sanitized message.
 * Stacks, causes and the values of properties are never included.
 */
export function describeErrorForLog(error: unknown): string {
  if (isAppError(error)) {
    const trace = error.traceId ? ` traceId=${sanitizeForLog(error.traceId)}` : '';
    return `AppError status=${error.status} code=${sanitizeForLog(error.code)}${trace}`;
  }
  if (error instanceof Error) {
    return `${sanitizeForLog(error.name)}: ${sanitizeForLog(error.message)}`;
  }
  return `Unexpected non-error value (${typeof error})`;
}
