/** The length of the working day of a project, for showing durations in days. Rejects with `AppError`. */
export abstract class ProjectWorkdayPort {
  /** Minutes in one working day (the API's `workDayMinutes` of the project; any member may read it). */
  abstract getWorkdayMinutes(projectId: string): Promise<number>;
}
