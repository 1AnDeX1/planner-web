import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatTabLink, MatTabNav, MatTabNavPanel } from '@angular/material/tabs';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ProjectContextStore } from '../../application/projects/project-context.store';
import { isTeamLead } from '../../domain/auth/membership';
import { PageHeaderComponent } from '../shared/page-header/page-header.component';
import { CalibrationTabComponent } from './calibration-tab.component';
import { DataTabComponent } from './data-tab.component';
import { EstimationTabComponent } from './estimation-tab.component';
import { TrustTabComponent } from './trust-tab.component';
import { VersusTabComponent } from './versus-tab.component';

export type AnalyticsTab = 'trust' | 'calibration' | 'estimation' | 'data' | 'versus';

const TABS: readonly AnalyticsTab[] = ['trust', 'calibration', 'estimation', 'data', 'versus'];

/** The tabs only a team lead of the project is offered. */
const LEAD_TABS: readonly AnalyticsTab[] = ['estimation', 'data', 'versus'];

/**
 * `/analytics`: "can it be trusted" and "calibration" for every member; "estimation in the team",
 * "data" and "the system against the estimate" for a team lead. The tab is the query parameter
 * `tab` (the default and any unknown value mean `trust`), and it is the only thing the address
 * carries: groups and figures never reach the URL.
 */
@Component({
  selector: 'app-analytics-page',
  imports: [
    CalibrationTabComponent,
    DataTabComponent,
    EstimationTabComponent,
    MatTabLink,
    MatTabNav,
    MatTabNavPanel,
    PageHeaderComponent,
    RouterLink,
    TranslocoPipe,
    TrustTabComponent,
    VersusTabComponent,
  ],
  template: `
    <div class="page">
      <app-page-header [title]="'analytics.title' | transloco" />

      <nav
        mat-tab-nav-bar
        [tabPanel]="panel"
        [attr.aria-label]="'analytics.tabs.label' | transloco"
      >
        @for (item of tabs(); track item) {
          <a
            mat-tab-link
            [routerLink]="[]"
            [queryParams]="{ tab: item }"
            queryParamsHandling="merge"
            [active]="tab() === item"
          >
            {{ 'analytics.tabs.' + item | transloco }}
          </a>
        }
      </nav>
      <mat-tab-nav-panel #panel class="panel">
        @switch (tab()) {
          @case ('calibration') {
            <app-calibration-tab />
          }
          @case ('estimation') {
            <app-estimation-tab />
          }
          @case ('data') {
            <app-data-tab />
          }
          @case ('versus') {
            <app-versus-tab />
          }
          @default {
            <app-trust-tab />
          }
        }
      </mat-tab-nav-panel>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .panel {
      display: block;
      padding-top: 16px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AnalyticsPage {
  private readonly route = inject(ActivatedRoute);
  private readonly queryParams = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });

  private readonly projects = inject(ProjectContextStore);

  /**
   * The tabs offered: those of a team lead only to a team lead of the active project (the same role
   * the navigation uses). A direct address of one of them still opens it and shows "not available
   * for your role": the estimation tab by the server's 403, the data and the comparison without
   * asking the server at all.
   */
  protected readonly tabs = computed<readonly AnalyticsTab[]>(() =>
    isTeamLead(this.projects.activeMembership())
      ? TABS
      : TABS.filter((item) => !LEAD_TABS.includes(item)),
  );

  protected readonly tab = computed<AnalyticsTab>(() => {
    const asked = this.queryParams().get('tab');
    return TABS.find((item) => item === asked) ?? 'trust';
  });
}
