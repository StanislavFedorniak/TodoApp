import { computed, DestroyRef, Injectable, Signal, signal } from '@angular/core';

/**
 * Tells the shell that a page renders a modal overlay inside <main> (the task details panel on a
 * narrow screen), so the shell can make its own content outside <main> inert while it is open.
 * Provided by ShellComponent: the state belongs to one shell instance, not to the whole app.
 */
@Injectable()
export class ModalOverlay {
  private readonly source = signal<Signal<boolean> | null>(null);

  readonly open = computed(() => this.source()?.() ?? false);

  // The page's own signal is read directly, so there is no second copy of the state to keep in sync.
  register(open: Signal<boolean>, destroyRef: DestroyRef): void {
    this.source.set(open);
    destroyRef.onDestroy(() => {
      if (this.source() === open) {
        this.source.set(null);
      }
    });
  }
}
