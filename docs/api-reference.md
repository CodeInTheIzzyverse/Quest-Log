# Referencia de la API REST — QuestLog

**URL Base:** `http://127.0.0.1:3001/api` (accedida desde el frontend vía proxy `/api/*`)
**Formato:** `application/json`

## Respuestas de Error Estándar

```json
{
  "statusCode": 400,
  "code": "BAD_REQUEST",
  "message": "Descripción legible del error",
  "timestamp": "2027-01-01T18:00:00.000Z",
  "path": "/api/..."
}
```

Si el almacenamiento no está listo (`UNCONFIGURED`, `MISSING_DIRECTORY`, `CORRUPTED`), los endpoints de dominio retornan `503 Service Unavailable` con `code: "STORAGE_<STATE>"`.

---

## 1. Salud y Sistema (`/api/health`, `/api/system`)

| Método | Ruta | Descripción |
| --- | --- | --- |
| `GET` | `/api/health` | Estado del servidor, versión, zona horaria y estado del almacenamiento. |
| `POST` | `/api/system/pick-folder` | Abre el selector nativo de carpetas de Windows (`{ initialPath? }` → `{ selectedPath }`). |
| `POST` | `/api/system/open-explorer` | Abre una carpeta local validada en el Explorador de Windows (`{ path }`). |
| `POST` | `/api/system/open-data-dir` | Abre el directorio de datos activo en el Explorador de Windows. |
| `POST` | `/api/system/open-backup-dir` | Abre la carpeta de respaldos en el Explorador de Windows. |
| `POST` | `/api/system/open-file` | Abre un documento local con su app predeterminada en Windows (bloquea binarios/scripts). |
| `POST` | `/api/system/reveal-file` | Selecciona y muestra un archivo local en el Explorador de Windows (`explorer /select`). |

## 2. Almacenamiento, Respaldos y Migración (`/api/storage`)

| Método | Ruta | Descripción |
| --- | --- | --- |
| `GET` | `/api/storage/status` | Retorna `{ state, configPath, configuredDirectory, manifest, error? }`. |
| `POST` | `/api/storage/retry` | Reintenta detectar y montar el directorio configurado. |
| `POST` | `/api/storage/validate-path` | Valida existencia, permisos de escritura, espacio libre y si contiene datos previos (`{ path }`). |
| `POST` | `/api/storage/initialize` | Inicializa o conecta un directorio de datos y escribe `questlog.config.json`. |
| `GET` | `/api/storage/stats` | Uso en disco, conteo por entidad, último respaldo e integridad. |
| `POST` | `/api/storage/validate-integrity` | Verifica JSON válido y estructura de todos los archivos y `manifest.json`. |
| `GET` | `/api/storage/backups` | Lista respaldos manuales y automáticos. |
| `POST` | `/api/storage/backups/manual` | Crea un respaldo manual completo (`{ reason? }`). |
| `POST` | `/api/storage/backups/restore` | Restaura un respaldo por `backupId` (crea respaldo previo automático). |
| `GET` | `/api/storage/export` | Exporta todo el dataset en un paquete JSON descargable. |
| `POST` | `/api/storage/import` | Valida e importa un paquete JSON (crea respaldo previo automático). |
| `POST` | `/api/storage/migrate` | Migra el directorio (`{ targetDirectory, mode: 'copy'|'move', preserveBackups?, confirmOverwrite? }`) con verificación SHA-256. |
| `POST` | `/api/storage/cleanup-old-directory` | Elimina manualmente una carpeta anterior tras confirmación explícita del usuario. |
| `POST` | `/api/storage/reset` | Elimina únicamente los archivos propios de QuestLog y borra `questlog.config.json` para reiniciar desde cero (`{ deleteBackups? }`). |

## 3. Semestres y Calendario Académico (`/api/semesters`)

| Método | Ruta | Descripción |
| --- | --- | --- |
| `GET` | `/api/semesters` | Lista semestres con `totalCredits` y `subjectCount` calculados. |
| `GET` | `/api/semesters/:id` | Obtiene un semestre por UUID. |
| `POST` | `/api/semesters` | Crea un semestre. |
| `PATCH` | `/api/semesters/:id` | Actualiza un semestre. |
| `DELETE` | `/api/semesters/:id` | Elimina un semestre. |
| `POST` | `/api/semesters/:id/events` | Agrega un evento al calendario académico del semestre. |
| `PATCH` | `/api/semesters/:id/events/:eventId` | Edita un evento académico. |
| `DELETE` | `/api/semesters/:id/events/:eventId` | Elimina un evento académico. |

## 4. Materias (`/api/subjects`)

| Método | Ruta | Descripción |
| --- | --- | --- |
| `GET` | `/api/subjects?semesterId=` | Lista materias (opcionalmente filtradas por semestre). |
| `GET` | `/api/subjects/:id` | Obtiene una materia. |
| `POST` | `/api/subjects` | Crea una materia con sus franjas semanales `schedules[]`. |
| `PATCH` | `/api/subjects/:id` | Actualiza una materia y sus horarios. |
| `DELETE` | `/api/subjects/:id` | Elimina una materia. |

## 5. Tareas Globales (`/api/tasks`)

| Método | Ruta | Descripción |
| --- | --- | --- |
| `GET` | `/api/tasks?subjectId=&projectId=&status=&search=` | Lista tareas filtradas. |
| `GET` | `/api/tasks/:id` | Obtiene una tarea. |
| `POST` | `/api/tasks` | Crea tarea raíz o subtarea (`parentTaskId`) con herencia de materia/proyecto y recálculo de ancestros. |
| `PATCH` | `/api/tasks/:id` | Actualiza tarea, recalcula progreso de ancestros y otorga XP idempotente al completar. |
| `DELETE` | `/api/tasks/:id` | Elimina tarea y todos sus descendientes. |

## 6. Pomodoro (`/api/pomodoro`)

| Método | Ruta | Descripción |
| --- | --- | --- |
| `GET` | `/api/pomodoro/active` | Sesión activa persistida + contador de enfoques + hora del servidor. |
| `GET` | `/api/pomodoro/history?limit=` | Historial de sesiones finalizadas/canceladas/saltadas. |
| `POST` | `/api/pomodoro/start` | Inicia una sesión (`focus`, `short_break`, `long_break`). |
| `POST` | `/api/pomodoro/:id/pause` | Pausa la sesión registrando `pausedAt`. |
| `POST` | `/api/pomodoro/:id/resume` | Reanuda acumulando `accumulatedPausedMs`. |
| `POST` | `/api/pomodoro/:id/complete` | Completa la sesión, acumula tiempo en la tarea vinculada y otorga XP. |
| `POST` | `/api/pomodoro/:id/skip` | Salta la sesión sin otorgar XP. |
| `POST` | `/api/pomodoro/:id/cancel` | Cancela la sesión sin otorgar XP. |

## 7. Calendario (`/api/calendar`)

| Método | Ruta | Descripción |
| --- | --- | --- |
| `GET` | `/api/calendar/feed?start=&end=&subjectId=&projectId=` | Feed unificado derivando eventos propios, clases recurrentes, tareas, eventos académicos, entregables y recordatorios. |
| `GET` | `/api/calendar/events` | Lista eventos personalizados almacenados. |
| `POST` | `/api/calendar/events` | Crea un evento personalizado o recurrente. |
| `PATCH` | `/api/calendar/events/:id` | Actualiza un evento personalizado. |
| `DELETE` | `/api/calendar/events/:id` | Elimina un evento personalizado. |

## 8. Proyectos (`/api/projects`)

| Método | Ruta | Descripción |
| --- | --- | --- |
| `GET` | `/api/projects` | Lista proyectos enriquecidos (`computedProgress`, conteo de tareas, `totalFocusSeconds`). |
| `GET` | `/api/projects/:id` | Detalle completo de un proyecto. |
| `POST` | `/api/projects` | Crea un proyecto. |
| `PATCH` | `/api/projects/:id` | Actualiza un proyecto (otorga XP al marcar como `completed`). |
| `DELETE` | `/api/projects/:id` | Elimina un proyecto. |
| `POST/PATCH/DELETE` | `/api/projects/:id/deliverables[/:deliverableId]` | Gestión de entregables con recálculo automático de progreso y XP. |
| `POST/PATCH/DELETE` | `/api/projects/:id/documents[/:docId]` | Gestión y edición de metadatos de documentos locales/externos. |
| `POST/DELETE` | `/api/projects/:id/repositories[/:repoId]` | Gestión de repositorios y rutas locales. |

## 8b. Adjuntos (`/api/attachments`)

| Método | Ruta | Descripción |
| --- | --- | --- |
| `GET` | `/api/attachments?entityType=&entityId=` | Lista adjuntos vinculados a tareas, proyectos o entregables. |
| `POST` | `/api/attachments` | Sube un archivo multipart a `<dataDirectory>/attachments/` y calcula SHA-256. |
| `GET` | `/api/attachments/:id/download` | Descarga el archivo verificando su integridad SHA-256. |
| `POST` | `/api/attachments/:id/open` | Abre el adjunto con su aplicación predeterminada en Windows. |
| `DELETE` | `/api/attachments/:id` | Elimina el archivo físico y su registro de metadatos. |

## 9. RPG, Recordatorios, Dashboard y Configuración

- `GET /api/rpg/profile`, `GET /api/rpg/transactions`, `POST /api/rpg/quests/:id/claim`
- `GET /api/reminders`, `GET /api/reminders/due`, `POST /api/reminders`, `PATCH /api/reminders/:id`, `DELETE /api/reminders/:id`
- `GET /api/dashboard/summary`, `GET /api/dashboard/stats`
- `GET /api/settings`, `PATCH /api/settings`
