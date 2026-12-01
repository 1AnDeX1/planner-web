import { AuditEntry, NO_AUDIT_FILTERS, auditRange, renderableDetails } from './audit';
import {
  ParameterValues,
  changedOnly,
  groupOf,
  isDirty,
  orderedKeys,
  parseBoundsMap,
  parseParameterValues,
  resetToDefault,
  weightSum,
} from './forecast-parameters';
import { Member, canChangeRole, isLastTeamLead, replaceMember, sortMembers } from './member';
import { confirmKeyMatches } from './project-delete';

const entry = (action: string, details: AuditEntry['details']): AuditEntry => ({
  id: 1,
  at: new Date('2026-11-01T10:00:00Z'),
  action,
  targetType: 'project',
  actor: { displayName: 'Lead' },
  details,
});

describe('[UC-08] journal: a white list of details', () => {
  it('shows the role of an added member and nothing else', () => {
    const lines = renderableDetails(
      entry('member.added', { role: 'developer', email: 'dev@demo.local', password: 'x' }),
    );

    expect(lines).toEqual([{ kind: 'value', key: 'role', value: 'developer', translated: true }]);
  });

  it('shows both roles of a role change', () => {
    const lines = renderableDetails(
      entry('member.role_changed', { from: 'developer', to: 'teamLead' }),
    );

    expect(lines.map((line) => line.kind === 'value' && line.value)).toEqual([
      'developer',
      'teamLead',
    ]);
  });

  it('drops a word it does not know', () => {
    expect(renderableDetails(entry('member.added', { role: '<script>' }))).toEqual([]);
  });

  it('shows the key and the number of issues of a deleted project', () => {
    const lines = renderableDetails(
      entry('project.deleted', { externalKey: ' DEMO ', issueCount: 700 }),
    );

    expect(lines).toEqual([
      { kind: 'value', key: 'externalKey', value: 'DEMO', translated: false },
      { kind: 'value', key: 'issueCount', value: 700, translated: false },
    ]);
  });

  it('drops values of an unexpected type or too long', () => {
    expect(
      renderableDetails(
        entry('project.deleted', { externalKey: 'x'.repeat(101), issueCount: '700' }),
      ),
    ).toEqual([]);
  });

  it.each(['sync.requested', 'sync.schedule_changed'])('reads the words of %s', (action) => {
    const details = { kind: 'full', from: 'off', to: 'daily' };

    expect(renderableDetails(entry(action, details)).length).toBeGreaterThan(0);
  });

  it('lists only known parameters with numbers', () => {
    const lines = renderableDetails(
      entry('parameters.changed', {
        changes: [
          { key: 'nMin', from: 5, to: 7 },
          { key: 'textMode', from: 'words', to: 'claude' },
          { key: 'secret', from: 1, to: 2 },
          { key: 'sMin', from: 'a', to: 2 },
          { key: 'textMode', from: 'words', to: 'other' },
          'junk',
        ],
      }),
    );

    expect(lines).toEqual([
      { kind: 'parameter', parameter: 'nMin', from: 5, to: 7 },
      { kind: 'parameter', parameter: 'textMode', from: 'words', to: 'claude' },
    ]);
  });

  it.each([
    ['an unknown action', entry('user.secret', { role: 'teamLead' })],
    ['an entry without details', entry('member.added', null)],
    ['changes that are not a list', entry('parameters.changed', { changes: 'x' })],
  ])('shows nothing for %s', (_what, item) => {
    expect(renderableDetails(item)).toEqual([]);
  });

  it('does not read inherited properties', () => {
    const details = Object.create({ role: 'teamLead' }) as Record<string, unknown>;

    expect(renderableDetails(entry('member.added', details))).toEqual([]);
  });
});

describe('journal: period of the filter', () => {
  it('runs from the first day to the day after the last one', () => {
    const range = auditRange({ action: null, fromDate: '2026-11-01', toDate: '2026-11-02' });

    expect(range).toEqual({ from: new Date(2026, 10, 1), to: new Date(2026, 10, 3) });
  });

  it('is open without dates', () => {
    expect(auditRange(NO_AUDIT_FILTERS)).toEqual({ from: null, to: null });
  });
});

describe('[UC-09] forecast parameters', () => {
  const saved: ParameterValues = { nMin: 5, sMin: 0.2, seed: 42 };

  it('sends only the changed parameters', () => {
    expect(changedOnly(saved, { ...saved, nMin: 7, unknown: 1 })).toEqual({ nMin: 7 });
  });

  it('is dirty only when something changed', () => {
    expect(isDirty(saved, { ...saved })).toBe(false);
    expect(isDirty(saved, { ...saved, sMin: 0.3 })).toBe(true);
  });

  it('puts one parameter back to its default', () => {
    const draft = { nMin: 9, sMin: 0.9 };

    expect(resetToDefault(draft, { nMin: 5 }, 'nMin')).toEqual({ nMin: 5, sMin: 0.9 });
    expect(resetToDefault(draft, {}, 'sMin')).toBe(draft);
  });

  it('adds the three weights only when all are there', () => {
    expect(weightSum({ alphaText: 0.5, alphaLabels: 0.3, alphaArea: 0.2 })).toBeCloseTo(1);
    expect(weightSum({ alphaText: 0.5 })).toBeNull();
  });

  it('shows known parameters in their order and unknown ones after them', () => {
    expect(orderedKeys({ zeta: 1, seed: 1, alphaText: 1, beta: 1 })).toEqual([
      'alphaText',
      'seed',
      'beta',
      'zeta',
    ]);
  });

  it('splits the parameters into the main and the technical ones', () => {
    expect(groupOf('nMin')).toBe('main');
    expect(groupOf('seed')).toBe('advanced');
    expect(groupOf('somethingNew')).toBe('advanced');
  });

  it('keeps only the numbers of the answer', () => {
    expect(parseParameterValues({ a: 1, b: '2', c: null, d: Number.NaN })).toEqual({ a: 1 });
  });

  it('drops a malformed limit instead of guessing it', () => {
    const bounds = parseBoundsMap({
      ok: { min: 0, max: 1, minExclusive: true, maxExclusive: false, mustBeLessThan: 'other' },
      noFlags: { min: 0, max: 1 },
      empty: null,
    });

    expect(bounds).toEqual({
      ok: { min: 0, max: 1, minExclusive: true, maxExclusive: false, mustBeLessThan: 'other' },
    });
  });
});

describe('[UC-08] members and roles', () => {
  const member = (userId: string, role: Member['role'], displayName = userId): Member => ({
    userId,
    displayName,
    email: `${userId}@demo.local`,
    role,
    addedAt: new Date('2026-01-01T00:00:00Z'),
  });
  const lead = member('lead', 'teamLead');
  const developer = member('dev', 'developer');

  it('knows the only team lead', () => {
    expect(isLastTeamLead([lead, developer], 'lead')).toBe(true);
    expect(isLastTeamLead([lead, member('second', 'teamLead')], 'lead')).toBe(false);
    expect(isLastTeamLead([lead, developer], 'dev')).toBe(false);
  });

  it('offers no change that takes the role of the last team lead', () => {
    expect(canChangeRole([lead, developer], 'lead', 'developer')).toBe(false);
  });

  it('offers a real change only', () => {
    expect(canChangeRole([lead, developer], 'dev', 'teamLead')).toBe(true);
    expect(canChangeRole([lead, developer], 'dev', 'developer')).toBe(false);
    expect(canChangeRole([lead, developer], 'nobody', 'teamLead')).toBe(false);
  });

  it('replaces one member and keeps the order', () => {
    const updated = { ...developer, role: 'teamLead' as const };

    expect(replaceMember([lead, developer], updated)).toEqual([lead, updated]);
  });

  it('lists team leads first, then by name', () => {
    const list = [
      member('b', 'developer', 'Борис'),
      member('a', 'developer', 'Анна'),
      member('z', 'teamLead', 'Ярема'),
    ];

    expect(sortMembers(list).map((item) => item.userId)).toEqual(['z', 'a', 'b']);
  });
});

describe('[UC-08] confirmation of a deletion', () => {
  it.each(['DEMO', '  DEMO  '])('accepts the exact key "%s"', (typed) => {
    expect(confirmKeyMatches(typed, 'DEMO')).toBe(true);
  });

  it.each(['demo', 'DEM', 'DEMO2', '', '   '])('refuses "%s"', (typed) => {
    expect(confirmKeyMatches(typed, 'DEMO')).toBe(false);
  });

  it('never matches an empty input, even against an empty key', () => {
    expect(confirmKeyMatches('', '')).toBe(false);
  });
});
