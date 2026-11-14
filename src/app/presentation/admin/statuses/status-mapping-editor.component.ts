import { CdkDrag, CdkDragDrop, CdkDropList, CdkDropListGroup } from '@angular/cdk/drag-drop';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatIcon } from '@angular/material/icon';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { MatOption, MatSelect } from '@angular/material/select';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { StatusMappingStore } from '../../../application/projects/status-mapping.store';
import {
  ProjectStatus,
  STATUS_ROLES,
  StatusRole,
  isStatusRole,
  statusesOfRole,
} from '../../../domain/projects/status-mapping';
import { describeError, describeFieldError } from '../../shared/error-message';
import { ErrorStateComponent } from '../../shared/error-state/error-state.component';

type EditorView = 'table' | 'columns';

/**
 * The roles of the statuses of one project. The table is the primary way to edit (it works with
 * the keyboard); the columns view is an extra for the mouse and changes the same draft.
 * The store is provided by the page that hosts this component.
 */
@Component({
  selector: 'app-status-mapping-editor',
  imports: [
    CdkDrag,
    CdkDropList,
    CdkDropListGroup,
    ErrorStateComponent,
    MatButton,
    MatButtonToggle,
    MatButtonToggleGroup,
    MatIcon,
    MatOption,
    MatProgressSpinner,
    MatSelect,
    TranslocoPipe,
  ],
  templateUrl: './status-mapping-editor.component.html',
  styleUrl: './status-mapping-editor.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StatusMappingEditorComponent {
  private readonly transloco = inject(TranslocoService);
  protected readonly store = inject(StatusMappingStore);

  /** The host page reloads the statuses (it knows the project). */
  readonly retry = output<void>();

  protected readonly roles = STATUS_ROLES;
  protected readonly view = signal<EditorView>('table');

  protected readonly columns = computed(() =>
    this.roles.map((role) => ({ role, statuses: statusesOfRole(this.store.draft(), role) })),
  );

  protected readonly saveMessage = computed(() => {
    const error = this.store.saveError();
    if (error === null) {
      return null;
    }
    const codes = error.fieldErrors['statuses'] ?? [];
    return codes.length > 0
      ? codes.map((code) => describeFieldError(this.transloco, code)).join(' ')
      : describeError(this.transloco, error).text;
  });

  protected setView(view: EditorView): void {
    this.view.set(view);
  }

  protected chooseRole(statusId: string, role: unknown): void {
    if (isStatusRole(role)) {
      this.store.setRole(statusId, role);
    }
  }

  /** Dropping a card on a column is the same change as picking the role in the table. */
  protected drop(event: CdkDragDrop<StatusRole, StatusRole, ProjectStatus>): void {
    const status = event.item.data;
    const target = event.container.data;
    if (status.role !== target) {
      this.store.move(status.id, target);
    }
  }

  protected save(): void {
    void this.store.save();
  }

  protected reload(): void {
    this.retry.emit();
  }
}
