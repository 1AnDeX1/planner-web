import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { SprintExcluded } from '../../domain/sprints/sprint-plan';

export interface ExcludedRow extends SprintExcluded {
  readonly title: string;
  readonly issueKey: string | null;
}

/**
 * The tasks of a plan that take no part in the sum, each with the reason in words and, for a
 * forecast without a sample, what to do about it.
 */
@Component({
  selector: 'app-sprint-excluded',
  imports: [MatIcon, MatIconButton, RouterLink, TranslocoPipe],
  template: `
    <h3 id="excluded-title">
      {{ 'sprints.excluded.title' | transloco: { count: rows().length } }}
    </h3>
    <p class="muted">{{ 'sprints.excluded.intro' | transloco }}</p>
    <ul aria-labelledby="excluded-title">
      @for (row of rows(); track row.forecastId) {
        <li>
          <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">block</mat-icon>
          <div class="text">
            <span class="line">
              @if (row.issueKey) {
                <span class="key">{{ row.issueKey }}</span>
              }
              <a class="name" [routerLink]="['/forecasts', row.forecastId]">{{ row.title }}</a>
            </span>
            @if (row.reason === 'refused') {
              <span class="reason">
                {{ 'sprints.excluded.refused' | transloco }}
                @if (row.abstainReason) {
                  {{ 'forecast.abstain.reason.' + row.abstainReason | transloco }}
                }
              </span>
            } @else {
              <span class="reason">{{ 'sprints.excluded.sampleUnavailable' | transloco }}</span>
              <span class="hint">{{ 'sprints.excluded.sampleHint' | transloco }}</span>
              <a
                class="open"
                [routerLink]="['/forecasts', row.forecastId]"
                [attr.aria-label]="'forecasts.list.open' | transloco: { title: row.title }"
                >{{ 'sprints.excluded.openForecast' | transloco }}</a
              >
            }
          </div>
          <button
            mat-icon-button
            type="button"
            [attr.aria-label]="'sprints.tasks.remove' | transloco: { title: row.title }"
            (click)="removed.emit(row.forecastId)"
          >
            <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">close</mat-icon>
          </button>
        </li>
      }
    </ul>
  `,
  styles: `
    :host {
      display: block;
    }

    h3 {
      margin: 0;
      font: var(--mat-sys-title-medium);
    }

    .muted {
      margin: 4px 0 8px;
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-small);
    }

    ul {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    li {
      display: flex;
      align-items: flex-start;
      gap: 12px;
      padding: 8px 12px;
      border: 1px solid var(--pl-border);
      border-radius: var(--pl-radius-field);
      background: var(--pl-surface-soft);
    }

    li > mat-icon {
      margin-top: 2px;
      color: var(--mat-sys-on-surface-variant);
    }

    .text {
      display: flex;
      flex: 1;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
      overflow-wrap: anywhere;
    }

    .line {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
    }

    .key {
      font: var(--mat-sys-title-small);
    }

    a {
      display: inline-flex;
      align-items: center;
      min-width: 44px;
      min-height: 44px;
      color: var(--mat-sys-primary);
    }

    .hint {
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-small);
    }

    .open {
      width: fit-content;
      font: var(--mat-sys-label-large);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SprintExcludedComponent {
  readonly excluded = input.required<readonly SprintExcluded[]>();
  /** Title and key by forecast id. */
  readonly names =
    input.required<
      ReadonlyMap<string, { readonly title: string; readonly issueKey: string | null }>
    >();
  /** The text of a task whose title is not known. */
  readonly unnamed = input.required<string>();

  readonly removed = output<string>();

  protected readonly rows = computed<readonly ExcludedRow[]>(() =>
    this.excluded().map((item) => {
      const info = this.names().get(item.forecastId);
      return {
        ...item,
        title: info?.title ?? this.unnamed(),
        issueKey: info?.issueKey ?? null,
      };
    }),
  );
}
