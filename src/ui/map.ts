/** Carte de l'archipel peinte à l'aquarelle sur le papier rosé du jeu (canvas 2D). */
import { ENCRE } from './encre';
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
  x.fillStyle = ENCRE.papier;
  x.fillRect(0, 0, W, H);
  // Grain de papier.
  for (let i = 0; i < 400; i++) { x.fillStyle = `rgba(120,80,80,${Math.random() * 0.05})`; x.fillRect(Math.random() * W, Math.random() * H, 2, 2); }

  REGIONS.forEach((r, i) => {
    const [cx, cz] = P(r.cx, r.cz);
    const open = g.unlocked[i];
    x.beginPath();
    x.arc(cx, cz, r.radius * k, 0, Math.PI * 2);
    // Lavis : le pigment s'accumule au bord de la flaque, comme une goutte d'aquarelle qui sèche.
    const wash = x.createRadialGradient(cx, cz, 0, cx, cz, r.radius * k);
    wash.addColorStop(0, open ? hex(r.palette.horizon, 0.18) : 'rgba(150,140,160,0.08)');
    wash.addColorStop(0.85, open ? hex(r.palette.horizon, 0.32) : 'rgba(150,140,160,0.16)');
    wash.addColorStop(1, open ? hex(r.palette.horizon, 0.5) : 'rgba(150,140,160,0.24)');
    x.fillStyle = wash;
    x.fill();
    x.setLineDash(open ? [] : [4, 5]);
    x.strokeStyle = open ? hex(r.palette.rock, 0.6) : 'rgba(110,100,120,0.5)';
    x.lineWidth = 1.5;
    x.stroke();
    x.setLineDash([]);
    x.fillStyle = open ? ENCRE.ardoise : 'rgba(59,74,99,0.6)';
    x.font = `400 ${Math.max(12, 14 * k * 10)}px Italiana, Jost, serif`;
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
    x.strokeStyle = 'rgba(214,112,90,0.8)'; x.lineWidth = 1.2; x.stroke();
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
    x.strokeStyle = ENCRE.ardoise; x.lineWidth = 1.5; x.stroke();
  }
  for (const bl of g.world.bells) {
    if (!g.unlocked[bl.region]) continue;
    const [a, b] = P(bl.x, bl.z);
    const done = g.rung.has(bl.id);
    x.beginPath(); x.arc(a, b, done ? 5.5 : 4.5, 0, Math.PI * 2);
    x.fillStyle = done ? ENCRE.sonne : ENCRE.aSonner;
    x.strokeStyle = ENCRE.ardoise; x.lineWidth = 1.5; x.fill(); x.stroke();
    // Carillon sonné : coche en plus du corail.
    if (done) { x.beginPath(); x.moveTo(a - 2.6, b); x.lineTo(a - 0.6, b + 2.2); x.lineTo(a + 2.8, b - 2.2); x.strokeStyle = ENCRE.ardoise; x.lineWidth = 1.6; x.stroke(); }
  }
  if (g.column) {
    const [a, b] = P(EYE.x, EYE.z);
    x.beginPath(); x.arc(a, b, 8, 0, Math.PI * 2); x.strokeStyle = ENCRE.ciel; x.lineWidth = 2.5; x.stroke();
  }
  // Planeur.
  const s = g.glider;
  const [px, pz] = P(s.x, s.z);
  x.save();
  x.translate(px, pz);
  x.rotate(s.heading);
  x.fillStyle = ENCRE.ardoise;
  x.beginPath(); x.moveTo(9, 0); x.lineTo(-6, -6); x.lineTo(-3, 0); x.lineTo(-6, 6); x.closePath(); x.fill();
  x.restore();
}
