import { Service, signal } from '@angular/core';

export type ToastKind = 'success' | 'info' | 'error';
export type ToastResult = 'action' | 'timeout' | 'dismissed';

export interface ToastOptions {
  message: string;
  kind?: ToastKind;
  actionLabel?: string;
  // Names the action's target when several toasts could show the same label ("Undo deleting Buy milk").
  actionAriaLabel?: string;
  // Milliseconds; null keeps the toast until the user closes it.
  duration?: number | null;
}

export interface Toast {
  id: number;
  message: string;
  kind: ToastKind;
  actionLabel: string | null;
  actionAriaLabel: string | null;
}

export interface ToastRef {
  readonly result: Promise<ToastResult>;
  dismiss(): void;
}

interface Entry {
  toast: Toast;
  ref: ToastRef;
  resolve: (result: ToastResult) => void;
  remaining: number | null;
  startedAt: number;
  timer: ReturnType<typeof setTimeout> | null;
}

const DEFAULT_DURATION = 5000;
const MAX_VISIBLE = 3;

@Service()
export class ToastService {
  private readonly entries = new Map<number, Entry>();
  private readonly state = signal<Toast[]>([]);
  private nextId = 1;

  readonly toasts = this.state.asReadonly();

  success(message: string): ToastRef {
    return this.show({ message, kind: 'success' });
  }

  // Errors stay until closed, so a message is not lost while the user is busy elsewhere.
  error(message: string): ToastRef {
    return this.show({ message, kind: 'error', duration: null });
  }

  show(options: ToastOptions): ToastRef {
    const kind = options.kind ?? 'info';
    const actionLabel = options.actionLabel ?? null;

    // Repeated failures (several requests hitting an offline server) would otherwise stack identical toasts.
    if (!actionLabel) {
      const duplicate = [...this.entries.values()].find(e =>
        e.toast.message === options.message && e.toast.kind === kind && !e.toast.actionLabel
      );
      if (duplicate) return duplicate.ref;
    }

    const id = this.nextId++;
    const toast: Toast = { id, message: options.message, kind, actionLabel, actionAriaLabel: options.actionAriaLabel ?? null };

    let resolve!: (result: ToastResult) => void;
    const result = new Promise<ToastResult>(r => (resolve = r));
    const ref: ToastRef = { result, dismiss: () => this.close(id, 'dismissed') };

    const duration = options.duration === undefined ? DEFAULT_DURATION : options.duration;
    this.entries.set(id, { toast, ref, resolve, remaining: duration, startedAt: 0, timer: null });
    this.state.update(toasts => [...toasts, toast]);
    this.startTimer(id);

    // An evicted undo toast resolves as 'dismissed', so its pending action still completes.
    const visible = this.state();
    if (visible.length > MAX_VISIBLE) {
      this.close(visible[0].id, 'dismissed');
    }

    return ref;
  }

  act(id: number): void {
    this.close(id, 'action');
  }

  dismiss(id: number): void {
    this.close(id, 'dismissed');
  }

  // WCAG 2.2.1: a toast the user is reading or about to operate must not disappear under them.
  pause(id: number): void {
    const entry = this.entries.get(id);
    if (!entry?.timer || entry.remaining === null) return;

    clearTimeout(entry.timer);
    entry.timer = null;
    entry.remaining = Math.max(0, entry.remaining - (Date.now() - entry.startedAt));
  }

  resume(id: number): void {
    const entry = this.entries.get(id);
    if (!entry || entry.timer) return;
    this.startTimer(id);
  }

  private startTimer(id: number): void {
    const entry = this.entries.get(id);
    if (!entry || entry.remaining === null) return;

    entry.startedAt = Date.now();
    entry.timer = setTimeout(() => this.close(id, 'timeout'), entry.remaining);
  }

  private close(id: number, result: ToastResult): void {
    const entry = this.entries.get(id);
    if (!entry) return;

    if (entry.timer) clearTimeout(entry.timer);
    this.entries.delete(id);
    this.state.update(toasts => toasts.filter(t => t.id !== id));
    entry.resolve(result);
  }
}
