import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { formatDateTime } from '../../../domain/common/date-format';
import { SyncSchedule, noNextRun } from '../../../domain/projects/sync-schedule';

/**
 * How the imports of a project stand: the last success, the next planned run, the failures in a
 * row, and the banner of a suspended schedule.
 */
@Component({
  selector: 'app-sync-status',
  imports: [MatIcon, RouterLink, TranslocoPipe],
  template: `
    @if (schedule().suspension === 'credentialsRejected') {
      <div class="banner" role="alert">
        <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">lock_reset</mat-icon>
        @if (canManage()) {
          <span>{{ 'schedule.banner.lead' | transloco }}</span>
          <a routerLink="/admin/connections">{{ 'schedule.banner.connections' | transloco }}</a>
        } @else {
          <span>{{ 'schedule.banner.member' | transloco }}</span>
        }
      </div>
    }
    <dl>
      <div>
        <dt>{{ 'schedule.lastSuccess' | transloco }}</dt>
        <dd>{{ lastSuccess() ?? ('schedule.never' | transloco) }}</dd>
      </div>
      <div>
        <dt>{{ 'schedule.nextRun' | transloco }}</dt>
        <dd>
          @if (missing(); as reason) {
            {{ 'schedule.' + reason | transloco }}
          } @else {
            {{ nextRun() }}
          }
        </dd>
      </div>
      <div>
        <dt>{{ 'schedule.failures' | transloco }}</dt>
        <dd [class.failed]="schedule().consecutiveFailures > 0">
          @if (schedule().consecutiveFailures > 0) {
            <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">error</mat-icon>
          }
          {{ schedule().consecutiveFailures }}
        </dd>
      </div>
    </dl>
  `,
  styles: `
    :host {
      display: block;
    }

    .banner {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 12px;
      margin-bottom: 16px;
      padding: 12px 16px;
      border-inline-start: 4px solid var(--pl-danger-text);
      border-radius: var(--pl-radius-field);
      background: var(--pl-danger-bg);
      color: var(--pl-danger-text);
    }

    .banner span {
      flex: 1;
      min-width: 240px;
    }

    .banner a {
      color: inherit;
      font: var(--mat-sys-label-large);
      text-decoration: underline;
    }

    dl {
      display: flex;
      flex-wrap: wrap;
      gap: 12px 28px;
      margin: 0;
    }

    dt {
      color: var(--pl-text-muted);
      font-size: 12px;
    }

    dd {
      display: flex;
      align-items: center;
      gap: 4px;
      margin: 2px 0 0;
      font-size: 16px;
      font-weight: 500;
    }

    div:last-child dd {
      color: var(--pl-success-text);
    }

    div:last-child dd.failed {
      color: var(--pl-danger);
    }

    dd mat-icon {
      width: 18px;
      height: 18px;
      font-size: 18px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SyncStatusComponent {
  readonly schedule = input.required<SyncSchedule>();
  /** A team lead is told what to do about a suspended schedule; others, whom to tell. */
  readonly canManage = input(false);

  protected readonly missing = computed(() => noNextRun(this.schedule()));
  protected readonly lastSuccess = computed(() => format(this.schedule().lastSuccessAt));
  protected readonly nextRun = computed(() => format(this.schedule().nextRunAt));
}

function format(date: Date | null): string | null {
  return date === null ? null : formatDateTime(date);
}
