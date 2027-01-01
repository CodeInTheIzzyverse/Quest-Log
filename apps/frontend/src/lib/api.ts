import type {
  AcademicCalendarEvent,
  AppSettings,
  Attachment,
  AttachmentEntityType,
  BackupMetadata,
  CalendarEvent,
  CalendarFeedItem,
  MigrationResult,
  PathValidationResult,
  PomodoroActiveState,
  PomodoroSession,
  PomodoroSessionType,
  Project,
  ProjectDeliverable,
  ProjectDocument,
  ProjectRepository,
  Reminder,
  RpgProfileResponse,
  Semester,
  StorageStatsResponse,
  StorageStatusResponse,
  Subject,
  Task,
  XpTransaction,
} from '@questlog/shared';

const BASE = '/api';
const DIRECT_BACKEND = 'http://127.0.0.1:3001/api';

async function request<T>(
  url: string,
  init?: RequestInit,
  useDirectBackend = false,
): Promise<T> {
  const prefix = useDirectBackend ? DIRECT_BACKEND : BASE;
  const res = await fetch(`${prefix}${url}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
    cache: 'no-store',
  });

  if (!res.ok) {
    let msg = `Error HTTP ${res.status}`;
    try {
      const errBody = await res.json();
      if (errBody?.message) {
        msg = Array.isArray(errBody.message)
          ? errBody.message.join(', ')
          : String(errBody.message);
      }
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export interface EnrichedProject extends Project {
  computedProgress: number;
  linkedTaskCount: number;
  completedTaskCount: number;
  totalFocusSeconds: number;
}

export const api = {
  // Storage & System
  getStorageStatus: () => request<StorageStatusResponse>('/storage/status'),
  retryStorage: () => request<StorageStatusResponse>('/storage/retry', { method: 'POST' }),
  validatePath: (path: string) =>
    request<PathValidationResult>('/storage/validate-path', {
      method: 'POST',
      body: JSON.stringify({ path }),
    }),
  initializeStorage: (path: string, useExistingIfFound = true) =>
    request<StorageStatusResponse>('/storage/initialize', {
      method: 'POST',
      body: JSON.stringify({ path, useExistingIfFound }),
    }),
  getStorageStats: () => request<StorageStatsResponse>('/storage/stats'),
  validateIntegrity: () =>
    request<{ ok: boolean; issues: string[] }>('/storage/validate-integrity', {
      method: 'POST',
    }),
  listBackups: (dir?: string) =>
    request<BackupMetadata[]>(
      dir ? `/storage/backups?dir=${encodeURIComponent(dir)}` : '/storage/backups',
    ),
  createManualBackup: (reason?: string) =>
    request<BackupMetadata>('/storage/backups/manual', {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  restoreBackup: (backupId: string) =>
    request<{ restoredFiles: number }>('/storage/backups/restore', {
      method: 'POST',
      body: JSON.stringify({ backupId }),
    }),
  exportData: () => request<Record<string, unknown>>('/storage/export'),
  importData: (payload: Record<string, unknown>) =>
    request<{ importedEntities: number }>('/storage/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  migrateStorage: (dto: {
    targetDirectory: string;
    mode: 'copy' | 'move';
    preserveBackups?: boolean;
    confirmOverwrite?: boolean;
  }) =>
    request<MigrationResult>('/storage/migrate', {
      method: 'POST',
      body: JSON.stringify(dto),
    }),
  cleanupOldDirectory: (oldDirectory: string) =>
    request<{ removed: boolean }>('/storage/cleanup-old-directory', {
      method: 'POST',
      body: JSON.stringify({ oldDirectory }),
    }),
  resetStorage: (deleteBackups = false) =>
    request<{ reset: boolean; cleanedDirectory: string; backupsPreserved: boolean }>(
      '/storage/reset',
      {
        method: 'POST',
        body: JSON.stringify({ deleteBackups }),
      },
    ),

  // Native Windows system actions (pick-folder hits backend directly to avoid Next.js 30s proxy timeout)
  pickFolder: (initialPath?: string) =>
    request<{ selectedPath: string | null; cancelled?: boolean }>(
      '/system/pick-folder',
      {
        method: 'POST',
        body: JSON.stringify({ initialPath }),
      },
      true,
    ),
  openExplorer: (path: string) =>
    request<{ opened: boolean }>('/system/open-explorer', {
      method: 'POST',
      body: JSON.stringify({ path }),
    }),
  openDataDir: () => request<{ opened: boolean }>('/system/open-data-dir', { method: 'POST' }),
  openBackupDir: () => request<{ opened: boolean }>('/system/open-backup-dir', { method: 'POST' }),
  openFile: (path: string) =>
    request<{ opened: boolean }>('/system/open-file', {
      method: 'POST',
      body: JSON.stringify({ path }),
    }),
  revealFile: (path: string) =>
    request<{ revealed: boolean }>('/system/reveal-file', {
      method: 'POST',
      body: JSON.stringify({ path }),
    }),

  // Attachments
  getAttachments: (entityType?: AttachmentEntityType, entityId?: string) => {
    const qs = new URLSearchParams();
    if (entityType) qs.set('entityType', entityType);
    if (entityId) qs.set('entityId', entityId);
    const q = qs.toString();
    return request<Attachment[]>(q ? `/attachments?${q}` : '/attachments');
  },
  uploadAttachment: async (
    entityType: AttachmentEntityType,
    entityId: string,
    file: File,
  ): Promise<Attachment> => {
    const formData = new FormData();
    formData.append('entityType', entityType);
    formData.append('entityId', entityId);
    formData.append('file', file);
    const res = await fetch(`${DIRECT_BACKEND}/attachments`, {
      method: 'POST',
      body: formData,
    });
    if (!res.ok) {
      let msg = `Error HTTP ${res.status}`;
      try {
        const body = await res.json();
        if (body?.message) msg = String(body.message);
      } catch {
        // ignore
      }
      throw new Error(msg);
    }
    return res.json() as Promise<Attachment>;
  },
  getAttachmentDownloadUrl: (id: string) => `${DIRECT_BACKEND}/attachments/${id}/download`,
  openAttachment: (id: string) =>
    request<{ opened: boolean }>(`/attachments/${id}/open`, { method: 'POST' }),
  deleteAttachment: (id: string) =>
    request<{ deleted: boolean }>(`/attachments/${id}`, { method: 'DELETE' }),

  // Settings
  getSettings: () => request<AppSettings>('/settings'),
  updateSettings: (patch: Partial<AppSettings>) =>
    request<AppSettings>('/settings', {
      method: 'PATCH',
      body: JSON.stringify(patch),
    }),

  // Dashboard & Stats
  getDashboardSummary: () => request<any>('/dashboard/summary'),
  getDashboardStats: () => request<any>('/dashboard/stats'),

  // Semesters
  getSemesters: () =>
    request<(Semester & { totalCredits: number; subjectCount: number })[]>('/semesters'),
  createSemester: (dto: Partial<Semester>) =>
    request<Semester>('/semesters', { method: 'POST', body: JSON.stringify(dto) }),
  updateSemester: (id: string, dto: Partial<Semester>) =>
    request<Semester>(`/semesters/${id}`, { method: 'PATCH', body: JSON.stringify(dto) }),
  deleteSemester: (id: string) =>
    request<{ deleted: boolean }>(`/semesters/${id}`, { method: 'DELETE' }),
  addAcademicEvent: (semesterId: string, dto: Partial<AcademicCalendarEvent>) =>
    request<AcademicCalendarEvent>(`/semesters/${semesterId}/events`, {
      method: 'POST',
      body: JSON.stringify(dto),
    }),
  deleteAcademicEvent: (semesterId: string, eventId: string) =>
    request<{ deleted: boolean }>(`/semesters/${semesterId}/events/${eventId}`, {
      method: 'DELETE',
    }),

  // Subjects
  getSubjects: (semesterId?: string) =>
    request<Subject[]>(semesterId ? `/subjects?semesterId=${semesterId}` : '/subjects'),
  createSubject: (dto: Partial<Subject>) =>
    request<Subject>('/subjects', { method: 'POST', body: JSON.stringify(dto) }),
  updateSubject: (id: string, dto: Partial<Subject>) =>
    request<Subject>(`/subjects/${id}`, { method: 'PATCH', body: JSON.stringify(dto) }),
  deleteSubject: (id: string) =>
    request<{ deleted: boolean }>(`/subjects/${id}`, { method: 'DELETE' }),

  // Tasks
  getTasks: (params?: { subjectId?: string; projectId?: string; status?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.subjectId) qs.set('subjectId', params.subjectId);
    if (params?.projectId) qs.set('projectId', params.projectId);
    if (params?.status) qs.set('status', params.status);
    if (params?.search) qs.set('search', params.search);
    const q = qs.toString();
    return request<Task[]>(q ? `/tasks?${q}` : '/tasks');
  },
  createTask: (dto: Partial<Task>) =>
    request<Task>('/tasks', { method: 'POST', body: JSON.stringify(dto) }),
  updateTask: (id: string, dto: Partial<Task>) =>
    request<{ task: Task; rpgOutcome?: any }>(`/tasks/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(dto),
    }),
  deleteTask: (id: string) =>
    request<{ deletedIds: string[] }>(`/tasks/${id}`, { method: 'DELETE' }),

  // Pomodoro
  getPomodoroActive: () => request<PomodoroActiveState>('/pomodoro/active'),
  getPomodoroHistory: () => request<PomodoroSession[]>('/pomodoro/history'),
  startPomodoro: (dto: {
    type?: PomodoroSessionType;
    plannedDurationSeconds?: number;
    taskId?: string | null;
    projectId?: string | null;
    subjectId?: string | null;
    notes?: string;
  }) => request<PomodoroSession>('/pomodoro/start', { method: 'POST', body: JSON.stringify(dto) }),
  pausePomodoro: (id: string) =>
    request<PomodoroSession>(`/pomodoro/${id}/pause`, { method: 'POST' }),
  resumePomodoro: (id: string) =>
    request<PomodoroSession>(`/pomodoro/${id}/resume`, { method: 'POST' }),
  completePomodoro: (id: string, manual = false) =>
    request<{ session: PomodoroSession; rpgOutcome?: any }>(`/pomodoro/${id}/complete`, {
      method: 'POST',
      body: JSON.stringify({ manual }),
    }),
  skipPomodoro: (id: string) =>
    request<PomodoroSession>(`/pomodoro/${id}/skip`, { method: 'POST' }),
  cancelPomodoro: (id: string) =>
    request<PomodoroSession>(`/pomodoro/${id}/cancel`, { method: 'POST' }),

  // Calendar
  getCalendarEvents: () => request<CalendarEvent[]>('/calendar/events'),
  getCalendarFeed: (params: {
    start: string;
    end: string;
    subjectId?: string;
    projectId?: string;
  }) => {
    const qs = new URLSearchParams({ start: params.start, end: params.end });
    if (params.subjectId) qs.set('subjectId', params.subjectId);
    if (params.projectId) qs.set('projectId', params.projectId);
    return request<CalendarFeedItem[]>(`/calendar/feed?${qs.toString()}`);
  },
  createCalendarEvent: (dto: Partial<CalendarEvent>) =>
    request<CalendarEvent>('/calendar/events', { method: 'POST', body: JSON.stringify(dto) }),
  updateCalendarEvent: (id: string, dto: Partial<CalendarEvent>) =>
    request<CalendarEvent>(`/calendar/events/${id}`, { method: 'PATCH', body: JSON.stringify(dto) }),
  deleteCalendarEvent: (id: string) =>
    request<{ deleted: boolean }>(`/calendar/events/${id}`, { method: 'DELETE' }),

  // Projects (Simplified: Deliverables, Linked Tasks, Documents, Repositories)
  getProjects: () => request<EnrichedProject[]>('/projects'),
  getProject: (id: string) => request<EnrichedProject>(`/projects/${id}`),
  createProject: (dto: Partial<Project>) =>
    request<Project>('/projects', { method: 'POST', body: JSON.stringify(dto) }),
  updateProject: (id: string, dto: Partial<Project>) =>
    request<{ project: Project; rpgOutcome?: any }>(`/projects/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(dto),
    }),
  deleteProject: (id: string) =>
    request<{ deleted: boolean }>(`/projects/${id}`, { method: 'DELETE' }),
  addDeliverable: (projectId: string, dto: Partial<ProjectDeliverable>) =>
    request<{ deliverable: ProjectDeliverable; rpgOutcome?: any }>(
      `/projects/${projectId}/deliverables`,
      {
        method: 'POST',
        body: JSON.stringify(dto),
      },
    ),
  updateDeliverable: (
    projectId: string,
    delivId: string,
    dto: Partial<ProjectDeliverable>,
  ) =>
    request<{ deliverable: ProjectDeliverable; rpgOutcome?: any }>(
      `/projects/${projectId}/deliverables/${delivId}`,
      {
        method: 'PATCH',
        body: JSON.stringify(dto),
      },
    ),
  deleteDeliverable: (projectId: string, delivId: string) =>
    request<{ deleted: boolean; rpgOutcome?: any }>(
      `/projects/${projectId}/deliverables/${delivId}`,
      {
        method: 'DELETE',
      },
    ),
  addDocument: (projectId: string, dto: Partial<ProjectDocument>) =>
    request<ProjectDocument>(`/projects/${projectId}/documents`, {
      method: 'POST',
      body: JSON.stringify(dto),
    }),
  updateDocument: (projectId: string, docId: string, dto: Partial<ProjectDocument>) =>
    request<ProjectDocument>(`/projects/${projectId}/documents/${docId}`, {
      method: 'PATCH',
      body: JSON.stringify(dto),
    }),
  deleteDocument: (projectId: string, docId: string) =>
    request<{ deleted: boolean }>(`/projects/${projectId}/documents/${docId}`, {
      method: 'DELETE',
    }),
  addRepository: (projectId: string, dto: Partial<ProjectRepository>) =>
    request<ProjectRepository>(`/projects/${projectId}/repositories`, {
      method: 'POST',
      body: JSON.stringify(dto),
    }),
  deleteRepository: (projectId: string, repoId: string) =>
    request<{ deleted: boolean }>(`/projects/${projectId}/repositories/${repoId}`, {
      method: 'DELETE',
    }),

  // RPG
  getRpgProfile: () => request<RpgProfileResponse>('/rpg/profile'),
  getXpTransactions: () => request<XpTransaction[]>('/rpg/transactions'),
  claimQuest: (questId: string) =>
    request<any>(`/rpg/quests/${questId}/claim`, { method: 'POST' }),

  // Reminders
  getReminders: () => request<Reminder[]>('/reminders'),
  getDueReminders: () => request<Reminder[]>('/reminders/due'),
  createReminder: (dto: Partial<Reminder>) =>
    request<Reminder>('/reminders', { method: 'POST', body: JSON.stringify(dto) }),
  updateReminder: (id: string, dto: Partial<Reminder>) =>
    request<Reminder>(`/reminders/${id}`, { method: 'PATCH', body: JSON.stringify(dto) }),
  deleteReminder: (id: string) =>
    request<{ deleted: boolean }>(`/reminders/${id}`, { method: 'DELETE' }),
};
