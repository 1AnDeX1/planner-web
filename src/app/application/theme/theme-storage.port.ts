import { ThemeMode } from '../../domain/common/theme-mode';

/** Persists the chosen theme mode. Must never throw. */
export abstract class ThemeStoragePort {
  /** The stored mode, or `null` when nothing valid is stored or storage is unavailable. */
  abstract read(): ThemeMode | null;
  abstract write(mode: ThemeMode): void;
}
