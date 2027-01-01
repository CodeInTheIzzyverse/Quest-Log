import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CalendarEvent } from '@questlog/shared';
import { CalendarService } from './calendar.service';

@Controller('calendar')
export class CalendarController {
  constructor(private readonly calendarService: CalendarService) {}

  @Get('events')
  findEvents() {
    return this.calendarService.findEvents();
  }

  @Get('feed')
  getFeed(
    @Query('start') start?: string,
    @Query('end') end?: string,
    @Query('subjectId') subjectId?: string,
    @Query('projectId') projectId?: string,
  ) {
    const now = new Date();
    const defaultStart = new Date(now.getFullYear(), now.getMonth(), 1)
      .toISOString()
      .slice(0, 10);
    const defaultEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0)
      .toISOString()
      .slice(0, 10);
    return this.calendarService.getUnifiedFeed({
      start: start || defaultStart,
      end: end || defaultEnd,
      subjectId,
      projectId,
    });
  }

  @Post('events')
  createEvent(@Body() dto: Partial<CalendarEvent>) {
    return this.calendarService.createEvent(dto);
  }

  @Patch('events/:id')
  updateEvent(@Param('id') id: string, @Body() dto: Partial<CalendarEvent>) {
    return this.calendarService.updateEvent(id, dto);
  }

  @Delete('events/:id')
  removeEvent(@Param('id') id: string) {
    return this.calendarService.removeEvent(id);
  }
}
