import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import {
  Project,
  ProjectDeliverable,
  ProjectDocument,
  ProjectRepository,
} from '@questlog/shared';
import { ProjectsService } from './projects.service';

@Controller('projects')
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  @Get()
  findAll() {
    return this.projectsService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.projectsService.findOne(id);
  }

  @Post()
  create(@Body() dto: Partial<Project>) {
    return this.projectsService.create(dto);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: Partial<Project>) {
    return this.projectsService.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.projectsService.remove(id);
  }

  @Post(':id/deliverables')
  addDeliverable(
    @Param('id') id: string,
    @Body() dto: Partial<ProjectDeliverable>,
  ) {
    return this.projectsService.addDeliverable(id, dto);
  }

  @Patch(':id/deliverables/:deliverableId')
  updateDeliverable(
    @Param('id') id: string,
    @Param('deliverableId') deliverableId: string,
    @Body() dto: Partial<ProjectDeliverable>,
  ) {
    return this.projectsService.updateDeliverable(id, deliverableId, dto);
  }

  @Delete(':id/deliverables/:deliverableId')
  removeDeliverable(
    @Param('id') id: string,
    @Param('deliverableId') deliverableId: string,
  ) {
    return this.projectsService.removeDeliverable(id, deliverableId);
  }

  @Post(':id/documents')
  addDocument(@Param('id') id: string, @Body() dto: Partial<ProjectDocument>) {
    return this.projectsService.addDocument(id, dto);
  }

  @Patch(':id/documents/:docId')
  updateDocument(
    @Param('id') id: string,
    @Param('docId') docId: string,
    @Body() dto: Partial<ProjectDocument>,
  ) {
    return this.projectsService.updateDocument(id, docId, dto);
  }

  @Delete(':id/documents/:docId')
  removeDocument(@Param('id') id: string, @Param('docId') docId: string) {
    return this.projectsService.removeDocument(id, docId);
  }

  @Post(':id/repositories')
  addRepository(
    @Param('id') id: string,
    @Body() dto: Partial<ProjectRepository>,
  ) {
    return this.projectsService.addRepository(id, dto);
  }

  @Delete(':id/repositories/:repoId')
  removeRepository(@Param('id') id: string, @Param('repoId') repoId: string) {
    return this.projectsService.removeRepository(id, repoId);
  }
}
