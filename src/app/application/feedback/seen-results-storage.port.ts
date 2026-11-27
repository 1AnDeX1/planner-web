/**
 * Remembers, per project, which forecasts with an actual time the user has already seen in the list.
 * Only ids are kept. Neither method fails: without a storage nothing is remembered.
 */
export abstract class SeenResultsStoragePort {
  /** `null` when nothing was remembered for the project. */
  abstract read(projectId: string): readonly string[] | null;
  abstract write(projectId: string, forecastIds: readonly string[]): void;
}
