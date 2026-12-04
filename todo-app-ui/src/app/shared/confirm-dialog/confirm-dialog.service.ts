import { Service, signal } from '@angular/core';

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmLabel: string;
}

export interface ConfirmRequest extends ConfirmOptions {
  resolve: (confirmed: boolean) => void;
}

@Service()
export class ConfirmDialogService {
  private readonly state = signal<ConfirmRequest | null>(null);

  readonly request = this.state.asReadonly();

  confirm(options: ConfirmOptions): Promise<boolean> {
    // Only one question at a time; a replaced one counts as declined.
    this.state()?.resolve(false);
    return new Promise(resolve => this.state.set({ ...options, resolve }));
  }

  close(confirmed: boolean): void {
    const request = this.state();
    if (!request) return;

    this.state.set(null);
    request.resolve(confirmed);
  }
}
