import { settings, onSettingsChange } from './settings';

/** Efectos de sonido sintetizados con WebAudio (sin archivos) y música en bucle por streaming. */
export type Sfx =
  | 'click'
  | 'error'
  | 'shoot'
  | 'beam'
  | 'explosion'
  | 'hit'
  | 'pickup'
  | 'win'
  | 'tick'
  | 'ability'
  | 'splash'
  | 'freeze'
  | 'wind'
  | 'achievement'
  | 'headshot';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;

function ac(): AudioContext | null {
  if (!ctx) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    try {
      ctx = new Ctor();
      master = ctx.createGain();
      master.gain.value = 0.5;
      master.connect(ctx.destination);
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

/** Arranca el contexto de audio desde un gesto del usuario (iOS no deja sonar antes del primer toque). */
export function unlockAudio(): void {
  ac();
  syncMusic();
}

function tone(type: OscillatorType, f0: number, f1: number, dur: number, vol = 0.3, delay = 0): void {
  const c = ac();
  if (!c || !master) return;
  const t = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

function noise(dur: number, vol: number, f0: number, f1: number): void {
  const c = ac();
  if (!c || !master) return;
  const t = c.currentTime;
  const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buf;
  const filt = c.createBiquadFilter();
  filt.type = 'lowpass';
  filt.frequency.setValueAtTime(f0, t);
  filt.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(filt).connect(g).connect(master);
  src.start(t);
}

export function sfx(name: Sfx): void {
  if (!settings.sfx) return;
  switch (name) {
    case 'achievement':
      tone('triangle', 523, 523, 0.14, 0.2);
      tone('triangle', 659, 659, 0.14, 0.2, 0.12);
      tone('triangle', 784, 784, 0.14, 0.2, 0.24);
      tone('triangle', 1047, 1047, 0.3, 0.22, 0.36);
      break;
    case 'wind':
      noise(0.55, 0.16, 2400, 500);
      tone('sine', 700, 420, 0.5, 0.05);
      break;
    case 'click':
      tone('square', 620, 520, 0.06, 0.12);
      break;
    case 'error':
      tone('sawtooth', 180, 120, 0.18, 0.18);
      break;
    case 'shoot':
      noise(0.18, 0.3, 3000, 300);
      tone('sawtooth', 300, 90, 0.18, 0.15);
      break;
    case 'beam':
      tone('sawtooth', 1400, 240, 0.28, 0.2);
      tone('square', 90, 60, 0.28, 0.1);
      break;
    case 'explosion':
      noise(0.6, 0.55, 2200, 80);
      tone('sine', 110, 35, 0.5, 0.4);
      break;
    case 'hit':
      tone('sine', 160, 50, 0.16, 0.4);
      break;
    case 'headshot':
      // golpe seco y un "ding" agudo
      tone('square', 220, 90, 0.1, 0.25);
      tone('triangle', 1320, 1320, 0.16, 0.22, 0.06);
      tone('triangle', 1760, 1760, 0.2, 0.18, 0.14);
      break;
    case 'pickup':
      tone('triangle', 660, 660, 0.09, 0.2);
      tone('triangle', 990, 990, 0.12, 0.2, 0.09);
      break;
    case 'win':
      [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.22, 0.22, i * 0.14));
      break;
    case 'tick':
      tone('square', 900, 900, 0.04, 0.08);
      break;
    case 'ability':
      tone('sine', 300, 900, 0.3, 0.25);
      break;
    case 'splash':
      noise(0.35, 0.25, 1200, 300);
      break;
    case 'freeze':
      [1800, 2400, 3000].forEach((f, i) => tone('sine', f, f * 0.8, 0.15, 0.1, i * 0.05));
      break;
  }
}

/** Archivo de la música (se reproduce por streaming, sin decodificarla entera en memoria). */
export const MUSIC_SRC = 'assets/audio/music-1.mp3';
const MUSIC_VOLUME = 0.35;

let musicEl: HTMLAudioElement | null = null;
let musicGain: GainNode | null = null;
let musicWanted = false;

/**
 * La música se reproduce con un elemento <audio> conectado al contexto de WebAudio. Así se va leyendo del archivo en vez
 * de decodificarse entera (un minuto de música estéreo decodificada ocupa unos 22 MB, demasiado para un iPhone), y el
 * volumen se controla con un nodo de ganancia porque iOS ignora `audio.volume`.
 */
function musicElement(): HTMLAudioElement | null {
  if (musicEl) return musicEl;
  if (typeof Audio === 'undefined') return null;
  const el = new Audio(MUSIC_SRC);
  el.loop = true;
  el.preload = 'auto';
  musicEl = el;
  const c = ac();
  if (c) {
    musicGain = c.createGain();
    musicGain.gain.value = MUSIC_VOLUME;
    c.createMediaElementSource(el).connect(musicGain).connect(c.destination);
  } else el.volume = MUSIC_VOLUME;
  onSettingsChange(syncMusic);
  // en segundo plano no suena (iOS lo exige para la app instalada) y al volver retoma donde iba
  document.addEventListener('visibilitychange', syncMusic);
  return el;
}

function syncMusic(): void {
  const el = musicEl;
  if (!el) return;
  const play = musicWanted && settings.music && !document.hidden;
  if (play && el.paused) el.play().catch(() => undefined); // sin gesto del usuario todavía: sonará tras el primer toque
  if (!play && !el.paused) el.pause();
}

/** Arranca o reanuda la música respetando el ajuste. Se puede llamar desde cualquier escena. */
export function startMusic(): void {
  musicWanted = true;
  if (musicElement()) syncMusic();
}

export function duckMusic(volume: number): void {
  if (musicGain) musicGain.gain.value = volume;
  else if (musicEl) musicEl.volume = volume;
}
