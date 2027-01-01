'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Flame,
  Timer,
  BookOpen,
  CheckCircle2,
  AlertTriangle,
  FolderKanban,
  CalendarDays,
  SlidersHorizontal,
  ArrowUp,
  ArrowDown,
  Maximize2,
  Minimize2,
  Eye,
  EyeOff,
  Sparkles,
  ExternalLink,
} from 'lucide-react';
import type { DashboardWidgetConfig } from '@questlog/shared';
import { UNIVERSITY_QUICK_LINKS } from '@questlog/shared';
import { api } from '@/lib/api';
import { useApp } from '@/components/shared/AppProvider';
import { PixelAvatar } from '@/components/shared/PixelAvatar';
import {
  Badge,
  Button,
  Card,
  Modal,
  ProgressBar,
} from '@/components/ui/Primitives';
import { formatBogotaDate, PRIORITY_LABELS } from '@/lib/format';

export default function DashboardPage() {
  const { settings, updateSettings, handleRpgOutcome } = useApp();
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [editWidgetsOpen, setEditWidgetsOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await api.getDashboardSummary();
      setSummary(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const widgets = [...(settings.dashboardWidgets || [])].sort(
    (a, b) => a.order - b.order,
  );

  const saveWidgets = async (next: DashboardWidgetConfig[]) => {
    const normalized = next.map((w, idx) => ({ ...w, order: idx }));
    await updateSettings({ dashboardWidgets: normalized });
  };

  const toggleWidgetVisibility = (id: string) => {
    saveWidgets(
      widgets.map((w) => (w.id === id ? { ...w, visible: !w.visible } : w)),
    );
  };

  const toggleWidgetSpan = (id: string) => {
    saveWidgets(
      widgets.map((w) =>
        w.id === id ? { ...w, colSpan: w.colSpan === 2 ? 1 : 2 } : w,
      ),
    );
  };

  const moveWidget = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= widgets.length) return;
    const copy = [...widgets];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    saveWidgets(copy);
  };

  const handleClaimQuest = async (questId: string) => {
    const outcome = await api.claimQuest(questId);
    handleRpgOutcome(outcome);
    load();
  };

  if (loading || !summary) {
    return (
      <div className="py-20 text-center text-sm text-[var(--ql-muted)]">
        Cargando tu panel de productividad...
      </div>
    );
  }

  const renderWidget = (w: DashboardWidgetConfig) => {
    if (!w.visible) return null;
    const spanClass = w.colSpan === 2 ? 'lg:col-span-2' : 'lg:col-span-1';

    switch (w.id) {
      case 'rpg_status':
        return (
          <Card key={w.id} className={`${spanClass} ql-glow-border`}>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3.5">
                <PixelAvatar config={settings.avatar} size={58} />
                <div>
                  <p className="font-pixel text-[10px] text-[var(--ql-secondary)] uppercase">
                    Estado del Aventurero
                  </p>
                  <div className="flex items-baseline gap-3 mt-1">
                    <h2 className="font-heading text-2xl font-bold">
                      Nivel {summary.rpg.level}
                    </h2>
                    <span className="font-cursive text-2xl text-[var(--ql-accent)]">
                      {summary.rpg.rank}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-4 text-sm">
                <div className="px-3 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-amber-300 flex items-center gap-1.5">
                  <Flame className="w-4 h-4" />
                  <strong>{summary.rpg.currentStreak}</strong> días de racha
                </div>
                <div className="px-3 py-1.5 rounded-lg bg-[var(--ql-primary)]/15 border border-[var(--ql-primary)]/40 text-white">
                  <strong>{summary.rpg.totalXp}</strong> XP Total
                </div>
              </div>
            </div>
            <div className="mt-4">
              <div className="flex justify-between text-xs text-[var(--ql-muted)] mb-1.5">
                <span>Progreso al Nivel {summary.rpg.level + 1}</span>
                <span>
                  {summary.rpg.currentLevelXp} / {summary.rpg.nextLevelXp} XP (
                  {summary.rpg.progressPercent}%)
                </span>
              </div>
              <ProgressBar value={summary.rpg.progressPercent} />
            </div>
          </Card>
        );

      case 'pomodoro_today':
        return (
          <Card key={w.id} className={spanClass}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-heading font-semibold flex items-center gap-2">
                <Timer className="w-4 h-4 text-[var(--ql-primary)]" />
                Enfoque de Hoy
              </h3>
              <Link
                href="/pomodoro"
                className="text-xs text-[var(--ql-secondary)] hover:underline"
              >
                Abrir Pomodoro →
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-3 mb-3">
              <div className="p-3 rounded-lg bg-black/30 border border-[var(--ql-border)]">
                <div className="text-xs text-[var(--ql-muted)]">Sesiones</div>
                <div className="font-heading text-2xl font-bold mt-0.5">
                  {summary.pomodoroToday.completedSessions}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-black/30 border border-[var(--ql-border)]">
                <div className="text-xs text-[var(--ql-muted)]">Tiempo enfocado</div>
                <div className="font-heading text-2xl font-bold mt-0.5">
                  {summary.pomodoroToday.totalFocusMinutes}m
                </div>
              </div>
            </div>
            <div className="text-xs text-[var(--ql-muted)] mb-1 flex justify-between">
              <span>Meta diaria</span>
              <span>
                {summary.pomodoroToday.totalFocusMinutes} /{' '}
                {summary.pomodoroToday.goalMinutes} min
              </span>
            </div>
            <ProgressBar
              value={
                (summary.pomodoroToday.totalFocusMinutes /
                  Math.max(1, summary.pomodoroToday.goalMinutes)) *
                100
              }
            />
          </Card>
        );

      case 'classes_today':
        return (
          <Card key={w.id} className={spanClass}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-heading font-semibold flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[var(--ql-secondary)]" />
                Clases de Hoy
              </h3>
              <Link
                href="/academic"
                className="text-xs text-[var(--ql-secondary)] hover:underline"
              >
                Académico →
              </Link>
            </div>
            {summary.nextClass && (
              <div className="mb-3 p-2.5 rounded-lg bg-[var(--ql-secondary)]/10 border border-[var(--ql-secondary)]/30 text-xs">
                <span className="font-pixel text-[10px] text-[var(--ql-secondary)]">
                  PRÓXIMA CLASE:
                </span>{' '}
                <strong className="text-white">{summary.nextClass.subjectName}</strong>{' '}
                ({summary.nextClass.startTime}–{summary.nextClass.endTime})
              </div>
            )}
            {summary.todayClasses.length === 0 ? (
              <p className="text-xs text-[var(--ql-muted)] py-4">
                No tienes clases programadas para hoy.
              </p>
            ) : (
              <ul className="space-y-2">
                {summary.todayClasses.map((c: any, idx: number) => (
                  <li
                    key={`${c.subjectId}-${idx}`}
                    className="flex items-center justify-between p-2.5 rounded-lg bg-black/25 border border-[var(--ql-border)] text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: c.color }}
                      />
                      <div>
                        <div className="font-medium text-white">{c.subjectName}</div>
                        <div className="text-[var(--ql-muted)]">
                          {c.location || (c.modality === 'online' ? 'Virtual' : 'Presencial')}
                        </div>
                      </div>
                    </div>
                    <span className="font-pixel text-[10px] text-[var(--ql-secondary)]">
                      {c.startTime}–{c.endTime}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        );

      case 'pending_tasks':
        return (
          <Card key={w.id} className={spanClass}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-heading font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-[var(--ql-primary)]" />
                Tareas Pendientes ({summary.pendingTasksCount})
              </h3>
              <Link
                href="/tasks"
                className="text-xs text-[var(--ql-secondary)] hover:underline"
              >
                Ver todas →
              </Link>
            </div>
            {summary.overdueTasks.length > 0 && (
              <div className="mb-3 p-2.5 rounded-lg bg-red-500/15 border border-red-500/35 text-xs text-red-300 flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                Tienes <strong>{summary.overdueTasks.length}</strong> tarea(s) vencida(s).
              </div>
            )}
            {summary.pendingTasks.length === 0 ? (
              <p className="text-xs text-[var(--ql-muted)] py-4">
                ¡Todo al día! No tienes tareas pendientes.
              </p>
            ) : (
              <ul className="space-y-2">
                {summary.pendingTasks.slice(0, 5).map((t: any) => (
                  <li
                    key={t.id}
                    className="flex items-center justify-between p-2 rounded-lg bg-black/25 border border-[var(--ql-border)] text-xs"
                  >
                    <span className="truncate pr-2">{t.title}</span>
                    <Badge>{PRIORITY_LABELS[t.priority] || t.priority}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        );

      case 'daily_quests':
        return (
          <Card key={w.id} className={spanClass}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-heading font-semibold flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-amber-400" />
                Misiones Diarias RPG
              </h3>
              <Link
                href="/rpg"
                className="text-xs text-[var(--ql-secondary)] hover:underline"
              >
                Perfil RPG →
              </Link>
            </div>
            <div className="space-y-3">
              {summary.dailyQuests.map((q: any) => (
                <div
                  key={q.id}
                  className="p-3 rounded-lg bg-black/25 border border-[var(--ql-border)] space-y-2"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-white">{q.title}</span>
                    <span className="font-pixel text-[10px] text-amber-400">
                      +{q.xpReward} XP
                    </span>
                  </div>
                  <ProgressBar value={(q.current / Math.max(1, q.target)) * 100} />
                  <div className="flex items-center justify-between text-[11px] text-[var(--ql-muted)]">
                    <span>
                      {q.current} / {q.target}
                    </span>
                    {q.completed && !q.claimedAt ? (
                      <Button size="sm" onClick={() => handleClaimQuest(q.id)}>
                        Reclamar recompensa
                      </Button>
                    ) : q.claimedAt ? (
                      <span className="text-emerald-400 font-medium">Reclamada ✓</span>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        );

      case 'active_projects':
        return (
          <Card key={w.id} className={spanClass}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-heading font-semibold flex items-center gap-2">
                <FolderKanban className="w-4 h-4 text-[var(--ql-primary)]" />
                Proyectos Activos
              </h3>
              <Link
                href="/projects"
                className="text-xs text-[var(--ql-secondary)] hover:underline"
              >
                Proyectos →
              </Link>
            </div>
            {summary.activeProjects.length === 0 ? (
              <p className="text-xs text-[var(--ql-muted)] py-4">
                No hay proyectos activos registrados todavía.
              </p>
            ) : (
              <div className="space-y-3">
                {summary.activeProjects.slice(0, 4).map((p: any) => (
                  <Link
                    key={p.id}
                    href={`/projects/${p.id}`}
                    className="block p-3 rounded-lg bg-black/25 border border-[var(--ql-border)] hover:border-[var(--ql-primary)] transition"
                  >
                    <div className="flex justify-between text-xs mb-1.5">
                      <span className="font-semibold text-white">{p.name}</span>
                      <span className="font-pixel text-[10px] text-[var(--ql-secondary)]">
                        {p.computedProgress}%
                      </span>
                    </div>
                    <ProgressBar value={p.computedProgress} />
                  </Link>
                ))}
              </div>
            )}
          </Card>
        );

      case 'upcoming_deadlines':
        return (
          <Card key={w.id} className={spanClass}>
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-heading font-semibold flex items-center gap-2">
                <CalendarDays className="w-4 h-4 text-[var(--ql-secondary)]" />
                Próximos Vencimientos y Eventos Académicos
              </h3>
              <Link
                href="/calendar"
                className="text-xs text-[var(--ql-secondary)] hover:underline"
              >
                Calendario →
              </Link>
            </div>
            {summary.upcomingDeadlines.length === 0 &&
            summary.upcomingAcademicEvents.length === 0 ? (
              <p className="text-xs text-[var(--ql-muted)] py-4">
                Sin vencimientos ni eventos académicos próximos.
              </p>
            ) : (
              <ul className="space-y-2 text-xs">
                {summary.upcomingDeadlines.slice(0, 4).map((t: any) => (
                  <li
                    key={t.id}
                    className="flex items-center justify-between p-2 rounded-lg bg-black/25 border border-[var(--ql-border)]"
                  >
                    <span className="truncate pr-2">📌 {t.title}</span>
                    <span className="text-amber-300 shrink-0">
                      {formatBogotaDate(t.dueDate)}
                    </span>
                  </li>
                ))}
                {summary.upcomingAcademicEvents.slice(0, 3).map((ev: any) => (
                  <li
                    key={ev.id}
                    className="flex items-center justify-between p-2 rounded-lg bg-black/25 border border-[var(--ql-border)]"
                  >
                    <span className="truncate pr-2">🎓 {ev.name}</span>
                    <span className="text-[var(--ql-secondary)] shrink-0">
                      {formatBogotaDate(ev.startDate)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        );

      default:
        return null;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-pixel text-[10px] text-[var(--ql-secondary)] uppercase tracking-widest">
            Panel Principal · {formatBogotaDate(summary.todayDate)}
          </p>
          <h1 className="font-heading text-2xl md:text-3xl font-bold mt-0.5">
            {summary.greeting}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {UNIVERSITY_QUICK_LINKS.map((link) => (
            <a
              key={link.id}
              href={link.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--ql-surface-2)] border border-[var(--ql-border)] hover:border-[var(--ql-secondary)] text-[var(--ql-text)] transition"
            >
              <ExternalLink className="w-3.5 h-3.5 text-[var(--ql-secondary)]" />
              {link.label}
            </a>
          ))}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setEditWidgetsOpen(true)}
          >
            <SlidersHorizontal className="w-4 h-4" />
            Personalizar widgets
          </Button>
        </div>
      </div>

      {/* Configurable Widgets Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {widgets.map((w) => renderWidget(w))}
      </div>

      {/* Widget Customization Modal */}
      <Modal
        open={editWidgetsOpen}
        onClose={() => setEditWidgetsOpen(false)}
        title="Personalizar Widgets del Dashboard"
      >
        <p className="text-xs text-[var(--ql-muted)] mb-4">
          Muestra, oculta, reordena o cambia el ancho (1 o 2 columnas) de cada widget.
          Los cambios se guardan inmediatamente en tu archivo local de configuración.
        </p>
        <div className="space-y-2">
          {widgets.map((w, idx) => (
            <div
              key={w.id}
              className="flex items-center justify-between gap-2 p-3 rounded-lg bg-black/30 border border-[var(--ql-border)]"
            >
              <span className="text-sm font-medium">{w.label}</span>
              <div className="flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => moveWidget(idx, -1)}
                  disabled={idx === 0}
                  title="Subir"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => moveWidget(idx, 1)}
                  disabled={idx === widgets.length - 1}
                  title="Bajar"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => toggleWidgetSpan(w.id)}
                  title="Cambiar tamaño"
                >
                  {w.colSpan === 2 ? (
                    <Minimize2 className="w-3.5 h-3.5" />
                  ) : (
                    <Maximize2 className="w-3.5 h-3.5" />
                  )}
                  {w.colSpan} col
                </Button>
                <Button
                  size="sm"
                  variant={w.visible ? 'primary' : 'secondary'}
                  onClick={() => toggleWidgetVisibility(w.id)}
                >
                  {w.visible ? (
                    <Eye className="w-3.5 h-3.5" />
                  ) : (
                    <EyeOff className="w-3.5 h-3.5" />
                  )}
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Modal>
    </div>
  );
}
