import { Injectable } from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  Achievement,
  computeLevelFromXp,
  DailyQuest,
  INITIAL_ACHIEVEMENTS,
  PomodoroSession,
  Project,
  RpgDataFile,
  RpgProfileResponse,
  Subject,
  Task,
  WeeklyChallenge,
  XpEventType,
  XpTransaction,
} from '@questlog/shared';
import { StorageService } from '../storage/storage.service';
import { SettingsService } from '../settings/settings.service';
import {
  diffCalendarDays,
  getBogotaDateString,
  getBogotaWeekKey,
} from '../common/timezone.util';

export interface XpAwardOutcome {
  awarded: boolean;
  reverted?: boolean;
  xpGranted: number;
  coinsGranted: number;
  leveledUp: boolean;
  newLevel: number;
  unlockedAchievements: Achievement[];
}

@Injectable()
export class RpgService {
  constructor(
    private readonly storage: StorageService,
    private readonly settingsService: SettingsService,
  ) {}

  private async getOrInitRpgData(): Promise<RpgDataFile> {
    const data = await this.storage.readEntity<RpgDataFile>('achievements');
    if (!data.achievements || data.achievements.length === 0) {
      data.achievements = structuredClone(INITIAL_ACHIEVEMENTS);
    }
    return data;
  }

  private ensureQuestsForToday(rpg: RpgDataFile, today: string, weekKey: string): boolean {
    let changed = false;

    const hasTodayQuests = rpg.dailyQuests.some((q) => q.date === today);
    if (!hasTodayQuests) {
      const freshDaily: DailyQuest[] = [
        {
          id: randomUUID(),
          date: today,
          code: 'DAILY_TASKS_3',
          title: 'Completar 3 tareas hoy',
          description: 'Finaliza al menos 3 tareas o subtareas durante el día.',
          target: 3,
          current: 0,
          xpReward: 30,
          coinsReward: 15,
          completed: false,
          claimedAt: null,
        },
        {
          id: randomUUID(),
          date: today,
          code: 'DAILY_POMODOROS_2',
          title: 'Completar 2 Pomodoros de enfoque',
          description: 'Acumula 2 sesiones completas de enfoque hoy.',
          target: 2,
          current: 0,
          xpReward: 25,
          coinsReward: 12,
          completed: false,
          claimedAt: null,
        },
      ];
      rpg.dailyQuests = [
        ...rpg.dailyQuests.filter((q) => diffCalendarDays(q.date, today) <= 7),
        ...freshDaily,
      ];
      changed = true;
    }

    const hasWeekChallenges = rpg.weeklyChallenges.some((c) => c.weekKey === weekKey);
    if (!hasWeekChallenges) {
      const freshWeekly: WeeklyChallenge[] = [
        {
          id: randomUUID(),
          weekKey,
          code: 'WEEKLY_TASKS_12',
          title: 'Desafío Semanal: 12 Tareas',
          description: 'Completa 12 tareas o subtareas durante esta semana.',
          target: 12,
          current: 0,
          xpReward: 100,
          coinsReward: 50,
          completed: false,
          claimedAt: null,
        },
        {
          id: randomUUID(),
          weekKey,
          code: 'WEEKLY_POMODOROS_10',
          title: 'Desafío Semanal: 10 Pomodoros',
          description: 'Completa 10 sesiones de enfoque esta semana.',
          target: 10,
          current: 0,
          xpReward: 90,
          coinsReward: 45,
          completed: false,
          claimedAt: null,
        },
      ];
      rpg.weeklyChallenges = [
        ...rpg.weeklyChallenges.slice(-6),
        ...freshWeekly,
      ];
      changed = true;
    }

    return changed;
  }

  /**
   * Finds all active (non-reverted) positive XP grants for a logical entityKey.
   */
  private findActiveGrantsForEntity(
    transactions: XpTransaction[],
    entityKey: string,
  ): XpTransaction[] {
    const revertedRefs = new Set(
      transactions
        .filter((t) => t.revertsEventRef)
        .map((t) => t.revertsEventRef as string),
    );
    return transactions.filter(
      (t) =>
        t.xpAmount > 0 &&
        !revertedRefs.has(t.eventRef) &&
        (t.entityKey === entityKey || t.eventRef.startsWith(`${entityKey}:complete`)),
    );
  }

  /**
   * Awards XP for a reversible entity (task, subtask, deliverable, project).
   * Prevents duplicate rewards while active; allows a fresh reward if a prior
   * completion was undone and compensated with a reversal transaction.
   */
  async awardXpForEntity(params: {
    entityKey: string;
    eventType: XpEventType;
    xpAmount: number;
    coinsAmount?: number;
    description: string;
    entityId?: string | null;
  }): Promise<XpAwardOutcome> {
    const transactions = await this.storage.readEntity<XpTransaction[]>('xp-transactions');
    const activeGrants = this.findActiveGrantsForEntity(transactions, params.entityKey);

    if (activeGrants.length > 0) {
      const rpg = await this.getOrInitRpgData();
      const lvl = computeLevelFromXp(rpg.totalXp);
      return {
        awarded: false,
        xpGranted: 0,
        coinsGranted: 0,
        leveledUp: false,
        newLevel: lvl.level,
        unlockedAchievements: [],
      };
    }

    const priorCount = transactions.filter(
      (t) =>
        t.xpAmount > 0 &&
        (t.entityKey === params.entityKey ||
          t.eventRef.startsWith(`${params.entityKey}:complete`)),
    ).length;

    return this.awardXp({
      eventRef: `${params.entityKey}:complete:${priorCount + 1}`,
      entityKey: params.entityKey,
      eventType: params.eventType,
      xpAmount: params.xpAmount,
      coinsAmount: params.coinsAmount,
      description: params.description,
      entityId: params.entityId,
    });
  }

  /**
   * Reverts an active XP grant for a logical entity by appending an immutable
   * compensatory negative transaction (never deleting history).
   */
  async revertXpForEntity(params: {
    entityKey: string;
    description: string;
  }): Promise<XpAwardOutcome> {
    const transactions = await this.storage.readEntity<XpTransaction[]>('xp-transactions');
    const activeGrants = this.findActiveGrantsForEntity(transactions, params.entityKey);

    if (activeGrants.length === 0) {
      const rpg = await this.getOrInitRpgData();
      const lvl = computeLevelFromXp(rpg.totalXp);
      return {
        awarded: false,
        reverted: false,
        xpGranted: 0,
        coinsGranted: 0,
        leveledUp: false,
        newLevel: lvl.level,
        unlockedAchievements: [],
      };
    }

    const grant = activeGrants[activeGrants.length - 1];
    const reversalTx: XpTransaction = {
      id: randomUUID(),
      eventRef: `revert:${grant.eventRef}`,
      entityKey: params.entityKey,
      eventType: 'xp_reversal',
      xpAmount: -grant.xpAmount,
      coinsAmount: -grant.coinsAmount,
      description: params.description,
      entityId: grant.entityId ?? null,
      revertsEventRef: grant.eventRef,
      createdAt: new Date().toISOString(),
    };

    await this.storage.updateEntity<XpTransaction[]>('xp-transactions', (list) => [
      ...list,
      reversalTx,
    ]);

    const today = getBogotaDateString();
    const weekKey = getBogotaWeekKey();
    let newLevel = 1;

    await this.storage.updateEntity<RpgDataFile>('achievements', (rpg) => {
      rpg.totalXp = Math.max(0, rpg.totalXp - grant.xpAmount);
      rpg.coins = Math.max(0, rpg.coins - grant.coinsAmount);
      newLevel = computeLevelFromXp(rpg.totalXp).level;

      // Keep unclaimed daily/weekly task quest counters coherent when undoing a task
      if (
        grant.eventType === 'task_completed' ||
        grant.eventType === 'subtask_completed'
      ) {
        for (const q of rpg.dailyQuests) {
          if (q.date === today && q.code === 'DAILY_TASKS_3' && !q.claimedAt) {
            q.current = Math.max(0, q.current - 1);
            if (q.current < q.target) q.completed = false;
          }
        }
        for (const c of rpg.weeklyChallenges) {
          if (c.weekKey === weekKey && c.code === 'WEEKLY_TASKS_12' && !c.claimedAt) {
            c.current = Math.max(0, c.current - 1);
            if (c.current < c.target) c.completed = false;
          }
        }
      }

      return rpg;
    });

    return {
      awarded: false,
      reverted: true,
      xpGranted: -grant.xpAmount,
      coinsGranted: -grant.coinsAmount,
      leveledUp: false,
      newLevel,
      unlockedAchievements: [],
    };
  }

  /**
   * Core idempotent XP award method for non-reversible events (Pomodoro, achievements, quests)
   * or called internally by awardXpForEntity.
   */
  async awardXp(params: {
    eventRef: string;
    entityKey?: string | null;
    eventType: XpEventType;
    xpAmount: number;
    coinsAmount?: number;
    description: string;
    entityId?: string | null;
    recordActivity?: boolean;
  }): Promise<XpAwardOutcome> {
    if (params.xpAmount <= 0 && (params.coinsAmount ?? 0) <= 0) {
      return {
        awarded: false,
        xpGranted: 0,
        coinsGranted: 0,
        leveledUp: false,
        newLevel: 1,
        unlockedAchievements: [],
      };
    }

    const transactions = await this.storage.readEntity<XpTransaction[]>('xp-transactions');
    const duplicate = transactions.some((t) => t.eventRef === params.eventRef);
    if (duplicate) {
      const rpg = await this.getOrInitRpgData();
      const lvl = computeLevelFromXp(rpg.totalXp);
      return {
        awarded: false,
        xpGranted: 0,
        coinsGranted: 0,
        leveledUp: false,
        newLevel: lvl.level,
        unlockedAchievements: [],
      };
    }

    const coins = params.coinsAmount ?? Math.max(1, Math.round(params.xpAmount / 2));
    const tx: XpTransaction = {
      id: randomUUID(),
      eventRef: params.eventRef,
      entityKey: params.entityKey ?? null,
      eventType: params.eventType,
      xpAmount: params.xpAmount,
      coinsAmount: coins,
      description: params.description,
      entityId: params.entityId ?? null,
      revertsEventRef: null,
      createdAt: new Date().toISOString(),
    };

    await this.storage.updateEntity<XpTransaction[]>('xp-transactions', (list) => [
      ...list,
      tx,
    ]);

    const today = getBogotaDateString();
    const weekKey = getBogotaWeekKey();
    let leveledUp = false;
    let newLevel = 1;
    let streakReached7 = false;

    await this.storage.updateEntity<RpgDataFile>('achievements', (rpg) => {
      if (!rpg.achievements || rpg.achievements.length === 0) {
        rpg.achievements = structuredClone(INITIAL_ACHIEVEMENTS);
      }
      this.ensureQuestsForToday(rpg, today, weekKey);

      const beforeLevel = computeLevelFromXp(rpg.totalXp).level;
      rpg.totalXp += params.xpAmount;
      rpg.coins += coins;
      const afterLevel = computeLevelFromXp(rpg.totalXp).level;
      leveledUp = afterLevel > beforeLevel;
      newLevel = afterLevel;

      if (params.recordActivity !== false) {
        if (!rpg.lastActiveDate) {
          rpg.currentStreak = 1;
          rpg.lastActiveDate = today;
        } else {
          const diff = diffCalendarDays(rpg.lastActiveDate, today);
          if (diff === 1) {
            rpg.currentStreak += 1;
            rpg.lastActiveDate = today;
          } else if (diff > 1) {
            rpg.currentStreak = 1;
            rpg.lastActiveDate = today;
          }
        }
        if (rpg.currentStreak > rpg.longestStreak) {
          rpg.longestStreak = rpg.currentStreak;
        }
        if (rpg.currentStreak > 0 && rpg.currentStreak % 7 === 0) {
          streakReached7 = true;
        }
      }

      if (
        params.eventType === 'task_completed' ||
        params.eventType === 'subtask_completed'
      ) {
        for (const q of rpg.dailyQuests) {
          if (q.date === today && q.code === 'DAILY_TASKS_3' && !q.completed) {
            q.current = Math.min(q.target, q.current + 1);
            if (q.current >= q.target) q.completed = true;
          }
        }
        for (const c of rpg.weeklyChallenges) {
          if (c.weekKey === weekKey && c.code === 'WEEKLY_TASKS_12' && !c.completed) {
            c.current = Math.min(c.target, c.current + 1);
            if (c.current >= c.target) c.completed = true;
          }
        }
      } else if (params.eventType === 'pomodoro_completed') {
        for (const q of rpg.dailyQuests) {
          if (q.date === today && q.code === 'DAILY_POMODOROS_2' && !q.completed) {
            q.current = Math.min(q.target, q.current + 1);
            if (q.current >= q.target) q.completed = true;
          }
        }
        for (const c of rpg.weeklyChallenges) {
          if (c.weekKey === weekKey && c.code === 'WEEKLY_POMODOROS_10' && !c.completed) {
            c.current = Math.min(c.target, c.current + 1);
            if (c.current >= c.target) c.completed = true;
          }
        }
      }

      return rpg;
    });

    if (streakReached7) {
      const settings = await this.settingsService.getSettings();
      await this.awardXp({
        eventRef: `streak:7:${today}`,
        eventType: 'streak_milestone_7',
        xpAmount: settings.rpg.streakMilestone7Xp,
        description: 'Hito de racha de 7 días consecutivos',
        recordActivity: false,
      });
    }

    const unlockedAchievements = await this.evaluateAchievements();

    return {
      awarded: true,
      xpGranted: params.xpAmount,
      coinsGranted: coins,
      leveledUp,
      newLevel,
      unlockedAchievements,
    };
  }

  async evaluateAchievements(): Promise<Achievement[]> {
    const [tasks, sessions, projects, subjects, rpg] = await Promise.all([
      this.storage.readEntity<Task[]>('tasks'),
      this.storage.readEntity<PomodoroSession[]>('pomodoro-sessions'),
      this.storage.readEntity<Project[]>('projects'),
      this.storage.readEntity<Subject[]>('subjects'),
      this.getOrInitRpgData(),
    ]);

    const completedTasks = tasks.filter((t) => t.status === 'completed').length;
    const completedPomodoros = sessions.filter(
      (s) => s.type === 'focus' && s.status === 'completed',
    ).length;
    const completedProjects = projects.filter((p) => p.status === 'completed').length;
    const subjectCount = subjects.length;

    const checks: Record<string, boolean> = {
      FIRST_TASK: completedTasks >= 1,
      TEN_TASKS: completedTasks >= 10,
      FIRST_POMODORO: completedPomodoros >= 1,
      TEN_POMODOROS: completedPomodoros >= 10,
      STREAK_3: rpg.currentStreak >= 3 || rpg.longestStreak >= 3,
      STREAK_7: rpg.currentStreak >= 7 || rpg.longestStreak >= 7,
      FIRST_PROJECT: completedProjects >= 1,
      FIRST_SUBJECT: subjectCount >= 1,
    };

    const newlyUnlocked: Achievement[] = [];

    await this.storage.updateEntity<RpgDataFile>('achievements', (current) => {
      if (!current.achievements || current.achievements.length === 0) {
        current.achievements = structuredClone(INITIAL_ACHIEVEMENTS);
      }
      for (const ach of current.achievements) {
        if (!ach.unlockedAt && checks[ach.code]) {
          ach.unlockedAt = new Date().toISOString();
          newlyUnlocked.push({ ...ach });
        }
      }
      return current;
    });

    for (const ach of newlyUnlocked) {
      await this.awardXp({
        eventRef: `achievement:${ach.code}`,
        eventType: 'achievement_unlocked',
        xpAmount: ach.xpReward,
        coinsAmount: ach.coinsReward,
        description: `Logro desbloqueado: ${ach.title}`,
        entityId: ach.id,
        recordActivity: false,
      });
    }

    return newlyUnlocked;
  }

  async claimQuest(questId: string): Promise<XpAwardOutcome> {
    const rpg = await this.getOrInitRpgData();
    const daily = rpg.dailyQuests.find((q) => q.id === questId);
    if (daily && daily.completed && !daily.claimedAt) {
      await this.storage.updateEntity<RpgDataFile>('achievements', (current) => {
        const target = current.dailyQuests.find((q) => q.id === questId);
        if (target) target.claimedAt = new Date().toISOString();
        return current;
      });
      return this.awardXp({
        eventRef: `daily_quest:${daily.date}:${daily.code}`,
        eventType: 'daily_quest_completed',
        xpAmount: daily.xpReward,
        coinsAmount: daily.coinsReward,
        description: `Misión diaria completada: ${daily.title}`,
        entityId: daily.id,
        recordActivity: false,
      });
    }

    const weekly = rpg.weeklyChallenges.find((c) => c.id === questId);
    if (weekly && weekly.completed && !weekly.claimedAt) {
      await this.storage.updateEntity<RpgDataFile>('achievements', (current) => {
        const target = current.weeklyChallenges.find((c) => c.id === questId);
        if (target) target.claimedAt = new Date().toISOString();
        return current;
      });
      return this.awardXp({
        eventRef: `weekly_challenge:${weekly.weekKey}:${weekly.code}`,
        eventType: 'weekly_challenge_completed',
        xpAmount: weekly.xpReward,
        coinsAmount: weekly.coinsReward,
        description: `Desafío semanal completado: ${weekly.title}`,
        entityId: weekly.id,
        recordActivity: false,
      });
    }

    const lvl = computeLevelFromXp(rpg.totalXp);
    return {
      awarded: false,
      xpGranted: 0,
      coinsGranted: 0,
      leveledUp: false,
      newLevel: lvl.level,
      unlockedAchievements: [],
    };
  }

  async getProfile(): Promise<RpgProfileResponse> {
    const today = getBogotaDateString();
    const weekKey = getBogotaWeekKey();

    const rpg = await this.storage.updateEntity<RpgDataFile>('achievements', (current) => {
      if (!current.achievements || current.achievements.length === 0) {
        current.achievements = structuredClone(INITIAL_ACHIEVEMENTS);
      }
      this.ensureQuestsForToday(current, today, weekKey);
      return current;
    });

    const [settings, tasks, sessions, projects] = await Promise.all([
      this.settingsService.getSettings(),
      this.storage.readEntity<Task[]>('tasks'),
      this.storage.readEntity<PomodoroSession[]>('pomodoro-sessions'),
      this.storage.readEntity<Project[]>('projects'),
    ]);

    const levelInfo = computeLevelFromXp(rpg.totalXp);
    const completedFocus = sessions.filter(
      (s) => s.type === 'focus' && s.status === 'completed',
    );
    const totalFocusMinutes = Math.round(
      completedFocus.reduce((acc, s) => acc + s.actualDurationSeconds, 0) / 60,
    );

    return {
      characterName: settings.userName || rpg.characterName,
      level: levelInfo.level,
      rank: levelInfo.rank,
      totalXp: rpg.totalXp,
      currentLevelXp: levelInfo.currentLevelXp,
      nextLevelXp: levelInfo.nextLevelXp,
      progressPercent: levelInfo.progressPercent,
      coins: rpg.coins,
      currentStreak: rpg.currentStreak,
      longestStreak: rpg.longestStreak,
      lastActiveDate: rpg.lastActiveDate,
      achievements: rpg.achievements,
      dailyQuests: rpg.dailyQuests.filter((q) => q.date === today),
      weeklyChallenges: rpg.weeklyChallenges.filter((c) => c.weekKey === weekKey),
      stats: {
        tasksCompleted: tasks.filter((t) => t.status === 'completed' && !t.parentTaskId).length,
        subtasksCompleted: tasks.filter((t) => t.status === 'completed' && !!t.parentTaskId).length,
        pomodorosCompleted: completedFocus.length,
        totalFocusMinutes,
        projectsCompleted: projects.filter((p) => p.status === 'completed').length,
      },
    };
  }

  async getTransactions(): Promise<XpTransaction[]> {
    const list = await this.storage.readEntity<XpTransaction[]>('xp-transactions');
    return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
}
