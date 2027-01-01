import { Injectable } from '@nestjs/common';
import { AppSettings, DEFAULT_AVATAR, DEFAULT_SETTINGS } from '@questlog/shared';
import { StorageService } from '../storage/storage.service';

@Injectable()
export class SettingsService {
  constructor(private readonly storage: StorageService) {}

  async getSettings(): Promise<AppSettings> {
    const saved = await this.storage.readEntity<Partial<AppSettings>>('settings');
    return {
      ...DEFAULT_SETTINGS,
      ...saved,
      avatar: {
        ...DEFAULT_AVATAR,
        ...(saved.avatar || {}),
      },
      pomodoro: {
        ...DEFAULT_SETTINGS.pomodoro,
        ...(saved.pomodoro || {}),
      },
      rpg: {
        ...DEFAULT_SETTINGS.rpg,
        ...(saved.rpg || {}),
      },
      dashboardWidgets:
        saved.dashboardWidgets && saved.dashboardWidgets.length > 0
          ? saved.dashboardWidgets
          : DEFAULT_SETTINGS.dashboardWidgets,
    };
  }

  async updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
    const current = await this.getSettings();
    const updated: AppSettings = {
      ...current,
      ...patch,
      avatar: {
        ...current.avatar,
        ...(patch.avatar || {}),
      },
      pomodoro: {
        ...current.pomodoro,
        ...(patch.pomodoro || {}),
      },
      rpg: {
        ...current.rpg,
        ...(patch.rpg || {}),
      },
      dashboardWidgets: patch.dashboardWidgets ?? current.dashboardWidgets,
    };
    await this.storage.writeEntity('settings', updated);
    return updated;
  }
}
