import type { SoundEffectId } from '@questlog/shared';

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx) {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => undefined);
  }
  return audioCtx;
}

function playNotes(
  notes: { freq: number; start: number; duration: number; type?: OscillatorType }[],
  volume = 0.6,
) {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const master = ctx.createGain();
  master.gain.value = Math.max(0, Math.min(1, volume)) * 0.25;
  master.connect(ctx.destination);

  for (const n of notes) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = n.type || 'square';
    osc.frequency.setValueAtTime(n.freq, now + n.start);

    gain.gain.setValueAtTime(0.001, now + n.start);
    gain.gain.exponentialRampToValueAtTime(1, now + n.start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + n.start + n.duration);

    osc.connect(gain);
    gain.connect(master);
    osc.start(now + n.start);
    osc.stop(now + n.start + n.duration + 0.02);
  }
}

/**
 * Original procedural pixel-art / chiptune sound effects via Web Audio API.
 * Requires zero external audio downloads and works 100% offline.
 */
export function playSoundEffect(effect: SoundEffectId, volume = 0.7): void {
  switch (effect) {
    case 'pixel-notification':
      playNotes(
        [
          { freq: 587.33, start: 0, duration: 0.09, type: 'square' },
          { freq: 880, start: 0.09, duration: 0.14, type: 'square' },
        ],
        volume,
      );
      break;
    case 'quest-completed':
      playNotes(
        [
          { freq: 523.25, start: 0, duration: 0.1, type: 'triangle' },
          { freq: 659.25, start: 0.1, duration: 0.1, type: 'triangle' },
          { freq: 783.99, start: 0.2, duration: 0.12, type: 'triangle' },
          { freq: 1046.5, start: 0.32, duration: 0.25, type: 'square' },
        ],
        volume,
      );
      break;
    case 'level-up':
      playNotes(
        [
          { freq: 440, start: 0, duration: 0.09, type: 'square' },
          { freq: 554.37, start: 0.09, duration: 0.09, type: 'square' },
          { freq: 659.25, start: 0.18, duration: 0.09, type: 'square' },
          { freq: 880, start: 0.27, duration: 0.12, type: 'square' },
          { freq: 1108.73, start: 0.4, duration: 0.32, type: 'triangle' },
        ],
        volume,
      );
      break;
    case 'focus-started':
      playNotes(
        [
          { freq: 392, start: 0, duration: 0.08, type: 'sine' },
          { freq: 523.25, start: 0.08, duration: 0.15, type: 'triangle' },
        ],
        volume,
      );
      break;
    case 'focus-completed':
      playNotes(
        [
          { freq: 659.25, start: 0, duration: 0.11, type: 'triangle' },
          { freq: 783.99, start: 0.11, duration: 0.11, type: 'triangle' },
          { freq: 987.77, start: 0.22, duration: 0.22, type: 'sine' },
        ],
        volume,
      );
      break;
    case 'warning':
      playNotes(
        [
          { freq: 330, start: 0, duration: 0.12, type: 'sawtooth' },
          { freq: 261.63, start: 0.14, duration: 0.18, type: 'sawtooth' },
        ],
        volume,
      );
      break;
    case 'achievement-unlocked':
      playNotes(
        [
          { freq: 523.25, start: 0, duration: 0.08, type: 'square' },
          { freq: 659.25, start: 0.08, duration: 0.08, type: 'square' },
          { freq: 783.99, start: 0.16, duration: 0.08, type: 'square' },
          { freq: 1046.5, start: 0.24, duration: 0.14, type: 'square' },
          { freq: 1318.5, start: 0.38, duration: 0.28, type: 'triangle' },
        ],
        volume,
      );
      break;
  }
}

export function sendBrowserNotification(title: string, body: string): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission === 'granted') {
    new Notification(title, { body });
  }
}
