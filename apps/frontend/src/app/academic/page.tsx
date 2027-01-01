'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Plus,
  ExternalLink,
  Trash2,
  Clock,
  BookOpen,
  CalendarDays,
  GraduationCap,
  Edit3,
} from 'lucide-react';
import type {
  AcademicCalendarEvent,
  AcademicEventCategory,
  ClassModality,
  Semester,
  SemesterStatus,
  Subject,
  SubjectEnrollmentStatus,
  WeeklyScheduleSlot,
} from '@questlog/shared';
import { UNIVERSITY_QUICK_LINKS } from '@questlog/shared';
import { api } from '@/lib/api';
import { useApp } from '@/components/shared/AppProvider';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Modal,
  inputClass,
} from '@/components/ui/Primitives';
import {
  ACADEMIC_CATEGORY_LABELS,
  ENROLLMENT_STATUS_LABELS,
  formatBogotaDate,
  SEMESTER_STATUS_LABELS,
  WEEKDAY_LABELS,
} from '@/lib/format';

export default function AcademicPage() {
  const { notify, refreshRpg } = useApp();
  const [tab, setTab] = useState<'semesters' | 'subjects' | 'calendar'>('subjects');
  const [semesters, setSemesters] = useState<
    (Semester & { totalCredits: number; subjectCount: number })[]
  >([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [selectedSemesterId, setSelectedSemesterId] = useState<string>('');

  // Semester Modal
  const [semModalOpen, setSemModalOpen] = useState(false);
  const [semForm, setSemForm] = useState<Partial<Semester>>({
    name: '2027-1',
    academicYear: 2027,
    academicPeriod: '1',
    startDate: '2027-02-01',
    endDate: '2027-06-30',
    status: 'active',
    notes: '',
  });

  // Subject Modal
  const [subjModalOpen, setSubjModalOpen] = useState(false);
  const [editingSubj, setEditingSubj] = useState<Subject | null>(null);
  const [subjForm, setSubjForm] = useState<Partial<Subject>>({
    name: '',
    courseCode: '',
    credits: 3,
    professor: '',
    professorEmail: '',
    meetingUrl: '',
    location: '',
    description: '',
    notes: '',
    color: '#06b6d4',
    enrollmentStatus: 'enrolled',
    schedules: [],
  });

  // Academic Event Modal
  const [evModalOpen, setEvModalOpen] = useState(false);
  const [evForm, setEvForm] = useState<Partial<AcademicCalendarEvent>>({
    name: '',
    startDate: new Date().toISOString().slice(0, 10),
    endDate: '',
    category: 'classes_start',
    color: '#a855f7',
    description: '',
  });

  const load = useCallback(async () => {
    const [sems, subjs] = await Promise.all([
      api.getSemesters(),
      api.getSubjects(),
    ]);
    setSemesters(sems);
    setSubjects(subjs);
    if (!selectedSemesterId && sems.length > 0) {
      const active = sems.find((s) => s.status === 'active') || sems[0];
      setSelectedSemesterId(active.id);
    }
  }, [selectedSemesterId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSaveSemester = async (e: React.FormEvent) => {
    e.preventDefault();
    await api.createSemester(semForm);
    notify({ title: 'Semestre creado correctamente' });
    setSemModalOpen(false);
    await load();
  };

  const openCreateSubject = () => {
    setEditingSubj(null);
    setSubjForm({
      semesterId: selectedSemesterId || semesters[0]?.id || '',
      name: '',
      courseCode: '',
      credits: 3,
      professor: '',
      professorEmail: '',
      meetingUrl: '',
      location: '',
      description: '',
      notes: '',
      color: '#06b6d4',
      enrollmentStatus: 'enrolled',
      schedules: [
        {
          id: `tmp-${Date.now()}`,
          weekday: 1,
          startTime: '08:00',
          endTime: '10:00',
          location: '',
          modality: 'in_person',
        },
      ],
    });
    setSubjModalOpen(true);
  };

  const openEditSubject = (s: Subject) => {
    setEditingSubj(s);
    setSubjForm({ ...s });
    setSubjModalOpen(true);
  };

  const addScheduleSlot = () => {
    setSubjForm((prev) => ({
      ...prev,
      schedules: [
        ...(prev.schedules || []),
        {
          id: `tmp-${Date.now()}-${Math.random()}`,
          weekday: 3,
          startTime: '10:00',
          endTime: '12:00',
          location: prev.location || '',
          modality: 'in_person',
        },
      ],
    }));
  };

  const updateScheduleSlot = (
    idx: number,
    patch: Partial<WeeklyScheduleSlot>,
  ) => {
    setSubjForm((prev) => {
      const list = [...(prev.schedules || [])];
      list[idx] = { ...list[idx], ...patch };
      return { ...prev, schedules: list };
    });
  };

  const removeScheduleSlot = (idx: number) => {
    setSubjForm((prev) => ({
      ...prev,
      schedules: (prev.schedules || []).filter((_, i) => i !== idx),
    }));
  };

  const handleSaveSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjForm.name?.trim()) return;
    if (editingSubj) {
      await api.updateSubject(editingSubj.id, subjForm);
      notify({ title: 'Materia actualizada' });
    } else {
      await api.createSubject(subjForm);
      notify({ title: 'Materia registrada' });
      refreshRpg();
    }
    setSubjModalOpen(false);
    await load();
  };

  const handleSaveAcademicEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    const semId = selectedSemesterId || semesters[0]?.id;
    if (!semId) {
      notify({
        title: 'Crea un semestre primero',
        variant: 'warning',
      });
      return;
    }
    await api.addAcademicEvent(semId, evForm);
    notify({ title: 'Evento académico agregado' });
    setEvModalOpen(false);
    await load();
  };

  const currentSemester = semesters.find((s) => s.id === selectedSemesterId);
  const visibleSubjects = selectedSemesterId
    ? subjects.filter((s) => s.semesterId === selectedSemesterId)
    : subjects;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-pixel text-[10px] text-[var(--ql-secondary)] uppercase">
            Universidad de Antioquia · Semestres y Horarios
          </p>
          <h1 className="font-heading text-2xl font-bold">Gestión Académica</h1>
        </div>

        {/* Prominent UdeA Quick Links */}
        <div className="flex flex-wrap gap-2">
          {UNIVERSITY_QUICK_LINKS.map((link) => (
            <a
              key={link.id}
              href={link.url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[var(--ql-secondary)]/15 border border-[var(--ql-secondary)]/45 text-white hover:bg-[var(--ql-secondary)]/25 transition"
            >
              <ExternalLink className="w-3.5 h-3.5 text-[var(--ql-secondary)]" />
              {link.label}
            </a>
          ))}
        </div>
      </div>

      {/* Tabs + Semester Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          {(
            [
              ['subjects', 'Materias y Horarios', BookOpen],
              ['semesters', 'Semestres', GraduationCap],
              ['calendar', 'Calendario Académico', CalendarDays],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
                tab === id
                  ? 'bg-[var(--ql-primary)] text-white'
                  : 'bg-[var(--ql-surface-2)] text-[var(--ql-muted)] hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4" />
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {semesters.length > 0 && (
            <select
              className={`${inputClass} w-48 text-xs`}
              value={selectedSemesterId}
              onChange={(e) => setSelectedSemesterId(e.target.value)}
            >
              <option value="">Todos los semestres</option>
              {semesters.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({SEMESTER_STATUS_LABELS[s.status]})
                </option>
              ))}
            </select>
          )}
          {tab === 'semesters' && (
            <Button onClick={() => setSemModalOpen(true)}>
              <Plus className="w-4 h-4" /> Nuevo Semestre
            </Button>
          )}
          {tab === 'subjects' && (
            <Button onClick={openCreateSubject}>
              <Plus className="w-4 h-4" /> Nueva Materia
            </Button>
          )}
          {tab === 'calendar' && (
            <Button onClick={() => setEvModalOpen(true)}>
              <Plus className="w-4 h-4" /> Nuevo Evento Académico
            </Button>
          )}
        </div>
      </div>

      {/* TAB: Semesters */}
      {tab === 'semesters' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {semesters.length === 0 ? (
            <div className="col-span-full">
              <EmptyState
                icon={<GraduationCap className="w-10 h-10" />}
                title="Aún no hay semestres registrados"
                description="Crea tu semestre académico actual para organizar tus materias, créditos y calendario oficial."
                action={
                  <Button onClick={() => setSemModalOpen(true)}>
                    <Plus className="w-4 h-4" /> Crear primer semestre
                  </Button>
                }
              />
            </div>
          ) : (
            semesters.map((sem) => (
              <Card key={sem.id} className="space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <h3 className="font-heading text-lg font-bold">{sem.name}</h3>
                    <p className="text-xs text-[var(--ql-muted)]">
                      {formatBogotaDate(sem.startDate)} — {formatBogotaDate(sem.endDate)}
                    </p>
                  </div>
                  <Badge
                    color={
                      sem.status === 'active'
                        ? '#10b981'
                        : sem.status === 'upcoming'
                          ? '#06b6d4'
                          : '#94a3b8'
                    }
                  >
                    {SEMESTER_STATUS_LABELS[sem.status]}
                  </Badge>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-lg bg-black/25 border border-[var(--ql-border)]">
                    <div className="text-[var(--ql-muted)]">Materias</div>
                    <div className="font-heading text-lg font-bold">
                      {sem.subjectCount}
                    </div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-black/25 border border-[var(--ql-border)]">
                    <div className="text-[var(--ql-muted)]">Créditos</div>
                    <div className="font-heading text-lg font-bold text-[var(--ql-secondary)]">
                      {sem.totalCredits}
                    </div>
                  </div>
                </div>

                {sem.notes && (
                  <p className="text-xs text-[var(--ql-muted)]">{sem.notes}</p>
                )}

                <div className="flex justify-end pt-2 border-t border-[var(--ql-border)]">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await api.deleteSemester(sem.id);
                      await load();
                    }}
                  >
                    <Trash2 className="w-3.5 h-3.5 text-red-400" />
                  </Button>
                </div>
              </Card>
            ))
          )}
        </div>
      )}

      {/* TAB: Subjects */}
      {tab === 'subjects' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleSubjects.length === 0 ? (
            <div className="col-span-full">
              <EmptyState
                icon={<BookOpen className="w-10 h-10" />}
                title="No hay materias registradas"
                description="Agrega tus materias con sus créditos, docente y horarios semanales para que aparezcan automáticamente en el calendario."
                action={
                  <Button onClick={openCreateSubject}>
                    <Plus className="w-4 h-4" /> Registrar materia
                  </Button>
                }
              />
            </div>
          ) : (
            visibleSubjects.map((subj) => (
              <Card key={subj.id} className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="w-3.5 h-10 rounded-full shrink-0"
                      style={{ backgroundColor: subj.color }}
                    />
                    <div>
                      <h3 className="font-heading text-base font-bold">
                        {subj.name}
                      </h3>
                      <p className="text-xs text-[var(--ql-muted)]">
                        {subj.courseCode ? `${subj.courseCode} · ` : ''}
                        {subj.credits} créditos · {subj.professor || 'Docente sin asignar'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <Badge>
                      {ENROLLMENT_STATUS_LABELS[subj.enrollmentStatus]}
                    </Badge>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => openEditSubject(subj)}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        await api.deleteSubject(subj.id);
                        await load();
                      }}
                    >
                      <Trash2 className="w-3.5 h-3.5 text-red-400" />
                    </Button>
                  </div>
                </div>

                {subj.schedules.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="font-pixel text-[10px] text-[var(--ql-secondary)]">
                      HORARIOS SEMANALES
                    </p>
                    {subj.schedules.map((slot) => (
                      <div
                        key={slot.id}
                        className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-black/25 border border-[var(--ql-border)] text-xs"
                      >
                        <span className="flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-[var(--ql-primary)]" />
                          <strong>{WEEKDAY_LABELS[slot.weekday]}</strong>{' '}
                          {slot.startTime}–{slot.endTime}
                        </span>
                        <span className="text-[var(--ql-muted)]">
                          {slot.modality === 'online' ? 'Virtual' : 'Presencial'}{' '}
                          {slot.location ? `· ${slot.location}` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {subj.meetingUrl && (
                  <a
                    href={subj.meetingUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 text-xs text-[var(--ql-secondary)] hover:underline"
                  >
                    <ExternalLink className="w-3.5 h-3.5" /> Enlace de clase virtual
                  </a>
                )}
              </Card>
            ))
          )}
        </div>
      )}

      {/* TAB: Academic Calendar */}
      {tab === 'calendar' && (
        <Card className="space-y-4">
          <h2 className="font-heading text-base font-semibold">
            Eventos del Calendario Académico{' '}
            {currentSemester ? `— ${currentSemester.name}` : ''}
          </h2>
          {!currentSemester || currentSemester.academicEvents.length === 0 ? (
            <p className="text-xs text-[var(--ql-muted)]">
              No hay fechas académicas registradas en este semestre (matrícula, ajustes,
              40%, exámenes finales, habilitaciones, etc.).
            </p>
          ) : (
            <div className="space-y-2">
              {currentSemester.academicEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-center justify-between p-3 rounded-lg bg-black/25 border border-[var(--ql-border)] text-xs"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: ev.color }}
                    />
                    <div>
                      <div className="font-semibold text-white">{ev.name}</div>
                      <div className="text-[var(--ql-muted)]">
                        {ACADEMIC_CATEGORY_LABELS[ev.category]} ·{' '}
                        {formatBogotaDate(ev.startDate)}
                        {ev.endDate ? ` hasta ${formatBogotaDate(ev.endDate)}` : ''}
                      </div>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await api.deleteAcademicEvent(currentSemester.id, ev.id);
                      await load();
                    }}
                  >
                    <Trash2 className="w-3.5 h-3.5 text-red-400" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {/* Semester Modal */}
      <Modal
        open={semModalOpen}
        onClose={() => setSemModalOpen(false)}
        title="Nuevo Semestre Académico"
      >
        <form onSubmit={handleSaveSemester} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">Nombre *</label>
              <input
                required
                className={inputClass}
                value={semForm.name || ''}
                onChange={(e) => setSemForm({ ...semForm, name: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">Estado</label>
              <select
                className={inputClass}
                value={semForm.status || 'active'}
                onChange={(e) =>
                  setSemForm({ ...semForm, status: e.target.value as SemesterStatus })
                }
              >
                <option value="upcoming">Próximo</option>
                <option value="active">Activo</option>
                <option value="completed">Finalizado</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">Fecha inicio</label>
              <input
                type="date"
                className={inputClass}
                value={semForm.startDate || ''}
                onChange={(e) => setSemForm({ ...semForm, startDate: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">Fecha fin</label>
              <input
                type="date"
                className={inputClass}
                value={semForm.endDate || ''}
                onChange={(e) => setSemForm({ ...semForm, endDate: e.target.value })}
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-[var(--ql-muted)] mb-1">Notas personales</label>
            <textarea
              rows={2}
              className={inputClass}
              value={semForm.notes || ''}
              onChange={(e) => setSemForm({ ...semForm, notes: e.target.value })}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setSemModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit">Guardar semestre</Button>
          </div>
        </form>
      </Modal>

      {/* Subject Modal */}
      <Modal
        open={subjModalOpen}
        onClose={() => setSubjModalOpen(false)}
        title={editingSubj ? 'Editar Materia' : 'Nueva Materia'}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSaveSubject} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">Nombre *</label>
              <input
                required
                className={inputClass}
                value={subjForm.name || ''}
                onChange={(e) => setSubjForm({ ...subjForm, name: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">Código</label>
              <input
                className={inputClass}
                placeholder="Ej. ING-401"
                value={subjForm.courseCode || ''}
                onChange={(e) => setSubjForm({ ...subjForm, courseCode: e.target.value })}
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">Semestre</label>
              <select
                className={inputClass}
                value={subjForm.semesterId || ''}
                onChange={(e) => setSubjForm({ ...subjForm, semesterId: e.target.value })}
              >
                <option value="">Sin semestre</option>
                {semesters.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">Créditos</label>
              <input
                type="number"
                min={0}
                max={20}
                className={inputClass}
                value={subjForm.credits ?? 3}
                onChange={(e) =>
                  setSubjForm({ ...subjForm, credits: Number(e.target.value) })
                }
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">Color</label>
              <input
                type="color"
                className={`${inputClass} h-9 p-1`}
                value={subjForm.color || '#06b6d4'}
                onChange={(e) => setSubjForm({ ...subjForm, color: e.target.value })}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">Docente</label>
              <input
                className={inputClass}
                value={subjForm.professor || ''}
                onChange={(e) => setSubjForm({ ...subjForm, professor: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">
                Estado de matrícula
              </label>
              <select
                className={inputClass}
                value={subjForm.enrollmentStatus || 'enrolled'}
                onChange={(e) =>
                  setSubjForm({
                    ...subjForm,
                    enrollmentStatus: e.target.value as SubjectEnrollmentStatus,
                  })
                }
              >
                {Object.entries(ENROLLMENT_STATUS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">Aula / Ubicación</label>
              <input
                className={inputClass}
                value={subjForm.location || ''}
                onChange={(e) => setSubjForm({ ...subjForm, location: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">
                URL de reunión virtual
              </label>
              <input
                className={inputClass}
                value={subjForm.meetingUrl || ''}
                onChange={(e) => setSubjForm({ ...subjForm, meetingUrl: e.target.value })}
              />
            </div>
          </div>

          {/* Weekly Schedule Slots */}
          <div className="pt-2 border-t border-[var(--ql-border)] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold">Horarios semanales</span>
              <Button type="button" size="sm" variant="secondary" onClick={addScheduleSlot}>
                <Plus className="w-3.5 h-3.5" /> Agregar franja
              </Button>
            </div>
            {(subjForm.schedules || []).map((slot, idx) => (
              <div
                key={slot.id}
                className="grid grid-cols-12 gap-2 items-center p-2 rounded-lg bg-black/25 border border-[var(--ql-border)]"
              >
                <select
                  className={`${inputClass} col-span-3 text-xs py-1.5`}
                  value={slot.weekday}
                  onChange={(e) =>
                    updateScheduleSlot(idx, { weekday: Number(e.target.value) })
                  }
                >
                  {WEEKDAY_LABELS.map((day, dIdx) => (
                    <option key={day} value={dIdx}>
                      {day}
                    </option>
                  ))}
                </select>
                <input
                  type="time"
                  className={`${inputClass} col-span-2 text-xs py-1.5`}
                  value={slot.startTime}
                  onChange={(e) =>
                    updateScheduleSlot(idx, { startTime: e.target.value })
                  }
                />
                <input
                  type="time"
                  className={`${inputClass} col-span-2 text-xs py-1.5`}
                  value={slot.endTime}
                  onChange={(e) =>
                    updateScheduleSlot(idx, { endTime: e.target.value })
                  }
                />
                <select
                  className={`${inputClass} col-span-2 text-xs py-1.5`}
                  value={slot.modality}
                  onChange={(e) =>
                    updateScheduleSlot(idx, {
                      modality: e.target.value as ClassModality,
                    })
                  }
                >
                  <option value="in_person">Presencial</option>
                  <option value="online">Virtual</option>
                  <option value="hybrid">Híbrida</option>
                </select>
                <input
                  className={`${inputClass} col-span-2 text-xs py-1.5`}
                  placeholder="Aula"
                  value={slot.location || ''}
                  onChange={(e) =>
                    updateScheduleSlot(idx, { location: e.target.value })
                  }
                />
                <button
                  type="button"
                  onClick={() => removeScheduleSlot(idx)}
                  className="col-span-1 text-red-400 hover:text-red-300 flex justify-center cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setSubjModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit">Guardar materia</Button>
          </div>
        </form>
      </Modal>

      {/* Academic Event Modal */}
      <Modal
        open={evModalOpen}
        onClose={() => setEvModalOpen(false)}
        title="Nuevo Evento del Calendario Académico"
      >
        <form onSubmit={handleSaveAcademicEvent} className="space-y-3">
          <div>
            <label className="block text-xs text-[var(--ql-muted)] mb-1">Nombre *</label>
            <input
              required
              className={inputClass}
              placeholder="Ej. Evaluación del 40%"
              value={evForm.name || ''}
              onChange={(e) => setEvForm({ ...evForm, name: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">Categoría</label>
              <select
                className={inputClass}
                value={evForm.category || 'custom'}
                onChange={(e) =>
                  setEvForm({
                    ...evForm,
                    category: e.target.value as AcademicEventCategory,
                  })
                }
              >
                {Object.entries(ACADEMIC_CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">Color</label>
              <input
                type="color"
                className={`${inputClass} h-9 p-1`}
                value={evForm.color || '#a855f7'}
                onChange={(e) => setEvForm({ ...evForm, color: e.target.value })}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">Fecha inicio *</label>
              <input
                type="date"
                required
                className={inputClass}
                value={evForm.startDate || ''}
                onChange={(e) => setEvForm({ ...evForm, startDate: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">Fecha fin (opcional)</label>
              <input
                type="date"
                className={inputClass}
                value={evForm.endDate || ''}
                onChange={(e) => setEvForm({ ...evForm, endDate: e.target.value })}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setEvModalOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit">Agregar evento</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
