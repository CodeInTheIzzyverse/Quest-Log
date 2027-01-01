import { Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  CalendarEvent,
  CalendarFeedItem,
  Project,
  Reminder,
  Semester,
  Subject,
  Task,
} from '@questlog/shared';
import { StorageService } from '../storage/storage.service';

@Injectable()
export class CalendarService {
  constructor(private readonly storage: StorageService) {}

  async findEvents(): Promise<CalendarEvent[]> {
    return this.storage.readEntity<CalendarEvent[]>('calendar-events');
  }

  async createEvent(dto: Partial<CalendarEvent>): Promise<CalendarEvent> {
    const now = new Date().toISOString();
    const ev: CalendarEvent = {
      id: randomUUID(),
      title: dto.title?.trim() || 'Nuevo Evento',
      description: dto.description ?? '',
      start: dto.start || now,
      end: dto.end || dto.start || now,
      allDay: dto.allDay ?? false,
      category: dto.category ?? 'personal',
      color: dto.color || '#a855f7',
      subjectId: dto.subjectId ?? null,
      projectId: dto.projectId ?? null,
      recurrence: dto.recurrence ?? 'none',
      recurrenceEndDate: dto.recurrenceEndDate ?? null,
      location: dto.location ?? '',
      createdAt: now,
      updatedAt: now,
    };

    await this.storage.updateEntity<CalendarEvent[]>('calendar-events', (list) => [
      ...list,
      ev,
    ]);
    return ev;
  }

  async updateEvent(
    id: string,
    dto: Partial<CalendarEvent>,
  ): Promise<CalendarEvent> {
    let updated!: CalendarEvent;
    await this.storage.updateEntity<CalendarEvent[]>('calendar-events', (list) => {
      const idx = list.findIndex((e) => e.id === id);
      if (idx === -1) throw new NotFoundException('Evento no encontrado.');
      updated = {
        ...list[idx],
        ...dto,
        id,
        updatedAt: new Date().toISOString(),
      };
      const copy = [...list];
      copy[idx] = updated;
      return copy;
    });
    return updated;
  }

  async removeEvent(id: string): Promise<{ deleted: boolean }> {
    await this.storage.updateEntity<CalendarEvent[]>('calendar-events', (list) => {
      if (!list.some((e) => e.id === id)) {
        throw new NotFoundException('Evento no encontrado.');
      }
      return list.filter((e) => e.id !== id);
    });
    return { deleted: true };
  }

  /**
   * Builds a unified calendar feed for [startDate, endDate] (YYYY-MM-DD)
   * by deriving entries from Single Source of Truth entities without duplicating records.
   */
  async getUnifiedFeed(params: {
    start: string;
    end: string;
    subjectId?: string;
    projectId?: string;
  }): Promise<CalendarFeedItem[]> {
    const [events, subjects, semesters, tasks, projects, reminders] =
      await Promise.all([
        this.storage.readEntity<CalendarEvent[]>('calendar-events'),
        this.storage.readEntity<Subject[]>('subjects'),
        this.storage.readEntity<Semester[]>('semesters'),
        this.storage.readEntity<Task[]>('tasks'),
        this.storage.readEntity<Project[]>('projects'),
        this.storage.readEntity<Reminder[]>('reminders'),
      ]);

    const rangeStart = new Date(`${params.start.slice(0, 10)}T00:00:00`);
    const rangeEnd = new Date(`${params.end.slice(0, 10)}T23:59:59`);
    const feed: CalendarFeedItem[] = [];

    // 1. Custom & recurring calendar events
    for (const ev of events) {
      if (params.subjectId && ev.subjectId !== params.subjectId) continue;
      if (params.projectId && ev.projectId !== params.projectId) continue;

      if (ev.recurrence === 'none') {
        feed.push({
          id: `ev-${ev.id}`,
          sourceType: 'calendar_event',
          sourceId: ev.id,
          title: ev.title,
          description: ev.description,
          start: ev.start,
          end: ev.end,
          allDay: ev.allDay,
          category: ev.category,
          color: ev.color,
          subjectId: ev.subjectId,
          projectId: ev.projectId,
          location: ev.location,
          editable: true,
        });
      } else {
        const occurrences = this.expandRecurringEvent(ev, rangeStart, rangeEnd);
        feed.push(...occurrences);
      }
    }

    // 2. Recurring weekly class schedules from Subjects
    const semesterMap = new Map(semesters.map((s) => [s.id, s]));
    for (const subject of subjects) {
      if (subject.enrollmentStatus === 'withdrawn') continue;
      if (params.subjectId && subject.id !== params.subjectId) continue;
      if (params.projectId) continue;

      const sem = semesterMap.get(subject.semesterId);
      for (const slot of subject.schedules) {
        const effStart = slot.effectiveStartDate || sem?.startDate || params.start.slice(0, 10);
        const effEnd = slot.effectiveEndDate || sem?.endDate || params.end.slice(0, 10);

        const cursor = new Date(
          Math.max(rangeStart.getTime(), new Date(`${effStart}T00:00:00`).getTime()),
        );
        const limit = new Date(
          Math.min(rangeEnd.getTime(), new Date(`${effEnd}T23:59:59`).getTime()),
        );

        while (cursor <= limit) {
          if (cursor.getDay() === slot.weekday) {
            const yyyy = cursor.getFullYear();
            const mm = String(cursor.getMonth() + 1).padStart(2, '0');
            const dd = String(cursor.getDate()).padStart(2, '0');
            const dateStr = `${yyyy}-${mm}-${dd}`;
            feed.push({
              id: `class-${subject.id}-${slot.id}-${dateStr}`,
              sourceType: 'class_schedule',
              sourceId: subject.id,
              title: `${subject.name}${subject.courseCode ? ` (${subject.courseCode})` : ''}`,
              description: `${slot.modality === 'online' ? 'Virtual' : 'Presencial'} · ${slot.location || subject.location || ''}`,
              start: `${dateStr}T${slot.startTime}:00`,
              end: `${dateStr}T${slot.endTime}:00`,
              allDay: false,
              category: 'class',
              color: subject.color || '#06b6d4',
              subjectId: subject.id,
              location: slot.location || subject.location,
              editable: false,
              metadata: {
                modality: slot.modality,
                meetingUrl: slot.meetingUrl || subject.meetingUrl,
                professor: subject.professor,
              },
            });
          }
          cursor.setDate(cursor.getDate() + 1);
        }
      }
    }

    // 3. Tasks with due dates
    for (const task of tasks) {
      if (!task.dueDate || task.status === 'cancelled') continue;
      if (params.subjectId && task.subjectId !== params.subjectId) continue;
      if (params.projectId && task.projectId !== params.projectId) continue;

      const dateOnly = task.dueDate.slice(0, 10);
      const hasTime = task.dueDate.includes('T') && task.dueDate.length > 10;
      feed.push({
        id: `task-${task.id}`,
        sourceType: 'task',
        sourceId: task.id,
        title: `Tarea: ${task.title}`,
        description: task.description,
        start: hasTime ? task.dueDate : `${dateOnly}T09:00:00`,
        end: hasTime ? task.dueDate : `${dateOnly}T10:00:00`,
        allDay: !hasTime,
        category: 'task',
        color:
          task.status === 'completed'
            ? '#10b981'
            : task.priority === 'urgent'
              ? '#ef4444'
              : '#f59e0b',
        subjectId: task.subjectId,
        projectId: task.projectId,
        editable: false,
        metadata: { status: task.status, priority: task.priority },
      });
    }

    // 4. Academic Calendar Events from Semesters
    if (!params.projectId && !params.subjectId) {
      for (const sem of semesters) {
        for (const aev of sem.academicEvents) {
          const isExam =
            aev.category === 'final_exams' || aev.category === 'makeup_exams';
          feed.push({
            id: `acad-${aev.id}`,
            sourceType: 'academic_event',
            sourceId: aev.id,
            title: `${aev.name} (${sem.name})`,
            description: aev.description,
            start: `${aev.startDate}T00:00:00`,
            end: `${aev.endDate || aev.startDate}T23:59:59`,
            allDay: true,
            category: isExam ? 'exam' : 'academic',
            color: aev.color || (isExam ? '#ef4444' : '#8b5cf6'),
            editable: false,
            metadata: { semesterId: sem.id, academicCategory: aev.category },
          });
        }
      }
    }

    // 5. Project Deliverables with due dates
    for (const proj of projects) {
      if (params.projectId && proj.id !== params.projectId) continue;
      if (params.subjectId && proj.subjectId !== params.subjectId) continue;
      for (const deliv of proj.deliverables) {
        if (!deliv.dueDate) continue;
        const dStr = deliv.dueDate.slice(0, 10);
        feed.push({
          id: `deliv-${deliv.id}`,
          sourceType: 'deliverable',
          sourceId: deliv.id,
          title: `Entregable: ${deliv.name} (${proj.name})`,
          description: deliv.description,
          start: `${dStr}T18:00:00`,
          end: `${dStr}T19:00:00`,
          allDay: true,
          category: 'deliverable',
          color: '#ec4899',
          projectId: proj.id,
          subjectId: proj.subjectId,
          editable: false,
          metadata: { status: deliv.status, progress: deliv.progress },
        });
      }
    }

    // 6. Active Reminders
    if (!params.subjectId && !params.projectId) {
      for (const rem of reminders) {
        if (rem.completed || rem.dismissed) continue;
        feed.push({
          id: `rem-${rem.id}`,
          sourceType: 'reminder',
          sourceId: rem.id,
          title: `Recordatorio: ${rem.title}`,
          description: rem.description,
          start: rem.scheduledAt,
          end: rem.scheduledAt,
          allDay: false,
          category: 'reminder',
          color: '#22d3ee',
          editable: false,
        });
      }
    }

    return feed;
  }

  private expandRecurringEvent(
    ev: CalendarEvent,
    rangeStart: Date,
    rangeEnd: Date,
  ): CalendarFeedItem[] {
    const items: CalendarFeedItem[] = [];
    const baseStart = new Date(ev.start);
    const baseEnd = new Date(ev.end);
    const durationMs = Math.max(0, baseEnd.getTime() - baseStart.getTime());
    const limitEnd = ev.recurrenceEndDate
      ? new Date(
          Math.min(
            rangeEnd.getTime(),
            new Date(`${ev.recurrenceEndDate}T23:59:59`).getTime(),
          ),
        )
      : rangeEnd;

    const cursor = new Date(baseStart);
    let safety = 0;
    while (cursor <= limitEnd && safety < 200) {
      safety += 1;
      if (cursor >= rangeStart) {
        const occEnd = new Date(cursor.getTime() + durationMs);
        items.push({
          id: `ev-${ev.id}-${cursor.toISOString().slice(0, 10)}`,
          sourceType: 'calendar_event',
          sourceId: ev.id,
          title: ev.title,
          description: ev.description,
          start: cursor.toISOString(),
          end: occEnd.toISOString(),
          allDay: ev.allDay,
          category: ev.category,
          color: ev.color,
          subjectId: ev.subjectId,
          projectId: ev.projectId,
          location: ev.location,
          editable: true,
        });
      }
      if (ev.recurrence === 'daily') {
        cursor.setDate(cursor.getDate() + 1);
      } else if (ev.recurrence === 'weekly') {
        cursor.setDate(cursor.getDate() + 7);
      } else if (ev.recurrence === 'monthly') {
        cursor.setMonth(cursor.getMonth() + 1);
      } else {
        break;
      }
    }
    return items;
  }
}
