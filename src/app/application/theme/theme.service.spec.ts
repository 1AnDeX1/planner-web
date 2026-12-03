import { TestBed } from '@angular/core/testing';
import { configureStores, portOf } from '../../../testing/store-kit';
import { ThemeMode } from '../../domain/common/theme-mode';
import { ThemeStoragePort } from './theme-storage.port';
import { ThemeService } from './theme.service';

function create(stored: ThemeMode | null) {
  const write = vi.fn<ThemeStoragePort['write']>();
  configureStores([portOf(ThemeStoragePort, { read: () => stored, write })]);
  return { theme: TestBed.inject(ThemeService), write };
}

const attribute = () => document.documentElement.getAttribute('data-theme');

describe('ThemeService', () => {
  it('is light when nothing is stored, and stores nothing by itself', () => {
    const { theme, write } = create(null);

    expect(theme.mode()).toBe('light');
    expect(attribute()).toBe('light');
    expect(write).not.toHaveBeenCalled();
  });

  it.each(['dark', 'light'] as const)('prefers the stored choice: %s', (stored) => {
    const { theme } = create(stored);

    expect(theme.mode()).toBe(stored);
    expect(attribute()).toBe(stored);
  });

  it('leaves the document to the system setting when the stored choice says so', () => {
    const { theme } = create('system');

    expect(theme.mode()).toBe('system');
    expect(attribute()).toBeNull();
  });

  it('switches at once and remembers every choice', () => {
    const { theme, write } = create(null);

    theme.setMode('dark');
    expect(theme.mode()).toBe('dark');
    expect(attribute()).toBe('dark');

    theme.setMode('system');
    expect(attribute()).toBeNull();

    theme.setMode('light');
    expect(attribute()).toBe('light');

    expect(write.mock.calls).toEqual([['dark'], ['system'], ['light']]);
  });
});
