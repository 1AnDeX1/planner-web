import { TestBed } from '@angular/core/testing';
import { CalibrationReport, TypeAccuracyReport } from '../../domain/analytics/calibration-report';
import { DataCoverageReport } from '../../domain/analytics/data-coverage-report';
import { EstimationReport } from '../../domain/analytics/estimation-report';
import { SystemVsHumanReport } from '../../domain/analytics/system-vs-human-report';
import { TrustReport } from '../../domain/analytics/trust-report';
import { AppError } from '../../domain/common/app-error';
import { AccuracyProfile } from '../../domain/feedback/accuracy';
import { ProjectOverview } from '../../domain/overview/overview';
import { deferred, flushPromises } from '../../../testing/deferred';
import { OTHER_PROJECT_ID, PROJECT_ID } from '../../../testing/fixtures/forecast';
import { configureStores, portOf, signIn } from '../../../testing/store-kit';
import { AccuracyPort } from '../feedback/accuracy.port';
import { OverviewPort } from '../overview/overview.port';
import { OverviewStore } from '../overview/overview.store';
import { MetaPort } from '../system/meta.port';
import { MetaStore } from '../system/meta.store';
import { ThemeStoragePort } from '../theme/theme-storage.port';
import { ThemeService } from '../theme/theme.service';
import { CalibrationPort } from './calibration.port';
import { CalibrationStore } from './calibration.store';
import { EstimationAnalyticsPort } from './estimation-analytics.port';
import { EstimationStore } from './estimation.store';
import { TeamReviewPort } from './team-review.port';
import { TeamReviewStore } from './team-review.store';
import { TrustPort } from './trust.port';
import { TrustStore } from './trust.store';

const serverError = () => new AppError({ status: 500, code: 'http.500' });
const forbidden = () => new AppError({ status: 403, code: 'project.team_lead_required' });
const trust = (months: number, hidden = 0) =>
  ({ groups: Array(months).fill({}), hiddenGroupCount: hidden }) as unknown as TrustReport;

describe('[UC-07] TrustStore: "Can it be trusted"', () => {
  const get = vi.fn<TrustPort['get']>();
  let store: TrustStore;

  beforeEach(() => {
    get.mockReset().mockResolvedValue(trust(2));
    configureStores([TrustStore, portOf(TrustPort, { get })]);
    store = TestBed.inject(TrustStore);
  });

  it('goes idle → loading → ready for six months', async () => {
    expect(store.state()).toBe('idle');

    const loading = store.load(PROJECT_ID);
    expect(store.state()).toBe('loading');
    await loading;

    expect(store.state()).toBe('ready');
    expect(get).toHaveBeenCalledExactlyOnceWith(PROJECT_ID, 6);
  });

  it.each([
    [trust(0), 'empty'],
    [trust(0, 3), 'ready'],
  ])('reads an answer as its state', async (report, state) => {
    get.mockResolvedValue(report);

    await store.load(PROJECT_ID);

    expect(store.state()).toBe(state);
  });

  it.each([
    [forbidden(), 'forbidden'],
    [serverError(), 'error'],
  ])('reads a failure as "%s"', async (error, state) => {
    get.mockRejectedValue(error);

    await store.load(PROJECT_ID);

    expect(store.state()).toBe(state);
  });

  it('asks again for the new window and ignores windows it does not offer', async () => {
    await store.load(PROJECT_ID);

    await store.setMonths(12);
    await store.setMonths(5);
    await store.setMonths(12);

    expect(get.mock.calls).toEqual([
      [PROJECT_ID, 6],
      [PROJECT_ID, 12],
    ]);
  });

  it('ignores the late answer of another project', async () => {
    const slow = deferred<TrustReport>();
    get.mockReturnValueOnce(slow.promise).mockResolvedValueOnce(trust(1));
    const first = store.load(PROJECT_ID);
    await store.load(OTHER_PROJECT_ID);

    slow.resolve(trust(0));
    await first;

    expect(store.state()).toBe('ready');
    expect(store.report()?.groups).toHaveLength(1);
  });

  it('forgets the report when the user signs out', async () => {
    const session = await signIn();
    TestBed.tick();
    await store.load(PROJECT_ID);

    await session.logout();
    TestBed.tick();

    expect(store.report()).toBeNull();
    expect(store.state()).toBe('idle');
  });
});

describe('[UC-06] EstimationStore: estimates of the team', () => {
  const get = vi.fn<EstimationAnalyticsPort['get']>();
  let store: EstimationStore;
  const report = (groups: number) =>
    ({ groups: Array(groups).fill({}) }) as unknown as EstimationReport;

  beforeEach(() => {
    get.mockReset().mockResolvedValue(report(1));
    configureStores([EstimationStore, portOf(EstimationAnalyticsPort, { get })]);
    store = TestBed.inject(EstimationStore);
  });

  it('loads by type first and again for the other grouping', async () => {
    await store.load(PROJECT_ID);
    await store.setGroupBy('component');
    await store.setGroupBy('component');

    expect(get.mock.calls).toEqual([
      [PROJECT_ID, 'type'],
      [PROJECT_ID, 'component'],
    ]);
  });

  it.each([
    ['empty', () => get.mockResolvedValue(report(0))],
    ['forbidden', () => get.mockRejectedValue(forbidden())],
    ['error', () => get.mockRejectedValue(serverError())],
  ])('can be "%s"', async (state, arrange) => {
    arrange();

    await store.load(PROJECT_ID);

    expect(store.state()).toBe(state);
  });
});

describe('[UC-07] CalibrationStore', () => {
  const getCalibration = vi.fn<CalibrationPort['getCalibration']>();
  const getByType = vi.fn<CalibrationPort['getByType']>();
  let store: CalibrationStore;

  beforeEach(() => {
    getCalibration.mockReset();
    getByType.mockReset();
    configureStores([CalibrationStore, portOf(CalibrationPort, { getCalibration, getByType })]);
    store = TestBed.inject(CalibrationStore);
  });

  it.each([
    ['ok', 'ready'],
    ['noData', 'empty'],
    ['hidden', 'hidden'],
    ['insufficientData', 'insufficient'],
  ] as const)('reads the status "%s" as "%s"', async (status, state) => {
    getCalibration.mockResolvedValue({ status } as CalibrationReport);

    await store.loadCalibration(PROJECT_ID);

    expect(store.calibration.state()).toBe(state);
  });

  it.each([
    [{ status: 'noData', types: [] }, 'empty'],
    [{ status: 'hidden', types: [] }, 'hidden'],
    [{ status: 'ok', types: [{ key: 'Bug', hidden: true }] }, 'ready'],
  ])('reads the types as "%s"', async (answer, state) => {
    getByType.mockResolvedValue(answer as unknown as TypeAccuracyReport);

    await store.loadByType(PROJECT_ID);

    expect(store.byType.state()).toBe(state);
  });

  it('loads the two parts on their own', async () => {
    getCalibration.mockRejectedValue(serverError());
    getByType.mockResolvedValue({ status: 'ok', types: [{}] } as unknown as TypeAccuracyReport);

    await Promise.all([store.loadCalibration(PROJECT_ID), store.loadByType(PROJECT_ID)]);

    expect(store.calibration.state()).toBe('error');
    expect(store.byType.state()).toBe('ready');
    store.reset();
    expect(store.byType.state()).toBe('idle');
  });
});

describe('[UC-06] TeamReviewStore: pages of a team lead', () => {
  const getDataCoverage = vi.fn<TeamReviewPort['getDataCoverage']>();
  const getSystemVsHuman = vi.fn<TeamReviewPort['getSystemVsHuman']>();
  let store: TeamReviewStore;

  beforeEach(() => {
    getDataCoverage.mockReset();
    getSystemVsHuman.mockReset();
    configureStores([
      TeamReviewStore,
      portOf(TeamReviewPort, { getDataCoverage, getSystemVsHuman }),
    ]);
    store = TestBed.inject(TeamReviewStore);
  });

  it('asks the server nothing for a developer', async () => {
    await store.loadCoverage(PROJECT_ID, false);
    await store.loadComparison(PROJECT_ID, false);

    expect(store.coverage.state()).toBe('forbidden');
    expect(store.comparison.state()).toBe('forbidden');
    expect(getDataCoverage).not.toHaveBeenCalled();
    expect(getSystemVsHuman).not.toHaveBeenCalled();
  });

  it.each([
    [{ status: 'noData', counts: null }, 'empty'],
    [{ status: 'hidden', counts: null }, 'hidden'],
    [{ status: 'insufficientData', counts: null }, 'insufficient'],
    [{ status: 'insufficientData', counts: { sampleSize: 5 } }, 'ready'],
  ])('reads the comparison %j as "%s"', async (answer, state) => {
    getSystemVsHuman.mockResolvedValue(answer as unknown as SystemVsHumanReport);

    await store.loadComparison(PROJECT_ID, true);

    expect(store.comparison.state()).toBe(state);
  });

  it.each([
    [{ status: 'noData', types: [] }, 'empty'],
    [{ status: 'hidden', types: [] }, 'hidden'],
    [{ status: 'ok', types: [{}] }, 'ready'],
  ])('reads the coverage %j as "%s"', async (answer, state) => {
    getDataCoverage.mockResolvedValue(answer as unknown as DataCoverageReport);

    await store.loadCoverage(PROJECT_ID, true);

    expect(store.coverage.state()).toBe(state);
  });
});

describe('OverviewStore: the first page of a project', () => {
  const get = vi.fn<OverviewPort['get']>();
  const getMine = vi.fn<AccuracyPort['getMine']>();
  let store: OverviewStore;
  const overview = (projectId: string) => ({ projectId }) as ProjectOverview;
  const profile = (count: number) =>
    ({
      minSamples: 5,
      forecasts: { status: 'ok', count, withinRangeShare: 0.5, nominalCoverage: 0.7 },
    }) as AccuracyProfile;

  beforeEach(() => {
    get.mockReset().mockImplementation(async (id) => overview(id));
    getMine.mockReset().mockResolvedValue(profile(9));
    configureStores([
      OverviewStore,
      portOf(OverviewPort, { get }),
      portOf(AccuracyPort, { getMine }),
    ]);
    store = TestBed.inject(OverviewStore);
  });

  it('shows the overview and the own share of hits', async () => {
    await store.load(PROJECT_ID);
    await flushPromises();

    expect(store.status()).toBe('ready');
    expect(store.accuracy()?.withinRangeShare).toBe(0.5);
  });

  it('[UC-05] shows no share while the profile has too few samples', async () => {
    getMine.mockResolvedValue(profile(2));

    await store.load(PROJECT_ID);
    await flushPromises();

    expect(store.accuracy()).toBeNull();
  });

  it('keeps the page on a failed refresh', async () => {
    await store.load(PROJECT_ID);
    get.mockRejectedValue(serverError());

    await store.refresh();

    expect(store.status()).toBe('ready');
    expect(store.overview()?.projectId).toBe(PROJECT_ID);
  });

  it('keeps a failed first load', async () => {
    get.mockRejectedValue(serverError());

    await store.load(PROJECT_ID);

    expect(store.status()).toBe('error');
  });
});

describe('MetaStore and ThemeService', () => {
  it('[UC-08] treats registration as open only when the server says so', async () => {
    const getMeta = vi
      .fn<MetaPort['getMeta']>()
      .mockRejectedValueOnce(serverError())
      .mockResolvedValue({ engine: 'cluster', registrationEnabled: true, trackers: [] });
    configureStores([portOf(MetaPort, { getMeta })]);
    const store = TestBed.inject(MetaStore);

    await store.load();
    expect(store.status()).toBe('error');
    expect(store.registrationOpen()).toBe(false);

    await store.load();
    expect(store.registrationOpen()).toBe(true);
  });

  it('mirrors the chosen theme to the document and remembers it', () => {
    const write = vi.fn();
    configureStores([portOf(ThemeStoragePort, { read: () => 'dark' as const, write })]);

    const theme = TestBed.inject(ThemeService);
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');

    theme.setMode('system');

    expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
    expect(write).toHaveBeenCalledExactlyOnceWith('system');
  });
});
