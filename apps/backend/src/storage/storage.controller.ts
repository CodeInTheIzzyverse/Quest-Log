import {
  Body,
  Controller,
  Get,
  Post,
  Query,
} from '@nestjs/common';
import { IsBoolean, IsIn, IsOptional, IsString } from 'class-validator';
import { StorageService } from './storage.service';

class ValidatePathDto {
  @IsString()
  path!: string;
}

class InitializeStorageDto {
  @IsString()
  path!: string;

  @IsOptional()
  @IsBoolean()
  useExistingIfFound?: boolean;
}

class MigrateStorageDto {
  @IsString()
  targetDirectory!: string;

  @IsIn(['copy', 'move'])
  mode!: 'copy' | 'move';

  @IsOptional()
  @IsBoolean()
  preserveBackups?: boolean;

  @IsOptional()
  @IsBoolean()
  confirmOverwrite?: boolean;
}

class CleanupDirectoryDto {
  @IsString()
  oldDirectory!: string;
}

class ResetDataDto {
  @IsOptional()
  @IsBoolean()
  deleteBackups?: boolean;
}

class CreateBackupDto {
  @IsOptional()
  @IsString()
  reason?: string;
}

class RestoreBackupDto {
  @IsString()
  backupId!: string;
}

@Controller('storage')
export class StorageController {
  constructor(private readonly storage: StorageService) {}

  @Get('status')
  getStatus() {
    return this.storage.getStatus();
  }

  @Post('retry')
  retryConnection() {
    return this.storage.refreshState();
  }

  @Post('validate-path')
  validatePath(@Body() dto: ValidatePathDto) {
    return this.storage.validatePath(dto.path);
  }

  @Post('initialize')
  initialize(@Body() dto: InitializeStorageDto) {
    return this.storage.initializeDirectory(
      dto.path,
      dto.useExistingIfFound ?? true,
    );
  }

  @Get('stats')
  getStats() {
    return this.storage.getStats();
  }

  @Post('validate-integrity')
  validateIntegrity() {
    return this.storage.validateIntegrity();
  }

  @Get('backups')
  listBackups(@Query('dir') dir?: string) {
    if (dir) {
      return this.storage.listBackupsFromPath(dir);
    }
    return this.storage.listBackups();
  }

  @Post('backups/manual')
  createManualBackup(@Body() dto: CreateBackupDto) {
    return this.storage.createBackup('manual', dto.reason || 'Respaldo manual');
  }

  @Post('backups/restore')
  restoreBackup(@Body() dto: RestoreBackupDto) {
    return this.storage.restoreBackup(dto.backupId);
  }

  @Get('export')
  exportData() {
    return this.storage.exportAllData();
  }

  @Post('import')
  importData(@Body() payload: Record<string, unknown>) {
    return this.storage.importAllData(payload);
  }

  @Post('migrate')
  migrate(@Body() dto: MigrateStorageDto) {
    return this.storage.migrateDataDirectory(dto);
  }

  @Post('cleanup-old-directory')
  cleanupOldDirectory(@Body() dto: CleanupDirectoryDto) {
    return this.storage.cleanupOldDirectory(dto.oldDirectory);
  }

  @Post('reset')
  resetData(@Body() dto: ResetDataDto) {
    return this.storage.resetApplicationData({
      deleteBackups: dto?.deleteBackups ?? false,
    });
  }
}
