import {
  Achievement,
  AppSettings,
  DashboardWidgetConfig,
  ThemeId,
} from './types';

export const THEME_PRESETS: Record<
  ThemeId,
  {
    id: ThemeId;
    name: string;
    description: string;
    primary: string;
    secondary: string;
    accent: string;
    bg: string;
    surface: string;
  }
> = {
  arcane: {
    id: 'arcane',
    name: 'Arcano',
    description: 'Púrpura místico y cian brillante',
    primary: '#a855f7',
    secondary: '#06b6d4',
    accent: '#c084fc',
    bg: '#090914',
    surface: '#121226',
  },
  forest: {
    id: 'forest',
    name: 'Bosque',
    description: 'Verde esmeralda y dorado antiguo',
    primary: '#10b981',
    secondary: '#f59e0b',
    accent: '#34d399',
    bg: '#07120e',
    surface: '#0e1f19',
  },
  mystic: {
    id: 'mystic',
    name: 'Místico',
    description: 'Rosa neón y violeta profundo',
    primary: '#ec4899',
    secondary: '#8b5cf6',
    accent: '#f472b6',
    bg: '#120814',
    surface: '#1f1024',
  },
  cyber: {
    id: 'cyber',
    name: 'Ciber',
    description: 'Azul eléctrico y neón cian',
    primary: '#3b82f6',
    secondary: '#22d3ee',
    accent: '#60a5fa',
    bg: '#060c18',
    surface: '#0d172a',
  },
};

export const DEFAULT_DASHBOARD_WIDGETS: DashboardWidgetConfig[] = [
  { id: 'rpg_status', label: 'Nivel, XP y Racha RPG', visible: true, order: 0, colSpan: 2 },
  { id: 'pomodoro_today', label: 'Pomodoros y Enfoque de Hoy', visible: true, order: 1, colSpan: 1 },
  { id: 'classes_today', label: 'Clases de Hoy y Próxima Clase', visible: true, order: 2, colSpan: 1 },
  { id: 'pending_tasks', label: 'Tareas Pendientes y Vencidas', visible: true, order: 3, colSpan: 1 },
  { id: 'daily_quests', label: 'Misiones Diarias RPG', visible: true, order: 4, colSpan: 1 },
  { id: 'active_projects', label: 'Proyectos Activos', visible: true, order: 5, colSpan: 1 },
  { id: 'upcoming_deadlines', label: 'Próximos Vencimientos y Eventos', visible: true, order: 6, colSpan: 1 },
];

export const DEFAULT_AVATAR = {
  avatarClass: 'mage' as const,
  skinTone: '#f1c27d',
  hairColor: '#3b1d5e',
  cloakColor: '#a855f7',
  accentColor: '#22d3ee',
  accessory: 'aura' as const,
};

export const DEFAULT_SETTINGS: AppSettings = {
  userName: 'Aventurero',
  avatar: DEFAULT_AVATAR,
  theme: 'arcane',
  accentColor: '#a855f7',
  density: 'comfortable',
  animationsEnabled: true,
  soundsEnabled: true,
  soundVolume: 0.7,
  defaultNotificationSound: 'pixel-notification',
  browserNotificationsEnabled: true,
  pomodoro: {
    focusMinutes: 25,
    shortBreakMinutes: 5,
    longBreakMinutes: 15,
    longBreakInterval: 4,
    autoStartBreaks: false,
    autoStartFocus: false,
    focusCompleteSound: 'focus-completed',
    breakCompleteSound: 'pixel-notification',
  },
  rpg: {
    taskCompletedXp: 20,
    subtaskCompletedXp: 5,
    pomodoroCompletedXp: 10,
    dailyGoalCompletedXp: 30,
    streakMilestone7Xp: 50,
    projectCompletedXp: 150,
    deliverableCompletedXp: 35,
    dailyFocusGoalMinutes: 100,
    dailyTasksGoal: 3,
  },
  dashboardWidgets: DEFAULT_DASHBOARD_WIDGETS,
};

export const INITIAL_ACHIEVEMENTS: Achievement[] = [
  {
    id: 'ach-first-task',
    code: 'FIRST_TASK',
    title: 'Primera Misión',
    description: 'Completa tu primera tarea en QuestLog.',
    icon: 'sword',
    xpReward: 25,
    coinsReward: 10,
    unlockedAt: null,
    category: 'tasks',
  },
  {
    id: 'ach-10-tasks',
    code: 'TEN_TASKS',
    title: 'Cazador de Pendientes',
    description: 'Completa 10 tareas en total.',
    icon: 'shield',
    xpReward: 60,
    coinsReward: 30,
    unlockedAt: null,
    category: 'tasks',
  },
  {
    id: 'ach-first-pomodoro',
    code: 'FIRST_POMODORO',
    title: 'Llama del Enfoque',
    description: 'Completa tu primera sesión de Pomodoro.',
    icon: 'flame',
    xpReward: 20,
    coinsReward: 10,
    unlockedAt: null,
    category: 'pomodoro',
  },
  {
    id: 'ach-10-pomodoros',
    code: 'TEN_POMODOROS',
    title: 'Maestro del Reloj de Arena',
    description: 'Completa 10 sesiones de Pomodoro.',
    icon: 'hourglass',
    xpReward: 80,
    coinsReward: 40,
    unlockedAt: null,
    category: 'pomodoro',
  },
  {
    id: 'ach-streak-3',
    code: 'STREAK_3',
    title: 'Constancia Naciente',
    description: 'Alcanza una racha de 3 días consecutivos.',
    icon: 'zap',
    xpReward: 40,
    coinsReward: 20,
    unlockedAt: null,
    category: 'streak',
  },
  {
    id: 'ach-streak-7',
    code: 'STREAK_7',
    title: 'Semana Imparable',
    description: 'Alcanza una racha de 7 días consecutivos.',
    icon: 'crown',
    xpReward: 100,
    coinsReward: 50,
    unlockedAt: null,
    category: 'streak',
  },
  {
    id: 'ach-first-project',
    code: 'FIRST_PROJECT',
    title: 'Arquitecto de Gesta',
    description: 'Completa tu primer proyecto.',
    icon: 'trophy',
    xpReward: 120,
    coinsReward: 60,
    unlockedAt: null,
    category: 'projects',
  },
  {
    id: 'ach-scholar',
    code: 'FIRST_SUBJECT',
    title: 'Erudito Universitario',
    description: 'Registra tu primera materia académica.',
    icon: 'book',
    xpReward: 20,
    coinsReward: 10,
    unlockedAt: null,
    category: 'academic',
  },
];

export const RPG_RANKS: { minLevel: number; title: string }[] = [
  { minLevel: 1, title: 'Aprendiz del Códice' },
  { minLevel: 3, title: 'Explorador Académico' },
  { minLevel: 6, title: 'Escudero del Enfoque' },
  { minLevel: 10, title: 'Caballero de la Disciplina' },
  { minLevel: 15, title: 'Mago del Tiempo' },
  { minLevel: 20, title: 'Archimago Productivo' },
  { minLevel: 30, title: 'Leyenda de QuestLog' },
];

/**
 * Computes RPG level, current XP inside level, XP required for next level, and rank
 * Curve: XP required to advance from level L to L+1 = 100 + (L - 1) * 50
 */
export function computeLevelFromXp(totalXp: number): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPercent: number;
  rank: string;
} {
  let remaining = Math.max(0, Math.floor(totalXp));
  let level = 1;
  let required = 100;

  while (remaining >= required) {
    remaining -= required;
    level += 1;
    required = 100 + (level - 1) * 50;
  }

  let rank = RPG_RANKS[0].title;
  for (const r of RPG_RANKS) {
    if (level >= r.minLevel) {
      rank = r.title;
    }
  }

  return {
    level,
    currentLevelXp: remaining,
    nextLevelXp: required,
    progressPercent: Math.min(100, Math.round((remaining / required) * 100)),
    rank,
  };
}

export const UNIVERSITY_QUICK_LINKS = [
  {
    id: 'udea-grades',
    label: 'Notas Académicas UdeA',
    url: 'https://www.udea.edu.co/wps/myportal/udea/web/inicio/somos-udea/estudiantes/vida-academica/Contenido/asMenuLateral/notas-academicas',
    description: 'Consulta oficial de notas académicas — Universidad de Antioquia',
  },
  {
    id: 'udea-main',
    label: 'Portal Universidad de Antioquia',
    url: 'https://www.udea.edu.co/',
    description: 'Sitio web principal de la Universidad de Antioquia',
  },
];
