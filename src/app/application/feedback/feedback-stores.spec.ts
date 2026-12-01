import { TestBed } from '@angular/core/testing';
import { AppError } from '../../domain/common/app-error';
import { AccuracyProfile } from '../../domain/feedback/accuracy';
import { ExportedFile } from '../../domain/feedback/csv-export';
import { NO_LIST_QUERY } from '../../domain/feedback/list-view';
import { exportQuery } from '../../domain/feedback/csv-export';
import { TrackerAccountCandidate } from '../../domain/feedback/tracker-link';
import { deferred } from '../../../testing/deferred';
import { FakeForecastsPort } from '../../../testing/fake-forecasts.port';
import { PROJECT_ID, completedLink, okForecast } from '../../../testing/fixtures/forecast';
import { MemoryUnitStorage, configureStores, portOf, signIn } from '../../../testing/store-kit';
import { ForecastStore } from '../forecasts/forecast.store';
import { ForecastsPort } from '../forecasts/forecasts.port';
import { UnitStoragePort } from '../forecasts/unit-storage.port';
import { ProjectWorkdayPort } from '../projects/project-workday.port';
import { AccuracyPort } from './accuracy.port';
import { AccuracyStore } from './accuracy.store';
import { ForecastExportPort } from './forecast-export.port';
import { ForecastExportStore } from './forecast-export.store';
import { ForecastLinkStore } from './forecast-link.store';
import { CANDIDATE_DEBOUNCE_MS, TrackerLinksStore } from './tracker-links.store';
import { TrackerLinksPort } from './tracker-links.port';

const serverError = () => new AppError({ status: 500, code: 'http.500' });

describe('[UC-04] ForecastLinkStore: the actual time of a forecast', () => {
  let port: FakeForecastsPort;
  let forecasts: ForecastStore;
  let store: ForecastLinkStore;

  beforeEach(async () => {
    port = new FakeForecastsPort([okForecast()]);
    configureStores([
      ForecastLinkStore,
      { provide: ForecastsPort, useValue: port },
      { provide: UnitStoragePort, useValue: new MemoryUnitStorage() },
      portOf(ProjectWorkdayPort, { getWorkdayMinutes: async () => 480 }),
    ]);
    forecasts = TestBed.inject(ForecastStore);
    store = TestBed.inject(ForecastLinkStore);
    await forecasts.load(PROJECT_ID, 'forecast-1');
  });

  it('links an issue and shows the forecast as the server now has it', async () => {
    await expect(store.link(PROJECT_ID, 'forecast-1', 'DEMO-5')).resolves.toBe(true);

    expect(store.current()?.issueKey).toBe('DEMO-5');
    expect(store.final()).toBe(false);
    expect(store.changes()).toBe(1);
  });

  it('takes the link away', async () => {
    await store.link(PROJECT_ID, 'forecast-1', 'DEMO-5');

    await expect(store.unlink(PROJECT_ID, 'forecast-1')).resolves.toBe(true);

    expect(store.current()).toBeNull();
    expect(store.changes()).toBe(2);
  });

  it('keeps the failure and the old link', async () => {
    port.failNext = new AppError({
      status: 400,
      code: 'validation.failed',
      fieldErrors: { issueKey: ['not_found'] },
    });

    await expect(store.link(PROJECT_ID, 'forecast-1', 'DEMO-5')).resolves.toBe(false);

    expect(store.error()?.fieldErrors).toEqual({ issueKey: ['not_found'] });
    expect(store.current()).toBeNull();
    store.clearError();
    expect(store.error()).toBeNull();
  });

  it('reads the forecast again when the actual time arrived meanwhile', async () => {
    port.put(okForecast({ link: completedLink(300, true) }));

    await store.unlink(PROJECT_ID, 'forecast-1');

    expect(store.error()?.code).toBe('forecast.already_resolved');
    expect(store.final()).toBe(true);
  });

  it('ignores a second command while one is running', async () => {
    const [first, second] = await Promise.all([
      store.link(PROJECT_ID, 'forecast-1', 'DEMO-5'),
      store.link(PROJECT_ID, 'forecast-1', 'DEMO-6'),
    ]);

    expect([first, second]).toEqual([true, false]);
  });
});

describe('[UC-04] ForecastExportStore: CSV export', () => {
  const exportCsv = vi.fn<ForecastExportPort['exportCsv']>();
  let store: ForecastExportStore;
  const file: ExportedFile = { name: 'f.csv', content: new Blob(['x']) };
  const query = exportQuery(NO_LIST_QUERY);

  beforeEach(() => {
    exportCsv.mockReset().mockResolvedValue(file);
    configureStores([ForecastExportStore, portOf(ForecastExportPort, { exportCsv })]);
    store = TestBed.inject(ForecastExportStore);
  });

  it('hands the file over and keeps nothing', async () => {
    const exporting = store.export(PROJECT_ID, query);
    expect(store.preparing()).toBe(true);

    await expect(exporting).resolves.toBe(file);
    expect(store.preparing()).toBe(false);
  });

  it('makes one file at a time', async () => {
    const both = await Promise.all([
      store.export(PROJECT_ID, query),
      store.export(PROJECT_ID, query),
    ]);

    expect(both).toEqual([file, null]);
    expect(exportCsv).toHaveBeenCalledOnce();
  });

  it('keeps the failure', async () => {
    exportCsv.mockRejectedValue(serverError());

    await expect(store.export(PROJECT_ID, query)).resolves.toBeNull();

    expect(store.error()?.code).toBe('http.500');
    expect(store.preparing()).toBe(false);
  });

  it('gives no file that is no longer wanted', async () => {
    const answer = deferred<ExportedFile>();
    exportCsv.mockReturnValue(answer.promise);
    const exporting = store.export(PROJECT_ID, query);

    store.reset();
    answer.resolve(file);

    await expect(exporting).resolves.toBeNull();
  });
});

describe('[UC-05] AccuracyStore: own accuracy', () => {
  const getMine = vi.fn<AccuracyPort['getMine']>();
  let store: AccuracyStore;
  const profile = (minSamples: number) => ({ minSamples }) as AccuracyProfile;

  beforeEach(() => {
    getMine.mockReset().mockResolvedValue(profile(5));
    configureStores([AccuracyStore, portOf(AccuracyPort, { getMine })]);
    store = TestBed.inject(AccuracyStore);
  });

  it('asks once and then shows the cached profile', async () => {
    await store.get(PROJECT_ID);
    await store.get(PROJECT_ID);

    expect(store.status()).toBe('ready');
    expect(getMine).toHaveBeenCalledOnce();
  });

  it('shows the cached profile while refreshing it, and keeps it on a failure', async () => {
    await store.get(PROJECT_ID);
    getMine.mockRejectedValueOnce(serverError());

    const refreshing = store.get(PROJECT_ID, true);
    expect(store.status()).toBe('ready');
    await refreshing;

    expect(store.profile()?.minSamples).toBe(5);
    expect(store.error()).toBeNull();
  });

  it('reports a failure when there is nothing to show', async () => {
    getMine.mockRejectedValue(serverError());

    await store.get(PROJECT_ID);

    expect(store.status()).toBe('error');
  });

  it('drops what it kept and asks again once the tracker account changes', async () => {
    await store.get(PROJECT_ID);
    getMine.mockResolvedValueOnce(profile(7));

    const reloading = store.reload(PROJECT_ID);
    expect(store.profile()).toBeNull();
    await reloading;

    expect(store.profile()?.minSamples).toBe(7);
    expect(getMine).toHaveBeenCalledTimes(2);
  });

  it('forgets the profiles when the user signs out', async () => {
    const session = await signIn();
    TestBed.tick();
    await store.get(PROJECT_ID);

    await session.logout();
    TestBed.tick();

    expect(store.profile()).toBeNull();
    expect(store.status()).toBe('idle');
  });
});

describe('[UC-05] TrackerLinksStore: own tracker account', () => {
  const people: readonly TrackerAccountCandidate[] = [{ id: 'acc-1', displayName: 'Some Person' }];
  /** Mocks of the port: the tests state which calls must happen and in what order. */
  const port = {
    getStatus: vi.fn<TrackerLinksPort['getStatus']>(),
    searchCandidates: vi.fn<TrackerLinksPort['searchCandidates']>(),
    claim: vi.fn<TrackerLinksPort['claim']>(),
    revoke: vi.fn<TrackerLinksPort['revoke']>(),
  };
  let store: TrackerLinksStore;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    port.getStatus.mockReset().mockResolvedValue({ linked: false });
    port.searchCandidates.mockReset().mockResolvedValue(people);
    port.claim.mockReset().mockResolvedValue({ linked: true });
    port.revoke.mockReset().mockResolvedValue(undefined);
    configureStores([TrackerLinksStore, portOf(TrackerLinksPort, port)]);
    store = TestBed.inject(TrackerLinksStore);
  });

  const find = async (text: string) => {
    store.search(PROJECT_ID, text);
    await vi.advanceTimersByTimeAsync(CANDIDATE_DEBOUNCE_MS);
  };

  it('counts the claims and revokes the server accepted, not the refused ones', async () => {
    port.claim.mockRejectedValueOnce(serverError());
    await store.claim(PROJECT_ID, 'acc-1');
    expect(store.changes()).toBe(0);

    await store.claim(PROJECT_ID, 'acc-1');
    await store.revoke(PROJECT_ID);

    expect(store.changes()).toBe(2);
  });

  it('knows whether the account is confirmed', async () => {
    await store.load(PROJECT_ID);

    expect(store.status()).toBe('ready');
    expect(store.linked()).toBe(false);
  });

  it('searches from three characters, once typing pauses', async () => {
    await find('so');
    expect(port.searchCandidates).not.toHaveBeenCalled();

    await find('som');

    expect(port.searchCandidates).toHaveBeenCalledExactlyOnceWith(PROJECT_ID, 'som');
    expect(store.candidates()).toEqual(people);
  });

  it('drops the names BEFORE the claim is sent', async () => {
    await find('som');
    port.claim.mockImplementation(async () => {
      expect(store.candidates()).toEqual([]);
      return { linked: true };
    });

    const outcome = await store.claim(PROJECT_ID, 'acc-1');

    expect(outcome.ok).toBe(true);
    expect(store.linked()).toBe(true);
  });

  it('keeps no name in the browser', async () => {
    await find('som');

    expect(JSON.stringify({ ...localStorage, ...sessionStorage })).not.toContain('Some Person');
  });

  it('ignores an answer that arrives after the names were cleared', async () => {
    const answer = deferred<readonly TrackerAccountCandidate[]>();
    port.searchCandidates.mockReturnValue(answer.promise);
    await find('som');

    store.clearCandidates();
    answer.resolve(people);
    await vi.advanceTimersByTimeAsync(0);

    expect(store.candidates()).toEqual([]);
    expect(store.searchStatus()).toBe('idle');
  });

  it('revokes the account', async () => {
    await store.load(PROJECT_ID);

    await store.revoke(PROJECT_ID);

    expect(store.linked()).toBe(false);
    expect(port.revoke).toHaveBeenCalledExactlyOnceWith(PROJECT_ID);
  });

  it('returns the failure of a claim', async () => {
    port.claim.mockRejectedValue(new AppError({ status: 409, code: 'tracker_link.account_taken' }));

    const outcome = await store.claim(PROJECT_ID, 'acc-1');

    expect(outcome).toMatchObject({ ok: false, error: { code: 'tracker_link.account_taken' } });
    expect(store.busy()).toBe(false);
  });

  it('forgets names and status when the user signs out', async () => {
    const session = await signIn();
    TestBed.tick();
    await find('som');

    await session.logout();
    TestBed.tick();

    expect(store.candidates()).toEqual([]);
    expect(store.linked()).toBeNull();
  });
});
