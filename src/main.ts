import { bootstrapApplication } from '@angular/platform-browser';
import { App } from './app/app';
import { appConfig } from './app/app.config';
import { describeErrorForLog } from './app/domain/common/log-sanitizer';
import { ConsoleLogger } from './app/infrastructure/logging/console-logger';

// The application could not start, so there is no injector and no Logger service yet: the same
// logger class is used directly, with the same sanitizing as the global error handler.
bootstrapApplication(App, appConfig).catch((error: unknown) =>
  new ConsoleLogger().error(`Bootstrap failed. ${describeErrorForLog(error)}`),
);
