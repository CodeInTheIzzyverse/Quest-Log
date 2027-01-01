import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as fsp from 'fs/promises';
import * as path from 'path';
import { Attachment, AttachmentEntityType } from '@questlog/shared';
import { StorageService } from '../storage/storage.service';
import { SystemService } from '../system/system.service';

@Injectable()
export class AttachmentsService {
  constructor(
    private readonly storage: StorageService,
    private readonly systemService: SystemService,
  ) {}

  async list(entityType?: AttachmentEntityType, entityId?: string): Promise<Attachment[]> {
    const all = await this.storage.readEntity<Attachment[]>('attachments');
    return all
      .filter((a) => {
        if (entityType && a.entityType !== entityType) return false;
        if (entityId && a.entityId !== entityId) return false;
        return true;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async upload(params: {
    entityType: AttachmentEntityType;
    entityId: string;
    originalName: string;
    mimeType: string;
    buffer: Buffer;
  }): Promise<Attachment> {
    if (!params.entityType || !params.entityId) {
      throw new BadRequestException('Debes indicar entityType y entityId para el adjunto.');
    }
    if (!params.buffer || params.buffer.length === 0) {
      throw new BadRequestException('El archivo adjunto está vacío.');
    }

    const dir = this.storage.ensureReady();
    const attachmentsDir = path.join(dir, 'attachments');
    await fsp.mkdir(attachmentsDir, { recursive: true });

    const id = crypto.randomUUID();
    const safeName = path
      .basename(params.originalName || 'archivo')
      .replace(/[<>:"/\\|?*\0]/g, '_');
    const storedName = `${id}_${safeName}`;
    const destPath = path.join(attachmentsDir, storedName);

    const sha256 = crypto.createHash('sha256').update(params.buffer).digest('hex');

    // Atomic write into <dataDirectory>/attachments/
    const tmpPath = `${destPath}.tmp.${crypto.randomUUID()}`;
    await fsp.writeFile(tmpPath, params.buffer);
    await fsp.rename(tmpPath, destPath);

    const record: Attachment = {
      id,
      entityType: params.entityType,
      entityId: params.entityId,
      originalName: params.originalName || safeName,
      storedName,
      mimeType: params.mimeType || 'application/octet-stream',
      sizeBytes: params.buffer.length,
      sha256,
      createdAt: new Date().toISOString(),
    };

    await this.storage.updateEntity<Attachment[]>('attachments', (list) => [
      ...list,
      record,
    ]);

    return record;
  }

  async getFileForDownload(id: string): Promise<{
    attachment: Attachment;
    filePath: string;
    integrityOk: boolean;
  }> {
    const dir = this.storage.ensureReady();
    const all = await this.storage.readEntity<Attachment[]>('attachments');
    const attachment = all.find((a) => a.id === id);
    if (!attachment) {
      throw new NotFoundException('Adjunto no encontrado.');
    }

    const filePath = path.join(dir, 'attachments', attachment.storedName);
    if (!fs.existsSync(filePath)) {
      throw new NotFoundException(
        `El archivo físico del adjunto ya no existe en ${filePath}`,
      );
    }

    const buf = await fsp.readFile(filePath);
    const actualHash = crypto.createHash('sha256').update(buf).digest('hex');
    const integrityOk = actualHash === attachment.sha256;

    return { attachment, filePath, integrityOk };
  }

  async openInDefaultApp(id: string): Promise<{ opened: boolean; path: string }> {
    const { filePath } = await this.getFileForDownload(id);
    return this.systemService.openLocalFile(filePath);
  }

  async remove(id: string): Promise<{ deleted: boolean }> {
    const dir = this.storage.ensureReady();
    let target: Attachment | undefined;

    await this.storage.updateEntity<Attachment[]>('attachments', (list) => {
      target = list.find((a) => a.id === id);
      if (!target) {
        throw new NotFoundException('Adjunto no encontrado.');
      }
      return list.filter((a) => a.id !== id);
    });

    if (target) {
      const filePath = path.join(dir, 'attachments', target.storedName);
      if (fs.existsSync(filePath)) {
        await fsp.unlink(filePath);
      }
    }

    return { deleted: true };
  }
}
