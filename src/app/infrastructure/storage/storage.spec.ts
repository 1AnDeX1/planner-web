import { TestBed } from '@angular/core/testing';
import {
  ACTIVE_PROJECT_STORAGE_KEY,
  ActiveProjectStorageAdapter,
} from './active-project-storage.adapter';
import { SafeStorage } from './safe-storage';
import { SeenResultsStorageAdapter } from './seen-results-storage.adapter';
import { ThemeStorageAdapter } from './theme-storage.adapter';
import { UNIT_STORAGE_KEY, UnitStorageAdapter } from './unit-storage.adapter';

const create = <T>(adapter: new () => T): T => TestBed.runInInjectionContext(() => new adapter());

describe('SafeStorage', () => {
  it('reads what it wrote', () => {
    const storage = new SafeStorage();

    storage.set('planner.unit', 'days');

    expect(storage.get('planner.unit')).toBe('days');
    expect(storage.get('planner.missing')).toBeNull();
  });

  it('returns nothing when the browser forbids reading (private mode)', () => {
    // Stub: every read throws, as a blocked storage does.
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });

    expect(new SafeStorage().get('planner.unit')).toBeNull();
  });

  it('forgets silently when the browser forbids writing (quota, private mode)', () => {
    const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });

    expect(() => new SafeStorage().set('planner.unit', 'days')).not.toThrow();
    expect(write).toHaveBeenCalledOnce();
  });
});

describe('storage adapters', () => {
  it('remembers the theme and rejects an unknown value', () => {
    const theme = create(ThemeStorageAdapter);

    theme.write('dark');
    expect(theme.read()).toBe('dark');

    localStorage.setItem('planner.theme', 'neon');
    expect(theme.read()).toBeNull();
  });

  it('[UC-02] remembers the unit of durations and rejects an unknown value', () => {
    const unit = create(UnitStorageAdapter);

    unit.write('days');
    expect(unit.read()).toBe('days');

    localStorage.setItem(UNIT_STORAGE_KEY, 'weeks');
    expect(unit.read()).toBeNull();
  });

  it('remembers the id of the active project only', () => {
    const project = create(ActiveProjectStorageAdapter);

    expect(project.read()).toBeNull();
    project.write('p-1');

    expect(project.read()).toBe('p-1');
    expect(Object.keys(localStorage)).toEqual([ACTIVE_PROJECT_STORAGE_KEY]);
  });

  it('treats an empty project id as none', () => {
    localStorage.setItem(ACTIVE_PROJECT_STORAGE_KEY, '');

    expect(create(ActiveProjectStorageAdapter).read()).toBeNull();
  });

  it('[UC-04] remembers the seen results per project', () => {
    const seen = create(SeenResultsStorageAdapter);

    seen.write('p-1', ['a', 'b']);

    expect(seen.read('p-1')).toEqual(['a', 'b']);
    expect(seen.read('p-2')).toBeNull();
  });

  it.each([
    ['not JSON', '{', null],
    ['not a list', '{"a":1}', null],
    ['a mixed list', '["a",1,null]', ['a']],
  ])('[UC-04] reads %s safely', (_what, stored, expected) => {
    localStorage.setItem('planner.seenResults.p-1', stored);

    expect(create(SeenResultsStorageAdapter).read('p-1')).toEqual(expected);
  });
});
