'use client';

import React from 'react';
import type { AvatarAccessory, AvatarClass, AvatarConfig } from '@questlog/shared';
import { DEFAULT_AVATAR } from '@questlog/shared';
import { Button, inputClass } from '@/components/ui/Primitives';

export const AVATAR_CLASS_LABELS: Record<AvatarClass, string> = {
  mage: 'Mago Arcano',
  knight: 'Caballero',
  ranger: 'Explorador',
  alchemist: 'Alquimista',
};

export const AVATAR_ACCESSORY_LABELS: Record<AvatarAccessory, string> = {
  none: 'Ninguno',
  aura: 'Aura Mágica',
  crown: 'Corona Dorada',
  glasses: 'Lentes de Erudito',
  hood: 'Capucha Sombría',
};

const SKIN_PRESETS = ['#fce0c5', '#f1c27d', '#d99b66', '#a56942', '#6b4226'];
const HAIR_PRESETS = ['#3b1d5e', '#1e293b', '#92400e', '#f59e0b', '#e11d48', '#e2e8f0'];
const CLOAK_PRESETS = ['#a855f7', '#06b6d4', '#10b981', '#ec4899', '#3b82f6', '#ef4444'];

/**
 * Pure local 16x16 dark-fantasy RPG Pixel Art Avatar SVG with idle animation
 * (subtle breathing bob, eye blink, and floating arcane sparkles).
 */
export function PixelAvatar({
  config,
  size = 56,
  className = '',
}: {
  config?: Partial<AvatarConfig> | null;
  size?: number;
  className?: string;
}) {
  const c: AvatarConfig = { ...DEFAULT_AVATAR, ...(config || {}) };

  return (
    <div
      style={{ width: size, height: size }}
      className={`relative inline-flex items-center justify-center rounded-xl bg-black/50 border border-[var(--ql-border)] overflow-hidden shrink-0 ${className}`}
    >
      <style jsx>{`
        @keyframes ql-breathe {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-1.5px); }
        }
        @keyframes ql-blink {
          0%, 92%, 100% { opacity: 1; }
          95%, 97% { opacity: 0.08; }
        }
        @keyframes ql-sparkle {
          0%, 100% { opacity: 0.25; transform: translateY(0px); }
          50% { opacity: 1; transform: translateY(-1.2px); }
        }
        .ql-avatar-body {
          animation: ql-breathe 2.6s ease-in-out infinite;
        }
        .ql-avatar-eyes {
          animation: ql-blink 4.2s infinite;
        }
        .ql-avatar-spark {
          animation: ql-sparkle 2s ease-in-out infinite;
        }
      `}</style>

      <svg
        width={size}
        height={size}
        viewBox="0 0 16 16"
        shapeRendering="crispEdges"
        aria-label={`Avatar ${AVATAR_CLASS_LABELS[c.avatarClass]}`}
      >
        {/* Subtle dark fantasy backdrop */}
        <rect x="0" y="0" width="16" height="16" fill="#0d0d1f" />
        <rect x="1" y="1" width="14" height="14" fill="#14142b" />

        {/* Aura / Sparkles */}
        {c.accessory === 'aura' && (
          <g className="ql-avatar-spark">
            <rect x="2" y="3" width="1" height="1" fill={c.accentColor} />
            <rect x="13" y="4" width="1" height="1" fill={c.accentColor} />
            <rect x="2" y="11" width="1" height="1" fill={c.cloakColor} />
            <rect x="13" y="10" width="1" height="1" fill={c.cloakColor} />
          </g>
        )}

        <g className="ql-avatar-body">
          {/* Class-specific headgear / back layer */}
          {c.avatarClass === 'mage' && (
            <>
              <rect x="6" y="1" width="4" height="1" fill={c.cloakColor} />
              <rect x="5" y="2" width="6" height="1" fill={c.cloakColor} />
              <rect x="3" y="3" width="10" height="1" fill={c.cloakColor} />
              <rect x="5" y="3" width="6" height="1" fill={c.accentColor} />
            </>
          )}

          {c.avatarClass === 'knight' && (
            <>
              <rect x="7" y="1" width="2" height="1" fill={c.accentColor} />
              <rect x="5" y="2" width="6" height="2" fill="#94a3b8" />
              <rect x="4" y="3" width="8" height="2" fill="#cbd5e1" />
            </>
          )}

          {c.avatarClass === 'ranger' && (
            <>
              <rect x="5" y="2" width="6" height="2" fill={c.cloakColor} />
              <rect x="4" y="3" width="8" height="1" fill={c.cloakColor} />
              <rect x="11" y="2" width="1" height="2" fill={c.accentColor} />
            </>
          )}

          {c.avatarClass === 'alchemist' && (
            <>
              <rect x="5" y="2" width="6" height="2" fill={c.hairColor} />
              <rect x="4" y="3" width="8" height="1" fill={c.accentColor} />
              <rect x="5" y="3" width="2" height="1" fill="#ffffff" />
              <rect x="9" y="3" width="2" height="1" fill="#ffffff" />
            </>
          )}

          {/* Hood accessory */}
          {c.accessory === 'hood' && (
            <>
              <rect x="4" y="2" width="8" height="2" fill={c.cloakColor} />
              <rect x="3" y="4" width="1" height="6" fill={c.cloakColor} />
              <rect x="12" y="4" width="1" height="6" fill={c.cloakColor} />
            </>
          )}

          {/* Crown accessory */}
          {c.accessory === 'crown' && (
            <>
              <rect x="5" y="1" width="1" height="2" fill="#fbbf24" />
              <rect x="7" y="1" width="2" height="2" fill="#fbbf24" />
              <rect x="10" y="1" width="1" height="2" fill="#fbbf24" />
              <rect x="5" y="2" width="6" height="1" fill="#f59e0b" />
            </>
          )}

          {/* Hair */}
          <rect x="5" y="4" width="6" height="1" fill={c.hairColor} />
          <rect x="4" y="5" width="1" height="3" fill={c.hairColor} />
          <rect x="11" y="5" width="1" height="3" fill={c.hairColor} />

          {/* Face / Skin */}
          <rect x="5" y="5" width="6" height="4" fill={c.skinTone} />

          {/* Eyes (with blink) */}
          <g className="ql-avatar-eyes">
            <rect x="6" y="6" width="1" height="1" fill="#0f172a" />
            <rect x="9" y="6" width="1" height="1" fill="#0f172a" />
          </g>

          {/* Glasses accessory */}
          {c.accessory === 'glasses' && (
            <>
              <rect x="5" y="6" width="3" height="1" fill="rgba(34,211,238,0.45)" />
              <rect x="8" y="6" width="3" height="1" fill="rgba(34,211,238,0.45)" />
              <rect x="7" y="6" width="2" height="1" fill="#cbd5e1" />
            </>
          )}

          {/* Cloak / Armor / Tunic */}
          <rect x="4" y="9" width="8" height="5" fill={c.cloakColor} />
          <rect x="3" y="10" width="1" height="4" fill={c.cloakColor} />
          <rect x="12" y="10" width="1" height="4" fill={c.cloakColor} />

          {/* Center emblem / sash */}
          <rect x="7" y="9" width="2" height="5" fill={c.accentColor} />
          <rect x="6" y="10" width="4" height="1" fill={c.accentColor} />

          {/* Class prop on right side */}
          {c.avatarClass === 'mage' && (
            <>
              <rect x="13" y="6" width="1" height="8" fill="#78350f" />
              <rect x="13" y="5" width="1" height="1" fill={c.accentColor} className="ql-avatar-spark" />
            </>
          )}
          {c.avatarClass === 'knight' && (
            <>
              <rect x="13" y="7" width="1" height="5" fill="#e2e8f0" />
              <rect x="12" y="11" width="3" height="1" fill="#f59e0b" />
            </>
          )}
          {c.avatarClass === 'alchemist' && (
            <>
              <rect x="13" y="10" width="2" height="3" fill={c.accentColor} className="ql-avatar-spark" />
              <rect x="13" y="9" width="1" height="1" fill="#e2e8f0" />
            </>
          )}

          {/* Boots */}
          <rect x="5" y="14" width="2" height="1" fill="#1e293b" />
          <rect x="9" y="14" width="2" height="1" fill="#1e293b" />
        </g>
      </svg>
    </div>
  );
}

export function AvatarCustomizer({
  value,
  onSave,
}: {
  value: AvatarConfig;
  onSave: (next: AvatarConfig) => Promise<void> | void;
}) {
  const [draft, setDraft] = React.useState<AvatarConfig>(value);
  const [saving, setSaving] = React.useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave(draft);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4 p-4 rounded-xl bg-black/30 border border-[var(--ql-border)]">
        <PixelAvatar config={draft} size={84} />
        <div>
          <p className="font-pixel text-[10px] text-[var(--ql-secondary)] uppercase">
            Vista Previa en Vivo
          </p>
          <p className="font-heading text-base font-bold mt-0.5">
            {AVATAR_CLASS_LABELS[draft.avatarClass]}
          </p>
          <p className="text-xs text-[var(--ql-muted)]">
            Accesorio: {AVATAR_ACCESSORY_LABELS[draft.accessory]}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs text-[var(--ql-muted)] mb-1">Clase RPG</label>
          <select
            className={inputClass}
            value={draft.avatarClass}
            onChange={(e) =>
              setDraft({ ...draft, avatarClass: e.target.value as AvatarClass })
            }
          >
            {(Object.keys(AVATAR_CLASS_LABELS) as AvatarClass[]).map((k) => (
              <option key={k} value={k}>
                {AVATAR_CLASS_LABELS[k]}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs text-[var(--ql-muted)] mb-1">Accesorio</label>
          <select
            className={inputClass}
            value={draft.accessory}
            onChange={(e) =>
              setDraft({ ...draft, accessory: e.target.value as AvatarAccessory })
            }
          >
            {(Object.keys(AVATAR_ACCESSORY_LABELS) as AvatarAccessory[]).map((k) => (
              <option key={k} value={k}>
                {AVATAR_ACCESSORY_LABELS[k]}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 text-xs">
        <div>
          <span className="block text-[var(--ql-muted)] mb-1.5">Tono de piel</span>
          <div className="flex flex-wrap gap-1.5">
            {SKIN_PRESETS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setDraft({ ...draft, skinTone: hex })}
                style={{ backgroundColor: hex }}
                className={`w-6 h-6 rounded-md border-2 cursor-pointer ${
                  draft.skinTone === hex ? 'border-white scale-110' : 'border-transparent'
                }`}
              />
            ))}
          </div>
        </div>

        <div>
          <span className="block text-[var(--ql-muted)] mb-1.5">Color de cabello</span>
          <div className="flex flex-wrap gap-1.5">
            {HAIR_PRESETS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setDraft({ ...draft, hairColor: hex })}
                style={{ backgroundColor: hex }}
                className={`w-6 h-6 rounded-md border-2 cursor-pointer ${
                  draft.hairColor === hex ? 'border-white scale-110' : 'border-transparent'
                }`}
              />
            ))}
          </div>
        </div>

        <div>
          <span className="block text-[var(--ql-muted)] mb-1.5">Capa / Armadura</span>
          <div className="flex flex-wrap gap-1.5">
            {CLOAK_PRESETS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setDraft({ ...draft, cloakColor: hex })}
                style={{ backgroundColor: hex }}
                className={`w-6 h-6 rounded-md border-2 cursor-pointer ${
                  draft.cloakColor === hex ? 'border-white scale-110' : 'border-transparent'
                }`}
              />
            ))}
          </div>
        </div>

        <div>
          <span className="block text-[var(--ql-muted)] mb-1.5">Color mágico / acento</span>
          <input
            type="color"
            className="w-12 h-7 rounded bg-transparent cursor-pointer"
            value={draft.accentColor}
            onChange={(e) => setDraft({ ...draft, accentColor: e.target.value })}
          />
        </div>
      </div>

      <div className="flex justify-end pt-2">
        <Button onClick={handleSave} disabled={saving}>
          {saving ? 'Guardando avatar...' : 'Guardar personaje RPG'}
        </Button>
      </div>
    </div>
  );
}
