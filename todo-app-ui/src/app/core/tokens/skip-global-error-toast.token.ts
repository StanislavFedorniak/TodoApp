import { HttpContext, HttpContextToken } from '@angular/common/http';

// Set on requests whose failure the screen already reports in place (a load error with a Retry button),
// so the global error interceptor does not show the same failure a second time.
export const SKIP_GLOBAL_ERROR_TOAST = new HttpContextToken<boolean>(() => false);

export function skipGlobalErrorToast(): HttpContext {
  return new HttpContext().set(SKIP_GLOBAL_ERROR_TOAST, true);
}
