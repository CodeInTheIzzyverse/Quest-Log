import { Body, Controller, Get, Patch } from '@nestjs/common';
import { AppSettings } from '@questlog/shared';
import { SettingsService } from './settings.service';

@Controller('settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get()
  getSettings() {
    return this.settingsService.getSettings();
  }

  @Patch()
  updateSettings(@Body() patch: Partial<AppSettings>) {
    return this.settingsService.updateSettings(patch);
  }
}
