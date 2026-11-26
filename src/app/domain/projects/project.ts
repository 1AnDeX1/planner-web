import { TrackerType } from './connection';
import { Readiness } from './data-quality';

/** A project as the API describes it, limited to what the wizard and the settings need. */
export interface Project {
  readonly id: string;
  readonly connectionId: string;
  readonly name: string;
  readonly externalKey: string;
  readonly trackerType: TrackerType;
  readonly workDayMinutes: number;
  readonly readiness: Readiness;
}
