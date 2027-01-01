# QuestLog

**QuestLog** es una aplicación web **local-first** de productividad académica, gestión de proyectos personales/universitarios, temporizador Pomodoro y gamificación RPG, diseñada para ejecutarse completamente en tu equipo Windows sin depender de la nube ni de bases de datos externas.

> **Principio fundamental de seguridad de datos:** El usuario controla en todo momento la carpeta física donde se guardan todos los datos persistentes. QuestLog nunca guarda silenciosamente tu base de datos en `%LOCALAPPDATA%` ni dentro del directorio del código fuente, y nunca inicializa una base vacía si la carpeta configurada no está disponible.

---

## Características Principales

- **Directorio de Datos Controlado por el Usuario:** Asistente obligatorio en el primer inicio con selector nativo de carpetas de Windows, validación de permisos y espacio disponible, respaldo automático y manual, exportación/importación JSON, validación de integridad, migración segura (`Copiar` / `Mover`) verificada mediante SHA-256 y pantalla de recuperación ante unidades desconectadas.
- **Fuente Única de Verdad (Single Source of Truth):** Todas las tareas usan UUIDs únicos y se comparten en tiempo real entre el Gestor Global de Tareas, Pomodoro, Calendario, Materias, Proyectos y Dashboard.
- **Gestor Global de Tareas:** Anidación jerárquica ilimitada de subtareas, cálculo automático de progreso desde descendientes (con anulación manual opcional), vistas Árbol, Lista, Kanban con arrastrar y soltar, Por Materia, Por Proyecto, Pendientes, Vencidas y Completadas.
- **Pomodoro y Modo Enfoque:** Temporizador basado en marcas de tiempo (`startedAt`, `pausedAt`, `accumulatedPausedMs`) resistente a recargas, suspensión de pestañas y reinicios de servicios; Modo Enfoque libre de distracciones con animación pixel-art; sonidos chiptune locales generados con Web Audio API.
- **Gestión Académica:** Múltiples semestres con cálculo automático de créditos matriculados, materias con múltiples franjas horarias semanales recurrentes, calendario académico oficial configurable y accesos directos prominentes a **Notas Académicas UdeA** y al portal principal de la **Universidad de Antioquia**.
- **Calendario Global:** Vistas Mes, Semana, Día y Agenda (zona horaria `America/Bogota`) que unifican clases recurrentes, fechas límite de tareas, eventos académicos, exámenes, entregables, eventos personales y recordatorios sin duplicar registros.
- **Gestor de Proyectos:** Proyectos académicos o independientes con entregables editables, cálculo automático de progreso, tareas vinculadas, documentación local/externa editable con apertura segura en Windows Explorer, repositorios opcionales y archivos adjuntos con verificación SHA-256.
- **Gamificación RPG y Avatar Pixel Art:** Personaje pixel art animado y personalizable guardado localmente, niveles, rangos, barra de XP, racha diaria (`America/Bogota`), monedas virtuales, misiones diarias, desafíos semanales, logros desbloqueables y libro mayor inmutable de transacciones XP (`xp-transactions.json`) con transacciones compensatorias al deshacer acciones.
- **Notificaciones Nativas en Windows:** Sonidos seleccionables y persistentes en la interfaz, más un servicio local gratuito en bandeja del sistema (`scripts/notification-daemon.ps1`) que muestra notificaciones nativas de Windows incluso con el navegador cerrado.
- **Dashboard Configurable y Estadísticas:** Widgets configurables (mostrar/ocultar, reordenar, redimensionar) y gráficas interactivas con Recharts.
- **Personalización Oscura y Tipografía Local:** Siempre en modo oscuro con 4 temas (`Arcano`, `Bosque`, `Místico`, `Ciber`), color de acento personalizable, densidad de interfaz y fuentes locales empaquetadas (`Tomorrow`, `Silkscreen`, `Manrope`, `Mr Dafoe`) sin peticiones a Google Fonts.

---

## Stack Tecnológico

| Capa | Tecnologías |
| --- | --- |
| **Frontend** | Next.js (App Router), React 19, TypeScript, Tailwind CSS, Lucide Icons, Recharts, react-big-calendar, date-fns, `@fontsource/*` |
| **Backend** | NestJS, TypeScript, REST API, `class-validator`, persistencia atómica en JSON local |
| **Monorepo** | pnpm workspaces (`apps/frontend`, `apps/backend`, `shared`) |
| **Ejecución Windows** | Loopback estricto `127.0.0.1:3000` (Frontend) y `127.0.0.1:3001` (Backend), scripts `.bat` y PowerShell |

---

## Requisitos Previos

- **Sistema Operativo:** Windows 10 / 11
- **Node.js:** v20 o superior
- **pnpm:** v9 o superior

---

## Instalación

Desde la raíz del proyecto (`E:\PersonalAccount\Work\Izzyverse\Projects\QuestLog`):

```bat
scripts\install.bat
```

O manualmente con pnpm:

```powershell
pnpm install
pnpm build
pnpm generate:icon
pnpm shortcut
```

---

## Inicio, Detención y Acceso Directo

### Iniciar QuestLog

```bat
scripts\start.bat
```

El script verifica Node.js, pnpm, dependencias y configuración; inicia NestJS (`127.0.0.1:3001`) y Next.js (`127.0.0.1:3000`) registrando sus PIDs propios en `.questlog-runtime\pids.json`, espera a que ambos respondan y abre automáticamente `http://127.0.0.1:3000/` (evitando abrir pestañas duplicadas si ya está en ejecución).

### Detener QuestLog

```bat
scripts\stop.bat
```

Detiene únicamente los procesos pertenecientes a QuestLog registrados en `.questlog-runtime\pids.json`, sin cerrar otros procesos de Node.js del sistema.

### Crear Acceso Directo y Anclar a la Barra de Tareas

```powershell
powershell -ExecutionPolicy Bypass -File scripts\create-shortcut.ps1
# Opcional: incluir acceso directo en el Escritorio
powershell -ExecutionPolicy Bypass -File scripts\create-shortcut.ps1 -Desktop
```

Para anclarlo a la barra de tareas de Windows:
1. Abre el **Menú Inicio** y busca **QuestLog**.
2. Haz clic derecho sobre **QuestLog** → **Anclar a la barra de tareas**.

---

## Configuración Inicial y Almacenamiento Local

### Ubicación del Archivo de Configuración

```text
%LOCALAPPDATA%\QuestLog\questlog.config.json
```

> **Distinción crítica:** `questlog.config.json` **NO** es la base de datos. Únicamente guarda la ruta del directorio de datos elegido por el usuario, versión de esquema de configuración y metadatos de inicio. Nunca almacena tareas, materias, proyectos, sesiones Pomodoro, XP ni adjuntos.

### Estructura del Directorio de Datos Seleccionado

En la carpeta física que elijas durante el asistente inicial (por ejemplo `E:\PersonalAccount\QuestLog\Data`):

```text
<DirectorioSeleccionado>/
├── database/
│   ├── subjects.json
│   ├── semesters.json
│   ├── tasks.json
│   ├── pomodoro-sessions.json
│   ├── calendar-events.json
│   ├── projects.json
│   ├── achievements.json
│   ├── xp-transactions.json
│   ├── reminders.json
│   └── settings.json
├── backups/
│   ├── automatic/
│   └── manual/
├── attachments/
├── logs/
└── manifest.json
```

### Respaldos y Recuperación

- Los respaldos manuales y automáticos se guardan en `<DirectorioSeleccionado>\backups\manual\` y `<DirectorioSeleccionado>\backups\automatic\`.
- Si la carpeta o unidad externa configurada se desconecta o no está disponible, QuestLog muestra una **Pantalla de Recuperación** (sin crear una base vacía ni sobrescribir `questlog.config.json`), permitiendo reintentar la conexión o vincular otro directorio existente de QuestLog.

---

## Documentación Técnica

- [Arquitectura del Sistema](docs/architecture.md)
- [Especificación Funcional y No Funcional](docs/spec.md)
- [Modelo de Datos y Persistencia JSON](docs/data-model.md)
- [Referencia de la API REST](docs/api-reference.md)
- [Guía de Instalación y Configuración](docs/setup.md)
- [Guía de Usuario](docs/user-guide.md)
- [Registros de Decisiones de Arquitectura (ADRs)](docs/decisions/)

---

## Solución de Problemas

- **Puerto 3000 o 3001 ocupado:** Ejecuta `scripts\stop.bat` y verifica si otra aplicación local utiliza esos puertos.
- **No abre la aplicación en el navegador:** Asegúrate de usar `http://127.0.0.1:3000/` (no `localhost`). Revisa `.questlog-runtime\backend.err.log` y `.questlog-runtime\frontend.err.log`.
- **Unidad externa desconectada:** Conecta la unidad y pulsa **Reintentar conexión** en la pantalla de recuperación.

---

## Notificaciones con el Navegador Cerrado

`scripts\start.bat` inicia automáticamente el servicio local de bandeja `scripts\notification-daemon.ps1`, que consulta tus recordatorios pendientes en el backend local y muestra notificaciones nativas de Windows incluso si cierras Chrome. Para iniciarlo automáticamente al encender Windows:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\register-autostart.ps1
```

Para desactivar el inicio automático:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\unregister-autostart.ps1
```

---

## Licencia

Este proyecto está distribuido bajo la **Licencia MIT**. Consulta el archivo [LICENSE](LICENSE) para más detalles.
