import { Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Reminder } from '@questlog/shared';
import { StorageService } from '../storage/storage.service';

@Injectable()
export class RemindersService {
  constructor(private readonly storage: StorageService) {}

  async findAll(): Promise<Reminder[]> {
    const list = await this.storage.readEntity<Reminder[]>('reminders');
    return [...list].sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  }

  async create(dto: Partial<Reminder>): Promise<Reminder> {
    const now = new Date().toISOString();
    const reminder: Reminder = {
      id: randomUUID(),
      title: dto.title?.trim() || 'Recordatorio',
      description: dto.description ?? '',
      scheduledAt: dto.scheduledAt || now,
      advanceMinutes: dto.advanceMinutes ?? 10,
      repeat: dto.repeat ?? 'none',
      sound: dto.sound ?? 'pixel-notification',
      volume: dto.volume ?? 0.7,
      category: dto.category ?? 'custom',
      priority: dto.priority ?? 'medium',
      entityType: dto.entityType ?? null,
      entityId: dto.entityId ?? null,
      dismissed: false,
      completed: false,
      lastTriggeredAt: null,
      createdAt: now,
      updatedAt: now,
    };

    await this.storage.updateEntity<Reminder[]>('reminders', (list) => [
      ...list,
      reminder,
    ]);
    return reminder;
  }

  async update(id: string, dto: Partial<Reminder>): Promise<Reminder> {
    let updated!: Reminder;
    await this.storage.updateEntity<Reminder[]>('reminders', (list) => {
      const idx = list.findIndex((r) => r.id === id);
      if (idx === -1) throw new NotFoundException('Recordatorio no encontrado.');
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
    await this.storage.updateEntity<Reminder[]>('reminders', (list) => {
      if (!list.some((r) => r.id === id)) {
        throw new NotFoundException('Recordatorio no encontrado.');
      }
      return list.filter((r) => r.id !== id);
    });
    return { deleted: true };
  }

  async getDueReminders(): Promise<Reminder[]> {
    const list = await this.storage.readEntity<Reminder[]>('reminders');
    const nowMs = Date.now();
    return list.filter((r) => {
      if (r.completed || r.dismissed) return false;
      const triggerMs =
        new Date(r.scheduledAt).getTime() - (r.advanceMinutes || 0) * 60000;
      if (triggerMs > nowMs) return false;
      if (r.lastTriggeredAt) {
        const lastMs = new Date(r.lastTriggeredAt).getTime();
        // Don't re-trigger within 5 minutes
        if (nowMs - lastMs < 5 * 60000) return false;
      }
      return true;
    });
  }
}
