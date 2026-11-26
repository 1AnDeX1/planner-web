import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { TranslocoPipe } from '@jsverse/transloco';
import { DataQualityStore } from '../../../application/projects/data-quality.store';
import { ineligibleTotal, reasonKey } from '../../../domain/projects/data-quality';
import { ErrorStateComponent } from '../../shared/error-state/error-state.component';

/**
 * Numbers of the data-quality report and the reasons issues are not usable for forecasts. The
 * conclusion ("ready or not") is the one the API reports; the page never judges by itself. The
 * store is provided by the page that hosts this component.
 */
@Component({
  selector: 'app-data-quality-report',
  imports: [ErrorStateComponent, MatButton, MatIcon, MatProgressSpinner, TranslocoPipe],
  template: `
    @switch (store.status()) {
      @case ('loading') {
        <div class="state" role="status" [attr.aria-label]="'common.loading' | transloco">
          <mat-progress-spinner mode="indeterminate" diameter="40" />
        </div>
      }
      @case ('error') {
        <app-error-state [error]="store.error()" (retry)="refresh()" />
      }
      @case ('ready') {
        @if (store.report(); as report) {
          <p class="intro">{{ 'dataQuality.intro' | transloco }}</p>

          <dl class="tiles">
            <div class="tile">
              <dt>{{ 'dataQuality.tile.completed' | transloco }}</dt>
              <dd>{{ report.completedCount }}</dd>
            </div>
            <div class="tile">
              <dt>{{ 'dataQuality.tile.eligible' | transloco }}</dt>
              <dd>{{ report.eligibleCount }}</dd>
            </div>
            <div class="tile">
              <dt>{{ 'dataQuality.tile.ineligible' | transloco }}</dt>
              <dd>{{ ineligible() }}</dd>
            </div>
          </dl>

          <section class="readiness" [attr.data-level]="report.readiness.level" role="status">
            <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">{{
              readinessIcon()
            }}</mat-icon>
            <div>
              <strong>{{ 'dataQuality.readiness.' + report.readiness.level | transloco }}</strong>
              <span>
                {{
                  'dataQuality.readiness.counts'
                    | transloco
                      : { eligible: report.readiness.eligibleCount, min: report.readiness.nMin }
                }}
              </span>
            </div>
          </section>

          <h2>{{ 'dataQuality.reasons.title' | transloco }}</h2>
          @if (report.ineligible.length === 0) {
            <p class="caption">{{ 'dataQuality.reasons.empty' | transloco }}</p>
          } @else {
            <table class="reasons">
              <caption class="visually-hidden">
                {{
                  'dataQuality.reasons.title' | transloco
                }}
              </caption>
              <thead>
                <tr>
                  <th scope="col">{{ 'dataQuality.reasons.reason' | transloco }}</th>
                  <th scope="col">{{ 'dataQuality.reasons.count' | transloco }}</th>
                </tr>
              </thead>
              <tbody>
                @for (item of report.ineligible; track item.reason) {
                  <tr>
                    <th scope="row">
                      {{ 'dataQuality.reason.' + reasonKey(item.reason) | transloco }}
                    </th>
                    <td>{{ item.count }}</td>
                  </tr>
                }
              </tbody>
            </table>
          }

          @if (report.targetSources.length > 0) {
            <h2>{{ 'dataQuality.sources.title' | transloco }}</h2>
            <p class="caption">{{ 'dataQuality.sources.text' | transloco }}</p>
            <ul class="list">
              @for (item of report.targetSources; track item.source) {
                <li>
                  {{
                    'dataQuality.sources.item.' + item.source
                      | transloco: { completed: item.completedCount, eligible: item.eligibleCount }
                  }}
                </li>
              }
            </ul>
          }

          @if (report.staleIssueCount > 0) {
            <p class="caption">
              {{ 'dataQuality.stale' | transloco: { count: report.staleIssueCount } }}
            </p>
          }
        }
        <div class="actions">
          <button mat-stroked-button type="button" (click)="refresh()">
            <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">refresh</mat-icon>
            {{ 'dataQuality.refresh' | transloco }}
          </button>
        </div>
      }
    }
  `,
  styleUrl: './data-quality-report.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DataQualityReportComponent {
  protected readonly store = inject(DataQualityStore);

  protected readonly reasonKey = reasonKey;

  protected readonly ineligible = computed(() => {
    const report = this.store.report();
    return report === null ? 0 : ineligibleTotal(report);
  });

  /** The icon matches the level the API reported; the level also has its own text. */
  protected readonly readinessIcon = computed(() => {
    switch (this.store.report()?.readiness.level) {
      case 'green':
        return 'check_circle';
      case 'yellow':
        return 'warning';
      default:
        return 'error';
    }
  });

  protected refresh(): void {
    void this.store.refresh();
  }
}
