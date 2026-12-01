import {
  AppError,
  CLIENT_UNEXPECTED,
  asAppError,
  isAppError,
  isForbidden,
  isRateLimited,
  isUnauthorized,
} from './app-error';
import { describeErrorForLog, sanitizeForLog } from './log-sanitizer';

describe('AppError', () => {
  it('has empty field errors and carries the code as its message', () => {
    const error = new AppError({ status: 404, code: 'project.not_found' });

    expect(error.message).toBe('project.not_found');
    expect(error.fieldErrors).toEqual({});
    expect(isAppError(error)).toBe(true);
  });

  it('keeps the extra members of a problem answer apart', () => {
    const error = new AppError({ status: 502, code: 'x', trackerMessages: ['No permission'] });

    expect(error.extras.trackerMessages).toEqual(['No permission']);
    expect(error.extras.issueKey).toBeUndefined();
  });

  it('wraps a programming error without its text', () => {
    const wrapped = asAppError(new TypeError('secret detail'));

    expect(wrapped.code).toBe(CLIENT_UNEXPECTED);
    expect(wrapped.status).toBe(0);
    expect(wrapped.message).not.toContain('secret');
  });

  it('leaves an AppError as it is', () => {
    const error = new AppError({ status: 400, code: 'validation.failed' });

    expect(asAppError(error)).toBe(error);
  });

  it('tells the kinds of failures apart', () => {
    const of = (status: number, code = 'x') => new AppError({ status, code });

    expect(isUnauthorized(of(401))).toBe(true);
    expect(isForbidden(of(403))).toBe(true);
    expect(isRateLimited(of(429))).toBe(true);
    expect(isRateLimited(of(400, 'rate.limited'))).toBe(true);
    expect(isRateLimited(of(500))).toBe(false);
  });
});

describe('[UC-08] sanitizeForLog', () => {
  const JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.c2lnbmF0dXJl';

  it('removes an access token', () => {
    expect(sanitizeForLog(`failed with ${JWT}`)).toBe('failed with [token]');
  });

  it('removes the value of an Authorization header', () => {
    expect(sanitizeForLog('Authorization: Bearer abc.def-ghi')).toBe(
      'Authorization: Bearer [token]',
    );
  });

  it('removes e-mail addresses', () => {
    expect(sanitizeForLog('user lead@demo.local failed')).toBe('user [email] failed');
  });

  it('removes long opaque strings but keeps ids', () => {
    const id = '123e4567-e89b-12d3-a456-426614174000';

    expect(sanitizeForLog(`token ${'a1'.repeat(24)} of ${id}`)).toBe(`token [secret] of ${id}`);
  });

  it.each(['"', "'"])('removes long text quoted with %s', (quote) => {
    const text = `${quote}Rewrite the payment module completely${quote}`;

    expect(sanitizeForLog(`title ${text}`)).toBe(`title ${quote}[text]${quote}`);
  });

  it('puts everything on one line and caps the length', () => {
    const result = sanitizeForLog(`first\nsecond ${'word '.repeat(100)}`);

    expect(result).not.toContain('\n');
    expect(result).toHaveLength(301);
    expect(result.endsWith('…')).toBe(true);
  });
});

describe('[UC-08] describeErrorForLog', () => {
  it('describes an AppError by status, code and trace id only', () => {
    const error = new AppError({
      status: 502,
      code: 'tracker.unavailable',
      traceId: '00-abc',
      trackerMessages: ['lead@demo.local may not do this'],
    });

    expect(describeErrorForLog(error)).toBe(
      'AppError status=502 code=tracker.unavailable traceId=00-abc',
    );
  });

  it('sanitizes the message of any other error and leaves out the stack', () => {
    const line = describeErrorForLog(new RangeError('bad value for lead@demo.local'));

    expect(line).toBe('RangeError: bad value for [email]');
  });

  it('says only the type of a thrown value that is not an error', () => {
    expect(describeErrorForLog('password123')).toBe('Unexpected non-error value (string)');
  });
});
