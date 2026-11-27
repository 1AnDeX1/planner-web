import { Injectable } from '@angular/core';
import { SeenResultsStoragePort } from '../../application/feedback/seen-results-storage.port';
import { SafeStorage } from './safe-storage';

export const SEEN_RESULTS_STORAGE_PREFIX = 'planner.seenResults.';

@Injectable()
export class SeenResultsStorageAdapter extends SeenResultsStoragePort {
  private readonly storage = new SafeStorage();

  override read(projectId: string): readonly string[] | null {
    const text = this.storage.get(SEEN_RESULTS_STORAGE_PREFIX + projectId);
    if (text === null) {
      return null;
    }
    try {
      const value: unknown = JSON.parse(text);
      return Array.isArray(value)
        ? value.filter((id): id is string => typeof id === 'string')
        : null;
    } catch {
      return null;
    }
  }

  override write(projectId: string, forecastIds: readonly string[]): void {
    this.storage.set(SEEN_RESULTS_STORAGE_PREFIX + projectId, JSON.stringify(forecastIds));
  }
}
