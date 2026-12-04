import { Component, inject, signal } from '@angular/core';
import { ReactiveFormsModule, FormControl, FormGroup, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { CategoryStore } from '../../../core/stores/category.store';
import { Category, CategoryCreateDto } from '../../../core/models/category.model';

@Component({
  selector: 'app-category-list',
  imports: [ReactiveFormsModule],
  templateUrl: './category-list.component.html'
})
export class CategoryListComponent {
  private readonly categoryStore = inject(CategoryStore);

  readonly categories = this.categoryStore.categories;
  readonly loading = this.categoryStore.loading;
  readonly error = signal<string | null>(null);

  readonly isSubmitting = signal<boolean>(false);
  readonly deletingCategoryId = signal<string | null>(null);

  readonly categoryForm = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required] })
  });

  addCategory(): void {
    if (this.categoryForm.invalid) return;

    this.isSubmitting.set(true);
    this.error.set(null);

    const newCategory: CategoryCreateDto = { name: this.categoryForm.controls.name.value };

    this.categoryStore.create(newCategory)
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: () => this.categoryForm.reset(),
        error: (err: unknown) => {
          this.error.set('Failed to create category.');
          console.error('Error creating category:', err);
        }
      });
  }

  deleteCategory(category: Category): void {
    // The backend sets CategoryId to NULL on related tasks (DeleteBehavior.SetNull), so the tasks are kept.
    if (!confirm(`Delete category "${category.name}"? Its tasks will be kept without a category.`)) return;

    const id = category.id;
    this.deletingCategoryId.set(id);
    this.error.set(null);

    this.categoryStore.delete(id)
      .pipe(finalize(() => this.deletingCategoryId.set(null)))
      .subscribe({
        error: (err: unknown) => {
          this.error.set('Failed to delete category.');
          console.error('Error deleting category:', err);
        }
      });
  }
}
