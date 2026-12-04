import { ToastService } from '../../shared/toast/toast.service';
import { getHttpErrorMessage, isGlobalHttpError } from './http-error-message';

// Network and server failures are already reported by the error interceptor.
export function notifyActionError(toast: ToastService, error: unknown, fallback: string): void {
  if (!isGlobalHttpError(error)) {
    toast.error(getHttpErrorMessage(error, fallback));
  }
}
