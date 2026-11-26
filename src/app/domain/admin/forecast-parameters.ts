import { TextMode } from '../forecasts/forecast';

/** Every parameter is a number (the server refuses `null`). */
export type ParameterValue = number;

/** The numeric parameters of a project as a flat map: `nMin`, `alphaText`, ..., `seed`. */
export type ParameterValues = Readonly<Record<string, ParameterValue>>;

/**
 * The limits `PATCH` enforces for one parameter (`GET .../forecast-parameters`, `bounds`). `min`
 * and `max` are the ends of the interval; `…Exclusive` says the end itself is refused.
 * `mustBeLessThan` names another parameter the value must stay below. These are hints only: the
 * server decides (`out_of_range`, `must_be_less_than_high`, `must_sum_to_one`), and saving is never
 * blocked on the client because of them.
 */
export interface ParameterBounds {
  readonly min: number;
  readonly max: number;
  readonly minExclusive: boolean;
  readonly maxExclusive: boolean;
  readonly mustBeLessThan: string | null;
}

export type ParameterBoundsMap = Readonly<Record<string, ParameterBounds>>;

/** How far the build of the concept index has got (only the mode `claude` has one). */
export interface TextIndex {
  readonly mode: string;
  readonly extracted: number;
  readonly eligible: number;
}

/** What `GET /projects/{id}/forecast-parameters` answers. */
export interface ForecastParameterSettings {
  readonly engine: string;
  readonly values: ParameterValues;
  readonly defaults: ParameterValues;
  readonly bounds: ParameterBoundsMap;
  readonly textMode: TextMode;
  readonly defaultTextMode: TextMode;
  /** `claude` is there only when the server has a key for the concept service. */
  readonly availableTextModes: readonly TextMode[];
  readonly textIndex: TextIndex;
}

/** What a save answers: every numeric parameter and the text mode. */
export interface SavedParameters {
  readonly values: ParameterValues;
  readonly textMode: TextMode;
}

/** The part of a partial update: changed numbers, and the text mode when it changed. */
export interface ParameterChanges {
  readonly values: ParameterValues;
  readonly textMode: TextMode | null;
}

/** The weights of the three blocks of similarity; the page shows their sum next to them. */
export const WEIGHT_KEYS: readonly string[] = ['alphaText', 'alphaLabels', 'alphaArea'];

/** The parameters most teams touch: the weights, the limits of a forecast, the thresholds. */
export const MAIN_PARAMETERS: readonly string[] = [
  'alphaText',
  'alphaLabels',
  'alphaArea',
  'nMin',
  'sMin',
  'wMax',
  'analogsShown',
  'riskMediumFrom',
  'riskHighFrom',
  'trustHighN',
  'trustHighRatio',
  'trustMediumN',
  'trustMediumRatio',
];

/** The technical ones, folded away by default. */
export const ADVANCED_PARAMETERS: readonly string[] = ['epsBorder', 'nCl', 'seed', 'kMinGroup'];

export type ParameterGroup = 'main' | 'advanced';

/** A key the interface does not know goes to the technical group. */
export function groupOf(key: string): ParameterGroup {
  return MAIN_PARAMETERS.includes(key) ? 'main' : 'advanced';
}

/** The order the parameters are shown in; a key the interface does not know goes after them. */
export const PARAMETER_ORDER: readonly string[] = [...MAIN_PARAMETERS, ...ADVANCED_PARAMETERS];

export function isKnownParameter(key: string): boolean {
  return PARAMETER_ORDER.includes(key);
}

/** The keys of `values` in display order: the known ones first, then any other, sorted. */
export function orderedKeys(values: ParameterValues): readonly string[] {
  const present = Object.keys(values);
  const known = PARAMETER_ORDER.filter((key) => present.includes(key));
  const others = present.filter((key) => !PARAMETER_ORDER.includes(key)).sort();
  return [...known, ...others];
}

/**
 * The keys whose value in `draft` differs from `saved`: what a partial update (`PATCH`) carries.
 * A key the saved parameters do not have is not offered for change.
 */
export function changedOnly(saved: ParameterValues, draft: ParameterValues): ParameterValues {
  const changes: Record<string, ParameterValue> = {};
  for (const key of Object.keys(draft)) {
    if (key in saved && draft[key] !== saved[key]) {
      changes[key] = draft[key];
    }
  }
  return changes;
}

export function isDirty(saved: ParameterValues, draft: ParameterValues): boolean {
  return Object.keys(changedOnly(saved, draft)).length > 0;
}

/** The draft with one parameter back at its default; a key without a default is left as it is. */
export function resetToDefault(
  draft: ParameterValues,
  defaults: ParameterValues,
  key: string,
): ParameterValues {
  return key in defaults ? { ...draft, [key]: defaults[key] } : draft;
}

/**
 * The sum of the three weights, to show beside them (the server wants it to be 1). `null` while a
 * weight is missing. This only adds what the user typed; it does not forecast anything.
 */
export function weightSum(values: ParameterValues): number | null {
  const parts = WEIGHT_KEYS.map((key) => values[key]);
  return parts.every((part) => typeof part === 'number')
    ? parts.reduce((sum, part) => sum + part, 0)
    : null;
}

/** The `parameters` or `defaults` map of the answer: only the numbers (the text mode is separate). */
export function parseParameterValues(source: Readonly<Record<string, unknown>>): ParameterValues {
  const values: Record<string, ParameterValue> = {};
  for (const key of Object.keys(source)) {
    const value = source[key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      values[key] = value;
    }
  }
  return values;
}

function parseBounds(value: unknown): ParameterBounds | null {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  const record = value as Readonly<Record<string, unknown>>;
  const min = record['min'];
  const max = record['max'];
  const minExclusive = record['minExclusive'];
  const maxExclusive = record['maxExclusive'];
  if (
    typeof min !== 'number' ||
    typeof max !== 'number' ||
    typeof minExclusive !== 'boolean' ||
    typeof maxExclusive !== 'boolean'
  ) {
    return null;
  }
  const mustBeLessThan = record['mustBeLessThan'];
  return {
    min,
    max,
    minExclusive,
    maxExclusive,
    mustBeLessThan: typeof mustBeLessThan === 'string' ? mustBeLessThan : null,
  };
}

/** The `bounds` map of the answer; a malformed entry is dropped, not guessed. */
export function parseBoundsMap(source: Readonly<Record<string, unknown>>): ParameterBoundsMap {
  const bounds: Record<string, ParameterBounds> = {};
  for (const key of Object.keys(source)) {
    const parsed = parseBounds(source[key]);
    if (parsed !== null) {
      bounds[key] = parsed;
    }
  }
  return bounds;
}
