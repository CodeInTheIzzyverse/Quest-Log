'use client';

import React, { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Plus, FolderKanban, Timer, ArrowRight, Trash2 } from 'lucide-react';
import type { Priority, Project, ProjectStatus, Subject } from '@questlog/shared';
import { api, EnrichedProject } from '@/lib/api';
import { useApp } from '@/components/shared/AppProvider';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Modal,
  ProgressBar,
  inputClass,
} from '@/components/ui/Primitives';
import {
  formatBogotaDate,
  formatDurationSeconds,
  PRIORITY_LABELS,
  PROJECT_STATUS_LABELS,
} from '@/lib/format';

export default function ProjectsPage() {
  const { notify } = useApp();
  const [projects, setProjects] = useState<EnrichedProject[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<Partial<Project>>({
    name: '',
    description: '',
    status: 'planning',
    priority: 'medium',
    subjectId: '',
    supervisor: '',
    dueDate: '',
  });

  const load = useCallback(async () => {
    const [p, s] = await Promise.all([api.getProjects(), api.getSubjects()]);
    setProjects(p);
    setSubjects(s);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name?.trim()) return;
    await api.createProject({
      ...form,
      subjectId: form.subjectId || null,
      dueDate: form.dueDate || null,
    });
    notify({ title: 'Proyecto creado correctamente' });
    setModalOpen(false);
    setForm({
      name: '',
      description: '',
      status: 'planning',
      priority: 'medium',
      subjectId: '',
      supervisor: '',
      dueDate: '',
    });
    await load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-pixel text-[10px] text-[var(--ql-secondary)] uppercase">
            Académicos y Personales · Entregables · Tareas · Documentos · Repositorios
          </p>
          <h1 className="font-heading text-2xl font-bold">Gestor de Proyectos</h1>
        </div>
        <Button onClick={() => setModalOpen(true)}>
          <Plus className="w-4 h-4" /> Nuevo Proyecto
        </Button>
      </div>

      {projects.length === 0 ? (
        <EmptyState
          icon={<FolderKanban className="w-10 h-10" />}
          title="Aún no tienes proyectos"
          description="Crea tu primer proyecto académico o personal (por ejemplo, Proyecto Integrador II) para gestionar entregables, tareas, repositorios, adjuntos y documentos locales."
          action={
            <Button onClick={() => setModalOpen(true)}>
              <Plus className="w-4 h-4" /> Crear proyecto
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {projects.map((p) => (
            <Card key={p.id} className="flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <Link
                    href={`/projects/${p.id}`}
                    className="font-heading text-lg font-bold hover:text-[var(--ql-primary)] transition"
                  >
                    {p.name}
                  </Link>
                  <Badge>{PROJECT_STATUS_LABELS[p.status]}</Badge>
                </div>

                {p.description && (
                  <p className="text-xs text-[var(--ql-muted)] line-clamp-2">
                    {p.description}
                  </p>
                )}

                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-[var(--ql-muted)]">Progreso general</span>
                    <span className="font-pixel text-[10px] text-[var(--ql-secondary)]">
                      {p.computedProgress}%
                    </span>
                  </div>
                  <ProgressBar value={p.computedProgress} />
                </div>

                <div className="flex flex-wrap gap-2 text-[11px] text-[var(--ql-muted)]">
                  <span>
                    Tareas: {p.completedTaskCount}/{p.linkedTaskCount}
                  </span>
                  <span>·</span>
                  <span>Entregables: {p.deliverables.length}</span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1 text-[var(--ql-secondary)]">
                    <Timer className="w-3 h-3" />
                    {formatDurationSeconds(p.totalFocusSeconds)}
                  </span>
                </div>
                {p.dueDate && (
                  <div className="text-[11px] text-amber-300">
                    Entrega: {formatBogotaDate(p.dueDate)}
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-[var(--ql-border)]">
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={async () => {
                    await api.deleteProject(p.id);
                    notify({ title: 'Proyecto eliminado' });
                    await load();
                  }}
                >
                  <Trash2 className="w-3.5 h-3.5 text-red-400" />
                </Button>
                <Link href={`/projects/${p.id}`}>
                  <Button size="sm" variant="secondary">
                    Abrir tablero <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Crear Nuevo Proyecto"
      >
        <form onSubmit={handleCreate} className="space-y-3">
          <div>
            <label className="block text-xs text-[var(--ql-muted)] mb-1">Nombre *</label>
            <input
              required
              className={inputClass}
              placeholder="Ej. Proyecto Integrador II"
              value={form.name || ''}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--ql-muted)] mb-1">Descripción</label>
            <textarea
              rows={2}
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
                value={form.status || 'planning'}
                onChange={(e) =>
                  setForm({ ...form, status: e.target.value as ProjectStatus })
                }
              >
                {Object.entries(PROJECT_STATUS_LABELS).map(([k, v]) => (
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
              <label className="block text-xs text-[var(--ql-muted)] mb-1">
                Materia asociada (opcional)
              </label>
              <select
                className={inputClass}
                value={form.subjectId || ''}
                onChange={(e) => setForm({ ...form, subjectId: e.target.value })}
              >
                <option value="">Proyecto independiente</option>
                {subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">Fecha entrega</label>
              <input
                type="date"
                className={inputClass}
                value={form.dueDate || ''}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-[var(--ql-muted)] mb-1">
              Profesor / Supervisor
            </label>
            <input
              className={inputClass}
              value={form.supervisor || ''}
              onChange={(e) => setForm({ ...form, supervisor: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit">Crear proyecto</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
