import { Controller, Get, Param, Post } from '@nestjs/common';
import { RpgService } from './rpg.service';

@Controller('rpg')
export class RpgController {
  constructor(private readonly rpgService: RpgService) {}

  @Get('profile')
  getProfile() {
    return this.rpgService.getProfile();
  }

  @Get('transactions')
  getTransactions() {
    return this.rpgService.getTransactions();
  }

  @Post('quests/:id/claim')
  claimQuest(@Param('id') id: string) {
    return this.rpgService.claimQuest(id);
  }
}
