import { Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  DeliverableStatus,
  PomodoroSession,
  Project,
  ProjectDeliverable,
  ProjectDocument,
  ProjectRepository,
  Task,
} from '@questlog/shared';
import { StorageService } from '../storage/storage.service';
import { SettingsService } from '../settings/settings.service';
import { RpgService, XpAwardOutcome } from '../rpg/rpg.service';

export interface EnrichedProject extends Project {
  computedProgress: number;
  linkedTaskCount: number;
  completedTaskCount: number;
  totalFocusSeconds: number;
}

function isDeliverableCompleted(status: DeliverableStatus): boolean {
  return status === 'approved' || status === 'submitted';
}

function computeDeliverableProgress(
  status: DeliverableStatus,
  explicitProgress?: number,
): number {
  if (isDeliverableCompleted(status)) return 100;
  if (status === 'pending' || status === 'late') return 0;
  // in_progress
  if (
    explicitProgress !== undefined &&
    explicitProgress > 0 &&
    explicitProgress < 100
  ) {
    return Math.round(explicitProgress);
  }
  return 50;
}

@Injectable()
export class ProjectsService {
  constructor(
    private readonly storage: StorageService,
    private readonly settingsService: SettingsService,
    private readonly rpgService: RpgService,
  ) {}

  private computeProjectProgress(project: Project, tasks: Task[]): number {
    if (project.manualProgressOverride) {
      return Math.max(0, Math.min(100, Math.round(project.progress)));
    }

    const projectTasks = tasks.filter(
      (t) => t.projectId === project.id && t.status !== 'cancelled',
    );
    const parts: number[] = [];

    if (projectTasks.length > 0) {
      const taskAvg =
        projectTasks.reduce(
          (acc, t) => acc + (t.status === 'completed' ? 100 : t.progress),
          0,
        ) / projectTasks.length;
      parts.push(taskAvg);
    }

    if (project.deliverables.length > 0) {
      const delivAvg =
        project.deliverables.reduce(
          (acc, d) => acc + computeDeliverableProgress(d.status, d.progress),
          0,
        ) / project.deliverables.length;
      parts.push(delivAvg);
    }

    if (parts.length > 0) {
      return Math.round(parts.reduce((a, b) => a + b, 0) / parts.length);
    }
    return project.status === 'completed' ? 100 : 0;
  }

  private enrichProject(
    project: Project,
    tasks: Task[],
    sessions: PomodoroSession[],
  ): EnrichedProject {
    const projectTasks = tasks.filter(
      (t) => t.projectId === project.id && t.status !== 'cancelled',
    );
    const completedTaskCount = projectTasks.filter(
      (t) => t.status === 'completed',
    ).length;

    const normalizedDeliverables = (project.deliverables || []).map((d) => ({
      ...d,
      priority: d.priority || 'medium',
      progress: computeDeliverableProgress(d.status, d.progress),
    }));

    const normalizedProject: Project = {
      ...project,
      deliverables: normalizedDeliverables,
    };

    const computedProgress = this.computeProjectProgress(normalizedProject, tasks);

    const projectSessions = sessions.filter(
      (s) =>
        s.type === 'focus' &&
        s.status === 'completed' &&
        s.projectId === project.id,
    );
    const totalFocusSeconds = projectSessions.reduce(
      (acc, s) => acc + (s.actualDurationSeconds || 0),
      0,
    );

    return {
      ...normalizedProject,
      progress: computedProgress,
      computedProgress,
      linkedTaskCount: projectTasks.length,
      completedTaskCount,
      totalFocusSeconds,
    };
  }

  async findAll(): Promise<EnrichedProject[]> {
    const [projects, tasks, sessions] = await Promise.all([
      this.storage.readEntity<Project[]>('projects'),
      this.storage.readEntity<Task[]>('tasks'),
      this.storage.readEntity<PomodoroSession[]>('pomodoro-sessions'),
    ]);
    return projects
      .map((p) => this.enrichProject(p, tasks, sessions))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async findOne(id: string): Promise<EnrichedProject> {
    const all = await this.findAll();
    const found = all.find((p) => p.id === id);
    if (!found) throw new NotFoundException('Proyecto no encontrado.');
    return found;
  }

  async create(dto: Partial<Project>): Promise<Project> {
    const now = new Date().toISOString();
    const project: Project = {
      id: randomUUID(),
      name: dto.name?.trim() || 'Nuevo Proyecto',
      description: dto.description ?? '',
      subjectId: dto.subjectId ?? null,
      startDate: dto.startDate ?? null,
      dueDate: dto.dueDate ?? null,
      status: dto.status ?? 'planning',
      priority: dto.priority ?? 'medium',
      teamMembers: dto.teamMembers ?? [],
      supervisor: dto.supervisor ?? '',
      tags: dto.tags ?? [],
      progress: dto.progress ?? 0,
      manualProgressOverride: dto.manualProgressOverride ?? false,
      notes: dto.notes ?? '',
      documents: dto.documents ?? [],
      repositories: dto.repositories ?? [],
      deliverables: (dto.deliverables ?? []).map((d) => ({
        ...d,
        id: d.id || randomUUID(),
        priority: d.priority || 'medium',
        progress: computeDeliverableProgress(d.status || 'pending', d.progress),
      })),
      activityLog: [
        {
          id: randomUUID(),
          timestamp: now,
          message: 'Proyecto creado en QuestLog.',
          type: 'info',
        },
      ],
      createdAt: now,
      updatedAt: now,
      completedAt: dto.status === 'completed' ? now : null,
    };

    await this.storage.updateEntity<Project[]>('projects', (list) => [
      ...list,
      project,
    ]);
    return project;
  }

  async update(
    id: string,
    dto: Partial<Project>,
  ): Promise<{ project: Project; rpgOutcome?: XpAwardOutcome }> {
    let updated!: Project;
    let newlyCompleted = false;
    let newlyReverted = false;

    await this.storage.updateEntity<Project[]>('projects', (list) => {
      const idx = list.findIndex((p) => p.id === id);
      if (idx === -1) throw new NotFoundException('Proyecto no encontrado.');
      const existing = list[idx];
      const nextStatus = dto.status ?? existing.status;
      newlyCompleted =
        existing.status !== 'completed' && nextStatus === 'completed';
      newlyReverted =
        existing.status === 'completed' && nextStatus !== 'completed';

      updated = {
        ...existing,
        ...dto,
        id,
        status: nextStatus,
        completedAt:
          nextStatus === 'completed'
            ? existing.completedAt || new Date().toISOString()
            : null,
        updatedAt: new Date().toISOString(),
      };
      const copy = [...list];
      copy[idx] = updated;
      return copy;
    });

    let rpgOutcome: XpAwardOutcome | undefined;
    if (newlyCompleted) {
      const settings = await this.settingsService.getSettings();
      rpgOutcome = await this.rpgService.awardXpForEntity({
        entityKey: `project:${updated.id}`,
        eventType: 'project_completed',
        xpAmount: settings.rpg.projectCompletedXp,
        description: `Proyecto completado: ${updated.name}`,
        entityId: updated.id,
      });
    } else if (newlyReverted) {
      rpgOutcome = await this.rpgService.revertXpForEntity({
        entityKey: `project:${updated.id}`,
        description: `Reversión de XP (Proyecto reabierto): ${updated.name}`,
      });
    }

    return { project: updated, rpgOutcome };
  }

  async remove(id: string): Promise<{ deleted: boolean }> {
    let removedProject: Project | undefined;
    await this.storage.updateEntity<Project[]>('projects', (list) => {
      removedProject = list.find((p) => p.id === id);
      if (!removedProject) {
        throw new NotFoundException('Proyecto no encontrado.');
      }
      return list.filter((p) => p.id !== id);
    });

    if (removedProject) {
      if (removedProject.status === 'completed') {
        await this.rpgService.revertXpForEntity({
          entityKey: `project:${removedProject.id}`,
          description: `Reversión de XP (Proyecto eliminado): ${removedProject.name}`,
        });
      }
      for (const d of removedProject.deliverables || []) {
        if (isDeliverableCompleted(d.status)) {
          await this.rpgService.revertXpForEntity({
            entityKey: `deliverable:${d.id}`,
            description: `Reversión de XP (Entregable eliminado con proyecto): ${d.name}`,
          });
        }
      }
    }

    return { deleted: true };
  }

  // --- Deliverables ---

  async addDeliverable(
    projectId: string,
    dto: Partial<ProjectDeliverable>,
  ): Promise<{ deliverable: ProjectDeliverable; rpgOutcome?: XpAwardOutcome }> {
    const now = new Date().toISOString();
    const status: DeliverableStatus = dto.status ?? 'pending';
    const deliv: ProjectDeliverable = {
      id: randomUUID(),
      name: dto.name?.trim() || 'Nuevo entregable',
      description: dto.description ?? '',
      dueDate: dto.dueDate ?? null,
      status,
      priority: dto.priority ?? 'medium',
      progress: computeDeliverableProgress(status, dto.progress),
      relatedDocumentIds: dto.relatedDocumentIds ?? [],
      relatedTaskIds: dto.relatedTaskIds ?? [],
    };
    const tasks = await this.storage.readEntity<Task[]>('tasks');
    await this.mutateProject(projectId, (p) => {
      const nextProj: Project = {
        ...p,
        deliverables: [...p.deliverables, deliv],
        activityLog: [
          {
            id: randomUUID(),
            timestamp: now,
            message: `Entregable creado: ${deliv.name}`,
            type: 'deliverable',
          },
          ...p.activityLog.slice(0, 49),
        ],
      };
      nextProj.progress = this.computeProjectProgress(nextProj, tasks);
      return nextProj;
    });

    let rpgOutcome: XpAwardOutcome | undefined;
    if (isDeliverableCompleted(status)) {
      const settings = await this.settingsService.getSettings();
      rpgOutcome = await this.rpgService.awardXpForEntity({
        entityKey: `deliverable:${deliv.id}`,
        eventType: 'deliverable_completed',
        xpAmount: settings.rpg.deliverableCompletedXp ?? 35,
        description: `Entregable completado: ${deliv.name}`,
        entityId: deliv.id,
      });
    }

    return { deliverable: deliv, rpgOutcome };
  }

  async updateDeliverable(
    projectId: string,
    deliverableId: string,
    dto: Partial<ProjectDeliverable>,
  ): Promise<{ deliverable: ProjectDeliverable; rpgOutcome?: XpAwardOutcome }> {
    let updated!: ProjectDeliverable;
    let wasCompleted = false;
    let isNowCompleted = false;

    const tasks = await this.storage.readEntity<Task[]>('tasks');

    await this.mutateProject(projectId, (p) => {
      const deliverables = p.deliverables.map((d) => {
        if (d.id !== deliverableId) return d;
        wasCompleted = isDeliverableCompleted(d.status);
        const nextStatus: DeliverableStatus = dto.status ?? d.status;
        isNowCompleted = isDeliverableCompleted(nextStatus);
        const statusChanged = dto.status !== undefined && dto.status !== d.status;

        // If status changed (e.g., approved -> pending), recalculate progress from new status!
        const nextProgress = computeDeliverableProgress(
          nextStatus,
          statusChanged && dto.progress === undefined ? undefined : (dto.progress ?? d.progress),
        );

        updated = {
          ...d,
          ...dto,
          id: deliverableId,
          status: nextStatus,
          priority: dto.priority ?? d.priority ?? 'medium',
          progress: nextProgress,
        };
        return updated;
      });
      if (!updated) throw new NotFoundException('Entregable no encontrado.');
      const nextProj: Project = { ...p, deliverables };
      nextProj.progress = this.computeProjectProgress(nextProj, tasks);
      return nextProj;
    });

    let rpgOutcome: XpAwardOutcome | undefined;
    if (!wasCompleted && isNowCompleted) {
      const settings = await this.settingsService.getSettings();
      rpgOutcome = await this.rpgService.awardXpForEntity({
        entityKey: `deliverable:${updated.id}`,
        eventType: 'deliverable_completed',
        xpAmount: settings.rpg.deliverableCompletedXp ?? 35,
        description: `Entregable completado: ${updated.name}`,
        entityId: updated.id,
      });
    } else if (wasCompleted && !isNowCompleted) {
      rpgOutcome = await this.rpgService.revertXpForEntity({
        entityKey: `deliverable:${updated.id}`,
        description: `Reversión de XP (Entregable marcado como no terminado): ${updated.name}`,
      });
    }

    return { deliverable: updated, rpgOutcome };
  }

  async removeDeliverable(
    projectId: string,
    deliverableId: string,
  ): Promise<{ deleted: boolean; rpgOutcome?: XpAwardOutcome }> {
    let removed: ProjectDeliverable | undefined;
    const tasks = await this.storage.readEntity<Task[]>('tasks');

    await this.mutateProject(projectId, (p) => {
      removed = p.deliverables.find((d) => d.id === deliverableId);
      const nextProj: Project = {
        ...p,
        deliverables: p.deliverables.filter((d) => d.id !== deliverableId),
      };
      nextProj.progress = this.computeProjectProgress(nextProj, tasks);
      return nextProj;
    });

    let rpgOutcome: XpAwardOutcome | undefined;
    if (removed && isDeliverableCompleted(removed.status)) {
      rpgOutcome = await this.rpgService.revertXpForEntity({
        entityKey: `deliverable:${removed.id}`,
        description: `Reversión de XP (Entregable eliminado): ${removed.name}`,
      });
    }

    return { deleted: true, rpgOutcome };
  }

  // --- Documents ---

  async addDocument(
    projectId: string,
    dto: Partial<ProjectDocument>,
  ): Promise<ProjectDocument> {
    const now = new Date().toISOString();
    const doc: ProjectDocument = {
      id: randomUUID(),
      name: dto.name?.trim() || 'Documento',
      type: dto.type ?? 'other',
      description: dto.description ?? '',
      localPath: dto.localPath?.trim() || '',
      externalUrl: dto.externalUrl?.trim() || '',
      createdAt: now,
      tags: dto.tags ?? [],
    };
    await this.mutateProject(projectId, (p) => ({
      ...p,
      documents: [...p.documents, doc],
      activityLog: [
        {
          id: randomUUID(),
          timestamp: now,
          message: `Documento vinculado: ${doc.name}`,
          type: 'document',
        },
        ...p.activityLog.slice(0, 49),
      ],
    }));
    return doc;
  }

  async updateDocument(
    projectId: string,
    documentId: string,
    dto: Partial<ProjectDocument>,
  ): Promise<ProjectDocument> {
    let updated!: ProjectDocument;
    await this.mutateProject(projectId, (p) => {
      const documents = p.documents.map((d) => {
        if (d.id !== documentId) return d;
        updated = {
          ...d,
          ...dto,
          id: documentId,
          name: dto.name !== undefined ? dto.name.trim() || d.name : d.name,
          localPath:
            dto.localPath !== undefined ? dto.localPath.trim() : d.localPath,
          externalUrl:
            dto.externalUrl !== undefined ? dto.externalUrl.trim() : d.externalUrl,
        };
        return updated;
      });
      if (!updated) throw new NotFoundException('Documento no encontrado.');
      return { ...p, documents };
    });
    return updated;
  }

  async removeDocument(
    projectId: string,
    documentId: string,
  ): Promise<{ deleted: boolean }> {
    await this.mutateProject(projectId, (p) => ({
      ...p,
      documents: p.documents.filter((d) => d.id !== documentId),
    }));
    return { deleted: true };
  }

  // --- Repositories ---

  async addRepository(
    projectId: string,
    dto: Partial<ProjectRepository>,
  ): Promise<ProjectRepository> {
    const repo: ProjectRepository = {
      id: randomUUID(),
      name: dto.name?.trim() || 'Repositorio',
      url: dto.url?.trim() || '',
      defaultBranch: dto.defaultBranch?.trim() || 'main',
      localRootPath: dto.localRootPath?.trim() || '',
      frontendPath: dto.frontendPath?.trim() || '',
      backendPath: dto.backendPath?.trim() || '',
      docsPath: dto.docsPath?.trim() || '',
      otherPaths: dto.otherPaths ?? [],
    };
    await this.mutateProject(projectId, (p) => ({
      ...p,
      repositories: [...p.repositories, repo],
    }));
    return repo;
  }

  async removeRepository(
    projectId: string,
    repoId: string,
  ): Promise<{ deleted: boolean }> {
    await this.mutateProject(projectId, (p) => ({
      ...p,
      repositories: p.repositories.filter((r) => r.id !== repoId),
    }));
    return { deleted: true };
  }

  private async mutateProject(
    projectId: string,
    mutator: (p: Project) => Project,
  ): Promise<Project> {
    let result!: Project;
    await this.storage.updateEntity<Project[]>('projects', (list) => {
      const idx = list.findIndex((p) => p.id === projectId);
      if (idx === -1) throw new NotFoundException('Proyecto no encontrado.');
      const copy = [...list];
      result = {
        ...mutator(copy[idx]),
        updatedAt: new Date().toISOString(),
      };
      copy[idx] = result;
      return copy;
    });
    return result;
  }
}
