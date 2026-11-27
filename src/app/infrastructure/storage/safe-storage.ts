/**
 * localStorage wrapper that never throws (private mode, blocked storage, quota).
 * Only non-sensitive values may go through it: planner.theme, planner.activeProject, planner.unit,
 * planner.seenResults.<project id> (ids of forecasts).
 */
export class SafeStorage {
  get(key: string): string | null {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  }

  set(key: string, value: string): void {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Storage is unavailable: the value simply is not remembered.
    }
  }
}
