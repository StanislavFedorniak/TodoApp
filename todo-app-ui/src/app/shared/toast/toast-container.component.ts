import { NgTemplateOutlet } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { ToastService } from './toast.service';

// Both live regions are always rendered: a region inserted together with its message is not announced.
@Component({
  selector: 'app-toast-container',
  imports: [NgTemplateOutlet],
  templateUrl: './toast-container.component.html',
  host: {
    class: 'toast-container position-fixed bottom-0 end-0 p-3',
    role: 'region',
    'aria-label': 'Notifications'
  }
})
export class ToastContainerComponent {
  protected readonly toastService = inject(ToastService);

  protected readonly errors = computed(() => this.toastService.toasts().filter(t => t.kind === 'error'));
  protected readonly messages = computed(() => this.toastService.toasts().filter(t => t.kind !== 'error'));

  // Where focus was before the user tabbed into a toast, so closing it does not drop focus to the body.
  private readonly returnFocus = new Map<number, HTMLElement>();

  protected onFocusIn(id: number, toast: HTMLElement, event: FocusEvent): void {
    this.toastService.pause(id);
    const from = event.relatedTarget;
    if (from instanceof HTMLElement && !toast.contains(from)) {
      this.returnFocus.set(id, from);
    }
  }

  protected onFocusOut(id: number, toast: HTMLElement, event: FocusEvent): void {
    const to = event.relatedTarget;
    if ((to instanceof Node && toast.contains(to)) || toast.matches(':hover')) return;
    this.toastService.resume(id);
  }

  protected onMouseLeave(id: number, toast: HTMLElement): void {
    if (toast.contains(document.activeElement)) return;
    this.toastService.resume(id);
  }

  protected act(id: number): void {
    this.close(id, () => this.toastService.act(id));
  }

  protected dismiss(id: number): void {
    this.close(id, () => this.toastService.dismiss(id));
  }

  private close(id: number, closeToast: () => void): void {
    const target = this.returnFocus.get(id);
    this.returnFocus.delete(id);
    closeToast();
    if (target?.isConnected) {
      target.focus();
    }
  }
}
