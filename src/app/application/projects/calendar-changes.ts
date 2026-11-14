import { Injectable, signal } from '@angular/core';

/**
 * Counts the saved changes of any project calendar. A store that caches the length of a working
 * day (the forecast store) watches `version` and drops its cache when it changes, so the
 * "working days" switch takes the new value at once.
 */
@Injectable({ providedIn: 'root' })
export class CalendarChanges {
  private readonly versionState = signal(0);

  readonly version = this.versionState.asReadonly();

  notify(): void {
    this.versionState.update((value) => value + 1);
  }
}
