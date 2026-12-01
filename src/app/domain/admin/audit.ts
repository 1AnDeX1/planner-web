import { startOfLocalDay } from '../common/local-day';
import { AUTO_SYNC_MODES } from '../projects/sync-schedule';
import { isKnownParameter } from './forecast-parameters';

/** The administrative actions the journal shows (`GET /projects/{id}/audit`, action filter). */
export const AUDIT_ACTIONS: readonly string[] = [
  'project.created',
  'project.deleted',
  'parameters.changed',
  'member.added',
  'member.role_changed',
  'member.removed',
  'sync.requested',
  'sync.schedule_changed',
];

export interface AuditActor {
  readonly displayName: string;
}

/**
 * One journal entry. `details` is what the server sent, kept untouched: nothing in it is shown
 * except through `renderableDetails`, which has a white list.
 */
export interface AuditEntry {
  readonly id: number;
  readonly at: Date;
  /** Code of the action, e.g. `member.added`. */
  readonly action: string;
  /** What the action was about, e.g. `user`, `project` (the id is never shown). */
  readonly targetType: string;
  /** `null` when the user no longer exists. */
  readonly actor: AuditActor | null;
  readonly details: Readonly<Record<string, unknown>> | null;
}

export interface AuditPage {
  readonly items: readonly AuditEntry[];
  readonly page: number;
  readonly pageSize: number;
  readonly totalCount: number;
}

/** The filters of the journal; the dates are what a date field gives (`yyyy-MM-dd`). */
export interface AuditFilters {
  readonly action: string | null;
  readonly fromDate: string | null;
  readonly toDate: string | null;
}

export const NO_AUDIT_FILTERS: AuditFilters = { action: null, fromDate: null, toDate: null };

/**
 * The time range of the filter: from the start of the first day (inclusive) to the start of the
 * day after the last one (exclusive), in the time zone of the browser.
 */
export function auditRange(filters: AuditFilters): { from: Date | null; to: Date | null } {
  return {
    from: filters.fromDate === null ? null : startOfLocalDay(filters.fromDate),
    to: filters.toDate === null ? null : startOfLocalDay(filters.toDate, 1),
  };
}

/** A fact of the entry shown as "label: value". `translated` values are words from the interface. */
export interface ValueLine {
  readonly kind: 'value';
  readonly key: string;
  readonly value: string | number;
  readonly translated: boolean;
}

/** A parameter that changed (`parameters.changed`). */
export interface ParameterChangeLine {
  readonly kind: 'parameter';
  readonly parameter: string;
  /** A number, or the name of a text mode for `textMode`. */
  readonly from: number | string | null;
  readonly to: number | string | null;
}

export type DetailLine = ValueLine | ParameterChangeLine;

const MEMBER_ROLES = ['developer', 'teamLead'] as const;
const SYNC_KINDS = ['full', 'incremental', 'recompute'] as const;
const TEXT_MODES = ['words', 'claude'];
const MAX_TEXT_LENGTH = 100;
const MAX_CHANGES = 100;

interface FactSpec {
  /** Name of the line (`audit.detail.<key>`). */
  readonly key: string;
  /** Where the value is in `details`. */
  readonly path: readonly string[];
  readonly type: 'text' | 'number' | 'word';
  /** The values a `word` may have; anything else is not shown. */
  readonly words?: readonly string[];
}

type Spec =
  { readonly kind: 'facts'; readonly facts: readonly FactSpec[] } | { readonly kind: 'parameters' };

/**
 * What is shown per action: the white list. A key of `details` that is not here is never shown,
 * whatever the server sent; neither is a value that does not have the expected type or word.
 * Entries of actions the system no longer writes (the working calendar, the status roles, the
 * complexity table) keep their label and show no details.
 */
const SPECS: ReadonlyMap<string, Spec> = new Map<string, Spec>([
  [
    'project.created',
    { kind: 'facts', facts: [{ key: 'externalKey', path: ['externalKey'], type: 'text' }] },
  ],
  [
    'project.deleted',
    {
      kind: 'facts',
      facts: [
        { key: 'externalKey', path: ['externalKey'], type: 'text' },
        { key: 'issueCount', path: ['issueCount'], type: 'number' },
      ],
    },
  ],
  [
    'member.added',
    { kind: 'facts', facts: [{ key: 'role', path: ['role'], type: 'word', words: MEMBER_ROLES }] },
  ],
  [
    'member.role_changed',
    {
      kind: 'facts',
      facts: [
        { key: 'from', path: ['from'], type: 'word', words: MEMBER_ROLES },
        { key: 'to', path: ['to'], type: 'word', words: MEMBER_ROLES },
      ],
    },
  ],
  [
    'member.removed',
    { kind: 'facts', facts: [{ key: 'role', path: ['role'], type: 'word', words: MEMBER_ROLES }] },
  ],
  [
    'sync.requested',
    { kind: 'facts', facts: [{ key: 'kind', path: ['kind'], type: 'word', words: SYNC_KINDS }] },
  ],
  [
    'sync.schedule_changed',
    {
      kind: 'facts',
      facts: [
        { key: 'from', path: ['from'], type: 'word', words: AUTO_SYNC_MODES },
        { key: 'to', path: ['to'], type: 'word', words: AUTO_SYNC_MODES },
      ],
    },
  ],
  ['parameters.changed', { kind: 'parameters' }],
]);

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function own(record: Readonly<Record<string, unknown>>, key: string): unknown {
  return Object.prototype.hasOwnProperty.call(record, key) ? record[key] : undefined;
}

function valueAt(details: Readonly<Record<string, unknown>>, path: readonly string[]): unknown {
  let current: unknown = details;
  for (const part of path) {
    if (!isRecord(current)) {
      return undefined;
    }
    current = own(current, part);
  }
  return current;
}

function factLine(details: Readonly<Record<string, unknown>>, fact: FactSpec): ValueLine | null {
  const value = valueAt(details, fact.path);
  if (fact.type === 'number') {
    return typeof value === 'number' && Number.isFinite(value)
      ? { kind: 'value', key: fact.key, value, translated: false }
      : null;
  }
  if (typeof value !== 'string') {
    return null;
  }
  if (fact.type === 'word') {
    return fact.words?.includes(value) === true
      ? { kind: 'value', key: fact.key, value, translated: true }
      : null;
  }
  const text = value.trim();
  return text !== '' && text.length <= MAX_TEXT_LENGTH
    ? { kind: 'value', key: fact.key, value: text, translated: false }
    : null;
}

function changeList(
  details: Readonly<Record<string, unknown>>,
): readonly Record<string, unknown>[] {
  const changes = own(details, 'changes');
  return Array.isArray(changes)
    ? changes
        .slice(0, MAX_CHANGES)
        .filter((item): item is Record<string, unknown> => isRecord(item))
    : [];
}

function numberOrNull(value: unknown): number | null | undefined {
  if (value === null) {
    return null;
  }
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

function isTextMode(value: unknown): value is string {
  return typeof value === 'string' && TEXT_MODES.includes(value);
}

function parameterLines(details: Readonly<Record<string, unknown>>): readonly DetailLine[] {
  const lines: DetailLine[] = [];
  for (const change of changeList(details)) {
    const parameter = own(change, 'key');
    if (parameter === 'textMode') {
      const before = own(change, 'from');
      const after = own(change, 'to');
      if (isTextMode(before) && isTextMode(after)) {
        lines.push({ kind: 'parameter', parameter, from: before, to: after });
      }
      continue;
    }
    const from = numberOrNull(own(change, 'from'));
    const to = numberOrNull(own(change, 'to'));
    if (
      typeof parameter === 'string' &&
      isKnownParameter(parameter) &&
      from !== undefined &&
      to !== undefined
    ) {
      lines.push({ kind: 'parameter', parameter, from, to });
    }
  }
  return lines;
}

/**
 * The details of an entry that the interface may show. Keys and values that are not on the white
 * list of the action are dropped (they are never printed, not even as raw text), so the journal
 * cannot leak what the server does not mean to show.
 */
export function renderableDetails(entry: AuditEntry): readonly DetailLine[] {
  const spec = SPECS.get(entry.action);
  if (spec === undefined || entry.details === null || !isRecord(entry.details)) {
    return [];
  }
  switch (spec.kind) {
    case 'facts':
      return spec.facts
        .map((fact) => factLine(entry.details ?? {}, fact))
        .filter((line): line is ValueLine => line !== null);
    case 'parameters':
      return parameterLines(entry.details);
  }
}
