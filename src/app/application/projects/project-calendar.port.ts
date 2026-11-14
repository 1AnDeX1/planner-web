import { CalendarSnapshot, ProjectCalendar } from '../../domain/projects/calendar';

/** The working calendar of a project. Rejects with `AppError`. */
export abstract class ProjectCalendarPort {
  /** Minutes in one working day (the API's `workDayMinutes` of the project; any member may read it). */
  abstract getWorkdayMinutes(projectId: string): Promise<number>;
  /** The whole calendar. The contract has no calendar read: it is part of the project (team lead view). */
  abstract get(projectId: string): Promise<CalendarSnapshot>;
  /** Replaces the calendar (team lead). The server derives the working-day length and recomputes the history. */
  abstract save(projectId: string, calendar: ProjectCalendar): Promise<CalendarSnapshot>;
}
