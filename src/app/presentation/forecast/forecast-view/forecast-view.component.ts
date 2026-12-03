import { KeepUnitsPipe } from '../../shared/keep-units.pipe';
import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { MatButton } from '@angular/material/button';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatCard } from '@angular/material/card';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatIcon } from '@angular/material/icon';
import { MatProgressBar } from '@angular/material/progress-bar';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ForecastLinkStore } from '../../../application/feedback/forecast-link.store';
import { AnalogDetailStore } from '../../../application/forecasts/analog-detail.store';
import { RecalcStore } from '../../../application/forecasts/recalc.store';
import { ProjectRole } from '../../../domain/auth/role';
import { isRateLimited } from '../../../domain/common/app-error';
import { DurationUnit } from '../../../domain/common/duration';
import { formatPercent } from '../../../domain/common/percent';
import { pluralUk } from '../../../domain/common/plural-uk';
import { Outcome, resolveOutcome } from '../../../domain/feedback/outcome';
import { adviceFor, reasonKey } from '../../../domain/forecasts/abstain-advice';
import {
  Forecast,
  TargetSource,
  isSimpleModel,
  usedAnalogCount,
} from '../../../domain/forecasts/forecast';
import { buildSummary } from '../../../domain/forecasts/summary';
import { ConfidenceBadgeComponent } from '../../shared/confidence-badge/confidence-badge.component';
import { DurationText } from '../../shared/duration-text';
import { describeError, describeFieldError } from '../../shared/error-message';
import { RetryCountdownComponent } from '../../shared/retry-countdown/retry-countdown.component';
import { AnalogsSectionComponent } from '../analogs/analogs-section.component';
import { FactBlockComponent } from '../feedback/fact-block.component';
import { ChangeChipComponent } from '../recalc/change-chip.component';
import { EstimateFieldComponent } from '../recalc/estimate-field.component';
import { RestoreAllButtonComponent } from '../recalc/restore-all-button.component';
import { RangeBarComponent } from '../../shared/range-bar/range-bar.component';
import { RiskIndicatorComponent } from '../../shared/risk-indicator/risk-indicator.component';
import { TermTooltipComponent } from '../../shared/term-tooltip/term-tooltip.component';

/** The wait when a 429 carries no `Retry-After`. */
const FALLBACK_RETRY_SECONDS = 60;

/**
 * A forecast as the user reads it: either the range with its confidence and risk, or the
 * explanation of why there is none. Everything shown is what the API returned;
 * the component only formats it.
 */
@Component({
  selector: 'app-forecast-view',
  imports: [
    KeepUnitsPipe,
    AnalogsSectionComponent,
    ChangeChipComponent,
    ConfidenceBadgeComponent,
    EstimateFieldComponent,
    FactBlockComponent,
    MatButton,
    MatButtonToggle,
    MatButtonToggleGroup,
    MatCard,
    MatExpansionModule,
    MatIcon,
    MatProgressBar,
    NgTemplateOutlet,
    RangeBarComponent,
    RestoreAllButtonComponent,
    RetryCountdownComponent,
    RiskIndicatorComponent,
    RouterLink,
    TermTooltipComponent,
    TranslocoPipe,
  ],
  // The actions on the analogs belong to the forecast that is open: one set of stores per view.
  providers: [RecalcStore, AnalogDetailStore, ForecastLinkStore],
  templateUrl: './forecast-view.component.html',
  styleUrls: ['./forecast-view.component.scss', './forecast-view.component.screen.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ForecastViewComponent {
  private readonly document = inject(DOCUMENT);
  private readonly transloco = inject(TranslocoService);
  private readonly durations = inject(DurationText);
  protected readonly recalc = inject(RecalcStore);
  private readonly analogsSection = viewChild('analogsSection', {
    read: ElementRef<HTMLElement>,
  });

  readonly forecast = input.required<Forecast>();
  readonly unit = input<DurationUnit>('hours');
  /** Minutes in a working day of the project, and whether that is only the fallback. */
  readonly workdayMinutes = input<number>(480);
  readonly workdayApproximate = input<boolean>(false);
  /** The user's role in the project; the advice for a refusal differs by it. */
  readonly role = input<ProjectRole>('developer');

  /** Opened to deal with the actual result (from "My forecasts"): go to that card. */
  readonly focusFact = input<boolean>(false);

  readonly unitChange = output<DurationUnit>();
  private readonly factCardElement = viewChild('factElement', {
    read: ElementRef<HTMLElement>,
  });

  protected readonly task = computed(() => this.forecast().input);
  protected readonly simpleModel = computed(() => isSimpleModel(this.forecast().model));
  protected readonly analogCount = computed(() => usedAnalogCount(this.forecast()));

  protected readonly summary = computed(() => {
    const forecast = this.forecast();
    if (forecast.status !== 'ok') {
      return null;
    }
    const parts = buildSummary(
      forecast.range,
      forecast.nominalCoverage,
      this.durations.formatOf(this.unit(), this.workdayMinutes()),
    );
    return this.transloco.translate('forecast.result.summary', { ...parts });
  });

  protected readonly riskPercent = computed(() => {
    const forecast = this.forecast();
    return forecast.status === 'ok' && forecast.risk !== null
      ? formatPercent(forecast.risk.exceedProbability)
      : null;
  });

  /** The actual time once the linked issue is done (drawn on the range bar), and how it relates to the range. */
  protected readonly actualMinutes = computed(() => this.forecast().link?.actualMinutes ?? null);
  protected readonly actualOutcome = computed<Outcome | null>(() => {
    const forecast = this.forecast();
    const link = forecast.link;
    return link === null || link.state !== 'completed'
      ? null
      : resolveOutcome(link, forecast.range);
  });

  /** The cluster the forecast is made from: its size and how close the new issue is to its middle. */
  protected readonly cluster = computed(() => {
    const cluster = this.forecast().cluster;
    return cluster === null
      ? null
      : {
          size: cluster.size,
          similarity: formatPercent(cluster.similarity),
          merged: cluster.merged,
        };
  });

  /** How many analogs rest on a logged time and how many on an estimate. */
  protected readonly sourcesText = computed(() => {
    const sources = this.forecast().analogSources;
    return sources.worklog + sources.estimate === 0
      ? null
      : this.transloco.translate('forecast.result.sources', { ...sources });
  });

  /** The way the texts were compared, and why not the way the project asked for. */
  protected readonly textModeText = computed(() => {
    const mode = this.forecast().textMode;
    if (mode === null) {
      return null;
    }
    const used = this.transloco.translate(`forecast.result.textMode.${mode.used}`);
    return mode.fallbackReason === null
      ? { used, fallback: null }
      : {
          used,
          fallback: this.transloco.translate(
            `forecast.result.textMode.fallback.${mode.fallbackReason}`,
          ),
        };
  });

  /** Which descriptions of the completed issues the similar ones were searched by. */
  protected readonly variantText = computed(() => {
    const variant = this.forecast().confidentInTask ? 'final' : 'creation';
    return this.transloco.translate(`forecast.result.variant.${variant}`);
  });

  /** When the actual time will come (why it never will is said by the fact block itself). */
  protected readonly actualNote = computed(() =>
    this.forecast().actualStatus === 'pending'
      ? this.transloco.translate('forecast.result.actual.pending')
      : null,
  );
  protected readonly basedOn = computed(() => {
    const count = this.analogCount();
    const form = pluralUk(count, ['one', 'few', 'many']);
    return this.transloco.translate(`forecast.result.basedOn.${form}`, { count });
  });

  /** The nearest issues of a refusal: how many rest on a logged time and how many on an estimate. */
  protected readonly abstainSourcesText = computed(() => {
    const forecast = this.forecast();
    if (forecast.status !== 'abstained') {
      return null;
    }
    const sources = forecast.abstain.nearestSources;
    return sources.worklog + sources.estimate === 0
      ? null
      : this.transloco.translate('forecast.result.sources', { ...sources });
  });

  protected sourceName(source: TargetSource): string {
    return this.transloco.translate(`analogs.source.${source}`);
  }
  protected readonly workdayText = computed(() =>
    this.durations.format(this.workdayMinutes(), 'hours'),
  );

  protected readonly abstainReason = computed(() => {
    const forecast = this.forecast();
    return forecast.status === 'abstained'
      ? this.transloco.translate(reasonKey(forecast.abstain.reason))
      : null;
  });

  protected readonly advice = computed(() => {
    const forecast = this.forecast();
    if (forecast.status !== 'abstained') {
      return [];
    }
    return adviceFor(forecast.abstain.reason, { role: this.role() }).map((key) =>
      this.transloco.translate(key),
    );
  });

  /** A refusal that followed the user's own action on this page is theirs to take back. */
  protected readonly refusedAfterAction = computed(
    () =>
      this.forecast().status === 'abstained' &&
      this.recalc.refusedByAction() &&
      this.recalc.canUndo(),
  );

  /** Read out when a recalculation succeeds; empty until then, so nothing is announced on load. */
  protected readonly announcement = computed(() => {
    const forecast = this.forecast();
    if (this.recalc.updates() === 0 || forecast.status !== 'ok') {
      return '';
    }
    return this.transloco.translate('recalc.updated', {
      likely: this.duration(forecast.range.p50Minutes),
    });
  });

  /** Why the last action did not go through; a rejected issue (forced) gets its own wording. */
  protected readonly recalcProblem = computed(() => {
    const error = this.recalc.error();
    if (error === null) {
      return null;
    }
    const forced = error.fieldErrors['forced'];
    if (forced !== undefined && forced.length > 0) {
      return this.transloco.translate('recalc.forcedRejected', {
        reason: describeFieldError(this.transloco, forced[0]),
      });
    }
    return this.transloco.translate('recalc.failed', {
      reason: describeError(this.transloco, error).text,
    });
  });

  /** Seconds to wait when the last action was refused for sending too many requests. */
  protected readonly rateWait = computed(() => {
    const error = this.recalc.error();
    return error !== null && isRateLimited(error)
      ? Math.max(1, error.retryAfterSeconds ?? FALLBACK_RETRY_SECONDS)
      : null;
  });

  /** True once the countdown of the current 429 has run out; "try again" waits for it. */
  protected readonly waitOver = signal(false);

  protected readonly retryBlocked = computed(() => this.rateWait() !== null && !this.waitOver());

  constructor() {
    effect(() => {
      this.recalc.error();
      untracked(() => this.waitOver.set(false));
    });
    afterNextRender(() => {
      const element = this.factCardElement()?.nativeElement;
      if (this.focusFact() && element !== undefined) {
        element.scrollIntoView?.({ block: 'start' });
        element.focus({ preventScroll: true });
      }
    });
  }

  /** The browser's own dialog prints the page or saves it as PDF; the styles are in the page. */
  protected print(): void {
    this.document.defaultView?.print();
  }

  protected duration(minutes: number): string {
    return this.durations.format(minutes, this.unit(), this.workdayMinutes());
  }

  protected percent(share: number): string {
    return formatPercent(share);
  }

  protected changeUnit(unit: DurationUnit): void {
    this.unitChange.emit(unit);
  }

  protected scrollToAnalogs(): void {
    const element = this.analogsSection()?.nativeElement;
    if (element !== undefined && typeof element.scrollIntoView === 'function') {
      element.scrollIntoView({ block: 'start' });
    }
  }
}
