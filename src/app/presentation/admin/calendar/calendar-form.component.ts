import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { MatButton, MatIconButton } from '@angular/material/button';
import { MatCheckbox } from '@angular/material/checkbox';
import { MatFormField, MatLabel } from '@angular/material/form-field';
import { MatIcon } from '@angular/material/icon';
import { MatInput } from '@angular/material/input';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { MatOption, MatSelect } from '@angular/material/select';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { CalendarStore } from '../../../application/projects/calendar.store';
import {
  ProjectCalendar,
  WEEK_DAYS,
  addHoliday,
  addWorkHours,
  removeHoliday,
  removeWorkHours,
  setWorkHours,
  toggleWorkDay,
  totalMinutes,
} from '../../../domain/projects/calendar';
import { CalendarField } from '../../../domain/projects/calendar-validation';
import { formatDate } from '../../../domain/common/date-format';
import { describeError, describeFieldError } from '../../shared/error-message';
import { DurationText } from '../../shared/duration-text';
import { ErrorStateComponent } from '../../shared/error-state/error-state.component';

/** IANA zone names the browser knows; the zone the project already has is always offered. */
function knownTimeZones(current: string): readonly string[] {
  let zones: string[] = [];
  try {
    zones = Intl.supportedValuesOf('timeZone');
  } catch {
    // An old browser: the list is just the current zone.
  }
  return current === '' || zones.includes(current) ? zones : [current, ...zones];
}

/** `yyyy-MM-dd` shown as `dd.mm.yyyy` without going through a time zone. */
function showHoliday(value: string): string {
  const [year, month, day] = value.split('-').map(Number);
  return formatDate(new Date(year, month - 1, day));
}

/**
 * The working calendar of one project: weekdays, working intervals, holidays (as `yyyy-MM-dd`
 * strings) and the time zone. The store is provided by the page that hosts this component.
 */
@Component({
  selector: 'app-calendar-form',
  imports: [
    ErrorStateComponent,
    MatButton,
    MatCheckbox,
    MatFormField,
    MatIcon,
    MatIconButton,
    MatInput,
    MatLabel,
    MatOption,
    MatProgressSpinner,
    MatSelect,
    TranslocoPipe,
  ],
  templateUrl: './calendar-form.component.html',
  styleUrl: './calendar-form.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CalendarFormComponent {
  private readonly transloco = inject(TranslocoService);
  private readonly durationText = inject(DurationText);
  protected readonly store = inject(CalendarStore);

  /** The host page reloads the calendar (it knows the project). */
  readonly retry = output<void>();

  protected readonly weekDays = WEEK_DAYS;
  protected readonly newHoliday = signal('');

  protected readonly timeZones = computed(() => knownTimeZones(this.store.draft()?.timeZone ?? ''));

  protected readonly dayLength = computed(() => {
    const draft = this.store.draft();
    return draft === null ? '' : this.durationText.format(totalMinutes(draft.workHours), 'hours');
  });

  protected readonly holidays = computed(() =>
    (this.store.draft()?.holidays ?? []).map((value) => ({ value, text: showHoliday(value) })),
  );

  protected readonly saveMessage = computed(() => {
    const error = this.store.saveError();
    // Field errors are shown beside their fields.
    return error === null || Object.keys(error.fieldErrors).length > 0
      ? null
      : describeError(this.transloco, error).text;
  });

  protected messages(field: CalendarField): readonly string[] {
    return (this.store.errors()[field] ?? []).map((code) =>
      describeFieldError(this.transloco, code),
    );
  }

  protected toggleDay(day: number): void {
    this.edit((calendar) => toggleWorkDay(calendar, day));
  }

  protected setFrom(index: number, value: string): void {
    this.edit((calendar) => setWorkHours(calendar, index, { from: value }));
  }

  protected setTo(index: number, value: string): void {
    this.edit((calendar) => setWorkHours(calendar, index, { to: value }));
  }

  protected addInterval(): void {
    this.edit(addWorkHours);
  }

  protected removeInterval(index: number): void {
    this.edit((calendar) => removeWorkHours(calendar, index));
  }

  protected setTimeZone(zone: string): void {
    this.edit((calendar) => ({ ...calendar, timeZone: zone }));
  }

  protected addHoliday(): void {
    const value = this.newHoliday();
    if (value !== '') {
      this.edit((calendar) => addHoliday(calendar, value));
      this.newHoliday.set('');
    }
  }

  protected removeHoliday(value: string): void {
    this.edit((calendar) => removeHoliday(calendar, value));
  }

  protected save(): void {
    void this.store.save();
  }

  protected reload(): void {
    this.retry.emit();
  }

  private edit(change: (calendar: ProjectCalendar) => ProjectCalendar): void {
    const draft = this.store.draft();
    if (draft !== null) {
      this.store.update(change(draft));
    }
  }
}
