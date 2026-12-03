import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { RiskLevel } from '../../../domain/forecasts/forecast';

const ICONS: Readonly<Record<RiskLevel, string>> = {
  low: 'check_circle',
  medium: 'info',
  high: 'warning',
};

/** The risk level of exceeding the user's own estimate, as text and an icon. */
@Component({
  selector: 'app-risk-indicator',
  imports: [MatIcon, TranslocoPipe],
  template: `
    <span class="indicator" [class]="'level-' + level()">
      <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">{{ icon() }}</mat-icon>
      <span class="text">{{ 'shared.risk.' + level() | transloco }}</span>
    </span>
  `,
  styles: `
    :host {
      display: inline-block;
    }

    .indicator {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 12px 4px 8px;
      border-radius: var(--pl-radius-pill);
      font: var(--mat-sys-label-large);
    }

    .level-low {
      background: var(--pl-success-bg);
      color: var(--pl-success-text);
    }

    .level-medium {
      background: var(--pl-warning-bg);
      color: var(--pl-warning-text);
    }

    .level-high {
      background: var(--pl-danger-bg);
      color: var(--pl-danger-text);
    }

    .indicator mat-icon {
      width: 20px;
      height: 20px;
      font-size: 20px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RiskIndicatorComponent {
  readonly level = input.required<RiskLevel>();

  protected readonly icon = computed(() => ICONS[this.level()]);
}
