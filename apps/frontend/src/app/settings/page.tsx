'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Palette,
  Timer,
  Sword,
  Bell,
  Database,
  FolderOpen,
  Download,
  Upload,
  ShieldCheck,
  RefreshCw,
  HardDrive,
  Volume2,
  Plus,
  Trash2,
  ArrowRightLeft,
  Check,
  AlertTriangle,
} from 'lucide-react';
import type {
  BackupMetadata,
  MigrationResult,
  Reminder,
  ReminderCategory,
  SoundEffectId,
  StorageStatsResponse,
  ThemeId,
  UiDensity,
} from '@questlog/shared';
import { THEME_PRESETS } from '@questlog/shared';
import { api } from '@/lib/api';
import { useApp } from '@/components/shared/AppProvider';
import { AvatarCustomizer, PixelAvatar } from '@/components/shared/PixelAvatar';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  Modal,
  inputClass,
} from '@/components/ui/Primitives';
import {
  formatBogotaDateTime,
  formatBytes,
  SOUND_EFFECT_LABELS,
} from '@/lib/format';
import { playSoundEffect } from '@/lib/sounds';

export default function SettingsPage() {
  const { settings, updateSettings, notify, refreshAll } = useApp();
  const [tab, setTab] = useState<
    'appearance' | 'pomodoro' | 'rpg' | 'notifications' | 'data'
  >('appearance');

  // Data management state
  const [stats, setStats] = useState<StorageStatsResponse | null>(null);
  const [backups, setBackups] = useState<BackupMetadata[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [newReminder, setNewReminder] = useState({
    title: '',
    scheduledAt: new Date(Date.now() + 3600000).toISOString().slice(0, 16),
    advanceMinutes: 10,
    category: 'custom' as ReminderCategory,
    sound: settings.defaultNotificationSound || ('pixel-notification' as SoundEffectId),
  });

  // Avatar modal
  const [avatarOpen, setAvatarOpen] = useState(false);

  // Migration wizard state
  const [migrateOpen, setMigrateOpen] = useState(false);
  const [migrateTarget, setMigrateTarget] = useState('');
  const [migrateMode, setMigrateMode] = useState<'copy' | 'move'>('copy');
  const [preserveBackups, setPreserveBackups] = useState(true);
  const [migrating, setMigrating] = useState(false);
  const [lastMigration, setLastMigration] = useState<MigrationResult | null>(null);
  const [confirmCleanupOld, setConfirmCleanupOld] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState<BackupMetadata | null>(null);

  // Reset QuestLog Data modal
  const [resetOpen, setResetOpen] = useState(false);
  const [resetConfirmText, setResetConfirmText] = useState('');
  const [resetDeleteBackups, setResetDeleteBackups] = useState(false);
  const [resetting, setResetting] = useState(false);

  const loadDataSection = useCallback(async () => {
    const [st, bk, rem] = await Promise.all([
      api.getStorageStats(),
      api.listBackups(),
      api.getReminders(),
    ]);
    setStats(st);
    setBackups(bk);
    setReminders(rem);
  }, []);

  useEffect(() => {
    loadDataSection();
  }, [loadDataSection]);

  const handleExport = async () => {
    const data = await api.exportData();
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `questlog-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify({ title: 'Exportación JSON descargada' });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await api.importData(parsed);
      notify({
        title: `Importación exitosa (${res.importedEntities} entidades)`,
        description: 'Se creó un respaldo automático previo a la importación.',
      });
      await refreshAll();
      await loadDataSection();
    } catch (err) {
      notify({
        title: 'Error al importar',
        description: (err as Error).message,
        variant: 'warning',
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleRunMigration = async () => {
    if (!migrateTarget.trim()) return;
    setMigrating(true);
    try {
      const result = await api.migrateStorage({
        targetDirectory: migrateTarget,
        mode: migrateMode,
        preserveBackups,
        confirmOverwrite: false,
      });
      setLastMigration(result);
      setMigrateOpen(false);
      notify({
        title: 'Migración verificada y completada',
        description: `${result.verifiedFiles} archivos verificados con SHA-256. El directorio original fue conservado.`,
      });
      await refreshAll();
      await loadDataSection();
    } catch (err) {
      notify({
        title: 'Error en migración',
        description: (err as Error).message,
        variant: 'warning',
      });
    } finally {
      setMigrating(false);
    }
  };

  const handleCleanupOldDir = async () => {
    if (!lastMigration) return;
    try {
      await api.cleanupOldDirectory(lastMigration.sourceDirectory);
      notify({ title: 'Directorio anterior eliminado manualmente' });
      setLastMigration(null);
    } catch (err) {
      notify({ title: (err as Error).message, variant: 'warning' });
    } finally {
      setConfirmCleanupOld(false);
    }
  };

  const handleResetQuestLog = async () => {
    if (resetConfirmText.trim().toUpperCase() !== 'REINICIAR') return;
    setResetting(true);
    try {
      await api.resetStorage(resetDeleteBackups);
      setResetOpen(false);
      setResetConfirmText('');
      await refreshAll();
    } catch (err) {
      notify({
        title: 'Error al reiniciar datos',
        description: (err as Error).message,
        variant: 'warning',
      });
    } finally {
      setResetting(false);
    }
  };

  const handleRequestBrowserNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    const perm = await Notification.requestPermission();
    notify({
      title:
        perm === 'granted'
          ? 'Notificaciones del navegador activadas'
          : `Permiso de notificaciones: ${perm}`,
    });
  };

  const soundIds = Object.keys(SOUND_EFFECT_LABELS) as SoundEffectId[];

  return (
    <div className="space-y-6">
      <div>
        <p className="font-pixel text-[10px] text-[var(--ql-secondary)] uppercase">
          Personalización · Reglas RPG · Almacenamiento Local
        </p>
        <h1 className="font-heading text-2xl font-bold">Configuración</h1>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['appearance', 'Apariencia y Temas', Palette],
            ['pomodoro', 'Pomodoro', Timer],
            ['rpg', 'Gamificación RPG', Sword],
            ['notifications', 'Notificaciones y Recordatorios', Bell],
            ['data', 'Gestión de Datos', Database],
          ] as const
        ).map(([id, label, Icon]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition cursor-pointer ${
              tab === id
                ? 'bg-[var(--ql-primary)] text-white'
                : 'bg-[var(--ql-surface-2)] text-[var(--ql-muted)] hover:text-white'
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}
      </div>

      {/* TAB: Appearance */}
      {tab === 'appearance' && (
        <Card className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-black/25 border border-[var(--ql-border)]">
            <div className="flex items-center gap-3.5">
              <PixelAvatar config={settings.avatar} size={56} />
              <div>
                <div className="font-heading font-bold text-sm">
                  {settings.userName}
                </div>
                <div className="text-xs text-[var(--ql-muted)]">
                  Avatar pixel art local guardado en tu configuración persistente
                </div>
              </div>
            </div>
            <Button variant="secondary" size="sm" onClick={() => setAvatarOpen(true)}>
              Personalizar Avatar
            </Button>
          </div>

          <div>
            <label className="block text-xs text-[var(--ql-muted)] mb-1">
              Nombre del aventurero (saludo y perfil RPG)
            </label>
            <input
              className={`${inputClass} max-w-sm`}
              value={settings.userName}
              onChange={(e) => updateSettings({ userName: e.target.value })}
            />
          </div>

          <div>
            <h2 className="font-heading text-sm font-semibold mb-3">
              Tema Oscuro (Siempre Modo Oscuro)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {(Object.keys(THEME_PRESETS) as ThemeId[]).map((id) => {
                const preset = THEME_PRESETS[id];
                const active = settings.theme === id;
                return (
                  <button
                    key={id}
                    onClick={() =>
                      updateSettings({ theme: id, accentColor: preset.primary })
                    }
                    className={`p-4 rounded-xl text-left border transition cursor-pointer ${
                      active
                        ? 'border-[var(--ql-primary)] bg-[var(--ql-primary)]/15 ql-glow-border'
                        : 'border-[var(--ql-border)] bg-black/25 hover:border-white/30'
                    }`}
                  >
                    <div className="flex gap-2 mb-2">
                      <span
                        className="w-5 h-5 rounded-full"
                        style={{ backgroundColor: preset.primary }}
                      />
                      <span
                        className="w-5 h-5 rounded-full"
                        style={{ backgroundColor: preset.secondary }}
                      />
                    </div>
                    <div className="font-heading font-bold text-sm">{preset.name}</div>
                    <div className="text-xs text-[var(--ql-muted)] mt-0.5">
                      {preset.description}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">
                Color de acento personalizado
              </label>
              <input
                type="color"
                className={`${inputClass} h-10 p-1 w-28`}
                value={settings.accentColor}
                onChange={(e) => updateSettings({ accentColor: e.target.value })}
              />
            </div>

            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">
                Densidad de interfaz
              </label>
              <select
                className={inputClass}
                value={settings.density}
                onChange={(e) =>
                  updateSettings({ density: e.target.value as UiDensity })
                }
              >
                <option value="compact">Compacta</option>
                <option value="comfortable">Cómoda</option>
                <option value="spacious">Amplia</option>
              </select>
            </div>

            <div className="flex items-end">
              <label className="flex items-center gap-2 text-xs cursor-pointer pb-2">
                <input
                  type="checkbox"
                  checked={settings.animationsEnabled}
                  onChange={(e) =>
                    updateSettings({ animationsEnabled: e.target.checked })
                  }
                />
                <span>Habilitar animaciones y transiciones</span>
              </label>
            </div>
          </div>
        </Card>
      )}

      {/* TAB: Pomodoro */}
      {tab === 'pomodoro' && (
        <Card className="space-y-4 max-w-2xl">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">
                Enfoque (min)
              </label>
              <input
                type="number"
                min={1}
                className={inputClass}
                value={settings.pomodoro.focusMinutes}
                onChange={(e) =>
                  updateSettings({
                    pomodoro: {
                      ...settings.pomodoro,
                      focusMinutes: Number(e.target.value),
                    },
                  })
                }
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">
                Descanso corto
              </label>
              <input
                type="number"
                min={1}
                className={inputClass}
                value={settings.pomodoro.shortBreakMinutes}
                onChange={(e) =>
                  updateSettings({
                    pomodoro: {
                      ...settings.pomodoro,
                      shortBreakMinutes: Number(e.target.value),
                    },
                  })
                }
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">
                Descanso largo
              </label>
              <input
                type="number"
                min={1}
                className={inputClass}
                value={settings.pomodoro.longBreakMinutes}
                onChange={(e) =>
                  updateSettings({
                    pomodoro: {
                      ...settings.pomodoro,
                      longBreakMinutes: Number(e.target.value),
                    },
                  })
                }
              />
            </div>
            <div>
              <label className="block text-xs text-[var(--ql-muted)] mb-1">
                Intervalo largo
              </label>
              <input
                type="number"
                min={1}
                className={inputClass}
                value={settings.pomodoro.longBreakInterval}
                onChange={(e) =>
                  updateSettings({
                    pomodoro: {
                      ...settings.pomodoro,
                      longBreakInterval: Number(e.target.value),
                    },
                  })
                }
              />
            </div>
          </div>

          <div className="space-y-2 pt-2">
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={settings.pomodoro.autoStartBreaks}
                onChange={(e) =>
                  updateSettings({
                    pomodoro: {
                      ...settings.pomodoro,
                      autoStartBreaks: e.target.checked,
                    },
                  })
                }
              />
              <span>Iniciar descansos automáticamente al terminar enfoque</span>
            </label>
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={settings.pomodoro.autoStartFocus}
                onChange={(e) =>
                  updateSettings({
                    pomodoro: {
                      ...settings.pomodoro,
                      autoStartFocus: e.target.checked,
                    },
                  })
                }
              />
              <span>Iniciar siguiente enfoque automáticamente al terminar descanso</span>
            </label>
          </div>
        </Card>
      )}

      {/* TAB: RPG */}
      {tab === 'rpg' && (
        <Card className="space-y-4 max-w-2xl">
          <h2 className="font-heading text-sm font-semibold">
            Valores de Recompensa XP (Configurables)
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {(
              [
                ['taskCompletedXp', 'Tarea completada (XP)'],
                ['subtaskCompletedXp', 'Subtarea completada (XP)'],
                ['deliverableCompletedXp', 'Entregable completado (XP)'],
                ['pomodoroCompletedXp', 'Pomodoro completado (XP)'],
                ['dailyGoalCompletedXp', 'Meta diaria (XP)'],
                ['streakMilestone7Xp', 'Racha 7 días (XP)'],
                ['projectCompletedXp', 'Proyecto completado (XP)'],
                ['dailyFocusGoalMinutes', 'Meta diaria enfoque (min)'],
              ] as const
            ).map(([field, label]) => (
              <div key={field}>
                <label className="block text-xs text-[var(--ql-muted)] mb-1">
                  {label}
                </label>
                <input
                  type="number"
                  min={0}
                  className={inputClass}
                  value={settings.rpg[field] ?? 0}
                  onChange={(e) =>
                    updateSettings({
                      rpg: { ...settings.rpg, [field]: Number(e.target.value) },
                    })
                  }
                />
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* TAB: Notifications, Sounds & Reminders */}
      {tab === 'notifications' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card className="space-y-4">
            <h2 className="font-heading text-base font-semibold flex items-center gap-2">
              <Volume2 className="w-4 h-4 text-[var(--ql-secondary)]" />
              Sonidos y Notificaciones
            </h2>
            <label className="flex items-center gap-2 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={settings.soundsEnabled}
                onChange={(e) => updateSettings({ soundsEnabled: e.target.checked })}
              />
              <span>Activar efectos de sonido pixel-art</span>
            </label>
            <div>
              <div className="flex justify-between text-xs text-[var(--ql-muted)] mb-1">
                <span>Volumen general</span>
                <span>{Math.round(settings.soundVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.soundVolume}
                onChange={(e) =>
                  updateSettings({ soundVolume: Number(e.target.value) })
                }
                className="w-full accent-[var(--ql-primary)]"
              />
            </div>

            {/* Real Active Sound Selector for General Notifications */}
            <div className="space-y-2 pt-2 border-t border-[var(--ql-border)]">
              <p className="text-xs font-semibold text-white">
                Sonido activo para notificaciones y recordatorios:
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {soundIds.map((id) => {
                  const selected = settings.defaultNotificationSound === id;
                  return (
                    <div
                      key={id}
                      onClick={() => {
                        updateSettings({ defaultNotificationSound: id });
                        if (settings.soundsEnabled) {
                          playSoundEffect(id, settings.soundVolume);
                        }
                      }}
                      className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs cursor-pointer transition ${
                        selected
                          ? 'border-[var(--ql-primary)] bg-[var(--ql-primary)]/15 text-white'
                          : 'border-[var(--ql-border)] bg-black/25 text-[var(--ql-muted)] hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        {selected && <Check className="w-3.5 h-3.5 text-[var(--ql-primary)] shrink-0" />}
                        {SOUND_EFFECT_LABELS[id]}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          playSoundEffect(id, settings.soundVolume);
                        }}
                        className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px] text-white cursor-pointer shrink-0"
                        title="Escuchar vista previa"
                      >
                        ▶ Probar
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Pomodoro Sound Selectors */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <div>
                <label className="block text-xs text-[var(--ql-muted)] mb-1">
                  Sonido al terminar Enfoque
                </label>
                <div className="flex gap-1.5">
                  <select
                    className={`${inputClass} text-xs`}
                    value={settings.pomodoro.focusCompleteSound}
                    onChange={(e) =>
                      updateSettings({
                        pomodoro: {
                          ...settings.pomodoro,
                          focusCompleteSound: e.target.value as SoundEffectId,
                        },
                      })
                    }
                  >
                    {soundIds.map((id) => (
                      <option key={id} value={id}>
                        {SOUND_EFFECT_LABELS[id]}
                      </option>
                    ))}
                  </select>
                  <Button
                    size="sm"
                    variant="secondary"
                    type="button"
                    onClick={() =>
                      playSoundEffect(
                        settings.pomodoro.focusCompleteSound,
                        settings.soundVolume,
                      )
                    }
                  >
                    ▶
                  </Button>
                </div>
              </div>
              <div>
                <label className="block text-xs text-[var(--ql-muted)] mb-1">
                  Sonido al terminar Descanso
                </label>
                <div className="flex gap-1.5">
                  <select
                    className={`${inputClass} text-xs`}
                    value={settings.pomodoro.breakCompleteSound}
                    onChange={(e) =>
                      updateSettings({
                        pomodoro: {
                          ...settings.pomodoro,
                          breakCompleteSound: e.target.value as SoundEffectId,
                        },
                      })
                    }
                  >
                    {soundIds.map((id) => (
                      <option key={id} value={id}>
                        {SOUND_EFFECT_LABELS[id]}
                      </option>
                    ))}
                  </select>
                  <Button
                    size="sm"
                    variant="secondary"
                    type="button"
                    onClick={() =>
                      playSoundEffect(
                        settings.pomodoro.breakCompleteSound,
                        settings.soundVolume,
                      )
                    }
                  >
                    ▶
                  </Button>
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-[var(--ql-border)] space-y-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={handleRequestBrowserNotifications}
              >
                <Bell className="w-3.5 h-3.5" /> Solicitar permiso de notificaciones del
                navegador
              </Button>
              <div className="p-3 rounded-lg bg-black/30 border border-[var(--ql-border)] text-[11px] text-[var(--ql-muted)] space-y-1">
                <p className="text-white font-semibold">
                  Notificaciones nativas de Windows con el navegador cerrado:
                </p>
                <p>
                  <code>scripts\start.bat</code> inicia el servicio local de bandeja{' '}
                  <code>scripts\notification-daemon.ps1</code>, que consulta tus
                  recordatorios pendientes y muestra notificaciones nativas de Windows
                  aunque cierres Chrome. Para iniciarlo automáticamente con Windows,
                  ejecuta <code>scripts\register-autostart.ps1</code>.
                </p>
              </div>
            </div>
          </Card>

          <Card className="space-y-4">
            <h2 className="font-heading text-base font-semibold">
              Recordatorios Programados ({reminders.length})
            </h2>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newReminder.title.trim()) return;
                await api.createReminder({
                  ...newReminder,
                  sound: settings.defaultNotificationSound,
                });
                setNewReminder({ ...newReminder, title: '' });
                notify({ title: 'Recordatorio programado' });
                await loadDataSection();
              }}
              className="space-y-2"
            >
              <input
                required
                className={inputClass}
                placeholder="Título del recordatorio..."
                value={newReminder.title}
                onChange={(e) =>
                  setNewReminder({ ...newReminder, title: e.target.value })
                }
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="datetime-local"
                  className={inputClass}
                  value={newReminder.scheduledAt}
                  onChange={(e) =>
                    setNewReminder({ ...newReminder, scheduledAt: e.target.value })
                  }
                />
                <Button type="submit">
                  <Plus className="w-4 h-4" /> Programar
                </Button>
              </div>
            </form>

            <div className="space-y-2 max-h-72 overflow-y-auto">
              {reminders.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between p-2.5 rounded-lg bg-black/25 border border-[var(--ql-border)] text-xs"
                >
                  <div>
                    <div className="font-medium text-white">{r.title}</div>
                    <div className="text-[var(--ql-muted)]">
                      {formatBogotaDateTime(r.scheduledAt)}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={async () => {
                      await api.deleteReminder(r.id);
                      await loadDataSection();
                    }}
                  >
                    <Trash2 className="w-3.5 h-3.5 text-red-400" />
                  </Button>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}

      {/* TAB: Data Management */}
      {tab === 'data' && stats && (
        <div className="space-y-6">
          <Card className="space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h2 className="font-heading text-base font-semibold flex items-center gap-2">
                  <HardDrive className="w-4 h-4 text-[var(--ql-secondary)]" />
                  Directorio de Datos Activo
                </h2>
                <code className="block text-xs text-[var(--ql-secondary)] mt-1 break-all">
                  {stats.dataDirectory}
                </code>
              </div>
              <Badge color={stats.integrityOk ? '#10b981' : '#ef4444'}>
                {stats.integrityOk
                  ? 'Integridad Verificada ✓'
                  : 'Problemas detectados'}
              </Badge>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div className="p-3 rounded-lg bg-black/25 border border-[var(--ql-border)]">
                <div className="text-[var(--ql-muted)]">Uso total en disco</div>
                <div className="font-heading text-lg font-bold mt-0.5">
                  {formatBytes(stats.totalSizeBytes)}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-black/25 border border-[var(--ql-border)]">
                <div className="text-[var(--ql-muted)]">Respaldos</div>
                <div className="font-heading text-lg font-bold mt-0.5">
                  {stats.backupCount}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-black/25 border border-[var(--ql-border)]">
                <div className="text-[var(--ql-muted)]">Último respaldo</div>
                <div className="font-medium mt-1">
                  {stats.lastBackupAt
                    ? formatBogotaDateTime(stats.lastBackupAt)
                    : 'Ninguno todavía'}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-black/25 border border-[var(--ql-border)]">
                <div className="text-[var(--ql-muted)]">Versión de esquema</div>
                <div className="font-heading text-lg font-bold mt-0.5">
                  v{stats.manifest?.schemaVersion || 2}
                </div>
              </div>
            </div>

            <div>
              <p className="text-xs text-[var(--ql-muted)] mb-2">
                Registros por entidad:
              </p>
              <div className="flex flex-wrap gap-2">
                {Object.entries(stats.entityCounts).map(([k, v]) => (
                  <Badge key={k}>
                    {k}: <strong>{v}</strong>
                  </Badge>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--ql-border)]">
              <Button onClick={() => setMigrateOpen(true)}>
                <ArrowRightLeft className="w-4 h-4" /> Cambiar / Migrar Directorio
              </Button>
              <Button
                variant="secondary"
                onClick={async () => {
                  await api.createManualBackup('Respaldo manual desde Configuración');
                  notify({ title: 'Respaldo manual creado correctamente' });
                  await loadDataSection();
                }}
              >
                Crear respaldo manual
              </Button>
              <Button
                variant="secondary"
                onClick={async () => {
                  const res = await api.validateIntegrity();
                  notify({
                    title: res.ok
                      ? 'Integridad de todos los archivos JSON verificada'
                      : 'Se encontraron problemas de integridad',
                    description: res.issues.join('; '),
                    variant: res.ok ? 'success' : 'warning',
                  });
                  await loadDataSection();
                }}
              >
                <ShieldCheck className="w-4 h-4" /> Validar integridad
              </Button>
              <Button variant="secondary" onClick={handleExport}>
                <Download className="w-4 h-4" /> Exportar todo (JSON)
              </Button>
              <label className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-[var(--ql-surface-2)] border border-[var(--ql-border)] hover:border-[var(--ql-primary)] cursor-pointer">
                <Upload className="w-4 h-4" /> Importar JSON
                <input
                  type="file"
                  accept="application/json"
                  className="hidden"
                  onChange={handleImportFile}
                />
              </label>
              <Button variant="secondary" onClick={() => api.openDataDir()}>
                <FolderOpen className="w-4 h-4" /> Abrir carpeta de datos
              </Button>
              <Button variant="secondary" onClick={() => api.openBackupDir()}>
                <FolderOpen className="w-4 h-4" /> Abrir respaldos
              </Button>
            </div>

            {lastMigration && lastMigration.mode === 'move' && (
              <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/40 text-xs space-y-2">
                <p className="text-amber-200">
                  <strong>Migración (Mover) verificada:</strong> Tus datos ya están
                  activos en <code>{lastMigration.targetDirectory}</code>. Por seguridad,
                  la carpeta original (<code>{lastMigration.sourceDirectory}</code>) no se
                  eliminó automáticamente.
                </p>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => setConfirmCleanupOld(true)}
                >
                  Eliminar carpeta original manualmente
                </Button>
              </div>
            )}
          </Card>

          {/* Backups History */}
          <Card className="space-y-3">
            <h2 className="font-heading text-base font-semibold">
              Historial de Respaldos ({backups.length})
            </h2>
            {backups.length === 0 ? (
              <p className="text-xs text-[var(--ql-muted)]">
                Aún no se han creado respaldos.
              </p>
            ) : (
              <div className="space-y-2">
                {backups.map((b) => (
                  <div
                    key={b.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-black/25 border border-[var(--ql-border)] text-xs"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <Badge color={b.type === 'manual' ? '#06b6d4' : '#a855f7'}>
                          {b.type === 'manual' ? 'Manual' : 'Automático'}
                        </Badge>
                        <span className="font-mono text-white">{b.id}</span>
                      </div>
                      <div className="text-[var(--ql-muted)] mt-1">
                        {formatBogotaDateTime(b.createdAt)} · {formatBytes(b.sizeBytes)} ·{' '}
                        {b.reason || 'Respaldo completo'}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => setRestoreTarget(b)}
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Restaurar
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Danger Zone: Delete Data & Reset QuestLog */}
          <Card className="border-red-500/40 space-y-3">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <h2 className="font-heading text-base font-semibold text-red-300">
                  Eliminar datos y reiniciar QuestLog
                </h2>
                <p className="text-xs text-[var(--ql-muted)] leading-relaxed">
                  Elimina únicamente los archivos propios de QuestLog dentro de tu carpeta
                  de datos (<code>database/</code>, <code>attachments/</code>,{' '}
                  <code>logs/</code> y <code>manifest.json</code>) y reinicia la
                  configuración para volver a ejecutar el asistente inicial. Nunca borra
                  archivos externos, documentos en otras carpetas ni el código fuente.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <Button variant="secondary" size="sm" onClick={handleExport}>
                <Download className="w-3.5 h-3.5" /> Descargar copia de seguridad primero
              </Button>
              <Button
                variant="danger"
                size="sm"
                onClick={() => {
                  setResetConfirmText('');
                  setResetDeleteBackups(false);
                  setResetOpen(true);
                }}
              >
                <Trash2 className="w-3.5 h-3.5" /> Eliminar datos y comenzar desde cero
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Avatar Customizer Modal */}
      <Modal
        open={avatarOpen}
        onClose={() => setAvatarOpen(false)}
        title="Personalizar Avatar Pixel Art"
      >
        <AvatarCustomizer
          value={settings.avatar}
          onSave={async (nextAvatar) => {
            await updateSettings({ avatar: nextAvatar });
            notify({ title: 'Avatar pixel art guardado localmente' });
            setAvatarOpen(false);
          }}
        />
      </Modal>

      {/* Reset QuestLog Data Confirmation Modal */}
      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Confirmar reinicio total de QuestLog"
      >
        <div className="space-y-4 text-xs">
          <div className="p-3 rounded-lg bg-red-500/15 border border-red-500/40 text-red-200 leading-relaxed">
            Esta acción eliminará tus tareas, materias, semestres, proyectos, sesiones
            Pomodoro, adjuntos y progreso RPG almacenados dentro de{' '}
            <code className="break-all">{stats?.dataDirectory}</code>, y te devolverá al
            asistente de configuración inicial.
          </div>

          <Button
            type="button"
            variant="secondary"
            className="w-full"
            onClick={handleExport}
          >
            <Download className="w-4 h-4" /> Descargar respaldo JSON antes de borrar
          </Button>

          <label className="flex items-center gap-2 cursor-pointer text-[var(--ql-muted)]">
            <input
              type="checkbox"
              checked={resetDeleteBackups}
              onChange={(e) => setResetDeleteBackups(e.target.checked)}
            />
            <span>
              Eliminar también la carpeta <code>backups/</code> (si la dejas desmarcada,
              tus respaldos se conservan)
            </span>
          </label>

          <div>
            <label className="block text-[var(--ql-muted)] mb-1">
              Escribe <strong className="text-white">REINICIAR</strong> para confirmar:
            </label>
            <input
              className={inputClass}
              placeholder="REINICIAR"
              value={resetConfirmText}
              onChange={(e) => setResetConfirmText(e.target.value)}
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setResetOpen(false)}>
              Cancelar
            </Button>
            <Button
              variant="danger"
              disabled={
                resetConfirmText.trim().toUpperCase() !== 'REINICIAR' || resetting
              }
              onClick={handleResetQuestLog}
            >
              {resetting ? 'Reiniciando...' : 'Eliminar datos y reiniciar'}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Migration Wizard Modal */}
      <Modal
        open={migrateOpen}
        onClose={() => setMigrateOpen(false)}
        title="Migrar Directorio de Datos de Forma Segura"
      >
        <div className="space-y-4 text-xs">
          <p className="text-[var(--ql-muted)] leading-relaxed">
            La migración crea un respaldo previo, copia todos los archivos JSON y
            adjuntos, verifica cada archivo mediante hash <strong>SHA-256</strong> y solo
            actualiza la configuración cuando la verificación es 100% exitosa. Nunca se
            elimina el directorio original automáticamente.
          </p>

          <div>
            <label className="block text-[var(--ql-muted)] mb-1">
              Nuevo directorio destino
            </label>
            <div className="flex gap-2">
              <input
                className={inputClass}
                placeholder="Ej. D:\MisDatos\QuestLog-Data"
                value={migrateTarget}
                onChange={(e) => setMigrateTarget(e.target.value)}
              />
              <Button
                type="button"
                variant="secondary"
                onClick={async () => {
                  try {
                    const res = await api.pickFolder();
                    if (res.selectedPath) setMigrateTarget(res.selectedPath);
                  } catch (e) {
                    notify({ title: (e as Error).message, variant: 'warning' });
                  }
                }}
              >
                <FolderOpen className="w-4 h-4" /> Explorar
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setMigrateMode('copy')}
              className={`p-3 rounded-lg border text-left cursor-pointer ${
                migrateMode === 'copy'
                  ? 'border-[var(--ql-primary)] bg-[var(--ql-primary)]/15'
                  : 'border-[var(--ql-border)] bg-black/25'
              }`}
            >
              <div className="font-semibold text-white">Copiar (Recomendado)</div>
              <div className="text-[var(--ql-muted)] mt-0.5">
                Conserva intactos los datos en el directorio original.
              </div>
            </button>
            <button
              type="button"
              onClick={() => setMigrateMode('move')}
              className={`p-3 rounded-lg border text-left cursor-pointer ${
                migrateMode === 'move'
                  ? 'border-[var(--ql-primary)] bg-[var(--ql-primary)]/15'
                  : 'border-[var(--ql-border)] bg-black/25'
              }`}
            >
              <div className="font-semibold text-white">Mover (Verificado)</div>
              <div className="text-[var(--ql-muted)] mt-0.5">
                Copia y verifica primero; luego te ofrece limpiar el original manualmente.
              </div>
            </button>
          </div>

          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={preserveBackups}
              onChange={(e) => setPreserveBackups(e.target.checked)}
            />
            <span>Conservar historial de respaldos en el nuevo directorio</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setMigrateOpen(false)}>
              Cancelar
            </Button>
            <Button
              disabled={!migrateTarget.trim() || migrating}
              onClick={handleRunMigration}
            >
              {migrating ? 'Migrando y verificando SHA-256...' : 'Iniciar Migración Segura'}
            </Button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(restoreTarget)}
        title="Restaurar respaldo"
        message={`¿Deseas restaurar el respaldo ${restoreTarget?.id}? Se creará automáticamente un respaldo de seguridad del estado actual antes de restaurar.`}
        confirmLabel="Restaurar respaldo"
        onConfirm={async () => {
          if (!restoreTarget) return;
          await api.restoreBackup(restoreTarget.id);
          setRestoreTarget(null);
          notify({ title: 'Respaldo restaurado correctamente' });
          await refreshAll();
          await loadDataSection();
        }}
        onCancel={() => setRestoreTarget(null)}
      />

      <ConfirmDialog
        open={confirmCleanupOld}
        title="Eliminar directorio original"
        message={`¿Confirmas que deseas eliminar permanentemente la carpeta anterior "${lastMigration?.sourceDirectory}"? Tus datos activos ya están verificados en "${lastMigration?.targetDirectory}".`}
        confirmLabel="Sí, eliminar carpeta anterior"
        danger
        onConfirm={handleCleanupOldDir}
        onCancel={() => setConfirmCleanupOld(false)}
      />
    </div>
  );
}
