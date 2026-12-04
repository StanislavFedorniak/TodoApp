import { afterNextRender, Component, ElementRef, inject, Injector, output, signal, viewChild } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { form, FormField, FormRoot, maxLength, requiredError, schema, validate } from '@angular/forms/signals';
import { finalize, firstValueFrom } from 'rxjs';
import { Category } from '../../../core/models/category.model';
import { AuthService } from '../../../core/services/auth.service';
import { CategoryStore } from '../../../core/stores/category.store';
import { TaskStore } from '../../../core/stores/task.store';
import { notifyActionError } from '../../../core/utils/notify-action-error';
import { ConfirmDialogService } from '../../../shared/confirm-dialog/confirm-dialog.service';
import { ToastService } from '../../../shared/toast/toast.service';

interface CategoryName {
  name: string;
}

const categoryNameSchema = schema<CategoryName>(path => {
  // A whitespace-only name passes `required` but is rejected by the API after trimming.
  validate(path.name, ({ value }) =>
    value().trim() ? undefined : requiredError({ message: 'Category name is required.' })
  );
  maxLength(path.name, 100, { message: 'Category name must be at most 100 characters.' });
});

@Component({
  selector: 'app-sidebar',
  imports: [RouterLink, RouterLinkActive, FormField, FormRoot],
  templateUrl: './sidebar.component.html',
  host: { class: 'd-flex flex-column flex-grow-1 p-3' }
})
export class SidebarComponent {
  private readonly categoryStore = inject(CategoryStore);
  private readonly taskStore = inject(TaskStore);
  private readonly auth = inject(AuthService);
  private readonly toast = inject(ToastService);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly navigated = output<void>();

  readonly categories = this.categoryStore.categories;
  readonly loading = this.categoryStore.loading;
  readonly loadError = this.categoryStore.loadError;
  readonly activeCount = this.taskStore.activeCount;

  categoryActiveCount(categoryId: string): number {
    return this.taskStore.activeCountByCategory().get(categoryId) ?? 0;
  }

  // The badge's flex layout splits visually hidden text into a separate block, which adds a stray
  // space to the accessible name, so the count goes into aria-label instead.
  listLabel(name: string, count: number): string | null {
    return count > 0 ? `${name}, ${count} active` : null;
  }

  readonly deletingId = signal<string | null>(null);

  private readonly allTasksLink = viewChild.required<ElementRef<HTMLAnchorElement>>('allTasksLink');

  private readonly newCategory = signal<CategoryName>({ name: '' });

  readonly newCategoryForm = form(
    this.newCategory,
    categoryNameSchema,
    {
      submission: {
        action: async () => {
          try {
            await firstValueFrom(this.categoryStore.create({ name: this.newCategory().name.trim() }));
          } catch (err: unknown) {
            notifyActionError(this.toast, err, 'Failed to create category.');
            return;
          }
          this.newCategoryForm().reset({ name: '' });
        }
      }
    }
  );

  readonly editingId = signal<string | null>(null);

  private readonly renameModel = signal<CategoryName>({ name: '' });

  readonly renameForm = form(
    this.renameModel,
    categoryNameSchema,
    {
      submission: {
        action: async () => {
          const id = this.editingId();
          const category = this.categories().find(c => c.id === id);
          if (!id || !category) return;

          const name = this.renameModel().name.trim();
          if (name !== category.name) {
            try {
              await firstValueFrom(this.categoryStore.rename(id, name));
            } catch (err: unknown) {
              notifyActionError(this.toast, err, 'Failed to rename category.');
              return;
            }
          }
          this.finishRename(id);
        }
      }
    }
  );

  // Tabbing through the empty quick-add field should not flag it; the Add button is disabled anyway.
  showNameError(): boolean {
    const name = this.newCategoryForm.name();
    return name.dirty() && name.invalid();
  }

  showRenameError(): boolean {
    const name = this.renameForm.name();
    return name.dirty() && name.invalid();
  }

  // The Retry button disappears while categories reload, so focus moves to a stable link.
  retryLoad(): void {
    this.categoryStore.load();
    this.allTasksLink().nativeElement.focus();
  }

  startRename(category: Category): void {
    this.renameForm().reset({ name: category.name });
    this.editingId.set(category.id);
    // The whole name is selected so typing replaces it, as in Microsoft To Do.
    afterNextRender(() => {
      const input = this.host.nativeElement.querySelector<HTMLInputElement>(`#renameCategory-${category.id}`);
      input?.focus();
      input?.select();
    }, { injector: this.injector });
  }

  cancelRename(event?: Event): void {
    // Escape must not also reach the shell's document listener and close the off-canvas panel.
    event?.stopPropagation();
    const id = this.editingId();
    if (id) {
      this.finishRename(id);
    }
  }

  private finishRename(id: string): void {
    this.editingId.set(null);
    afterNextRender(
      () => this.host.nativeElement.querySelector<HTMLButtonElement>(`#renameCategoryButton-${id}`)?.focus(),
      { injector: this.injector }
    );
  }

  async deleteCategory(category: Category): Promise<void> {
    // The backend sets CategoryId to NULL on related tasks (DeleteBehavior.SetNull), so the tasks are kept.
    const confirmed = await this.confirmDialog.confirm({
      title: 'Delete category?',
      message: `"${category.name}" will be deleted. Its tasks will be kept without a category.`,
      confirmLabel: 'Delete'
    });
    if (!confirmed) return;

    const id = category.id;
    const wasActive = this.router.url === `/tasks/category/${id}`;
    this.deletingId.set(id);

    this.categoryStore.delete(id)
      .pipe(finalize(() => this.deletingId.set(null)))
      .subscribe({
        next: () => {
          if (wasActive) {
            void this.router.navigate(['/tasks']);
          }
          // The deleted item's button is gone, so focus moves to a stable element instead of the body.
          this.allTasksLink().nativeElement.focus();
        },
        error: (err: unknown) => notifyActionError(this.toast, err, 'Failed to delete category.')
      });
  }

  logout(): void {
    this.taskStore.flushPendingDeletes();
    this.auth.logout();
    void this.router.navigate(['/login']);
  }
}
