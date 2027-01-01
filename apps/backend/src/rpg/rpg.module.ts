import { Global, Module } from '@nestjs/common';
import { RpgService } from './rpg.service';
import { RpgController } from './rpg.controller';

@Global()
@Module({
  providers: [RpgService],
  controllers: [RpgController],
  exports: [RpgService],
})
export class RpgModule {}
