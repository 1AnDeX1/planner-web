import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButton } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialogActions,
  MatDialogClose,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from '@angular/material/dialog';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ForecastFormStore } from '../../application/forecasts/forecast-form.store';
import { ForecastInputOptionsStore } from '../../application/forecasts/forecast-input-options.store';
import { SprintEditorStore } from '../../application/sprints/sprint-editor.store';
import { SprintTasksStore } from '../../application/sprints/sprint-tasks.store';
import { ConfidentToggleComponent } from '../shared/confident-toggle/confident-toggle.component';
import { ErrorStateComponent } from '../shared/error-state/error-state.component';
import { ForecastFieldsComponent } from '../shared/forecast-fields/forecast-fields.component';

export interface AddTaskDialogData {
  readonly projectId: string;
}

const SNACKBAR_MS = 8000;

/**
 * A task typed by hand: the fields of "new forecast" in a dialog. The forecast is created and added
 * to the plan; a refusal is added too (the plan lists it as left out) and said so.
 */
@Component({
  selector: 'app-add-task-dialog',
  imports: [
    ConfidentToggleComponent,
    ErrorStateComponent,
    ForecastFieldsComponent,
    FormsModule,
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    MatProgressSpinner,
    TranslocoPipe,
  ],
  providers: [ForecastFormStore],
  template: `
    <form (ngSubmit)="submit()" novalidate>
      <h2 mat-dialog-title>{{ 'sprints.addTask.title' | transloco }}</h2>
      <mat-dialog-content>
        <p class="intro">{{ 'sprints.addTask.intro' | transloco }}</p>
        @if (optionsError(); as problem) {
          <app-error-state [error]="problem" (retry)="loadOptions()" />
        }
        <app-forecast-fields />
        @if (form.error(); as problem) {
          <app-error-state [error]="problem" (retry)="submit()" />
        }
        <app-confident-toggle
          [checked]="form.confidentInTask()"
          (checkedChange)="form.confidentInTask.set($event)"
        />
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button
          mat-button
          type="button"
          [disabled]="form.submitting()"
          [mat-dialog-close]="undefined"
        >
          {{ 'common.cancel' | transloco }}
        </button>
        <button
          mat-flat-button
          type="submit"
          [disabled]="form.submitting()"
          [attr.aria-busy]="form.submitting()"
        >
          @if (form.submitting()) {
            <mat-progress-spinner mode="indeterminate" diameter="20" />
          }
          {{ 'sprints.addTask.submit' | transloco }}
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    :host {
      display: block;
    }

    // The form wraps the whole dialog: the content keeps scrolling inside it.
    form {
      display: flex;
      flex-direction: column;
      max-height: inherit;
    }

    mat-dialog-content {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .intro {
      margin: 0;
      color: var(--mat-sys-on-surface-variant);
    }

    button {
      gap: 8px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddTaskDialogComponent {
  private readonly dialogRef = inject<MatDialogRef<AddTaskDialogComponent>>(MatDialogRef);
  private readonly options = inject(ForecastInputOptionsStore);
  private readonly editor = inject(SprintEditorStore);
  private readonly tasks = inject(SprintTasksStore);
  private readonly snackBar = inject(MatSnackBar);
  private readonly transloco = inject(TranslocoService);
  private readonly data = inject<AddTaskDialogData>(MAT_DIALOG_DATA);
  protected readonly form = inject(ForecastFormStore);

  protected readonly optionsError = computed(() =>
    this.options.status() === 'error' ? this.options.error() : null,
  );

  constructor() {
    this.loadOptions();
  }

  protected loadOptions(): void {
    void this.options.load(this.data.projectId);
  }

  protected async submit(): Promise<void> {
    // A forecast is made on the server whether or not the dialog stays: do not let it close.
    this.dialogRef.disableClose = true;
    const forecast = await this.form.submit(this.data.projectId);
    this.dialogRef.disableClose = false;
    if (forecast === null) {
      return;
    }
    this.tasks.add(forecast);
    this.editor.addTasks([forecast.id]);
    if (forecast.status === 'abstained') {
      this.snackBar.open(
        this.transloco.translate('sprints.addTask.refused'),
        this.transloco.translate('common.close'),
        { duration: SNACKBAR_MS },
      );
    }
    this.dialogRef.close();
  }
}
