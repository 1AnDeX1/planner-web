import { effect, untracked } from '@angular/core';
import { SessionStore } from './session.store';

/**
 * Runs `reset` when the signed-in user changes (sign-out, another user signing in), so a store
 * never shows one user's data to the next. Call it from a constructor (injection context).
 * The first run only remembers the current user.
 */
export function resetOnUserChange(session: SessionStore, reset: () => void): void {
  let lastUserId: string | null | undefined;
  effect(() => {
    const userId = session.user()?.id ?? null;
    untracked(() => {
      if (lastUserId !== undefined && lastUserId !== userId) {
        reset();
      }
      lastUserId = userId;
    });
  });
}
