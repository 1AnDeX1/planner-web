import { HttpErrorResponse, HttpInterceptorFn, HttpRequest } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { SessionStore } from '../../application/auth/session.store';
import { sanitizeReturnUrl } from '../../domain/auth/return-url';
import { asAppError, isForbidden, isUnauthorized } from '../../domain/common/app-error';

const API_PREFIX = '/api/v1/';
const AUTH_PREFIX = '/api/v1/auth/';

function pathOf(url: string): string {
  try {
    return new URL(url, 'http://localhost').pathname;
  } catch {
    return url;
  }
}

function withBearer<T>(request: HttpRequest<T>, token: string | null): HttpRequest<T> {
  return token === null
    ? request
    : request.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
}

function isUnauthorizedResponse(error: unknown): boolean {
  return error instanceof HttpErrorResponse && error.status === 401;
}

/**
 * Adds the access token to API calls (not to `auth/*`). A 401 triggers ONE shared refresh and
 * ONE retry with the new token. If the refresh is refused, or the retry is refused again, the
 * session ends and the user goes to `/login?returnUrl=…`.
 *
 * A refresh that fails for another reason (network, rate limit, server error) is a transient
 * problem, not proof that the session is over: the user stays signed in and gets that error.
 *
 * Must stay AFTER `errorMappingInterceptor` in `withInterceptors([...])`: this one must see the
 * raw `HttpErrorResponse`, and the mapper converts the final outcome.
 */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const path = pathOf(request.url);
  if (!path.startsWith(API_PREFIX) || path.startsWith(AUTH_PREFIX)) {
    return next(request);
  }

  const session = inject(SessionStore);
  const router = inject(Router);
  const usedToken = session.accessToken();

  const endSession = (): void => {
    const wasSignedIn = session.status() === 'authenticated';
    session.expire();
    if (wasSignedIn) {
      const returnUrl = sanitizeReturnUrl(router.url);
      void router.navigate(['/login'], {
        queryParams: returnUrl !== null && returnUrl !== '/' ? { returnUrl } : {},
      });
    }
  };

  const renewToken = (): Promise<string> => {
    // A parallel request may have renewed the token after this one was sent: use that one.
    const current = session.accessToken();
    return current !== null && current !== usedToken
      ? Promise.resolve(current)
      : session.refreshAccessToken();
  };

  return next(withBearer(request, usedToken)).pipe(
    catchError((error: unknown) => {
      if (!isUnauthorizedResponse(error) || session.status() === 'anonymous') {
        return throwError(() => error);
      }
      return from(renewToken()).pipe(
        catchError((refreshError: unknown) => {
          const refused = asAppError(refreshError);
          if (isUnauthorized(refused) || isForbidden(refused)) {
            endSession();
            return throwError(() => error);
          }
          return throwError(() => refreshError);
        }),
        switchMap((token) =>
          next(withBearer(request, token)).pipe(
            catchError((retryError: unknown) => {
              if (isUnauthorizedResponse(retryError)) {
                endSession();
              }
              return throwError(() => retryError);
            }),
          ),
        ),
      );
    }),
  );
};
