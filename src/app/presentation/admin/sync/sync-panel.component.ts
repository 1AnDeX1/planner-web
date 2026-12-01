import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { MatOption, MatSelect } from '@angular/material/select';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { SyncStore } from '../../../application/projects/sync.store';
import { AppError } from '../../../domain/common/app-error';
import { formatDateTime } from '../../../domain/common/date-format';
import { SYNC_KINDS, SyncKind, SyncRun, isSyncKind } from '../../../domain/projects/sync';
import { describeError } from '../../shared/error-message';
import { ErrorStateComponent } from '../../shared/error-state/error-state.component';
import { SkeletonComponent } from '../../shared/skeleton/skeleton.component';
import { TermTooltipComponent } from '../../shared/term-tooltip/term-tooltip.component';

/**
 * Starts an import and follows the active run; also lists the latest runs. The store is provided
 * by the page that hosts this component (the sync page or the wizard).
 */
@Component({
  selector: 'app-sync-panel',
  imports: [
    ErrorStateComponent,
    MatButton,
    MatIcon,
    MatOption,
    MatProgressSpinner,
    MatSelect,
    SkeletonComponent,
    TermTooltipComponent,
    TranslocoPipe,
  ],
  templateUrl: './sync-panel.component.html',
  styleUrl: './sync-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SyncPanelComponent {
  private readonly transloco = inject(TranslocoService);
  protected readonly store = inject(SyncStore);

  /** Offer the choice of the kind of run; the wizard always starts a full import. */
  readonly kindChoice = input(true);

  protected readonly kinds = SYNC_KINDS;
  protected readonly kind = signal<SyncKind>('full');

  /** The newest run, when it ended with an error: the button then says "try again". */
  protected readonly lastFailed = computed(() => {
    const latest = this.store.runs()[0];
    return latest !== undefined && latest.status === 'failed' ? latest : null;
  });

  protected readonly startError = computed(() => {
    const error = this.store.startError();
    return error === null ? null : describeError(this.transloco, error).text;
  });

  protected chooseKind(kind: unknown): void {
    if (isSyncKind(kind)) {
      this.kind.set(kind);
    }
  }

  protected start(): void {
    void this.store.start(this.kindChoice() ? this.kind() : 'full');
  }

  protected refresh(): void {
    void this.store.refresh();
  }

  protected time(date: Date | null): string {
    return date === null ? '—' : formatDateTime(date);
  }

  /** Text for the code a failed run ended with (`tracker.*`, `sync.unexpected`, `stale`). */
  protected runError(run: SyncRun): string | null {
    if (run.errorCode === null) {
      return null;
    }
    return describeError(this.transloco, new AppError({ status: 0, code: run.errorCode })).text;
  }
}
