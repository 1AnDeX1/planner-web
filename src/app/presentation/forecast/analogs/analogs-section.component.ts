import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  ViewContainerRef,
  computed,
  inject,
  input,
  viewChild,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { RecalcStore } from '../../../application/forecasts/recalc.store';
import { DurationUnit } from '../../../domain/common/duration';
import { activeAnalogs, excludedAnalogs } from '../../../domain/forecasts/analog';
import { pluralUk } from '../../../domain/common/plural-uk';
import { Analog, Forecast } from '../../../domain/forecasts/forecast';
import { TermTooltipComponent } from '../../shared/term-tooltip/term-tooltip.component';
import { RestoreAllButtonComponent } from '../recalc/restore-all-button.component';
import {
  AddAnalogDialogComponent,
  AddAnalogDialogData,
  AddAnalogDialogResult,
} from './add-analog-dialog.component';
import { AnalogCardComponent } from './analog-card.component';
import { AnalogPanelComponent, AnalogPanelData } from './analog-panel.component';
import { AnalogsChartComponent } from './analogs-chart.component';
import {
  ExcludeDialogComponent,
  ExcludeDialogData,
  ExcludeDialogResult,
} from './exclude-dialog.component';

/**
 * The analogs of the open forecast and what the user can do with them: set one aside (with a
 * reason), change how much it counts, add an issue of their own, open its details. Every action
 * goes to `RecalcStore`, which shows it at once and recalculates.
 */
@Component({
  selector: 'app-analogs-section',
  imports: [
    AnalogCardComponent,
    AnalogsChartComponent,
    MatButton,
    MatExpansionModule,
    MatIcon,
    RestoreAllButtonComponent,
    TermTooltipComponent,
    TranslocoPipe,
  ],
  templateUrl: './analogs-section.component.html',
  styleUrl: './analogs-section.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AnalogsSectionComponent {
  private readonly recalc = inject(RecalcStore);
  private readonly dialog = inject(MatDialog);
  private readonly transloco = inject(TranslocoService);
  private readonly viewContainerRef = inject(ViewContainerRef);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('listHeading');

  readonly forecast = input.required<Forecast>();
  readonly unit = input<DurationUnit>('hours');
  readonly workdayMinutes = input<number>(480);

  protected readonly all = this.recalc.analogs;
  protected readonly active = computed(() => activeAnalogs(this.all()));
  protected readonly excluded = computed(() => excludedAnalogs(this.all()));
  protected readonly highlighted = this.recalc.highlighted;
  /** The line about excluded issues that have no card here, or `null` when there are none. */
  protected readonly excludedElsewhere = computed(() => {
    const count = this.recalc.excludedElsewhere();
    return count === 0
      ? null
      : this.transloco.translate(
          `analogs.excludedElsewhere.${pluralUk(count, ['one', 'few', 'many'])}`,
          { count },
        );
  });
  protected readonly range = computed(() => this.forecast().range);
  /**
   * An issue is added by hand to a forecast that exists. A refusal is not helped by it: forced
   * issues join the selection only after the count of usable issues was checked (forecasting.md).
   */
  protected readonly canAdd = computed(() => this.forecast().status === 'ok');

  protected async exclude(analog: Analog): Promise<void> {
    const data: ExcludeDialogData = { key: analog.key };
    const reference = this.dialog.open<
      ExcludeDialogComponent,
      ExcludeDialogData,
      ExcludeDialogResult
    >(ExcludeDialogComponent, {
      data,
      restoreFocus: true,
      viewContainerRef: this.viewContainerRef,
    });
    const reason = await firstValueFrom(reference.afterClosed());
    if (reason === undefined) {
      return;
    }
    this.recalc.exclude(analog.issueId, reason);
    // The card moves to the excluded list, so the focus it had is gone: put it on the list.
    setTimeout(() => this.heading()?.nativeElement.focus());
  }

  protected restore(analog: Analog): void {
    this.recalc.restore(analog.issueId);
  }

  protected async add(): Promise<void> {
    const data: AddAnalogDialogData = {
      projectId: this.forecast().projectId,
      existingIds: this.all().map((analog) => analog.issueId),
      unit: this.unit(),
      workdayMinutes: this.workdayMinutes(),
    };
    const reference = this.dialog.open<
      AddAnalogDialogComponent,
      AddAnalogDialogData,
      AddAnalogDialogResult
    >(AddAnalogDialogComponent, {
      data,
      restoreFocus: true,
      width: '560px',
      viewContainerRef: this.viewContainerRef,
    });
    const chosen = await firstValueFrom(reference.afterClosed());
    if (chosen !== undefined) {
      this.recalc.addForced(chosen.issueId);
    }
  }

  protected openDetails(analog: Analog): void {
    const data: AnalogPanelData = {
      analog,
      projectId: this.forecast().projectId,
      unit: this.unit(),
      workdayMinutes: this.workdayMinutes(),
    };
    this.dialog.open(AnalogPanelComponent, {
      data,
      restoreFocus: true,
      viewContainerRef: this.viewContainerRef,
      position: { right: '0', top: '0' },
      height: '100vh',
      width: 'min(560px, 100vw)',
      maxWidth: '100vw',
      panelClass: 'analog-panel',
      ariaLabel: this.transloco.translate('analogs.panel.title', { key: analog.key }),
    });
  }
}
