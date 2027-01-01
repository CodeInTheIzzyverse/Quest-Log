'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Flame, Coins, Trophy, Sparkles, ScrollText, Award, Palette } from 'lucide-react';
import type { RpgProfileResponse, XpTransaction } from '@questlog/shared';
import { api } from '@/lib/api';
import { useApp } from '@/components/shared/AppProvider';
import {
  AvatarCustomizer,
  PixelAvatar,
} from '@/components/shared/PixelAvatar';
import { Badge, Button, Card, Modal, ProgressBar } from '@/components/ui/Primitives';
import { formatBogotaDateTime } from '@/lib/format';

export default function RpgProfilePage() {
  const { settings, updateSettings, handleRpgOutcome, notify } = useApp();
  const [profile, setProfile] = useState<RpgProfileResponse | null>(null);
  const [transactions, setTransactions] = useState<XpTransaction[]>([]);
  const [avatarModalOpen, setAvatarModalOpen] = useState(false);

  const load = useCallback(async () => {
    const [p, tx] = await Promise.all([
      api.getRpgProfile(),
      api.getXpTransactions(),
    ]);
    setProfile(p);
    setTransactions(tx);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleClaim = async (id: string) => {
    const res = await api.claimQuest(id);
    handleRpgOutcome(res);
    await load();
  };

  if (!profile) {
    return (
      <div className="py-20 text-center text-sm text-[var(--ql-muted)]">
        Cargando tu perfil RPG...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Hero Character Card */}
      <Card className="ql-glow-border">
        <div className="flex flex-wrap items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="relative">
              <PixelAvatar config={settings.avatar} size={80} className="border-2 border-[var(--ql-primary)]" />
              <span className="absolute -bottom-1.5 -right-1.5 px-1.5 py-0.5 rounded bg-[var(--ql-primary)] font-pixel text-[10px] text-white shadow">
                NVL {profile.level}
              </span>
            </div>
            <div>
              <p className="font-pixel text-[10px] text-[var(--ql-secondary)] uppercase">
                Nivel {profile.level} · {profile.rank}
              </p>
              <h1 className="font-heading text-2xl font-bold">
                {profile.characterName}
              </h1>
              <p className="font-cursive text-2xl text-[var(--ql-accent)] leading-none mt-1">
                Crónicas de Productividad
              </p>
              <Button
                size="sm"
                variant="secondary"
                className="mt-2"
                onClick={() => setAvatarModalOpen(true)}
              >
                <Palette className="w-3.5 h-3.5" /> Personalizar avatar pixel art
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <div className="px-4 py-2 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-300 flex items-center gap-2">
              <Flame className="w-5 h-5" />
              <div>
                <div className="text-[10px] uppercase">Racha actual</div>
                <div className="font-heading font-bold">
                  {profile.currentStreak} días (Máx {profile.longestStreak})
                </div>
              </div>
            </div>
            <div className="px-4 py-2 rounded-xl bg-yellow-500/15 border border-yellow-500/35 text-yellow-300 flex items-center gap-2">
              <Coins className="w-5 h-5" />
              <div>
                <div className="text-[10px] uppercase">Monedas</div>
                <div className="font-heading font-bold">{profile.coins}</div>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-5">
          <div className="flex justify-between text-xs text-[var(--ql-muted)] mb-1.5">
            <span>XP Total acumulada: {profile.totalXp} XP</span>
            <span>
              {profile.currentLevelXp} / {profile.nextLevelXp} XP para Nivel{' '}
              {profile.level + 1}
            </span>
          </div>
          <ProgressBar value={profile.progressPercent} />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mt-5 text-center text-xs">
          <div className="p-2.5 rounded-lg bg-black/30 border border-[var(--ql-border)]">
            <div className="text-[var(--ql-muted)]">Tareas</div>
            <div className="font-heading text-lg font-bold">
              {profile.stats.tasksCompleted}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-black/30 border border-[var(--ql-border)]">
            <div className="text-[var(--ql-muted)]">Subtareas</div>
            <div className="font-heading text-lg font-bold">
              {profile.stats.subtasksCompleted}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-black/30 border border-[var(--ql-border)]">
            <div className="text-[var(--ql-muted)]">Pomodoros</div>
            <div className="font-heading text-lg font-bold">
              {profile.stats.pomodorosCompleted}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-black/30 border border-[var(--ql-border)]">
            <div className="text-[var(--ql-muted)]">Min. Enfoque</div>
            <div className="font-heading text-lg font-bold text-[var(--ql-secondary)]">
              {profile.stats.totalFocusMinutes}
            </div>
          </div>
          <div className="p-2.5 rounded-lg bg-black/30 border border-[var(--ql-border)]">
            <div className="text-[var(--ql-muted)]">Proyectos</div>
            <div className="font-heading text-lg font-bold">
              {profile.stats.projectsCompleted}
            </div>
          </div>
        </div>
      </Card>

      {/* Daily Quests & Weekly Challenges */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <Card className="space-y-3">
          <h2 className="font-heading font-semibold text-base flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-400" /> Misiones Diarias
          </h2>
          {profile.dailyQuests.map((q) => (
            <div
              key={q.id}
              className="p-3 rounded-lg bg-black/25 border border-[var(--ql-border)] space-y-2 text-xs"
            >
              <div className="flex justify-between">
                <span className="font-semibold text-white">{q.title}</span>
                <span className="font-pixel text-[10px] text-amber-400">
                  +{q.xpReward} XP · +{q.coinsReward} 🪙
                </span>
              </div>
              <ProgressBar value={(q.current / Math.max(1, q.target)) * 100} />
              <div className="flex justify-between items-center text-[var(--ql-muted)]">
                <span>
                  Progreso: {q.current}/{q.target}
                </span>
                {q.completed && !q.claimedAt ? (
                  <Button size="sm" onClick={() => handleClaim(q.id)}>
                    Reclamar
                  </Button>
                ) : q.claimedAt ? (
                  <span className="text-emerald-400">Reclamada ✓</span>
                ) : null}
              </div>
            </div>
          ))}
        </Card>

        <Card className="space-y-3">
          <h2 className="font-heading font-semibold text-base flex items-center gap-2">
            <Award className="w-4 h-4 text-[var(--ql-secondary)]" /> Desafíos Semanales
          </h2>
          {profile.weeklyChallenges.map((c) => (
            <div
              key={c.id}
              className="p-3 rounded-lg bg-black/25 border border-[var(--ql-border)] space-y-2 text-xs"
            >
              <div className="flex justify-between">
                <span className="font-semibold text-white">{c.title}</span>
                <span className="font-pixel text-[10px] text-[var(--ql-secondary)]">
                  +{c.xpReward} XP · +{c.coinsReward} 🪙
                </span>
              </div>
              <ProgressBar value={(c.current / Math.max(1, c.target)) * 100} />
              <div className="flex justify-between items-center text-[var(--ql-muted)]">
                <span>
                  Progreso: {c.current}/{c.target}
                </span>
                {c.completed && !c.claimedAt ? (
                  <Button size="sm" onClick={() => handleClaim(c.id)}>
                    Reclamar
                  </Button>
                ) : c.claimedAt ? (
                  <span className="text-emerald-400">Reclamado ✓</span>
                ) : null}
              </div>
            </div>
          ))}
        </Card>
      </div>

      {/* Achievements */}
      <Card className="space-y-4">
        <h2 className="font-heading font-semibold text-base flex items-center gap-2">
          <Trophy className="w-4 h-4 text-amber-400" /> Logros (
          {profile.achievements.filter((a) => a.unlockedAt).length}/
          {profile.achievements.length})
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {profile.achievements.map((ach) => (
            <div
              key={ach.id}
              className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
                ach.unlockedAt
                  ? 'bg-[var(--ql-primary)]/15 border-[var(--ql-primary)]/60'
                  : 'bg-black/25 border-[var(--ql-border)] opacity-60'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-heading font-bold text-sm text-white">
                  {ach.title}
                </span>
                <Badge color={ach.unlockedAt ? '#10b981' : '#94a3b8'}>
                  +{ach.xpReward} XP
                </Badge>
              </div>
              <p className="text-[var(--ql-muted)]">{ach.description}</p>
              {ach.unlockedAt && (
                <div className="text-[10px] text-emerald-400">
                  Desbloqueado: {formatBogotaDateTime(ach.unlockedAt)}
                </div>
              )}
            </div>
          ))}
        </div>
      </Card>

      {/* Immutable XP Ledger */}
      <Card className="space-y-3">
        <h2 className="font-heading font-semibold text-base flex items-center gap-2">
          <ScrollText className="w-4 h-4 text-[var(--ql-secondary)]" /> Registro Inmutable de XP
        </h2>
        {transactions.length === 0 ? (
          <p className="text-xs text-[var(--ql-muted)]">
            Completa tareas o sesiones Pomodoro para comenzar a registrar transacciones de XP.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="text-[var(--ql-muted)] border-b border-[var(--ql-border)]">
                <tr>
                  <th className="py-2 pr-3">Fecha</th>
                  <th className="py-2 pr-3">Descripción</th>
                  <th className="py-2 pr-3">XP</th>
                  <th className="py-2 pr-3">Monedas</th>
                  <th className="py-2">Referencia única</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {transactions.slice(0, 30).map((tx) => (
                  <tr key={tx.id}>
                    <td className="py-2 pr-3 text-[var(--ql-muted)]">
                      {formatBogotaDateTime(tx.createdAt)}
                    </td>
                    <td className="py-2 pr-3 text-white">{tx.description}</td>
                    <td
                      className={`py-2 pr-3 font-semibold ${
                        tx.xpAmount < 0 ? 'text-red-400' : 'text-emerald-400'
                      }`}
                    >
                      {tx.xpAmount > 0 ? `+${tx.xpAmount}` : tx.xpAmount} XP
                    </td>
                    <td
                      className={`py-2 pr-3 ${
                        tx.coinsAmount < 0 ? 'text-red-400' : 'text-amber-300'
                      }`}
                    >
                      {tx.coinsAmount > 0 ? `+${tx.coinsAmount}` : tx.coinsAmount}
                    </td>
                    <td className="py-2 text-[10px] text-[var(--ql-muted)] font-mono">
                      {tx.eventRef}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Modal
        open={avatarModalOpen}
        onClose={() => setAvatarModalOpen(false)}
        title="Personalizar Personaje Pixel Art"
      >
        <AvatarCustomizer
          value={settings.avatar}
          onSave={async (nextAvatar) => {
            await updateSettings({ avatar: nextAvatar });
            notify({ title: 'Avatar pixel art guardado localmente' });
            setAvatarModalOpen(false);
          }}
        />
      </Modal>
    </div>
  );
}
