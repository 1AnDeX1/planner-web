import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

/** The logo and the name of the application at the top of the menu. */
@Component({
  selector: 'app-brand',
  imports: [TranslocoPipe],
  template: `
    <svg viewBox="0 0 64 64" width="32" height="32" aria-hidden="true" focusable="false">
      <rect class="bar" x="23" y="6" width="6" height="22" rx="3" />
      <rect class="bar" x="33" y="2" width="6" height="26" rx="3" />
      <rect class="bar" x="43" y="12" width="6" height="16" rx="3" />
      <path class="chevron" d="M4 32 L32 60 L60 32 L50 32 L32 50 L14 32 Z" />
    </svg>
    <span>{{ 'app.title' | transloco }}</span>
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 0 10px 12px;
      color: var(--pl-text);
      font-size: 22px;
      font-weight: 700;
      letter-spacing: -0.2px;
    }

    .bar {
      fill: var(--pl-green);
    }

    .chevron {
      fill: var(--pl-primary);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BrandComponent {}
