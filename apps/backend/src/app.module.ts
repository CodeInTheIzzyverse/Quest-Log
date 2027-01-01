import { Module } from '@nestjs/common';
import { StorageModule } from './storage/storage.module';
import { SystemModule } from './system/system.module';
import { SettingsModule } from './settings/settings.module';
import { RpgModule } from './rpg/rpg.module';
import { SemestersModule } from './semesters/semesters.module';
import { SubjectsModule } from './subjects/subjects.module';
import { TasksModule } from './tasks/tasks.module';
import { PomodoroModule } from './pomodoro/pomodoro.module';
import { CalendarModule } from './calendar/calendar.module';
import { ProjectsModule } from './projects/projects.module';
import { RemindersModule } from './reminders/reminders.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { AttachmentsModule } from './attachments/attachments.module';

@Module({
  imports: [
    StorageModule,
    SystemModule,
    SettingsModule,
    RpgModule,
    SemestersModule,
    SubjectsModule,
    TasksModule,
    PomodoroModule,
    CalendarModule,
    ProjectsModule,
    RemindersModule,
    AttachmentsModule,
    DashboardModule,
  ],
})
export class AppModule {}
