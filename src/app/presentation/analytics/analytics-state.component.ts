import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AnalyticsState } from '../../application/analytics/analytics-state';
import { AppError } from '../../domain/common/app-error';
import { EmptyStateComponent } from '../shared/empty-state/empty-state.component';
import { ErrorStateComponent } from '../shared/error-state/error-state.component';

/**
 * What an analytics tab shows for each state of its store. Only `ready` shows the projected report;
 * the others are a skeleton, a "try again" error, "not available for your role" (a 403 is a state
 * of the page, not a redirect) and "nothing to show yet".
 */
@Component({
  selector: 'app-analytics-state',
  imports: [EmptyStateComponent, ErrorStateComponent, TranslocoPipe],
  template: `
    @switch (state()) {
      @case ('ready') {
        <ng-content />
      }
      @case ('error') {
        <app-error-state [error]="error()" (retry)="retry.emit()" />
      }
      @case ('forbidden') {
        <app-empty-state icon="lock" [message]="forbiddenText()" />
      }
      @case ('empty') {
        <app-empty-state icon="insights" [message]="emptyText()" />
      }
      @default {
        <div
          class="skeleton"
          role="status"
          aria-live="polite"
          [attr.aria-label]="'analytics.states.loading' | transloco"
        >
          <span class="bar wide"></span>
          <span class="bar"></span>
          <span class="bar"></span>
        </div>
      }
    }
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
      width: 60%;
      border-radius: var(--mat-sys-corner-small);
      background: var(--mat-sys-surface-container-high);
    }

    .bar.wide {
      width: 90%;
      height: 120px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AnalyticsStateComponent {
  readonly state = input.required<AnalyticsState>();
  readonly error = input<AppError | null>(null);
  /** Already translated. */
  readonly emptyText = input.required<string>();
  /** Already translated. */
  readonly forbiddenText = input.required<string>();
  readonly retry = output<void>();
}
