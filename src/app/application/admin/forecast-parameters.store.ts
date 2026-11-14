import { Injectable, computed, inject, signal } from '@angular/core';
import {
  ActiveMap,
  ParameterBounds,
  ParameterBoundsMap,
  ParameterValue,
  ParameterValues,
  changedOnly,
  isActiveKey,
  isDirty,
  orderedKeys,
  resetToDefault,
} from '../../domain/admin/forecast-parameters';
import { AppError, FieldErrors, asAppError } from '../../domain/common/app-error';
import { LoadStatus } from '../common/load-status';
import { Outcome } from '../common/outcome';
import { ForecastParametersPort } from './forecast-parameters.port';

const CONFLICT = 'common.concurrency_conflict';

/** A parameter as the page shows it. */
export interface ParameterRow {
  readonly key: string;
  readonly value: ParameterValue;
  readonly defaultValue: ParameterValue | undefined;
  readonly active: boolean;
  /** The value differs from the default of the system. */
  readonly changedFromDefault: boolean;
  readonly errors: readonly string[];
  /** The limits of this parameter, when the server described them. */
  readonly bounds: ParameterBounds | undefined;
}

/**
 * The forecast parameters of one project and the values being edited. Values, defaults, which
 * keys the current engine reads and the bounds all come from one read (`GET`); the bounds are
 * hints only, the cross-field rules (a lower threshold below the higher one, ...) are the
 * server's, and saving is never blocked on the client because of them.
 */
@Injectable()
export class ForecastParametersStore {
  private readonly port = inject(ForecastParametersPort);
  private requestCounter = 0;
  private projectId: string | null = null;

  private readonly statusState = signal<LoadStatus>('idle');
  private readonly errorState = signal<AppError | null>(null);
  private readonly savedState = signal<ParameterValues>({});
  private readonly draftState = signal<ParameterValues>({});
  private readonly defaultsState = signal<ParameterValues>({});
  private readonly engineState = signal<string | null>(null);
  private readonly activeState = signal<ActiveMap>({});
  private readonly boundsState = signal<ParameterBoundsMap>({});
  private readonly savingState = signal(false);
  private readonly saveErrorState = signal<AppError | null>(null);
  private readonly serverErrorsState = signal<FieldErrors>({});
  private readonly savedOnceState = signal(false);

  readonly status = this.statusState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly saved = this.savedState.asReadonly();
  readonly draft = this.draftState.asReadonly();
  readonly defaults = this.defaultsState.asReadonly();
  /** The engine in use (`simple`, ...), as the server names it. */
  readonly engine = this.engineState.asReadonly();
  readonly saving = this.savingState.asReadonly();
  readonly saveError = this.saveErrorState.asReadonly();
  readonly savedOnce = this.savedOnceState.asReadonly();

  readonly dirty = computed(() => isDirty(this.savedState(), this.draftState()));

  readonly rows = computed<readonly ParameterRow[]>(() => {
    const draft = this.draftState();
    const defaults = this.defaultsState();
    const active = this.activeState();
    const bounds = this.boundsState();
    const errors = this.serverErrorsState();
    return orderedKeys(this.savedState()).map((key) => {
      const value = key in draft ? draft[key] : null;
      const defaultValue = key in defaults ? defaults[key] : undefined;
      return {
        key,
        value,
        defaultValue,
        active: isActiveKey(active, key),
        changedFromDefault: defaultValue !== undefined && value !== defaultValue,
        errors: errors[key] ?? [],
        bounds: bounds[key],
      };
    });
  });

  /** Codes on a key the page has no field for (a general problem of the request). */
  readonly generalCodes = computed<readonly string[]>(() => {
    const shown = new Set(Object.keys(this.savedState()));
    const codes: string[] = [];
    for (const [key, list] of Object.entries(this.serverErrorsState())) {
      if (!shown.has(key)) {
        codes.push(...list);
      }
    }
    return [...new Set(codes)];
  });

  /** Reads the values, the defaults, which keys the engine reads and their bounds. Writes nothing. */
  async load(projectId: string): Promise<void> {
    const requestId = ++this.requestCounter;
    this.projectId = projectId;
    this.statusState.set('loading');
    this.errorState.set(null);
    this.saveErrorState.set(null);
    this.serverErrorsState.set({});
    this.savedOnceState.set(false);
    try {
      const settings = await this.port.get(projectId);
      if (requestId !== this.requestCounter) {
        return;
      }
      this.savedState.set(settings.values);
      this.draftState.set(settings.values);
      this.defaultsState.set(settings.defaults);
      this.engineState.set(settings.engine);
      this.activeState.set(settings.active);
      this.boundsState.set(settings.bounds);
      this.statusState.set('ready');
    } catch (error) {
      if (requestId !== this.requestCounter) {
        return;
      }
      this.errorState.set(asAppError(error));
      this.statusState.set('error');
    }
  }

  /** `null` is a value only for a parameter that allows it (the server says which). */
  setValue(key: string, value: ParameterValue): void {
    this.edit({ ...this.draftState(), [key]: value });
  }

  resetKey(key: string): void {
    this.edit(resetToDefault(this.draftState(), this.defaultsState(), key));
  }

  /** Throws away the edits. */
  reset(): void {
    this.edit(this.savedState());
  }

  /**
   * Saves only the parameters that changed (a partial update, merged by the server). On success
   * the values of the answer become the saved ones; the engine, the active keys and the bounds do
   * not change from a save, so they stay as they were read.
   */
  async save(): Promise<Outcome<null>> {
    const projectId = this.projectId;
    const changes = changedOnly(this.savedState(), this.draftState());
    if (projectId === null || Object.keys(changes).length === 0) {
      return { ok: false, error: asAppError(null) };
    }
    this.savingState.set(true);
    this.saveErrorState.set(null);
    try {
      const values = await this.port.patch(projectId, changes);
      this.savedState.set(values);
      this.draftState.set(values);
      this.serverErrorsState.set({});
      this.savedOnceState.set(true);
      return { ok: true, value: null };
    } catch (error) {
      const appError = asAppError(error);
      if (appError.code === CONFLICT) {
        await this.load(projectId);
      }
      this.serverErrorsState.set(appError.fieldErrors);
      this.saveErrorState.set(appError);
      return { ok: false, error: appError };
    } finally {
      this.savingState.set(false);
    }
  }

  private edit(draft: ParameterValues): void {
    this.draftState.set(draft);
    this.serverErrorsState.set({});
    this.saveErrorState.set(null);
  }
}
