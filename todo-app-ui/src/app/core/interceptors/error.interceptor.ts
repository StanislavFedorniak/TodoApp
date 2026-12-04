import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { ToastService } from '../../shared/toast/toast.service';
import { API_URL } from '../tokens/api-url.token';
import { SKIP_GLOBAL_ERROR_TOAST } from '../tokens/skip-global-error-toast.token';
import { getHttpErrorMessage, isGlobalHttpError } from '../utils/http-error-message';

// Network and server failures are reported here once; callers still receive the error to roll back
// their state and report 4xx responses, whose meaning depends on the action.
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const toast = inject(ToastService);
  const apiUrl = inject(API_URL);

  // Login and registration show every failure inline next to the form.
  if (!req.url.startsWith(`${apiUrl}/`) || req.url.startsWith(`${apiUrl}/auth/`)) {
    return next(req);
  }

  return next(req).pipe(
    catchError((error: unknown) => {
      console.error(`${req.method} ${req.urlWithParams} failed`, error);
      if (isGlobalHttpError(error) && !req.context.get(SKIP_GLOBAL_ERROR_TOAST)) {
        toast.error(getHttpErrorMessage(error, 'Request failed.'));
      }
      return throwError(() => error);
    })
  );
};
