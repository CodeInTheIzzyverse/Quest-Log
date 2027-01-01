# ADR 0002: Fuente Única de Verdad y Libro Mayor Inmutable de XP

## Estado
Aceptado

## Contexto
Las tareas participan simultáneamente en el Gestor Global de Tareas, Pomodoro, Calendario, Materias, Proyectos y Dashboard. Además, el sistema RPG otorga XP al completar tareas, subtareas, Pomodoros y proyectos, lo que podría generar duplicación de recompensas si un usuario reabre y vuelve a completar una tarea.

## Decisión
- Mantener una sola colección `tasks.json` con identificadores UUID v4 y referencias opcionales (`subjectId`, `projectId`, `parentTaskId`).
- Derivar dinámicamente las vistas de calendario (`GET /api/calendar/feed`) y métricas de proyectos a partir de las entidades fuente en lugar de duplicar registros.
- Registrar toda recompensa RPG en un libro mayor inmutable `xp-transactions.json` indexado por una clave única `eventRef` (por ejemplo `task:<id>:complete`, `pomodoro:<id>:complete`).

## Consecuencias
- Consistencia inmediata entre todos los módulos.
- Imposibilidad de obtener XP duplicada al reabrir/recompletar tareas o repetir peticiones.
