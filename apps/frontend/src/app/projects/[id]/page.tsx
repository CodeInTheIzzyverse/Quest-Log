'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  Plus,
  ExternalLink,
  FolderOpen,
  FileText,
  GitBranch,
  Copy,
  Trash2,
  CheckCircle2,
  Timer,
  Package,
  Edit3,
  Paperclip,
  Users,
  RotateCcw,
} from 'lucide-react';
import type {
  DeliverableStatus,
  Priority,
  Project,
  ProjectDeliverable,
  ProjectDocument,
  ProjectDocumentType,
  ProjectRepository,
  ProjectStatus,
  Task,
} from '@questlog/shared';
import { api, EnrichedProject } from '@/lib/api';
import { useApp } from '@/components/shared/AppProvider';
import { AttachmentsPanel } from '@/components/shared/AttachmentsPanel';
import {
  Badge,
  Button,
  Card,
  Modal,
  ProgressBar,
  inputClass,
} from '@/components/ui/Primitives';
import {
  formatBogotaDate,
  formatBogotaDateTime,
  formatDurationSeconds,
  PRIORITY_LABELS,
  PROJECT_STATUS_LABELS,
  TASK_STATUS_LABELS,
} from '@/lib/format';

const DOC_TYPE_LABELS: Record<ProjectDocumentType, string> = {
  proposal: 'Propuesta',
  requirements: 'Requerimientos',
  presentation: 'Presentación',
  minutes: 'Acta de reunión',
  report: 'Informe',
  diagram: 'Diagrama',
  other: 'Otro',
};

const DELIVERABLE_STATUS_LABELS: Record<DeliverableStatus, string> = {
  pending: 'Pendiente',
  in_progress: 'En progreso',
  submitted: 'Entregado',
  approved: 'Terminado / Aprobado',
  late: 'Atrasado',
};

const PRIORITY_COLORS: Record<Priority, string> = {
  low: '#94a3b8',
  medium: '#3b82f6',
  high: '#f59e0b',
  urgent: '#ef4444',
};

export default function ProjectDetailPage() {
  const params = useParams();
  const router = useRouter();
  const projectId = String(params.id);
  const { notify, handleRpgOutcome } = useApp();

  const [project, setProject] = useState<EnrichedProject | null>(null);
  const [linkedTasks, setLinkedTasks] = useState<Task[]>([]);
  const [tab, setTab] = useState<
    'overview' | 'tasks' | 'deliverables' | 'documents' | 'repos' | 'attachments'
  >('overview');

  // Quick Task inside Project (creates in Global Task Manager!)
  const [newTaskTitle, setNewTaskTitle] = useState('');

  // Project Edit Modal
  const [editProjectOpen, setEditProjectOpen] = useState(false);
  const [projForm, setProjForm] = useState<Partial<Project>>({});
  const [teamInput, setTeamInput] = useState('');

  // Deliverable Create/Edit Modal
  const [delivModal, setDelivModal] = useState(false);
  const [editingDeliv, setEditingDeliv] = useState<ProjectDeliverable | null>(null);
  const [delivForm, setDelivForm] = useState<Partial<ProjectDeliverable>>({
    name: '',
    description: '',
    dueDate: '',
    status: 'pending',
    priority: 'medium',
    progress: 0,
  });

  // Document Create/Edit Modal
  const [docModal, setDocModal] = useState(false);
  const [editingDoc, setEditingDoc] = useState<ProjectDocument | null>(null);
  const [docForm, setDocForm] = useState<Partial<ProjectDocument>>({
    name: '',
    type: 'report',
    description: '',
    localPath: '',
    externalUrl: '',
  });

  // Repo Create Modal
  const [repoModal, setRepoModal] = useState(false);
  const [repoForm, setRepoForm] = useState<Partial<ProjectRepository>>({
    name: '',
    url: '',
    defaultBranch: 'main',
    localRootPath: '',
    frontendPath: '',
    backendPath: '',
    docsPath: '',
  });

  const load = useCallback(async () => {
    const [p, t] = await Promise.all([
      api.getProject(projectId),
      api.getTasks({ projectId }),
    ]);
    setProject(p);
    setLinkedTasks(t);
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  const copyText = (text: string, label = 'Copiado al portapapeles') => {
    navigator.clipboard.writeText(text);
    notify({ title: label });
  };

  const openEditProject = () => {
    if (!project) return;
    setProjForm({
      name: project.name,
      description: project.description || '',
      status: project.status,
      priority: project.priority,
      dueDate: project.dueDate ? project.dueDate.slice(0, 10) : '',
      supervisor: project.supervisor || '',
      notes: project.notes || '',
    });
    setTeamInput((project.teamMembers || []).join(', '));
    setEditProjectOpen(true);
  };

  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project) return;
    const res = await api.updateProject(project.id, {
      ...projForm,
      dueDate: projForm.dueDate || null,
      teamMembers: teamInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    });
    handleRpgOutcome(res.rpgOutcome);
    notify({ title: 'Proyecto actualizado' });
    setEditProjectOpen(false);
    await load();
  };

  const handleToggleProjectComplete = async () => {
    if (!project) return;
    const nextStatus: ProjectStatus =
      project.status === 'completed' ? 'in_progress' : 'completed';
    const res = await api.updateProject(project.id, { status: nextStatus });
    handleRpgOutcome(res.rpgOutcome);
    await load();
  };

  const handleAddLinkedTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim() || !project) return;
    await api.createTask({
      title: newTaskTitle.trim(),
      projectId: project.id,
      subjectId: project.subjectId || null,
      status: 'todo',
    });
    setNewTaskTitle('');
    notify({
      title: 'Tarea creada en el Gestor Global y vinculada a este proyecto',
    });
    await load();
  };

  // Deliverable handlers
  const openCreateDeliverable = () => {
    setEditingDeliv(null);
    setDelivForm({
      name: '',
      description: '',
      dueDate: '',
      status: 'pending',
      priority: 'medium',
      progress: 0,
    });
    setDelivModal(true);
  };

  const openEditDeliverable = (d: ProjectDeliverable) => {
    setEditingDeliv(d);
    setDelivForm({
      name: d.name,
      description: d.description || '',
      dueDate: d.dueDate ? d.dueDate.slice(0, 10) : '',
      status: d.status,
      priority: d.priority || 'medium',
      progress: d.progress,
    });
    setDelivModal(true);
  };

  const handleSaveDeliverable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || !delivForm.name?.trim()) return;
    const status = (delivForm.status || 'pending') as DeliverableStatus;
    const payload: Partial<ProjectDeliverable> = {
      name: delivForm.name.trim(),
      description: delivForm.description || '',
      dueDate: delivForm.dueDate || null,
      status,
      priority: (delivForm.priority || 'medium') as Priority,
      ...(status === 'in_progress'
        ? { progress: Number(delivForm.progress || 50) }
        : {}),
    };

    if (editingDeliv) {
      const res = await api.updateDeliverable(project.id, editingDeliv.id, payload);
      handleRpgOutcome(res.rpgOutcome);
      notify({ title: 'Entregable actualizado' });
    } else {
      const res = await api.addDeliverable(project.id, payload);
      handleRpgOutcome(res.rpgOutcome);
      notify({ title: 'Entregable creado' });
    }
    setDelivModal(false);
    setEditingDeliv(null);
    await load();
  };

  const handleDeliverableStatusChange = async (
    delivId: string,
    status: DeliverableStatus,
  ) => {
    if (!project) return;
    const res = await api.updateDeliverable(project.id, delivId, { status });
    handleRpgOutcome(res.rpgOutcome);
    await load();
  };

  const handleDeleteDeliverable = async (delivId: string) => {
    if (!project) return;
    const res = await api.deleteDeliverable(project.id, delivId);
    handleRpgOutcome(res.rpgOutcome);
    notify({ title: 'Entregable eliminado' });
    await load();
  };

  // Document handlers
  const openCreateDocument = () => {
    setEditingDoc(null);
    setDocForm({
      name: '',
      type: 'report',
      description: '',
      localPath: '',
      externalUrl: '',
    });
    setDocModal(true);
  };

  const openEditDocument = (doc: ProjectDocument) => {
    setEditingDoc(doc);
    setDocForm({
      name: doc.name,
      type: doc.type,
      description: doc.description || '',
      localPath: doc.localPath || '',
      externalUrl: doc.externalUrl || '',
    });
    setDocModal(true);
  };

  const handleSaveDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!project || !docForm.name?.trim()) return;
    if (editingDoc) {
      await api.updateDocument(project.id, editingDoc.id, docForm);
      notify({ title: 'Documento actualizado' });
    } else {
      await api.addDocument(project.id, docForm);
      notify({ title: 'Documento vinculado' });
    }
    setDocModal(false);
    setEditingDoc(null);
    await load();
  };

  const handleOpenFile = async (localPath: string) => {
    try {
      await api.openFile(localPath);
    } catch (e) {
      notify({ title: (e as Error).message, variant: 'warning' });
    }
  };

  const handleRevealFile = async (localPath: string) => {
    try {
      await api.revealFile(localPath);
    } catch (e) {
      notify({ title: (e as Error).message, variant: 'warning' });
    }
  };

  const handleOpenExplorer = async (localPath: string) => {
    try {
      await api.openExplorer(localPath);
    } catch (e) {
      notify({ title: (e as Error).message, variant: 'warning' });
    }
  };

  if (!project) {
    return (
      <div className="py-20 text-center text-sm text-[var(--ql-muted)]">
        Cargando tablero del proyecto...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <Link
            href="/projects"
            className="inline-flex items-center gap-1 text-xs text-[var(--ql-muted)] hover:text-white"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Volver a proyectos
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-heading text-2xl font-bold">{project.name}</h1>
            <Badge>{PROJECT_STATUS_LABELS[project.status]}</Badge>
            <Badge color={PRIORITY_COLORS[project.priority]}>
              Prioridad: {PRIORITY_LABELS[project.priority]}
            </Badge>
          </div>
          {project.description && (
            <p className="text-sm text-[var(--ql-muted)] max-w-2xl">
              {project.description}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--ql-muted)] pt-1">
            {project.supervisor && (
              <span>
                Supervisor: <strong className="text-white">{project.supervisor}</strong>
              </span>
            )}
            {project.dueDate && (
              <span className="text-amber-300">
                Fecha límite: {formatBogotaDate(project.dueDate)}
              </span>
            )}
            {project.teamMembers?.length > 0 && (
              <span className="inline-flex items-center gap-1">
                <Users className="w-3.5 h-3.5" />
                {project.teamMembers.join(', ')}
              </span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={openEditProject}>
            <Edit3 className="w-4 h-4" /> Editar Proyecto
          </Button>
          <Button
            variant={project.status === 'completed' ? 'secondary' : 'primary'}
            onClick={handleToggleProjectComplete}
          >
            {project.status === 'completed' ? (
              <>
                <RotateCcw className="w-4 h-4" /> Reabrir Proyecto
              </>
            ) : (
              <>
                <CheckCircle2 className="w-4 h-4" /> Marcar Completado
              </>
            )}
          </Button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <div className="text-xs text-[var(--ql-muted)] mb-1">Progreso general</div>
          <div className="font-heading text-2xl font-bold mb-2">
            {project.computedProgress}%
          </div>
          <ProgressBar value={project.computedProgress} />
        </Card>
        <Card>
          <div className="text-xs text-[var(--ql-muted)]">Tareas globales</div>
          <div className="font-heading text-2xl font-bold mt-1">
            {project.completedTaskCount}/{project.linkedTaskCount}
          </div>
        </Card>
        <Card>
          <div className="text-xs text-[var(--ql-muted)]">Entregables</div>
          <div className="font-heading text-2xl font-bold mt-1">
            {
              project.deliverables.filter(
                (d) => d.status === 'approved' || d.status === 'submitted',
              ).length
            }
            /{project.deliverables.length}
          </div>
        </Card>
        <Card>
          <div className="text-xs text-[var(--ql-muted)]">Tiempo enfocado</div>
          <div className="font-heading text-2xl font-bold mt-1 text-[var(--ql-secondary)]">
            {formatDurationSeconds(project.totalFocusSeconds)}
          </div>
        </Card>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['overview', 'Resumen'],
            ['deliverables', `Entregables (${project.deliverables.length})`],
            ['tasks', `Tareas (${linkedTasks.length})`],
            ['documents', `Documentación (${project.documents.length})`],
            ['repos', `Repositorios (${project.repositories.length})`],
            ['attachments', 'Adjuntos'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
              tab === id
                ? 'bg-[var(--ql-primary)] text-white'
                : 'bg-[var(--ql-surface-2)] text-[var(--ql-muted)] hover:text-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* TAB: Overview */}
      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <Card className="space-y-3">
            <h2 className="font-heading font-semibold text-base">
              Estado de Entregables
            </h2>
            {project.deliverables.length === 0 ? (
              <p className="text-xs text-[var(--ql-muted)]">Sin entregables registrados.</p>
            ) : (
              project.deliverables.slice(0, 6).map((d) => (
                <div
                  key={d.id}
                  className="p-2.5 rounded-lg bg-black/25 border border-[var(--ql-border)] text-xs space-y-1.5"
                >
                  <div className="flex justify-between gap-2">
                    <span className="font-semibold text-white">{d.name}</span>
                    <span className="text-amber-300 shrink-0">
                      {formatBogotaDate(d.dueDate)} · {d.progress}%
                    </span>
                  </div>
                  <ProgressBar value={d.progress} />
                </div>
              ))
            )}
          </Card>

          <Card className="space-y-3">
            <h2 className="font-heading font-semibold text-base">
              Historial de Actividad
            </h2>
            <ul className="space-y-2 text-xs">
              {project.activityLog.slice(0, 10).map((entry) => (
                <li
                  key={entry.id}
                  className="flex justify-between gap-2 p-2 rounded-lg bg-black/25 border border-[var(--ql-border)]"
                >
                  <span>{entry.message}</span>
                  <span className="text-[var(--ql-muted)] shrink-0">
                    {formatBogotaDateTime(entry.timestamp)}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}

      {/* TAB: Deliverables */}
      {tab === 'deliverables' && (
        <Card className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="font-heading font-semibold text-base flex items-center gap-2">
              <Package className="w-4 h-4 text-[var(--ql-primary)]" /> Entregables
            </h2>
            <Button size="sm" onClick={openCreateDeliverable}>
              <Plus className="w-4 h-4" /> Nuevo Entregable
            </Button>
          </div>
          {project.deliverables.length === 0 ? (
            <p className="text-xs text-[var(--ql-muted)]">
              Crea entregables para calcular automáticamente el progreso real de tu
              proyecto.
            </p>
          ) : (
            project.deliverables.map((d) => (
              <div
                key={d.id}
                className="p-3.5 rounded-xl bg-black/25 border border-[var(--ql-border)] space-y-2.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-white text-sm">
                        {d.name}
                      </span>
                      <Badge color={PRIORITY_COLORS[d.priority || 'medium']}>
                        {PRIORITY_LABELS[d.priority || 'medium']}
                      </Badge>
                      <Badge>{d.progress}%</Badge>
                    </div>
                    {d.description && (
                      <p className="text-[var(--ql-muted)] mt-0.5">{d.description}</p>
                    )}
                    {d.dueDate && (
                      <div className="text-amber-300 mt-0.5">
                        Fecha límite: {formatBogotaDate(d.dueDate)}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <select
                      className={`${inputClass} py-1 text-xs w-40`}
                      value={d.status}
                      onChange={(e) =>
                        handleDeliverableStatusChange(
                          d.id,
                          e.target.value as DeliverableStatus,
                        )
                      }
                    >
                      {Object.entries(DELIVERABLE_STATUS_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                    <Button
                      size="sm"
                      variant="ghost"
                      title="Editar entregable"
                      onClick={() => openEditDeliverable(d)}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      title="Eliminar entregable"
                      onClick={() => handleDeleteDeliverable(d.id)}
                    >
                      <Trash2 className="w-3.5 h-3.5 text-red-400" />
                    </Button>
                  </div>
                </div>
                <ProgressBar value={d.progress} />
              </div>
            ))
          )}
        </Card>
      )}

      {/* TAB: Linked Global Tasks */}
      {tab === 'tasks' && (
        <Card className="space-y-4">
          <form onSubmit={handleAddLinkedTask} className="flex gap-2">
            <input
              className={inputClass}
              placeholder="Crear tarea vinculada a este proyecto (se sincroniza con el Gestor Global y Pomodoro)..."
              value={newTaskTitle}
              onChange={(e) => setNewTaskTitle(e.target.value)}
            />
            <Button type="submit">
              <Plus className="w-4 h-4" /> Agregar
            </Button>
          </form>
          <div className="space-y-2">
            {linkedTasks.map((t) => (
              <div
                key={t.id}
                className="flex items-center justify-between p-3 rounded-lg bg-black/25 border border-[var(--ql-border)] text-xs"
              >
                <div className="flex items-center gap-2">
                  <button
                    onClick={async () => {
                      const res = await api.updateTask(t.id, {
                        status: t.status === 'completed' ? 'todo' : 'completed',
                      });
                      handleRpgOutcome(res.rpgOutcome);
                      await load();
                    }}
                    className="cursor-pointer"
                  >
                    <CheckCircle2
                      className={`w-4 h-4 ${
                        t.status === 'completed'
                          ? 'text-emerald-400'
                          : 'text-[var(--ql-muted)]'
                      }`}
                    />
                  </button>
                  <span
                    className={
                      t.status === 'completed'
                        ? 'line-through text-[var(--ql-muted)]'
                        : ''
                    }
                  >
                    {t.title}
                  </span>
                  <Badge>{TASK_STATUS_LABELS[t.status]}</Badge>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => router.push(`/pomodoro?taskId=${t.id}`)}
                >
                  <Timer className="w-3.5 h-3.5 text-[var(--ql-secondary)]" />
                  Pomodoro
                </Button>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* TAB: Documents */}
      {tab === 'documents' && (
        <Card className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="font-heading font-semibold text-base flex items-center gap-2">
              <FileText className="w-4 h-4 text-[var(--ql-secondary)]" /> Documentación
            </h2>
            <Button size="sm" onClick={openCreateDocument}>
              <Plus className="w-4 h-4" /> Vincular Documento
            </Button>
          </div>
          {project.documents.length === 0 ? (
            <p className="text-xs text-[var(--ql-muted)]">
              Vincula archivos locales de Windows o URLs externas de tu proyecto.
            </p>
          ) : (
            project.documents.map((doc) => (
              <div
                key={doc.id}
                className="p-3 rounded-lg bg-black/25 border border-[var(--ql-border)] space-y-2 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge>{DOC_TYPE_LABELS[doc.type]}</Badge>
                    <span className="font-semibold text-white text-sm">{doc.name}</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {doc.localPath && (
                      <>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => handleOpenFile(doc.localPath!)}
                        >
                          Abrir archivo
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => handleRevealFile(doc.localPath!)}
                        >
                          <FolderOpen className="w-3.5 h-3.5" /> Abrir explorador
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          title="Copiar ruta"
                          onClick={() => copyText(doc.localPath!, 'Ruta copiada')}
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </Button>
                      </>
                    )}
                    {doc.externalUrl && (
                      <a href={doc.externalUrl} target="_blank" rel="noreferrer">
                        <Button size="sm" variant="secondary">
                          <ExternalLink className="w-3.5 h-3.5" /> Abrir URL
                        </Button>
                      </a>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      title="Editar documento"
                      onClick={() => openEditDocument(doc)}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      title="Eliminar registro"
                      onClick={async () => {
                        await api.deleteDocument(project.id, doc.id);
                        notify({ title: 'Documento desvinculado' });
                        await load();
                      }}
                    >
                      <Trash2 className="w-3.5 h-3.5 text-red-400" />
                    </Button>
                  </div>
                </div>
                {doc.description && (
                  <p className="text-[var(--ql-muted)]">{doc.description}</p>
                )}
                {doc.localPath && (
                  <code className="block text-[11px] text-[var(--ql-muted)] break-all">
                    {doc.localPath}
                  </code>
                )}
              </div>
            ))
          )}
        </Card>
      )}

      {/* TAB: Repositories */}
      {tab === 'repos' && (
        <Card className="space-y-4">
          <div className="flex justify-between items-center">
            <h2 className="font-heading font-semibold text-base flex items-center gap-2">
              <GitBranch className="w-4 h-4 text-[var(--ql-primary)]" /> Repositorios y
              Código Fuente
            </h2>
            <Button size="sm" onClick={() => setRepoModal(true)}>
              <Plus className="w-4 h-4" /> Vincular Repositorio
            </Button>
          </div>
          {project.repositories.map((repo) => (
            <div
              key={repo.id}
              className="p-3 rounded-lg bg-black/25 border border-[var(--ql-border)] space-y-2 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-white text-sm">{repo.name}</span>
                  <Badge>{repo.defaultBranch}</Badge>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {repo.url && (
                    <a href={repo.url} target="_blank" rel="noreferrer">
                      <Button size="sm" variant="secondary">
                        <ExternalLink className="w-3.5 h-3.5" /> Abrir Repo
                      </Button>
                    </a>
                  )}
                  {repo.localRootPath && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handleOpenExplorer(repo.localRootPath!)}
                    >
                      <FolderOpen className="w-3.5 h-3.5" /> Abrir carpeta local
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await api.deleteRepository(project.id, repo.id);
                      await load();
                    }}
                  >
                    <Trash2 className="w-3.5 h-3.5 text-red-400" />
                  </Button>
                </div>
              </div>
              {repo.localRootPath && (
                <div className="text-[11px] text-[var(--ql-muted)]">
                  Raíz local: <code>{repo.localRootPath}</code>
                </div>
              )}
            </div>
          ))}
        </Card>
      )}

      {/* TAB: Attachments */}
      {tab === 'attachments' && (
        <Card className="space-y-4">
          <h2 className="font-heading font-semibold text-base flex items-center gap-2">
            <Paperclip className="w-4 h-4 text-[var(--ql-secondary)]" /> Archivos
            Adjuntos del Proyecto
          </h2>
          <AttachmentsPanel entityType="project" entityId={project.id} />
        </Card>
      )}

      {/* Edit Project Modal */}
      <Modal
        open={editProjectOpen}
        onClose={() => setEditProjectOpen(false)}
        title="Editar Proyecto"
      >
        <form onSubmit={handleSaveProject} className="space-y-3">
          <div>
            <label className="block text-xs text-[var(--ql-muted)] mb-1">Nombre *</label>
            <input
              required
              className={inputClass}
              value={projForm.name || ''}
              onChange={(e) => setProjForm({ ...projForm, name: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--ql-muted)] mb-1">Descripción</label>
            <textarea
              rows={2}
              className={inputClass}
              value={projForm.description || ''}
              onChange={(e) => setProjForm({ ...projForm, description: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">Estado</label>
              <select
                className={inputClass}
                value={projForm.status || 'planning'}
                onChange={(e) =>
                  setProjForm({ ...projForm, status: e.target.value as ProjectStatus })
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
                value={projForm.priority || 'medium'}
                onChange={(e) =>
                  setProjForm({ ...projForm, priority: e.target.value as Priority })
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
                Fecha límite
              </label>
              <input
                type="date"
                className={inputClass}
                value={projForm.dueDate || ''}
                onChange={(e) => setProjForm({ ...projForm, dueDate: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">
                Profesor / Supervisor
              </label>
              <input
                className={inputClass}
                value={projForm.supervisor || ''}
                onChange={(e) => setProjForm({ ...projForm, supervisor: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-[var(--ql-muted)] mb-1">
              Integrantes del equipo (separados por coma)
            </label>
            <input
              className={inputClass}
              value={teamInput}
              onChange={(e) => setTeamInput(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setEditProjectOpen(false)}
            >
              Cancelar
            </Button>
            <Button type="submit">Guardar cambios</Button>
          </div>
        </form>
      </Modal>

      {/* Deliverable Create / Edit Modal */}
      <Modal
        open={delivModal}
        onClose={() => {
          setDelivModal(false);
          setEditingDeliv(null);
        }}
        title={editingDeliv ? 'Editar Entregable' : 'Nuevo Entregable'}
      >
        <form onSubmit={handleSaveDeliverable} className="space-y-3">
          <div>
            <label className="block text-xs text-[var(--ql-muted)] mb-1">Nombre *</label>
            <input
              required
              className={inputClass}
              value={delivForm.name || ''}
              onChange={(e) => setDelivForm({ ...delivForm, name: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--ql-muted)] mb-1">
              Descripción
            </label>
            <textarea
              rows={2}
              className={inputClass}
              value={delivForm.description || ''}
              onChange={(e) =>
                setDelivForm({ ...delivForm, description: e.target.value })
              }
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">Estado</label>
              <select
                className={inputClass}
                value={delivForm.status || 'pending'}
                onChange={(e) =>
                  setDelivForm({
                    ...delivForm,
                    status: e.target.value as DeliverableStatus,
                  })
                }
              >
                {Object.entries(DELIVERABLE_STATUS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">
                Prioridad
              </label>
              <select
                className={inputClass}
                value={delivForm.priority || 'medium'}
                onChange={(e) =>
                  setDelivForm({
                    ...delivForm,
                    priority: e.target.value as Priority,
                  })
                }
              >
                {Object.entries(PRIORITY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">
                Fecha límite
              </label>
              <input
                type="date"
                className={inputClass}
                value={delivForm.dueDate || ''}
                onChange={(e) =>
                  setDelivForm({ ...delivForm, dueDate: e.target.value })
                }
              />
            </div>
          </div>

          {delivForm.status === 'in_progress' && (
            <div>
              <div className="flex justify-between text-xs text-[var(--ql-muted)] mb-1">
                <span>Avance parcial</span>
                <span>{delivForm.progress || 50}%</span>
              </div>
              <input
                type="range"
                min={5}
                max={95}
                step={5}
                className="w-full accent-[var(--ql-primary)]"
                value={delivForm.progress || 50}
                onChange={(e) =>
                  setDelivForm({ ...delivForm, progress: Number(e.target.value) })
                }
              />
            </div>
          )}

          {editingDeliv && (
            <div className="pt-3 border-t border-[var(--ql-border)] space-y-2">
              <p className="text-xs font-semibold text-white">
                Adjuntos de este entregable
              </p>
              <AttachmentsPanel
                entityType="deliverable"
                entityId={editingDeliv.id}
                compact
              />
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setDelivModal(false);
                setEditingDeliv(null);
              }}
            >
              Cancelar
            </Button>
            <Button type="submit">
              {editingDeliv ? 'Guardar cambios' : 'Crear entregable'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Document Create / Edit Modal */}
      <Modal
        open={docModal}
        onClose={() => {
          setDocModal(false);
          setEditingDoc(null);
        }}
        title={editingDoc ? 'Editar Documento Registrado' : 'Vincular Documento'}
      >
        <form onSubmit={handleSaveDocument} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">Nombre *</label>
              <input
                required
                className={inputClass}
                value={docForm.name || ''}
                onChange={(e) => setDocForm({ ...docForm, name: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">Tipo</label>
              <select
                className={inputClass}
                value={docForm.type}
                onChange={(e) =>
                  setDocForm({ ...docForm, type: e.target.value as ProjectDocumentType })
                }
              >
                {Object.entries(DOC_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs text-[var(--ql-muted)] mb-1">Descripción</label>
            <textarea
              rows={2}
              className={inputClass}
              value={docForm.description || ''}
              onChange={(e) => setDocForm({ ...docForm, description: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--ql-muted)] mb-1">
              Ruta local en Windows (ej. E:\PersonalAccount\UdeA\Anteproyecto.pdf)
            </label>
            <input
              className={inputClass}
              value={docForm.localPath || ''}
              onChange={(e) => setDocForm({ ...docForm, localPath: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--ql-muted)] mb-1">
              URL externa (opcional)
            </label>
            <input
              className={inputClass}
              value={docForm.externalUrl || ''}
              onChange={(e) => setDocForm({ ...docForm, externalUrl: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setDocModal(false);
                setEditingDoc(null);
              }}
            >
              Cancelar
            </Button>
            <Button type="submit">
              {editingDoc ? 'Guardar cambios' : 'Vincular'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Repo Modal */}
      <Modal open={repoModal} onClose={() => setRepoModal(false)} title="Vincular Repositorio">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await api.addRepository(project.id, repoForm);
            setRepoModal(false);
            await load();
          }}
          className="space-y-3"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">Nombre *</label>
              <input
                required
                className={inputClass}
                value={repoForm.name || ''}
                onChange={(e) => setRepoForm({ ...repoForm, name: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">Rama principal</label>
              <input
                className={inputClass}
                value={repoForm.defaultBranch || 'main'}
                onChange={(e) =>
                  setRepoForm({ ...repoForm, defaultBranch: e.target.value })
                }
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-[var(--ql-muted)] mb-1">
              URL (GitHub / GitLab / etc.)
            </label>
            <input
              className={inputClass}
              value={repoForm.url || ''}
              onChange={(e) => setRepoForm({ ...repoForm, url: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-xs text-[var(--ql-muted)] mb-1">
              Carpeta raíz local en Windows
            </label>
            <input
              className={inputClass}
              value={repoForm.localRootPath || ''}
              onChange={(e) =>
                setRepoForm({ ...repoForm, localRootPath: e.target.value })
              }
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setRepoModal(false)}>
              Cancelar
            </Button>
            <Button type="submit">Guardar</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
