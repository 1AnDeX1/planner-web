import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
  untracked,
  effect,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { MatOption, MatSelect } from '@angular/material/select';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ConnectionsStore } from '../../../application/projects/connections.store';
import { MetaStore } from '../../../application/system/meta.store';
import { formatDateTime } from '../../../domain/common/date-format';
import { Connection, TrackerType, isTrackerType } from '../../../domain/projects/connection';
import { ConfirmDialog } from '../../shared/confirm-dialog/confirm-dialog.component';
import { EmptyStateComponent } from '../../shared/empty-state/empty-state.component';
import { ErrorNotifier } from '../../shared/error-notifier';
import { ErrorStateComponent } from '../../shared/error-state/error-state.component';
import { PageHeaderComponent } from '../../shared/page-header/page-header.component';
import { ConnectionFormComponent } from './connection-form.component';
import { describeTestFailure } from './test-failure';

/** `/admin/connections`: the user connections to trackers, with check, change and delete. */
@Component({
  selector: 'app-connections-page',
  imports: [
    ConnectionFormComponent,
    EmptyStateComponent,
    ErrorStateComponent,
    MatButton,
    MatIcon,
    MatOption,
    MatProgressSpinner,
    MatSelect,
    PageHeaderComponent,
    TranslocoPipe,
  ],
  templateUrl: './connections.page.html',
  styleUrl: './connections.page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConnectionsPage {
  private readonly transloco = inject(TranslocoService);
  private readonly meta = inject(MetaStore);
  private readonly dialog = inject(ConfirmDialog);
  private readonly notifier = inject(ErrorNotifier);
  protected readonly store = inject(ConnectionsStore);

  /** The tracker the new connection is for; `null` while the form is closed. */
  protected readonly adding = signal<TrackerType | null>(null);
  /** The connection whose credentials are being replaced. */
  protected readonly editingId = signal<string | null>(null);

  protected readonly availableTrackers = computed<readonly TrackerType[]>(() =>
    (this.meta.meta()?.trackers ?? [])
      .filter((item) => item.available)
      .map((item) => item.type)
      .filter(isTrackerType),
  );

  protected readonly rows = computed(() =>
    this.store.connections().map((connection) => {
      const test = this.store.lastTest().get(connection.id) ?? null;
      return {
        connection,
        checkedText:
          connection.lastCheckedAt === null ? null : formatDateTime(connection.lastCheckedAt),
        failure:
          test !== null && !test.ok ? describeTestFailure(this.transloco, test.errorCode) : null,
        passed: test?.ok === true,
      };
    }),
  );

  constructor() {
    effect(() => {
      untracked(() => {
        void this.store.load();
        if (this.meta.status() === 'idle') {
          void this.meta.load();
        }
      });
    });
  }

  protected reload(): void {
    void this.store.load();
  }

  protected startAdding(): void {
    this.editingId.set(null);
    this.adding.set(this.availableTrackers()[0] ?? null);
  }

  protected chooseTracker(type: unknown): void {
    if (isTrackerType(type)) {
      this.adding.set(type);
    }
  }

  protected closeForms(): void {
    this.adding.set(null);
    this.editingId.set(null);
  }

  protected startEditing(connection: Connection): void {
    this.adding.set(null);
    this.editingId.set(connection.id);
  }

  /** A saved connection shows in the table; the user checks it from there. */
  protected onSaved(): void {
    this.closeForms();
  }

  protected test(connection: Connection): void {
    void this.store.test(connection.id);
  }

  protected async remove(connection: Connection): Promise<void> {
    const confirmed = await this.dialog.confirm({
      titleKey: 'connections.delete.title',
      messageKey: 'connections.delete.message',
      confirmKey: 'connections.delete.confirm',
      params: { name: connection.displayName },
    });
    if (!confirmed) {
      return;
    }
    const outcome = await this.store.remove(connection.id);
    if (!outcome.ok) {
      this.notifier.notify(outcome.error);
    }
  }
}
