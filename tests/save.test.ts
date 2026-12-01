import { describe, expect, it } from 'vitest';
import { BACKUP_KEY, KEY, SAVE_VERSION, decode, encode, load, restore, snapshot, store, validate, type KV } from '../src/save/save';
import { checksum } from '../src/save/codec';
import { Game } from '../src/game/game';

class Mem implements KV {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
}

function progressed(): Game {
  const g = new Game(5);
  for (const id of g.regionBells(0)) g.rung.add(id);
  g.awake[0] = true; g.unlocked[1] = true;
  g.plumes.add(3); g.plumes.add(4);
  g.vistas.add(0);
  g.courseBest[0] = 41.2;
  g.glider.souffleMax = 1.5;
  g.stats.distance = 1234;
  return g;
}

describe('sauvegarde versionnée', () => {
  it('aller-retour fidèle', () => {
    const g = progressed();
    const d = decode(encode(snapshot(g, 600)));
    const r = restore(d);
    expect(r.seed).toBe(5);
    expect([...r.rung].sort()).toEqual([...g.rung].sort());
    expect(r.awake[0]).toBe(true);
    expect(r.unlocked[1]).toBe(true);
    expect(r.plumes.size).toBe(2);
    expect(r.vistas.has(0)).toBe(true);
    expect(r.courseBest[0]).toBe(41.2);
    expect(r.glider.souffleMax).toBe(1.5);
    expect(r.stats.distance).toBe(1234);
    expect(d.playSeconds).toBe(600);
  });

  it('refuse une somme de contrôle incorrecte', () => {
    const t = JSON.parse(encode(snapshot(new Game(), 1)));
    t.data = t.data.replace('"seed":7', '"seed":8');
    expect(() => decode(JSON.stringify(t))).toThrow(/contrôle/);
  });

  it('refuse une sauvegarde plus récente que le jeu', () => {
    const t = JSON.parse(encode(snapshot(new Game(), 1)));
    t.v = SAVE_VERSION + 1;
    expect(() => decode(JSON.stringify(t))).toThrow(/récente/);
  });

  it('migre une sauvegarde v1', () => {
    const d = snapshot(progressed(), 10) as unknown as Record<string, unknown>;
    delete d.courseBest; delete d.vistas;
    const json = JSON.stringify(d);
    const migrated = decode(JSON.stringify({ v: 1, sum: checksum(json), data: json }));
    expect(migrated.courseBest).toEqual({});
    expect(migrated.vistas).toEqual([]);
    expect(migrated.rung.length).toBe(3);
  });

  it('migre une sauvegarde v2 : une partie existante sait déjà voler (pas de main fantôme)', () => {
    const d = snapshot(progressed(), 10) as unknown as Record<string, unknown>;
    delete d.guided;
    const json = JSON.stringify(d);
    const migrated = decode(JSON.stringify({ v: 2, sum: checksum(json), data: json }));
    expect(SAVE_VERSION).toBe(3);
    expect(migrated.guided).toBe(true);
    expect(migrated.vistas).toEqual([0]);
  });

  it('le premier vol guidé fait est retenu par la sauvegarde', () => {
    const g = new Game(5);
    expect(restore(decode(encode(snapshot(g, 1)))).guided).toBe(false);
    g.guided = true;
    expect(restore(decode(encode(snapshot(g, 1)))).guided).toBe(true);
  });

  it('nettoie les valeurs incohérentes', () => {
    const d = snapshot(new Game(), 1) as unknown as Record<string, unknown>;
    d.rung = [0, 0, 999, -1, 'x'];
    d.awake = [false, true];
    d.unlocked = [false];
    (d.glider as Record<string, unknown>).souffleMax = 99;
    const v = validate(d);
    expect(v.rung).toEqual([0]);
    expect(v.unlocked[0]).toBe(true);
    expect(v.unlocked[2]).toBe(true);
    expect(v.glider.souffleMax).toBe(2.5);
    expect(() => validate({ glider: null })).toThrow();
  });

  it("bascule sur l'emplacement de secours si le principal est corrompu", () => {
    const kv = new Mem();
    const g = progressed();
    store(kv, snapshot(g, 10));
    g.plumes.add(9);
    store(kv, snapshot(g, 20));
    expect(kv.getItem(BACKUP_KEY)).not.toBeNull();
    kv.setItem(KEY, '{"v":2,"sum":"00000000","data":"{}"}');
    const res = load(kv)!;
    expect(res.fromBackup).toBe(true);
    expect(res.data.playSeconds).toBe(10);
  });

  it('renvoie null sans sauvegarde', () => {
    expect(load(new Mem())).toBeNull();
  });

  it('une sauvegarde prise en vol reprend posée au dernier perchoir', () => {
    const g = new Game();
    Object.assign(g.glider, { x: 50, y: 300, z: 50, perched: false });
    const r = restore(decode(encode(snapshot(g, 1))));
    expect(r.glider.perched).toBe(true);
    expect(r.glider.x).toBeCloseTo(g.lastPerch.x);
  });
});
