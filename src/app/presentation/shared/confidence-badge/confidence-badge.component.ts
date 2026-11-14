import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { Confidence } from '../../../domain/forecasts/forecast';

const ICONS: Readonly<Record<Confidence, string>> = {
  high: 'check_circle',
  medium: 'info',
  low: 'warning',
};

/** The confidence level as text and an icon (colour is never the only carrier of the meaning). */
@Component({
  selector: 'app-confidence-badge',
  imports: [MatIcon, TranslocoPipe],
  template: `
    <span class="badge" [class]="'level-' + confidence()">
      <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">{{ icon() }}</mat-icon>
      <span class="text">{{ 'shared.confidence.' + confidence() | transloco }}</span>
    </span>
  `,
  styles: `
    :host {
      display: inline-block;
    }

    .badge {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 4px 12px 4px 8px;
      border-radius: 16px;
      font: var(--mat-sys-label-large);
      background: var(--mat-sys-secondary-container);
      color: var(--mat-sys-on-secondary-container);
    }

    .level-low {
      background: var(--mat-sys-error-container);
      color: var(--mat-sys-on-error-container);
    }

    .badge mat-icon {
      width: 20px;
      height: 20px;
      font-size: 20px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfidenceBadgeComponent {
  readonly confidence = input.required<Confidence>();

  protected readonly icon = computed(() => ICONS[this.confidence()]);
}
