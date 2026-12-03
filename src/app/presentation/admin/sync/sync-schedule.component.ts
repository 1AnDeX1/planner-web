import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatButtonToggle, MatButtonToggleGroup } from '@angular/material/button-toggle';
import { MatCard } from '@angular/material/card';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { SyncScheduleStore } from '../../../application/projects/sync-schedule.store';
import {
  AUTO_SYNC_MODES,
  AutoSyncMode,
  isAutoSyncMode,
} from '../../../domain/projects/sync-schedule';
import { describeError, describeFieldError } from '../../shared/error-message';
import { ErrorStateComponent } from '../../shared/error-state/error-state.component';
import { SyncStatusComponent } from '../../shared/sync-status/sync-status.component';
import { SkeletonComponent } from '../../shared/skeleton/skeleton.component';

/**
 * How often the project is imported by itself. The choice is saved with a button, so moving through
 * the options changes nothing. The store is provided by the sync page (a team lead's page).
 */
@Component({
  selector: 'app-sync-schedule',
  imports: [
    SkeletonComponent,
    ErrorStateComponent,
    MatButton,
    MatButtonToggle,
    MatButtonToggleGroup,
    MatCard,
    MatIcon,
    SyncStatusComponent,
    TranslocoPipe,
  ],
  template: `
    <mat-card appearance="outlined" class="card">
      <h2 id="schedule-title">{{ 'schedule.title' | transloco }}</h2>
      @switch (store.status()) {
        @case ('loading') {
          <app-skeleton />
        }
        @case ('error') {
          <app-error-state [error]="store.error()" (retry)="store.refresh()" />
        }
        @case ('ready') {
          @if (store.schedule(); as schedule) {
            <div class="choice">
              <mat-button-toggle-group
                [value]="selected()"
                [disabled]="store.saving()"
                [aria-label]="'schedule.modeLabel' | transloco"
                (change)="choose($event.value)"
              >
                @for (mode of modes; track mode) {
                  <mat-button-toggle [value]="mode">{{
                    'schedule.mode.' + mode | transloco
                  }}</mat-button-toggle>
                }
              </mat-button-toggle-group>
              <button
                mat-flat-button
                type="button"
                [disabled]="store.saving() || !changed()"
                (click)="save()"
              >
                {{ 'schedule.save' | transloco }}
              </button>
            </div>
            @if (schedule.mode === 'off') {
              <p class="muted">{{ 'schedule.offHint' | transloco }}</p>
            }
            <p class="muted" role="status">
              @if (store.saving()) {
                {{ 'schedule.saving' | transloco }}
              } @else if (store.saved() && !changed()) {
                {{ 'schedule.saved' | transloco }}
              }
            </p>
            @if (saveProblem(); as message) {
              <p class="error" role="alert">
                <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">error</mat-icon>
                {{ message }}
              </p>
            }
            <app-sync-status [schedule]="schedule" [canManage]="true" />
          }
        }
      }
    </mat-card>
  `,
  styles: `
    :host {
      display: block;
    }

    .card {
      padding: 24px 28px;
      margin-bottom: 20px;
    }

    h2 {
      margin: 0 0 12px;
      font: var(--mat-sys-title-large);
    }

    .state {
      display: flex;
      justify-content: center;
      padding: 16px;
    }

    .choice {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 16px;
    }

    .muted {
      margin: 8px 0;
      color: var(--mat-sys-on-surface-variant);
    }

    .muted:empty {
      margin: 8px 0 0;
    }

    .error {
      display: flex;
      align-items: center;
      gap: 8px;
      color: var(--mat-sys-error);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SyncScheduleComponent {
  private readonly transloco = inject(TranslocoService);
  protected readonly store = inject(SyncScheduleStore);

  protected readonly modes = AUTO_SYNC_MODES;
  private readonly current = computed<AutoSyncMode>(() => this.store.schedule()?.mode ?? 'off');
  /** What is picked in the group; it follows the server's mode whenever that one changes. */
  protected readonly selected = linkedSignal(() => this.current());
  protected readonly changed = computed(() => this.selected() !== this.current());

  protected readonly saveProblem = computed(() => {
    const error = this.store.saveError();
    if (error === null) {
      return null;
    }
    const fields = Object.values(error.fieldErrors)
      .flat()
      .map((code) => describeFieldError(this.transloco, code));
    return [describeError(this.transloco, error).text, ...fields].join(' ');
  });

  protected choose(mode: unknown): void {
    if (isAutoSyncMode(mode)) {
      this.selected.set(mode);
    }
  }

  protected save(): void {
    void this.store.save(this.selected());
  }
}
