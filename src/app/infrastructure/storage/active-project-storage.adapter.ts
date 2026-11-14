import { Injectable } from '@angular/core';
import { ActiveProjectStoragePort } from '../../application/projects/active-project-storage.port';
import { SafeStorage } from './safe-storage';

export const ACTIVE_PROJECT_STORAGE_KEY = 'planner.activeProject';

/** Stores only the project id (not sensitive). */
@Injectable()
export class ActiveProjectStorageAdapter extends ActiveProjectStoragePort {
  private readonly storage = new SafeStorage();

  override read(): string | null {
    const value = this.storage.get(ACTIVE_PROJECT_STORAGE_KEY);
    return value !== null && value.length > 0 ? value : null;
  }

  override write(projectId: string): void {
    this.storage.set(ACTIVE_PROJECT_STORAGE_KEY, projectId);
  }
}
