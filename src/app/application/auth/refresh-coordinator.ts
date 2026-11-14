/**
 * Single-flight guard: while one refresh runs, every caller gets the same promise, so a burst
 * of 401 answers never causes parallel refreshes (rotating refresh tokens would reject them).
 * Once the shared promise settles (either way) the next call starts a new one.
 */
export class RefreshCoordinator<T> {
  private inFlight: Promise<T> | null = null;

  run(start: () => Promise<T>): Promise<T> {
    if (this.inFlight === null) {
      const shared = start().finally(() => {
        if (this.inFlight === shared) {
          this.inFlight = null;
        }
      });
      this.inFlight = shared;
    }
    return this.inFlight;
  }
}
