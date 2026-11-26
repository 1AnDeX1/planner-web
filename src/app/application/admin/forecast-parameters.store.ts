import { Injectable, computed, inject, signal } from '@angular/core';
import { TextMode } from '../../domain/forecasts/forecast';
import {
  ParameterBounds,
  ParameterBoundsMap,
  ParameterGroup,
  ParameterValue,
  ParameterValues,
  TextIndex,
  changedOnly,
  groupOf,
  isDirty,
  orderedKeys,
  resetToDefault,
  weightSum,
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
  readonly group: ParameterGroup;
  /** The value differs from the default of the system. */
  readonly changedFromDefault: boolean;
  readonly errors: readonly string[];
  /** The limits of this parameter, when the server described them. */
  readonly bounds: ParameterBounds | undefined;
}

/**
 * The forecast parameters of one project and the values being edited. Values, defaults, the
 * bounds, the text mode and the state of the concept index all come from one read (`GET`); the bounds are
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
  private readonly textModeState = signal<TextMode>('words');
  private readonly availableModesState = signal<readonly TextMode[]>(['words']);
  private readonly textIndexState = signal<TextIndex | null>(null);
  private readonly savingModeState = signal(false);
  private readonly modeErrorState = signal<AppError | null>(null);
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
  /** The engine in use (`cluster`), as the server names it. */
  readonly engine = this.engineState.asReadonly();
  /** How the texts of issues are compared in this project. */
  readonly textMode = this.textModeState.asReadonly();
  /** `claude` is offered only when the server has a key for the concept service. */
  readonly availableTextModes = this.availableModesState.asReadonly();
  readonly textIndex = this.textIndexState.asReadonly();
  readonly savingMode = this.savingModeState.asReadonly();
  /** Why the text mode could not be switched (e.g. no key on the server). */
  readonly modeError = this.modeErrorState.asReadonly();
  readonly saving = this.savingState.asReadonly();
  readonly saveError = this.saveErrorState.asReadonly();
  readonly savedOnce = this.savedOnceState.asReadonly();

  readonly dirty = computed(() => isDirty(this.savedState(), this.draftState()));

  readonly rows = computed<readonly ParameterRow[]>(() => {
    const draft = this.draftState();
    const defaults = this.defaultsState();
    const bounds = this.boundsState();
    const errors = this.serverErrorsState();
    return orderedKeys(this.savedState()).map((key) => {
      const value = draft[key];
      const defaultValue = key in defaults ? defaults[key] : undefined;
      return {
        key,
        value,
        defaultValue,
        group: groupOf(key),
        changedFromDefault: defaultValue !== undefined && value !== defaultValue,
        errors: errors[key] ?? [],
        bounds: bounds[key],
      };
    });
  });

  readonly mainRows = computed(() => this.rows().filter((row) => row.group === 'main'));
  readonly advancedRows = computed(() => this.rows().filter((row) => row.group === 'advanced'));

  /** The sum of the three weights as typed (the server wants 1). */
  readonly weightSum = computed(() => weightSum(this.draftState()));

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
      this.textModeState.set(settings.textMode);
      this.availableModesState.set(settings.availableTextModes);
      this.textIndexState.set(settings.textIndex);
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
   * the values of the answer become the saved ones; the engine and the bounds do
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
      const values = await this.port.patch(projectId, { values: changes, textMode: null });
      this.savedState.set(values.values);
      this.draftState.set(values.values);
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

  /**
   * Switches the way texts are compared. The index of concepts is built by the server afterwards,
   * so the settings are read again to show how far it has got. A refusal is returned (and shown by
   * the page), nothing changes then.
   */
  async setTextMode(mode: TextMode): Promise<Outcome<null>> {
    const projectId = this.projectId;
    if (projectId === null || this.savingModeState()) {
      return { ok: false, error: asAppError(null) };
    }
    this.savingModeState.set(true);
    this.modeErrorState.set(null);
    try {
      const saved = await this.port.patch(projectId, { values: {}, textMode: mode });
      this.textModeState.set(saved.textMode);
      const settings = await this.port.get(projectId);
      this.textIndexState.set(settings.textIndex);
      this.availableModesState.set(settings.availableTextModes);
      return { ok: true, value: null };
    } catch (error) {
      const appError = asAppError(error);
      this.modeErrorState.set(appError);
      return { ok: false, error: appError };
    } finally {
      this.savingModeState.set(false);
    }
  }

  private edit(draft: ParameterValues): void {
    this.draftState.set(draft);
    this.serverErrorsState.set({});
    this.saveErrorState.set(null);
  }
}
