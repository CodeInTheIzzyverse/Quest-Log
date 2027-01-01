import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Response } from 'express';
import * as fs from 'fs';
import { AttachmentEntityType } from '@questlog/shared';
import { AttachmentsService } from './attachments.service';

interface UploadedMultipartFile {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
  size: number;
}

@Controller('attachments')
export class AttachmentsController {
  constructor(private readonly attachmentsService: AttachmentsService) {}

  @Get()
  list(
    @Query('entityType') entityType?: AttachmentEntityType,
    @Query('entityId') entityId?: string,
  ) {
    return this.attachmentsService.list(entityType, entityId);
  }

  @Post()
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 50 * 1024 * 1024 }, // 50 MB local limit
    }),
  )
  upload(
    @UploadedFile() file: UploadedMultipartFile | undefined,
    @Body('entityType') entityType: AttachmentEntityType,
    @Body('entityId') entityId: string,
  ) {
    if (!file) {
      throw new BadRequestException('Debes adjuntar un archivo.');
    }
    // Fix UTF-8 filename encoding from multipart headers if needed
    const originalName = Buffer.from(file.originalname, 'latin1').toString('utf8');
    return this.attachmentsService.upload({
      entityType,
      entityId,
      originalName,
      mimeType: file.mimetype,
      buffer: file.buffer,
    });
  }

  @Get(':id/download')
  async download(@Param('id') id: string, @Res() res: Response) {
    const { attachment, filePath, integrityOk } =
      await this.attachmentsService.getFileForDownload(id);
    res.setHeader('Content-Type', attachment.mimeType || 'application/octet-stream');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename*=UTF-8''${encodeURIComponent(attachment.originalName)}`,
    );
    res.setHeader('X-QuestLog-SHA256-Valid', String(integrityOk));
    fs.createReadStream(filePath).pipe(res);
  }

  @Post(':id/open')
  open(@Param('id') id: string) {
    return this.attachmentsService.openInDefaultApp(id);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.attachmentsService.remove(id);
  }
}
