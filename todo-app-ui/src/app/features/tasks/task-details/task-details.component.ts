import {
  afterNextRender,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild
} from '@angular/core';
import { apply, form, FormField, FormRoot, maxLength, schema } from '@angular/forms/signals';
import { finalize } from 'rxjs';
import { Category } from '../../../core/models/category.model';
import { TodoTask, TodoTaskUpdateDto } from '../../../core/models/task.model';
import { TaskStore } from '../../../core/stores/task.store';
import { notifyActionError } from '../../../core/utils/notify-action-error';
import { ToastService } from '../../../shared/toast/toast.service';
import { taskTitleSchema } from '../task-title.validators';

interface TaskDetails {
  title: string;
  description: string;
  categoryId: string | null;
}

const taskDetailsSchema = schema<TaskDetails>(path => {
  apply(path.title, taskTitleSchema);
  maxLength(path.description, 2000, { message: 'Description must be at most 2000 characters.' });
});

function toDetails(task: TodoTask): TaskDetails {
  return { title: task.title, description: task.description ?? '', categoryId: task.categoryId };
}

// Changes are saved as soon as the user leaves a field, as in Microsoft To Do; there is no Save button.
@Component({
  selector: 'app-task-details',
  imports: [FormField, FormRoot],
  templateUrl: './task-details.component.html',
  styleUrl: './task-details.component.css',
  host: {
    class: 'offcanvas-lg offcanvas-end',
    'aria-labelledby': 'taskDetailsHeading',
    '[class.show]': 'overlay()',
    '[attr.role]': 'overlay() ? "dialog" : "complementary"',
    '[attr.aria-modal]': 'overlay() ? "true" : null',
    '(keydown.escape)': 'close($event)'
  }
})
export class TaskDetailsComponent {
  private readonly taskStore = inject(TaskStore);
  private readonly toast = inject(ToastService);
  private readonly injector = inject(Injector);

  readonly task = input.required<TodoTask>();
  readonly categories = input.required<Category[]>();
  // Below the lg breakpoint the panel covers the list and behaves as a modal dialog.
  readonly overlay = input<boolean>(false);

  readonly closed = output<void>();
  readonly deleteRequested = output<TodoTask>();

  private readonly titleInput = viewChild.required<ElementRef<HTMLInputElement>>('titleInput');

  // Every save changes task(); keying on the id keeps the user's unsaved text in the other fields.
  private readonly taskId = computed(() => this.task().id);

  private readonly model = linkedSignal<string, TaskDetails>({
    source: this.taskId,
    computation: () => toDetails(untracked(this.task))
  });

  readonly saving = signal<boolean>(false);

  readonly detailsForm = form(this.model, taskDetailsSchema, {
    submission: { action: async () => this.saveTitle() }
  });

  constructor() {
    effect(() => {
      this.taskId();
      afterNextRender(() => this.titleInput().nativeElement.focus(), { injector: this.injector });
    });
  }

  showTitleError(): boolean {
    const title = this.detailsForm.title();
    return title.dirty() && title.invalid();
  }

  showDescriptionError(): boolean {
    return this.detailsForm.description().invalid();
  }

  // An empty title is not saved; the previous one comes back, as in Microsoft To Do.
  saveTitle(): void {
    if (this.detailsForm.title().invalid()) {
      this.detailsForm.title().value.set(this.task().title);
      return;
    }
    this.save();
  }

  saveDescription(): void {
    if (this.detailsForm.description().valid()) {
      this.save();
    }
  }

  changeCategory(categoryId: string): void {
    this.detailsForm.categoryId().value.set(categoryId || null);
    this.save();
  }

  close(event?: Event): void {
    // Escape must not also reach the shell's document listener.
    event?.stopPropagation();
    this.closed.emit();
  }

  // The DTO is built from every field, not only the changed one, so a save that starts while
  // another is in flight does not send the older value of a field back to the server.
  private save(): void {
    const task = this.task();
    const details = this.model();
    const dto: TodoTaskUpdateDto = {
      title: this.detailsForm.title().valid() ? details.title.trim() : task.title,
      description: details.description.trim() || null,
      categoryId: details.categoryId,
      isCompleted: task.isCompleted
    };

    if (dto.title === task.title && dto.description === task.description && dto.categoryId === task.categoryId) {
      return;
    }

    this.saving.set(true);
    this.taskStore.update(task.id, dto)
      .pipe(finalize(() => this.saving.set(false)))
      .subscribe({
        error: (err: unknown) => {
          notifyActionError(this.toast, err, 'Failed to save task.');
          this.model.set(toDetails(this.task()));
        }
      });
  }
}
