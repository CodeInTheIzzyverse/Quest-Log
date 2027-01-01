'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  Timer,
  CheckSquare,
  Calendar,
  GraduationCap,
  FolderKanban,
  Sword,
  BarChart3,
  Settings,
  ChevronLeft,
  ChevronRight,
  Flame,
  Coins,
  Sparkles,
} from 'lucide-react';
import { APP_TIMEZONE } from '@questlog/shared';
import { useApp } from './AppProvider';
import { PixelAvatar } from './PixelAvatar';
import { ProgressBar } from '@/components/ui/Primitives';

const NAV_ITEMS = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/pomodoro', label: 'Pomodoro', icon: Timer },
  { href: '/tasks', label: 'Tareas', icon: CheckSquare },
  { href: '/calendar', label: 'Calendario', icon: Calendar },
  { href: '/academic', label: 'Académico', icon: GraduationCap },
  { href: '/projects', label: 'Proyectos', icon: FolderKanban },
  { href: '/rpg', label: 'Perfil RPG', icon: Sword },
  { href: '/stats', label: 'Estadísticas', icon: BarChart3 },
  { href: '/settings', label: 'Configuración', icon: Settings },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { rpg, settings, pomodoroActive } = useApp();
  const [collapsed, setCollapsed] = useState(false);
  const [clock, setClock] = useState('');

  useEffect(() => {
    const tick = () => {
      const now = new Date();
      setClock(
        new Intl.DateTimeFormat('es-CO', {
          timeZone: APP_TIMEZONE,
          weekday: 'short',
          day: '2-digit',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
        }).format(now),
      );
    };
    tick();
    const id = setInterval(tick, 15000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="min-h-screen flex">
      {/* Sidebar */}
      <aside
        className={`sticky top-0 h-screen flex flex-col border-r border-[var(--ql-border)] bg-[var(--ql-surface)]/95 backdrop-blur-md transition-all duration-200 z-30 ${
          collapsed ? 'w-[72px]' : 'w-64'
        }`}
      >
        <div className="flex items-center justify-between px-4 h-16 border-b border-[var(--ql-border)]">
          {!collapsed && (
            <Link href="/" className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-[var(--ql-primary)]/20 border border-[var(--ql-primary)] flex items-center justify-center">
                <Sparkles className="w-4 h-4 text-[var(--ql-primary)]" />
              </div>
              <div>
                <div className="font-heading font-bold text-base leading-none tracking-wide">
                  QuestLog
                </div>
                <div className="font-pixel text-[9px] text-[var(--ql-secondary)] mt-0.5">
                  LOCAL RPG OS
                </div>
              </div>
            </Link>
          )}
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="p-1.5 rounded-lg text-[var(--ql-muted)] hover:text-white hover:bg-white/10 cursor-pointer mx-auto"
            title={collapsed ? 'Expandir barra lateral' : 'Colapsar barra lateral'}
          >
            {collapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </button>
        </div>

        <nav className="flex-1 py-3 px-2.5 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === '/'
                ? pathname === '/'
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition ${
                  active
                    ? 'bg-[var(--ql-primary)]/20 text-white border border-[var(--ql-primary)]/50 shadow-[0_0_14px_var(--ql-glow)]'
                    : 'text-[var(--ql-muted)] hover:text-white hover:bg-white/5 border border-transparent'
                }`}
                title={collapsed ? item.label : undefined}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active ? 'text-[var(--ql-primary)]' : ''
                  }`}
                />
                {!collapsed && <span>{item.label}</span>}
              </Link>
            );
          })}
        </nav>

        {/* Mini RPG Footer */}
        {!collapsed && rpg && (
          <Link
            href="/rpg"
            className="block p-3 m-2.5 rounded-xl bg-black/30 border border-[var(--ql-border)] hover:border-[var(--ql-primary)] transition space-y-2"
          >
            <div className="flex items-center gap-2.5">
              <PixelAvatar config={settings.avatar} size={38} />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-pixel text-[10px] text-[var(--ql-secondary)]">
                    NVL {rpg.level}
                  </span>
                  <span className="flex items-center gap-1 text-[11px] text-amber-400">
                    <Flame className="w-3 h-3" /> {rpg.currentStreak}d
                  </span>
                </div>
                <div className="text-[11px] text-[var(--ql-muted)] truncate">
                  {rpg.rank}
                </div>
              </div>
            </div>
            <ProgressBar value={rpg.progressPercent} />
            <div className="flex items-center justify-between text-[11px] text-[var(--ql-muted)]">
              <span>
                {rpg.currentLevelXp}/{rpg.nextLevelXp} XP
              </span>
              <span className="text-amber-300">{rpg.coins} 🪙</span>
            </div>
          </Link>
        )}
      </aside>

      {/* Main content area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top bar */}
        <header className="sticky top-0 z-20 h-14 px-6 border-b border-[var(--ql-border)] bg-[var(--ql-bg)]/85 backdrop-blur-md flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-xs text-[var(--ql-muted)]">
            <span className="font-pixel text-[10px] px-2 py-0.5 rounded bg-white/5 border border-[var(--ql-border)] text-[var(--ql-secondary)]">
              America/Bogota
            </span>
            <span className="capitalize">{clock}</span>
          </div>

          <div className="flex items-center gap-3">
            {pomodoroActive?.activeSession && (
              <Link
                href="/pomodoro"
                className="flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--ql-primary)]/20 border border-[var(--ql-primary)] text-xs font-medium text-white animate-pulse"
              >
                <Timer className="w-3.5 h-3.5 text-[var(--ql-primary)]" />
                <span>
                  {pomodoroActive.activeSession.status === 'paused'
                    ? 'Pomodoro en pausa'
                    : 'Enfoque activo'}
                </span>
              </Link>
            )}
            {rpg && (
              <Link
                href="/rpg"
                className="hidden sm:flex items-center gap-2.5 pl-1.5 pr-3 py-1 rounded-full bg-white/5 border border-[var(--ql-border)] text-xs hover:border-[var(--ql-primary)] transition"
              >
                <PixelAvatar config={settings.avatar} size={26} className="rounded-full" />
                <span className="font-pixel text-[10px] text-[var(--ql-primary)]">
                  NVL {rpg.level}
                </span>
                <span className="text-[var(--ql-muted)]">{rpg.totalXp} XP</span>
                <span className="flex items-center gap-1 text-amber-400">
                  <Coins className="w-3.5 h-3.5" /> {rpg.coins}
                </span>
              </Link>
            )}
          </div>
        </header>

        <main className="flex-1 p-5 md:p-6 max-w-[1600px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
