import { HttpErrorResponse } from '@angular/common/http';
import { computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { finalize, Observable, tap } from 'rxjs';
import { ToastRef, ToastService } from '../../shared/toast/toast.service';
import { TodoTask, TodoTaskCreateDto, TodoTaskUpdateDto } from '../models/task.model';
import { TodoTaskService } from '../services/todo-task.service';
import { notifyActionError } from '../utils/notify-action-error';

export type DeleteOutcome = 'undone' | 'deleted' | 'failed';

const UNDO_WINDOW_MS = 5000;

interface PendingDelete {
  task: TodoTask;
  index: number;
  toast: ToastRef;
  resolve: (outcome: DeleteOutcome) => void;
}

// Provided by ShellComponent rather than in root, so the list is discarded on logout
// and a different user never sees the previous user's tasks.
@Injectable()
export class TaskStore {
  private readonly todoTaskService = inject(TodoTaskService);
  private readonly toast = inject(ToastService);

  private readonly pendingDeletes = new Map<string, PendingDelete>();

  constructor() {
    // Leaving the shell (logout, session expiry) must not silently cancel deletions the user made.
    inject(DestroyRef).onDestroy(() => this.flushPendingDeletes());
  }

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
  private readonly loadedState = signal<boolean>(false);

  readonly loading = this.loadingState.asReadonly();
  readonly loadError = this.loadErrorState.asReadonly();
  // Until the first successful load an unknown id cannot be told apart from one that is still loading.
  readonly loaded = this.loadedState.asReadonly();

  load(): void {
    this.loadingState.set(true);
    this.loadErrorState.set(null);

    this.todoTaskService.getAll()
      .pipe(finalize(() => this.loadingState.set(false)))
      .subscribe({
        next: tasks => {
          this.state.set(tasks);
          this.loadedState.set(true);
        },
        error: () => this.loadErrorState.set('Failed to load tasks.')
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

  // The task disappears at once and DELETE is sent only when the undo window ends without Undo.
  deleteWithUndo(task: TodoTask): Promise<DeleteOutcome> {
    const index = this.state().findIndex(t => t.id === task.id);
    if (index === -1 || this.pendingDeletes.has(task.id)) {
      return Promise.resolve('failed');
    }

    this.state.update(tasks => tasks.filter(t => t.id !== task.id));
    const toast = this.toast.show({
      message: `Deleted "${task.title}"`,
      actionLabel: 'Undo',
      actionAriaLabel: `Undo deleting ${task.title}`,
      duration: UNDO_WINDOW_MS
    });

    return new Promise(resolve => {
      this.pendingDeletes.set(task.id, { task, index, toast, resolve });
      void toast.result.then(result => this.settle(task.id, result === 'action'));
    });
  }

  // Sends every pending DELETE right away. Called before logout clears the token,
  // because the request picks the token up only when it is sent.
  flushPendingDeletes(): void {
    for (const [id, pending] of [...this.pendingDeletes]) {
      this.settle(id, false);
      pending.toast.dismiss();
    }
  }

  private settle(id: string, undo: boolean): void {
    const pending = this.pendingDeletes.get(id);
    if (!pending) return;
    this.pendingDeletes.delete(id);

    if (undo) {
      this.restore(pending);
      pending.resolve('undone');
      return;
    }

    this.todoTaskService.delete(id).subscribe({
      next: () => pending.resolve('deleted'),
      error: (err: unknown) => {
        // Already deleted elsewhere: the list is right as it is.
        if (err instanceof HttpErrorResponse && err.status === 404) {
          pending.resolve('deleted');
          return;
        }
        this.restore(pending);
        notifyActionError(this.toast, err, `Failed to delete "${pending.task.title}".`);
        pending.resolve('failed');
      }
    });
  }

  private restore({ task, index }: PendingDelete): void {
    this.state.update(tasks => [...tasks.slice(0, index), task, ...tasks.slice(index)]);
  }
}
