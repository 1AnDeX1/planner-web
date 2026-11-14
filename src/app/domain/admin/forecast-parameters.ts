/** A parameter is a number; only `tauDays` may be `null` (no decay of old issues). */
export type ParameterValue = number | null;

/**
 * The parameters of a project as a flat map: `k`, `nMin`, ..., and the weights of `omega` as
 * `omega.type`, `omega.labels`, ... (the key the server uses in its field errors).
 */
export type ParameterValues = Readonly<Record<string, ParameterValue>>;

/** Per key, whether the current engine reads it (already flat: `omega.text` has its own flag). */
export type ActiveMap = Readonly<Record<string, boolean>>;

/**
 * The limits `PATCH` enforces for one parameter (`GET .../forecast-parameters`, `bounds`). `min`
 * and `max` are the ends of the interval; `…Exclusive` says the end itself is refused.
 * `mustBeLessThan` / `mustNotExceed` name another parameter the value must stay below, or must
 * not exceed. These are hints only: the server decides (`out_of_range`, `must_be_less_than_high`,
 * `must_not_exceed_window`), and saving is never blocked on the client because of them.
 */
export interface ParameterBounds {
  readonly min: number;
  readonly max: number;
  readonly minExclusive: boolean;
  readonly maxExclusive: boolean;
  /** `true` only for `tauDays`: `null` is itself a valid value (no decay). */
  readonly nullable: boolean;
  readonly mustBeLessThan: string | null;
  readonly mustNotExceed: string | null;
}

export type ParameterBoundsMap = Readonly<Record<string, ParameterBounds>>;

/** What `GET /projects/{id}/forecast-parameters` answers: values, defaults, bounds and the engine. */
export interface ForecastParameterSettings {
  readonly engine: string;
  readonly values: ParameterValues;
  readonly defaults: ParameterValues;
  readonly active: ActiveMap;
  readonly bounds: ParameterBoundsMap;
}

/** The order the parameters are shown in; a key the interface does not know goes after them. */
export const PARAMETER_ORDER: readonly string[] = [
  'k',
  'nMin',
  'wMax',
  'omega.type',
  'omega.labels',
  'omega.components',
  'omega.complexity',
  'omega.text',
  'riskMediumFrom',
  'riskHighFrom',
  'tauDays',
  'kappa',
  'kernelMinBandwidth',
  'nEffMin',
  'nominalCoverage',
  'calibrationWindow',
  'calibrationMin',
  'trustMediumFrom',
  'trustHighFrom',
  'rhoDefault',
  'rhoMinGroups',
  'rhoWindow',
  'mcRuns',
  'lambda',
  'kMinGroup',
  'minTypeCount',
  'ridge',
];

const OMEGA_PREFIX = 'omega.';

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

/** Whether the current engine reads the parameter (the server gives this per key, already flat). */
export function isActiveKey(active: ActiveMap, key: string): boolean {
  return active[key] === true;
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
 * The body of the partial update: flat keys as they are, `omega.text` as `{ omega: { text } }`
 * (the server merges `omega` by its own keys).
 */
export function toPatchBody(changes: ParameterValues): Record<string, unknown> {
  const body: Record<string, unknown> = {};
  const omega: Record<string, ParameterValue> = {};
  for (const key of Object.keys(changes)) {
    if (key.startsWith(OMEGA_PREFIX)) {
      omega[key.slice(OMEGA_PREFIX.length)] = changes[key];
    } else {
      body[key] = changes[key];
    }
  }
  if (Object.keys(omega).length > 0) {
    body['omega'] = omega;
  }
  return body;
}

/**
 * The flat map of a parameters object the way the *update* answers it (`omega` nested one level,
 * plus fields such as `activeInCurrentEngine` this does not care about).
 */
export function flattenParameters(source: Readonly<Record<string, unknown>>): ParameterValues {
  const values: Record<string, ParameterValue> = {};
  for (const key of Object.keys(source)) {
    const value = source[key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      values[key] = value;
    } else if (value === null) {
      values[key] = null;
    } else if (key === 'omega' && typeof value === 'object') {
      const nested = value as Readonly<Record<string, unknown>>;
      for (const name of Object.keys(nested)) {
        const weight = nested[name];
        if (typeof weight === 'number' && Number.isFinite(weight)) {
          values[`${OMEGA_PREFIX}${name}`] = weight;
        }
      }
    }
  }
  return values;
}

/**
 * The `parameters` or `defaults` map of `GET .../forecast-parameters`: already flat (dotted keys
 * such as `omega.text`), no `omega` object to unwrap.
 */
export function parseParameterValues(source: Readonly<Record<string, unknown>>): ParameterValues {
  const values: Record<string, ParameterValue> = {};
  for (const key of Object.keys(source)) {
    const value = source[key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      values[key] = value;
    } else if (value === null) {
      values[key] = null;
    }
  }
  return values;
}

/** The `activeInCurrentEngine` map of `GET .../forecast-parameters`: per key, a boolean. */
export function parseActiveMap(source: Readonly<Record<string, unknown>>): ActiveMap {
  const active: Record<string, boolean> = {};
  for (const key of Object.keys(source)) {
    const value = source[key];
    if (typeof value === 'boolean') {
      active[key] = value;
    }
  }
  return active;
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
  const nullable = record['nullable'];
  if (
    typeof min !== 'number' ||
    typeof max !== 'number' ||
    typeof minExclusive !== 'boolean' ||
    typeof maxExclusive !== 'boolean' ||
    typeof nullable !== 'boolean'
  ) {
    return null;
  }
  const mustBeLessThan = record['mustBeLessThan'];
  const mustNotExceed = record['mustNotExceed'];
  return {
    min,
    max,
    minExclusive,
    maxExclusive,
    nullable,
    mustBeLessThan: typeof mustBeLessThan === 'string' ? mustBeLessThan : null,
    mustNotExceed: typeof mustNotExceed === 'string' ? mustNotExceed : null,
  };
}

/** The `bounds` map of `GET .../forecast-parameters`; a malformed entry is dropped, not guessed. */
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
