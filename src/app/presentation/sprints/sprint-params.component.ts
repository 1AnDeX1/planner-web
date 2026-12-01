import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { ErrorStateMatcher } from '@angular/material/core';
import { MatError, MatFormField, MatHint, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { FieldErrors } from '../../domain/common/app-error';
import { DurationUnit } from '../../domain/common/duration';
import { formatPercent } from '../../domain/common/percent';
import {
  CapacityFactors,
  capacityFromFactors,
  formatCapacity,
  parseCapacity,
} from '../../domain/sprints/capacity-input';
import {
  PLAN_NAME_MAX,
  SPRINT_CONFIDENCES,
  SprintConfidence,
} from '../../domain/sprints/sprint-plan';
import { DurationText } from '../shared/duration-text';
import { describeFieldError } from '../shared/error-message';

/**
 * The settings of a plan: its name, the capacity (typed in the chosen unit, or worked out from
 * people, days and the share of time) and how sure the recommendation has to be.
 */
@Component({
  selector: 'app-sprint-params',
  imports: [
    FormsModule,
    MatButton,
    MatButtonToggle,
    MatButtonToggleGroup,
    MatError,
    MatFormField,
    MatHint,
    MatInput,
    MatLabel,
    TranslocoPipe,
  ],
  templateUrl: './sprint-params.component.html',
  styleUrl: './sprint-params.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SprintParamsComponent {
  private readonly transloco = inject(TranslocoService);
  private readonly durations = inject(DurationText);

  readonly name = input.required<string>();
  readonly capacityMinutes = input.required<number | null>();
  readonly confidence = input.required<SprintConfidence>();
  readonly unit = input.required<DurationUnit>();
  readonly workdayMinutes = input.required<number>();
  /** The working day is not known yet: days are a rough guide. */
  readonly workdayApproximate = input(false);
  /** Errors of the last attempt to save, by field. */
  readonly errors = input<FieldErrors>({});

  readonly nameChange = output<string>();
  readonly capacityChange = output<number | null>();
  readonly confidenceChange = output<SprintConfidence>();
  readonly unitChange = output<DurationUnit>();

  protected readonly nameMax = PLAN_NAME_MAX;
  protected readonly confidences = SPRINT_CONFIDENCES;
  protected readonly standalone = { standalone: true };

  protected readonly capacityText = signal('');
  private readonly invalidCapacity = signal<string | null>(null);
  protected readonly factors = signal<CapacityFactors>({
    people: '',
    days: '',
    sharePercent: '',
  });

  protected readonly fromFactors = computed(() =>
    capacityFromFactors(this.factors(), this.workdayMinutes()),
  );
  protected readonly fromFactorsText = computed(() => {
    const minutes = this.fromFactors();
    return minutes === null
      ? null
      : this.durations.format(minutes, this.unit(), this.workdayMinutes());
  });
  protected readonly workdayText = computed(() =>
    this.durations.format(this.workdayMinutes(), 'hours'),
  );

  protected readonly nameError = computed(() => {
    const code = this.errors()['name']?.[0];
    if (code === undefined) {
      return null;
    }
    // The name that is taken has no field code in the contract: its error code says it.
    return code === 'name_taken'
      ? this.transloco.translate('errors.sprint_plan.name_taken')
      : describeFieldError(this.transloco, code);
  });
  protected readonly capacityError = computed(() => {
    const code = this.invalidCapacity() ?? this.errors()['capacityMinutes']?.[0] ?? null;
    return code === null ? null : describeFieldError(this.transloco, code);
  });

  protected readonly nameMatcher: ErrorStateMatcher = {
    isErrorState: () => this.nameError() !== null,
  };
  protected readonly capacityMatcher: ErrorStateMatcher = {
    isErrorState: () => this.capacityError() !== null,
  };

  constructor() {
    // The text follows the capacity when it changes from outside (a plan was opened, the unit was
    // switched, the calculator was used); a value the user is still typing is left alone.
    let lastUnit: DurationUnit | null = null;
    let lastWorkday = 0;
    effect(() => {
      const minutes = this.capacityMinutes();
      const unit = this.unit();
      const workday = this.workdayMinutes();
      untracked(() => {
        const rescaled = unit !== lastUnit || workday !== lastWorkday;
        lastUnit = unit;
        lastWorkday = workday;
        const parsed = parseCapacity(this.capacityText(), unit, workday);
        const same =
          (parsed.kind === 'ok' && parsed.minutes === minutes) ||
          // An empty or unfinished text stands for "no capacity".
          (parsed.kind !== 'ok' && minutes === null);
        if (!same || (rescaled && minutes !== null)) {
          this.capacityText.set(formatCapacity(minutes, unit, workday));
          this.invalidCapacity.set(null);
        }
      });
    });
  }

  protected typedCapacity(text: string): void {
    this.capacityText.set(text);
    const parsed = parseCapacity(text, this.unit(), this.workdayMinutes());
    this.invalidCapacity.set(parsed.kind === 'invalid' ? parsed.code : null);
    this.capacityChange.emit(parsed.kind === 'ok' ? parsed.minutes : null);
  }

  protected setFactor(factor: keyof CapacityFactors, value: string): void {
    this.factors.update((factors) => ({ ...factors, [factor]: value }));
  }

  protected useFactors(): void {
    const minutes = this.fromFactors();
    if (minutes !== null) {
      this.capacityChange.emit(minutes);
    }
  }

  protected percent(confidence: number): string {
    return formatPercent(confidence);
  }
}
