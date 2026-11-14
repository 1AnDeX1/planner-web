import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatTabLink, MatTabNav, MatTabNavPanel } from '@angular/material/tabs';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ProjectContextStore } from '../../application/projects/project-context.store';
import { isTeamLead } from '../../domain/auth/membership';
import { PageHeaderComponent } from '../shared/page-header/page-header.component';
import { EstimationTabComponent } from './estimation-tab.component';
import { TrustTabComponent } from './trust-tab.component';

export type AnalyticsTab = 'trust' | 'estimation';

const TABS: readonly AnalyticsTab[] = ['trust', 'estimation'];

/**
 * `/analytics`: two tabs, "can it be trusted" and "estimation in the team". The tab is the query
 * parameter `tab` (the default and any unknown value mean `trust`), and it is the only thing the
 * address carries: groups and figures never reach the URL.
 */
@Component({
  selector: 'app-analytics-page',
  imports: [
    EstimationTabComponent,
    MatTabLink,
    MatTabNav,
    MatTabNavPanel,
    PageHeaderComponent,
    RouterLink,
    TranslocoPipe,
    TrustTabComponent,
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
          @case ('estimation') {
            <app-estimation-tab />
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

    .page {
      max-width: 960px;
      margin: 0 auto;
      padding: 24px 16px;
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
   * The tabs offered: the estimation tab only to a team lead of the active project (the same role
   * the navigation uses). A direct address with `tab=estimation` still opens it and shows "not
   * available for your role"; the server has the last word.
   */
  protected readonly tabs = computed<readonly AnalyticsTab[]>(() =>
    isTeamLead(this.projects.activeMembership())
      ? TABS
      : TABS.filter((item) => item !== 'estimation'),
  );

  protected readonly tab = computed<AnalyticsTab>(() =>
    this.queryParams().get('tab') === 'estimation' ? 'estimation' : 'trust',
  );
}
