import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { ResultKind, outcomeIcon, outcomeLabelKey } from '../../../domain/feedback/outcome';

/**
 * How a forecast turned out, as a chip with an icon and a text. The colour only supports them:
 * the meaning is never carried by the colour alone. The words say where the fact lies, nothing
 * more: no verdict about the user or the forecast.
 */
@Component({
  selector: 'app-outcome-chip',
  imports: [MatIcon, TranslocoPipe],
  template: `
    <span class="chip" [attr.data-kind]="kind()">
      <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">{{ icon() }}</mat-icon>
      <span class="text">{{ labelKey() | transloco }}</span>
    </span>
  `,
  styles: `
    .chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 2px 10px 2px 6px;
      border-radius: var(--pl-radius-pill);
      border: 1px solid var(--pl-border);
      background: var(--pl-surface-soft);
      color: var(--pl-text);
      font: var(--mat-sys-label-large);
      white-space: nowrap;
    }

    .chip[data-kind='within'] {
      border-color: transparent;
      background: var(--pl-success-bg);
      color: var(--pl-success-text);
    }

    .chip[data-kind='below'],
    .chip[data-kind='above'] {
      border-color: transparent;
      background: var(--pl-info-bg);
      color: var(--pl-info-text);
    }

    .chip[data-kind='noFact'],
    .chip[data-kind='noForecast'],
    .chip[data-kind='unlinked'] {
      color: var(--pl-text-muted);
    }

    mat-icon {
      width: 18px;
      height: 18px;
      font-size: 18px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OutcomeChipComponent {
  readonly kind = input.required<ResultKind>();

  protected readonly icon = computed(() => outcomeIcon(this.kind()));
  protected readonly labelKey = computed(() => outcomeLabelKey(this.kind()));
}
