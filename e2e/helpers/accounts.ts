export const LEAD_EMAIL = 'lead@demo.local';
export const DEVELOPER_EMAIL = 'dev@demo.local';

/** The password of the demo users comes from the environment only; it is never written anywhere. */
export function password(): string {
  const value = process.env['E2E_PASSWORD'];
  if (!value) {
    throw new Error('Set E2E_PASSWORD (the password of the demo users).');
  }
  return value;
}
