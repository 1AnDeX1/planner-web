import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { catchError, from, mergeMap, throwError } from 'rxjs';
import { toAppError } from './problem-mapper';

/**
 * Turns every failed HTTP response into an `AppError` before it reaches the generated client.
 * Keep it FIRST in `withInterceptors([...])` so interceptors added later (auth, F02) still see the
 * raw `HttpErrorResponse` and this one converts the final outcome.
 */
export const errorMappingInterceptor: HttpInterceptorFn = (request, next) =>
  next(request).pipe(
    catchError((error: unknown) =>
      error instanceof HttpErrorResponse
        ? from(toAppError(error)).pipe(mergeMap((appError) => throwError(() => appError)))
        : throwError(() => error),
    ),
  );
