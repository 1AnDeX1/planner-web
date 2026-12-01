import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { MatCard } from '@angular/material/card';
import { TranslocoPipe } from '@jsverse/transloco';
import { AccuracyStore } from '../../application/feedback/accuracy.store';
import { TrackerLinksStore } from '../../application/feedback/tracker-links.store';
import { ProjectContextStore } from '../../application/projects/project-context.store';
import { formatPercent } from '../../domain/common/percent';
import { isEstimatesInsufficient, isInsufficient } from '../../domain/feedback/accuracy';
import { ErrorStateComponent } from '../shared/error-state/error-state.component';
import { AccuracyMeterComponent } from './accuracy-meter.component';
import { SkeletonComponent } from '../shared/skeleton/skeleton.component';

const numberFormat = new Intl.NumberFormat('uk-UA');
const ratioFormat = new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 2 });

/**
 * "My accuracy": only the numbers of the API's profile of the signed-in user. When there is too
 * little to say anything (a status other than `ok`, a missing number, fewer samples than the API's
 * own minimum) the section shows a sentence and not a single figure.
 */
@Component({
  selector: 'app-accuracy-section',
  imports: [SkeletonComponent, AccuracyMeterComponent, ErrorStateComponent, MatCard, TranslocoPipe],
  template: `
    <mat-card appearance="outlined" class="section">
      <h2 class="title">{{ 'profile.accuracy.title' | transloco }}</h2>
      <p class="muted">{{ 'accuracy.intro' | transloco }}</p>

      @switch (store.status()) {
        @case ('loading') {
          <app-skeleton />
        }
        @case ('error') {
          <app-error-state [error]="store.error()" (retry)="reload()" />
        }
        @case ('ready') {
          @if (figures(); as shown) {
            <div class="tiles">
              <div class="tile">
                <span class="tile-label">{{ 'accuracy.tiles.count' | transloco }}</span>
                <span class="tile-value">{{ shown.count }}</span>
              </div>
              <div class="tile">
                <span class="tile-label">{{ 'accuracy.tiles.hits' | transloco }}</span>
                <span class="tile-value">{{ shown.hits }}</span>
                <span class="tile-note">{{
                  'accuracy.tiles.nominal' | transloco: { percent: shown.nominal }
                }}</span>
              </div>
            </div>
            <app-accuracy-meter [share]="shown.share" [nominalCoverage]="shown.nominalShare" />
          } @else if (store.profile()) {
            <p class="insufficient" role="status">{{ 'accuracy.insufficient' | transloco }}</p>
          }
          @if (estimateFigures(); as mine) {
            <h3 class="subtitle">{{ 'accuracy.estimates.title' | transloco }}</h3>
            <p class="muted">{{ 'accuracy.estimates.intro' | transloco }}</p>
            <div class="tiles">
              <div class="tile">
                <span class="tile-label">{{ 'accuracy.estimates.count' | transloco }}</span>
                <span class="tile-value">{{ mine.count }}</span>
              </div>
              <div class="tile">
                <span class="tile-label">{{ 'accuracy.estimates.overrun' | transloco }}</span>
                <span class="tile-value">{{ mine.overrun }}</span>
                <span class="tile-note">{{ 'accuracy.estimates.overrunNote' | transloco }}</span>
              </div>
              <div class="tile">
                <span class="tile-label">{{ 'accuracy.estimates.ratio' | transloco }}</span>
                <span class="tile-value">{{ mine.ratio }}</span>
                <span class="tile-note">{{ 'accuracy.estimates.ratioNote' | transloco }}</span>
              </div>
            </div>
          }
          @if (store.profile()) {
            <p class="own">{{ 'accuracy.own' | transloco }}</p>
          }
        }
      }
    </mat-card>
  `,
  styles: `
    :host {
      display: block;
    }

    .section {
      padding: 16px 24px 24px;
    }

    .title {
      margin: 0 0 8px;
      font: var(--mat-sys-title-large);
    }

    .muted,
    .own {
      color: var(--mat-sys-on-surface-variant);
    }

    p {
      margin: 0 0 12px;
    }

    .state {
      display: flex;
      justify-content: center;
      padding: 16px;
    }

    .tiles {
      display: flex;
      flex-wrap: wrap;
      gap: 16px;
      margin: 8px 0 16px;
    }

    .tile {
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 180px;
      padding: 12px 16px;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--mat-sys-corner-medium);
    }

    .tile-label {
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-label-large);
    }

    .tile-value {
      font: var(--mat-sys-headline-small);
    }

    .subtitle {
      margin: 16px 0 8px;
      font: var(--mat-sys-title-medium);
    }

    .tile-note {
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-small);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AccuracySectionComponent {
  protected readonly store = inject(AccuracyStore);
  private readonly projects = inject(ProjectContextStore);

  /** The figures, or `null` when there are none to show: then the section has no numbers at all. */
  protected readonly figures = computed(() => {
    const profile = this.store.profile();
    if (profile === null || isInsufficient(profile)) {
      return null;
    }
    const { count, withinRangeShare, nominalCoverage } = profile.forecasts;
    if (count === null || withinRangeShare === null) {
      return null;
    }
    return {
      count: numberFormat.format(count),
      hits: formatPercent(withinRangeShare),
      nominal: formatPercent(nominalCoverage),
      share: withinRangeShare,
      nominalShare: nominalCoverage,
    };
  });

  /** The figures of the user's own estimates, or `null`: then there is no figure of them at all. */
  protected readonly estimateFigures = computed(() => {
    const profile = this.store.profile();
    if (profile === null || isEstimatesInsufficient(profile)) {
      return null;
    }
    const { issueCount, overrunShare, medianActualToEstimate } = profile.estimates;
    if (issueCount === null || overrunShare === null || medianActualToEstimate === null) {
      return null;
    }
    return {
      count: numberFormat.format(issueCount),
      overrun: formatPercent(overrunShare),
      ratio: ratioFormat.format(medianActualToEstimate),
    };
  });

  constructor() {
    const links = inject(TrackerLinksStore);
    const seenChanges = links.changes();
    effect(() => {
      const changes = links.changes();
      untracked(() => {
        const projectId = this.projects.activeProjectId();
        if (changes !== seenChanges && projectId !== null) {
          void this.store.reload(projectId);
        }
      });
    });
    effect(() => {
      const projectId = this.projects.activeProjectId();
      untracked(() => {
        if (projectId === null) {
          this.store.reset();
        } else {
          // The cached profile appears at once; the server is asked again (a forecast may have
          // got its fact since).
          void this.store.get(projectId, true);
        }
      });
    });
  }

  protected reload(): void {
    const projectId = this.projects.activeProjectId();
    if (projectId !== null) {
      void this.store.get(projectId, true);
    }
  }
}
