import { Injectable, computed, inject, signal } from '@angular/core';
import { AppError, FieldErrors } from '../../domain/common/app-error';
import { parseEstimateHours } from '../../domain/forecasts/estimate-input';
import { Forecast } from '../../domain/forecasts/forecast';
import { ForecastRequest } from '../../domain/forecasts/forecast-request';
import { ForecastStore } from './forecast.store';

/** Translation keys of the hints shown while the description lacks something that makes issues more alike. */
export const HINT_NO_COMPONENT = 'forecast.form.hints.noComponent';
export const HINT_NO_LABEL = 'forecast.form.hints.noLabel';

export interface BuiltRequest {
  /** `null` when a client-side check failed (see `errors`). */
  readonly request: ForecastRequest | null;
  readonly errors: FieldErrors;
}

/**
 * The state of the "new forecast" form. Provide it per page (`providers: [ForecastFormStore]`):
 * what the user typed is not kept after they leave. Field names in `errors` are the contract's
 * (`userEstimateMinutes` for the estimate typed in hours).
 */
@Injectable()
export class ForecastFormStore {
  private readonly forecasts = inject(ForecastStore);

  readonly title = signal('');
  readonly description = signal('');
  readonly issueType = signal<string | null>(null);
  readonly components = signal<readonly string[]>([]);
  readonly labels = signal<readonly string[]>([]);
  /** "My estimate" as typed, in hours; may use a comma. */
  readonly estimateHours = signal('');
  /** "I am confident in the task": off until the user says otherwise. */
  readonly confidentInTask = signal(false);

  private readonly submittingState = signal(false);
  private readonly fieldErrorsState = signal<FieldErrors>({});
  private readonly errorState = signal<AppError | null>(null);

  readonly submitting = this.submittingState.asReadonly();
  readonly fieldErrors = this.fieldErrorsState.asReadonly();
  /** A failure that is not about a field (network, server); the page offers to try again. */
  readonly error = this.errorState.asReadonly();

  /** Hints about what would make the forecast more precise (not errors). */
  readonly hints = computed<readonly string[]>(() => {
    const hints: string[] = [];
    if (this.components().length === 0) {
      hints.push(HINT_NO_COMPONENT);
    }
    if (this.labels().length === 0) {
      hints.push(HINT_NO_LABEL);
    }
    return hints;
  });

  /** Turns the fields into a request; only the fields of the contract go into it. */
  buildRequest(): BuiltRequest {
    const errors: Record<string, string[]> = {};
    const title = this.title().trim();
    if (title.length === 0) {
      errors['title'] = ['required'];
    }
    const issueType = this.issueType();
    if (issueType === null) {
      errors['issueType'] = ['required'];
    }
    const estimate = parseEstimateHours(this.estimateHours());
    if (estimate.kind === 'invalid') {
      errors['userEstimateMinutes'] = [estimate.code];
    }
    if (issueType === null || Object.keys(errors).length > 0) {
      return { request: null, errors };
    }
    const description = this.description().trim();
    return {
      request: {
        title,
        description: description.length > 0 ? description : null,
        issueType,
        components: this.components(),
        labels: this.labels(),
        userEstimateMinutes: estimate.kind === 'ok' ? estimate.minutes : null,
        confidentInTask: this.confidentInTask(),
      },
      errors,
    };
  }

  /**
   * Validates and sends the form. Returns the created forecast (the page opens it), or `null` when
   * something is wrong (see `fieldErrors` / `error`) or a submission is already running.
   */
  async submit(projectId: string): Promise<Forecast | null> {
    if (this.submittingState()) {
      return null;
    }
    const built = this.buildRequest();
    this.fieldErrorsState.set(built.errors);
    this.errorState.set(null);
    if (built.request === null) {
      return null;
    }
    this.submittingState.set(true);
    try {
      const outcome = await this.forecasts.create(projectId, built.request);
      if (outcome.ok) {
        return outcome.forecast;
      }
      const { error } = outcome;
      if (error.code === 'validation.failed' && Object.keys(error.fieldErrors).length > 0) {
        this.fieldErrorsState.set(error.fieldErrors);
      } else {
        this.errorState.set(error);
      }
      return null;
    } finally {
      this.submittingState.set(false);
    }
  }

  /** An error beside a field goes away as soon as the user edits that field. */
  clearFieldError(field: string): void {
    const current = this.fieldErrorsState();
    if (field in current) {
      const rest: Record<string, readonly string[]> = { ...current };
      delete rest[field];
      this.fieldErrorsState.set(rest);
    }
  }

  /** The issue types differ between projects: a type chosen in another project no longer applies. */
  clearIssueType(): void {
    this.issueType.set(null);
  }
}
