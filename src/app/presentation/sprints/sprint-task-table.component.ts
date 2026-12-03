import {
  CdkDrag,
  CdkDragDrop,
  CdkDragHandle,
  CdkDragPreview,
  CdkDropList,
} from '@angular/cdk/drag-drop';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { MatIconButton } from '@angular/material/button';
import { MatIcon } from '@angular/material/icon';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { TermTooltipComponent } from '../shared/term-tooltip/term-tooltip.component';

/** One task of the table, with its texts ready. A value that is not known yet is `null`. */
export interface TaskRow {
  readonly id: string;
  /** `null` while the title is not known. */
  readonly title: string | null;
  readonly issueKey: string | null;
  readonly range: string | null;
  readonly p50: string | null;
  readonly estimate: string | null;
  /** The share of the uncertainty of the sum, as text. */
  readonly share: string | null;
  /** The numbers of the task have not arrived yet. */
  readonly pending: boolean;
}

/** Where the line "recommended up to here" goes. */
export interface Boundary {
  /** How many tasks from the top are recommended. */
  readonly count: number;
  /** False while the recommendation of the current settings is waited for. */
  readonly current: boolean;
}

/**
 * The tasks of a plan in the order of priority. The order is changed by dragging a row by its
 * handle, or with the "up" and "down" buttons (the keyboard way); focus stays on the button and the
 * new place is announced.
 */
@Component({
  selector: 'app-sprint-task-table',
  imports: [
    CdkDrag,
    CdkDragHandle,
    CdkDragPreview,
    CdkDropList,
    MatIcon,
    MatIconButton,
    RouterLink,
    TermTooltipComponent,
    TranslocoPipe,
  ],
  templateUrl: './sprint-task-table.component.html',
  styleUrl: './sprint-task-table.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SprintTaskTableComponent {
  private readonly transloco = inject(TranslocoService);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  readonly rows = input.required<readonly TaskRow[]>();
  readonly boundary = input<Boundary | null>(null);

  readonly moved = output<{ from: number; to: number }>();
  readonly removed = output<string>();

  protected readonly announcement = signal('');

  protected drop(event: CdkDragDrop<unknown>): void {
    if (event.previousIndex !== event.currentIndex) {
      this.move(event.previousIndex, event.currentIndex);
    }
  }

  /** A move by a button: the row moves in the page, so focus is put back on the same button. */
  protected step(index: number, direction: -1 | 1): void {
    const target = index + direction;
    if (target < 0 || target >= this.rows().length) {
      return;
    }
    const id = this.rows()[index].id;
    this.move(index, target);
    afterNextRender(
      () => {
        // At an end of the list the pressed button is disabled: the other one takes the focus.
        const wanted = direction === -1 ? 'up' : 'down';
        const other = direction === -1 ? 'down' : 'up';
        const button = this.button(id, wanted);
        (button?.disabled === false ? button : this.button(id, other))?.focus();
      },
      { injector: this.injector },
    );
  }

  protected name(row: TaskRow): string {
    return row.title ?? row.issueKey ?? this.transloco.translate('sprints.tasks.unnamed');
  }

  private move(from: number, to: number): void {
    const row = this.rows()[from];
    this.moved.emit({ from, to });
    this.announcement.set(
      this.transloco.translate('sprints.tasks.movedTo', {
        title: this.name(row),
        position: to + 1,
        count: this.rows().length,
      }),
    );
  }

  private button(id: string, direction: 'up' | 'down'): HTMLButtonElement | null {
    return this.element.nativeElement.querySelector<HTMLButtonElement>(
      `button[data-move="${id}-${direction}"]`,
    );
  }

  /** The two halves of "from – to", the dash staying with the first one. */
  protected rangeParts(range: string | null): readonly string[] {
    return (range ?? '…').split(/(?<=–) /);
  }
}
