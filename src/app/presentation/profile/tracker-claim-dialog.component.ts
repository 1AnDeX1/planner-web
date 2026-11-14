import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
} from '@angular/core';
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
import { MatFormField, MatHint, MatLabel } from '@angular/material/form-field';
import { MatInput } from '@angular/material/input';
import { MatProgressBar } from '@angular/material/progress-bar';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import {
  CANDIDATE_MAX_LENGTH,
  TrackerLinksStore,
} from '../../application/feedback/tracker-links.store';
import { AppError } from '../../domain/common/app-error';
import { TrackerAccountCandidate } from '../../domain/feedback/tracker-link';
import { ConfirmDialog } from '../shared/confirm-dialog/confirm-dialog.component';
import { describeError, describeFieldError } from '../shared/error-message';

export interface TrackerClaimDialogData {
  readonly projectId: string;
}

/**
 * Finds the user among the people of the tracker and lets them confirm which account is theirs.
 * The names live here only: they are dropped when one is picked, when the dialog is closed (by
 * any means) and when the page is left, and they are never written anywhere.
 */
@Component({
  selector: 'app-tracker-claim-dialog',
  imports: [
    FormsModule,
    MatButton,
    MatDialogActions,
    MatDialogClose,
    MatDialogContent,
    MatDialogTitle,
    MatFormField,
    MatHint,
    MatInput,
    MatLabel,
    MatProgressBar,
    TranslocoPipe,
  ],
  template: `
    <h2 mat-dialog-title>{{ 'profile.tracker.dialog.title' | transloco }}</h2>
    <mat-dialog-content>
      <mat-form-field class="search">
        <mat-label>{{ 'profile.tracker.dialog.searchLabel' | transloco }}</mat-label>
        <input
          matInput
          type="search"
          autocomplete="off"
          cdkFocusInitial
          [maxlength]="maxLength"
          [ngModel]="query()"
          (ngModelChange)="typed($event)"
        />
        <mat-hint>{{ 'profile.tracker.dialog.hint' | transloco }}</mat-hint>
      </mat-form-field>

      @if (links.searchStatus() === 'searching' || links.busy()) {
        <mat-progress-bar
          mode="indeterminate"
          [attr.aria-label]="'profile.tracker.dialog.searching' | transloco"
        />
      }

      <div class="results" aria-live="polite">
        @if (claimProblem(); as problem) {
          <p class="message error" role="alert">
            {{ 'profile.tracker.failed' | transloco: { reason: problem } }}
          </p>
        } @else if (searchProblem(); as text) {
          <p class="message error">{{ text }}</p>
        } @else if (links.searchStatus() === 'ready' && links.candidates().length === 0) {
          <p class="message">{{ 'profile.tracker.dialog.none' | transloco }}</p>
        }
      </div>

      @if (links.candidates().length > 0) {
        <ul class="list" [attr.aria-label]="'profile.tracker.dialog.resultsLabel' | transloco">
          @for (candidate of links.candidates(); track candidate.id) {
            <li>
              <button
                type="button"
                class="result"
                [disabled]="links.busy()"
                (click)="pick(candidate)"
              >
                {{ candidate.displayName }}
              </button>
            </li>
          }
        </ul>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" [mat-dialog-close]="false">
        {{ 'profile.tracker.dialog.cancel' | transloco }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    :host {
      display: block;
    }

    .search {
      width: 100%;
      min-width: 320px;
    }

    .message {
      margin: 8px 0;
      color: var(--mat-sys-on-surface-variant);
    }

    .message.error {
      color: var(--mat-sys-error);
    }

    .list {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin: 8px 0 0;
      padding: 0;
      list-style: none;
    }

    .result {
      width: 100%;
      padding: 10px 12px;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: var(--mat-sys-corner-small);
      background: var(--mat-sys-surface);
      color: var(--mat-sys-on-surface);
      text-align: left;
      cursor: pointer;
    }

    .result:hover:not(:disabled) {
      background: var(--mat-sys-surface-container-high);
    }

    .result:focus-visible {
      outline: 2px solid var(--mat-sys-primary);
      outline-offset: 2px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TrackerClaimDialogComponent {
  private readonly dialogRef =
    inject<MatDialogRef<TrackerClaimDialogComponent, boolean>>(MatDialogRef);
  private readonly transloco = inject(TranslocoService);
  private readonly confirmDialog = inject(ConfirmDialog);
  private readonly data = inject<TrackerClaimDialogData>(MAT_DIALOG_DATA);
  protected readonly links = inject(TrackerLinksStore);

  protected readonly maxLength = CANDIDATE_MAX_LENGTH;
  protected readonly query = signal('');
  private readonly claimError = signal<AppError | null>(null);

  protected readonly searchProblem = computed(() => {
    const error = this.links.searchError();
    return error === null ? null : describeError(this.transloco, error).text;
  });

  protected readonly claimProblem = computed(() => {
    const error = this.claimError();
    if (error === null) {
      return null;
    }
    const codes = error.fieldErrors['externalAccountId'];
    return codes !== undefined && codes.length > 0
      ? describeFieldError(this.transloco, codes[0])
      : describeError(this.transloco, error).text;
  });

  constructor() {
    // However the dialog ends, the names go with it.
    inject(DestroyRef).onDestroy(() => this.links.clearCandidates());
  }

  protected typed(text: string): void {
    this.query.set(text);
    this.claimError.set(null);
    this.links.search(this.data.projectId, text);
  }

  protected async pick(candidate: TrackerAccountCandidate): Promise<void> {
    const confirmed = await this.confirmDialog.confirm({
      titleKey: 'profile.tracker.confirm.title',
      messageKey: 'profile.tracker.confirm.message',
      confirmKey: 'profile.tracker.confirm.confirm',
      params: { name: candidate.displayName },
    });
    if (!confirmed) {
      return;
    }
    this.query.set('');
    const outcome = await this.links.claim(this.data.projectId, candidate.id);
    if (outcome.ok) {
      this.dialogRef.close(true);
    } else {
      this.claimError.set(outcome.error);
    }
  }
}
