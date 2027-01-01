'use client';

import React, { useState } from 'react';
import {
  FolderOpen,
  CheckCircle2,
  AlertCircle,
  HardDrive,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { PathValidationResult } from '@questlog/shared';
import { api } from '@/lib/api';
import { formatBytes } from '@/lib/format';
import { Button, Card, inputClass } from '@/components/ui/Primitives';

export function FirstRunWizard({ onInitialized }: { onInitialized: () => void }) {
  const [selectedPath, setSelectedPath] = useState('');
  const [validation, setValidation] = useState<PathValidationResult | null>(null);
  const [picking, setPicking] = useState(false);
  const [validating, setValidating] = useState(false);
  const [initializing, setInitializing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runValidation = async (pathToCheck: string) => {
    const trimmed = pathToCheck.trim();
    if (!trimmed) {
      setValidation(null);
      setError('Debes escribir o seleccionar una ruta de carpeta.');
      return;
    }
    setValidating(true);
    setError(null);
    setValidation(null);
    try {
      const res = await api.validatePath(trimmed);
      setValidation(res);
    } catch (e) {
      setValidation(null);
      setError((e as Error).message || 'Error al validar la ruta.');
    } finally {
      setValidating(false);
    }
  };

  const handlePickFolder = async () => {
    if (picking) return;
    setPicking(true);
    setError(null);
    setValidation(null);
    try {
      const res = await api.pickFolder(selectedPath.trim() || undefined);
      if (res.selectedPath) {
        setSelectedPath(res.selectedPath);
        await runValidation(res.selectedPath);
      }
    } catch (e) {
      setValidation(null);
      setError(
        (e as Error).message ||
          'No se pudo abrir el selector nativo de carpetas de Windows.',
      );
    } finally {
      setPicking(false);
    }
  };

  const handleConfirm = async () => {
    if (!validation?.valid || error) return;
    setInitializing(true);
    setError(null);
    try {
      await api.initializeStorage(validation.resolvedPath, true);
      onInitialized();
    } catch (e) {
      setError((e as Error).message || 'No se pudo inicializar el directorio.');
    } finally {
      setInitializing(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <Card className="max-w-2xl w-full ql-glow-border">
        <div className="flex items-center gap-3 mb-2">
          <div className="w-11 h-11 rounded-xl bg-[var(--ql-primary)]/20 border border-[var(--ql-primary)] flex items-center justify-center">
            <Sparkles className="w-6 h-6 text-[var(--ql-primary)]" />
          </div>
          <div>
            <p className="font-pixel text-[11px] uppercase tracking-widest text-[var(--ql-secondary)]">
              Configuración Inicial Obligatoria
            </p>
            <h1 className="font-heading text-2xl font-bold">
              Bienvenido a QuestLog
            </h1>
          </div>
        </div>

        <p className="text-sm text-[var(--ql-muted)] mb-6 leading-relaxed">
          QuestLog es una aplicación <strong className="text-white">local-first</strong>.
          Tú tienes control total sobre dónde se guardan tus datos (tareas, materias,
          proyectos, sesiones Pomodoro, logros, adjuntos y respaldos). Tus datos
          principales nunca se guardarán silenciosamente en AppData ni dentro del código
          fuente.
        </p>

        <div className="space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--ql-muted)] mb-2">
              Ubicación física del directorio de datos
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                className={inputClass}
                placeholder="Ejemplo: E:\PersonalAccount\QuestLog\Data"
                value={selectedPath}
                onChange={(e) => {
                  setSelectedPath(e.target.value);
                  setValidation(null);
                  setError(null);
                }}
              />
              <Button
                variant="secondary"
                onClick={handlePickFolder}
                disabled={picking || validating || initializing}
                type="button"
              >
                <FolderOpen className="w-4 h-4" />
                {picking ? 'Abriendo...' : 'Explorar'}
              </Button>
              <Button
                variant="secondary"
                onClick={() => runValidation(selectedPath)}
                disabled={!selectedPath.trim() || validating || picking || initializing}
                type="button"
              >
                {validating ? 'Validando...' : 'Validar'}
              </Button>
            </div>
          </div>

          {error && (
            <div className="p-3 rounded-lg bg-red-500/15 border border-red-500/40 text-red-300 text-sm flex items-start gap-2">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {!error && validation && (
            <div
              className={`p-4 rounded-xl border text-sm space-y-2 ${
                validation.valid
                  ? 'bg-emerald-500/10 border-emerald-500/40'
                  : 'bg-red-500/10 border-red-500/40'
              }`}
            >
              <div className="flex items-center gap-2 font-semibold">
                {validation.valid ? (
                  <>
                    <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                    <span className="text-emerald-300">
                      Ubicación válida y lista para inicializar
                    </span>
                  </>
                ) : (
                  <>
                    <AlertCircle className="w-5 h-5 text-red-400" />
                    <span className="text-red-300">
                      {validation.error || 'La ubicación no es válida'}
                    </span>
                  </>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[var(--ql-muted)] pt-1">
                <div>
                  <span className="text-white font-medium">Ruta resuelta:</span>{' '}
                  <code className="break-all text-[var(--ql-secondary)]">
                    {validation.resolvedPath}
                  </code>
                </div>
                <div>
                  <span className="text-white font-medium">Estado:</span>{' '}
                  {validation.exists
                    ? validation.hasExistingQuestLogData
                      ? 'Contiene datos existentes de QuestLog (se conectará sin sobrescribir)'
                      : 'Carpeta existente'
                    : validation.canCreate
                      ? 'Se creará automáticamente'
                      : 'No se puede crear'}
                </div>
                <div className="flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  Permisos de escritura:{' '}
                  <strong className="text-white">
                    {validation.writable ? 'Verificados' : 'Sin permisos'}
                  </strong>
                </div>
                <div className="flex items-center gap-1.5">
                  <HardDrive className="w-3.5 h-3.5 text-[var(--ql-secondary)]" />
                  Espacio disponible:{' '}
                  <strong className="text-white">
                    {formatBytes(validation.freeSpaceBytes)}
                  </strong>
                </div>
              </div>
            </div>
          )}

          <div className="p-3 rounded-lg bg-white/5 border border-[var(--ql-border)] text-xs text-[var(--ql-muted)]">
            <strong className="text-white">Nota sobre configuración vs. datos:</strong>{' '}
            Solo se guardará la ruta de esta carpeta en{' '}
            <code>%LOCALAPPDATA%\QuestLog\questlog.config.json</code>. Toda la base de
            datos JSON, adjuntos y respaldos vivirán únicamente en la carpeta que elijas
            arriba.
          </div>

          <div className="flex justify-end pt-2">
            <Button
              size="lg"
              disabled={!validation?.valid || Boolean(error) || initializing}
              onClick={handleConfirm}
            >
              {initializing
                ? 'Inicializando almacenamiento...'
                : validation?.hasExistingQuestLogData
                  ? 'Conectar con datos existentes'
                  : 'Confirmar e inicializar QuestLog'}
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
}
