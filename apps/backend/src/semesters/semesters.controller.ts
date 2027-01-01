import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { AcademicCalendarEvent, Semester } from '@questlog/shared';
import { SemestersService } from './semesters.service';

@Controller('semesters')
export class SemestersController {
  constructor(private readonly semestersService: SemestersService) {}

  @Get()
  findAll() {
    return this.semestersService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.semestersService.findOne(id);
  }

  @Post()
  create(@Body() dto: Partial<Semester>) {
    return this.semestersService.create(dto);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: Partial<Semester>) {
    return this.semestersService.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.semestersService.remove(id);
  }

  @Post(':id/events')
  addEvent(
    @Param('id') id: string,
    @Body() dto: Partial<AcademicCalendarEvent>,
  ) {
    return this.semestersService.addAcademicEvent(id, dto);
  }

  @Patch(':id/events/:eventId')
  updateEvent(
    @Param('id') id: string,
    @Param('eventId') eventId: string,
    @Body() dto: Partial<AcademicCalendarEvent>,
  ) {
    return this.semestersService.updateAcademicEvent(id, eventId, dto);
  }

  @Delete(':id/events/:eventId')
  removeEvent(@Param('id') id: string, @Param('eventId') eventId: string) {
    return this.semestersService.removeAcademicEvent(id, eventId);
  }
}
