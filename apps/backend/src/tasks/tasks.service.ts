import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Task, TaskStatus } from '@questlog/shared';
import { StorageService } from '../storage/storage.service';
import { SettingsService } from '../settings/settings.service';
import { RpgService, XpAwardOutcome } from '../rpg/rpg.service';

@Injectable()
export class TasksService {
  constructor(
    private readonly storage: StorageService,
    private readonly settingsService: SettingsService,
    private readonly rpgService: RpgService,
  ) {}

  async findAll(filters?: {
    subjectId?: string;
    projectId?: string;
    status?: TaskStatus;
    search?: string;
  }): Promise<Task[]> {
    let tasks = await this.storage.readEntity<Task[]>('tasks');
    if (filters?.subjectId) {
      tasks = tasks.filter((t) => t.subjectId === filters.subjectId);
    }
    if (filters?.projectId) {
      tasks = tasks.filter((t) => t.projectId === filters.projectId);
    }
    if (filters?.status) {
      tasks = tasks.filter((t) => t.status === filters.status);
    }
    if (filters?.search) {
      const q = filters.search.toLowerCase();
      tasks = tasks.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          (t.description || '').toLowerCase().includes(q) ||
          t.tags.some((tag) => tag.toLowerCase().includes(q)),
      );
    }
    return tasks.sort((a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt));
  }

  async findOne(id: string): Promise<Task> {
    const tasks = await this.storage.readEntity<Task[]>('tasks');
    const found = tasks.find((t) => t.id === id);
    if (!found) throw new NotFoundException('Tarea no encontrada.');
    return found;
  }

  async create(dto: Partial<Task>): Promise<Task> {
    const now = new Date().toISOString();
    let created!: Task;

    await this.storage.updateEntity<Task[]>('tasks', (list) => {
      let subjectId = dto.subjectId ?? null;
      let projectId = dto.projectId ?? null;

      // Inherit subject/project from parent task if not explicitly specified
      if (dto.parentTaskId) {
        const parent = list.find((t) => t.id === dto.parentTaskId);
        if (!parent) {
          throw new BadRequestException('La tarea padre especificada no existe.');
        }
        if (subjectId === null && parent.subjectId) subjectId = parent.subjectId;
        if (projectId === null && parent.projectId) projectId = parent.projectId;
      }

      const status: TaskStatus = dto.status ?? 'todo';
      created = {
        id: randomUUID(),
        title: dto.title?.trim() || 'Nueva Tarea',
        description: dto.description ?? '',
        createdAt: now,
        updatedAt: now,
        completedAt: status === 'completed' ? now : null,
        dueDate: dto.dueDate ?? null,
        status,
        priority: dto.priority ?? 'medium',
        tags: Array.isArray(dto.tags) ? dto.tags : [],
        subjectId,
        projectId,
        parentTaskId: dto.parentTaskId ?? null,
        estimatedMinutes: dto.estimatedMinutes ?? null,
        accumulatedFocusSeconds: dto.accumulatedFocusSeconds ?? 0,
        progress:
          dto.progress !== undefined
            ? Math.max(0, Math.min(100, dto.progress))
            : status === 'completed'
              ? 100
              : 0,
        manualProgressOverride: dto.manualProgressOverride ?? false,
        order: dto.order ?? list.length,
      };

      const next = [...list, created];
      if (created.parentTaskId) {
        this.recalculateAncestorsProgress(next, created.parentTaskId);
      }
      return next;
    });

    if (created.status === 'completed') {
      await this.grantCompletionXp(created);
    }

    return created;
  }

  async update(
    id: string,
    dto: Partial<Task>,
  ): Promise<{ task: Task; rpgOutcome?: XpAwardOutcome }> {
    let updated!: Task;
    let newlyCompleted = false;
    let newlyReverted = false;

    await this.storage.updateEntity<Task[]>('tasks', (list) => {
      const idx = list.findIndex((t) => t.id === id);
      if (idx === -1) throw new NotFoundException('Tarea no encontrada.');

      const existing = list[idx];

      // Prevent circular nesting
      if (dto.parentTaskId !== undefined && dto.parentTaskId !== existing.parentTaskId) {
        if (dto.parentTaskId === id) {
          throw new BadRequestException('Una tarea no puede ser su propia tarea padre.');
        }
        if (dto.parentTaskId && this.isDescendant(list, id, dto.parentTaskId)) {
          throw new BadRequestException(
            'No se puede mover una tarea dentro de una de sus propias subtareas.',
          );
        }
      }

      const nextStatus: TaskStatus = dto.status ?? existing.status;
      newlyCompleted = existing.status !== 'completed' && nextStatus === 'completed';
      newlyReverted = existing.status === 'completed' && nextStatus !== 'completed';

      let nextProgress = existing.progress;
      const manualOverride =
        dto.manualProgressOverride ?? existing.manualProgressOverride;

      if (dto.progress !== undefined) {
        nextProgress = Math.max(0, Math.min(100, dto.progress));
      } else if (nextStatus === 'completed') {
        nextProgress = 100;
      } else if (existing.status === 'completed') {
        // Reopened task
        const hasChildren = list.some((t) => t.parentTaskId === id);
        if (!hasChildren) {
          nextProgress = nextStatus === 'in_progress' ? 50 : 0;
        }
      }

      updated = {
        ...existing,
        ...dto,
        id,
        status: nextStatus,
        progress: nextProgress,
        manualProgressOverride: manualOverride,
        completedAt:
          nextStatus === 'completed'
            ? existing.completedAt || new Date().toISOString()
            : null,
        updatedAt: new Date().toISOString(),
      };

      const copy = [...list];
      copy[idx] = updated;

      // Recalculate progress for this task (if it has children and not manual) and all ancestors
      this.recalculateTaskAndAncestors(copy, updated.id);
      if (existing.parentTaskId && existing.parentTaskId !== updated.parentTaskId) {
        this.recalculateAncestorsProgress(copy, existing.parentTaskId);
      }

      // Sync updated reference after recalculation
      updated = copy[idx];
      return copy;
    });

    let rpgOutcome: XpAwardOutcome | undefined;
    if (newlyCompleted) {
      rpgOutcome = await this.grantCompletionXp(updated);
    } else if (newlyReverted) {
      rpgOutcome = await this.revertCompletionXp(updated, 'Finalización deshecha');
    }

    return { task: updated, rpgOutcome };
  }

  async remove(id: string): Promise<{ deletedIds: string[] }> {
    let deletedIds: string[] = [];
    let deletedCompletedTasks: Task[] = [];
    await this.storage.updateEntity<Task[]>('tasks', (list) => {
      const target = list.find((t) => t.id === id);
      if (!target) throw new NotFoundException('Tarea no encontrada.');

      const toDelete = new Set<string>([id]);
      let added = true;
      while (added) {
        added = false;
        for (const item of list) {
          if (item.parentTaskId && toDelete.has(item.parentTaskId) && !toDelete.has(item.id)) {
            toDelete.add(item.id);
            added = true;
          }
        }
      }
      deletedIds = Array.from(toDelete);
      deletedCompletedTasks = list.filter(
        (t) => toDelete.has(t.id) && t.status === 'completed',
      );
      const remaining = list.filter((t) => !toDelete.has(t.id));
      if (target.parentTaskId) {
        this.recalculateAncestorsProgress(remaining, target.parentTaskId);
      }
      return remaining;
    });

    for (const t of deletedCompletedTasks) {
      await this.revertCompletionXp(t, 'Tarea eliminada');
    }

    return { deletedIds };
  }

  async addFocusSeconds(taskId: string, seconds: number): Promise<Task | null> {
    if (seconds <= 0) return null;
    let updated: Task | null = null;
    await this.storage.updateEntity<Task[]>('tasks', (list) => {
      const idx = list.findIndex((t) => t.id === taskId);
      if (idx === -1) return list;
      const copy = [...list];
      copy[idx] = {
        ...copy[idx],
        accumulatedFocusSeconds: (copy[idx].accumulatedFocusSeconds || 0) + seconds,
        updatedAt: new Date().toISOString(),
      };
      updated = copy[idx];
      return copy;
    });
    return updated;
  }

  private async grantCompletionXp(task: Task): Promise<XpAwardOutcome> {
    const settings = await this.settingsService.getSettings();
    const isSubtask = Boolean(task.parentTaskId);
    const entityKey = `${isSubtask ? 'subtask' : 'task'}:${task.id}`;
    return this.rpgService.awardXpForEntity({
      entityKey,
      eventType: isSubtask ? 'subtask_completed' : 'task_completed',
      xpAmount: isSubtask
        ? settings.rpg.subtaskCompletedXp
        : settings.rpg.taskCompletedXp,
      description: `${isSubtask ? 'Subtarea' : 'Tarea'} completada: ${task.title}`,
      entityId: task.id,
    });
  }

  private async revertCompletionXp(task: Task, reason: string): Promise<XpAwardOutcome> {
    const isSubtask = Boolean(task.parentTaskId);
    const entityKey = `${isSubtask ? 'subtask' : 'task'}:${task.id}`;
    return this.rpgService.revertXpForEntity({
      entityKey,
      description: `Reversión de XP (${reason}): ${task.title}`,
    });
  }

  private isDescendant(tasks: Task[], ancestorId: string, candidateId: string): boolean {
    let current = tasks.find((t) => t.id === candidateId);
    const visited = new Set<string>();
    while (current && current.parentTaskId) {
      if (current.parentTaskId === ancestorId) return true;
      if (visited.has(current.id)) break;
      visited.add(current.id);
      current = tasks.find((t) => t.id === current!.parentTaskId);
    }
    return false;
  }

  private recalculateTaskAndAncestors(tasks: Task[], taskId: string): void {
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;
    const children = tasks.filter(
      (t) => t.parentTaskId === taskId && t.status !== 'cancelled',
    );
    if (children.length > 0 && !task.manualProgressOverride) {
      const avg =
        children.reduce((acc, child) => acc + (child.status === 'completed' ? 100 : child.progress), 0) /
        children.length;
      task.progress = Math.round(avg);
    }
    if (task.parentTaskId) {
      this.recalculateAncestorsProgress(tasks, task.parentTaskId);
    }
  }

  private recalculateAncestorsProgress(tasks: Task[], parentId: string): void {
    let currentId: string | null | undefined = parentId;
    const visited = new Set<string>();
    while (currentId && !visited.has(currentId)) {
      visited.add(currentId);
      const parent = tasks.find((t) => t.id === currentId);
      if (!parent) break;
      const children = tasks.filter(
        (t) => t.parentTaskId === parent.id && t.status !== 'cancelled',
      );
      if (children.length > 0 && !parent.manualProgressOverride) {
        const avg =
          children.reduce(
            (acc, child) => acc + (child.status === 'completed' ? 100 : child.progress),
            0,
          ) / children.length;
        parent.progress = Math.round(avg);
        parent.updatedAt = new Date().toISOString();
      }
      currentId = parent.parentTaskId;
    }
  }
}
