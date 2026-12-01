import { HttpInterceptorFn, provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  HttpTestingController,
  TestRequest,
  provideHttpClientTesting,
} from '@angular/common/http/testing';
import { EnvironmentProviders, Provider, Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';

/** Lets promises and the blob readers of the generated client finish. */
export function settle(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/**
 * An HTTP test bed: the real interceptors of the application (passed in by the caller) over
 * Angular's testing backend, so no request ever leaves the test.
 */
export function configureHttp(
  interceptors: HttpInterceptorFn[],
  providers: (Provider | EnvironmentProviders | Type<unknown>)[],
): HttpTestingController {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(withInterceptors(interceptors)),
      provideHttpClientTesting(),
      ...providers,
    ],
  });
  return TestBed.inject(HttpTestingController);
}

/** Turns of the event loop a request may need: reading a blob answer takes a few. */
const MAX_TURNS = 50;

/**
 * The one request to `url` (without its query). It waits, turn by turn and without any delay, until
 * the code under test has sent it, and fails when it never does or sends it twice.
 */
export async function expectRequest(
  http: HttpTestingController,
  method: string,
  url: string,
): Promise<TestRequest> {
  const matches = (request: { method: string; url: string }) =>
    request.method === method && request.url.split('?')[0] === url;
  for (let turn = 0; turn < MAX_TURNS; turn++) {
    await settle();
    const found = http.match(matches);
    if (found.length === 1) {
      return found[0];
    }
    if (found.length > 1) {
      throw new Error(`Expected one request ${method} ${url}, found ${found.length}.`);
    }
  }
  throw new Error(`Expected one request ${method} ${url}, found none.`);
}

/** Answers as the API does for the generated client: the body arrives as a blob. */
export function reply(request: TestRequest, body: unknown, status = 200): void {
  const content = body === null ? '' : JSON.stringify(body);
  request.flush(new Blob([content], { type: 'application/json' }), {
    status,
    statusText: String(status),
  });
}

export function replyProblem(
  request: TestRequest,
  status: number,
  problem: Record<string, unknown>,
  headers: Record<string, string> = {},
): void {
  request.flush(new Blob([JSON.stringify(problem)], { type: 'application/problem+json' }), {
    status,
    statusText: String(status),
    headers,
  });
}

export function bodyOf(request: TestRequest): unknown {
  const body: unknown = request.request.body;
  return typeof body === 'string' ? JSON.parse(body) : body;
}
