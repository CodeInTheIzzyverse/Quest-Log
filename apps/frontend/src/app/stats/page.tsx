'use client';

import React, { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  CartesianGrid,
} from 'recharts';
import { api } from '@/lib/api';
import { Card } from '@/components/ui/Primitives';

export default function StatsPage() {
  const [stats, setStats] = useState<any>(null);

  useEffect(() => {
    api.getDashboardStats().then(setStats);
  }, []);

  if (!stats) {
    return (
      <div className="py-20 text-center text-sm text-[var(--ql-muted)]">
        Calculando estadísticas...
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="font-pixel text-[10px] text-[var(--ql-secondary)] uppercase">
          Analítica Personal Local
        </p>
        <h1 className="font-heading text-2xl font-bold">
          Estadísticas de Productividad
        </h1>
      </div>

      {/* Totals */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <Card>
          <div className="text-xs text-[var(--ql-muted)]">Tareas totales</div>
          <div className="font-heading text-2xl font-bold mt-1">
            {stats.totals.totalTasks}
          </div>
        </Card>
        <Card>
          <div className="text-xs text-[var(--ql-muted)]">Completadas</div>
          <div className="font-heading text-2xl font-bold mt-1 text-emerald-400">
            {stats.totals.completedTasks}
          </div>
        </Card>
        <Card>
          <div className="text-xs text-[var(--ql-muted)]">Pomodoros</div>
          <div className="font-heading text-2xl font-bold mt-1">
            {stats.totals.totalPomodoros}
          </div>
        </Card>
        <Card>
          <div className="text-xs text-[var(--ql-muted)]">Minutos enfoque</div>
          <div className="font-heading text-2xl font-bold mt-1 text-[var(--ql-secondary)]">
            {stats.totals.totalFocusMinutes}m
          </div>
        </Card>
        <Card>
          <div className="text-xs text-[var(--ql-muted)]">XP Total</div>
          <div className="font-heading text-2xl font-bold mt-1 text-[var(--ql-primary)]">
            {stats.totals.totalXp}
          </div>
        </Card>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <h2 className="font-heading font-semibold text-base mb-4">
            Minutos de Enfoque (Últimos 7 días)
          </h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={stats.last7Days}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                <XAxis dataKey="date" stroke="#9ca3af" fontSize={11} />
                <YAxis stroke="#9ca3af" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#111124',
                    border: '1px solid rgba(168,85,247,0.4)',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="focusMinutes"
                  name="Minutos"
                  stroke="#06b6d4"
                  fill="#06b6d4"
                  fillOpacity={0.25}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <h2 className="font-heading font-semibold text-base mb-4">
            XP Ganada (Últimos 7 días)
          </h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.last7Days}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                <XAxis dataKey="date" stroke="#9ca3af" fontSize={11} />
                <YAxis stroke="#9ca3af" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#111124',
                    border: '1px solid rgba(168,85,247,0.4)',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="xpEarned" name="XP" fill="#a855f7" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <h2 className="font-heading font-semibold text-base mb-4">
            Tareas por Estado
          </h2>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={stats.tasksByStatus}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.08)" />
                <XAxis dataKey="name" stroke="#9ca3af" fontSize={11} />
                <YAxis stroke="#9ca3af" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#111124',
                    border: '1px solid rgba(168,85,247,0.4)',
                    borderRadius: 8,
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="count" name="Tareas" fill="#10b981" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <h2 className="font-heading font-semibold text-base mb-4">
            Distribución de Enfoque por Materia
          </h2>
          {stats.focusBySubject.length === 0 ? (
            <p className="text-xs text-[var(--ql-muted)] py-16 text-center">
              Completa sesiones Pomodoro para ver la distribución por materia.
            </p>
          ) : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={stats.focusBySubject}
                    dataKey="minutes"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={85}
                    label
                  >
                    {stats.focusBySubject.map((entry: any, idx: number) => (
                      <Cell key={idx} fill={entry.color || '#a855f7'} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#111124',
                      border: '1px solid rgba(168,85,247,0.4)',
                      borderRadius: 8,
                      fontSize: 12,
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
