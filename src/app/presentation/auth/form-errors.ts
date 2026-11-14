import { AbstractControl, FormGroup } from '@angular/forms';
import { FieldErrors } from '../../domain/common/app-error';

/** Key under which server-side field error codes are kept in `control.errors`. */
const SERVER = 'server';

function put(control: AbstractControl, codes: readonly string[]): void {
  control.setErrors({ [SERVER]: codes });
  control.markAsTouched();
}

/** Field error codes (`fieldErrors.<code>`) currently shown for a control. */
export function fieldCodes(control: AbstractControl | null): readonly string[] {
  const codes: unknown = control?.errors?.[SERVER];
  return Array.isArray(codes) ? (codes as string[]) : [];
}

/**
 * Puts the server's field errors on the matching controls.
 * @returns whether at least one control received an error (otherwise the caller shows a general text).
 */
export function applyFieldErrors(form: FormGroup, fieldErrors: FieldErrors): boolean {
  let matched = false;
  for (const [field, codes] of Object.entries(fieldErrors)) {
    const control = form.get(field);
    if (control !== null && codes.length > 0) {
      put(control, codes);
      matched = true;
    }
  }
  return matched;
}

/**
 * Empty required fields are not worth a request (the auth endpoints are rate limited): they get
 * the same `required` code the server would answer with.
 * @returns whether anything was missing.
 */
export function markMissing(form: FormGroup, fields: readonly string[]): boolean {
  let missing = false;
  for (const field of fields) {
    const control = form.get(field);
    if (control !== null && String(control.value ?? '').trim().length === 0) {
      put(control, ['required']);
      missing = true;
    }
  }
  return missing;
}
