import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { AppError, FieldErrors, asAppError } from '../../domain/common/app-error';
import {
  EMPTY_DRAFT,
  SprintDraft,
  appendTasks,
  calculationKey,
  calculationOf,
  draftOf,
  moveShownTask,
  sameDraft,
} from '../../domain/sprints/sprint-draft';
import {
  SprintCalculation,
  SprintConfidence,
  SprintExcluded,
  SprintPlan,
  SprintResult,
  asSprintExcluded,
} from '../../domain/sprints/sprint-plan';
import { resetOnUserChange } from '../auth/reset-on-user-change';
import { SessionStore } from '../auth/session.store';
import { LoadStatus } from '../common/load-status';
import { Outcome } from '../common/outcome';
import { SprintPlansPort } from './sprint-plans.port';

/** The pause after the last change before the server is asked what the plan would give. */
export const PREVIEW_DEBOUNCE_MS = 400;

const NO_FORECASTABLE = 'sprint_plan.no_forecastable_items';
const CONCURRENCY = 'common.concurrency_conflict';
const NAME_TAKEN = 'sprint_plan.name_taken';

export type EditorStatus = LoadStatus | 'not-found';

/** A result together with what it was computed from. */
interface Calculated {
  readonly key: string;
  readonly capacityMinutes: number;
  readonly confidence: SprintConfidence;
  readonly result: SprintResult;
}

/** A preview that gave no result, and for which settings. */
interface PreviewFailure {
  readonly key: string;
  readonly error: AppError;
}

function calculatedOf(plan: SprintPlan): Calculated {
  const calculation: SprintCalculation = {
    capacityMinutes: plan.capacityMinutes,
    confidence: plan.confidence,
    iterations: plan.iterations,
    forecastIds: plan.forecastIds,
  };
  return {
    key: calculationKey(calculation),
    capacityMinutes: plan.capacityMinutes,
    confidence: plan.confidence,
    result: plan.result,
  };
}

/**
 * One plan being edited. The user's changes go to `draft`; every change of what the numbers depend
 * on asks the server for a preview after a pause (saving is a separate action). A saved plan shows
 * the result the server stored until something changes. Answers to older requests are ignored.
 */
@Injectable()
export class SprintEditorStore {
  private readonly port = inject(SprintPlansPort);
  private timer: ReturnType<typeof setTimeout> | null = null;
  private loadCounter = 0;
  private previewCounter = 0;
  /** Changes with the plan being edited: late answers to saving are dropped. */
  private generation = 0;
  private projectId: string | null = null;
  /** The plan that was just created: opening its address keeps what is on the screen. */
  private createdId: string | null = null;

  private readonly statusState = signal<EditorStatus>('idle');
  private readonly loadErrorState = signal<AppError | null>(null);
  private readonly savedState = signal<SprintPlan | null>(null);
  private readonly draftState = signal<SprintDraft>(EMPTY_DRAFT);
  private readonly calculatedState = signal<Calculated | null>(null);
  private readonly previewFailureState = signal<PreviewFailure | null>(null);
  private readonly savingState = signal(false);
  private readonly recomputingState = signal(false);
  private readonly fieldErrorsState = signal<FieldErrors>({});
  private readonly actionErrorState = signal<AppError | null>(null);

  readonly status = this.statusState.asReadonly();
  readonly loadError = this.loadErrorState.asReadonly();
  /** The plan as the server has it; `null` for a new one. */
  readonly saved = this.savedState.asReadonly();
  readonly draft = this.draftState.asReadonly();
  readonly saving = this.savingState.asReadonly();
  readonly recomputing = this.recomputingState.asReadonly();
  /** Errors of the fields of the last attempt to save. */
  readonly fieldErrors = this.fieldErrorsState.asReadonly();
  /** A failure of saving or recalculating that is not about a field. */
  readonly actionError = this.actionErrorState.asReadonly();

  private readonly calculation = computed(() =>
    calculationOf(this.draftState(), this.savedState()?.iterations ?? null),
  );
  private readonly key = computed(() => {
    const calculation = this.calculation();
    return calculation === null ? null : calculationKey(calculation);
  });

  /** There is something to calculate: a capacity and at least one task. */
  readonly canCalculate = computed(() => this.calculation() !== null);

  private readonly failure = computed(() => {
    const failure = this.previewFailureState();
    return failure !== null && failure.key === this.key() ? failure.error : null;
  });
  /** The preview of the current settings failed. */
  readonly previewError = this.failure;

  /**
   * The latest numbers; they may belong to settings of a moment ago (see `current`). `null` when
   * there is nothing to calculate or the current settings gave an error.
   */
  readonly calculated = computed(() =>
    this.calculation() === null || this.failure() !== null ? null : this.calculatedState(),
  );
  /** The numbers shown belong to the settings shown. */
  readonly current = computed(() => this.calculated()?.key === this.key());
  /** A preview is waited for. */
  readonly updating = computed(
    () => this.calculation() !== null && this.failure() === null && !this.current(),
  );

  /**
   * The tasks that take no part, as far as it is known: from the latest result, or from the error
   * that says none can.
   */
  readonly excluded = computed<readonly SprintExcluded[]>(() => {
    const ids = new Set(this.draftState().forecastIds);
    const failure = this.previewFailureState();
    const source =
      failure !== null && failure.error.code === NO_FORECASTABLE && failure.key === this.key()
        ? excludedOfError(failure.error)
        : (this.calculatedState()?.result.excluded ?? []);
    return source.filter((item) => ids.has(item.forecastId));
  });

  /** The tasks of the table, in the order of priority: every task not known to be excluded. */
  readonly taskIds = computed(() => {
    const excluded = new Set(this.excluded().map((item) => item.forecastId));
    return this.draftState().forecastIds.filter((id) => !excluded.has(id));
  });

  readonly isNew = computed(() => this.savedState() === null);
  readonly dirty = computed(() => {
    const saved = this.savedState();
    return !sameDraft(this.draftState(), saved === null ? EMPTY_DRAFT : draftOf(saved));
  });

  constructor() {
    resetOnUserChange(inject(SessionStore), () => this.reset());
    inject(DestroyRef).onDestroy(() => this.clearTimer());
  }

  /** Starts a new, empty plan. */
  openNew(projectId: string): void {
    this.reset();
    this.projectId = projectId;
    this.statusState.set('ready');
  }

  /** Opens a saved plan, discarding what was being edited. */
  async open(projectId: string, planId: string): Promise<void> {
    if (
      this.createdId === planId &&
      this.projectId === projectId &&
      this.savedState()?.id === planId
    ) {
      this.createdId = null;
      return;
    }
    this.reset();
    this.projectId = projectId;
    const requestId = this.loadCounter;
    this.statusState.set('loading');
    try {
      const plan = await this.port.get(projectId, planId);
      if (requestId !== this.loadCounter) {
        return;
      }
      this.show(plan);
    } catch (error) {
      if (requestId !== this.loadCounter) {
        return;
      }
      const appError = asAppError(error);
      this.loadErrorState.set(appError);
      this.statusState.set(appError.status === 404 ? 'not-found' : 'error');
    }
  }

  setName(name: string): void {
    this.draftState.update((draft) => ({ ...draft, name }));
    this.clearFieldError('name');
  }

  setCapacity(capacityMinutes: number | null): void {
    this.change({ capacityMinutes });
    this.clearFieldError('capacityMinutes');
  }

  setConfidence(confidence: SprintConfidence): void {
    this.change({ confidence });
  }

  addTasks(forecastIds: readonly string[]): void {
    this.change({ forecastIds: appendTasks(this.draftState().forecastIds, forecastIds) });
    this.clearFieldError('forecastIds');
  }

  removeTask(forecastId: string): void {
    this.change({
      forecastIds: this.draftState().forecastIds.filter((id) => id !== forecastId),
    });
    this.clearFieldError('forecastIds');
  }

  /** `from` and `to` are places among the tasks of the table (`taskIds`). */
  moveTask(from: number, to: number): void {
    const shown = new Set(this.taskIds());
    this.change({
      forecastIds: moveShownTask(this.draftState().forecastIds, (id) => shown.has(id), from, to),
    });
  }

  /** Asks again after a failed preview. */
  retryPreview(): void {
    this.previewFailureState.set(null);
    this.schedule(0);
  }

  /**
   * Saves the whole plan. A missing field is reported without asking the server. On success the
   * value is the saved plan; a failure is kept (`fieldErrors`, `actionError`) and returned.
   */
  async save(): Promise<Outcome<SprintPlan> | null> {
    const projectId = this.projectId;
    if (projectId === null || this.savingState()) {
      return null;
    }
    const draft = this.draftState();
    const name = draft.name.trim();
    const missing: Record<string, string[]> = {};
    if (name === '') {
      missing['name'] = ['required'];
    }
    if (draft.capacityMinutes === null) {
      missing['capacityMinutes'] = ['required'];
    }
    if (draft.forecastIds.length === 0) {
      missing['forecastIds'] = ['required'];
    }
    this.fieldErrorsState.set(missing);
    this.actionErrorState.set(null);
    const calculation = this.calculation();
    if (calculation === null || name === '') {
      return null;
    }
    const saved = this.savedState();
    const generation = this.generation;
    this.savingState.set(true);
    try {
      const state = { ...calculation, name };
      const plan =
        saved === null
          ? await this.port.create(projectId, state)
          : await this.port.update(projectId, saved.id, state);
      if (generation !== this.generation) {
        return null;
      }
      const editedMeanwhile = this.draftState() !== draft;
      this.savedState.set(plan);
      if (saved === null) {
        this.createdId = plan.id;
      }
      if (editedMeanwhile) {
        this.schedule(PREVIEW_DEBOUNCE_MS);
      } else {
        this.adopt(plan);
      }
      return { ok: true, value: plan };
    } catch (error) {
      if (generation !== this.generation) {
        return null;
      }
      const appError = asAppError(error);
      if (appError.code === NAME_TAKEN) {
        this.fieldErrorsState.set({ name: ['name_taken'] });
      } else if (Object.keys(appError.fieldErrors).length > 0) {
        this.fieldErrorsState.set(appError.fieldErrors);
        this.actionErrorState.set(appError);
      } else {
        this.actionErrorState.set(appError);
        if (appError.code === CONCURRENCY && saved !== null) {
          // What the user was saving stays on the screen: saving again is their decision.
          await this.reload(projectId, saved.id, appError, true);
        }
      }
      return { ok: false, error: appError };
    } finally {
      this.savingState.set(false);
    }
  }

  /**
   * Calculates the saved plan again from its forecasts as they are now. Unsaved changes stay, and
   * their preview is asked for again.
   */
  async recompute(): Promise<void> {
    const projectId = this.projectId;
    const saved = this.savedState();
    if (projectId === null || saved === null || this.recomputingState()) {
      return;
    }
    const generation = this.generation;
    const draft = this.draftState();
    const edited = this.dirty();
    this.recomputingState.set(true);
    this.actionErrorState.set(null);
    try {
      const plan = await this.port.recompute(projectId, saved.id);
      if (generation !== this.generation) {
        return;
      }
      this.takeServerPlan(plan, edited || this.draftState() !== draft);
    } catch (error) {
      if (generation !== this.generation) {
        return;
      }
      const appError = asAppError(error);
      this.actionErrorState.set(appError);
      if (appError.code === CONCURRENCY) {
        await this.reload(projectId, saved.id, appError, edited || this.draftState() !== draft);
      }
    } finally {
      this.recomputingState.set(false);
    }
  }

  reset(): void {
    this.clearTimer();
    this.generation++;
    this.loadCounter++;
    this.previewCounter++;
    this.projectId = null;
    this.createdId = null;
    this.statusState.set('idle');
    this.loadErrorState.set(null);
    this.savedState.set(null);
    this.draftState.set(EMPTY_DRAFT);
    this.calculatedState.set(null);
    this.previewFailureState.set(null);
    this.savingState.set(false);
    this.recomputingState.set(false);
    this.fieldErrorsState.set({});
    this.actionErrorState.set(null);
  }

  private show(plan: SprintPlan): void {
    this.savedState.set(plan);
    this.adopt(plan);
    this.statusState.set('ready');
  }

  /** The draft and the numbers become the saved ones; a preview under way no longer matters. */
  private adopt(plan: SprintPlan): void {
    this.clearTimer();
    this.previewCounter++;
    this.previewFailureState.set(null);
    this.draftState.set(draftOf(plan));
    this.calculatedState.set(calculatedOf(plan));
  }

  /**
   * A newer state of the saved plan. With `keepDraft` the user's unsaved changes stay, and their
   * preview is asked for again (what was previewed before is out of date); otherwise the plan is
   * shown as the server has it.
   */
  private takeServerPlan(plan: SprintPlan, keepDraft: boolean): void {
    this.savedState.set(plan);
    if (keepDraft) {
      this.calculatedState.set(null);
      this.previewFailureState.set(null);
      this.schedule(0);
    } else {
      this.adopt(plan);
    }
  }

  /** Someone changed the plan meanwhile: read it again, and keep saying why. */
  private async reload(
    projectId: string,
    planId: string,
    why: AppError,
    keepDraft: boolean,
  ): Promise<void> {
    const generation = this.generation;
    try {
      const plan = await this.port.get(projectId, planId);
      if (generation === this.generation) {
        this.takeServerPlan(plan, keepDraft);
        this.actionErrorState.set(why);
      }
    } catch {
      // The first error stays on the screen.
    }
  }

  private change(part: Partial<SprintDraft>): void {
    const before = this.key();
    this.draftState.update((draft) => ({ ...draft, ...part }));
    if (this.key() !== before) {
      this.schedule(PREVIEW_DEBOUNCE_MS);
    }
  }

  /** (Re)starts the pause before a preview; every change starts it again. */
  private schedule(delay: number): void {
    this.clearTimer();
    this.previewCounter++;
    this.actionErrorState.set(null);
    if (this.calculation() === null || this.current()) {
      return;
    }
    this.previewFailureState.update((failure) => (failure?.key === this.key() ? failure : null));
    if (this.failure() !== null) {
      return;
    }
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.preview();
    }, delay);
  }

  private async preview(): Promise<void> {
    const projectId = this.projectId;
    const calculation = this.calculation();
    if (projectId === null || calculation === null) {
      return;
    }
    const requestId = ++this.previewCounter;
    const key = calculationKey(calculation);
    try {
      const result = await this.port.preview(projectId, calculation);
      if (requestId !== this.previewCounter) {
        return;
      }
      this.previewFailureState.set(null);
      this.calculatedState.set({
        key,
        capacityMinutes: calculation.capacityMinutes,
        confidence: calculation.confidence,
        result,
      });
    } catch (error) {
      if (requestId === this.previewCounter) {
        this.previewFailureState.set({ key, error: asAppError(error) });
      }
    }
  }

  private clearFieldError(field: string): void {
    const current = this.fieldErrorsState();
    if (field in current) {
      const rest: Record<string, readonly string[]> = { ...current };
      delete rest[field];
      this.fieldErrorsState.set(rest);
    }
  }

  private clearTimer(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}

/** The tasks the error "no task can take part" names. */
function excludedOfError(error: AppError): readonly SprintExcluded[] {
  return (error.extras.excluded ?? []).flatMap((entry) => {
    const excluded = asSprintExcluded(entry);
    return excluded === null ? [] : [excluded];
  });
}
