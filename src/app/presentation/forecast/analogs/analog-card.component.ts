import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { formatDate } from '../../../domain/common/date-format';
import { DurationUnit } from '../../../domain/common/duration';
import { formatPercent } from '../../../domain/common/percent';
import { safeTrackerUrl } from '../../../domain/forecasts/analog';
import { Analog } from '../../../domain/forecasts/forecast';
import { DurationText } from '../../shared/duration-text';

/**
 * One analog: the issue it is based on, how alike it is, how long it took (the logged time
 * or the estimate, as the API reports it) and how alike it is in text, labels and area. The API gives
 * no assignee, so none is shown.
 */
@Component({
  selector: 'app-analog-card',
  imports: [MatButton, MatIcon, TranslocoPipe],
  templateUrl: './analog-card.component.html',
  styleUrl: './analog-card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AnalogCardComponent {
  private readonly transloco = inject(TranslocoService);
  private readonly durations = inject(DurationText);

  readonly analog = input.required<Analog>();
  readonly unit = input<DurationUnit>('hours');
  readonly workdayMinutes = input<number>(480);
  readonly highlighted = input<boolean>(false);

  readonly exclude = output<void>();
  readonly restore = output<void>();
  readonly open = output<void>();

  protected readonly trackerUrl = computed(() => safeTrackerUrl(this.analog().url));
  protected readonly similarity = computed(() => formatPercent(this.analog().similarity));
  protected readonly targetTime = computed(() => this.duration(this.analog().targetMinutes));
  protected readonly sourceText = computed(() =>
    this.transloco.translate(`analogs.source.${this.analog().targetSource}`),
  );
  protected readonly estimate = computed(() => {
    const minutes = this.analog().originalEstimateMinutes;
    return minutes === null ? null : this.duration(minutes);
  });
  protected readonly completed = computed(() => formatDate(this.analog().completedAt));
  protected readonly reasonText = computed(() => {
    const reason = this.analog().exclusionReason;
    return reason === null ? null : this.transloco.translate(`analogs.reasons.${reason}`);
  });

  /** The cosines of the three blocks as percentages, when the API gave them. */
  protected readonly breakdown = computed(() => {
    const why = this.analog().whySimilar;
    if (why === null) {
      return null;
    }
    return [
      { key: 'text', percent: formatPercent(why.text) },
      { key: 'labels', percent: formatPercent(why.labels) },
      { key: 'area', percent: formatPercent(why.area) },
    ];
  });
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
