import { Injectable, inject, signal } from '@angular/core';
import { DurationUnit } from '../../domain/common/duration';
import { UnitStoragePort } from './unit-storage.port';

/**
 * The unit durations are shown in (hours or working days), remembered across visits. One copy for
 * the whole application, so the toggle on a forecast, in the list and in the profile agree.
 */
@Injectable({ providedIn: 'root' })
export class UnitPreferenceStore {
  private readonly storage = inject(UnitStoragePort);
  private readonly unitState = signal<DurationUnit>(this.storage.read() ?? 'hours');

  readonly unit = this.unitState.asReadonly();

  setUnit(unit: DurationUnit): void {
    this.unitState.set(unit);
    this.storage.write(unit);
  }
}
