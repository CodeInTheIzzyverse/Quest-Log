import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { PomodoroSessionType } from '@questlog/shared';
import { PomodoroService } from './pomodoro.service';

@Controller('pomodoro')
export class PomodoroController {
  constructor(private readonly pomodoroService: PomodoroService) {}

  @Get('active')
  getActive() {
    return this.pomodoroService.getActiveState();
  }

  @Get('history')
  getHistory(@Query('limit') limit?: string) {
    return this.pomodoroService.getHistory(limit ? Number(limit) : 100);
  }

  @Post('start')
  start(
    @Body()
    dto: {
      type?: PomodoroSessionType;
      plannedDurationSeconds?: number;
      taskId?: string | null;
      projectId?: string | null;
      subjectId?: string | null;
      notes?: string;
    },
  ) {
    return this.pomodoroService.startSession(dto);
  }

  @Post(':id/pause')
  pause(@Param('id') id: string) {
    return this.pomodoroService.pauseSession(id);
  }

  @Post(':id/resume')
  resume(@Param('id') id: string) {
    return this.pomodoroService.resumeSession(id);
  }

  @Post(':id/complete')
  complete(@Param('id') id: string, @Body() body?: { manual?: boolean }) {
    return this.pomodoroService.completeSession(id, body?.manual ?? false);
  }

  @Post(':id/skip')
  skip(@Param('id') id: string) {
    return this.pomodoroService.skipSession(id);
  }

  @Post(':id/cancel')
  cancel(@Param('id') id: string) {
    return this.pomodoroService.cancelSession(id);
  }
}
