import { ModuleWithProviders, inject, provideAppInitializer } from '@angular/core';
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import uk from '../assets/i18n/uk.json';

/**
 * The real Ukrainian texts of the application, loaded from `uk.json` (read only). A test asserts
 * what the user would read, so a missing or renamed key fails the test.
 */
export function translocoTesting(): ModuleWithProviders<TranslocoTestingModule> {
  return TranslocoTestingModule.forRoot({
    langs: { uk },
    translocoConfig: {
      availableLangs: ['uk'],
      defaultLang: 'uk',
      missingHandler: { logMissingKey: false },
    },
    preloadLangs: true,
  });
}

/** For a `TestBed` provider list: the texts are there before the first translation is asked for. */
export function translocoReady() {
  return provideAppInitializer(() => firstValueFrom(inject(TranslocoService).load('uk')));
}
