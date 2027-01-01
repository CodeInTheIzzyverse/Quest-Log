# Especificación Funcional y No Funcional — QuestLog

## 1. Propósito

QuestLog es una aplicación web local-first en español para estudiantes universitarios y desarrolladores que centraliza la gestión académica, proyectos, tareas jerárquicas, enfoque Pomodoro, calendario integrado y gamificación RPG.

## 2. Requisitos Funcionales Implementados

1. **Almacenamiento controlado por el usuario:** Asistente obligatorio en el primer inicio, selector nativo de carpetas Windows, validación de permisos y espacio, separación estricta entre `questlog.config.json` y la base de datos JSON.
2. **Protección ante directorios faltantes:** Detección de `MISSING_DIRECTORY` y `CORRUPTED` con pantalla de recuperación que nunca crea bases vacías.
3. **Migración segura y respaldos:** Respaldos manuales y automáticos, restauración con respaldo de seguridad previo, exportación/importación JSON validada, validación de integridad y migración `Copiar`/`Mover` verificada con SHA-256.
4. **Dashboard configurable:** Saludo contextual (`America/Bogota`), estado RPG, Pomodoros de hoy, clases de hoy y próxima clase, tareas pendientes/vencidas, vencimientos, proyectos activos, eventos académicos y misiones diarias; widgets reordenables, redimensionables y ocultables.
5. **Pomodoro y Modo Enfoque:** Temporizador persistente basado en timestamps, asociación a tareas/subtareas/proyectos/materias, transiciones automáticas opcionales, sonidos pixel-art, historial y Modo Enfoque libre de distracciones.
6. **Gestión Académica:** Semestres, créditos acumulados, materias con múltiples horarios semanales, calendario académico oficial configurable y accesos directos a Notas Académicas UdeA y portal UdeA.
7. **Gestor Global de Tareas:** Fuente única de verdad con anidación ilimitada, progreso automático de padres, vistas Árbol, Lista, Kanban con drag-and-drop, Por Materia, Por Proyecto, Pendientes, Vencidas y Completadas.
8. **Calendario Global:** Vistas Mes, Semana, Día y Agenda combinando entidades reales derivadas sin duplicación, con creación, edición y eliminación de eventos.
9. **Gestor de Proyectos:** Tablero por proyecto con entregables editables, cálculo automático de progreso, tareas globales vinculadas, documentación editable con apertura segura en Windows Explorer, repositorios opcionales y archivos adjuntos con SHA-256.
10. **Gamificación RPG y Avatar Pixel Art:** Personaje pixel art animado personalizable guardado localmente, niveles, rangos, XP, monedas, racha diaria, misiones diarias, desafíos semanales, logros e historial inmutable con transacciones compensatorias al revertir acciones.
11. **Notificaciones y Recordatorios:** Programación in-app (`America/Bogota`), selector real y persistente de sonidos, notificaciones del navegador cuando hay permiso y servicio local de bandeja en Windows (`scripts/notification-daemon.ps1`) para notificaciones nativas con el navegador cerrado.
12. **Personalización y Reinicio Seguro:** Modo oscuro permanente, 4 temas (`Arcano`, `Bosque`, `Místico`, `Ciber`), color de acento, densidad, animaciones, tipografía local (`Tomorrow`, `Silkscreen`, `Manrope`, `Mr Dafoe`) y opción de eliminar solo los datos de QuestLog y reiniciar desde cero.

## 3. Requisitos No Funcionales

- **Ejecución local estricta:** Servicios enlazados a `127.0.0.1:3000` y `127.0.0.1:3001`.
- **Seguridad en operaciones de archivos:** Validación de rutas, uso de `spawn` con arreglos de argumentos (sin inyección de shell) y bloqueo de ejecución directa de binarios/scripts (`.exe`, `.bat`, `.ps1`, etc.).
- **Idioma:** Interfaz 100% en español natural; código y contratos técnicos en inglés.
- **Zero external runtime dependencies:** Sin bases de datos en la nube, sin Google Fonts en tiempo de ejecución y sin audio externo.
- **Notificaciones con navegador cerrado:** Implementadas localmente mediante `scripts/notification-daemon.ps1` (icono en bandeja del sistema con mutex de instancia única) y `scripts/register-autostart.ps1`. Requiere que el servicio local de backend (`127.0.0.1:3001`) y el daemon estén activos.
