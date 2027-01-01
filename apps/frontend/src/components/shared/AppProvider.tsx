'use client';

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import type {
  AppSettings,
  PomodoroActiveState,
  RpgProfileResponse,
  SoundEffectId,
  StorageStatusResponse,
} from '@questlog/shared';
import { DEFAULT_SETTINGS } from '@questlog/shared';
import { api } from '@/lib/api';
import { playSoundEffect, sendBrowserNotification } from '@/lib/sounds';
import { FirstRunWizard } from '@/features/setup/FirstRunWizard';
import { RecoveryScreen } from '@/features/setup/RecoveryScreen';
import { AppShell } from './AppShell';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant?: 'info' | 'success' | 'warning' | 'rpg';
}

interface AppContextValue {
  storageStatus: StorageStatusResponse | null;
  settings: AppSettings;
  rpg: RpgProfileResponse | null;
  pomodoroActive: PomodoroActiveState | null;
  refreshAll: () => Promise<void>;
  refreshRpg: () => Promise<void>;
  refreshPomodoro: () => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>;
  notify: (toast: Omit<ToastItem, 'id'>, sound?: SoundEffectId) => void;
  handleRpgOutcome: (outcome?: {
    awarded?: boolean;
    reverted?: boolean;
    xpGranted?: number;
    leveledUp?: boolean;
    newLevel?: number;
    unlockedAchievements?: { title: string }[];
  }) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp debe usarse dentro de AppProvider');
  return ctx;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [bootLoading, setBootLoading] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);
  const [storageStatus, setStorageStatus] = useState<StorageStatusResponse | null>(null);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [rpg, setRpg] = useState<RpgProfileResponse | null>(null);
  const [pomodoroActive, setPomodoroActive] = useState<PomodoroActiveState | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const applyVisualSettings = useCallback((s: AppSettings) => {
    if (typeof document === 'undefined') return;
    const root = document.documentElement;
    root.setAttribute('data-theme', s.theme || 'arcane');
    root.setAttribute('data-density', s.density || 'comfortable');
    root.setAttribute('data-animations', String(s.animationsEnabled !== false));
    if (s.accentColor) {
      root.style.setProperty('--ql-primary', s.accentColor);
    }
  }, []);

  const notify = useCallback(
    (toast: Omit<ToastItem, 'id'>, sound?: SoundEffectId) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-4), { ...toast, id }]);
      if (sound && settings.soundsEnabled) {
        playSoundEffect(sound, settings.soundVolume);
      }
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 5000);
    },
    [settings.soundsEnabled, settings.soundVolume],
  );

  const refreshRpg = useCallback(async () => {
    try {
      const profile = await api.getRpgProfile();
      setRpg(profile);
    } catch {
      // ignore if not ready
    }
  }, []);

  const refreshPomodoro = useCallback(async () => {
    try {
      const active = await api.getPomodoroActive();
      setPomodoroActive(active);
    } catch {
      // ignore
    }
  }, []);

  const refreshAll = useCallback(async () => {
    try {
      setBootError(null);
      const status = await api.getStorageStatus();
      setStorageStatus(status);
      if (status.state === 'READY') {
        const [s, r, p] = await Promise.all([
          api.getSettings(),
          api.getRpgProfile(),
          api.getPomodoroActive(),
        ]);
        setSettings(s);
        applyVisualSettings(s);
        setRpg(r);
        setPomodoroActive(p);
      }
    } catch (e) {
      setBootError((e as Error).message);
    } finally {
      setBootLoading(false);
    }
  }, [applyVisualSettings]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  // Poll due reminders every 30s while app is open
  useEffect(() => {
    if (storageStatus?.state !== 'READY') return;
    const checkReminders = async () => {
      try {
        const due = await api.getDueReminders();
        for (const rem of due) {
          notify(
            {
              title: `Recordatorio: ${rem.title}`,
              description: rem.description || 'Es momento de atender este recordatorio.',
              variant: 'warning',
            },
            settings.defaultNotificationSound || rem.sound || 'pixel-notification',
          );
          if (settings.browserNotificationsEnabled) {
            sendBrowserNotification(`QuestLog — ${rem.title}`, rem.description || '');
          }
          await api.updateReminder(rem.id, {
            lastTriggeredAt: new Date().toISOString(),
          });
        }
      } catch {
        // ignore transient polling error
      }
    };
    const interval = setInterval(checkReminders, 30000);
    return () => clearInterval(interval);
  }, [storageStatus?.state, notify, settings.browserNotificationsEnabled]);

  const updateSettings = useCallback(
    async (patch: Partial<AppSettings>) => {
      const updated = await api.updateSettings(patch);
      setSettings(updated);
      applyVisualSettings(updated);
      return updated;
    },
    [applyVisualSettings],
  );

  const handleRpgOutcome = useCallback(
    (outcome?: {
      awarded?: boolean;
      reverted?: boolean;
      xpGranted?: number;
      leveledUp?: boolean;
      newLevel?: number;
      unlockedAchievements?: { title: string }[];
    }) => {
      if (!outcome) return;
      if (outcome.reverted && outcome.xpGranted) {
        notify(
          {
            title: `${outcome.xpGranted} XP revertidos`,
            description: 'Se registró una transacción compensatoria al deshacer la acción.',
            variant: 'warning',
          },
          'warning',
        );
      } else if (outcome.leveledUp) {
        notify(
          {
            title: `¡SUBISTE AL NIVEL ${outcome.newLevel}!`,
            description: `Ganaste +${outcome.xpGranted || 0} XP. ¡Tu leyenda crece!`,
            variant: 'rpg',
          },
          'level-up',
        );
      } else if (outcome.awarded && outcome.xpGranted) {
        notify(
          {
            title: `+${outcome.xpGranted} XP ganados`,
            variant: 'rpg',
          },
          'quest-completed',
        );
      }
      if (outcome.unlockedAchievements?.length) {
        for (const ach of outcome.unlockedAchievements) {
          notify(
            {
              title: `¡Logro desbloqueado!`,
              description: ach.title,
              variant: 'rpg',
            },
            'achievement-unlocked',
          );
        }
      }
      refreshRpg();
    },
    [notify, refreshRpg],
  );

  if (bootLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3">
        <div className="w-10 h-10 rounded-full border-2 border-[var(--ql-primary)] border-t-transparent animate-spin" />
        <p className="font-pixel text-xs text-[var(--ql-secondary)] tracking-wider">
          INICIANDO QUESTLOG...
        </p>
      </div>
    );
  }

  if (bootError) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center gap-4">
        <h1 className="font-heading text-xl font-bold text-red-400">
          No se pudo conectar con el servidor local de QuestLog (127.0.0.1:3001)
        </h1>
        <p className="text-sm text-[var(--ql-muted)] max-w-md">{bootError}</p>
        <button
          onClick={refreshAll}
          className="px-4 py-2 rounded-lg bg-[var(--ql-primary)] text-white text-sm font-medium cursor-pointer"
        >
          Reintentar
        </button>
      </div>
    );
  }

  if (storageStatus?.state === 'UNCONFIGURED') {
    return <FirstRunWizard onInitialized={refreshAll} />;
  }

  if (
    storageStatus &&
    (storageStatus.state === 'MISSING_DIRECTORY' ||
      storageStatus.state === 'CORRUPTED')
  ) {
    return <RecoveryScreen status={storageStatus} onRecovered={refreshAll} />;
  }

  return (
    <AppContext.Provider
      value={{
        storageStatus,
        settings,
        rpg,
        pomodoroActive,
        refreshAll,
        refreshRpg,
        refreshPomodoro,
        updateSettings,
        notify,
        handleRpgOutcome,
      }}
    >
      <AppShell>{children}</AppShell>

      {/* Global Toast Stack */}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto ql-card rounded-xl px-4 py-3 text-sm border ${
              t.variant === 'rpg'
                ? 'border-[var(--ql-primary)] shadow-[0_0_20px_var(--ql-glow)]'
                : t.variant === 'warning'
                  ? 'border-amber-500/60'
                  : 'border-[var(--ql-border)]'
            }`}
          >
            <div className="font-heading font-semibold text-white">{t.title}</div>
            {t.description && (
              <div className="text-xs text-[var(--ql-muted)] mt-0.5">{t.description}</div>
            )}
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}
