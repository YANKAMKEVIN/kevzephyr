import { describe, it, expect, vi } from 'vitest';
import { loadOptions, saveOptions, DEFAULT_OPTIONS, OPTIONS_KEY, safeKV } from '../src/app/storage';
import type { KV } from '../src/save/save';

const mem = (): KV & { m: Map<string, string> } => {
  const m = new Map<string, string>();
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: (k) => { m.delete(k); } };
};

describe('options', () => {
  it('valeurs par défaut sans données', () => expect(loadOptions(mem())).toEqual(DEFAULT_OPTIONS));
  it('aller-retour', () => {
    const kv = mem();
    const o = { volume: 0.3, music: 0, quality: 'basse', invertPitch: true, sensitivity: 1.4, vibrations: false };
    saveOptions(kv, o);
    expect(loadOptions(kv)).toEqual(o);
  });
  it('ignore les valeurs corrompues ou hors bornes', () => {
    const kv = mem();
    kv.setItem(OPTIONS_KEY, JSON.stringify({ volume: 7, music: 'fort', quality: 'ultra', invertPitch: 1, sensitivity: 0.1, vibrations: 'oui' }));
    expect(loadOptions(kv)).toEqual(DEFAULT_OPTIONS);
    kv.setItem(OPTIONS_KEY, '{pas du json');
    expect(loadOptions(kv)).toEqual(DEFAULT_OPTIONS);
  });
});

describe('stockage robuste', () => {
  it('se replie en mémoire quand localStorage est absent ou plein', () => {
    const throwing = { getItem: () => { throw new Error('bloqué'); }, setItem: () => { throw new Error('quota'); }, removeItem: () => { throw new Error('x'); } };
    vi.stubGlobal('window', { localStorage: throwing });
    const kv = safeKV();
    kv.setItem('a', '1');
    expect(kv.getItem('a')).toBe('1');
    kv.removeItem('a');
    expect(kv.getItem('a')).toBeNull();
    vi.unstubAllGlobals();
  });
  it('quota plein : la copie mémoire reste lisible', () => {
    const store = new Map<string, string>();
    const full = { getItem: (k: string) => store.get(k) ?? null, setItem: () => { throw new Error('quota'); }, removeItem: (k: string) => store.delete(k) };
    vi.stubGlobal('window', { localStorage: full });
    const kv = safeKV();
    kv.setItem('b', '2');
    expect(kv.getItem('b')).toBe('2'); // la partie en cours garde sa sauvegarde
    vi.unstubAllGlobals();
  });
});
