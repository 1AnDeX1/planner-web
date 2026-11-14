import { Injectable, computed, inject, signal } from '@angular/core';
import { AppError, asAppError } from '../../domain/common/app-error';
import {
  StatusDraft,
  StatusRole,
  confirmAll,
  hints,
  isDirty,
  moveStatus,
  setRole,
  toRoleChanges,
  unconfirmed,
} from '../../domain/projects/status-mapping';
import { LoadStatus } from '../common/load-status';
import { Outcome } from '../common/outcome';
import { StatusesPort } from './statuses.port';

export interface MappingSaved {
  readonly changed: boolean;
}

/** The statuses of one project and the roles being edited (a copy: nothing is saved until `save`). */
@Injectable()
export class StatusMappingStore {
  private readonly port = inject(StatusesPort);
  private requestCounter = 0;
  private projectId: string | null = null;

  private readonly statusState = signal<LoadStatus>('idle');
  private readonly errorState = signal<AppError | null>(null);
  private readonly savedState = signal<StatusDraft>([]);
  private readonly draftState = signal<StatusDraft>([]);
  private readonly savingState = signal(false);
  private readonly saveErrorState = signal<AppError | null>(null);
  private readonly changedByLastSaveState = signal(false);

  readonly status = this.statusState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly saved = this.savedState.asReadonly();
  readonly draft = this.draftState.asReadonly();
  readonly saving = this.savingState.asReadonly();
  readonly saveError = this.saveErrorState.asReadonly();
  /** The last save changed roles: the server recomputes the history by itself. */
  readonly changedByLastSave = this.changedByLastSaveState.asReadonly();

  readonly dirty = computed(() => isDirty(this.savedState(), this.draftState()));
  readonly hints = computed(() => hints(this.draftState()));
  readonly unconfirmedCount = computed(() => unconfirmed(this.draftState()).length);
  /** The saved mapping has nothing left to confirm (what "next" in the wizard asks for). */
  readonly savedComplete = computed(
    () => this.statusState() === 'ready' && unconfirmed(this.savedState()).length === 0,
  );

  async load(projectId: string): Promise<void> {
    const requestId = ++this.requestCounter;
    this.projectId = projectId;
    this.statusState.set('loading');
    this.errorState.set(null);
    this.saveErrorState.set(null);
    this.changedByLastSaveState.set(false);
    try {
      const statuses = await this.port.list(projectId);
      if (requestId !== this.requestCounter) {
        return;
      }
      this.savedState.set(statuses);
      this.draftState.set(statuses);
      this.statusState.set('ready');
    } catch (error) {
      if (requestId !== this.requestCounter) {
        return;
      }
      this.errorState.set(asAppError(error));
      this.statusState.set('error');
    }
  }

  setRole(statusId: string, role: StatusRole): void {
    this.draftState.update((draft) => setRole(draft, statusId, role));
  }

  /** Same change as `setRole`, made by dragging a status to a column. */
  move(statusId: string, toRole: StatusRole): void {
    this.draftState.update((draft) => moveStatus(draft, statusId, toRole));
  }

  confirmAll(): void {
    this.draftState.update((draft) => confirmAll(draft));
  }

  /** Throws away the edits. */
  reset(): void {
    this.draftState.set(this.savedState());
    this.saveErrorState.set(null);
  }

  /** Sends the changed statuses; the answer becomes the saved (and the edited) list. */
  async save(): Promise<Outcome<MappingSaved>> {
    const projectId = this.projectId;
    const changes = toRoleChanges(this.savedState(), this.draftState());
    if (projectId === null || changes.length === 0) {
      return { ok: true, value: { changed: false } };
    }
    this.savingState.set(true);
    this.saveErrorState.set(null);
    try {
      const result = await this.port.saveMapping(projectId, changes);
      this.savedState.set(result.statuses);
      this.draftState.set(result.statuses);
      this.changedByLastSaveState.set(result.changed);
      return { ok: true, value: { changed: result.changed } };
    } catch (error) {
      const appError = asAppError(error);
      this.saveErrorState.set(appError);
      return { ok: false, error: appError };
    } finally {
      this.savingState.set(false);
    }
  }
}
