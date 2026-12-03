import { DOCUMENT, Injectable, inject, signal } from '@angular/core';
import { ThemeMode } from '../../domain/common/theme-mode';
import { ThemeStoragePort } from './theme-storage.port';

/**
 * Light / dark / follow-the-system theme, light unless a choice is stored. The mode is mirrored to
 * the `data-theme` attribute of `<html>` (absent for `system`, so `prefers-color-scheme` applies)
 * and persisted via the port.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly storage = inject(ThemeStoragePort);
  private readonly root = inject(DOCUMENT).documentElement;

  private readonly modeState = signal<ThemeMode>(this.storage.read() ?? 'light');
  readonly mode = this.modeState.asReadonly();

  constructor() {
    this.apply(this.modeState());
  }

  setMode(mode: ThemeMode): void {
    this.modeState.set(mode);
    this.apply(mode);
    this.storage.write(mode);
  }

  private apply(mode: ThemeMode): void {
    if (mode === 'system') {
      this.root.removeAttribute('data-theme');
    } else {
      this.root.setAttribute('data-theme', mode);
    }
  }
}
