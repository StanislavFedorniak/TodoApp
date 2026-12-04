import { computed, inject, Injectable, signal } from '@angular/core';
import { finalize, Observable, tap } from 'rxjs';
import { TodoTask, TodoTaskCreateDto, TodoTaskUpdateDto } from '../models/task.model';
import { TodoTaskService } from '../services/todo-task.service';

// Provided by ShellComponent rather than in root, so the list is discarded on logout
// and a different user never sees the previous user's tasks.
@Injectable()
export class TaskStore {
  private readonly todoTaskService = inject(TodoTaskService);

  private readonly state = signal<TodoTask[]>([]);

  readonly tasks = this.state.asReadonly();

  readonly activeCount = computed(() => this.state().filter(t => !t.isCompleted).length);

  readonly activeCountByCategory = computed(() => {
    const counts = new Map<string, number>();
    for (const task of this.state()) {
      if (!task.isCompleted && task.categoryId) {
        counts.set(task.categoryId, (counts.get(task.categoryId) ?? 0) + 1);
      }
    }
    return counts;
  });

  private readonly loadingState = signal<boolean>(false);
  private readonly loadErrorState = signal<string | null>(null);

  readonly loading = this.loadingState.asReadonly();
  readonly loadError = this.loadErrorState.asReadonly();

  load(): void {
    this.loadingState.set(true);
    this.loadErrorState.set(null);

    this.todoTaskService.getAll()
      .pipe(finalize(() => this.loadingState.set(false)))
      .subscribe({
        next: tasks => this.state.set(tasks),
        error: (err: unknown) => {
          this.loadErrorState.set('Failed to load tasks.');
          console.error('Error loading tasks', err);
        }
      });
  }

  create(dto: TodoTaskCreateDto): Observable<TodoTask> {
    return this.todoTaskService.create(dto).pipe(
      tap(created => this.state.update(tasks => [...tasks, created]))
    );
  }

  update(id: string, dto: TodoTaskUpdateDto): Observable<void> {
    return this.todoTaskService.update(id, dto).pipe(
      tap(() => this.state.update(tasks =>
        tasks.map(t => (t.id === id ? { ...t, ...dto } : t))
      ))
    );
  }

  // Mirrors the backend's DeleteBehavior.SetNull, so later updates do not send the deleted category's id.
  detachCategory(categoryId: string): void {
    this.state.update(tasks =>
      tasks.map(t => (t.categoryId === categoryId ? { ...t, categoryId: null } : t))
    );
  }

  delete(id: string): Observable<void> {
    return this.todoTaskService.delete(id).pipe(
      tap(() => this.state.update(tasks => tasks.filter(t => t.id !== id)))
    );
  }
}
