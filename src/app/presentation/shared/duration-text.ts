import { Injectable, inject } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import {
  DurationFormat,
  DurationLabels,
  DurationUnit,
  formatDuration,
} from '../../domain/common/duration';

/** Durations as text: the unit words come from uk.json, the arithmetic from the domain. */
@Injectable({ providedIn: 'root' })
export class DurationText {
  private readonly transloco = inject(TranslocoService);

  /** Unit and working-day length bundled for `formatDuration` / `buildSummary`. */
  formatOf(unit: DurationUnit, workdayMinutes?: number): DurationFormat {
    return { unit, workdayMinutes, labels: this.labels() };
  }

  format(minutes: number, unit: DurationUnit, workdayMinutes?: number): string {
    return formatDuration(minutes, this.formatOf(unit, workdayMinutes));
  }

  private labels(): DurationLabels {
    // Not named `t`: lint:i18n would read every one-letter call as a translation key.
    const word = (key: string): string => this.transloco.translate(`units.${key}`);
    return {
      hour: word('hour'),
      minute: word('minute'),
      day: [word('day.one'), word('day.few'), word('day.many')],
      dayFraction: word('day.fraction'),
    };
  }
}
