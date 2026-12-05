import { DestroyRef, inject, Signal, signal } from '@angular/core';

// Matches Bootstrap's `lg` breakpoint, where `offcanvas-lg` stops being an overlay.
export const LARGE_SCREEN_QUERY = '(min-width: 992px)';

// Must be called in an injection context; the listener is removed when that context is destroyed.
export function mediaQuerySignal(query: string): Signal<boolean> {
  const mediaQuery = window.matchMedia(query);
  const matches = signal(mediaQuery.matches);
  const onChange = (event: MediaQueryListEvent) => matches.set(event.matches);

  mediaQuery.addEventListener('change', onChange);
  inject(DestroyRef).onDestroy(() => mediaQuery.removeEventListener('change', onChange));

  return matches.asReadonly();
}
