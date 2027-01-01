import { APP_TIMEZONE } from '@questlog/shared';

export function formatBogotaDate(iso: string | Date | null | undefined): string {
  if (!iso) return 'Sin fecha';
  const d = typeof iso === 'string' ? new Date(iso.length === 10 ? `${iso}T12:00:00` : iso) : iso;
  if (Number.isNaN(d.getTime())) return String(iso);
  return new Intl.DateTimeFormat('es-CO', {
    timeZone: APP_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function formatBogotaDateTime(iso: string | Date | null | undefined): string {
  if (!iso) return 'Sin fecha';
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  if (Number.isNaN(d.getTime())) return String(iso);
  return new Intl.DateTimeFormat('es-CO', {
    timeZone: APP_TIMEZONE,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatDurationSeconds(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m`;
  return `${s}s`;
}

export function formatTimerClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const secs = s % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatBytes(bytes: number | null | undefined): string {
  if (bytes === null || bytes === undefined) return 'N/D';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export const TASK_STATUS_LABELS: Record<string, string> = {
  backlog: 'Backlog',
  todo: 'Por hacer',
  in_progress: 'En progreso',
  on_hold: 'En espera',
  completed: 'Completada',
  cancelled: 'Cancelada',
};

export const PRIORITY_LABELS: Record<string, string> = {
  low: 'Baja',
  medium: 'Media',
  high: 'Alta',
  urgent: 'Urgente',
};

export const PROJECT_STATUS_LABELS: Record<string, string> = {
  planning: 'Planificación',
  in_progress: 'En progreso',
  on_hold: 'En pausa',
  completed: 'Completado',
  cancelled: 'Cancelado',
};

export const WEEKDAY_LABELS = [
  'Domingo',
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
];

export const ENROLLMENT_STATUS_LABELS: Record<string, string> = {
  planned: 'Planeada',
  enrolled: 'Matriculada',
  added_adjustments: 'Agregada en ajustes',
  completed: 'Aprobada / Finalizada',
  withdrawn: 'Cancelada',
};

export const SEMESTER_STATUS_LABELS: Record<string, string> = {
  upcoming: 'Próximo',
  active: 'Activo',
  completed: 'Finalizado',
};

export const ACADEMIC_CATEGORY_LABELS: Record<string, string> = {
  course_offering: 'Publicación de oferta',
  enrollment: 'Matrícula',
  enrollment_adjustments: 'Ajustes de matrícula',
  classes_start: 'Inicio de clases',
  evaluation_40: 'Evaluación del 40%',
  classes_end: 'Fin de clases',
  final_exams: 'Exámenes finales',
  makeup_exams: 'Habilitaciones y validaciones',
  semester_end: 'Cierre oficial de semestre',
  custom: 'Evento personalizado',
};

export const SOUND_EFFECT_LABELS: Record<string, string> = {
  'pixel-notification': 'Notificación Pixel',
  'quest-completed': 'Misión Completada',
  'level-up': 'Subida de Nivel',
  'focus-started': 'Inicio de Enfoque',
  'focus-completed': 'Enfoque Completado',
  warning: 'Advertencia',
  'achievement-unlocked': 'Logro Desbloqueado',
};
