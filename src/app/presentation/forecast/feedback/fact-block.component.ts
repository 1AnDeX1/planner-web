import {
  ChangeDetectionStrategy,
  Component,
  ViewContainerRef,
  computed,
  effect,
  inject,
  input,
  untracked,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { ForecastLinkStore } from '../../../application/feedback/forecast-link.store';
import { IssueCreationStore } from '../../../application/feedback/issue-creation.store';
import { DurationUnit } from '../../../domain/common/duration';
import { ForecastLink } from '../../../domain/feedback/forecast-link';
import { Outcome, resolveOutcome } from '../../../domain/feedback/outcome';
import { Forecast } from '../../../domain/forecasts/forecast';
import { ConfirmDialog } from '../../shared/confirm-dialog/confirm-dialog.component';
import { DurationText } from '../../shared/duration-text';
import { describeError } from '../../shared/error-message';
import { OutcomeChipComponent } from '../../shared/outcome-chip/outcome-chip.component';
import { CreateIssueDialogComponent, CreateIssueDialogData } from './create-issue-dialog.component';
import { describeCreationError } from './creation-failure-text';
import { LinkIssueDialogComponent, LinkIssueDialogData } from './link-issue-dialog.component';

type FactState = 'abstained' | 'unlinked' | 'open' | 'unavailable' | 'completed';

/**
 * "Actual result" of a forecast: create an issue of the tracker from it or link it to an existing
 * one, and once that issue is done the fact (shown on the range bar above) tells how the forecast
 * turned out. A fact is final: the link can then no longer be changed. The words say where the fact
 * lies and nothing more.
 */
@Component({
  selector: 'app-fact-block',
  imports: [MatButton, MatIcon, NgTemplateOutlet, OutcomeChipComponent, RouterLink, TranslocoPipe],
  templateUrl: './fact-block.component.html',
  styleUrl: './fact-block.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FactBlockComponent {
  private readonly links = inject(ForecastLinkStore);
  private readonly creation = inject(IssueCreationStore);
  private readonly dialog = inject(MatDialog);
  private readonly confirmDialog = inject(ConfirmDialog);
  private readonly transloco = inject(TranslocoService);
  private readonly durations = inject(DurationText);
  private readonly viewContainerRef = inject(ViewContainerRef);

  readonly forecast = input.required<Forecast>();
  readonly unit = input<DurationUnit>('hours');
  readonly workdayMinutes = input<number>(480);

  protected readonly busy = this.links.busy;
  protected readonly link = computed(() => this.forecast().link);

  protected readonly state = computed<FactState>(() => {
    const forecast = this.forecast();
    if (forecast.status === 'abstained') {
      return 'abstained';
    }
    const link = forecast.link;
    if (link === null) {
      return 'unlinked';
    }
    if (link.state === 'completed') {
      return 'completed';
    }
    return link.actualStatus === 'unavailable' ? 'unavailable' : 'open';
  });

  private readonly creationState = computed(() => this.creation.state(this.forecast().id));
  protected readonly creating = computed(() => this.creationState().busy);
  protected readonly access = computed(() => this.creation.access(this.forecast().projectId));
  protected readonly failure = computed(() => this.creationState().failure);
  /** The key of an issue that was created but could not be linked: it must not be created again. */
  protected readonly orphanKey = computed(() => this.failure()?.error.extras.issueKey ?? null);

  /** What stays to be said about an earlier try to create the issue. */
  protected readonly warning = computed(() => {
    const failure = this.failure();
    if (failure === null) {
      return null;
    }
    if (failure.kind === 'unknown') {
      return this.transloco.translate('trackerIssue.uncertain');
    }
    return failure.kind === 'inProgress' || failure.kind === 'createdNotLinked'
      ? describeCreationError(this.transloco, failure.error, false)
      : null;
  });

  /** The issue created in this session, while the forecast is still linked to it. */
  private readonly created = computed(() => {
    const created = this.creationState().created;
    return created !== null && created.key === this.link()?.issueKey ? created : null;
  });

  /** What did not reach the tracker the way the forecast had it. */
  protected readonly createdNotes = computed<readonly string[]>(() => {
    const created = this.created();
    if (created === null) {
      return [];
    }
    const notes: string[] = [];
    if (created.skippedComponents.length > 0) {
      notes.push(
        this.transloco.translate('trackerIssue.notes.skippedComponents', {
          values: created.skippedComponents.join(', '),
        }),
      );
    }
    if (created.sanitizedLabels.length > 0) {
      notes.push(
        this.transloco.translate('trackerIssue.notes.sanitizedLabels', {
          values: created.sanitizedLabels.join(', '),
        }),
      );
    }
    if (created.estimateSkipped) {
      notes.push(this.transloco.translate('trackerIssue.notes.estimateSkipped'));
    }
    return notes;
  });

  /** The address of the linked issue: before an import only the creation knows it. */
  protected issueUrl(link: ForecastLink): string | null {
    return link.issueUrl ?? this.created()?.url ?? null;
  }

  /** How the fact relates to the range: the API's verdict, the direction read from P15 and P85. */
  protected readonly outcome = computed<Outcome | null>(() => {
    const forecast = this.forecast();
    const link = forecast.link;
    return link === null || link.state !== 'completed'
      ? null
      : resolveOutcome(link, forecast.range);
  });

  protected readonly factLine = computed(() => {
    const link = this.link();
    const outcome = this.outcome();
    if (link === null || link.actualMinutes === null || outcome === null || outcome === 'pending') {
      return null;
    }
    return this.transloco.translate('link.completed.fact', {
      actual: this.duration(link.actualMinutes),
      outcome: this.transloco.translate(`link.completed.${outcome}`),
    });
  });

  /** Why a done issue gives no actual time. */
  protected readonly unavailableKey = computed(
    () =>
      `forecast.result.actual.unavailable.${this.link()?.unavailableReason ?? 'notUsable'}` as const,
  );

  /** Read out by assistive technology when a change of the link succeeds; empty on load. */
  protected readonly announcement = computed(() => {
    if (this.links.changes() === 0) {
      return '';
    }
    const link = this.link();
    if (link === null) {
      return this.transloco.translate('link.announce.unlinked');
    }
    const factLine = this.factLine();
    const outcome = this.outcome();
    if (link.state === 'completed' && link.actualMinutes !== null && outcome !== null) {
      return this.transloco.translate('link.announce.completed', {
        key: link.issueKey,
        actual: this.duration(link.actualMinutes),
        outcome: this.transloco.translate(`link.completed.${outcome}`),
      });
    }
    return factLine ?? this.transloco.translate('link.announce.linked', { key: link.issueKey });
  });

  /** A refusal that no dialog is showing (taking the link away failed). */
  protected readonly problem = computed(() => {
    const error = this.links.error();
    return error === null ? null : describeError(this.transloco, error).text;
  });

  constructor() {
    // The button depends on the project's setting; it is asked only where it could be shown.
    const projectId = computed(() =>
      this.state() === 'unlinked' ? this.forecast().projectId : null,
    );
    effect(() => {
      const id = projectId();
      if (id !== null) {
        untracked(() => void this.creation.loadAccess(id));
      }
    });
  }

  protected openCreateDialog(): void {
    const forecast = this.forecast();
    const data: CreateIssueDialogData = {
      forecast,
      unit: this.unit(),
      workdayMinutes: this.workdayMinutes(),
    };
    // Opened from this view container so the dialog finds the link store of the open forecast.
    const reference = this.dialog.open<CreateIssueDialogComponent, CreateIssueDialogData>(
      CreateIssueDialogComponent,
      { data, width: '600px', viewContainerRef: this.viewContainerRef },
    );
    void firstValueFrom(reference.afterClosed()).then(() => {
      this.creation.dismiss(forecast.id);
      this.links.clearError();
    });
  }

  protected openDialog(): void {
    const forecast = this.forecast();
    const data: LinkIssueDialogData = {
      projectId: forecast.projectId,
      forecastId: forecast.id,
      currentKey: forecast.link?.issueKey ?? null,
      unit: this.unit(),
      workdayMinutes: this.workdayMinutes(),
    };
    // Opened from this view container so the dialog finds the link store of the open forecast.
    const reference = this.dialog.open<LinkIssueDialogComponent, LinkIssueDialogData, boolean>(
      LinkIssueDialogComponent,
      { data, width: '560px', viewContainerRef: this.viewContainerRef },
    );
    void firstValueFrom(reference.afterClosed()).then(() => this.links.clearError());
  }

  protected linkOrphan(): void {
    const key = this.orphanKey();
    if (key !== null) {
      void this.links.link(this.forecast().projectId, this.forecast().id, key);
    }
  }

  protected refresh(): void {
    void this.creation.refresh(this.forecast().projectId, this.forecast().id);
  }

  protected async unlink(): Promise<void> {
    const forecast = this.forecast();
    const link = forecast.link;
    if (link === null || link.state === 'completed') {
      return;
    }
    const confirmed = await this.confirmDialog.confirm({
      titleKey: 'link.unlinkConfirm.title',
      messageKey: 'link.unlinkConfirm.message',
      confirmKey: 'link.unlinkConfirm.confirm',
      params: { key: link.issueKey },
    });
    if (confirmed) {
      await this.links.unlink(forecast.projectId, forecast.id);
    }
  }

  private duration(minutes: number): string {
    return this.durations.format(minutes, this.unit(), this.workdayMinutes());
  }
}
