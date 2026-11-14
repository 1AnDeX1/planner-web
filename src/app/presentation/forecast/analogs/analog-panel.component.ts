import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogClose } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AnalogDetailStore } from '../../../application/forecasts/analog-detail.store';
import { formatDate } from '../../../domain/common/date-format';
import { DurationUnit } from '../../../domain/common/duration';
import { safeTrackerUrl } from '../../../domain/forecasts/analog';
import { Analog } from '../../../domain/forecasts/forecast';
import { calendarMinutesBetween } from '../../../domain/forecasts/issue';
import { DurationText } from '../../shared/duration-text';
import { ErrorStateComponent } from '../../shared/error-state/error-state.component';
import { StatusTimelineComponent } from '../../shared/status-timeline/status-timeline.component';
import { TermTooltipComponent } from '../../shared/term-tooltip/term-tooltip.component';

export interface AnalogPanelData {
  readonly analog: Analog;
  readonly projectId: string;
  readonly unit: DurationUnit;
  readonly workdayMinutes: number;
}

/**
 * The side panel of an analog: the full description and the statuses the issue went through.
 * The issue is fetched when the panel opens (once per issue: the store keeps it). Closes on Esc and
 * hands the focus back to whatever opened it.
 */
@Component({
  selector: 'app-analog-panel',
  imports: [
    ErrorStateComponent,
    MatButton,
    MatDialogClose,
    MatIcon,
    MatIconButton,
    MatProgressSpinner,
    StatusTimelineComponent,
    TermTooltipComponent,
    TranslocoPipe,
  ],
  templateUrl: './analog-panel.component.html',
  styleUrl: './analog-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AnalogPanelComponent {
  private readonly store = inject(AnalogDetailStore);
  private readonly durations = inject(DurationText);
  private readonly transloco = inject(TranslocoService);
  protected readonly data = inject<AnalogPanelData>(MAT_DIALOG_DATA);

  protected readonly expanded = signal(false);
  protected readonly entry = computed(() => this.store.entries().get(this.data.analog.issueId));
  protected readonly details = computed(() => {
    const entry = this.entry();
    return entry?.status === 'ready' ? entry.details : null;
  });
  protected readonly failure = computed(() => {
    const entry = this.entry();
    return entry?.status === 'error' ? entry.error : null;
  });

  protected readonly trackerUrl = computed(() => safeTrackerUrl(this.data.analog.url));
  protected readonly activeTime = computed(() =>
    this.duration(this.details()?.activeMinutes ?? this.data.analog.activeMinutes),
  );
  protected readonly estimate = computed(() => {
    const minutes =
      this.details()?.originalEstimateMinutes ?? this.data.analog.originalEstimateMinutes;
    return minutes === null || minutes === undefined ? null : this.duration(minutes);
  });
  protected readonly calendar = computed(() => {
    const details = this.details();
    if (details === null) {
      return null;
    }
    const minutes = calendarMinutesBetween(details.createdAt, details.completedAt);
    return minutes === null ? null : this.durations.format(minutes, 'hours');
  });
  protected readonly completed = computed(() =>
    formatDate(this.details()?.completedAt ?? this.data.analog.completedAt),
  );

  constructor() {
    void this.store.ensure(this.data.projectId, this.data.analog.issueId);
  }

  protected retry(): void {
    void this.store.ensure(this.data.projectId, this.data.analog.issueId);
  }

  protected toggle(): void {
    this.expanded.update((value) => !value);
  }

  protected readonly title = computed(() =>
    this.transloco.translate('analogs.panel.title', { key: this.data.analog.key }),
  );

  private duration(minutes: number): string {
    return this.durations.format(minutes, this.data.unit, this.data.workdayMinutes);
  }
}
