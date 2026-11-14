/**
 * The only way application and presentation code writes to the console.
 * Never pass tokens, e-mails, names or forecast texts: only codes and technical identifiers.
 */
export abstract class Logger {
  abstract warn(message: string): void;
  abstract error(message: string): void;
}
