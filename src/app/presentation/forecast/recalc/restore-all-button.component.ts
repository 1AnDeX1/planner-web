import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { MatButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { TranslocoPipe } from '@jsverse/transloco';
import { RecalcStore } from '../../../application/forecasts/recalc.store';
import { ConfirmDialog } from '../../shared/confirm-dialog/confirm-dialog.component';

/**
 * "Take every exclusion back": asks first, because the reasons and notes go with them, then
 * recalculates through `RecalcStore` like any other action. The parent decides where it is offered.
 */
@Component({
  selector: 'app-restore-all-button',
  imports: [MatButton, MatIcon, TranslocoPipe],
  template: `
    <button mat-stroked-button type="button" class="restore-all" (click)="restoreAll()">
      <mat-icon fontSet="material-symbols-outlined" aria-hidden="true">restore</mat-icon>
      {{ 'recalc.restoreAll.button' | transloco }}
    </button>
  `,
  styles: `
    :host {
      display: block;
      align-self: flex-start;
      max-width: 100%;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RestoreAllButtonComponent {
  private readonly recalc = inject(RecalcStore);
  private readonly confirmDialog = inject(ConfirmDialog);

  /** Gets the focus after a confirmation: this button goes away together with the exclusions. */
  readonly focusAfter = input.required<HTMLElement>();

  protected async restoreAll(): Promise<void> {
    const target = this.focusAfter();
    const confirmed = await this.confirmDialog.confirm({
      titleKey: 'recalc.restoreAll.title',
      messageKey: 'recalc.restoreAll.message',
      confirmKey: 'recalc.restoreAll.confirm',
    });
    if (!confirmed) {
      return;
    }
    this.recalc.restoreAll();
    setTimeout(() => target.focus());
  }
}
