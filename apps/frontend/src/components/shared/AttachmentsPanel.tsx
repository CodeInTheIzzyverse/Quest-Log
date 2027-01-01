'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Paperclip,
  Upload,
  Download,
  ExternalLink,
  Trash2,
  ShieldCheck,
} from 'lucide-react';
import type { Attachment, AttachmentEntityType } from '@questlog/shared';
import { api } from '@/lib/api';
import { useApp } from './AppProvider';
import { Badge, Button } from '@/components/ui/Primitives';
import { formatBogotaDateTime, formatBytes } from '@/lib/format';

export function AttachmentsPanel({
  entityType,
  entityId,
  compact = false,
}: {
  entityType: AttachmentEntityType;
  entityId: string;
  compact?: boolean;
}) {
  const { notify } = useApp();
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async () => {
    if (!entityId) return;
    const list = await api.getAttachments(entityType, entityId);
    setAttachments(list);
  }, [entityType, entityId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      for (const f of Array.from(files)) {
        await api.uploadAttachment(entityType, entityId, f);
      }
      notify({
        title:
          files.length === 1
            ? `Archivo adjuntado: ${files[0].name}`
            : `${files.length} archivos adjuntados`,
        description: 'Guardado localmente en attachments/ con hash SHA-256.',
      });
      await load();
    } catch (e) {
      notify({
        title: 'Error al adjuntar archivo',
        description: (e as Error).message,
        variant: 'warning',
      });
    } finally {
      setUploading(false);
    }
  };

  const handleOpen = async (att: Attachment) => {
    try {
      await api.openAttachment(att.id);
    } catch (e) {
      notify({ title: (e as Error).message, variant: 'warning' });
    }
  };

  const handleDelete = async (att: Attachment) => {
    await api.deleteAttachment(att.id);
    notify({ title: `Adjunto eliminado: ${att.originalName}` });
    await load();
  };

  return (
    <div className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          handleFiles(e.dataTransfer.files);
        }}
        className={`rounded-xl border border-dashed p-4 text-center transition ${
          dragging
            ? 'border-[var(--ql-primary)] bg-[var(--ql-primary)]/15'
            : 'border-[var(--ql-border)] bg-black/20'
        }`}
      >
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 text-xs">
          <Upload className="w-4 h-4 text-[var(--ql-secondary)]" />
          <span className="text-[var(--ql-muted)]">
            {uploading
              ? 'Guardando en attachments/ y calculando SHA-256...'
              : 'Arrastra archivos aquí o selecciona desde tu equipo'}
          </span>
          <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--ql-surface-2)] border border-[var(--ql-border)] hover:border-[var(--ql-primary)] text-white font-medium cursor-pointer">
            <Paperclip className="w-3.5 h-3.5" />
            Seleccionar archivo
            <input
              type="file"
              multiple
              className="hidden"
              disabled={uploading}
              onChange={(e) => {
                handleFiles(e.target.files);
                e.target.value = '';
              }}
            />
          </label>
        </div>
      </div>

      {attachments.length === 0 ? (
        !compact && (
          <p className="text-xs text-[var(--ql-muted)]">
            No hay archivos adjuntos todavía.
          </p>
        )
      ) : (
        <div className="space-y-2">
          {attachments.map((att) => (
            <div
              key={att.id}
              className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-black/25 border border-[var(--ql-border)] text-xs"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <Paperclip className="w-3.5 h-3.5 text-[var(--ql-primary)] shrink-0" />
                  <span className="font-medium text-white truncate">
                    {att.originalName}
                  </span>
                  <Badge>{formatBytes(att.sizeBytes)}</Badge>
                </div>
                <div className="flex flex-wrap items-center gap-2 mt-0.5 text-[11px] text-[var(--ql-muted)]">
                  <span>{att.mimeType}</span>
                  <span>·</span>
                  <span>{formatBogotaDateTime(att.createdAt)}</span>
                  <span className="inline-flex items-center gap-1 text-emerald-400">
                    <ShieldCheck className="w-3 h-3" /> SHA-256: {att.sha256.slice(0, 8)}…
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  size="sm"
                  variant="secondary"
                  type="button"
                  onClick={() => handleOpen(att)}
                  title="Abrir archivo"
                >
                  <ExternalLink className="w-3.5 h-3.5" /> Abrir
                </Button>
                <a
                  href={api.getAttachmentDownloadUrl(att.id)}
                  download={att.originalName}
                >
                  <Button
                    size="sm"
                    variant="ghost"
                    type="button"
                    title="Descargar archivo"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </Button>
                </a>
                <Button
                  size="sm"
                  variant="ghost"
                  type="button"
                  onClick={() => handleDelete(att)}
                  title="Eliminar adjunto"
                >
                  <Trash2 className="w-3.5 h-3.5 text-red-400" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
