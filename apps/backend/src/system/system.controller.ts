import { Body, Controller, Get, Post } from '@nestjs/common';
import { IsOptional, IsString } from 'class-validator';
import { APP_TIMEZONE, APP_VERSION } from '@questlog/shared';
import { SystemService } from './system.service';
import { StorageService } from '../storage/storage.service';

class PathDto {
  @IsString()
  path!: string;
}

class PickFolderDto {
  @IsOptional()
  @IsString()
  initialPath?: string;
}

@Controller()
export class SystemController {
  constructor(
    private readonly systemService: SystemService,
    private readonly storageService: StorageService,
  ) {}

  @Get('health')
  health() {
    const status = this.storageService.getStatus();
    return {
      ok: true,
      app: 'QuestLog',
      version: APP_VERSION,
      timezone: APP_TIMEZONE,
      storageState: status.state,
      serverTime: new Date().toISOString(),
    };
  }

  @Post('system/pick-folder')
  pickFolder(@Body() dto: PickFolderDto) {
    return this.systemService.pickFolder(dto.initialPath);
  }

  @Post('system/open-explorer')
  openExplorer(@Body() dto: PathDto) {
    return this.systemService.openDirectoryInExplorer(dto.path);
  }

  @Post('system/open-data-dir')
  openDataDir() {
    return this.systemService.openDataDirectory();
  }

  @Post('system/open-backup-dir')
  openBackupDir() {
    return this.systemService.openBackupDirectory();
  }

  @Post('system/open-file')
  openFile(@Body() dto: PathDto) {
    return this.systemService.openLocalFile(dto.path);
  }

  @Post('system/reveal-file')
  revealFile(@Body() dto: PathDto) {
    return this.systemService.revealFileInExplorer(dto.path);
  }
}
