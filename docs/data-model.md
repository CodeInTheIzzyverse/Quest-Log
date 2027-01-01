# Modelo de Datos y Persistencia JSON — QuestLog

## 1. Separación de Configuración y Datos

| Tipo | Ubicación | Contenido |
| --- | --- | --- |
| **Configuración de app** | `%LOCALAPPDATA%\QuestLog\questlog.config.json` | `dataDirectory`, `configSchemaVersion`, `lastSuccessfulStartup`, `installedAt`, `appVersion` |
| **Base de datos de usuario** | `<dataDirectory>\database\*.json` | Todas las entidades de dominio generadas por el usuario |
| **Manifiesto** | `<dataDirectory>\manifest.json` | `schemaVersion`, `appVersion`, `createdAt`, `updatedAt`, `lastBackupAt`, `dataDirectory`, `integrityCheckVersion` |

## 2. Entidades y Archivos JSON

Todas las entidades principales usan identificadores **UUID v4** (`crypto.randomUUID()`).

### `database/semesters.json` (`Semester[]`)
- `id`, `name`, `academicYear`, `academicPeriod`, `startDate`, `endDate`, `status` (`upcoming | active | completed`), `academicEvents: AcademicCalendarEvent[]`, `notes`, `createdAt`, `updatedAt`.

### `database/subjects.json` (`Subject[]`)
- `id`, `semesterId` → `Semester.id`, `name`, `courseCode`, `credits`, `professor`, `professorEmail`, `meetingUrl`, `description`, `location`, `notes`, `color`, `schedules: WeeklyScheduleSlot[]`, `enrollmentStatus` (`planned | enrolled | added_adjustments | completed | withdrawn`).

### `database/tasks.json` (`Task[]`) — Fuente Única de Verdad
- `id`, `title`, `description`, `status` (`backlog | todo | in_progress | on_hold | completed | cancelled`), `priority` (`low | medium | high | urgent`), `dueDate`, `tags[]`, `subjectId?` → `Subject.id`, `projectId?` → `Project.id`, `parentTaskId?` → `Task.id` (anidación ilimitada), `estimatedMinutes?`, `accumulatedFocusSeconds`, `progress` (`0..100`), `manualProgressOverride`, `order`, `createdAt`, `updatedAt`, `completedAt?`.

### `database/pomodoro-sessions.json` (`PomodoroSession[]`)
- `id`, `type` (`focus | short_break | long_break`), `status` (`running | paused | completed | cancelled | skipped`), `plannedDurationSeconds`, `actualDurationSeconds`, `startedAt`, `pausedAt?`, `accumulatedPausedMs`, `endedAt?`, `taskId?` → `Task.id`, `projectId?` → `Project.id`, `subjectId?` → `Subject.id`, `notes?`.

### `database/calendar-events.json` (`CalendarEvent[]`)
- Solo almacena eventos personalizados o recurrentes creados en el calendario. Las clases, tareas, eventos académicos, entregables y recordatorios se proyectan dinámicamente en `GET /api/calendar/feed` sin duplicarse.

### `database/projects.json` (`Project[]`)
- `id`, `name`, `description`, `subjectId?`, `startDate?`, `dueDate?`, `status`, `priority`, `teamMembers[]`, `supervisor`, `tags[]`, `progress`, `manualProgressOverride`, `notes`, `documents: ProjectDocument[]`, `repositories: ProjectRepository[]`, `deliverables: ProjectDeliverable[]`, `activityLog: ProjectActivityEntry[]`.

### `database/attachments.json` (`Attachment[]`)
- `id`, `entityType` (`task | project | deliverable`), `entityId`, `originalName`, `storedName`, `mimeType`, `sizeBytes`, `sha256`, `createdAt`. Los archivos binarios se guardan físicamente en `<dataDirectory>/attachments/`.

### `database/achievements.json` (`RpgDataFile`)
- `characterName`, `totalXp`, `coins`, `currentStreak`, `longestStreak`, `lastActiveDate`, `achievements: Achievement[]`, `dailyQuests: DailyQuest[]`, `weeklyChallenges: WeeklyChallenge[]`.

### `database/xp-transactions.json` (`XpTransaction[]`) — Libro Mayor Inmutable
- `id`, `eventRef` (**clave única anti-duplicados**, ej. `task:<uuid>:complete`, `pomodoro:<uuid>:complete`), `eventType`, `xpAmount`, `coinsAmount`, `description`, `entityId?`, `createdAt`.

### `database/reminders.json` (`Reminder[]`)
- `id`, `title`, `description`, `scheduledAt`, `advanceMinutes`, `repeat`, `sound`, `volume`, `category`, `priority`, `dismissed`, `completed`, `lastTriggeredAt?`.

### `database/settings.json` (`AppSettings`)
- `userName`, `theme` (`arcane | forest | mystic | cyber`), `accentColor`, `density`, `animationsEnabled`, `soundsEnabled`, `soundVolume`, `browserNotificationsEnabled`, `pomodoro`, `rpg`, `dashboardWidgets[]`.

## 3. Estrategia de Migración de Esquema

Al iniciar, `StorageService` compara `manifest.schemaVersion` con `DATA_SCHEMA_VERSION`. Si el directorio tiene una versión anterior, se crea automáticamente un respaldo en `backups/automatic/pre-migration-v<N>` antes de actualizar los archivos y el manifiesto.
