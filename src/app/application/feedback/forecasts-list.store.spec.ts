import { TestBed } from '@angular/core/testing';
import { AppError } from '../../domain/common/app-error';
import { AccuracyProfile } from '../../domain/feedback/accuracy';
import { ForecastListItem, ForecastListPage } from '../../domain/feedback/forecast-list-item';
import { deferred, flushPromises } from '../../../testing/deferred';
import {
  OTHER_PROJECT_ID,
  PROJECT_ID,
  completedLink,
  listItem,
} from '../../../testing/fixtures/forecast';
import { configureStores, portOf } from '../../../testing/store-kit';
import { ForecastsPort } from '../forecasts/forecasts.port';
import { AccuracyPort } from './accuracy.port';
import { ForecastsListStore, LIST_MAX_ROWS, LIST_PAGE_SIZE } from './forecasts-list.store';
import { SeenResultsStoragePort } from './seen-results-storage.port';

/** A server with `total` forecasts, a page at a time. */
function serverWith(items: readonly ForecastListItem[], total = items.length) {
  return async (_projectId: string, page: number, pageSize: number): Promise<ForecastListPage> => ({
    page,
    pageSize,
    totalCount: total,
    items: items.slice((page - 1) * pageSize, page * pageSize),
  });
}

const many = (count: number) =>
  Array.from({ length: count }, (_, index) =>
    listItem({
      id: `f-${index}`,
      title: `Task ${index}`,
      createdAt: new Date(2026, 0, 1, 0, count - index),
    }),
  );

describe('[UC-04] ForecastsListStore: "My forecasts"', () => {
  const list = vi.fn<ForecastsPort['list']>();
  const getMine = vi.fn<AccuracyPort['getMine']>();
  const seen = new Map<string, readonly string[]>();
  let store: ForecastsListStore;

  const profile = {
    minSamples: 5,
    forecasts: { status: 'ok', count: 9, withinRangeShare: 0.6, nominalCoverage: 0.7 },
  } as AccuracyProfile;

  beforeEach(() => {
    list.mockReset().mockImplementation(serverWith(many(3)));
    getMine.mockReset().mockResolvedValue(profile);
    seen.clear();
    configureStores([
      ForecastsListStore,
      portOf(ForecastsPort, { list }),
      portOf(AccuracyPort, { getMine }),
      {
        provide: SeenResultsStoragePort,
        // Fake storage: a map instead of the browser.
        useValue: {
          read: (id: string) => seen.get(id) ?? null,
          write: (id: string, ids: readonly string[]) => void seen.set(id, ids),
        } satisfies SeenResultsStoragePort,
      },
    ]);
    store = TestBed.inject(ForecastsListStore);
  });

  it('goes idle → loading → ready', async () => {
    expect(store.status()).toBe('idle');

    const loading = store.load(PROJECT_ID);
    expect(store.status()).toBe('loading');
    await loading;

    expect(store.status()).toBe('ready');
    expect(store.items()).toHaveLength(3);
    expect(store.truncated()).toBe(false);
  });

  it('reads page after page, one request at a time, in order', async () => {
    list.mockImplementation(serverWith(many(250)));

    await store.load(PROJECT_ID);

    // Mock expectation: exactly these three requests, in this order.
    expect(list.mock.calls).toEqual([
      [PROJECT_ID, 1, LIST_PAGE_SIZE],
      [PROJECT_ID, 2, LIST_PAGE_SIZE],
      [PROJECT_ID, 3, LIST_PAGE_SIZE],
    ]);
    expect(store.items()).toHaveLength(250);
  });

  it(`keeps at most ${LIST_MAX_ROWS} rows and says the list was cut`, async () => {
    list.mockImplementation(serverWith(many(1200)));

    await store.load(PROJECT_ID);

    expect(list).toHaveBeenCalledTimes(10);
    expect(store.items()).toHaveLength(LIST_MAX_ROWS);
    expect(store.total()).toBe(1200);
    expect(store.truncated()).toBe(true);
  });

  it('stops when the server has no more rows than it promised', async () => {
    list.mockImplementation(serverWith(many(100), 500));

    await store.load(PROJECT_ID);

    expect(list).toHaveBeenCalledTimes(2);
    expect(store.status()).toBe('ready');
  });

  it('knows an empty project', async () => {
    list.mockImplementation(serverWith([]));

    await store.load(PROJECT_ID);

    expect(store.isEmpty()).toBe(true);
  });

  it('keeps a failure as an error and loads again on request', async () => {
    list.mockRejectedValueOnce(new AppError({ status: 500, code: 'http.500' }));

    await store.load(PROJECT_ID);
    expect(store.status()).toBe('error');

    await store.load(PROJECT_ID);
    expect(store.status()).toBe('ready');
    expect(store.error()).toBeNull();
  });

  it('shows a page of rows and starts from the first page when the query changes', async () => {
    list.mockImplementation(serverWith(many(60)));
    await store.load(PROJECT_ID);

    store.setPage(2, 25);
    expect(store.rows()).toHaveLength(10);

    store.setQuery({ search: 'Task 1' });
    expect(store.pageIndex()).toBe(0);
    // "Task 1" and "Task 10" … "Task 19".
    expect(store.matching()).toHaveLength(11);
  });

  it('sorts and filters the rows it has without asking the server again', async () => {
    list.mockImplementation(
      serverWith([
        listItem({ id: 'a', createdAt: new Date(2026, 0, 2) }),
        listItem({ id: 'b', createdAt: new Date(2026, 0, 1), link: completedLink(1, true) }),
      ]),
    );
    await store.load(PROJECT_ID);

    store.setSort({ column: 'date', direction: 'asc' });
    expect(store.rows().map((row) => row.id)).toEqual(['b', 'a']);
    store.setQuery({ filter: 'withFact' });
    expect(store.rows().map((row) => row.id)).toEqual(['b']);

    expect(list).toHaveBeenCalledOnce();
  });

  it('forgets the search of the previous project but keeps it on reload', async () => {
    await store.load(PROJECT_ID);
    store.setQuery({ search: 'x' });

    await store.load(PROJECT_ID);
    expect(store.query().search).toBe('x');

    await store.load(OTHER_PROJECT_ID);
    expect(store.query().search).toBe('');
  });

  it('takes the summary figures from the API', async () => {
    await store.load(PROJECT_ID);
    await flushPromises();

    expect(store.summary()).toEqual({
      status: 'ready',
      forecasts: profile.forecasts,
      minSamples: 5,
    });
  });

  it('shows the list although the summary failed', async () => {
    getMine.mockRejectedValue(new AppError({ status: 500, code: 'x' }));

    await store.load(PROJECT_ID);
    await flushPromises();

    expect(store.status()).toBe('ready');
    expect(store.summary()).toEqual({ status: 'unavailable' });
  });

  it('marks the facts that appeared since the last visit', async () => {
    list.mockImplementation(
      serverWith([
        listItem({ id: 'old', link: completedLink(1, true) }),
        listItem({ id: 'new', link: completedLink(1, true) }),
      ]),
    );
    seen.set(PROJECT_ID, ['old']);

    await store.load(PROJECT_ID);

    expect([...store.fresh()]).toEqual(['new']);
    expect(seen.get(PROJECT_ID)).toEqual(['old', 'new']);
  });

  it('ignores a late answer after the project was changed', async () => {
    const slow = deferred<ForecastListPage>();
    list.mockReturnValueOnce(slow.promise);

    const first = store.load(PROJECT_ID);
    await store.load(OTHER_PROJECT_ID);
    slow.resolve({ page: 1, pageSize: 100, totalCount: 1, items: [listItem({ id: 'late' })] });
    await first;

    expect(store.items().map((item) => item.id)).not.toContain('late');
  });

  it('forgets everything on reset and ignores what is still on its way', async () => {
    const slow = deferred<ForecastListPage>();
    list.mockReturnValueOnce(slow.promise);

    const loading = store.load(PROJECT_ID);
    store.reset();
    slow.resolve({ page: 1, pageSize: 100, totalCount: 1, items: [listItem()] });
    await loading;

    expect(store.status()).toBe('idle');
    expect(store.items()).toEqual([]);
  });
});
