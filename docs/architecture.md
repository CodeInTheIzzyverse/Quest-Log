# Arquitectura del Sistema — QuestLog

## 1. Visión General

QuestLog adopta una arquitectura **local-first** de dos procesos locales ejecutándose sobre el adaptador de loopback (`127.0.0.1`), con un paquete compartido de contratos TypeScript (`@questlog/shared`) y una capa de persistencia física sobre archivos JSON atómicos en una carpeta seleccionada por el usuario.

```mermaid
flowchart LR
    User["Usuario (Navegador Web)"] -->|"http://127.0.0.1:3000"| FE["Next.js App Router\n(@questlog/frontend)"]
    FE -->|"Proxy /api/* → 127.0.0.1:3001"| BE["NestJS REST API\n(@questlog/backend)"]
    BE --> CFG["ConfigService\n(%LOCALAPPDATA%/QuestLog/questlog.config.json)"]
    BE --> ST["StorageService\n(Cola serializada + Escritura atómica)"]
    ST --> DATA["Directorio Elegido por el Usuario\n(database/*.json, backups/, attachments/, manifest.json)"]
    BE --> WIN["SystemService\n(Folder Picker, Explorer, Apertura segura)"]
```

---

## 2. Estructura del Monorepo

```text
QuestLog/
├── apps/
│   ├── frontend/          # Next.js 15 App Router + Tailwind CSS + Fuentes locales
│   └── backend/           # NestJS 10 REST API + Persistencia JSON + Tests Jest
├── shared/                # @questlog/shared: tipos de dominio, constantes, fórmulas RPG
├── config/                # app.config.json (metadatos y enlaces UdeA)
├── scripts/               # start.bat, stop.bat, install.bat, create-shortcut.ps1, generate-icon.mjs
├── docs/                  # Documentación técnica y ADRs
├── package.json
├── pnpm-workspace.yaml
└── README.md
```

---

## 3. Arquitectura del Backend (`apps/backend`)

Organización modular en NestJS:

| Módulo | Responsabilidad |
| --- | --- |
| `StorageModule` | Gestión de estados (`UNCONFIGURED`, `READY`, `MISSING_DIRECTORY`, `CORRUPTED`), validación de rutas, escritura atómica con reemplazo temporal, cola serializada por archivo, respaldos, import/export, integridad y migración SHA-256. |
| `SystemModule` | Integración controlada con Windows (selector nativo de carpetas vía PowerShell Forms, apertura de Explorer, apertura/revelado seguro de archivos locales sin ejecución de binarios). |
| `SettingsModule` | Lectura y actualización de `settings.json` (temas, densidad, sonidos, Pomodoro, valores XP, layout del Dashboard). |
| `SemestersModule` | CRUD de semestres, eventos de calendario académico y cálculo dinámico de créditos matriculados. |
| `SubjectsModule` | CRUD de materias y franjas horarias semanales recurrentes. |
| `TasksModule` | Fuente única de verdad para tareas con anidación ilimitada, prevención de ciclos, recálculo automático de progreso de ancestros y otorgamiento idempotente de XP. |
| `PomodoroModule` | Temporizador persistente basado en timestamps, acumulación de tiempo de enfoque en tareas y XP por finalización (nunca en cancelaciones). |
| `CalendarModule` | Eventos propios/recurrentes + agregación unificada (`GET /api/calendar/feed`) derivando clases, tareas, eventos académicos, entregables y recordatorios sin duplicación. |
| `ProjectsModule` | Gestión simplificada de proyectos académicos/personales, entregables con recálculo automático de progreso y XP, documentos editables, repositorios opcionales y bitácora de actividad. |
| `AttachmentsModule` | Subida, descarga, apertura segura y eliminación de adjuntos físicos en `<dataDirectory>/attachments/` con verificación SHA-256 y metadatos en `attachments.json`. |
| `RpgModule` | Nivel, rango, racha (`America/Bogota`), monedas, misiones diarias, desafíos semanales, logros y libro mayor inmutable `xp-transactions.json` con transacciones compensatorias al deshacer acciones. |
| `RemindersModule` | Recordatorios programados con detección de vencimiento (`GET /api/reminders/due`). |
| `DashboardModule` | Resumen en tiempo real del panel principal y agregaciones estadísticas para Recharts. |

---

## 4. Arquitectura de Persistencia y Migración Segura

### Escritura Atómica y Serializada

```mermaid
sequenceDiagram
    participant Service as Domain Service
    participant Queue as Write Lock Map (per file)
    participant FS as Windows NTFS
    Service->>Queue: enqueueWrite(filePath)
    Queue->>FS: writeFile(filePath.tmp.<uuid>) + fsync()
    FS-->>Queue: flushed
    Queue->>FS: rename(tmp, filePath)
    Queue->>FS: update manifest.json (updatedAt)
    Queue-->>Service: OK
```

### Flujo de Migración Segura (`Copiar` / `Mover`)

1. Validar ruta destino, permisos de escritura y espacio libre.
2. Rechazar sobrescritura de un directorio existente de QuestLog sin confirmación explícita.
3. Crear respaldo automático previo en el origen.
4. Copiar `database/*.json`, `attachments/` y (opcionalmente) `backups/`.
5. Verificar cada archivo copiado comparando su hash **SHA-256** origen vs. destino.
6. Escribir y verificar `manifest.json` e integridad JSON en el destino.
7. Actualizar `questlog.config.json` **solo** después de que todas las verificaciones pasen.
8. Reinicializar `StorageService` en el nuevo directorio y ejecutar prueba de lectura/escritura.
9. En caso de fallo en cualquier paso, revertir `questlog.config.json` al origen sin pérdida de datos.
10. Nunca eliminar automáticamente la carpeta origen; en modo `Mover`, ofrecer limpieza manual confirmada por el usuario.

---

## 5. Arquitectura del Frontend (`apps/frontend`)

- **AppProvider (`src/components/shared/AppProvider.tsx`):** Evalúa `/api/storage/status` al arrancar. Redirige obligatoriamente a `FirstRunWizard` (`UNCONFIGURED`) o `RecoveryScreen` (`MISSING_DIRECTORY` / `CORRUPTED`) antes de renderizar la aplicación.
- **AppShell (`src/components/shared/AppShell.tsx`):** Barra lateral colapsable, reloj `America/Bogota`, indicador de Pomodoro activo y estado RPG.
- **Audio Offline (`src/lib/sounds.ts`):** Efectos de sonido pixel-art sintetizados en tiempo real con Web Audio API (sin archivos remotos).
- **Tipografía Local (`src/app/layout.tsx`):** Fuentes `Tomorrow`, `Silkscreen`, `Manrope` y `Mr Dafoe` empaquetadas vía `@fontsource/*` sin solicitudes externas en tiempo de ejecución.
