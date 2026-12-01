import { ErrorHandler } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router } from '@angular/router';
import { TranslocoService } from '@jsverse/transloco';
import { Logger } from '../../application/common/logger.port';
import { AppError } from '../../domain/common/app-error';
import { translocoReady, translocoTesting } from '../../../testing/transloco';
import { DurationText } from './duration-text';
import { describeError, describeFieldError } from './error-message';
import { ErrorNotifier } from './error-notifier';
import { GlobalErrorHandler } from './global-error-handler';

describe('error texts and notices', () => {
  /** Spies on the visible side effects: the snackbar and the navigation. */
  const snackBar = { open: vi.fn() };
  const router = { navigateByUrl: vi.fn() };
  /** Mock of the logger: the test states how often and with what it must be called. */
  const logger = { warn: vi.fn(), error: vi.fn() };
  let transloco: TranslocoService;

  beforeEach(async () => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      imports: [translocoTesting()],
      providers: [
        translocoReady(),
        { provide: MatSnackBar, useValue: snackBar },
        { provide: Router, useValue: router },
        { provide: Logger, useValue: logger },
        { provide: ErrorHandler, useClass: GlobalErrorHandler },
      ],
    });
    await TestBed.inject(TranslocoService).load('uk').toPromise();
    transloco = TestBed.inject(TranslocoService);
  });

  const error = (status: number, code: string, traceId?: string) =>
    new AppError({ status, code, traceId });

  describe('[UC-08] mapping of error codes to texts', () => {
    it('shows the text of a known code without a trace id', () => {
      const message = describeError(transloco, error(401, 'auth.invalid_credentials', 't-1'));

      expect(message.text).toBe(transloco.translate('errors.auth.invalid_credentials'));
      expect(message.text).not.toContain('auth.');
      expect(message.traceId).toBeNull();
    });

    it('shows the general text and the trace id for an unknown code', () => {
      expect(describeError(transloco, error(500, 'brand.new', 't-9'))).toEqual({
        text: transloco.translate('errors.unknown'),
        traceId: 't-9',
      });
    });

    it('shows the general text without an error', () => {
      expect(describeError(transloco, null).text).toBe(transloco.translate('errors.unknown'));
    });

    it('translates field codes and has a general text for an unknown one', () => {
      expect(describeFieldError(transloco, 'required')).toBe(
        transloco.translate('fieldErrors.required'),
      );
      expect(describeFieldError(transloco, 'strange_code')).toBe(
        transloco.translate('fieldErrors.invalid'),
      );
    });
  });

  describe('ErrorNotifier', () => {
    it.each([
      [403, '/403'],
      [404, '/404'],
    ])('sends a page that failed with %i to %s', (status, url) => {
      TestBed.inject(ErrorNotifier).handlePageError(error(status, 'x'));

      expect(router.navigateByUrl).toHaveBeenCalledExactlyOnceWith(url);
      expect(snackBar.open).not.toHaveBeenCalled();
    });

    it('shows any other failure as a notice with the trace id of an unknown code', () => {
      TestBed.inject(ErrorNotifier).handlePageError(error(500, 'x', 'trace-7'));

      expect(router.navigateByUrl).not.toHaveBeenCalled();
      expect(snackBar.open).toHaveBeenCalledOnce();
      expect(snackBar.open.mock.calls[0][0]).toContain('trace-7');
    });
  });

  describe('GlobalErrorHandler', () => {
    const handle = (value: unknown) => TestBed.inject(ErrorHandler).handleError(value);

    it('logs one sanitized line and shows the general notice', async () => {
      handle(new Error('failed for lead@demo.local'));

      expect(logger.error).toHaveBeenCalledExactlyOnceWith('Error: failed for [email]');
      await vi.waitFor(() => expect(snackBar.open).toHaveBeenCalledOnce());
      expect(snackBar.open.mock.calls[0][0]).toBe(transloco.translate('errors.unknown'));
    });

    it('does not repeat the same notice at once, but still logs', async () => {
      handle(new Error('first'));
      await vi.waitFor(() => expect(snackBar.open).toHaveBeenCalledOnce());
      handle(new Error('second'));
      await new Promise((resolve) => setTimeout(resolve, 0));

      expect(logger.error).toHaveBeenCalledTimes(2);
      expect(snackBar.open).toHaveBeenCalledOnce();
    });

    it('survives a logger that fails', async () => {
      logger.error.mockImplementationOnce(() => {
        throw new Error('log is broken');
      });

      expect(() => handle('plain text')).not.toThrow();
      await vi.waitFor(() => expect(snackBar.open).toHaveBeenCalledOnce());
    });
  });

  describe('[UC-02] DurationText', () => {
    it('takes the unit words from the translations', () => {
      const text = TestBed.inject(DurationText);

      expect(text.format(90, 'hours')).toBe('1 год 30 хв');
      expect(text.format(960, 'days', 480)).toBe('2 дні');
    });
  });
});
