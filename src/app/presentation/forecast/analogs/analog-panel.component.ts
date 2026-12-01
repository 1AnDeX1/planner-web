import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogClose } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { AnalogDetailStore } from '../../../application/forecasts/analog-detail.store';
import { formatDate } from '../../../domain/common/date-format';
import { DurationUnit } from '../../../domain/common/duration';
import { safeTrackerUrl } from '../../../domain/forecasts/analog';
import { Analog } from '../../../domain/forecasts/forecast';
import { DurationText } from '../../shared/duration-text';
import { ErrorStateComponent } from '../../shared/error-state/error-state.component';
import { TermTooltipComponent } from '../../shared/term-tooltip/term-tooltip.component';
import { SkeletonComponent } from '../../shared/skeleton/skeleton.component';

export interface AnalogPanelData {
  readonly analog: Analog;
  readonly projectId: string;
  readonly unit: DurationUnit;
  readonly workdayMinutes: number;
}

/**
 * The side panel of an analog: the full description and the times the forecast took from the issue.
 * The issue is fetched when the panel opens (once per issue: the store keeps it). Closes on Esc and
 * hands the focus back to whatever opened it.
 */
@Component({
  selector: 'app-analog-panel',
  imports: [
    SkeletonComponent,
    ErrorStateComponent,
    MatButton,
    MatDialogClose,
    MatIcon,
    MatIconButton,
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
  protected readonly targetTime = computed(() =>
    this.duration(this.details()?.targetMinutes ?? this.data.analog.targetMinutes),
  );
  protected readonly sourceText = computed(() =>
    this.transloco.translate(
      `analogs.source.${this.details()?.targetSource ?? this.data.analog.targetSource}`,
    ),
  );
  protected readonly spent = computed(() => {
    const minutes = this.details()?.timeSpentMinutes;
    return minutes === null || minutes === undefined ? null : this.duration(minutes);
  });
  protected readonly estimate = computed(() => {
    const minutes =
      this.details()?.originalEstimateMinutes ?? this.data.analog.originalEstimateMinutes;
    return minutes === null || minutes === undefined ? null : this.duration(minutes);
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
