'use client';

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import {
  Play,
  Pause,
  SkipForward,
  XCircle,
  CheckCircle2,
  Maximize,
  Minimize,
  Volume2,
  History,
  Flame,
} from 'lucide-react';
import type {
  PomodoroSession,
  PomodoroSessionType,
  Project,
  Subject,
  Task,
} from '@questlog/shared';
import { api } from '@/lib/api';
import { useApp } from '@/components/shared/AppProvider';
import {
  Badge,
  Button,
  Card,
  ProgressBar,
  inputClass,
} from '@/components/ui/Primitives';
import {
  formatBogotaDateTime,
  formatDurationSeconds,
  formatTimerClock,
} from '@/lib/format';
import { playSoundEffect, sendBrowserNotification } from '@/lib/sounds';

const SESSION_LABELS: Record<PomodoroSessionType, string> = {
  focus: 'Enfoque',
  short_break: 'Descanso Corto',
  long_break: 'Descanso Largo',
};

function computeRemainingSeconds(session: PomodoroSession | null): number {
  if (!session) return 0;
  const nowMs =
    session.status === 'paused' && session.pausedAt
      ? new Date(session.pausedAt).getTime()
      : Date.now();
  const elapsedMs = Math.max(
    0,
    nowMs - new Date(session.startedAt).getTime() - (session.accumulatedPausedMs || 0),
  );
  return Math.max(0, Math.ceil(session.plannedDurationSeconds - elapsedMs / 1000));
}

function PomodoroContent() {
  const searchParams = useSearchParams();
  const { settings, updateSettings, refreshPomodoro, handleRpgOutcome, notify } = useApp();

  const [activeSession, setActiveSession] = useState<PomodoroSession | null>(null);
  const [completedCount, setCompletedCount] = useState(0);
  const [history, setHistory] = useState<PomodoroSession[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);

  const [sessionType, setSessionType] = useState<PomodoroSessionType>('focus');
  const [selectedTaskId, setSelectedTaskId] = useState<string>('');
  const [selectedProjectId, setSelectedProjectId] = useState<string>('');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [remainingSec, setRemainingSec] = useState(settings.pomodoro.focusMinutes * 60);
  const [focusMode, setFocusMode] = useState(false);

  const completingRef = useRef(false);

  const loadAll = useCallback(async () => {
    const [activeState, hist, tList, pList, sList] = await Promise.all([
      api.getPomodoroActive(),
      api.getPomodoroHistory(),
      api.getTasks(),
      api.getProjects(),
      api.getSubjects(),
    ]);
    setActiveSession(activeState.activeSession);
    setCompletedCount(activeState.completedFocusSinceLongBreak);
    setHistory(hist);
    setTasks(tList);
    setProjects(pList);
    setSubjects(sList);

    if (activeState.activeSession) {
      setSessionType(activeState.activeSession.type);
      setRemainingSec(computeRemainingSeconds(activeState.activeSession));
      if (activeState.activeSession.taskId) setSelectedTaskId(activeState.activeSession.taskId);
      if (activeState.activeSession.projectId) setSelectedProjectId(activeState.activeSession.projectId);
      if (activeState.activeSession.subjectId) setSelectedSubjectId(activeState.activeSession.subjectId);
    } else {
      const qTaskId = searchParams.get('taskId');
      if (qTaskId) setSelectedTaskId(qTaskId);
    }
  }, [searchParams]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Update preview duration when idle and switching type
  useEffect(() => {
    if (activeSession) return;
    const mins =
      sessionType === 'focus'
        ? settings.pomodoro.focusMinutes
        : sessionType === 'short_break'
          ? settings.pomodoro.shortBreakMinutes
          : settings.pomodoro.longBreakMinutes;
    setRemainingSec(mins * 60);
  }, [activeSession, sessionType, settings.pomodoro]);

  const handleComplete = useCallback(
    async (manual = false) => {
      if (!activeSession || completingRef.current) return;
      completingRef.current = true;
      try {
        const res = await api.completePomodoro(activeSession.id, manual);
        const sound =
          activeSession.type === 'focus'
            ? settings.pomodoro.focusCompleteSound
            : settings.pomodoro.breakCompleteSound;
        if (settings.soundsEnabled) {
          playSoundEffect(sound, settings.soundVolume);
        }
        if (settings.browserNotificationsEnabled) {
          sendBrowserNotification(
            activeSession.type === 'focus'
              ? '¡Sesión de enfoque completada!'
              : '¡Descanso finalizado!',
            'QuestLog ha registrado tu progreso.',
          );
        }
        if (res.rpgOutcome) {
          handleRpgOutcome(res.rpgOutcome);
        } else {
          notify({ title: 'Sesión Pomodoro completada', variant: 'success' });
        }

        // Determine next session type
        let nextType: PomodoroSessionType = 'focus';
        if (activeSession.type === 'focus') {
          const nextCount = completedCount + 1;
          nextType =
            nextCount % settings.pomodoro.longBreakInterval === 0
              ? 'long_break'
              : 'short_break';
        }
        setSessionType(nextType);
        await loadAll();
        await refreshPomodoro();

        // Auto-transition when enabled
        if (
          (activeSession.type === 'focus' && settings.pomodoro.autoStartBreaks) ||
          (activeSession.type !== 'focus' && settings.pomodoro.autoStartFocus)
        ) {
          await api.startPomodoro({
            type: nextType,
            taskId: nextType === 'focus' ? selectedTaskId || null : null,
            projectId: nextType === 'focus' ? selectedProjectId || null : null,
            subjectId: nextType === 'focus' ? selectedSubjectId || null : null,
          });
          await loadAll();
          await refreshPomodoro();
        }
      } finally {
        completingRef.current = false;
      }
    },
    [
      activeSession,
      completedCount,
      handleRpgOutcome,
      loadAll,
      notify,
      refreshPomodoro,
      selectedProjectId,
      selectedSubjectId,
      selectedTaskId,
      settings,
    ],
  );

  // Timestamp-driven tick (resilient to tab suspension & refreshes)
  useEffect(() => {
    if (!activeSession || activeSession.status !== 'running') return;
    const tick = () => {
      const rem = computeRemainingSeconds(activeSession);
      setRemainingSec(rem);
      if (rem <= 0) {
        handleComplete(false);
      }
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [activeSession, handleComplete]);

  const handleStart = async () => {
    const session = await api.startPomodoro({
      type: sessionType,
      taskId: selectedTaskId || null,
      projectId: selectedProjectId || null,
      subjectId: selectedSubjectId || null,
    });
    if (settings.soundsEnabled) {
      playSoundEffect('focus-started', settings.soundVolume);
    }
    setActiveSession(session);
    setRemainingSec(session.plannedDurationSeconds);
    await refreshPomodoro();
  };

  const handlePause = async () => {
    if (!activeSession) return;
    const updated = await api.pausePomodoro(activeSession.id);
    setActiveSession(updated);
    await refreshPomodoro();
  };

  const handleResume = async () => {
    if (!activeSession) return;
    const updated = await api.resumePomodoro(activeSession.id);
    setActiveSession(updated);
    await refreshPomodoro();
  };

  const handleSkip = async () => {
    if (!activeSession) return;
    await api.skipPomodoro(activeSession.id);
    await loadAll();
    await refreshPomodoro();
  };

  const handleCancel = async () => {
    if (!activeSession) return;
    await api.cancelPomodoro(activeSession.id);
    notify({
      title: 'Sesión cancelada',
      description: 'Las sesiones canceladas no otorgan XP.',
      variant: 'warning',
    });
    await loadAll();
    await refreshPomodoro();
  };

  const currentTask = useMemo(
    () => tasks.find((t) => t.id === (activeSession?.taskId || selectedTaskId)),
    [tasks, activeSession?.taskId, selectedTaskId],
  );
  const currentSubtasks = useMemo(
    () =>
      currentTask
        ? tasks.filter((t) => t.parentTaskId === currentTask.id)
        : [],
    [tasks, currentTask],
  );

  const plannedTotal =
    activeSession?.plannedDurationSeconds ||
    (sessionType === 'focus'
      ? settings.pomodoro.focusMinutes
      : sessionType === 'short_break'
        ? settings.pomodoro.shortBreakMinutes
        : settings.pomodoro.longBreakMinutes) * 60;
  const elapsedPercent = Math.round(
    ((plannedTotal - remainingSec) / Math.max(1, plannedTotal)) * 100,
  );

  // Build hierarchical task labels for selector (supports any nesting depth)
  const taskMap = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks]);
  const getTaskFullPath = (task: Task): string => {
    const parts = [task.title];
    let curr = task;
    let guard = 0;
    while (curr.parentTaskId && guard < 10) {
      guard += 1;
      const p = taskMap.get(curr.parentTaskId);
      if (!p) break;
      parts.unshift(p.title);
      curr = p;
    }
    return parts.join(' › ');
  };

  // Distraction-free Focus Mode Overlay
  if (focusMode) {
    return (
      <div className="fixed inset-0 z-50 bg-[var(--ql-bg)] flex flex-col items-center justify-center p-6 text-center">
        <div className="absolute top-6 right-6">
          <Button variant="secondary" onClick={() => setFocusMode(false)}>
            <Minimize className="w-4 h-4" />
            Salir del Modo Enfoque
          </Button>
        </div>

        {/* Subtle pixel-art crystal / flame SVG animation */}
        <div className="mb-6 animate-bounce">
          <svg width="64" height="64" viewBox="0 0 16 16" shapeRendering="crispEdges">
            <rect x="7" y="1" width="2" height="2" fill="var(--ql-secondary)" />
            <rect x="6" y="3" width="4" height="2" fill="var(--ql-primary)" />
            <rect x="5" y="5" width="6" height="4" fill="var(--ql-accent)" />
            <rect x="6" y="9" width="4" height="3" fill="var(--ql-primary)" />
            <rect x="7" y="12" width="2" height="2" fill="var(--ql-secondary)" />
          </svg>
        </div>

        <p className="font-pixel text-xs uppercase tracking-widest text-[var(--ql-secondary)] mb-2">
          Modo Enfoque · {SESSION_LABELS[activeSession?.type || sessionType]}
        </p>

        <div className="font-heading text-7xl md:text-8xl font-bold tracking-wider mb-6 text-white drop-shadow-[0_0_24px_var(--ql-glow)]">
          {formatTimerClock(remainingSec)}
        </div>

        <div className="w-full max-w-md mb-6">
          <ProgressBar value={elapsedPercent} />
        </div>

        {currentTask && (
          <div className="max-w-lg mb-8 space-y-2">
            <h2 className="font-heading text-xl font-semibold text-white">
              {currentTask.title}
            </h2>
            {currentTask.description && (
              <p className="text-sm text-[var(--ql-muted)]">
                {currentTask.description}
              </p>
            )}
            {currentSubtasks.length > 0 && (
              <div className="mt-3 text-left bg-white/5 border border-[var(--ql-border)] rounded-xl p-3 space-y-1.5">
                <p className="font-pixel text-[10px] text-[var(--ql-secondary)]">
                  SUBTAREAS
                </p>
                {currentSubtasks.map((st) => (
                  <div key={st.id} className="text-xs flex items-center gap-2">
                    <span
                      className={
                        st.status === 'completed'
                          ? 'line-through text-emerald-400'
                          : 'text-white'
                      }
                    >
                      • {st.title}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3">
          {!activeSession ? (
            <Button size="lg" onClick={handleStart}>
              <Play className="w-5 h-5" /> Iniciar
            </Button>
          ) : activeSession.status === 'running' ? (
            <Button size="lg" variant="secondary" onClick={handlePause}>
              <Pause className="w-5 h-5" /> Pausar
            </Button>
          ) : (
            <Button size="lg" onClick={handleResume}>
              <Play className="w-5 h-5" /> Reanudar
            </Button>
          )}
          {activeSession && (
            <>
              <Button size="lg" onClick={() => handleComplete(true)}>
                <CheckCircle2 className="w-5 h-5" /> Completar
              </Button>
              <Button size="lg" variant="danger" onClick={handleCancel}>
                <XCircle className="w-5 h-5" /> Cancelar
              </Button>
            </>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-pixel text-[10px] text-[var(--ql-secondary)] uppercase">
            Temporizador Persistente por Marcas de Tiempo
          </p>
          <h1 className="font-heading text-2xl font-bold">
            Pomodoro y Modo Enfoque
          </h1>
        </div>
        <Button variant="secondary" onClick={() => setFocusMode(true)}>
          <Maximize className="w-4 h-4" />
          Activar Modo Enfoque
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main Timer Card */}
        <Card className="lg:col-span-2 ql-glow-border flex flex-col items-center text-center py-8">
          <div className="flex gap-2 mb-6">
            {(['focus', 'short_break', 'long_break'] as PomodoroSessionType[]).map(
              (t) => (
                <button
                  key={t}
                  disabled={Boolean(activeSession)}
                  onClick={() => setSessionType(t)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer disabled:opacity-50 ${
                    (activeSession?.type || sessionType) === t
                      ? 'bg-[var(--ql-primary)] text-white'
                      : 'bg-white/5 text-[var(--ql-muted)] hover:text-white'
                  }`}
                >
                  {SESSION_LABELS[t]}
                </button>
              ),
            )}
          </div>

          <div className="font-heading text-6xl md:text-7xl font-bold tracking-wider mb-4">
            {formatTimerClock(remainingSec)}
          </div>

          <div className="w-full max-w-md mb-4">
            <ProgressBar value={elapsedPercent} />
          </div>

          <div className="text-xs text-[var(--ql-muted)] mb-6 flex items-center gap-2">
            <Flame className="w-4 h-4 text-amber-400" />
            Ciclo actual: {completedCount % settings.pomodoro.longBreakInterval} /{' '}
            {settings.pomodoro.longBreakInterval} enfoques para descanso largo
          </div>

          <div className="flex flex-wrap justify-center gap-3">
            {!activeSession ? (
              <Button size="lg" onClick={handleStart}>
                <Play className="w-5 h-5" />
                Iniciar {SESSION_LABELS[sessionType]}
              </Button>
            ) : (
              <>
                {activeSession.status === 'running' ? (
                  <Button size="lg" variant="secondary" onClick={handlePause}>
                    <Pause className="w-5 h-5" /> Pausar
                  </Button>
                ) : (
                  <Button size="lg" onClick={handleResume}>
                    <Play className="w-5 h-5" /> Reanudar
                  </Button>
                )}
                <Button size="lg" onClick={() => handleComplete(true)}>
                  <CheckCircle2 className="w-5 h-5" /> Completar ahora
                </Button>
                <Button size="lg" variant="secondary" onClick={handleSkip}>
                  <SkipForward className="w-5 h-5" /> Saltar
                </Button>
                <Button size="lg" variant="danger" onClick={handleCancel}>
                  <XCircle className="w-5 h-5" /> Cancelar
                </Button>
              </>
            )}
          </div>
        </Card>

        {/* Association & Controls */}
        <Card className="space-y-4">
          <h2 className="font-heading font-semibold text-base">
            Vincular Sesión de Enfoque
          </h2>

          <div>
            <label className="block text-xs text-[var(--ql-muted)] mb-1">
              Tarea o Subtarea (cualquier nivel)
            </label>
            <select
              className={inputClass}
              disabled={Boolean(activeSession)}
              value={selectedTaskId}
              onChange={(e) => setSelectedTaskId(e.target.value)}
            >
              <option value="">Sin tarea específica</option>
              {tasks
                .filter((t) => t.status !== 'cancelled')
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {getTaskFullPath(t)}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="block text-xs text-[var(--ql-muted)] mb-1">
              Proyecto
            </label>
            <select
              className={inputClass}
              disabled={Boolean(activeSession)}
              value={selectedProjectId}
              onChange={(e) => setSelectedProjectId(e.target.value)}
            >
              <option value="">Sin proyecto</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs text-[var(--ql-muted)] mb-1">
              Materia académica
            </label>
            <select
              className={inputClass}
              disabled={Boolean(activeSession)}
              value={selectedSubjectId}
              onChange={(e) => setSelectedSubjectId(e.target.value)}
            >
              <option value="">Sin materia</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="pt-3 border-t border-[var(--ql-border)] space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 text-[var(--ql-muted)]">
                <Volume2 className="w-4 h-4" /> Volumen de sonido
              </span>
              <span>{Math.round(settings.soundVolume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={settings.soundVolume}
              onChange={(e) =>
                updateSettings({ soundVolume: Number(e.target.value) })
              }
              className="w-full accent-[var(--ql-primary)]"
            />
          </div>
        </Card>
      </div>

      {/* Session History */}
      <Card>
        <h2 className="font-heading font-semibold text-base flex items-center gap-2 mb-4">
          <History className="w-4 h-4 text-[var(--ql-secondary)]" />
          Historial de Sesiones ({history.length})
        </h2>
        {history.length === 0 ? (
          <p className="text-xs text-[var(--ql-muted)]">
            Aún no hay sesiones registradas. Inicia tu primer Pomodoro arriba.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-[var(--ql-muted)] border-b border-[var(--ql-border)]">
                <tr>
                  <th className="py-2 pr-3">Fecha</th>
                  <th className="py-2 pr-3">Tipo</th>
                  <th className="py-2 pr-3">Estado</th>
                  <th className="py-2 pr-3">Duración</th>
                  <th className="py-2">Tarea vinculada</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {history.slice(0, 25).map((s) => {
                  const linkedTask = s.taskId ? taskMap.get(s.taskId) : null;
                  return (
                    <tr key={s.id}>
                      <td className="py-2.5 pr-3 text-[var(--ql-muted)]">
                        {formatBogotaDateTime(s.startedAt)}
                      </td>
                      <td className="py-2.5 pr-3 font-medium">
                        {SESSION_LABELS[s.type]}
                      </td>
                      <td className="py-2.5 pr-3">
                        <Badge
                          color={
                            s.status === 'completed'
                              ? '#10b981'
                              : s.status === 'cancelled'
                                ? '#ef4444'
                                : '#f59e0b'
                          }
                        >
                          {s.status === 'completed'
                            ? 'Completada'
                            : s.status === 'cancelled'
                              ? 'Cancelada'
                              : 'Saltada'}
                        </Badge>
                      </td>
                      <td className="py-2.5 pr-3">
                        {formatDurationSeconds(s.actualDurationSeconds)}
                      </td>
                      <td className="py-2.5 text-[var(--ql-muted)]">
                        {linkedTask ? linkedTask.title : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

export default function PomodoroPage() {
  return (
    <Suspense
      fallback={
        <div className="py-20 text-center text-sm text-[var(--ql-muted)]">
          Cargando Pomodoro...
        </div>
      }
    >
      <PomodoroContent />
    </Suspense>
  );
}
