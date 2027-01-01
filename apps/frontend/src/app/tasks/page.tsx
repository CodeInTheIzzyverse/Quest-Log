'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Plus,
  Search,
  ChevronRight,
  ChevronDown,
  Timer,
  Trash2,
  CheckCircle2,
  Circle,
  GitBranch,
  List,
  Columns3,
  Edit3,
} from 'lucide-react';
import type { Priority, Project, Subject, Task, TaskStatus } from '@questlog/shared';
import { api } from '@/lib/api';
import { useApp } from '@/components/shared/AppProvider';
import { AttachmentsPanel } from '@/components/shared/AttachmentsPanel';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Modal,
  ProgressBar,
  inputClass,
} from '@/components/ui/Primitives';
import {
  formatBogotaDate,
  formatDurationSeconds,
  PRIORITY_LABELS,
  TASK_STATUS_LABELS,
} from '@/lib/format';

type TaskView =
  | 'tree'
  | 'list'
  | 'kanban'
  | 'by_subject'
  | 'by_project'
  | 'pending'
  | 'overdue'
  | 'completed';

const KANBAN_COLUMNS: TaskStatus[] = [
  'backlog',
  'todo',
  'in_progress',
  'on_hold',
  'completed',
];

const PRIORITY_COLORS: Record<Priority, string> = {
  low: '#94a3b8',
  medium: '#3b82f6',
  high: '#f59e0b',
  urgent: '#ef4444',
};

export default function TasksPage() {
  const router = useRouter();
  const { handleRpgOutcome, notify } = useApp();

  const [tasks, setTasks] = useState<Task[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [view, setView] = useState<TaskView>('tree');
  const [search, setSearch] = useState('');
  const [filterPriority, setFilterPriority] = useState('');
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [quickTitle, setQuickTitle] = useState('');

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [form, setForm] = useState<Partial<Task>>({
    title: '',
    description: '',
    status: 'todo',
    priority: 'medium',
    dueDate: '',
    subjectId: '',
    projectId: '',
    parentTaskId: '',
    estimatedMinutes: undefined,
    tags: [],
    manualProgressOverride: false,
    progress: 0,
  });
  const [tagsInput, setTagsInput] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Task | null>(null);
  const [dragTaskId, setDragTaskId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [t, s, p] = await Promise.all([
      api.getTasks(),
      api.getSubjects(),
      api.getProjects(),
    ]);
    setTasks(t);
    setSubjects(s);
    setProjects(p);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const subjectMap = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects],
  );
  const projectMap = useMemo(
    () => new Map(projects.map((p) => [p.id, p])),
    [projects],
  );

  const today = new Date().toISOString().slice(0, 10);

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (search.trim()) {
        const q = search.toLowerCase();
        const match =
          t.title.toLowerCase().includes(q) ||
          (t.description || '').toLowerCase().includes(q) ||
          t.tags.some((tg) => tg.toLowerCase().includes(q));
        if (!match) return false;
      }
      if (filterPriority && t.priority !== filterPriority) return false;
      if (view === 'pending') {
        return t.status !== 'completed' && t.status !== 'cancelled';
      }
      if (view === 'overdue') {
        return (
          t.status !== 'completed' &&
          t.status !== 'cancelled' &&
          Boolean(t.dueDate) &&
          t.dueDate!.slice(0, 10) < today
        );
      }
      if (view === 'completed') {
        return t.status === 'completed';
      }
      return true;
    });
  }, [tasks, search, filterPriority, view, today]);

  const openCreateModal = (parentTaskId?: string) => {
    setEditingTask(null);
    setForm({
      title: '',
      description: '',
      status: 'todo',
      priority: 'medium',
      dueDate: '',
      subjectId: '',
      projectId: '',
      parentTaskId: parentTaskId || '',
      estimatedMinutes: undefined,
      manualProgressOverride: false,
      progress: 0,
    });
    setTagsInput('');
    setModalOpen(true);
  };

  const openEditModal = (task: Task) => {
    setEditingTask(task);
    setForm({
      ...task,
      dueDate: task.dueDate ? task.dueDate.slice(0, 10) : '',
      subjectId: task.subjectId || '',
      projectId: task.projectId || '',
      parentTaskId: task.parentTaskId || '',
    });
    setTagsInput((task.tags || []).join(', '));
    setModalOpen(true);
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title?.trim()) return;
    const payload: Partial<Task> = {
      title: form.title.trim(),
      description: form.description || '',
      status: form.status || 'todo',
      priority: form.priority || 'medium',
      dueDate: form.dueDate || null,
      subjectId: form.subjectId || null,
      projectId: form.projectId || null,
      parentTaskId: form.parentTaskId || null,
      estimatedMinutes: form.estimatedMinutes ? Number(form.estimatedMinutes) : null,
      tags: tagsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      manualProgressOverride: Boolean(form.manualProgressOverride),
      ...(form.manualProgressOverride ? { progress: Number(form.progress || 0) } : {}),
    };

    if (editingTask) {
      const res = await api.updateTask(editingTask.id, payload);
      handleRpgOutcome(res.rpgOutcome);
      notify({ title: 'Tarea actualizada' });
    } else {
      await api.createTask(payload);
      notify({ title: 'Tarea creada' });
    }
    setModalOpen(false);
    await load();
  };

  const handleQuickCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    await api.createTask({ title: quickTitle.trim(), status: 'todo', priority: 'medium' });
    setQuickTitle('');
    await load();
  };

  const handleToggleComplete = async (task: Task) => {
    const nextStatus: TaskStatus =
      task.status === 'completed' ? 'todo' : 'completed';
    const res = await api.updateTask(task.id, { status: nextStatus });
    handleRpgOutcome(res.rpgOutcome);
    await load();
  };

  const handleStatusChange = async (taskId: string, status: TaskStatus) => {
    const res = await api.updateTask(taskId, { status });
    handleRpgOutcome(res.rpgOutcome);
    await load();
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    await api.deleteTask(deleteTarget.id);
    setDeleteTarget(null);
    notify({ title: 'Tarea eliminada' });
    await load();
  };

  // Recursive Tree Renderer (unlimited nesting depth)
  const renderTreeNodes = (parentId: string | null, depth = 0): React.ReactNode => {
    const children = filteredTasks.filter((t) => (t.parentTaskId || null) === parentId);
    if (children.length === 0) return null;

    return children.map((task) => {
      const hasSubtasks = tasks.some((t) => t.parentTaskId === task.id);
      const isExpanded = expanded[task.id] !== false;
      const subj = task.subjectId ? subjectMap.get(task.subjectId) : null;
      const proj = task.projectId ? projectMap.get(task.projectId) : null;

      return (
        <div key={task.id}>
          <div
            style={{ marginLeft: `${depth * 22}px` }}
            className="flex flex-wrap items-center justify-between gap-2 p-2.5 mb-1.5 rounded-lg bg-black/25 border border-[var(--ql-border)] hover:border-[var(--ql-primary)]/60 transition"
          >
            <div className="flex items-center gap-2 min-w-0 flex-1">
              {hasSubtasks ? (
                <button
                  onClick={() =>
                    setExpanded((prev) => ({ ...prev, [task.id]: !isExpanded }))
                  }
                  className="p-0.5 text-[var(--ql-muted)] hover:text-white cursor-pointer"
                >
                  {isExpanded ? (
                    <ChevronDown className="w-4 h-4" />
                  ) : (
                    <ChevronRight className="w-4 h-4" />
                  )}
                </button>
              ) : (
                <span className="w-5" />
              )}

              <button
                onClick={() => handleToggleComplete(task)}
                className="text-[var(--ql-primary)] hover:scale-110 transition cursor-pointer shrink-0"
                title="Marcar completada / pendiente"
              >
                {task.status === 'completed' ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                ) : (
                  <Circle className="w-5 h-5" />
                )}
              </button>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`text-sm font-medium ${
                      task.status === 'completed'
                        ? 'line-through text-[var(--ql-muted)]'
                        : 'text-white'
                    }`}
                  >
                    {task.title}
                  </span>
                  <Badge color={PRIORITY_COLORS[task.priority]}>
                    {PRIORITY_LABELS[task.priority]}
                  </Badge>
                  <Badge>{TASK_STATUS_LABELS[task.status]}</Badge>
                  {subj && <Badge color={subj.color}>{subj.name}</Badge>}
                  {proj && <Badge color="#a855f7">{proj.name}</Badge>}
                </div>
                <div className="flex flex-wrap items-center gap-3 mt-1 text-[11px] text-[var(--ql-muted)]">
                  <span>Progreso: {task.progress}%</span>
                  {task.dueDate && (
                    <span>Vence: {formatBogotaDate(task.dueDate)}</span>
                  )}
                  {task.accumulatedFocusSeconds > 0 && (
                    <span className="text-[var(--ql-secondary)]">
                      Enfoque: {formatDurationSeconds(task.accumulatedFocusSeconds)}
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <Button
                size="sm"
                variant="ghost"
                title="Agregar subtarea"
                onClick={() => openCreateModal(task.id)}
              >
                <Plus className="w-3.5 h-3.5" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                title="Iniciar Pomodoro en esta tarea"
                onClick={() => router.push(`/pomodoro?taskId=${task.id}`)}
              >
                <Timer className="w-3.5 h-3.5 text-[var(--ql-secondary)]" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                title="Editar tarea"
                onClick={() => openEditModal(task)}
              >
                <Edit3 className="w-3.5 h-3.5" />
              </Button>
              <Button
                size="sm"
                variant="ghost"
                title="Eliminar tarea"
                onClick={() => setDeleteTarget(task)}
              >
                <Trash2 className="w-3.5 h-3.5 text-red-400" />
              </Button>
            </div>
          </div>

          {hasSubtasks && isExpanded && renderTreeNodes(task.id, depth + 1)}
        </div>
      );
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-pixel text-[10px] text-[var(--ql-secondary)] uppercase">
            Fuente Única de Verdad · Anidación Ilimitada
          </p>
          <h1 className="font-heading text-2xl font-bold">
            Gestor Global de Tareas
          </h1>
        </div>
        <Button onClick={() => openCreateModal()}>
          <Plus className="w-4 h-4" /> Nueva Tarea
        </Button>
      </div>

      {/* Quick Create + Search + Filters */}
      <Card className="space-y-3">
        <form onSubmit={handleQuickCreate} className="flex gap-2">
          <input
            className={inputClass}
            placeholder="Creación rápida: escribe el título de una tarea y presiona Enter..."
            value={quickTitle}
            onChange={(e) => setQuickTitle(e.target.value)}
          />
          <Button type="submit">Agregar</Button>
        </form>

        <div className="flex flex-wrap items-center gap-2 justify-between">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['tree', 'Árbol', GitBranch],
                ['list', 'Lista', List],
                ['kanban', 'Kanban', Columns3],
                ['by_subject', 'Por Materia', null],
                ['by_project', 'Por Proyecto', null],
                ['pending', 'Pendientes', null],
                ['overdue', 'Vencidas', null],
                ['completed', 'Completadas', null],
              ] as [TaskView, string, any][]
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setView(id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer ${
                  view === id
                    ? 'bg-[var(--ql-primary)] text-white'
                    : 'bg-white/5 text-[var(--ql-muted)] hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--ql-muted)] absolute left-2.5 top-2.5" />
              <input
                className={`${inputClass} pl-8 py-1.5 text-xs w-48`}
                placeholder="Buscar tareas..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <select
              className={`${inputClass} py-1.5 text-xs w-36`}
              value={filterPriority}
              onChange={(e) => setFilterPriority(e.target.value)}
            >
              <option value="">Toda prioridad</option>
              <option value="urgent">Urgente</option>
              <option value="high">Alta</option>
              <option value="medium">Media</option>
              <option value="low">Baja</option>
            </select>
          </div>
        </div>
      </Card>

      {/* Views */}
      {filteredTasks.length === 0 ? (
        <EmptyState
          icon={<CheckCircle2 className="w-10 h-10" />}
          title="No hay tareas que coincidan"
          description="Crea tu primera tarea o ajusta los filtros activos."
          action={
            <Button onClick={() => openCreateModal()}>
              <Plus className="w-4 h-4" /> Crear tarea
            </Button>
          }
        />
      ) : view === 'tree' ? (
        <Card>{renderTreeNodes(null, 0)}</Card>
      ) : view === 'kanban' ? (
        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-4">
          {KANBAN_COLUMNS.map((col) => {
            const colTasks = filteredTasks.filter((t) => t.status === col);
            return (
              <div
                key={col}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragTaskId) {
                    handleStatusChange(dragTaskId, col);
                    setDragTaskId(null);
                  }
                }}
                className="ql-card rounded-xl p-3 min-h-[320px] flex flex-col gap-2"
              >
                <div className="flex items-center justify-between pb-2 border-b border-[var(--ql-border)]">
                  <span className="font-heading text-xs font-bold uppercase tracking-wider">
                    {TASK_STATUS_LABELS[col]}
                  </span>
                  <Badge>{colTasks.length}</Badge>
                </div>
                {colTasks.map((t) => (
                  <div
                    key={t.id}
                    draggable
                    onDragStart={() => setDragTaskId(t.id)}
                    className="p-3 rounded-lg bg-black/35 border border-[var(--ql-border)] hover:border-[var(--ql-primary)] cursor-grab space-y-2"
                  >
                    <div className="text-xs font-semibold text-white">{t.title}</div>
                    <ProgressBar value={t.progress} />
                    <div className="flex items-center justify-between">
                      <Badge color={PRIORITY_COLORS[t.priority]}>
                        {PRIORITY_LABELS[t.priority]}
                      </Badge>
                      <div className="flex gap-1">
                        <button
                          onClick={() => router.push(`/pomodoro?taskId=${t.id}`)}
                          className="p-1 text-[var(--ql-secondary)] hover:bg-white/10 rounded cursor-pointer"
                        >
                          <Timer className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => openEditModal(t)}
                          className="p-1 text-[var(--ql-muted)] hover:text-white rounded cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            );
          })}
        </div>
      ) : view === 'by_subject' ? (
        <div className="space-y-4">
          {[...subjects, { id: '', name: 'Sin materia asignada', color: '#94a3b8' } as Subject].map(
            (subj) => {
              const group = filteredTasks.filter(
                (t) => (t.subjectId || '') === subj.id,
              );
              if (group.length === 0) return null;
              return (
                <Card key={subj.id || 'none'}>
                  <h3 className="font-heading font-semibold text-sm mb-3 flex items-center gap-2">
                    <span
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: subj.color }}
                    />
                    {subj.name} ({group.length})
                  </h3>
                  <div className="space-y-2">
                    {group.map((t) => (
                      <div
                        key={t.id}
                        className="flex items-center justify-between p-2.5 rounded-lg bg-black/25 border border-[var(--ql-border)] text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleToggleComplete(t)}
                            className="cursor-pointer"
                          >
                            {t.status === 'completed' ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                            ) : (
                              <Circle className="w-4 h-4 text-[var(--ql-primary)]" />
                            )}
                          </button>
                          <span>{t.title}</span>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge>{TASK_STATUS_LABELS[t.status]}</Badge>
                          <Button size="sm" variant="ghost" onClick={() => openEditModal(t)}>
                            <Edit3 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>
              );
            },
          )}
        </div>
      ) : view === 'by_project' ? (
        <div className="space-y-4">
          {[...projects, { id: '', name: 'Sin proyecto asignado' } as Project].map(
            (proj) => {
              const group = filteredTasks.filter(
                (t) => (t.projectId || '') === proj.id,
              );
              if (group.length === 0) return null;
              return (
                <Card key={proj.id || 'none'}>
                  <h3 className="font-heading font-semibold text-sm mb-3">
                    {proj.name} ({group.length})
                  </h3>
                  <div className="space-y-2">
                    {group.map((t) => (
                      <div
                        key={t.id}
                        className="flex items-center justify-between p-2.5 rounded-lg bg-black/25 border border-[var(--ql-border)] text-xs"
                      >
                        <span>{t.title}</span>
                        <div className="flex items-center gap-2">
                          <Badge>{t.progress}%</Badge>
                          <Button size="sm" variant="ghost" onClick={() => openEditModal(t)}>
                            <Edit3 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </Card>
              );
            },
          )}
        </div>
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="text-[var(--ql-muted)] border-b border-[var(--ql-border)]">
              <tr>
                <th className="py-2 pr-3">Tarea</th>
                <th className="py-2 pr-3">Estado</th>
                <th className="py-2 pr-3">Prioridad</th>
                <th className="py-2 pr-3">Progreso</th>
                <th className="py-2 pr-3">Vencimiento</th>
                <th className="py-2 pr-3">Enfoque</th>
                <th className="py-2 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredTasks.map((t) => (
                <tr key={t.id}>
                  <td className="py-2.5 pr-3 font-medium">
                    <button
                      onClick={() => handleToggleComplete(t)}
                      className="inline-flex items-center gap-2 cursor-pointer"
                    >
                      {t.status === 'completed' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      ) : (
                        <Circle className="w-4 h-4 text-[var(--ql-primary)]" />
                      )}
                      <span className={t.status === 'completed' ? 'line-through text-[var(--ql-muted)]' : ''}>
                        {t.title}
                      </span>
                    </button>
                  </td>
                  <td className="py-2.5 pr-3">
                    <Badge>{TASK_STATUS_LABELS[t.status]}</Badge>
                  </td>
                  <td className="py-2.5 pr-3">
                    <Badge color={PRIORITY_COLORS[t.priority]}>
                      {PRIORITY_LABELS[t.priority]}
                    </Badge>
                  </td>
                  <td className="py-2.5 pr-3 w-28">
                    <ProgressBar value={t.progress} />
                  </td>
                  <td className="py-2.5 pr-3 text-[var(--ql-muted)]">
                    {formatBogotaDate(t.dueDate)}
                  </td>
                  <td className="py-2.5 pr-3 text-[var(--ql-secondary)]">
                    {formatDurationSeconds(t.accumulatedFocusSeconds)}
                  </td>
                  <td className="py-2.5 text-right">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => router.push(`/pomodoro?taskId=${t.id}`)}
                    >
                      <Timer className="w-3.5 h-3.5" />
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => openEditModal(t)}>
                      <Edit3 className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setDeleteTarget(t)}
                    >
                      <Trash2 className="w-3.5 h-3.5 text-red-400" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      {/* Create / Edit Task Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingTask ? 'Editar Tarea' : 'Crear Nueva Tarea'}
      >
        <form onSubmit={handleSaveTask} className="space-y-4">
          <div>
            <label className="block text-xs text-[var(--ql-muted)] mb-1">Título *</label>
            <input
              required
              className={inputClass}
              value={form.title || ''}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--ql-muted)] mb-1">Descripción</label>
            <textarea
              rows={3}
              className={inputClass}
              value={form.description || ''}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">Estado</label>
              <select
                className={inputClass}
                value={form.status || 'todo'}
                onChange={(e) =>
                  setForm({ ...form, status: e.target.value as TaskStatus })
                }
              >
                {Object.entries(TASK_STATUS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">Prioridad</label>
              <select
                className={inputClass}
                value={form.priority || 'medium'}
                onChange={(e) =>
                  setForm({ ...form, priority: e.target.value as Priority })
                }
              >
                {Object.entries(PRIORITY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">Fecha límite</label>
              <input
                type="date"
                className={inputClass}
                value={form.dueDate || ''}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">
                Duración estimada (min)
              </label>
              <input
                type="number"
                min={0}
                className={inputClass}
                value={form.estimatedMinutes ?? ''}
                onChange={(e) =>
                  setForm({
                    ...form,
                    estimatedMinutes: e.target.value ? Number(e.target.value) : undefined,
                  })
                }
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">Materia</label>
              <select
                className={inputClass}
                value={form.subjectId || ''}
                onChange={(e) => setForm({ ...form, subjectId: e.target.value })}
              >
                <option value="">Ninguna</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">Proyecto</label>
              <select
                className={inputClass}
                value={form.projectId || ''}
                onChange={(e) => setForm({ ...form, projectId: e.target.value })}
              >
                <option value="">Ninguno</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs text-[var(--ql-muted)] mb-1">
              Tarea padre (anidación jerárquica)
            </label>
            <select
              className={inputClass}
              value={form.parentTaskId || ''}
              onChange={(e) => setForm({ ...form, parentTaskId: e.target.value })}
            >
              <option value="">Ninguna (tarea raíz)</option>
              {tasks
                .filter((t) => t.id !== editingTask?.id)
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
            </select>
          </div>

          <div>
            <label className="block text-xs text-[var(--ql-muted)] mb-1">
              Etiquetas (separadas por coma)
            </label>
            <input
              className={inputClass}
              placeholder="backend, examen, urgente"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
            />
          </div>

          <div className="p-3 rounded-lg bg-black/25 border border-[var(--ql-border)] space-y-2">
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(form.manualProgressOverride)}
                onChange={(e) =>
                  setForm({ ...form, manualProgressOverride: e.target.checked })
                }
              />
              <span>Anular cálculo automático de progreso desde subtareas</span>
            </label>
            {form.manualProgressOverride && (
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={form.progress || 0}
                  onChange={(e) =>
                    setForm({ ...form, progress: Number(e.target.value) })
                  }
                  className="flex-1 accent-[var(--ql-primary)]"
                />
                <span className="text-xs font-semibold w-10 text-right">
                  {form.progress || 0}%
                </span>
              </div>
            )}
          </div>

          {editingTask && (
            <div className="pt-3 border-t border-[var(--ql-border)] space-y-2">
              <p className="text-xs font-semibold text-white">Archivos adjuntos</p>
              <AttachmentsPanel entityType="task" entityId={editingTask.id} compact />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setModalOpen(false)}
            >
              Cancelar
            </Button>
            <Button type="submit">
              {editingTask ? 'Guardar cambios' : 'Crear tarea'}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Eliminar tarea"
        message={`¿Seguro que deseas eliminar "${deleteTarget?.title}" y todas sus subtareas descendientes?`}
        confirmLabel="Eliminar"
        danger
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
