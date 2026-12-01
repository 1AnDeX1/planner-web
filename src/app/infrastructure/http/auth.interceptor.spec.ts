import { HttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthPort } from '../../application/auth/auth.port';
import { SessionStore } from '../../application/auth/session.store';
import { AppError } from '../../domain/common/app-error';
import { FakeAuthPort } from '../../../testing/fake-auth.port';
import { TEST_PASSWORD } from '../../../testing/fixtures/auth';
import { configureHttp, settle } from '../../../testing/http-kit';
import { authInterceptor } from './auth.interceptor';
import { errorMappingInterceptor } from './error.interceptor';

const URL = '/api/v1/projects';

describe('[UC-08] authInterceptor', () => {
  let auth: FakeAuthPort;
  let http: HttpTestingController;
  let session: SessionStore;
  let client: HttpClient;
  /** Spy: watches the navigation without doing it. */
  let navigate: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    auth = new FakeAuthPort();
    http = configureHttp(
      [errorMappingInterceptor, authInterceptor],
      [provideRouter([]), { provide: AuthPort, useValue: auth }],
    );
    session = TestBed.inject(SessionStore);
    client = TestBed.inject(HttpClient);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    await session.login({ email: 'lead@demo.local', password: TEST_PASSWORD });
  });

  const send = (url = URL) => {
    const promise = firstValueFrom(client.get(url));
    // The test looks at the outcome later; an early rejection must not count as unhandled.
    promise.catch(() => undefined);
    return promise;
  };
  const unauthorized = (request: TestRequest) =>
    request.flush({ code: 'auth.unauthorized' }, { status: 401, statusText: 'Unauthorized' });
  const bearer = (request: TestRequest) => request.request.headers.get('Authorization');

  afterEach(() => http.verify());

  it('adds the access token to an API call', () => {
    void send();

    const request = http.expectOne(URL);

    expect(bearer(request)).toBe('Bearer access-1');
    request.flush([]);
  });

  it.each(['/api/v1/auth/login', '/assets/i18n/uk.json'])('adds no token to %s', (url) => {
    void send(url);

    const request = http.expectOne(url);

    expect(bearer(request)).toBeNull();
    request.flush({});
  });

  it('refreshes once and repeats the request with the new token', async () => {
    const result = send();

    unauthorized(http.expectOne(URL));
    await settle();
    const retry = http.expectOne(URL);
    expect(bearer(retry)).toBe('Bearer access-2');
    retry.flush(['ok']);

    await expect(result).resolves.toEqual(['ok']);
    expect(auth.refreshCount).toBe(1);
  });

  it('shares ONE refresh between parallel 401 answers', async () => {
    const urls = ['/api/v1/a', '/api/v1/b', '/api/v1/c'];
    const results = urls.map((url) => send(url));
    const first = urls.map((url) => http.expectOne(url));

    first.forEach(unauthorized);
    await settle();
    // Mock expectation: exactly one retry per request, all with the same renewed token.
    const retries = urls.map((url) => http.expectOne(url));
    expect(retries.map(bearer)).toEqual(Array(3).fill('Bearer access-2'));
    retries.forEach((request) => request.flush({}));
    await Promise.all(results);

    expect(auth.refreshCount).toBe(1);
  });

  it('uses a token a parallel request has already renewed, without a second refresh', async () => {
    const slow = send('/api/v1/slow');
    const slowRequest = http.expectOne('/api/v1/slow');
    await session.refreshAccessToken();

    unauthorized(slowRequest);
    await settle();
    const retry = http.expectOne('/api/v1/slow');
    expect(bearer(retry)).toBe('Bearer access-2');
    retry.flush({});
    await slow;

    expect(auth.refreshCount).toBe(1);
  });

  it('ends the session and goes to the login page when the refresh is refused', async () => {
    auth.hasSession = false;
    const result = send();

    unauthorized(http.expectOne(URL));

    await expect(result).rejects.toMatchObject({ status: 401, code: 'auth.unauthorized' });
    expect(session.status()).toBe('anonymous');
    expect(session.accessToken()).toBeNull();
    expect(navigate).toHaveBeenCalledExactlyOnceWith(['/login'], { queryParams: {} });
  });

  it('keeps the page the user was on as the return address', async () => {
    vi.spyOn(TestBed.inject(Router), 'url', 'get').mockReturnValue('/forecasts/42');
    auth.hasSession = false;
    const result = send();

    unauthorized(http.expectOne(URL));
    await result.catch(() => undefined);

    expect(navigate).toHaveBeenCalledWith(['/login'], {
      queryParams: { returnUrl: '/forecasts/42' },
    });
  });

  it.each([
    new AppError({ status: 0, code: 'network.unavailable' }),
    new AppError({ status: 429, code: 'rate.limited' }),
    new AppError({ status: 503, code: 'http.503' }),
  ])('keeps the session when the refresh fails with $code', async (failure) => {
    auth.refreshFailure = failure;
    const result = send();

    unauthorized(http.expectOne(URL));

    await expect(result).rejects.toMatchObject({ code: failure.code });
    expect(session.status()).toBe('authenticated');
    expect(navigate).not.toHaveBeenCalled();
  });

  it('ends the session when the repeated request is refused again, and repeats it once only', async () => {
    const result = send();

    unauthorized(http.expectOne(URL));
    await settle();
    unauthorized(http.expectOne(URL));

    await expect(result).rejects.toMatchObject({ status: 401 });
    expect(session.status()).toBe('anonymous');
    expect(auth.refreshCount).toBe(1);
  });

  it.each([403, 404, 500])('passes status %i through without a refresh', async (status) => {
    const result = send();

    http.expectOne(URL).flush({ code: 'x.y' }, { status, statusText: 'Error' });

    await expect(result).rejects.toMatchObject({ status, code: 'x.y' });
    expect(auth.refreshCount).toBe(0);
  });

  it('does not refresh for an anonymous visitor', async () => {
    session.expire();
    const result = send();

    unauthorized(http.expectOne(URL));

    await expect(result).rejects.toMatchObject({ status: 401 });
    expect(auth.refreshCount).toBe(0);
    expect(navigate).not.toHaveBeenCalled();
  });
});
