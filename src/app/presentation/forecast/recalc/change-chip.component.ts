import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { MatIconButton } from '@angular/material/button';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { DurationUnit } from '../../../domain/common/duration';
import { formatPercent } from '../../../domain/common/percent';
import { FieldChange, ForecastDiff } from '../../../domain/forecasts/forecast-diff';
import { DurationText } from '../../shared/duration-text';

/** One changed number; `field` is its identity, so a new text updates the row instead of replacing it. */
interface ChangeLine {
  readonly field: string;
  readonly text: string;
}

/** The numbers that changed after an action, "was -> now". Only changed fields are listed. */
@Component({
  selector: 'app-change-chip',
  imports: [MatIcon, MatIconButton, TranslocoPipe],
  template: `
    <!-- After a refusal there is no "was" to put beside the new numbers: no chip then. -->
    @if (lines().length > 0) {
      <div class="chip" role="status" (click)="dismiss.emit()" (keydown.escape)="dismiss.emit()">
        <div class="body">
          <span class="title">{{ 'recalc.change.title' | transloco }}</span>
          <ul class="lines">
            @for (line of lines(); track line.field) {
              <li>{{ line.text }}</li>
            }
          </ul>
        </div>
        <button
          mat-icon-button
          type="button"
          class="close"
          [attr.aria-label]="'recalc.change.dismiss' | transloco"
          (click)="$event.stopPropagation(); dismiss.emit()"
        >
          <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">close</mat-icon>
        </button>
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
    }

    .chip {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 8px 8px 16px;
      border-radius: var(--mat-sys-corner-medium);
      background: var(--mat-sys-secondary-container);
      color: var(--mat-sys-on-secondary-container);
      cursor: pointer;
    }

    .title {
      font: var(--mat-sys-label-large);
    }

    .lines {
      margin: 4px 0 0;
      padding: 0;
      list-style: none;
      font: var(--mat-sys-body-medium);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChangeChipComponent {
  private readonly transloco = inject(TranslocoService);
  private readonly durations = inject(DurationText);

  readonly diff = input.required<ForecastDiff>();
  readonly unit = input<DurationUnit>('hours');
  readonly workdayMinutes = input<number>(480);

  readonly dismiss = output<void>();

  protected readonly lines = computed(() => {
    const diff = this.diff();
    const lines: ChangeLine[] = [];
    const minutes = (field: string, key: string, change: FieldChange<number>): void => {
      if (change.changed && change.from != null && change.to != null) {
        lines.push({
          field,
          text: this.transloco.translate(key, {
            from: this.durations.format(change.from, this.unit(), this.workdayMinutes()),
            to: this.durations.format(change.to, this.unit(), this.workdayMinutes()),
          }),
        });
      }
    };
    minutes('p15', 'recalc.change.p15', diff.p15);
    minutes('p50', 'recalc.change.p50', diff.p50);
    minutes('p85', 'recalc.change.p85', diff.p85);
    if (diff.confidence.changed && diff.confidence.from != null && diff.confidence.to != null) {
      lines.push({
        field: 'confidence',
        text: this.transloco.translate('recalc.change.confidence', {
          from: this.transloco.translate(`recalc.confidenceLevel.${diff.confidence.from}`),
          to: this.transloco.translate(`recalc.confidenceLevel.${diff.confidence.to}`),
        }),
      });
    }
    if (diff.riskLevel.changed && diff.riskLevel.from != null && diff.riskLevel.to != null) {
      lines.push({
        field: 'risk',
        text: this.transloco.translate('recalc.change.risk', {
          from: this.transloco.translate(`recalc.riskLevel.${diff.riskLevel.from}`),
          to: this.transloco.translate(`recalc.riskLevel.${diff.riskLevel.to}`),
        }),
      });
    }
    const chance = diff.exceedProbability;
    if (chance.changed && chance.from != null && chance.to != null) {
      lines.push({
        field: 'chance',
        text: this.transloco.translate('recalc.change.chance', {
          from: formatPercent(chance.from),
          to: formatPercent(chance.to),
        }),
      });
    }
    return lines;
  });
}
