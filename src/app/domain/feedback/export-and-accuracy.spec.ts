import { AccuracyProfile, isEstimatesInsufficient, isInsufficient } from './accuracy';
import { EXPORT_FALLBACK_NAME, exportFileName, exportQuery } from './csv-export';
import { NO_LIST_QUERY } from './list-view';

describe('[UC-04] CSV export query', () => {
  it('asks for everything when nothing is chosen', () => {
    expect(exportQuery(NO_LIST_QUERY)).toEqual({
      filter: 'all',
      search: null,
      from: null,
      to: null,
    });
  });

  it('turns whole local days into a half-open period', () => {
    const query = exportQuery({
      filter: 'withFact',
      search: ' export ',
      fromDay: '2026-11-01',
      toDay: '2026-11-30',
    });

    expect(query).toEqual({
      filter: 'withFact',
      search: 'export',
      from: new Date(2026, 10, 1),
      to: new Date(2026, 11, 1),
    });
  });
});

describe('[UC-04] name of the exported file', () => {
  it('prefers the encoded name', () => {
    const header = `attachment; filename="a.csv"; filename*=UTF-8''%D0%BF%D1%80%D0%BE.csv`;

    expect(exportFileName(header)).toBe('про.csv');
  });

  it.each([
    ['attachment; filename="forecasts-2026.csv"', 'forecasts-2026.csv'],
    ['attachment; filename=plain.csv', 'plain.csv'],
  ])('reads %s', (header, name) => {
    expect(exportFileName(header)).toBe(name);
  });

  it('falls back to the plain name when the encoded one is broken', () => {
    const header = `attachment; filename="ok.csv"; filename*=UTF-8''%E0%A4%A`;

    expect(exportFileName(header)).toBe('ok.csv');
  });

  it('removes characters a file name may not carry', () => {
    expect(exportFileName('attachment; filename="../..\\a:b?.csv"')).toBe(EXPORT_FALLBACK_NAME);
    expect(exportFileName('attachment; filename="a/b:c?.csv"')).toBe('abc.csv');
  });

  it.each([null, 'attachment', 'attachment; filename=""', 'attachment; filename=".env"'])(
    'uses the fallback for %s',
    (header) => {
      expect(exportFileName(header)).toBe(EXPORT_FALLBACK_NAME);
    },
  );
});

describe('[UC-05] own accuracy', () => {
  const profile = (
    forecasts: Partial<AccuracyProfile['forecasts']> = {},
    estimates: Partial<AccuracyProfile['estimates']> = {},
  ): AccuracyProfile => ({
    projectId: 'p',
    minSamples: 5,
    factor: 1.5,
    forecasts: {
      status: 'ok',
      count: 8,
      withinRangeShare: 0.75,
      nominalCoverage: 0.7,
      ...forecasts,
    },
    estimates: {
      status: 'ok',
      issueCount: 9,
      medianActualToEstimate: 1.2,
      overrunShare: 0.4,
      withinFactorShare: 0.5,
      ...estimates,
    },
    points: [],
  });

  it('shows the figures when there are enough samples', () => {
    expect(isInsufficient(profile())).toBe(false);
    expect(isEstimatesInsufficient(profile())).toBe(false);
  });

  it.each<[string, Partial<AccuracyProfile['forecasts']>]>([
    ['the account is not linked', { status: 'notLinked' }],
    ['the API says the data is too thin', { status: 'insufficientData' }],
    ['the count is withheld', { count: null }],
    ['the share is withheld', { withinRangeShare: null }],
    ['there are fewer samples than the minimum of the API', { count: 4 }],
  ])('shows no figure of the forecasts when %s', (_why, forecasts) => {
    expect(isInsufficient(profile(forecasts))).toBe(true);
  });

  it.each<[string, Partial<AccuracyProfile['estimates']>]>([
    ['the status is not ok', { status: 'insufficientData' }],
    ['the count is withheld', { issueCount: null }],
    ['the median is withheld', { medianActualToEstimate: null }],
    ['the overrun share is withheld', { overrunShare: null }],
    ['there are too few issues', { issueCount: 4 }],
  ])('shows no figure of the estimates when %s', (_why, estimates) => {
    expect(isEstimatesInsufficient(profile({}, estimates))).toBe(true);
  });
});
