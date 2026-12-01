import { EnvironmentProviders, Provider, Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { AuthPort } from '../app/application/auth/auth.port';
import { SessionStore } from '../app/application/auth/session.store';
import { UnitStoragePort } from '../app/application/forecasts/unit-storage.port';
import { ActiveProjectStoragePort } from '../app/application/projects/active-project-storage.port';
import { DurationUnit } from '../app/domain/common/duration';
import { FakeAuthPort } from './fake-auth.port';
import { TEST_PASSWORD } from './fixtures/auth';

/** Fake storage of the chosen unit: a variable instead of the browser's storage. */
export class MemoryUnitStorage extends UnitStoragePort {
  constructor(public value: DurationUnit | null = null) {
    super();
  }
  override read(): DurationUnit | null {
    return this.value;
  }
  override write(unit: DurationUnit): void {
    this.value = unit;
  }
}

export class MemoryActiveProjectStorage extends ActiveProjectStoragePort {
  constructor(public value: string | null = null) {
    super();
  }
  override read(): string | null {
    return this.value;
  }
  override write(projectId: string): void {
    this.value = projectId;
  }
}

/** A port as a test double: only the methods the test is about; calling another one fails. */
export function portOf<T>(port: Type<T> | (abstract new () => T), methods: Partial<T>) {
  return { provide: port, useValue: methods };
}

/** A test bed for stores: the fake authentication service plus the providers of the test. */
export function configureStores(
  providers: (Provider | EnvironmentProviders | Type<unknown>)[] = [],
  auth = new FakeAuthPort(),
): FakeAuthPort {
  TestBed.configureTestingModule({
    providers: [{ provide: AuthPort, useValue: auth }, ...providers],
  });
  return auth;
}

export async function signIn(): Promise<SessionStore> {
  const session = TestBed.inject(SessionStore);
  await session.login({ email: 'lead@demo.local', password: TEST_PASSWORD });
  TestBed.tick();
  return session;
}
