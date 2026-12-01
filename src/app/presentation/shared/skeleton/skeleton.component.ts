import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

/**
 * The one loading placeholder of a page or of a section: grey bars where the content will be. It
 * says "loading" to a screen reader; it pulses only when the user has not asked for less motion.
 */
@Component({
  selector: 'app-skeleton',
  imports: [TranslocoPipe],
  template: `
    <div class="skeleton" role="status" [attr.aria-label]="'common.loading' | transloco">
      <span class="bar short"></span>
      <span class="bar block"></span>
      <span class="bar"></span>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .skeleton {
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding: 16px 0;
    }

    .bar {
      height: 20px;
      width: 75%;
      border-radius: var(--mat-sys-corner-small);
      background: var(--mat-sys-surface-container-high);
    }

    .short {
      width: 40%;
    }

    .block {
      height: 96px;
      width: 100%;
    }

    @media (prefers-reduced-motion: no-preference) {
      .bar {
        animation: pulse 1.4s ease-in-out infinite;
      }
    }

    @keyframes pulse {
      50% {
        opacity: 0.55;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SkeletonComponent {}
