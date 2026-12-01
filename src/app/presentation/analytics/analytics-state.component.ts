import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { AnalyticsState } from '../../application/analytics/analytics-state';
import { AppError } from '../../domain/common/app-error';
import { EmptyStateComponent } from '../shared/empty-state/empty-state.component';
import { ErrorStateComponent } from '../shared/error-state/error-state.component';
import { SkeletonComponent } from '../shared/skeleton/skeleton.component';

/**
 * What an analytics tab or section shows for each state of its store. Only `ready` shows the
 * projected report; the others are a skeleton, a "try again" error, "not available for your role"
 * (a 403 is a state of the page, not a redirect), "nothing to show yet", "withheld because too few
 * authors or tasks" (always the same words) and "too few samples".
 */
@Component({
  selector: 'app-analytics-state',
  imports: [EmptyStateComponent, ErrorStateComponent, SkeletonComponent, TranslocoPipe],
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
      @case ('hidden') {
        <app-empty-state icon="visibility_off" [message]="'analytics.hidden.label' | transloco">
          <p class="why">{{ 'analytics.hidden.why' | transloco }}</p>
        </app-empty-state>
      }
      @case ('insufficient') {
        <app-empty-state icon="hourglass_empty" [message]="insufficientText()" />
      }
      @default {
        <app-skeleton />
      }
    }
  `,
  styles: `
    :host {
      display: block;
    }

    .why {
      margin: 0;
      max-width: 480px;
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
  /** Already translated; only for a report that can say it has too few samples. */
  readonly insufficientText = input('');
  readonly retry = output<void>();
}
