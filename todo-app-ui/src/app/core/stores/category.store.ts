import { computed, inject, Injectable, signal } from '@angular/core';
import { finalize, Observable, tap } from 'rxjs';
import { Category, CategoryCreateDto } from '../models/category.model';
import { CategoryService } from '../services/category.service';
import { TaskStore } from './task.store';

// Provided by ShellComponent rather than in root, so the list is discarded on logout
// and a different user never sees the previous user's categories.
@Injectable()
export class CategoryStore {
  private readonly categoryService = inject(CategoryService);
  private readonly taskStore = inject(TaskStore);

  private readonly state = signal<Category[]>([]);

  readonly categories = this.state.asReadonly();
  readonly names = computed(() => new Map(this.state().map(c => [c.id, c.name])));

  private readonly loadingState = signal<boolean>(false);
  private readonly loadErrorState = signal<string | null>(null);

  private readonly loadedState = signal<boolean>(false);

  readonly loading = this.loadingState.asReadonly();
  readonly loadError = this.loadErrorState.asReadonly();
  // Until the first successful load an unknown id cannot be told apart from one that is still loading.
  readonly loaded = this.loadedState.asReadonly();

  load(): void {
    this.loadingState.set(true);
    this.loadErrorState.set(null);

    this.categoryService.getAll()
      .pipe(finalize(() => this.loadingState.set(false)))
      .subscribe({
        next: categories => {
          this.state.set(categories);
          this.loadedState.set(true);
        },
        error: (err: unknown) => {
          this.loadErrorState.set('Failed to load categories.');
          console.error('Error loading categories', err);
        }
      });
  }

  create(dto: CategoryCreateDto): Observable<Category> {
    return this.categoryService.create(dto).pipe(
      tap(created => this.state.update(categories => [...categories, created]))
    );
  }

  rename(id: string, name: string): Observable<void> {
    return this.categoryService.update(id, { name }).pipe(
      tap(() => this.state.update(categories =>
        categories.map(c => (c.id === id ? { ...c, name } : c))
      ))
    );
  }

  // The backend keeps the category's tasks with CategoryId = NULL, so the client does the same
  // here, wherever the delete comes from.
  delete(id: string): Observable<void> {
    return this.categoryService.delete(id).pipe(
      tap(() => {
        this.state.update(categories => categories.filter(c => c.id !== id));
        this.taskStore.detachCategory(id);
      })
    );
  }
}
