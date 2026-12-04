import { afterRenderEffect, Component, ElementRef, inject, viewChild } from '@angular/core';
import { ConfirmDialogService } from './confirm-dialog.service';

const CONFIRMED = 'confirm';

// A native modal <dialog> gives a focus trap, an inert page behind it, Escape to cancel and
// focus restored to the opener without extra code. Bootstrap's .modal-* parts are not used:
// their spacing comes from variables that only .modal (a fixed-position wrapper) defines.
@Component({
  selector: 'app-confirm-dialog',
  templateUrl: './confirm-dialog.component.html',
  styleUrl: './confirm-dialog.component.css'
})
export class ConfirmDialogComponent {
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly request = this.confirmDialog.request;
  protected readonly confirmed = CONFIRMED;

  constructor() {
    // After render, so the buttons exist when showModal() moves focus to the autofocus one.
    afterRenderEffect(() => {
      const dialog = this.dialog().nativeElement;
      if (this.request() && !dialog.open) {
        dialog.returnValue = '';
        dialog.showModal();
      }
    });
  }

  // Every way of closing (either button, Escape) ends up here, so the request resolves exactly once.
  protected onClose(): void {
    this.confirmDialog.close(this.dialog().nativeElement.returnValue === CONFIRMED);
  }
}
