import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { getByRole, textOf } from '../../../../testing/dom';
import { render } from '../../../../testing/render';
import { ExcludeDialogComponent, ExcludeDialogData } from './exclude-dialog.component';

describe('[UC-03] the dialog "exclude an analog"', () => {
  @Component({ template: '' })
  class Page {}

  /** The data of the dialog is a dummy where a test does not look at it. */
  const open = async (data: ExcludeDialogData = { key: 'DEMO-3' }) => {
    const view = await render(Page);
    /** Spy: what the dialog answered with. */
    const closed = vi.fn();
    TestBed.inject(MatDialog)
      .open(ExcludeDialogComponent, { data })
      .afterClosed()
      .subscribe(closed);
    await view.stable();
    const dialog = getByRole(document.body, 'dialog');
    const confirm = () => getByRole<HTMLButtonElement>(dialog, 'button', 'Виключити');
    return { view, dialog, closed, confirm };
  };

  it('names the issue and offers the four reasons of the contract', async () => {
    const { dialog } = await open();

    expect(textOf(dialog)).toContain('DEMO-3');
    expect(dialog.querySelectorAll('input[type="radio"]')).toHaveLength(4);
  });

  it('excludes nothing until a reason is chosen', async () => {
    const { confirm } = await open();

    expect(confirm().disabled).toBe(true);
  });

  it('answers with the chosen reason', async () => {
    const { view, dialog, closed, confirm } = await open();

    dialog.querySelector<HTMLInputElement>('input[type="radio"][value="anomaly"]')?.click();
    await view.stable();
    confirm().click();
    await view.stable();

    expect(closed).toHaveBeenCalledExactlyOnceWith('anomaly');
  });

  it('answers with nothing when cancelled', async () => {
    const { view, dialog, closed } = await open();

    getByRole(dialog, 'button', 'Скасувати').click();
    await view.stable();

    expect(closed).toHaveBeenCalledExactlyOnceWith(undefined);
  });
});
