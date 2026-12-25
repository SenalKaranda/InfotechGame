import { store } from '../game/storage';
import type { WorldView } from './view';

/**
 * Reduced motion: one switch for the office (idle animation, blinking lights, camera easing) and
 * the UI (CSS animations and transitions, via a class on <html>). It follows the operating
 * system's preference until the player sets it in Settings.
 */
const KEY = 'infotech.reduceMotion';

function osPrefers(): boolean {
  try {
    return matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

function apply(view: WorldView, on: boolean): void {
  view.settings.reduceMotion = on;
  document.documentElement.classList.toggle('reduce-motion', on);
}

export function initReduceMotion(view: WorldView): void {
  const saved = store?.getItem(KEY);
  apply(view, saved === '1' || (saved !== '0' && osPrefers()));
}

export function setReduceMotion(view: WorldView, on: boolean): void {
  apply(view, on);
  // Matching the OS again clears the override, so a later change to the OS setting is followed.
  if (on === osPrefers()) store?.removeItem(KEY);
  else store?.setItem(KEY, on ? '1' : '0');
}
