/**
 * Finding elements the way a user (or a screen reader) does: by role and accessible name, not by
 * CSS classes of a component. A small subset of the ARIA rules, enough for this application.
 */
const ROLE_SELECTORS = {
  alert: '[role="alert"]',
  button: 'button, [role="button"]:not(button)',
  checkbox: 'input[type="checkbox"]:not([role="switch"])',
  combobox: '[role="combobox"]',
  dialog: '[role="dialog"], [role="alertdialog"]',
  heading: 'h1, h2, h3, h4, h5, h6',
  img: '[role="img"]',
  link: 'a[href]',
  listitem: 'li',
  menuitem: '[role="menuitem"], [role="menuitemradio"]',
  option: '[role="option"]',
  radio: 'input[type="radio"], [role="radio"]',
  row: 'tr',
  status: '[role="status"]',
  switch: '[role="switch"]',
  textbox: 'input:not([type="checkbox"]):not([type="radio"]):not([type="hidden"]), textarea',
  timer: '[role="timer"]',
} as const;

export type Role = keyof typeof ROLE_SELECTORS;
export type Matcher = string | RegExp;

const squash = (text: string): string => text.replace(/\s+/g, ' ').trim();

/** The text a user reads: without icons and without what is hidden from assistive technology. */
export function textOf(element: Element): string {
  const copy = element.cloneNode(true) as Element;
  copy.querySelectorAll('mat-icon, [aria-hidden="true"]').forEach((hidden) => hidden.remove());
  return squash(copy.textContent ?? '');
}

export function accessibleName(element: Element): string {
  const labelledBy = element.getAttribute('aria-labelledby');
  if (labelledBy !== null) {
    const text = labelledBy
      .split(/\s+/)
      .map((id) => element.ownerDocument.getElementById(id))
      .map((label) => (label === null ? '' : textOf(label)))
      .join(' ');
    if (squash(text) !== '') {
      return squash(text);
    }
  }
  const label = element.getAttribute('aria-label');
  if (label !== null && label !== '') {
    return squash(label);
  }
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    return squash([...(element.labels ?? [])].map(textOf).join(' '));
  }
  return textOf(element);
}

function matches(text: string, expected: Matcher): boolean {
  return typeof expected === 'string' ? text === expected : expected.test(text);
}

export function allByRole(root: ParentNode, role: Role, name?: Matcher): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(ROLE_SELECTORS[role])].filter(
    (element) => name === undefined || matches(accessibleName(element), name),
  );
}

export function queryByRole(root: ParentNode, role: Role, name?: Matcher): HTMLElement | null {
  const found = allByRole(root, role, name);
  if (found.length > 1) {
    throw new Error(`Found ${found.length} elements of role "${role}" named ${String(name)}.`);
  }
  return found[0] ?? null;
}

export function getByRole<T extends HTMLElement = HTMLElement>(
  root: ParentNode,
  role: Role,
  name?: Matcher,
): T {
  const found = queryByRole(root, role, name);
  if (found === null) {
    const names = allByRole(root, role).map(accessibleName);
    throw new Error(
      `No element of role "${role}" named ${String(name)}. Present: ${JSON.stringify(names)}`,
    );
  }
  return found as T;
}

/** Types into a field the way the browser reports it. */
export function typeInto(field: HTMLElement, value: string): void {
  if (!(field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement)) {
    throw new Error('Not a text field.');
  }
  field.value = value;
  field.dispatchEvent(new Event('input', { bubbles: true }));
}
