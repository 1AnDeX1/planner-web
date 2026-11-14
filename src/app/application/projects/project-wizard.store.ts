import { Injectable, computed, inject, signal } from '@angular/core';
import { AppError, asAppError } from '../../domain/common/app-error';
import { TrackerType } from '../../domain/projects/connection';
import { Project } from '../../domain/projects/project';
import { TrackerProject } from '../../domain/projects/tracker-project';
import { SessionStore } from '../auth/session.store';
import { Outcome } from '../common/outcome';
import { CalendarStore } from './calendar.store';
import { ConnectionsStore, TestResult } from './connections.store';
import { DataQualityStore } from './data-quality.store';
import { ProjectContextStore } from './project-context.store';
import { ProjectsPort } from './projects.port';
import { StatusMappingStore } from './status-mapping.store';
import { SyncStore } from './sync.store';

export type WizardStep =
  | 'type'
  | 'connection'
  | 'trackerProject'
  | 'project'
  | 'statuses'
  | 'calendar'
  | 'import'
  | 'ready';

export const WIZARD_STEPS: readonly WizardStep[] = [
  'type',
  'connection',
  'trackerProject',
  'project',
  'statuses',
  'calendar',
  'import',
  'ready',
];

/**
 * The state of the "new project" wizard. It lives in memory only (the page provides it): after a
 * reload the wizard starts again, and a project that was already created is found in the project
 * switcher and on the settings pages. The steps are thin wrappers over the stores of the pages
 * they share, so nothing is implemented twice.
 */
@Injectable()
export class ProjectWizardStore {
  private readonly connectionsStore = inject(ConnectionsStore);
  private readonly projectsPort = inject(ProjectsPort);
  private readonly session = inject(SessionStore);
  private readonly context = inject(ProjectContextStore);
  private readonly mapping = inject(StatusMappingStore);
  private readonly calendarStore = inject(CalendarStore);
  private readonly sync = inject(SyncStore);
  private readonly dataQuality = inject(DataQualityStore);

  private readonly stepState = signal<WizardStep>('type');
  private readonly trackerTypeState = signal<TrackerType | null>(null);
  private readonly connectionIdState = signal<string | null>(null);
  private readonly verifiedIdState = signal<string | null>(null);
  private readonly trackerProjectState = signal<TrackerProject | null>(null);
  private readonly projectState = signal<Project | null>(null);
  private readonly creatingState = signal(false);
  private readonly createErrorState = signal<AppError | null>(null);
  private creation: Promise<Outcome<Project>> | null = null;
  /** The connection whose tracker projects the store holds. */
  private trackerProjectsFor: string | null = null;

  readonly step = this.stepState.asReadonly();
  readonly trackerType = this.trackerTypeState.asReadonly();
  readonly connectionId = this.connectionIdState.asReadonly();
  readonly trackerProject = this.trackerProjectState.asReadonly();
  /** The project created in step 4. Once it exists, steps 1 to 4 only show it. */
  readonly project = this.projectState.asReadonly();
  readonly creating = this.creatingState.asReadonly();
  readonly createError = this.createErrorState.asReadonly();

  /** The earlier choices are frozen once the project exists: going back must not create another. */
  readonly locked = computed(() => this.projectState() !== null);

  readonly verified = computed(() => {
    const id = this.connectionIdState();
    return id !== null && this.verifiedIdState() === id;
  });

  /** The last check of the chosen connection, as the connections store holds it. */
  readonly lastTest = computed<TestResult | null>(() => {
    const id = this.connectionIdState();
    return id === null ? null : (this.connectionsStore.lastTest().get(id) ?? null);
  });

  readonly importSucceeded = computed(() =>
    this.sync.runs().some((run) => run.kind === 'full' && run.status === 'succeeded'),
  );

  /** Whether the work of a step is done, so the next step may be opened. */
  readonly done = computed<Readonly<Record<WizardStep, boolean>>>(() => {
    const project = this.projectState();
    return {
      type: this.trackerTypeState() !== null,
      connection: this.verified(),
      trackerProject: this.trackerProjectState() !== null,
      project: project !== null,
      statuses: project !== null && this.mapping.savedComplete(),
      calendar:
        project !== null && this.calendarStore.status() === 'ready' && !this.calendarStore.dirty(),
      import: project !== null && this.importSucceeded(),
      ready: false,
    };
  });

  /** Whether the user may move on from the current step. */
  readonly canAdvance = computed(() => this.done()[this.stepState()]);

  chooseType(type: TrackerType): void {
    if (this.locked() || this.trackerTypeState() === type) {
      return;
    }
    this.trackerTypeState.set(type);
    this.connectionIdState.set(null);
    this.verifiedIdState.set(null);
    this.trackerProjectState.set(null);
  }

  /** Picks a connection (existing or just created); it has to be tested before the next step. */
  useConnection(connectionId: string): void {
    if (this.locked() || this.connectionIdState() === connectionId) {
      return;
    }
    this.connectionIdState.set(connectionId);
    this.verifiedIdState.set(null);
    this.trackerProjectState.set(null);
  }

  /** Tests the chosen connection; only a successful test opens the next step. */
  async verifyConnection(): Promise<TestResult | null> {
    const id = this.connectionIdState();
    if (id === null) {
      return null;
    }
    const result = await this.connectionsStore.test(id);
    if (result.ok && this.connectionIdState() === id) {
      this.verifiedIdState.set(id);
    }
    return result;
  }

  chooseTrackerProject(project: TrackerProject): void {
    if (this.locked() || project.alreadyLinked) {
      return;
    }
    this.trackerProjectState.set(project);
  }

  /**
   * Creates the project in the system (it takes its name from the tracker). Idempotent: with a
   * project already created, or a request under way, it returns that one and sends nothing.
   */
  createProject(): Promise<Outcome<Project>> {
    const existing = this.projectState();
    if (existing !== null) {
      return Promise.resolve({ ok: true, value: existing });
    }
    this.creation ??= this.runCreate().finally(() => {
      this.creation = null;
    });
    return this.creation;
  }

  /** Goes to the next step when the current one is done; entering a step loads its data. */
  next(): void {
    const index = WIZARD_STEPS.indexOf(this.stepState());
    if (index < WIZARD_STEPS.length - 1 && this.canAdvance()) {
      this.enter(WIZARD_STEPS[index + 1]);
    }
  }

  back(): void {
    const index = WIZARD_STEPS.indexOf(this.stepState());
    if (index > 0) {
      this.enter(WIZARD_STEPS[index - 1]);
    }
  }

  /** Opens a step if every step before it is done (used by the step header). */
  goTo(step: WizardStep): void {
    const target = WIZARD_STEPS.indexOf(step);
    const done = this.done();
    if (WIZARD_STEPS.slice(0, target).every((previous) => done[previous])) {
      this.enter(step);
    }
  }

  private enter(step: WizardStep): void {
    this.stepState.set(step);
    const project = this.projectState();
    switch (step) {
      case 'trackerProject': {
        const connectionId = this.connectionIdState();
        if (connectionId !== null && this.trackerProjectsFor !== connectionId) {
          this.trackerProjectsFor = connectionId;
          void this.connectionsStore.loadTrackerProjects(connectionId);
        }
        break;
      }
      case 'statuses':
        if (project !== null && this.mapping.status() === 'idle') {
          void this.mapping.load(project.id);
        }
        break;
      case 'calendar':
        if (project !== null && this.calendarStore.status() === 'idle') {
          void this.calendarStore.load(project.id);
        }
        break;
      case 'import':
        if (project !== null && this.sync.status() === 'idle') {
          void this.sync.load(project.id);
        }
        break;
      case 'ready':
        if (project !== null) {
          this.dataQuality.invalidate(project.id);
          void this.dataQuality.load(project.id, true);
        }
        break;
      default:
        break;
    }
  }

  private async runCreate(): Promise<Outcome<Project>> {
    const connectionId = this.connectionIdState();
    const trackerProject = this.trackerProjectState();
    if (connectionId === null || trackerProject === null) {
      return { ok: false, error: asAppError(null) };
    }
    this.creatingState.set(true);
    this.createErrorState.set(null);
    try {
      const project = await this.projectsPort.create(connectionId, trackerProject.externalId);
      this.projectState.set(project);
      // The author is a team lead of the new project: the memberships are asked again so the
      // project switcher, the roles and the settings menu know it, and it becomes the active one.
      try {
        await this.session.reloadMemberships();
        this.context.setActive(project.id);
      } catch {
        // The project exists; the switcher catches up at the next sign-in or reload.
      }
      return { ok: true, value: project };
    } catch (error) {
      const appError = asAppError(error);
      this.createErrorState.set(appError);
      return { ok: false, error: appError };
    } finally {
      this.creatingState.set(false);
    }
  }
}
