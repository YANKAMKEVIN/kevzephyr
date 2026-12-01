/** Accès robuste au stockage local : navigation privée, quota plein ou stockage bloqué ne cassent pas le jeu. */
import type { KV } from '../save/save';
import type { Options } from '../ui/screens';

export function safeKV(): KV {
  const mem = new Map<string, string>();
  let ls: Storage | null = null;
  try { ls = window.localStorage; ls.getItem('kevzephyr.test'); } catch { ls = null; }
  return {
    getItem(k) {
      if (mem.has(k)) return mem.get(k)!;
      try { return ls ? ls.getItem(k) : null; } catch { return null; }
    },
    setItem(k, v) { mem.set(k, v); try { ls?.setItem(k, v); } catch { /* quota plein : on garde la copie mémoire */ } },
    removeItem(k) { mem.delete(k); try { ls?.removeItem(k); } catch { /* stockage indisponible */ } },
  };
}

export const OPTIONS_KEY = 'kevzephyr.options';
export const DEFAULT_OPTIONS: Options = { volume: 0.8, music: 0.6, quality: 'auto', invertPitch: false, sensitivity: 1, vibrations: true };

export function loadOptions(kv: KV): Options {
  try {
    const raw = JSON.parse(kv.getItem(OPTIONS_KEY) ?? '{}') as Partial<Options>;
    const o = { ...DEFAULT_OPTIONS };
    if (typeof raw.volume === 'number' && raw.volume >= 0 && raw.volume <= 1) o.volume = raw.volume;
    if (typeof raw.music === 'number' && raw.music >= 0 && raw.music <= 1) o.music = raw.music;
    if (typeof raw.quality === 'string' && ['auto', 'haute', 'moyenne', 'basse'].includes(raw.quality)) o.quality = raw.quality;
    if (typeof raw.invertPitch === 'boolean') o.invertPitch = raw.invertPitch;
    if (typeof raw.vibrations === 'boolean') o.vibrations = raw.vibrations;
    if (typeof raw.sensitivity === 'number' && raw.sensitivity >= 0.5 && raw.sensitivity <= 1.5) o.sensitivity = raw.sensitivity;
    return o;
  } catch { return { ...DEFAULT_OPTIONS }; }
}

export function saveOptions(kv: KV, o: Options): void { kv.setItem(OPTIONS_KEY, JSON.stringify(o)); }
