/** Where the rules came from: built by the system at the first import, or set by a team lead. */
export type ComplexitySource = 'auto' | 'manual';

/** Story points `from`..`to` (both ends included) are complexity `level`. */
export interface ComplexityRule {
  readonly from: number;
  readonly to: number;
  readonly level: number;
}

export interface ComplexityMapping {
  readonly source: ComplexitySource;
  readonly builtAt: Date | null;
  readonly rules: readonly ComplexityRule[];
}

/** The complexity levels of a forecast (`complexity` 1..10 in the contract). */
export const COMPLEXITY_LEVELS: readonly number[] = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

/** A row of the table being edited: a number can be missing while the user is typing. */
export interface RuleDraft {
  /** Identity of the row in the table; it does not change when the row is edited or moved. */
  readonly key: number;
  readonly from: number | null;
  readonly to: number | null;
  readonly level: number | null;
}

export type RuleProblem = 'incomplete' | 'range' | 'level' | 'overlap';

export function draftFromRules(rules: readonly ComplexityRule[]): readonly RuleDraft[] {
  return rules.map((rule, index) => ({ key: index, ...rule }));
}

function nextKey(draft: readonly RuleDraft[]): number {
  return draft.reduce((max, row) => Math.max(max, row.key), -1) + 1;
}

export function addRule(draft: readonly RuleDraft[]): readonly RuleDraft[] {
  return [...draft, { key: nextKey(draft), from: null, to: null, level: null }];
}

export function removeRule(draft: readonly RuleDraft[], key: number): readonly RuleDraft[] {
  return draft.filter((row) => row.key !== key);
}

export function setRule(
  draft: readonly RuleDraft[],
  key: number,
  patch: Partial<Pick<RuleDraft, 'from' | 'to' | 'level'>>,
): readonly RuleDraft[] {
  return draft.map((row) => (row.key === key ? { ...row, ...patch } : row));
}

interface CompleteRow {
  readonly key: number;
  readonly from: number;
  readonly to: number;
  readonly level: number;
}

function isComplete(row: RuleDraft): row is CompleteRow {
  return row.from !== null && row.to !== null && row.level !== null;
}

/** Keys of the rows whose range shares a story-point value with another row (the ends count). */
export function overlappingKeys(draft: readonly RuleDraft[]): ReadonlySet<number> {
  const rows = draft.filter(isComplete).filter((row) => row.from <= row.to);
  const keys = new Set<number>();
  for (let first = 0; first < rows.length; first++) {
    for (let second = first + 1; second < rows.length; second++) {
      if (rows[first].from <= rows[second].to && rows[second].from <= rows[first].to) {
        keys.add(rows[first].key);
        keys.add(rows[second].key);
      }
    }
  }
  return keys;
}

/**
 * What is wrong with each row, by the key of the row. This repeats the plain checks of the server
 * (a number is missing, `from` is above `to`, the level is not 1..10, ranges overlap) so that the
 * user sees them before saving; the server still checks everything.
 */
export function ruleProblems(draft: readonly RuleDraft[]): ReadonlyMap<number, RuleProblem> {
  const overlapping = overlappingKeys(draft);
  const problems = new Map<number, RuleProblem>();
  for (const row of draft) {
    if (!isComplete(row)) {
      problems.set(row.key, 'incomplete');
    } else if (row.from > row.to) {
      problems.set(row.key, 'range');
    } else if (!Number.isInteger(row.level) || row.level < 1 || row.level > 10) {
      problems.set(row.key, 'level');
    } else if (overlapping.has(row.key)) {
      problems.set(row.key, 'overlap');
    }
  }
  return problems;
}

/** The rules to send, or `null` while some row is not complete. */
export function rulesOf(draft: readonly RuleDraft[]): readonly ComplexityRule[] | null {
  const rules: ComplexityRule[] = [];
  for (const row of draft) {
    if (!isComplete(row)) {
      return null;
    }
    rules.push({ from: row.from, to: row.to, level: row.level });
  }
  return rules;
}

function canonical(row: {
  readonly from: number | null;
  readonly to: number | null;
  readonly level: number | null;
}): string {
  return `${row.from ?? ''}|${row.to ?? ''}|${row.level ?? ''}`;
}

/**
 * Whether the draft differs from the saved rules. The order does not matter: the server treats the
 * same rules in another order as no change.
 */
export function isDirty(saved: readonly ComplexityRule[], draft: readonly RuleDraft[]): boolean {
  if (saved.length !== draft.length) {
    return true;
  }
  const left = saved.map(canonical).sort();
  const right = draft.map(canonical).sort();
  return left.some((item, index) => item !== right[index]);
}
