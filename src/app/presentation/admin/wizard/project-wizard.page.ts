import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { MatRadioButton, MatRadioGroup } from '@angular/material/radio';
import { MatStep, MatStepContent, MatStepLabel, MatStepper } from '@angular/material/stepper';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { CalendarStore } from '../../../application/projects/calendar.store';
import { ConnectionsStore } from '../../../application/projects/connections.store';
import { DataQualityStore } from '../../../application/projects/data-quality.store';
import {
  ProjectWizardStore,
  WIZARD_STEPS,
} from '../../../application/projects/project-wizard.store';
import { StatusMappingStore } from '../../../application/projects/status-mapping.store';
import { SyncStore } from '../../../application/projects/sync.store';
import { MetaStore } from '../../../application/system/meta.store';
import { Connection, TrackerType, isTrackerType } from '../../../domain/projects/connection';
import { TrackerProject, filterTrackerProjects } from '../../../domain/projects/tracker-project';
import { EmptyStateComponent } from '../../shared/empty-state/empty-state.component';
import { describeError } from '../../shared/error-message';
import { ErrorStateComponent } from '../../shared/error-state/error-state.component';
import { PageHeaderComponent } from '../../shared/page-header/page-header.component';
import { HasUnsavedChanges } from '../../shared/unsaved-changes.guard';
import { CalendarFormComponent } from '../calendar/calendar-form.component';
import { ConnectionFormComponent } from '../connections/connection-form.component';
import { describeTestFailure } from '../connections/test-failure';
import { DataQualityReportComponent } from '../data-quality/data-quality-report.component';
import { StatusMappingEditorComponent } from '../statuses/status-mapping-editor.component';
import { SyncPanelComponent } from '../sync/sync-panel.component';

interface TrackerOption {
  readonly type: TrackerType;
  readonly available: boolean;
}

/** `/admin/projects/new`: from nothing to a project with data, step by step. */
@Component({
  selector: 'app-project-wizard-page',
  imports: [
    CalendarFormComponent,
    ConnectionFormComponent,
    DataQualityReportComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    MatButton,
    MatFormField,
    MatIcon,
    MatInput,
    MatLabel,
    MatProgressSpinner,
    MatRadioButton,
    MatRadioGroup,
    MatStep,
    MatStepContent,
    MatStepLabel,
    MatStepper,
    NgTemplateOutlet,
    PageHeaderComponent,
    RouterLink,
    StatusMappingEditorComponent,
    SyncPanelComponent,
    TranslocoPipe,
  ],
  providers: [ProjectWizardStore, StatusMappingStore, CalendarStore, SyncStore, DataQualityStore],
  templateUrl: './project-wizard.page.html',
  styleUrl: './project-wizard.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectWizardPage implements HasUnsavedChanges {
  private readonly transloco = inject(TranslocoService);
  private readonly meta = inject(MetaStore);
  private readonly mapping = inject(StatusMappingStore);
  private readonly calendar = inject(CalendarStore);
  private readonly sync = inject(SyncStore);
  private readonly dataQuality = inject(DataQualityStore);
  protected readonly wizard = inject(ProjectWizardStore);
  protected readonly connections = inject(ConnectionsStore);

  protected readonly index = computed(() => WIZARD_STEPS.indexOf(this.wizard.step()));

  protected readonly trackers = computed<readonly TrackerOption[]>(() =>
    (this.meta.meta()?.trackers ?? []).flatMap((item) =>
      isTrackerType(item.type) ? [{ type: item.type, available: item.available }] : [],
    ),
  );

  /** The connections of the chosen tracker type. */
  protected readonly typeConnections = computed(() => {
    const type = this.wizard.trackerType();
    return this.connections.connections().filter((item) => item.trackerType === type);
  });

  protected readonly formOpen = signal(false);
  protected readonly showForm = computed(
    () =>
      !this.wizard.locked() &&
      (this.formOpen() || this.typeConnections().length === 0) &&
      this.connections.status() === 'ready',
  );

  protected readonly search = signal('');
  protected readonly visibleProjects = computed(() =>
    filterTrackerProjects(this.connections.trackerProjects(), this.search()),
  );

  protected readonly testFailure = computed(() => {
    const test = this.wizard.lastTest();
    return test !== null && !test.ok ? describeTestFailure(this.transloco, test.errorCode) : null;
  });

  protected readonly createMessage = computed(() => {
    const error = this.wizard.createError();
    return error === null ? null : describeError(this.transloco, error);
  });

  constructor() {
    effect(() => {
      untracked(() => {
        if (this.meta.status() === 'idle') {
          void this.meta.load();
        }
        void this.connections.load();
      });
    });
    // The report of the last step is stale once an import finished.
    effect(() => {
      const finished = this.sync.finished();
      const project = this.wizard.project();
      if (finished !== null && project !== null) {
        untracked(() => this.dataQuality.invalidate(project.id));
      }
    });
  }

  hasUnsavedChanges(): boolean {
    return this.mapping.dirty() || this.calendar.dirty();
  }

  protected onStepChange(index: number): void {
    const step = WIZARD_STEPS[index];
    if (step !== undefined && step !== this.wizard.step()) {
      this.wizard.goTo(step);
    }
  }

  protected chooseType(value: unknown): void {
    if (isTrackerType(value)) {
      this.wizard.chooseType(value);
    }
  }

  protected chooseConnection(value: unknown): void {
    if (typeof value === 'string') {
      this.wizard.useConnection(value);
    }
  }

  protected onConnectionSaved(connection: Connection): void {
    this.formOpen.set(false);
    this.wizard.useConnection(connection.id);
  }

  protected verify(): void {
    void this.wizard.verifyConnection();
  }

  protected chooseProject(project: TrackerProject): void {
    this.wizard.chooseTrackerProject(project);
  }

  protected reloadTrackerProjects(): void {
    const id = this.wizard.connectionId();
    if (id !== null) {
      void this.connections.loadTrackerProjects(id);
    }
  }

  protected setSearch(value: string): void {
    this.search.set(value);
  }

  protected async create(): Promise<void> {
    await this.wizard.createProject();
  }

  protected reloadStatuses(): void {
    const project = this.wizard.project();
    if (project !== null) {
      void this.mapping.load(project.id);
    }
  }

  protected reloadCalendar(): void {
    const project = this.wizard.project();
    if (project !== null) {
      void this.calendar.load(project.id);
    }
  }
}
