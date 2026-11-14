import {
  ChangeDetectionStrategy,
  Component,
  ViewContainerRef,
  computed,
  inject,
  input,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { ForecastLinkStore } from '../../../application/feedback/forecast-link.store';
import { DurationUnit } from '../../../domain/common/duration';
import { Outcome, resolveOutcome } from '../../../domain/feedback/outcome';
import { Forecast } from '../../../domain/forecasts/forecast';
import { ConfirmDialog } from '../../shared/confirm-dialog/confirm-dialog.component';
import { DurationText } from '../../shared/duration-text';
import { describeError } from '../../shared/error-message';
import { OutcomeChipComponent } from '../../shared/outcome-chip/outcome-chip.component';
import { LinkIssueDialogComponent, LinkIssueDialogData } from './link-issue-dialog.component';

type FactState = 'abstained' | 'unlinked' | 'open' | 'completed';

/**
 * "Actual result" of a forecast: link it to an issue of the tracker, and once that issue is done
 * the fact (shown on the range bar above) tells how the forecast turned out. A fact is final: the
 * link can then no longer be changed. The words say where the fact lies and nothing more.
 */
@Component({
  selector: 'app-fact-block',
  imports: [MatButton, MatIcon, NgTemplateOutlet, OutcomeChipComponent, TranslocoPipe],
  templateUrl: './fact-block.component.html',
  styleUrl: './fact-block.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FactBlockComponent {
  private readonly links = inject(ForecastLinkStore);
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
    return link.state === 'completed' ? 'completed' : 'open';
  });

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
