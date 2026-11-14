import { TrackerType } from './connection';
import { ProjectCalendar } from './calendar';
import { Readiness } from './data-quality';

/** A project as the API describes it, limited to what F05 needs (parameters and mappings: F08). */
export interface Project {
  readonly id: string;
  readonly connectionId: string;
  readonly name: string;
  readonly externalKey: string;
  readonly trackerType: TrackerType;
  readonly workDayMinutes: number;
  readonly calendar: ProjectCalendar;
  readonly mappingVersion: number;
  readonly readiness: Readiness;
}
