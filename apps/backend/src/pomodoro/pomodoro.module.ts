import { Module } from '@nestjs/common';
import { PomodoroService } from './pomodoro.service';
import { PomodoroController } from './pomodoro.controller';
import { TasksModule } from '../tasks/tasks.module';

@Module({
  imports: [TasksModule],
  providers: [PomodoroService],
  controllers: [PomodoroController],
  exports: [PomodoroService],
})
export class PomodoroModule {}
