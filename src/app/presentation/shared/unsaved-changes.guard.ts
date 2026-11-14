import { inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';
import { ConfirmDialog } from './confirm-dialog/confirm-dialog.component';

/** A page that can hold edits the user has not saved. */
export interface HasUnsavedChanges {
  hasUnsavedChanges(): boolean;
}

/** Leaving a page with unsaved edits asks first; nothing is lost silently. */
export const unsavedChangesGuard: CanDeactivateFn<HasUnsavedChanges> = (component) =>
  component.hasUnsavedChanges()
    ? inject(ConfirmDialog).confirm({
        titleKey: 'shared.unsaved.title',
        messageKey: 'shared.unsaved.message',
        confirmKey: 'shared.unsaved.leave',
        cancelKey: 'shared.unsaved.stay',
      })
    : true;
