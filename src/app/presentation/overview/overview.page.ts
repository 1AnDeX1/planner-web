import { KeepUnitsPipe } from '../shared/keep-units.pipe';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatCard } from '@angular/material/card';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ForecastStore } from '../../application/forecasts/forecast.store';
import { OverviewStore } from '../../application/overview/overview.store';
import { ProjectContextStore } from '../../application/projects/project-context.store';
import { isTeamLead } from '../../domain/auth/membership';
import { formatDate, formatDateTime } from '../../domain/common/date-format';
import { ResultKind, resultKindOf } from '../../domain/feedback/outcome';
import { isNotImported } from '../../domain/overview/overview';
import { ReadinessLevel } from '../../domain/projects/data-quality';
import { AccuracyMeterComponent } from '../profile/accuracy-meter.component';
import { DurationText } from '../shared/duration-text';
import { ErrorStateComponent } from '../shared/error-state/error-state.component';
import { OutcomeChipComponent } from '../shared/outcome-chip/outcome-chip.component';
import { PageHeaderComponent } from '../shared/page-header/page-header.component';
import { SyncStatusComponent } from '../shared/sync-status/sync-status.component';
import { OverviewSyncNowComponent } from './overview-sync-now.component';
import { SkeletonComponent } from '../shared/skeleton/skeleton.component';

interface RecentRow {
  readonly id: string;
  readonly title: string;
  readonly date: string;
  readonly range: string | null;
  readonly kind: ResultKind;
}

const READINESS_ICONS: Readonly<Record<ReadinessLevel, string>> = {
  red: 'error',
  yellow: 'warning',
  green: 'check_circle',
};

/**
 * `/overview`, the first page: how ready the data of the project is, how its imports stand, and the
 * user's own forecasts and sprint plans. Every figure is the API's.
 */
@Component({
  selector: 'app-overview-page',
  imports: [
    KeepUnitsPipe,
    SkeletonComponent,
    AccuracyMeterComponent,
    ErrorStateComponent,
    MatButton,
    MatCard,
    MatIcon,
    OutcomeChipComponent,
    OverviewSyncNowComponent,
    PageHeaderComponent,
    RouterLink,
    SyncStatusComponent,
    TranslocoPipe,
  ],
  providers: [OverviewStore],
  templateUrl: './overview.page.html',
  styleUrl: './overview.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OverviewPage {
  protected readonly store = inject(OverviewStore);
  private readonly forecasts = inject(ForecastStore);
  private readonly projects = inject(ProjectContextStore);
  private readonly durations = inject(DurationText);
  private readonly transloco = inject(TranslocoService);

  protected readonly projectId = this.projects.activeProjectId;
  protected readonly projectName = computed(
    () => this.projects.activeMembership()?.projectName ?? null,
  );
  protected readonly lead = computed(() => isTeamLead(this.projects.activeMembership()));
  protected readonly notImported = computed(() => {
    const overview = this.store.overview();
    return overview !== null && isNotImported(overview);
  });
  protected readonly readinessIcon = computed(() => {
    const level = this.store.overview()?.readiness.level;
    return level === undefined ? '' : READINESS_ICONS[level];
  });
  protected readonly planDate = computed(() => {
    const plan = this.store.overview()?.sprintPlans.latest ?? null;
    return plan === null ? '' : formatDateTime(plan.updatedAt);
  });

  protected readonly recent = computed<readonly RecentRow[]>(() => {
    const unit = this.forecasts.unit();
    const workday = this.forecasts.workday().minutes;
    const text = (minutes: number): string => this.durations.format(minutes, unit, workday);
    return (this.store.overview()?.forecasts.recent ?? []).map((item) => ({
      id: item.id,
      title: item.title,
      date: formatDate(item.createdAt),
      range:
        item.range === null
          ? null
          : this.transloco.translate('forecasts.list.range', {
              from: text(item.range.p15Minutes),
              to: text(item.range.p85Minutes),
            }),
      kind: resultKindOf(item.status, item.link, item.range),
    }));
  });

  constructor() {
    effect(() => {
      const projectId = this.projects.activeProjectId();
      untracked(() => {
        if (projectId !== null) {
          void this.store.load(projectId);
          void this.forecasts.prepareWorkday(projectId);
        }
      });
    });
  }

  protected reload(): void {
    const projectId = this.projects.activeProjectId();
    if (projectId !== null) {
      void this.store.load(projectId);
    }
  }
}
