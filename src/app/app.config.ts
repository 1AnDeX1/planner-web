import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  ErrorHandler,
  inject,
  isDevMode,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter } from '@angular/router';
import { TranslocoService, provideTransloco } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';
import { AuthPort } from './application/auth/auth.port';
import { Logger } from './application/common/logger.port';
import { UnitStoragePort } from './application/forecasts/unit-storage.port';
import { ActiveProjectStoragePort } from './application/projects/active-project-storage.port';
import { MetaPort } from './application/system/meta.port';
import { ThemeStoragePort } from './application/theme/theme-storage.port';
import { ThemeService } from './application/theme/theme.service';
import { routes } from './app.routes';
import { AuthAdapter } from './infrastructure/api/adapters/auth.adapter';
import { MetaAdapter } from './infrastructure/api/adapters/meta.adapter';
import { provideApiBaseUrl } from './infrastructure/api/api-base-url';
import { authInterceptor } from './infrastructure/http/auth.interceptor';
import { errorMappingInterceptor } from './infrastructure/http/error.interceptor';
import { TranslocoHttpLoader } from './infrastructure/i18n/transloco-http-loader';
import { ConsoleLogger } from './infrastructure/logging/console-logger';
import { ActiveProjectStorageAdapter } from './infrastructure/storage/active-project-storage.adapter';
import { ThemeStorageAdapter } from './infrastructure/storage/theme-storage.adapter';
import { UnitStorageAdapter } from './infrastructure/storage/unit-storage.adapter';
import { GlobalErrorHandler } from './presentation/shared/global-error-handler';

/** Composition root: ports are bound to their adapters here and nowhere else. */
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    // Order matters: errorMappingInterceptor converts the final outcome, so it stays first;
    // authInterceptor must see the raw 401 (see their docs).
    provideHttpClient(withFetch(), withInterceptors([errorMappingInterceptor, authInterceptor])),
    provideApiBaseUrl(),
    { provide: MetaPort, useClass: MetaAdapter },
    { provide: AuthPort, useClass: AuthAdapter },
    { provide: ActiveProjectStoragePort, useClass: ActiveProjectStorageAdapter },
    { provide: ThemeStoragePort, useClass: ThemeStorageAdapter },
    // The unit of durations is a user preference shared by the forecast pages and the profile.
    { provide: UnitStoragePort, useClass: UnitStorageAdapter },
    { provide: Logger, useClass: ConsoleLogger },
    // Anything nobody handled: a sanitized log line and a notice, never a blank page.
    { provide: ErrorHandler, useClass: GlobalErrorHandler },
    provideTransloco({
      config: {
        availableLangs: ['uk'],
        defaultLang: 'uk',
        reRenderOnLangChange: false,
        prodMode: !isDevMode(),
        // ErrorStateComponent probes `errors.<code>` and falls back to `errors.unknown`.
        missingHandler: { logMissingKey: false },
      },
      loader: TranslocoHttpLoader,
    }),
    provideAppInitializer(() => {
      // Apply the saved theme before the first render.
      inject(ThemeService);
      // Translations are loaded up front so synchronous translate() calls are safe.
      return firstValueFrom(inject(TranslocoService).load('uk'));
    }),
  ],
};
