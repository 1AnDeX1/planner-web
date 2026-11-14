import { Injectable } from '@angular/core';
import { UnitStoragePort } from '../../application/forecasts/unit-storage.port';
import { DurationUnit, isDurationUnit } from '../../domain/common/duration';
import { SafeStorage } from './safe-storage';

export const UNIT_STORAGE_KEY = 'planner.unit';

@Injectable()
export class UnitStorageAdapter extends UnitStoragePort {
  private readonly storage = new SafeStorage();

  override read(): DurationUnit | null {
    const value = this.storage.get(UNIT_STORAGE_KEY);
    return isDurationUnit(value) ? value : null;
  }

  override write(unit: DurationUnit): void {
    this.storage.set(UNIT_STORAGE_KEY, unit);
  }
}
