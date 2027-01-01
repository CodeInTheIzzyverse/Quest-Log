import { Injectable } from '@nestjs/common';
import {
  APP_TIMEZONE,
  PomodoroSession,
  Semester,
  Subject,
  Task,
  XpTransaction,
} from '@questlog/shared';
import { StorageService } from '../storage/storage.service';
import { SettingsService } from '../settings/settings.service';
import { RpgService } from '../rpg/rpg.service';
import { ProjectsService } from '../projects/projects.service';
import {
  getBogotaDateString,
  getBogotaHour,
  getBogotaTimeString,
  getBogotaWeekday,
} from '../common/timezone.util';

@Injectable()
export class DashboardService {
  constructor(
    private readonly storage: StorageService,
    private readonly settingsService: SettingsService,
    private readonly rpgService: RpgService,
    private readonly projectsService: ProjectsService,
  ) {}

  async getSummary() {
    const [settings, rpg, tasks, sessions, subjects, semesters, projects] =
      await Promise.all([
        this.settingsService.getSettings(),
        this.rpgService.getProfile(),
        this.storage.readEntity<Task[]>('tasks'),
        this.storage.readEntity<PomodoroSession[]>('pomodoro-sessions'),
        this.storage.readEntity<Subject[]>('subjects'),
        this.storage.readEntity<Semester[]>('semesters'),
        this.projectsService.findAll(),
      ]);

    const today = getBogotaDateString();
    const nowTime = getBogotaTimeString();
    const todayWeekday = getBogotaWeekday();
    const hour = getBogotaHour();

    const greeting =
      hour < 12
        ? 'Buenos días'
        : hour < 19
          ? 'Buenas tardes'
          : 'Buenas noches';

    // Today's Pomodoros
    const todayFocusSessions = sessions.filter(
      (s) =>
        s.type === 'focus' &&
        s.status === 'completed' &&
        getBogotaDateString(new Date(s.startedAt)) === today,
    );
    const todayFocusSeconds = todayFocusSessions.reduce(
      (acc, s) => acc + (s.actualDurationSeconds || 0),
      0,
    );

    // Today's classes & next class
    const todayClasses = subjects
      .filter((s) => s.enrollmentStatus !== 'withdrawn')
      .flatMap((subject) =>
        subject.schedules
          .filter((slot) => slot.weekday === todayWeekday)
          .map((slot) => ({
            subjectId: subject.id,
            subjectName: subject.name,
            courseCode: subject.courseCode,
            color: subject.color,
            startTime: slot.startTime,
            endTime: slot.endTime,
            location: slot.location || subject.location || '',
            modality: slot.modality,
            meetingUrl: slot.meetingUrl || subject.meetingUrl || '',
          })),
      )
      .sort((a, b) => a.startTime.localeCompare(b.startTime));

    const nextClass =
      todayClasses.find((c) => c.endTime > nowTime) ?? null;

    // Pending & overdue tasks
    const openTasks = tasks.filter(
      (t) => t.status !== 'completed' && t.status !== 'cancelled',
    );
    const overdueTasks = openTasks.filter(
      (t) => t.dueDate && t.dueDate.slice(0, 10) < today,
    );
    const upcomingDeadlines = openTasks
      .filter((t) => t.dueDate && t.dueDate.slice(0, 10) >= today)
      .sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || ''))
      .slice(0, 8);

    // Upcoming academic events
    const upcomingAcademicEvents = semesters
      .flatMap((sem) =>
        sem.academicEvents.map((ev) => ({
          ...ev,
          semesterName: sem.name,
        })),
      )
      .filter((ev) => (ev.endDate || ev.startDate) >= today)
      .sort((a, b) => a.startDate.localeCompare(b.startDate))
      .slice(0, 6);

    const activeProjects = projects.filter(
      (p) => p.status === 'in_progress' || p.status === 'planning',
    );

    return {
      greeting: `${greeting}, ${settings.userName || 'Aventurero'}`,
      timezone: APP_TIMEZONE,
      todayDate: today,
      currentTime: nowTime,
      rpg,
      pomodoroToday: {
        completedSessions: todayFocusSessions.length,
        totalFocusMinutes: Math.round(todayFocusSeconds / 60),
        goalMinutes: settings.rpg.dailyFocusGoalMinutes,
      },
      todayClasses,
      nextClass,
      pendingTasksCount: openTasks.length,
      pendingTasks: openTasks.slice(0, 8),
      overdueTasks,
      upcomingDeadlines,
      activeProjects,
      upcomingAcademicEvents,
      dailyQuests: rpg.dailyQuests,
    };
  }

  async getStats() {
    const [tasks, sessions, subjects, projects, xpTransactions] =
      await Promise.all([
        this.storage.readEntity<Task[]>('tasks'),
        this.storage.readEntity<PomodoroSession[]>('pomodoro-sessions'),
        this.storage.readEntity<Subject[]>('subjects'),
        this.projectsService.findAll(),
        this.storage.readEntity<XpTransaction[]>('xp-transactions'),
      ]);

    // Last 7 days focus minutes & XP
    const last7Days: { date: string; focusMinutes: number; xpEarned: number; pomodoros: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const dateStr = getBogotaDateString(d);
      const daySessions = sessions.filter(
        (s) =>
          s.type === 'focus' &&
          s.status === 'completed' &&
          getBogotaDateString(new Date(s.startedAt)) === dateStr,
      );
      const focusMinutes = Math.round(
        daySessions.reduce((acc, s) => acc + (s.actualDurationSeconds || 0), 0) / 60,
      );
      const dayXp = xpTransactions
        .filter((tx) => getBogotaDateString(new Date(tx.createdAt)) === dateStr)
        .reduce((acc, tx) => acc + tx.xpAmount, 0);

      last7Days.push({
        date: dateStr,
        focusMinutes,
        xpEarned: dayXp,
        pomodoros: daySessions.length,
      });
    }

    // Tasks by status
    const statusLabels: Record<string, string> = {
      backlog: 'Backlog',
      todo: 'Por hacer',
      in_progress: 'En progreso',
      on_hold: 'En espera',
      completed: 'Completadas',
      cancelled: 'Canceladas',
    };
    const tasksByStatus = Object.entries(statusLabels).map(([key, name]) => ({
      status: key,
      name,
      count: tasks.filter((t) => t.status === key).length,
    }));

    // Focus distribution by subject
    const subjectMap = new Map(subjects.map((s) => [s.id, s]));
    const focusBySubjectMap = new Map<string, { name: string; color: string; minutes: number }>();
    for (const s of sessions) {
      if (s.type !== 'focus' || s.status !== 'completed') continue;
      const subj = s.subjectId ? subjectMap.get(s.subjectId) : null;
      const key = subj ? subj.id : 'unassigned';
      const current = focusBySubjectMap.get(key) || {
        name: subj ? subj.name : 'General / Sin materia',
        color: subj ? subj.color : '#a855f7',
        minutes: 0,
      };
      current.minutes += Math.max(1, Math.round(s.actualDurationSeconds / 60));
      focusBySubjectMap.set(key, current);
    }

    // Project progress overview
    const projectOverview = projects.map((p) => ({
      id: p.id,
      name: p.name,
      progress: p.computedProgress,
      focusMinutes: Math.round(p.totalFocusSeconds / 60),
      status: p.status,
    }));

    return {
      last7Days,
      tasksByStatus,
      focusBySubject: Array.from(focusBySubjectMap.values()),
      projectOverview,
      totals: {
        totalTasks: tasks.length,
        completedTasks: tasks.filter((t) => t.status === 'completed').length,
        totalPomodoros: sessions.filter(
          (s) => s.type === 'focus' && s.status === 'completed',
        ).length,
        totalFocusMinutes: Math.round(
          sessions
            .filter((s) => s.type === 'focus' && s.status === 'completed')
            .reduce((acc, s) => acc + (s.actualDurationSeconds || 0), 0) / 60,
        ),
        totalXp: xpTransactions.reduce((acc, tx) => acc + tx.xpAmount, 0),
      },
    };
  }
}
