import { Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Subject, WeeklyScheduleSlot } from '@questlog/shared';
import { StorageService } from '../storage/storage.service';
import { RpgService } from '../rpg/rpg.service';

@Injectable()
export class SubjectsService {
  constructor(
    private readonly storage: StorageService,
    private readonly rpgService: RpgService,
  ) {}

  async findAll(semesterId?: string): Promise<Subject[]> {
    const subjects = await this.storage.readEntity<Subject[]>('subjects');
    if (semesterId) {
      return subjects.filter((s) => s.semesterId === semesterId);
    }
    return subjects;
  }

  async findOne(id: string): Promise<Subject> {
    const subjects = await this.storage.readEntity<Subject[]>('subjects');
    const found = subjects.find((s) => s.id === id);
    if (!found) throw new NotFoundException('Materia no encontrada.');
    return found;
  }

  async create(dto: Partial<Subject>): Promise<Subject> {
    const now = new Date().toISOString();
    const subject: Subject = {
      id: randomUUID(),
      semesterId: dto.semesterId || '',
      name: dto.name?.trim() || 'Nueva Materia',
      courseCode: dto.courseCode?.trim() || '',
      credits: Number(dto.credits ?? 3),
      professor: dto.professor?.trim() || '',
      professorEmail: dto.professorEmail?.trim() || '',
      meetingUrl: dto.meetingUrl?.trim() || '',
      description: dto.description ?? '',
      location: dto.location ?? '',
      notes: dto.notes ?? '',
      color: dto.color || '#06b6d4',
      schedules: (dto.schedules ?? []).map((s) => ({
        ...s,
        id: s.id || randomUUID(),
      })),
      enrollmentStatus: dto.enrollmentStatus ?? 'enrolled',
      createdAt: now,
      updatedAt: now,
    };

    await this.storage.updateEntity<Subject[]>('subjects', (list) => [...list, subject]);
    await this.rpgService.evaluateAchievements();
    return subject;
  }

  async update(id: string, dto: Partial<Subject>): Promise<Subject> {
    let updated!: Subject;
    await this.storage.updateEntity<Subject[]>('subjects', (list) => {
      const idx = list.findIndex((s) => s.id === id);
      if (idx === -1) throw new NotFoundException('Materia no encontrada.');
      const schedules: WeeklyScheduleSlot[] = dto.schedules
        ? dto.schedules.map((slot) => ({
            ...slot,
            id: slot.id || randomUUID(),
          }))
        : list[idx].schedules;

      updated = {
        ...list[idx],
        ...dto,
        id,
        schedules,
        updatedAt: new Date().toISOString(),
      };
      const copy = [...list];
      copy[idx] = updated;
      return copy;
    });
    return updated;
  }

  async remove(id: string): Promise<{ deleted: boolean }> {
    await this.storage.updateEntity<Subject[]>('subjects', (list) => {
      if (!list.some((s) => s.id === id)) {
        throw new NotFoundException('Materia no encontrada.');
      }
      return list.filter((s) => s.id !== id);
    });
    return { deleted: true };
  }
}
