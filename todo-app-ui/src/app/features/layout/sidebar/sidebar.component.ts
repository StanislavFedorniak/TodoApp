import { Component, ElementRef, inject, output, signal, viewChild } from '@angular/core';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { form, FormField, FormRoot, maxLength, requiredError, validate } from '@angular/forms/signals';
import { finalize, firstValueFrom } from 'rxjs';
import { Category } from '../../../core/models/category.model';
import { AuthService } from '../../../core/services/auth.service';
import { CategoryStore } from '../../../core/stores/category.store';
import { getHttpErrorMessage } from '../../../core/utils/http-error-message';

@Component({
  selector: 'app-sidebar',
  imports: [RouterLink, RouterLinkActive, FormField, FormRoot],
  templateUrl: './sidebar.component.html',
  host: { class: 'd-flex flex-column flex-grow-1 p-3' }
})
export class SidebarComponent {
  private readonly categoryStore = inject(CategoryStore);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly navigated = output<void>();

  readonly categories = this.categoryStore.categories;
  readonly loading = this.categoryStore.loading;
  readonly loadError = this.categoryStore.loadError;

  readonly error = signal<string | null>(null);
  readonly deletingId = signal<string | null>(null);

  private readonly allTasksLink = viewChild.required<ElementRef<HTMLAnchorElement>>('allTasksLink');

  private readonly newCategory = signal({ name: '' });

  readonly newCategoryForm = form(
    this.newCategory,
    path => {
      // A whitespace-only name passes `required` but is rejected by the API after trimming.
      validate(path.name, ({ value }) =>
        value().trim() ? undefined : requiredError({ message: 'Category name is required.' })
      );
      maxLength(path.name, 100, { message: 'Category name must be at most 100 characters.' });
    },
    {
      submission: {
        action: async () => {
          this.error.set(null);
          try {
            await firstValueFrom(this.categoryStore.create({ name: this.newCategory().name.trim() }));
          } catch (err: unknown) {
            this.error.set(getHttpErrorMessage(err, 'Failed to create category.'));
            return;
          }
          this.newCategoryForm().reset({ name: '' });
        }
      }
    }
  );

  // Tabbing through the empty quick-add field should not flag it; the Add button is disabled anyway.
  showNameError(): boolean {
    const name = this.newCategoryForm.name();
    return name.dirty() && name.invalid();
  }

  deleteCategory(category: Category): void {
    // The backend sets CategoryId to NULL on related tasks (DeleteBehavior.SetNull), so the tasks are kept.
    if (!confirm(`Delete category "${category.name}"? Its tasks will be kept without a category.`)) return;

    const id = category.id;
    const wasActive = this.router.url === `/tasks/category/${id}`;
    this.deletingId.set(id);
    this.error.set(null);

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
        error: (err: unknown) => {
          this.error.set(getHttpErrorMessage(err, 'Failed to delete category.'));
          console.error('Error deleting category', err);
        }
      });
  }

  logout(): void {
    this.auth.logout();
    void this.router.navigate(['/login']);
  }
}
