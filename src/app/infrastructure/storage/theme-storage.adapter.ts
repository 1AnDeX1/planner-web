import { Injectable } from '@angular/core';
import { ThemeStoragePort } from '../../application/theme/theme-storage.port';
import { ThemeMode, isThemeMode } from '../../domain/common/theme-mode';
import { SafeStorage } from './safe-storage';

export const THEME_STORAGE_KEY = 'planner.theme';

@Injectable()
export class ThemeStorageAdapter extends ThemeStoragePort {
  private readonly storage = new SafeStorage();

  override read(): ThemeMode | null {
    const value = this.storage.get(THEME_STORAGE_KEY);
    return isThemeMode(value) ? value : null;
  }

  override write(mode: ThemeMode): void {
    this.storage.set(THEME_STORAGE_KEY, mode);
  }
}
