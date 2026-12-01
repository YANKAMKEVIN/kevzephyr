/** Carte de l'archipel dessinée au pinceau numérique (canvas 2D). */
import type { Game } from '../game/game';
import { EYE, REGIONS } from '../world/regions';

const hex = (n: number, a = 1): string => `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;

export function drawMap(c: HTMLCanvasElement, g: Game): void {
  const dpr = Math.min(2, devicePixelRatio || 1);
  const W = c.clientWidth || 600, H = c.clientHeight || 400;
  c.width = W * dpr; c.height = H * dpr;
  const x = c.getContext('2d')!;
  x.scale(dpr, dpr);
  // Cadrage : toutes les régions.
  const minX = -1700, maxX = 2300, minZ = -900, maxZ = 2100;
  const k = Math.min(W / (maxX - minX), H / (maxZ - minZ));
  const ox = (W - (maxX - minX) * k) / 2, oz = (H - (maxZ - minZ) * k) / 2;
  const P = (wx: number, wz: number): [number, number] => [ox + (wx - minX) * k, oz + (wz - minZ) * k];
  x.fillStyle = '#f6ecdc';
  x.fillRect(0, 0, W, H);
  // Grain de papier.
  for (let i = 0; i < 400; i++) { x.fillStyle = `rgba(120,90,60,${Math.random() * 0.04})`; x.fillRect(Math.random() * W, Math.random() * H, 2, 2); }

  REGIONS.forEach((r, i) => {
    const [cx, cz] = P(r.cx, r.cz);
    const open = g.unlocked[i];
    x.beginPath();
    x.arc(cx, cz, r.radius * k, 0, Math.PI * 2);
    x.fillStyle = open ? hex(r.palette.horizon, 0.35) : 'rgba(150,140,160,0.18)';
    x.fill();
    x.setLineDash(open ? [] : [4, 5]);
    x.strokeStyle = open ? hex(r.palette.rock, 0.6) : 'rgba(110,100,120,0.5)';
    x.lineWidth = 1.5;
    x.stroke();
    x.setLineDash([]);
    x.fillStyle = open ? '#3a3046' : 'rgba(80,70,90,0.6)';
    x.font = `600 ${Math.max(11, 13 * k * 10)}px "Cormorant Garamond", serif`;
    x.textAlign = 'center';
    x.fillText(open ? r.name : '???', cx, cz - r.radius * k - 6);
  });
  // Rivières réveillées.
  for (const rv of g.world.rivers) {
    if (!g.awake[rv.from]) continue;
    x.beginPath();
    rv.points.forEach((p, i) => { const [a, b] = P(p.x, p.z); if (i) x.lineTo(a, b); else x.moveTo(a, b); });
    x.strokeStyle = hex(REGIONS[rv.to].palette.accent, 0.9);
    x.lineWidth = 3;
    x.setLineDash([8, 6]);
    x.stroke();
    x.setLineDash([]);
  }
  // Îles des régions ouvertes.
  for (const is of g.world.islands) {
    if (!g.unlocked[is.region]) continue;
    const [a, b] = P(is.x, is.z);
    x.beginPath();
    x.arc(a, b, Math.max(2, is.r * k), 0, Math.PI * 2);
    x.fillStyle = hex(REGIONS[is.region].palette.grass, 0.85);
    x.fill();
  }
  // Thermiques, carillons, plumes, sanctuaires.
  for (const th of g.world.thermals) {
    if (!g.unlocked[th.region] || (th.final && !g.column)) continue;
    const [a, b] = P(th.x, th.z);
    x.beginPath(); x.arc(a, b, Math.max(3, th.r * k), 0, Math.PI * 2);
    x.strokeStyle = 'rgba(230,160,60,0.8)'; x.lineWidth = 1.2; x.stroke();
  }
  for (const p of g.world.plumes) {
    if (!g.unlocked[p.region] || g.plumes.has(p.id)) continue;
    const [a, b] = P(p.x, p.z);
    x.fillStyle = 'rgba(255,255,255,0.9)'; x.fillRect(a - 1.5, b - 1.5, 3, 3);
  }
  for (const s of g.world.shrines) {
    if (!g.unlocked[s.region]) continue;
    const [a, b] = P(s.x, s.z);
    // Éveillé : triangle plein ; endormi : triangle creux (la forme dit l'état, pas seulement la couleur).
    x.beginPath(); x.moveTo(a, b - 7); x.lineTo(a + 6, b + 5); x.lineTo(a - 6, b + 5); x.closePath();
    if (g.awake[s.region]) { x.fillStyle = hex(REGIONS[s.region].palette.accent); x.fill(); }
    x.strokeStyle = '#4a3f55'; x.lineWidth = 1.5; x.stroke();
  }
  for (const bl of g.world.bells) {
    if (!g.unlocked[bl.region]) continue;
    const [a, b] = P(bl.x, bl.z);
    const done = g.rung.has(bl.id);
    x.beginPath(); x.arc(a, b, done ? 5.5 : 4.5, 0, Math.PI * 2);
    x.fillStyle = done ? '#e8b04a' : '#fff';
    x.strokeStyle = '#6a4a2a'; x.lineWidth = 1.5; x.fill(); x.stroke();
    // Carillon sonné : coche en plus de l'or.
    if (done) { x.beginPath(); x.moveTo(a - 2.6, b); x.lineTo(a - 0.6, b + 2.2); x.lineTo(a + 2.8, b - 2.2); x.strokeStyle = '#4a2f14'; x.lineWidth = 1.6; x.stroke(); }
  }
  if (g.column) {
    const [a, b] = P(EYE.x, EYE.z);
    x.beginPath(); x.arc(a, b, 8, 0, Math.PI * 2); x.strokeStyle = '#7fd1ff'; x.lineWidth = 2.5; x.stroke();
  }
  // Planeur.
  const s = g.glider;
  const [px, pz] = P(s.x, s.z);
  x.save();
  x.translate(px, pz);
  x.rotate(s.heading);
  x.fillStyle = '#d9603b';
  x.beginPath(); x.moveTo(9, 0); x.lineTo(-6, -6); x.lineTo(-3, 0); x.lineTo(-6, 6); x.closePath(); x.fill();
  x.restore();
}
