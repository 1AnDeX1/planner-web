import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  untracked,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { SyncStore } from '../../application/projects/sync.store';
import { AppError } from '../../domain/common/app-error';
import { kindForSyncNow } from '../../domain/projects/sync';
import { describeError } from '../shared/error-message';

/**
 * "Synchronise now" and the link to the settings of the imports, for a team lead only: the page
 * creates it for nobody else, so a developer asks for no run and sees no control. Its own store
 * follows the active run and stops with the component.
 */
@Component({
  selector: 'app-overview-sync-now',
  imports: [MatButton, MatIcon, MatProgressSpinner, RouterLink, TranslocoPipe],
  providers: [SyncStore],
  template: `
    <div class="actions">
      <button
        mat-stroked-button
        type="button"
        [disabled]="store.status() !== 'ready' || store.starting() || store.active() !== null"
        (click)="start()"
      >
        <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">sync</mat-icon>
        {{ 'overview.sync.now' | transloco }}
      </button>
      <a mat-button [routerLink]="['/admin', 'projects', projectId(), 'sync']">{{
        'overview.sync.settings' | transloco
      }}</a>
    </div>
    <div aria-live="polite">
      @if (store.active(); as run) {
        <p class="status">
          <mat-progress-spinner mode="indeterminate" diameter="18" aria-hidden="true" />
          {{ 'sync.active.title' | transloco }}:
          {{ 'sync.status.' + run.status | transloco }}
        </p>
      } @else if (store.finished(); as run) {
        <p class="status">
          {{ 'overview.sync.finished' | transloco }}
          {{ 'sync.status.' + run.status | transloco }}
        </p>
      }
    </div>
    @if (problem(); as message) {
      <p class="error" role="alert">
        <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">error</mat-icon>
        <span>{{ message }}</span>
        @if (store.status() === 'error' || store.lostConnection()) {
          <button mat-button type="button" (click)="store.refresh()">
            {{ 'sync.refresh' | transloco }}
          </button>
        }
      </p>
    }
  `,
  styles: `
    :host {
      display: block;
    }

    .actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .status,
    .error {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px;
      margin: 12px 0 0;
    }

    .error {
      color: var(--mat-sys-error);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OverviewSyncNowComponent {
  private readonly transloco = inject(TranslocoService);
  protected readonly store = inject(SyncStore);

  readonly projectId = input.required<string>();
  readonly lastSuccessAt = input.required<Date | null>();
  /** A run that was followed here has ended. */
  readonly runEnded = output<void>();

  /** What went wrong: starting, reading the runs, or the last run itself. */
  protected readonly problem = computed(() => {
    if (this.store.lostConnection()) {
      return this.transloco.translate('sync.lostConnection');
    }
    const error = this.store.startError() ?? this.store.error();
    if (error !== null) {
      return describeError(this.transloco, error).text;
    }
    const finished = this.store.finished();
    if (finished === null || finished.errorCode === null) {
      return null;
    }
    return describeError(this.transloco, new AppError({ status: 0, code: finished.errorCode }))
      .text;
  });

  constructor() {
    effect(() => {
      const id = this.projectId();
      untracked(() => void this.store.load(id));
    });
    effect(() => {
      if (this.store.finished() !== null) {
        untracked(() => this.runEnded.emit());
      }
    });
  }

  protected start(): void {
    void this.store.start(kindForSyncNow(this.lastSuccessAt()));
  }
}
