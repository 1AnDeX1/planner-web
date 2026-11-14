import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { formatDate } from '../../../domain/common/date-format';
import { DurationUnit } from '../../../domain/common/duration';
import { formatPercent } from '../../../domain/common/percent';
import { safeTrackerUrl, weightShare } from '../../../domain/forecasts/analog';
import { Analog, WeightHint } from '../../../domain/forecasts/forecast';
import { whySimilarKey, whySimilarValue } from '../../../domain/forecasts/why-similar';
import { DurationText } from '../../shared/duration-text';

const HINTS: readonly WeightHint[] = ['less', 'normal', 'more'];

/**
 * One analog: the issue it is based on, how alike it is, how long it really took (as the API
 * reports it), why it is similar and how much it counts. The API gives no assignee, so none is
 * shown. The raw `contribution` of the distance is deliberately not shown.
 */
@Component({
  selector: 'app-analog-card',
  imports: [MatButton, MatButtonToggle, MatButtonToggleGroup, MatIcon, TranslocoPipe],
  templateUrl: './analog-card.component.html',
  styleUrl: './analog-card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AnalogCardComponent {
  private readonly transloco = inject(TranslocoService);
  private readonly durations = inject(DurationText);

  readonly analog = input.required<Analog>();
  /** The largest weight of the list: the weight bar is drawn against it. */
  readonly maxWeight = input<number>(0);
  readonly unit = input<DurationUnit>('hours');
  readonly workdayMinutes = input<number>(480);
  readonly highlighted = input<boolean>(false);

  readonly exclude = output<void>();
  readonly restore = output<void>();
  readonly hintChange = output<WeightHint>();
  readonly open = output<void>();

  protected readonly hints = HINTS;

  protected readonly trackerUrl = computed(() => safeTrackerUrl(this.analog().url));
  protected readonly similarity = computed(() => formatPercent(this.analog().similarity));
  protected readonly activeTime = computed(() => this.duration(this.analog().activeMinutes));
  protected readonly estimate = computed(() => {
    const minutes = this.analog().originalEstimateMinutes;
    return minutes === null ? null : this.duration(minutes);
  });
  protected readonly completed = computed(() => formatDate(this.analog().completedAt));
  protected readonly weightPercent = computed(() =>
    Math.round(weightShare(this.analog().weight, this.maxWeight()) * 100),
  );
  protected readonly weightText = computed(() => `${this.weightPercent()} %`);

  protected readonly reasonText = computed(() => {
    const reason = this.analog().exclusionReason;
    return reason === null ? null : this.transloco.translate(`analogs.reasons.${reason}`);
  });

  protected readonly chips = computed(() =>
    this.analog().whySimilar.map((reason) =>
      this.transloco.translate(whySimilarKey(reason.code), { value: whySimilarValue(reason) }),
    ),
  );

  /** A click on the card (not on one of its controls) opens the panel with the details. */
  protected onCardClick(event: MouseEvent): void {
    const target = event.target;
    if (target instanceof Element && target.closest('a, button, mat-button-toggle-group')) {
      return;
    }
    this.open.emit();
  }

  /** Enter on the card itself (not on a control inside it) opens the details, as a click does. */
  protected onCardEnter(event: Event): void {
    if (event.target === event.currentTarget) {
      this.open.emit();
    }
  }

  private duration(minutes: number): string {
    return this.durations.format(minutes, this.unit(), this.workdayMinutes());
  }
}
