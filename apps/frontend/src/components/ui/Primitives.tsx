'use client';

import React from 'react';
import { X, AlertTriangle } from 'lucide-react';

export function Card({
  children,
  className = '',
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`ql-card rounded-xl ${className}`}>{children}</div>;
}

export function Button({
  children,
  variant = 'primary',
  size = 'md',
  className = '',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}) {
  const sizes = {
    sm: 'px-2.5 py-1.5 text-xs',
    md: 'px-4 py-2 text-sm',
    lg: 'px-5 py-2.5 text-base',
  };
  const variants = {
    primary:
      'bg-[var(--ql-primary)] text-white hover:brightness-110 shadow-[0_0_16px_var(--ql-glow)]',
    secondary:
      'bg-[var(--ql-surface-2)] text-[var(--ql-text)] border border-[var(--ql-border)] hover:border-[var(--ql-primary)]',
    ghost:
      'bg-transparent text-[var(--ql-muted)] hover:text-[var(--ql-text)] hover:bg-white/5',
    danger: 'bg-red-600/90 text-white hover:bg-red-500',
  };

  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-lg font-medium transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${sizes[size]} ${variants[variant]} ${className}`}
    >
      {children}
    </button>
  );
}

export function Badge({
  children,
  color,
  className = '',
}: {
  children: React.ReactNode;
  color?: string;
  className?: string;
}) {
  return (
    <span
      style={
        color
          ? {
              backgroundColor: `${color}22`,
              color,
              borderColor: `${color}55`,
            }
          : undefined
      }
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-medium border border-[var(--ql-border)] bg-white/5 ${className}`}
    >
      {children}
    </span>
  );
}

export function ProgressBar({
  value,
  color,
  className = '',
}: {
  value: number;
  color?: string;
  className?: string;
}) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div
      className={`w-full h-2.5 rounded-full bg-white/10 overflow-hidden ${className}`}
    >
      <div
        className="h-full rounded-full transition-all duration-300"
        style={{
          width: `${clamped}%`,
          background:
            color ||
            'linear-gradient(90deg, var(--ql-primary) 0%, var(--ql-secondary) 100%)',
        }}
      />
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  maxWidth = 'max-w-xl',
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div
        className={`ql-card rounded-2xl w-full ${maxWidth} max-h-[90vh] overflow-y-auto`}
      >
        <div className="flex items-center justify-between pb-3 mb-4 border-b border-[var(--ql-border)]">
          <h3 className="font-heading text-lg font-bold tracking-wide">{title}</h3>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--ql-muted)] hover:text-white hover:bg-white/10 cursor-pointer"
            aria-label="Cerrar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirmar',
  danger = false,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal open={open} onClose={onCancel} title={title} maxWidth="max-w-md">
      <div className="flex items-start gap-3 mb-5">
        <AlertTriangle
          className={`w-6 h-6 shrink-0 mt-0.5 ${danger ? 'text-red-400' : 'text-amber-400'}`}
        />
        <p className="text-sm text-[var(--ql-muted)] leading-relaxed">{message}</p>
      </div>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onCancel}>
          Cancelar
        </Button>
        <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-12 px-6 border border-dashed border-[var(--ql-border)] rounded-xl bg-black/20">
      <div className="text-[var(--ql-primary)] mb-3 opacity-80">{icon}</div>
      <h4 className="font-heading text-base font-semibold mb-1">{title}</h4>
      <p className="text-sm text-[var(--ql-muted)] max-w-md mb-4">{description}</p>
      {action}
    </div>
  );
}

export const inputClass =
  'w-full rounded-lg bg-[var(--ql-bg)] border border-[var(--ql-border)] px-3 py-2 text-sm text-[var(--ql-text)] placeholder:text-[var(--ql-muted)] focus:outline-none focus:border-[var(--ql-primary)]';
