import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ViewContainerRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatCard } from '@angular/material/card';
import { MatDialog } from '@angular/material/dialog';
import { MatIcon } from '@angular/material/icon';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { TrackerLinksStore } from '../../application/feedback/tracker-links.store';
import { ProjectContextStore } from '../../application/projects/project-context.store';
import { ConfirmDialog } from '../shared/confirm-dialog/confirm-dialog.component';
import { describeError } from '../shared/error-message';
import { ErrorStateComponent } from '../shared/error-state/error-state.component';
import {
  TrackerClaimDialogComponent,
  TrackerClaimDialogData,
} from './tracker-claim-dialog.component';

/**
 * Which tracker account is the user's, for the active project. The API tells only whether an
 * account is confirmed (nothing more about it), so that is all this section shows. The user can
 * confirm one by finding themselves among the people of the tracker, or take the confirmation back.
 */
@Component({
  selector: 'app-tracker-account-section',
  imports: [ErrorStateComponent, MatButton, MatCard, MatIcon, MatProgressSpinner, TranslocoPipe],
  template: `
    <mat-card appearance="outlined" class="section">
      <h2 class="title">{{ 'profile.tracker.title' | transloco }}</h2>
      <p>{{ 'profile.tracker.why' | transloco }}</p>
      <p class="muted">{{ 'profile.tracker.scope' | transloco }}</p>

      @if (projectName(); as name) {
        <dl class="facts">
          <dt>{{ 'profile.tracker.project' | transloco }}</dt>
          <dd>{{ name }}</dd>
          <dt>{{ 'profile.tracker.stateLabel' | transloco }}</dt>
          <dd>
            @switch (store.status()) {
              @case ('loading') {
                <mat-progress-spinner
                  mode="indeterminate"
                  diameter="20"
                  role="status"
                  [attr.aria-label]="'profile.tracker.loading' | transloco"
                />
              }
              @case ('ready') {
                <span class="state" [class.linked]="store.linked()">
                  <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">{{
                    store.linked() ? 'check_circle' : 'radio_button_unchecked'
                  }}</mat-icon>
                  {{
                    (store.linked() ? 'profile.tracker.linked' : 'profile.tracker.notLinked')
                      | transloco
                  }}
                </span>
              }
            }
          </dd>
        </dl>
      }

      @if (store.status() === 'error') {
        <app-error-state [error]="store.error()" (retry)="reload()" />
      }

      @if (store.status() === 'ready') {
        <div class="actions">
          @if (store.linked()) {
            <button mat-stroked-button type="button" [disabled]="store.busy()" (click)="revoke()">
              {{ 'profile.tracker.revoke' | transloco }}
            </button>
          } @else {
            <button mat-flat-button type="button" [disabled]="store.busy()" (click)="claim()">
              {{ 'profile.tracker.claim' | transloco }}
            </button>
          }
        </div>
      }

      @if (problem(); as text) {
        <p class="problem" role="alert">
          {{ 'profile.tracker.failed' | transloco: { reason: text } }}
        </p>
      }
    </mat-card>
  `,
  styles: `
    :host {
      display: block;
    }

    .section {
      padding: 16px 24px 24px;
    }

    .title {
      margin: 0 0 8px;
      font: var(--mat-sys-title-large);
    }

    p {
      margin: 0 0 12px;
    }

    .muted {
      color: var(--mat-sys-on-surface-variant);
    }

    .facts {
      display: grid;
      grid-template-columns: max-content 1fr;
      gap: 8px 24px;
      margin: 0 0 16px;
    }

    .facts dt {
      color: var(--mat-sys-on-surface-variant);
    }

    .facts dd {
      margin: 0;
    }

    .state {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font: var(--mat-sys-label-large);
    }

    .state.linked {
      color: var(--mat-sys-primary);
    }

    .problem {
      margin: 12px 0 0;
      color: var(--mat-sys-error);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrackerAccountSectionComponent {
  protected readonly store = inject(TrackerLinksStore);
  private readonly projects = inject(ProjectContextStore);
  private readonly dialog = inject(MatDialog);
  private readonly confirmDialog = inject(ConfirmDialog);
  private readonly transloco = inject(TranslocoService);
  private readonly viewContainerRef = inject(ViewContainerRef);

  protected readonly projectName = computed(
    () => this.projects.activeMembership()?.projectName ?? null,
  );
  private readonly actionError = signal<ReturnType<typeof describeError> | null>(null);
  protected readonly problem = computed(() => this.actionError()?.text ?? null);

  constructor() {
    effect(() => {
      const projectId = this.projects.activeProjectId();
      untracked(() => {
        this.actionError.set(null);
        this.store.clearCandidates();
        if (projectId === null) {
          this.store.reset();
        } else {
          void this.store.load(projectId);
        }
      });
    });
    // Leaving the page: no name of a person of the tracker stays behind.
    inject(DestroyRef).onDestroy(() => this.store.clearCandidates());
  }

  protected reload(): void {
    const projectId = this.projects.activeProjectId();
    if (projectId !== null) {
      void this.store.load(projectId);
    }
  }

  protected async claim(): Promise<void> {
    const projectId = this.projects.activeProjectId();
    if (projectId === null) {
      return;
    }
    this.actionError.set(null);
    const data: TrackerClaimDialogData = { projectId };
    const reference = this.dialog.open<
      TrackerClaimDialogComponent,
      TrackerClaimDialogData,
      boolean
    >(TrackerClaimDialogComponent, {
      data,
      width: '480px',
      viewContainerRef: this.viewContainerRef,
    });
    await firstValueFrom(reference.afterClosed());
    this.store.clearCandidates();
  }

  protected async revoke(): Promise<void> {
    const projectId = this.projects.activeProjectId();
    if (projectId === null) {
      return;
    }
    const confirmed = await this.confirmDialog.confirm({
      titleKey: 'profile.tracker.revokeConfirm.title',
      messageKey: 'profile.tracker.revokeConfirm.message',
      confirmKey: 'profile.tracker.revokeConfirm.confirm',
    });
    if (!confirmed) {
      return;
    }
    this.actionError.set(null);
    const outcome = await this.store.revoke(projectId);
    if (!outcome.ok) {
      this.actionError.set(describeError(this.transloco, outcome.error));
    }
  }
}
