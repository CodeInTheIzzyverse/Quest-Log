import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  PomodoroActiveState,
  PomodoroSession,
  PomodoroSessionType,
  Task,
} from '@questlog/shared';
import { StorageService } from '../storage/storage.service';
import { SettingsService } from '../settings/settings.service';
import { TasksService } from '../tasks/tasks.service';
import { RpgService, XpAwardOutcome } from '../rpg/rpg.service';

@Injectable()
export class PomodoroService {
  constructor(
    private readonly storage: StorageService,
    private readonly settingsService: SettingsService,
    private readonly tasksService: TasksService,
    private readonly rpgService: RpgService,
  ) {}

  async getActiveState(): Promise<PomodoroActiveState> {
    const sessions = await this.storage.readEntity<PomodoroSession[]>('pomodoro-sessions');
    const active =
      sessions.find((s) => s.status === 'running' || s.status === 'paused') ?? null;

    // Count completed focus sessions since last completed long_break
    let completedFocusSinceLongBreak = 0;
    for (let i = sessions.length - 1; i >= 0; i--) {
      const s = sessions[i];
      if (s.type === 'long_break' && s.status === 'completed') break;
      if (s.type === 'focus' && s.status === 'completed') {
        completedFocusSinceLongBreak += 1;
      }
    }

    return {
      activeSession: active,
      completedFocusSinceLongBreak,
      serverTime: new Date().toISOString(),
    };
  }

  async getHistory(limit = 100): Promise<PomodoroSession[]> {
    const sessions = await this.storage.readEntity<PomodoroSession[]>('pomodoro-sessions');
    return [...sessions]
      .filter((s) => s.status !== 'running' && s.status !== 'paused')
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      .slice(0, limit);
  }

  async startSession(dto: {
    type?: PomodoroSessionType;
    plannedDurationSeconds?: number;
    taskId?: string | null;
    projectId?: string | null;
    subjectId?: string | null;
    notes?: string;
  }): Promise<PomodoroSession> {
    const settings = await this.settingsService.getSettings();
    const type: PomodoroSessionType = dto.type ?? 'focus';

    const defaultSeconds =
      type === 'focus'
        ? settings.pomodoro.focusMinutes * 60
        : type === 'short_break'
          ? settings.pomodoro.shortBreakMinutes * 60
          : settings.pomodoro.longBreakMinutes * 60;

    // Auto-resolve project/subject from linked task if provided
    let projectId = dto.projectId ?? null;
    let subjectId = dto.subjectId ?? null;
    if (dto.taskId) {
      const tasks = await this.storage.readEntity<Task[]>('tasks');
      const task = tasks.find((t) => t.id === dto.taskId);
      if (task) {
        if (!projectId && task.projectId) projectId = task.projectId;
        if (!subjectId && task.subjectId) subjectId = task.subjectId;
      }
    }

    const now = new Date().toISOString();
    const session: PomodoroSession = {
      id: randomUUID(),
      type,
      status: 'running',
      plannedDurationSeconds: dto.plannedDurationSeconds ?? defaultSeconds,
      actualDurationSeconds: 0,
      startedAt: now,
      pausedAt: null,
      accumulatedPausedMs: 0,
      endedAt: null,
      taskId: dto.taskId ?? null,
      projectId,
      subjectId,
      notes: dto.notes ?? '',
    };

    await this.storage.updateEntity<PomodoroSession[]>('pomodoro-sessions', (list) => {
      // Cancel any stale running/paused session so only 1 is active
      const cleaned = list.map((s) =>
        s.status === 'running' || s.status === 'paused'
          ? {
              ...s,
              status: 'cancelled' as const,
              endedAt: now,
            }
          : s,
      );
      return [...cleaned, session];
    });

    return session;
  }

  async pauseSession(id: string): Promise<PomodoroSession> {
    let updated!: PomodoroSession;
    await this.storage.updateEntity<PomodoroSession[]>('pomodoro-sessions', (list) => {
      const idx = list.findIndex((s) => s.id === id);
      if (idx === -1) throw new NotFoundException('Sesión Pomodoro no encontrada.');
      const session = list[idx];
      if (session.status !== 'running') {
        throw new BadRequestException('La sesión no está en ejecución.');
      }
      updated = {
        ...session,
        status: 'paused',
        pausedAt: new Date().toISOString(),
      };
      const copy = [...list];
      copy[idx] = updated;
      return copy;
    });
    return updated;
  }

  async resumeSession(id: string): Promise<PomodoroSession> {
    let updated!: PomodoroSession;
    await this.storage.updateEntity<PomodoroSession[]>('pomodoro-sessions', (list) => {
      const idx = list.findIndex((s) => s.id === id);
      if (idx === -1) throw new NotFoundException('Sesión Pomodoro no encontrada.');
      const session = list[idx];
      if (session.status !== 'paused' || !session.pausedAt) {
        throw new BadRequestException('La sesión no está pausada.');
      }
      const pausedDelta = Math.max(
        0,
        Date.now() - new Date(session.pausedAt).getTime(),
      );
      updated = {
        ...session,
        status: 'running',
        pausedAt: null,
        accumulatedPausedMs: session.accumulatedPausedMs + pausedDelta,
      };
      const copy = [...list];
      copy[idx] = updated;
      return copy;
    });
    return updated;
  }

  async completeSession(
    id: string,
    manual = false,
  ): Promise<{ session: PomodoroSession; rpgOutcome?: XpAwardOutcome }> {
    let completed!: PomodoroSession;

    await this.storage.updateEntity<PomodoroSession[]>('pomodoro-sessions', (list) => {
      const idx = list.findIndex((s) => s.id === id);
      if (idx === -1) throw new NotFoundException('Sesión Pomodoro no encontrada.');
      const session = list[idx];
      if (session.status === 'completed') {
        completed = session;
        return list;
      }

      const nowMs = Date.now();
      const extraPause =
        session.status === 'paused' && session.pausedAt
          ? Math.max(0, nowMs - new Date(session.pausedAt).getTime())
          : 0;
      const elapsedSec = Math.max(
        1,
        Math.round(
          (nowMs -
            new Date(session.startedAt).getTime() -
            session.accumulatedPausedMs -
            extraPause) /
            1000,
        ),
      );

      // If completed automatically at timer end or manually, cap at plannedDurationSeconds if close
      const actualDurationSeconds = manual
        ? Math.min(elapsedSec, session.plannedDurationSeconds)
        : Math.max(session.plannedDurationSeconds, Math.min(elapsedSec, session.plannedDurationSeconds));

      completed = {
        ...session,
        status: 'completed',
        pausedAt: null,
        endedAt: new Date(nowMs).toISOString(),
        actualDurationSeconds: Math.max(1, actualDurationSeconds),
      };

      const copy = [...list];
      copy[idx] = completed;
      return copy;
    });

    let rpgOutcome: XpAwardOutcome | undefined;

    if (completed.type === 'focus') {
      // Accumulate focus time onto linked task (Single Source of Truth)
      if (completed.taskId) {
        await this.tasksService.addFocusSeconds(
          completed.taskId,
          completed.actualDurationSeconds,
        );
      }

      const settings = await this.settingsService.getSettings();
      rpgOutcome = await this.rpgService.awardXp({
        eventRef: `pomodoro:${completed.id}:complete`,
        eventType: 'pomodoro_completed',
        xpAmount: settings.rpg.pomodoroCompletedXp,
        description: `Sesión Pomodoro de enfoque completada (${Math.max(1, Math.round(completed.actualDurationSeconds / 60))} min)`,
        entityId: completed.id,
      });
    }

    return { session: completed, rpgOutcome };
  }

  async skipSession(id: string): Promise<PomodoroSession> {
    let updated!: PomodoroSession;
    await this.storage.updateEntity<PomodoroSession[]>('pomodoro-sessions', (list) => {
      const idx = list.findIndex((s) => s.id === id);
      if (idx === -1) throw new NotFoundException('Sesión Pomodoro no encontrada.');
      updated = {
        ...list[idx],
        status: 'skipped',
        pausedAt: null,
        endedAt: new Date().toISOString(),
      };
      const copy = [...list];
      copy[idx] = updated;
      return copy;
    });
    return updated;
  }

  /**
   * Cancels a session. Cancelled Pomodoro sessions NEVER grant XP.
   */
  async cancelSession(id: string): Promise<PomodoroSession> {
    let updated!: PomodoroSession;
    await this.storage.updateEntity<PomodoroSession[]>('pomodoro-sessions', (list) => {
      const idx = list.findIndex((s) => s.id === id);
      if (idx === -1) throw new NotFoundException('Sesión Pomodoro no encontrada.');
      updated = {
        ...list[idx],
        status: 'cancelled',
        pausedAt: null,
        endedAt: new Date().toISOString(),
        actualDurationSeconds: 0,
      };
      const copy = [...list];
      copy[idx] = updated;
      return copy;
    });
    return updated;
  }
}
