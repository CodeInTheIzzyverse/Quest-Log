'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar as BigCalendar, dateFnsLocalizer, View } from 'react-big-calendar';
import {
  format,
  parse,
  startOfWeek,
  getDay,
  startOfMonth,
  endOfMonth,
  addMonths,
  subMonths,
} from 'date-fns';
import { es } from 'date-fns/locale';
import { Plus, Trash2, Calendar as CalIcon, Edit3 } from 'lucide-react';
import type {
  CalendarEvent,
  CalendarEventCategory,
  CalendarFeedItem,
  Project,
  RecurrenceFrequency,
  Subject,
  Task,
} from '@questlog/shared';
import { api } from '@/lib/api';
import { useApp } from '@/components/shared/AppProvider';
import { Badge, Button, Card, Modal, inputClass } from '@/components/ui/Primitives';
import { formatBogotaDateTime } from '@/lib/format';

const locales = { es };
const localizer = dateFnsLocalizer({
  format,
  parse,
  startOfWeek: () => startOfWeek(new Date(), { weekStartsOn: 1 }),
  getDay,
  locales,
});

const RBC_MESSAGES = {
  allDay: 'Todo el día',
  previous: 'Anterior',
  next: 'Siguiente',
  today: 'Hoy',
  month: 'Mes',
  week: 'Semana',
  day: 'Día',
  agenda: 'Agenda',
  date: 'Fecha',
  time: 'Hora',
  event: 'Evento',
  noEventsInRange: 'No hay eventos en este rango de fechas.',
  showMore: (total: number) => `+${total} más`,
};

const CATEGORY_LABELS: Record<CalendarEventCategory, string> = {
  class: 'Clase',
  task: 'Tarea',
  academic: 'Académico',
  exam: 'Examen',
  deliverable: 'Entregable',
  personal: 'Personal',
  study: 'Estudio',
  reminder: 'Recordatorio',
};

function toLocalDateTimeInput(iso: string | undefined): string {
  if (!iso) return new Date().toISOString().slice(0, 16);
  if (iso.length === 16 && iso.includes('T')) return iso;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 16);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function CalendarPage() {
  const { notify } = useApp();
  const [date, setDate] = useState(new Date());
  const [view, setView] = useState<View>('month');
  const [feed, setFeed] = useState<CalendarFeedItem[]>([]);
  const [rawEvents, setRawEvents] = useState<CalendarEvent[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [unscheduledTasks, setUnscheduledTasks] = useState<Task[]>([]);
  const [filterSubject, setFilterSubject] = useState('');
  const [filterProject, setFilterProject] = useState('');

  const [selectedItem, setSelectedItem] = useState<CalendarFeedItem | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [form, setForm] = useState<Partial<CalendarEvent>>({
    title: '',
    description: '',
    start: toLocalDateTimeInput(new Date().toISOString()),
    end: toLocalDateTimeInput(new Date(Date.now() + 3600000).toISOString()),
    allDay: false,
    category: 'personal',
    color: '#a855f7',
    recurrence: 'none',
    location: '',
    subjectId: '',
    projectId: '',
  });
  const [scheduleTaskDate, setScheduleTaskDate] = useState(
    new Date().toISOString().slice(0, 10),
  );

  const load = useCallback(async () => {
    const start = format(startOfMonth(subMonths(date, 1)), 'yyyy-MM-dd');
    const end = format(endOfMonth(addMonths(date, 1)), 'yyyy-MM-dd');
    const [feedRes, rawRes, sRes, pRes, tRes] = await Promise.all([
      api.getCalendarFeed({
        start,
        end,
        subjectId: filterSubject || undefined,
        projectId: filterProject || undefined,
      }),
      api.getCalendarEvents(),
      api.getSubjects(),
      api.getProjects(),
      api.getTasks(),
    ]);
    setFeed(feedRes);
    setRawEvents(rawRes);
    setSubjects(sRes);
    setProjects(pRes);
    setUnscheduledTasks(
      tRes.filter(
        (t) => !t.dueDate && t.status !== 'completed' && t.status !== 'cancelled',
      ),
    );
  }, [date, filterSubject, filterProject]);

  useEffect(() => {
    load();
  }, [load]);

  const calendarEvents = useMemo(
    () =>
      feed.map((item) => ({
        ...item,
        startDateObj: new Date(item.start),
        endDateObj: new Date(item.end),
      })),
    [feed],
  );

  const openCreateModal = () => {
    setEditingEventId(null);
    setForm({
      title: '',
      description: '',
      start: toLocalDateTimeInput(new Date().toISOString()),
      end: toLocalDateTimeInput(new Date(Date.now() + 3600000).toISOString()),
      allDay: false,
      category: 'personal',
      color: '#a855f7',
      recurrence: 'none',
      location: '',
      subjectId: '',
      projectId: '',
    });
    setEditorOpen(true);
  };

  const openEditModal = (item: CalendarFeedItem) => {
    const raw = rawEvents.find((e) => e.id === item.sourceId);
    setEditingEventId(item.sourceId);
    setForm({
      title: raw?.title ?? item.title,
      description: raw?.description ?? item.description ?? '',
      start: toLocalDateTimeInput(raw?.start ?? item.start),
      end: toLocalDateTimeInput(raw?.end ?? item.end),
      allDay: raw?.allDay ?? item.allDay,
      category: raw?.category ?? item.category,
      color: raw?.color ?? item.color ?? '#a855f7',
      recurrence: raw?.recurrence ?? 'none',
      location: raw?.location ?? item.location ?? '',
      subjectId: raw?.subjectId ?? item.subjectId ?? '',
      projectId: raw?.projectId ?? item.projectId ?? '',
    });
    setSelectedItem(null);
    setEditorOpen(true);
  };

  const handleSaveEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title?.trim()) return;
    const payload: Partial<CalendarEvent> = {
      title: form.title.trim(),
      description: form.description || '',
      start: form.start,
      end: form.end || form.start,
      allDay: Boolean(form.allDay),
      category: form.category || 'personal',
      color: form.color || '#a855f7',
      recurrence: form.recurrence || 'none',
      location: form.location || '',
      subjectId: form.subjectId || null,
      projectId: form.projectId || null,
    };

    if (editingEventId) {
      await api.updateCalendarEvent(editingEventId, payload);
      notify({ title: 'Evento actualizado correctamente' });
    } else {
      await api.createCalendarEvent(payload);
      notify({ title: 'Evento creado en el calendario' });
    }
    setEditorOpen(false);
    setEditingEventId(null);
    await load();
  };

  const handleDeleteEvent = async (id: string) => {
    await api.deleteCalendarEvent(id);
    setSelectedItem(null);
    notify({ title: 'Evento eliminado' });
    await load();
  };

  const handleAssignTaskToDate = async (taskId: string, dueDate: string) => {
    await api.updateTask(taskId, { dueDate });
    notify({ title: 'Tarea programada en el calendario' });
    await load();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-pixel text-[10px] text-[var(--ql-secondary)] uppercase">
            Clases · Tareas · Exámenes · Entregables · Eventos
          </p>
          <h1 className="font-heading text-2xl font-bold">Calendario Global</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            className={`${inputClass} w-44 text-xs`}
            value={filterSubject}
            onChange={(e) => setFilterSubject(e.target.value)}
          >
            <option value="">Todas las materias</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            className={`${inputClass} w-44 text-xs`}
            value={filterProject}
            onChange={(e) => setFilterProject(e.target.value)}
          >
            <option value="">Todos los proyectos</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <Button onClick={openCreateModal}>
            <Plus className="w-4 h-4" /> Nuevo Evento
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-4 gap-5">
        <Card className="xl:col-span-3 min-h-[640px]">
          <BigCalendar
            localizer={localizer}
            culture="es"
            messages={RBC_MESSAGES}
            events={calendarEvents}
            startAccessor="startDateObj"
            endAccessor="endDateObj"
            titleAccessor="title"
            allDayAccessor="allDay"
            date={date}
            view={view}
            onNavigate={setDate}
            onView={setView}
            style={{ height: 610 }}
            onSelectEvent={(ev: any) => setSelectedItem(ev)}
            eventPropGetter={(ev: any) => ({
              style: {
                backgroundColor: ev.color || '#a855f7',
                color: '#fff',
              },
            })}
          />
        </Card>

        {/* Sidebar: Unscheduled Tasks quick-assign */}
        <Card className="space-y-4">
          <h2 className="font-heading text-sm font-semibold flex items-center gap-2">
            <CalIcon className="w-4 h-4 text-[var(--ql-secondary)]" />
            Programar Tareas sin Fecha
          </h2>
          <div>
            <label className="block text-xs text-[var(--ql-muted)] mb-1">
              Fecha destino
            </label>
            <input
              type="date"
              className={`${inputClass} text-xs`}
              value={scheduleTaskDate}
              onChange={(e) => setScheduleTaskDate(e.target.value)}
            />
          </div>
          {unscheduledTasks.length === 0 ? (
            <p className="text-xs text-[var(--ql-muted)]">
              Todas tus tareas abiertas ya tienen fecha límite asignada.
            </p>
          ) : (
            <div className="space-y-2 max-h-[460px] overflow-y-auto">
              {unscheduledTasks.map((t) => (
                <div
                  key={t.id}
                  className="p-2.5 rounded-lg bg-black/25 border border-[var(--ql-border)] text-xs space-y-2"
                >
                  <div className="font-medium text-white">{t.title}</div>
                  <Button
                    size="sm"
                    variant="secondary"
                    className="w-full"
                    onClick={() => handleAssignTaskToDate(t.id, scheduleTaskDate)}
                  >
                    Asignar al {scheduleTaskDate}
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* Event Detail Modal */}
      <Modal
        open={Boolean(selectedItem)}
        onClose={() => setSelectedItem(null)}
        title={selectedItem?.title || 'Detalle del Evento'}
      >
        {selectedItem && (
          <div className="space-y-3 text-sm">
            <div className="flex items-center gap-2">
              <Badge color={selectedItem.color}>
                {CATEGORY_LABELS[selectedItem.category] || selectedItem.category}
              </Badge>
              <Badge>{selectedItem.sourceType}</Badge>
            </div>
            {selectedItem.description && (
              <p className="text-[var(--ql-muted)]">{selectedItem.description}</p>
            )}
            <div className="text-xs text-[var(--ql-muted)] space-y-1">
              <div>
                <strong className="text-white">Inicio:</strong>{' '}
                {formatBogotaDateTime(selectedItem.start)}
              </div>
              <div>
                <strong className="text-white">Fin:</strong>{' '}
                {formatBogotaDateTime(selectedItem.end)}
              </div>
              {selectedItem.location && (
                <div>
                  <strong className="text-white">Ubicación:</strong>{' '}
                  {selectedItem.location}
                </div>
              )}
            </div>
            {selectedItem.editable && (
              <div className="flex justify-end gap-2 pt-3 border-t border-[var(--ql-border)]">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => openEditModal(selectedItem)}
                >
                  <Edit3 className="w-3.5 h-3.5" /> Editar evento
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  onClick={() => handleDeleteEvent(selectedItem.sourceId)}
                >
                  <Trash2 className="w-3.5 h-3.5" /> Eliminar evento
                </Button>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Create / Edit Event Modal */}
      <Modal
        open={editorOpen}
        onClose={() => {
          setEditorOpen(false);
          setEditingEventId(null);
        }}
        title={editingEventId ? 'Editar Evento del Calendario' : 'Crear Evento en el Calendario'}
      >
        <form onSubmit={handleSaveEvent} className="space-y-3">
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
              rows={2}
              className={inputClass}
              value={form.description || ''}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">Inicio</label>
              <input
                type="datetime-local"
                className={inputClass}
                value={form.start || ''}
                onChange={(e) => setForm({ ...form, start: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">Fin</label>
              <input
                type="datetime-local"
                className={inputClass}
                value={form.end || ''}
                onChange={(e) => setForm({ ...form, end: e.target.value })}
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">Categoría</label>
              <select
                className={inputClass}
                value={form.category || 'personal'}
                onChange={(e) =>
                  setForm({
                    ...form,
                    category: e.target.value as CalendarEventCategory,
                  })
                }
              >
                {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">Recurrencia</label>
              <select
                className={inputClass}
                value={form.recurrence || 'none'}
                onChange={(e) =>
                  setForm({
                    ...form,
                    recurrence: e.target.value as RecurrenceFrequency,
                  })
                }
              >
                <option value="none">Sin repetición</option>
                <option value="daily">Diaria</option>
                <option value="weekly">Semanal</option>
                <option value="monthly">Mensual</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">Color</label>
              <input
                type="color"
                className={`${inputClass} h-9 p-1`}
                value={form.color || '#a855f7'}
                onChange={(e) => setForm({ ...form, color: e.target.value })}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">
                Materia (opcional)
              </label>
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
              <label className="block text-xs text-[var(--ql-muted)] mb-1">
                Proyecto (opcional)
              </label>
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
              Ubicación (opcional)
            </label>
            <input
              className={inputClass}
              value={form.location || ''}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
            />
          </div>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(form.allDay)}
              onChange={(e) => setForm({ ...form, allDay: e.target.checked })}
            />
            <span>Evento de todo el día</span>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => {
                setEditorOpen(false);
                setEditingEventId(null);
              }}
            >
              Cancelar
            </Button>
            <Button type="submit">
              {editingEventId ? 'Guardar cambios' : 'Guardar evento'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
