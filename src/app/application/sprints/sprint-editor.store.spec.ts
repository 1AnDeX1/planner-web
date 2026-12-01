import { TestBed } from '@angular/core/testing';
import { AppError } from '../../domain/common/app-error';
import { SprintPlan, SprintResult } from '../../domain/sprints/sprint-plan';
import { deferred } from '../../../testing/deferred';
import { FakeSprintPlansPort } from '../../../testing/fake-sprint-plans.port';
import { PROJECT_ID } from '../../../testing/fixtures/forecast';
import { sprintPlan, sprintResult } from '../../../testing/fixtures/sprint';
import { configureStores, signIn } from '../../../testing/store-kit';
import { PREVIEW_DEBOUNCE_MS, SprintEditorStore } from './sprint-editor.store';
import { SprintPlansPort } from './sprint-plans.port';

describe('[UC-11] SprintEditorStore: planning a sprint', () => {
  let port: FakeSprintPlansPort;
  let store: SprintEditorStore;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    port = new FakeSprintPlansPort([sprintPlan()]);
    configureStores([SprintEditorStore, { provide: SprintPlansPort, useValue: port }]);
    store = TestBed.inject(SprintEditorStore);
  });

  const pause = (ms = PREVIEW_DEBOUNCE_MS) => vi.advanceTimersByTimeAsync(ms);
  const newPlan = () => {
    store.openNew(PROJECT_ID);
    store.setName('Next sprint');
    store.addTasks(['forecast-1', 'forecast-2']);
    store.setCapacity(4800);
  };

  describe('preview', () => {
    it('asks nothing while there is no capacity or no task', async () => {
      store.openNew(PROJECT_ID);
      store.addTasks(['forecast-1']);
      await pause();

      expect(port.previews).toEqual([]);
      expect(store.canCalculate()).toBe(false);
      expect(store.calculated()).toBeNull();
    });

    it('asks once, after a pause that every change restarts', async () => {
      newPlan();
      await pause(PREVIEW_DEBOUNCE_MS - 1);
      store.setConfidence(0.7);
      await pause(PREVIEW_DEBOUNCE_MS - 1);
      expect(port.previews).toEqual([]);
      expect(store.updating()).toBe(true);

      await pause(1);

      expect(port.previews).toEqual([
        {
          capacityMinutes: 4800,
          confidence: 0.7,
          iterations: null,
          forecastIds: ['forecast-1', 'forecast-2'],
        },
      ]);
      expect(store.current()).toBe(true);
      expect(store.updating()).toBe(false);
    });

    it('does not ask again when only the name changes', async () => {
      newPlan();
      await pause();

      store.setName('Another name');
      await pause();

      expect(port.previews).toHaveLength(1);
    });

    it('asks again when the capacity, the order or the tasks change', async () => {
      newPlan();
      await pause();

      store.setCapacity(2400);
      await pause();
      store.moveTask(1, 0);
      await pause();
      store.removeTask('forecast-1');
      await pause();

      expect(port.previews.map((item) => item.forecastIds)).toEqual([
        ['forecast-1', 'forecast-2'],
        ['forecast-1', 'forecast-2'],
        ['forecast-2', 'forecast-1'],
        ['forecast-2'],
      ]);
    });

    it('ignores the answer to older settings', async () => {
      const slow = deferred<SprintResult>();
      vi.spyOn(port, 'preview')
        .mockReturnValueOnce(slow.promise)
        .mockResolvedValue(sprintResult(['forecast-1'], { pFit: 0.5 }));
      newPlan();
      await pause();
      store.setCapacity(100);
      await pause();

      slow.resolve(sprintResult(['forecast-1'], { pFit: 0.99 }));
      await pause(0);

      expect(store.calculated()?.result.pFit).toBe(0.5);
    });

    it('shows no numbers after a failure, until asked again', async () => {
      vi.spyOn(port, 'preview').mockRejectedValueOnce(
        new AppError({ status: 429, code: 'rate.limited' }),
      );
      newPlan();
      await pause();

      expect(store.previewError()?.code).toBe('rate.limited');
      expect(store.calculated()).toBeNull();
      expect(store.updating()).toBe(false);

      store.retryPreview();
      await pause(0);
      expect(store.calculated()).not.toBeNull();
    });

    it('lists the tasks excluded by the result', async () => {
      vi.spyOn(port, 'preview').mockResolvedValue(
        sprintResult(['forecast-1'], {
          excluded: [
            { forecastId: 'forecast-2', position: 2, reason: 'refused', abstainReason: null },
          ],
        }),
      );
      newPlan();
      await pause();

      expect(store.excluded().map((item) => item.forecastId)).toEqual(['forecast-2']);
      expect(store.taskIds()).toEqual(['forecast-1']);
    });

    it('takes the excluded tasks from the error when none can take part', async () => {
      vi.spyOn(port, 'preview').mockRejectedValue(
        new AppError({
          status: 409,
          code: 'sprint_plan.no_forecastable_items',
          excluded: [
            { forecastId: 'forecast-1', position: 1, reason: 'sampleUnavailable' },
            { forecastId: 'forecast-2', position: 2, reason: 'refused' },
            { junk: true },
          ],
        }),
      );
      newPlan();
      await pause();

      expect(store.excluded()).toHaveLength(2);
      expect(store.taskIds()).toEqual([]);
      expect(store.calculated()).toBeNull();
    });
  });

  describe('saved plans', () => {
    it('shows the stored result without a preview', async () => {
      await store.open(PROJECT_ID, 'plan-1');
      await pause();

      expect(store.status()).toBe('ready');
      expect(store.calculated()?.result).toEqual(sprintPlan().result);
      expect(store.dirty()).toBe(false);
      expect(port.previews).toEqual([]);
    });

    it.each([
      [404, 'not-found'],
      [500, 'error'],
    ])('reads a failure with status %i as "%s"', async (status, expected) => {
      vi.spyOn(port, 'get').mockRejectedValue(new AppError({ status, code: 'x' }));

      await store.open(PROJECT_ID, 'plan-1');

      expect(store.status()).toBe(expected);
    });

    it('ignores a plan that arrives after another was opened', async () => {
      const slow = deferred<SprintPlan>();
      vi.spyOn(port, 'get').mockReturnValueOnce(slow.promise);
      const first = store.open(PROJECT_ID, 'plan-9');
      await store.open(PROJECT_ID, 'plan-1');

      slow.resolve(sprintPlan({ id: 'plan-9', name: 'Late' }));
      await first;

      expect(store.saved()?.id).toBe('plan-1');
    });

    it('is stale until it is recalculated', async () => {
      vi.spyOn(port, 'get').mockResolvedValue(sprintPlan({ isStale: true }));
      await store.open(PROJECT_ID, 'plan-1');
      expect(store.saved()?.isStale).toBe(true);

      await store.recompute();

      expect(store.saved()?.isStale).toBe(false);
    });

    it('keeps unsaved changes when recalculating and previews them again', async () => {
      await store.open(PROJECT_ID, 'plan-1');
      store.setCapacity(1200);
      await pause();

      await store.recompute();
      await pause(0);

      expect(store.draft().capacityMinutes).toBe(1200);
      expect(store.dirty()).toBe(true);
      expect(port.previews).toHaveLength(2);
    });
  });

  describe('saving', () => {
    it('reports the missing fields without asking the server', async () => {
      const create = vi.spyOn(port, 'create');
      store.openNew(PROJECT_ID);

      await expect(store.save()).resolves.toBeNull();

      expect(store.fieldErrors()).toEqual({
        name: ['required'],
        capacityMinutes: ['required'],
        forecastIds: ['required'],
      });
      expect(create).not.toHaveBeenCalled();
    });

    it('creates the plan and keeps showing it when its address opens', async () => {
      const get = vi.spyOn(port, 'get');
      newPlan();

      const outcome = await store.save();

      expect(outcome).toMatchObject({ ok: true, value: { name: 'Next sprint' } });
      expect(store.dirty()).toBe(false);
      expect(store.isNew()).toBe(false);
      await store.open(PROJECT_ID, 'plan-new-1');
      expect(get).not.toHaveBeenCalled();
    });

    it('updates the saved plan', async () => {
      await store.open(PROJECT_ID, 'plan-1');
      store.setName('Renamed');

      await store.save();

      expect(store.saved()?.name).toBe('Renamed');
    });

    it('puts a taken name beside the field', async () => {
      newPlan();
      store.setName('Sprint 1');

      const outcome = await store.save();

      expect(outcome?.ok).toBe(false);
      expect(store.fieldErrors()).toEqual({ name: ['name_taken'] });
      store.setName('Sprint 2');
      expect(store.fieldErrors()).toEqual({});
    });

    it('after a conflict reads the plan again and keeps what was being saved', async () => {
      await store.open(PROJECT_ID, 'plan-1');
      store.setName('Mine');
      vi.spyOn(port, 'update').mockRejectedValue(
        new AppError({ status: 409, code: 'common.concurrency_conflict' }),
      );
      const get = vi.spyOn(port, 'get');

      await store.save();

      expect(get).toHaveBeenCalledOnce();
      expect(store.draft().name).toBe('Mine');
      expect(store.actionError()?.code).toBe('common.concurrency_conflict');
    });
  });

  it('forgets the plan when the user signs out', async () => {
    const session = await signIn();
    TestBed.tick();
    await store.open(PROJECT_ID, 'plan-1');

    await session.logout();
    TestBed.tick();

    expect(store.saved()).toBeNull();
    expect(store.status()).toBe('idle');
  });
});
