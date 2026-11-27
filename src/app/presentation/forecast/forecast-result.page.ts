import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { ActivatedRoute, Router } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { map } from 'rxjs';
import { ForecastStore } from '../../application/forecasts/forecast.store';
import { ProjectContextStore } from '../../application/projects/project-context.store';
import { DurationUnit } from '../../domain/common/duration';
import { FORECAST_NOT_FOUND_MESSAGE_KEY } from '../errors/status-error.page';
import { ErrorStateComponent } from '../shared/error-state/error-state.component';
import { ForecastPrintStylesComponent } from './forecast-print-styles.component';
import { ForecastViewComponent } from './forecast-view/forecast-view.component';

/**
 * `/forecasts/:id`: opens one forecast of the active project. The address is the source of truth;
 * a forecast that is missing or someone else's ends on `/404`.
 */
@Component({
  selector: 'app-forecast-result-page',
  imports: [
    ErrorStateComponent,
    ForecastPrintStylesComponent,
    ForecastViewComponent,
    MatProgressSpinner,
    TranslocoPipe,
  ],
  template: `
    <app-forecast-print-styles />
    @switch (status()) {
      @case ('ready') {
        @if (forecast(); as current) {
          <app-forecast-view
            [forecast]="current"
            [unit]="unit()"
            [workdayMinutes]="workday().minutes"
            [workdayApproximate]="workday().approximate"
            [role]="role()"
            [focusFact]="focusFact"
            (unitChange)="setUnit($event)"
          />
        }
      }
      @case ('error') {
        <div class="state">
          <app-error-state [error]="error()" (retry)="reload()" />
        </div>
      }
      @case ('loading') {
        <div class="state loading" role="status" [attr.aria-label]="'common.loading' | transloco">
          <mat-progress-spinner mode="indeterminate" diameter="40" />
        </div>
      }
    }
  `,
  styles: `
    :host {
      display: block;
    }

    .state {
      max-width: 960px;
      margin: 0 auto;
      padding: 24px 16px;
    }

    .loading {
      display: flex;
      justify-content: center;
      padding: 64px 16px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ForecastResultPage {
  private readonly store = inject(ForecastStore);
  private readonly projects = inject(ProjectContextStore);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  private readonly forecastId = toSignal(
    this.route.paramMap.pipe(map((params) => params.get('id'))),
    { initialValue: this.route.snapshot.paramMap.get('id') },
  );

  /** `#fact` in the address: the user came to deal with the actual result. */
  protected readonly focusFact = this.route.snapshot.fragment === 'fact';
  protected readonly status = this.store.status;
  protected readonly forecast = this.store.current;
  protected readonly error = this.store.error;
  protected readonly unit = this.store.unit;
  protected readonly workday = this.store.workday;
  /** The project that was active when this forecast was opened. */
  private openedProjectId: string | null = null;

  protected readonly role = computed(() => this.projects.activeMembership()?.role ?? 'developer');

  constructor() {
    // The project is read once per opened forecast: a forecast belongs to the project it was made
    // in, so the page does not reload it for another project (that would be a 404).
    effect(() => {
      const id = this.forecastId();
      untracked(() => this.open(id));
    });

    // Switching the active project while a forecast is open leaves the page: the forecast belongs
    // to the other project, so the user is taken to the form of the one they chose.
    effect(() => {
      const active = this.projects.activeProjectId();
      untracked(() => {
        if (this.openedProjectId !== null && active !== null && active !== this.openedProjectId) {
          void this.router.navigateByUrl('/forecast');
        }
      });
    });

    effect(() => {
      const status = this.status();
      const error = untracked(() => this.error());
      if (status === 'not-found') {
        // The text does not say whether the forecast is missing or someone else's.
        void this.router.navigateByUrl('/404', {
          replaceUrl: true,
          state: { messageKey: FORECAST_NOT_FOUND_MESSAGE_KEY },
        });
      } else if (status === 'error' && error?.status === 403) {
        void this.router.navigateByUrl('/403', { replaceUrl: true });
      }
    });
  }

  protected setUnit(unit: DurationUnit): void {
    this.store.setUnit(unit);
  }

  protected reload(): void {
    this.open(this.forecastId());
  }

  private open(id: string | null): void {
    const projectId = this.projects.activeProjectId();
    if (id !== null && projectId !== null) {
      this.openedProjectId = projectId;
      void this.store.load(projectId, id);
    }
  }
}
