// ============================================================================
// QuestLog Shared Domain Types & Enums
// Single Source of Truth for Frontend & Backend
// ============================================================================

export const APP_VERSION = '1.1.0';
export const DATA_SCHEMA_VERSION = 2;
export const CONFIG_SCHEMA_VERSION = 1;
export const APP_TIMEZONE = 'America/Bogota';

// --- Storage & Config ---

export type StorageState =
  | 'UNCONFIGURED'
  | 'READY'
  | 'MISSING_DIRECTORY'
  | 'CORRUPTED';

export interface AppConfigFile {
  dataDirectory: string;
  configSchemaVersion: number;
  lastSuccessfulStartup: string;
  installedAt: string;
  appVersion: string;
}

export interface DataManifest {
  schemaVersion: number;
  appVersion: string;
  createdAt: string;
  updatedAt: string;
  lastBackupAt: string | null;
  dataDirectory: string;
  integrityCheckVersion: number;
}

export interface PathValidationResult {
  valid: boolean;
  resolvedPath: string;
  exists: boolean;
  canCreate: boolean;
  writable: boolean;
  hasExistingQuestLogData: boolean;
  freeSpaceBytes: number | null;
  error?: string;
}

export interface StorageStatusResponse {
  state: StorageState;
  configPath: string;
  configuredDirectory: string | null;
  manifest: DataManifest | null;
  error?: string;
}

export interface StorageStatsResponse {
  dataDirectory: string;
  backupDirectory: string;
  totalSizeBytes: number;
  entityCounts: Record<string, number>;
  lastBackupAt: string | null;
  backupCount: number;
  integrityOk: boolean;
  integrityIssues: string[];
  manifest: DataManifest | null;
}

export interface BackupMetadata {
  id: string;
  type: 'automatic' | 'manual';
  createdAt: string;
  path: string;
  sizeBytes: number;
  reason?: string;
  fileCount: number;
}

export interface MigrationResult {
  success: boolean;
  mode: 'copy' | 'move';
  sourceDirectory: string;
  targetDirectory: string;
  verifiedFiles: number;
  backupCreatedAt: string;
  originalPreserved: boolean;
  error?: string;
}

// --- Attachments ---

export type AttachmentEntityType = 'task' | 'project' | 'deliverable';

export interface Attachment {
  id: string;
  entityType: AttachmentEntityType;
  entityId: string;
  originalName: string;
  storedName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  createdAt: string;
}

// --- Academic: Semesters & Subjects ---

export type SemesterStatus = 'upcoming' | 'active' | 'completed';

export type AcademicEventCategory =
  | 'course_offering'
  | 'enrollment'
  | 'enrollment_adjustments'
  | 'classes_start'
  | 'evaluation_40'
  | 'classes_end'
  | 'final_exams'
  | 'makeup_exams'
  | 'semester_end'
  | 'custom';

export interface AcademicCalendarEvent {
  id: string;
  semesterId: string;
  name: string;
  startDate: string; // YYYY-MM-DD
  endDate?: string | null;
  description?: string;
  category: AcademicEventCategory;
  color: string;
  reminderEnabled?: boolean;
  reminderDaysBefore?: number;
}

export interface Semester {
  id: string;
  name: string;
  academicYear: number;
  academicPeriod: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
  status: SemesterStatus;
  academicEvents: AcademicCalendarEvent[];
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export type SubjectEnrollmentStatus =
  | 'planned'
  | 'enrolled'
  | 'added_adjustments'
  | 'completed'
  | 'withdrawn';

export type ClassModality = 'in_person' | 'online' | 'hybrid';

export interface WeeklyScheduleSlot {
  id: string;
  weekday: number; // 0 = Sunday .. 6 = Saturday
  startTime: string; // "HH:mm"
  endTime: string; // "HH:mm"
  location: string;
  modality: ClassModality;
  meetingUrl?: string;
  effectiveStartDate?: string;
  effectiveEndDate?: string;
}

export interface Subject {
  id: string;
  semesterId: string;
  name: string;
  courseCode: string;
  credits: number;
  professor: string;
  professorEmail?: string;
  meetingUrl?: string;
  description?: string;
  location?: string;
  notes?: string;
  color: string;
  schedules: WeeklyScheduleSlot[];
  enrollmentStatus: SubjectEnrollmentStatus;
  createdAt: string;
  updatedAt: string;
}

// --- Tasks (Single Source of Truth, Unlimited Nesting) ---

export type TaskStatus =
  | 'backlog'
  | 'todo'
  | 'in_progress'
  | 'on_hold'
  | 'completed'
  | 'cancelled';

export type Priority = 'low' | 'medium' | 'high' | 'urgent';

export interface Task {
  id: string;
  title: string;
  description?: string;
  createdAt: string;
  updatedAt: string;
  completedAt?: string | null;
  dueDate?: string | null;
  status: TaskStatus;
  priority: Priority;
  tags: string[];
  subjectId?: string | null;
  projectId?: string | null;
  parentTaskId?: string | null;
  estimatedMinutes?: number | null;
  accumulatedFocusSeconds: number;
  progress: number; // 0-100
  manualProgressOverride: boolean;
  order: number;
}

// --- Pomodoro ---

export type PomodoroSessionType = 'focus' | 'short_break' | 'long_break';
export type PomodoroSessionStatus =
  | 'running'
  | 'paused'
  | 'completed'
  | 'cancelled'
  | 'skipped';

export interface PomodoroSession {
  id: string;
  type: PomodoroSessionType;
  status: PomodoroSessionStatus;
  plannedDurationSeconds: number;
  actualDurationSeconds: number;
  startedAt: string;
  pausedAt?: string | null;
  accumulatedPausedMs: number;
  endedAt?: string | null;
  taskId?: string | null;
  projectId?: string | null;
  subjectId?: string | null;
  notes?: string;
}

export interface PomodoroActiveState {
  activeSession: PomodoroSession | null;
  completedFocusSinceLongBreak: number;
  serverTime: string;
}

// --- Calendar ---

export type CalendarEventCategory =
  | 'class'
  | 'task'
  | 'academic'
  | 'exam'
  | 'deliverable'
  | 'personal'
  | 'study'
  | 'reminder';

export type RecurrenceFrequency = 'none' | 'daily' | 'weekly' | 'monthly';

export interface CalendarEvent {
  id: string;
  title: string;
  description?: string;
  start: string;
  end: string;
  allDay: boolean;
  category: CalendarEventCategory;
  color: string;
  subjectId?: string | null;
  projectId?: string | null;
  recurrence: RecurrenceFrequency;
  recurrenceEndDate?: string | null;
  location?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CalendarFeedItem {
  id: string;
  sourceType:
    | 'calendar_event'
    | 'class_schedule'
    | 'task'
    | 'academic_event'
    | 'deliverable'
    | 'reminder';
  sourceId: string;
  title: string;
  description?: string;
  start: string;
  end: string;
  allDay: boolean;
  category: CalendarEventCategory;
  color: string;
  subjectId?: string | null;
  projectId?: string | null;
  location?: string;
  editable: boolean;
  metadata?: Record<string, unknown>;
}

// --- Projects (Simplified Academic & Personal Project Tracking) ---

export type ProjectStatus =
  | 'planning'
  | 'in_progress'
  | 'on_hold'
  | 'completed'
  | 'cancelled';

export type ProjectDocumentType =
  | 'proposal'
  | 'requirements'
  | 'presentation'
  | 'minutes'
  | 'report'
  | 'diagram'
  | 'other';

export interface ProjectDocument {
  id: string;
  name: string;
  type: ProjectDocumentType;
  description?: string;
  localPath?: string;
  externalUrl?: string;
  createdAt: string;
  tags: string[];
}

export interface ProjectRepository {
  id: string;
  name: string;
  url?: string;
  defaultBranch: string;
  localRootPath?: string;
  frontendPath?: string;
  backendPath?: string;
  docsPath?: string;
  otherPaths?: { label: string; path: string }[];
}

export type DeliverableStatus =
  | 'pending'
  | 'in_progress'
  | 'submitted'
  | 'approved'
  | 'late';

export interface ProjectDeliverable {
  id: string;
  name: string;
  description?: string;
  dueDate?: string | null;
  status: DeliverableStatus;
  priority: Priority;
  progress: number; // 0-100
  relatedDocumentIds: string[];
  relatedTaskIds: string[];
}

export interface ProjectActivityEntry {
  id: string;
  timestamp: string;
  message: string;
  type: 'info' | 'task' | 'deliverable' | 'document' | 'focus';
}

export interface Project {
  id: string;
  name: string;
  description?: string;
  subjectId?: string | null;
  startDate?: string | null;
  dueDate?: string | null;
  status: ProjectStatus;
  priority: Priority;
  teamMembers: string[];
  supervisor?: string;
  tags: string[];
  progress: number; // 0-100
  manualProgressOverride: boolean;
  notes?: string;
  documents: ProjectDocument[];
  repositories: ProjectRepository[];
  deliverables: ProjectDeliverable[];
  activityLog: ProjectActivityEntry[];
  createdAt: string;
  updatedAt: string;
  completedAt?: string | null;
}

// --- RPG Gamification & Pixel Avatar ---

export type AvatarClass = 'mage' | 'knight' | 'ranger' | 'alchemist';
export type AvatarAccessory = 'none' | 'crown' | 'glasses' | 'aura' | 'hood';

export interface AvatarConfig {
  avatarClass: AvatarClass;
  skinTone: string;
  hairColor: string;
  cloakColor: string;
  accentColor: string;
  accessory: AvatarAccessory;
}

export type XpEventType =
  | 'task_completed'
  | 'subtask_completed'
  | 'pomodoro_completed'
  | 'daily_goal_completed'
  | 'streak_milestone_7'
  | 'project_completed'
  | 'deliverable_completed'
  | 'achievement_unlocked'
  | 'daily_quest_completed'
  | 'weekly_challenge_completed'
  | 'xp_reversal'
  | 'manual_adjustment';

export interface XpTransaction {
  id: string;
  eventRef: string;
  entityKey?: string | null; // e.g., "task:<uuid>", "deliverable:<uuid>", "project:<uuid>"
  eventType: XpEventType;
  xpAmount: number; // positive for grants, negative for compensatory reversals
  coinsAmount: number;
  description: string;
  entityId?: string | null;
  revertsEventRef?: string | null;
  createdAt: string;
}

export interface Achievement {
  id: string;
  code: string;
  title: string;
  description: string;
  icon: string;
  xpReward: number;
  coinsReward: number;
  unlockedAt: string | null;
  category: 'tasks' | 'pomodoro' | 'streak' | 'projects' | 'academic';
}

export interface DailyQuest {
  id: string;
  date: string;
  code: string;
  title: string;
  description: string;
  target: number;
  current: number;
  xpReward: number;
  coinsReward: number;
  completed: boolean;
  claimedAt: string | null;
}

export interface WeeklyChallenge {
  id: string;
  weekKey: string;
  code: string;
  title: string;
  description: string;
  target: number;
  current: number;
  xpReward: number;
  coinsReward: number;
  completed: boolean;
  claimedAt: string | null;
}

export interface RpgDataFile {
  characterName: string;
  totalXp: number;
  coins: number;
  currentStreak: number;
  longestStreak: number;
  lastActiveDate: string | null;
  achievements: Achievement[];
  dailyQuests: DailyQuest[];
  weeklyChallenges: WeeklyChallenge[];
}

export interface RpgProfileResponse {
  characterName: string;
  level: number;
  rank: string;
  totalXp: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPercent: number;
  coins: number;
  currentStreak: number;
  longestStreak: number;
  lastActiveDate: string | null;
  achievements: Achievement[];
  dailyQuests: DailyQuest[];
  weeklyChallenges: WeeklyChallenge[];
  stats: {
    tasksCompleted: number;
    subtasksCompleted: number;
    pomodorosCompleted: number;
    totalFocusMinutes: number;
    projectsCompleted: number;
  };
}

// --- Reminders ---

export type ReminderCategory =
  | 'task'
  | 'deadline'
  | 'class'
  | 'exam'
  | 'deliverable'
  | 'pomodoro'
  | 'daily_goal'
  | 'custom';

export type SoundEffectId =
  | 'pixel-notification'
  | 'quest-completed'
  | 'level-up'
  | 'focus-started'
  | 'focus-completed'
  | 'warning'
  | 'achievement-unlocked';

export interface Reminder {
  id: string;
  title: string;
  description?: string;
  scheduledAt: string;
  advanceMinutes: number;
  repeat: RecurrenceFrequency;
  sound: SoundEffectId;
  volume: number;
  category: ReminderCategory;
  priority: Priority;
  entityType?: 'task' | 'subject' | 'project' | 'deliverable' | 'semester' | null;
  entityId?: string | null;
  dismissed: boolean;
  completed: boolean;
  lastTriggeredAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

// --- Settings ---

export type ThemeId = 'arcane' | 'forest' | 'mystic' | 'cyber';
export type UiDensity = 'compact' | 'comfortable' | 'spacious';

export interface DashboardWidgetConfig {
  id: string;
  label: string;
  visible: boolean;
  order: number;
  colSpan: 1 | 2;
}

export interface AppSettings {
  userName: string;
  avatar: AvatarConfig;
  theme: ThemeId;
  accentColor: string;
  density: UiDensity;
  animationsEnabled: boolean;
  soundsEnabled: boolean;
  soundVolume: number;
  defaultNotificationSound: SoundEffectId;
  browserNotificationsEnabled: boolean;
  pomodoro: {
    focusMinutes: number;
    shortBreakMinutes: number;
    longBreakMinutes: number;
    longBreakInterval: number;
    autoStartBreaks: boolean;
    autoStartFocus: boolean;
    focusCompleteSound: SoundEffectId;
    breakCompleteSound: SoundEffectId;
  };
  rpg: {
    taskCompletedXp: number;
    subtaskCompletedXp: number;
    pomodoroCompletedXp: number;
    dailyGoalCompletedXp: number;
    streakMilestone7Xp: number;
    projectCompletedXp: number;
    deliverableCompletedXp: number;
    dailyFocusGoalMinutes: number;
    dailyTasksGoal: number;
  };
  dashboardWidgets: DashboardWidgetConfig[];
}
