import type { WbcCellId } from "./formulas/wbcCounter";

const CELL_FREQUENCIES: Record<WbcCellId, number> = {
  stab: 440,
  seg: 523.25,
  lym: 587.33,
  baso: 493.88,
  eos: 659.25,
  mono: 698.46,
  nrbc: 392.0,
  other1: 739.99,
  other2: 783.99,
};

let sharedCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor =
    window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedCtx) {
    try {
      sharedCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (sharedCtx.state === "suspended") {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

/**
 * Web Audio API ile harici medya dosyası gerektirmeyen gecikmesiz sayım sesi.
 * Ses kapalıyken hiç çağrılmaz, böylece arka plan sesi kesilmez.
 */
export function playWbcClickTone(cellId: WbcCellId, direction: "up" | "down"): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = direction === "up" ? "triangle" : "sine";
    const baseFreq = direction === "up" ? CELL_FREQUENCIES[cellId] : 300;
    osc.frequency.setValueAtTime(baseFreq, now);
    if (direction === "down") {
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.045);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.11, now + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.048);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.052);
  } catch {
    // Ses cihazı veya otomatik oynatma politikası engellerse sessizce devam et.
  }
}

/** Hedef sayıma (50 / 100 / 200) ulaşıldığında iki notalı onay tınısı çalar. */
export function playWbcMilestoneChime(): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const notes = [587.33, 880];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.11;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.14, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.15);
    });
  } catch {
    // Sessizce geç.
  }
}

/** Mobil cihazlarda haptik titreşim (desteklemeyen tarayıcılarda etkisiz). */
export function triggerWbcVibration(kind: "tap" | "milestone"): void {
  if (typeof navigator === "undefined" || typeof navigator.vibrate !== "function") return;
  try {
    navigator.vibrate(kind === "milestone" ? [45, 45, 90] : 15);
  } catch {
    // Desteklenmeyen ortamda sessizce geç.
  }
}
