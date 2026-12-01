import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { AppError } from '../../domain/common/app-error';
import { mapHttpError, toAppError } from './problem-mapper';

const response = (status: number, body: unknown, headers?: Record<string, string>) =>
  new HttpErrorResponse({ status, error: body, headers: new HttpHeaders(headers) });

describe('[UC-08] problem mapper', () => {
  it('reads the code, the trace id and the field errors', () => {
    const error = mapHttpError(
      response(400, {
        code: 'validation.failed',
        traceId: '00-abc',
        errors: { title: ['required', 7], labels: 'broken' },
      }),
    );

    expect(error).toBeInstanceOf(AppError);
    expect(error).toMatchObject({ status: 400, code: 'validation.failed', traceId: '00-abc' });
    expect(error.fieldErrors).toEqual({ title: ['required'] });
  });

  it('accepts the body as a JSON text', () => {
    expect(mapHttpError(response(404, '{"code":"project.not_found"}')).code).toBe(
      'project.not_found',
    );
  });

  it.each([
    ['an HTML page', '<html></html>'],
    ['an array', [1]],
    ['nothing', null],
    ['a problem without a code', { title: 'Bad' }],
    ['an empty code', { code: '' }],
  ])('falls back to the status for %s', (_what, body) => {
    const error = mapHttpError(response(502, body));

    expect(error.code).toBe('http.502');
    expect(error.fieldErrors).toEqual({});
  });

  it('says the network is unavailable for status 0', () => {
    expect(mapHttpError(response(0, null))).toMatchObject({
      status: 0,
      code: 'network.unavailable',
    });
  });

  it('reads the seconds of Retry-After', () => {
    const error = mapHttpError(response(429, { code: 'rate.limited' }, { 'Retry-After': ' 60 ' }));

    expect(error.retryAfterSeconds).toBe(60);
  });

  it.each(['Wed, 21 Oct 2026 07:28:00 GMT', '-1', '1.5', ''])(
    'ignores the Retry-After "%s"',
    (header) => {
      const error = mapHttpError(response(429, null, { 'Retry-After': header }));

      expect(error.retryAfterSeconds).toBeUndefined();
    },
  );

  it('[UC-10] reads the extra members of tracker problems', () => {
    const error = mapHttpError(
      response(409, {
        code: 'forecast.issue_created_not_linked',
        trackerMessages: ['m', 1],
        availableIssueTypes: ['Task'],
        issueKey: 'DEMO-9',
      }),
    );

    expect(error.extras).toMatchObject({
      trackerMessages: ['m'],
      availableIssueTypes: ['Task'],
      issueKey: 'DEMO-9',
    });
  });

  it('[UC-11] passes the excluded tasks of a plan through as they are', () => {
    const excluded = [{ forecastId: 'a', position: 1, reason: 'refused' }];

    expect(mapHttpError(response(409, { code: 'x', excluded })).extras.excluded).toEqual(excluded);
  });
});

describe('[UC-08] toAppError', () => {
  it('reads a problem delivered as a blob, as the generated client receives it', async () => {
    const blob = new Blob(['{"code":"auth.locked_out"}']);

    const error = await toAppError(response(403, blob, { 'Retry-After': '5' }));

    expect(error).toMatchObject({ status: 403, code: 'auth.locked_out', retryAfterSeconds: 5 });
  });

  it('survives a blob that cannot be read', async () => {
    const blob = new Blob(['x']);
    // Stub: the blob refuses to give its text.
    blob.text = () => Promise.reject(new Error('detached'));

    await expect(toAppError(response(500, blob))).resolves.toMatchObject({ code: 'http.500' });
  });

  it('returns an AppError unchanged', async () => {
    const error = new AppError({ status: 400, code: 'x' });

    await expect(toAppError(error)).resolves.toBe(error);
  });

  it('wraps anything else as an unexpected client error', async () => {
    await expect(toAppError(new Error('boom'))).resolves.toMatchObject({
      code: 'client.unexpected',
    });
  });
});
