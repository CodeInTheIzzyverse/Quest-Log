import { Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import {
  AcademicCalendarEvent,
  Semester,
  Subject,
} from '@questlog/shared';
import { StorageService } from '../storage/storage.service';

@Injectable()
export class SemestersService {
  constructor(private readonly storage: StorageService) {}

  async findAll(): Promise<(Semester & { totalCredits: number; subjectCount: number })[]> {
    const [semesters, subjects] = await Promise.all([
      this.storage.readEntity<Semester[]>('semesters'),
      this.storage.readEntity<Subject[]>('subjects'),
    ]);

    return semesters
      .map((sem) => {
        const semSubjects = subjects.filter(
          (s) => s.semesterId === sem.id && s.enrollmentStatus !== 'withdrawn',
        );
        const totalCredits = semSubjects.reduce((acc, s) => acc + (s.credits || 0), 0);
        return {
          ...sem,
          totalCredits,
          subjectCount: semSubjects.length,
        };
      })
      .sort((a, b) => b.startDate.localeCompare(a.startDate));
  }

  async findOne(id: string): Promise<Semester & { totalCredits: number; subjectCount: number }> {
    const all = await this.findAll();
    const found = all.find((s) => s.id === id);
    if (!found) {
      throw new NotFoundException('Semestre no encontrado.');
    }
    return found;
  }

  async create(dto: Partial<Semester>): Promise<Semester> {
    const now = new Date().toISOString();
    const id = randomUUID();
    const semester: Semester = {
      id,
      name: dto.name?.trim() || 'Nuevo Semestre',
      academicYear: dto.academicYear ?? new Date().getFullYear(),
      academicPeriod: dto.academicPeriod ?? '1',
      startDate: dto.startDate || now.slice(0, 10),
      endDate: dto.endDate || now.slice(0, 10),
      status: dto.status ?? 'upcoming',
      academicEvents: (dto.academicEvents ?? []).map((ev) => ({
        ...ev,
        id: ev.id || randomUUID(),
        semesterId: id,
      })),
      notes: dto.notes ?? '',
      createdAt: now,
      updatedAt: now,
    };

    await this.storage.updateEntity<Semester[]>('semesters', (list) => [...list, semester]);
    return semester;
  }

  async update(id: string, dto: Partial<Semester>): Promise<Semester> {
    let updated!: Semester;
    await this.storage.updateEntity<Semester[]>('semesters', (list) => {
      const idx = list.findIndex((s) => s.id === id);
      if (idx === -1) throw new NotFoundException('Semestre no encontrado.');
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

  async remove(id: string): Promise<{ deleted: boolean }> {
    await this.storage.updateEntity<Semester[]>('semesters', (list) => {
      const exists = list.some((s) => s.id === id);
      if (!exists) throw new NotFoundException('Semestre no encontrado.');
      return list.filter((s) => s.id !== id);
    });
    return { deleted: true };
  }

  async addAcademicEvent(
    semesterId: string,
    eventDto: Partial<AcademicCalendarEvent>,
  ): Promise<AcademicCalendarEvent> {
    const newEvent: AcademicCalendarEvent = {
      id: randomUUID(),
      semesterId,
      name: eventDto.name?.trim() || 'Evento Académico',
      startDate: eventDto.startDate || new Date().toISOString().slice(0, 10),
      endDate: eventDto.endDate ?? null,
      description: eventDto.description ?? '',
      category: eventDto.category ?? 'custom',
      color: eventDto.color || '#a855f7',
      reminderEnabled: eventDto.reminderEnabled ?? false,
      reminderDaysBefore: eventDto.reminderDaysBefore ?? 1,
    };

    await this.storage.updateEntity<Semester[]>('semesters', (list) => {
      const idx = list.findIndex((s) => s.id === semesterId);
      if (idx === -1) throw new NotFoundException('Semestre no encontrado.');
      const copy = [...list];
      copy[idx] = {
        ...copy[idx],
        academicEvents: [...copy[idx].academicEvents, newEvent],
        updatedAt: new Date().toISOString(),
      };
      return copy;
    });

    return newEvent;
  }

  async updateAcademicEvent(
    semesterId: string,
    eventId: string,
    eventDto: Partial<AcademicCalendarEvent>,
  ): Promise<AcademicCalendarEvent> {
    let updatedEvent!: AcademicCalendarEvent;
    await this.storage.updateEntity<Semester[]>('semesters', (list) => {
      const idx = list.findIndex((s) => s.id === semesterId);
      if (idx === -1) throw new NotFoundException('Semestre no encontrado.');
      const copy = [...list];
      const events = [...copy[idx].academicEvents];
      const evIdx = events.findIndex((e) => e.id === eventId);
      if (evIdx === -1) throw new NotFoundException('Evento académico no encontrado.');
      updatedEvent = {
        ...events[evIdx],
        ...eventDto,
        id: eventId,
        semesterId,
      };
      events[evIdx] = updatedEvent;
      copy[idx] = {
        ...copy[idx],
        academicEvents: events,
        updatedAt: new Date().toISOString(),
      };
      return copy;
    });
    return updatedEvent;
  }

  async removeAcademicEvent(
    semesterId: string,
    eventId: string,
  ): Promise<{ deleted: boolean }> {
    await this.storage.updateEntity<Semester[]>('semesters', (list) => {
      const idx = list.findIndex((s) => s.id === semesterId);
      if (idx === -1) throw new NotFoundException('Semestre no encontrado.');
      const copy = [...list];
      copy[idx] = {
        ...copy[idx],
        academicEvents: copy[idx].academicEvents.filter((e) => e.id !== eventId),
        updatedAt: new Date().toISOString(),
      };
      return copy;
    });
    return { deleted: true };
  }
}
