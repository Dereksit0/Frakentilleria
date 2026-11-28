import type Phaser from 'phaser';
import { logError } from './debugLog';
import { HEARTBEAT_MS, planBoot, type BootPlan } from './model/crashGuard';

const ALIVE = 'frankentilleria.alive';
const CRASHES = 'frankentilleria.crashes';
const GL_LOST = 'frankentilleria.glLost';
/** Tras este tiempo sin problemas se olvidan los cierres y las pérdidas de WebGL anteriores. */
const STABLE_MS = 60_000;
/** Si el contexto WebGL no vuelve en este tiempo se ofrece reintentar. */
const RESTORE_WAIT_MS = 2500;

function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null; // almacenamiento bloqueado: se arranca como si no hubiera pasado nada
  }
}
function write(key: string, value: string | null): void {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    /* almacenamiento bloqueado */
  }
}
const num = (key: string): number => Number(read(key) ?? 0) || 0;

let pending: string | null = null;

/**
 * Decide el modo de dibujo antes de crear el juego y empieza el latido que permite detectar, en el próximo arranque, que
 * esta página murió de golpe (ver model/crashGuard.ts).
 */
export function planRenderer(): BootPlan {
  const last = read(ALIVE);
  const plan = planBoot(
    {
      lastBeat: last === null ? null : Number(last) || null,
      crashes: num(CRASHES),
      glLost: num(GL_LOST),
      forcedCanvas: new URLSearchParams(location.search).get('render') === 'canvas',
    },
    Date.now(),
  );
  write(CRASHES, String(plan.crashes));
  if (plan.crashes > 0) pending = `la sesión anterior se cerró de golpe (${plan.crashes} seguidas)`;
  if (plan.reason) pending = `${pending ? `${pending}; ` : ''}${plan.reason}`;

  const beat = () => write(ALIVE, String(Date.now()));
  beat();
  let timer = window.setInterval(beat, HEARTBEAT_MS);
  // al salir de verdad (cerrar, recargar, ir a otra página) no es un cierre inesperado
  window.addEventListener('pagehide', () => {
    window.clearInterval(timer);
    write(ALIVE, null);
  });
  window.addEventListener('pageshow', () => {
    window.clearInterval(timer);
    beat();
    timer = window.setInterval(beat, HEARTBEAT_MS);
  });
  window.setTimeout(() => {
    write(CRASHES, '0');
    write(GL_LOST, '0');
  }, STABLE_MS);
  return plan;
}

/** Mensaje propio en HTML (el lienzo puede estar muerto) con un botón para volver a cargar. */
function showRetry(text: string): void {
  if (document.getElementById('ft-retry')) return;
  const box = document.createElement('div');
  box.id = 'ft-retry';
  box.setAttribute('role', 'alert');
  box.style.cssText =
    'position:fixed;inset:0;z-index:30;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:24px;padding:24px;background:#1B1A24;color:#F4EFE1;font:800 22px Nunito,system-ui,sans-serif;text-align:center';
  const msg = document.createElement('p');
  msg.textContent = text;
  msg.style.cssText = 'margin:0;max-width:640px;line-height:1.4';
  const btn = document.createElement('button');
  btn.textContent = 'Reintentar';
  btn.style.cssText =
    'min-width:200px;min-height:64px;padding:12px 32px;border:4px solid #0F0E15;border-radius:16px;background:#FFE14D;color:#0F0E15;font:800 26px Nunito,system-ui,sans-serif';
  btn.addEventListener('click', () => location.reload());
  box.append(msg, btn);
  document.body.appendChild(box);
}

/**
 * Pérdida del contexto WebGL (iOS lo quita cuando le falta memoria o tras mucho rato en segundo plano): se cuenta, se
 * registra y, si no vuelve pronto, se muestra un mensaje claro con "Reintentar" en vez de dejar la pantalla negra.
 * Con dos pérdidas el siguiente arranque usa Canvas.
 */
export function installContextGuard(game: Phaser.Game, plan: BootPlan): void {
  if (pending) logError(pending, 'arranque');
  if (plan.renderer === 'canvas') logError('se dibuja con Canvas en este arranque', 'arranque');
  const canvas = game.canvas;
  if (!canvas) return;
  let restored = true;
  canvas.addEventListener('webglcontextlost', () => {
    restored = false;
    write(GL_LOST, String(num(GL_LOST) + 1));
    window.setTimeout(() => {
      if (!restored)
        showRetry(
          'El teléfono se quedó sin memoria para dibujar el juego. Toca Reintentar para volver a cargarlo.',
        );
    }, RESTORE_WAIT_MS);
  });
  canvas.addEventListener('webglcontextrestored', () => (restored = true));
}
