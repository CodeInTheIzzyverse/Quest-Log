import { Global, Module } from '@nestjs/common';
import { ConfigService } from './config.service';
import { StorageService } from './storage.service';
import { StorageController } from './storage.controller';

@Global()
@Module({
  providers: [ConfigService, StorageService],
  controllers: [StorageController],
  exports: [ConfigService, StorageService],
})
export class StorageModule {}
