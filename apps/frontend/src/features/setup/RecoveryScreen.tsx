'use client';

import React, { useState } from 'react';
import { AlertTriangle, FolderOpen, RefreshCw, ShieldAlert } from 'lucide-react';
import type { StorageStatusResponse } from '@questlog/shared';
import { api } from '@/lib/api';
import { Button, Card, inputClass } from '@/components/ui/Primitives';

export function RecoveryScreen({
  status,
  onRecovered,
}: {
  status: StorageStatusResponse;
  onRecovered: () => void;
}) {
  const [customPath, setCustomPath] = useState(status.configuredDirectory || '');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const handleRetry = async () => {
    setLoading(true);
    setMessage(null);
    try {
      const next = await api.retryStorage();
      if (next.state === 'READY') {
        onRecovered();
      } else {
        setMessage(next.error || 'El directorio configurado sigue sin estar disponible.');
      }
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const handlePickExisting = async () => {
    setMessage(null);
    const res = await api.pickFolder(customPath || undefined);
    if (res.selectedPath) {
      setCustomPath(res.selectedPath);
    }
  };

  const handleConnectPath = async () => {
    if (!customPath.trim()) return;
    setLoading(true);
    setMessage(null);
    try {
      const validation = await api.validatePath(customPath);
      if (!validation.valid) {
        setMessage(validation.error || 'La ruta no es válida.');
        return;
      }
      if (!validation.hasExistingQuestLogData) {
        setMessage(
          'La carpeta seleccionada no contiene datos existentes de QuestLog (manifest.json + database/). Si deseas inicializar una base nueva allí, verifica primero que no tengas tu unidad original desconectada.',
        );
        return;
      }
      const next = await api.initializeStorage(validation.resolvedPath, true);
      if (next.state === 'READY') {
        onRecovered();
      } else {
        setMessage(next.error || 'No se pudo cargar el directorio seleccionado.');
      }
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <Card className="max-w-2xl w-full border-amber-500/50">
        <div className="flex items-start gap-3 mb-4">
          <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/40 text-amber-400">
            <ShieldAlert className="w-7 h-7" />
          </div>
          <div>
            <p className="font-pixel text-[11px] uppercase tracking-widest text-amber-400">
              Protección de Datos Activa
            </p>
            <h1 className="font-heading text-2xl font-bold">
              {status.state === 'CORRUPTED'
                ? 'Se detectaron problemas de integridad'
                : 'Directorio de datos no disponible'}
            </h1>
          </div>
        </div>

        <p className="text-sm text-[var(--ql-muted)] mb-4 leading-relaxed">
          QuestLog <strong className="text-white">NO</strong> ha creado una base de datos
          vacía ni ha sobrescrito tu configuración para proteger tus registros. Si tus
          datos están en una unidad externa o USB, conéctala y presiona{' '}
          <strong className="text-white">Reintentar</strong>.
        </p>

        <div className="p-3.5 rounded-lg bg-black/40 border border-[var(--ql-border)] text-xs space-y-1.5 mb-5">
          <div>
            <span className="text-[var(--ql-muted)]">Directorio configurado:</span>{' '}
            <code className="text-amber-300 break-all">
              {status.configuredDirectory || 'Ninguno'}
            </code>
          </div>
          <div>
            <span className="text-[var(--ql-muted)]">Archivo de configuración:</span>{' '}
            <code className="text-[var(--ql-secondary)] break-all">
              {status.configPath}
            </code>
          </div>
          {status.error && (
            <div className="text-red-300 pt-1 flex items-start gap-1.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{status.error}</span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2 mb-6">
          <Button onClick={handleRetry} disabled={loading}>
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Reintentar conexión
          </Button>
        </div>

        <div className="border-t border-[var(--ql-border)] pt-5 space-y-3">
          <h2 className="font-heading text-sm font-semibold">
            Seleccionar otro directorio existente de QuestLog
          </h2>
          <div className="flex gap-2">
            <input
              type="text"
              className={inputClass}
              value={customPath}
              onChange={(e) => setCustomPath(e.target.value)}
              placeholder="Ruta a un directorio existente de QuestLog"
            />
            <Button variant="secondary" onClick={handlePickExisting}>
              <FolderOpen className="w-4 h-4" />
              Explorar
            </Button>
            <Button
              variant="secondary"
              onClick={handleConnectPath}
              disabled={loading || !customPath.trim()}
            >
              Conectar
            </Button>
          </div>
          {message && (
            <p className="text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg p-2.5">
              {message}
            </p>
          )}
        </div>
      </Card>
    </div>
  );
}
