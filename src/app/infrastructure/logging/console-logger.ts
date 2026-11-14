import { Injectable } from '@angular/core';
import { Logger } from '../../application/common/logger.port';
import { sanitizeForLog } from '../../domain/common/log-sanitizer';

/**
 * The single place in `src` allowed to use `console.warn` / `console.error` (see the ESLint config:
 * `no-console` is an error everywhere else, with no exceptions). Whatever it is given is sanitized
 * once more on the way out (tokens, e-mail addresses and long quoted texts are removed): callers are
 * asked to pass only codes and technical identifiers, and this is the safety net for the day one
 * of them does not.
 */
@Injectable()
export class ConsoleLogger extends Logger {
  override warn(message: string): void {
    console.warn(sanitizeForLog(message));
  }

  override error(message: string): void {
    console.error(sanitizeForLog(message));
  }
}
