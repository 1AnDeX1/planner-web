import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { formatDateTime } from '../../../domain/common/date-format';
import {
  StatusInterval,
  StatusRole,
  TimelineSegment,
  layoutTimeline,
} from '../../../domain/forecasts/issue';
import { DurationText } from '../duration-text';
import { TermTooltipComponent } from '../term-tooltip/term-tooltip.component';

const ROLES: readonly StatusRole[] = ['inWork', 'waiting', 'notCounted'];

interface TimelineRow {
  readonly segment: TimelineSegment;
  readonly role: string;
  readonly from: string;
  readonly to: string;
  readonly duration: string;
  readonly label: string;
}

/**
 * The statuses an issue went through, as an SVG bar. Widths follow the time differences; the
 * lengths are calendar durations (nights, weekends and waiting included), which are not the active
 * time, and are labelled so. Colour is never the only carrier: roles also differ by pattern and
 * the same information is given as text and as a table.
 */
@Component({
  selector: 'app-status-timeline',
  imports: [TermTooltipComponent, TranslocoPipe],
  templateUrl: './status-timeline.component.html',
  styleUrl: './status-timeline.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatusTimelineComponent {
  private readonly transloco = inject(TranslocoService);
  private readonly durations = inject(DurationText);

  readonly intervals = input.required<readonly StatusInterval[]>();

  protected readonly roles = ROLES;
  protected readonly segments = computed(() => layoutTimeline(this.intervals()));

  protected readonly rows = computed<TimelineRow[]>(() =>
    this.segments().map((segment) => {
      const interval = segment.interval;
      const role = this.roleText(interval.role);
      const open = interval.calendarMinutes === null;
      const duration = open
        ? this.transloco.translate('timeline.ongoing')
        : this.durations.format(interval.calendarMinutes ?? 0, 'hours');
      const label = open
        ? this.transloco.translate('timeline.segmentOngoing', {
            status: interval.statusName,
            role,
          })
        : this.transloco.translate('timeline.segment', {
            status: interval.statusName,
            role,
            duration,
          });
      return {
        segment,
        role,
        from: formatDateTime(interval.startedAt),
        to: interval.endedAt === null ? '' : formatDateTime(interval.endedAt),
        duration,
        label,
      };
    }),
  );

  protected readonly ariaLabel = computed(() =>
    this.transloco.translate('timeline.ariaLabel', {
      summary: this.rows()
        .map((row) => row.label)
        .join('; '),
    }),
  );

  protected roleText(role: StatusRole): string {
    return this.transloco.translate(`status.role.${role}`);
  }
}
