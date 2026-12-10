/** Traduit les événements de la simulation en retours : messages, sons, animations. */
import type { Game, GameEvent } from '../game/game';
import { VISTAS } from '../game/lore';
import type { Audio } from '../audio/audio';
import type { Hud } from '../ui/hud';
import type { Renderer } from '../render/renderer';
import { REGIONS } from '../world/regions';
import { regionCard } from '../ui/screens';
import { buzz, HAPTICS } from '../core/haptics';
import { courseFailLine, courseLine, courseTitle } from '../game/praise';

export interface Feedback {
  hud: Hud; audio: Audio; renderer: Renderer; seen: Set<number>; onEnd: () => void; save: () => void;
  /** Position à l'écran d'un point du monde (pour faire voler une plume jusqu'au compteur). */
  project?: (x: number, y: number, z: number) => { x: number; y: number; behind: boolean };
}

export function handleEvent(g: Game, e: GameEvent, f: Feedback): void {
  const { hud, audio } = f;
  switch (e.type) {
    case 'bell': {
      const all = g.regionBells(e.region), n = all.filter((id) => g.rung.has(id)).length;
      audio.bell(n);
      buzz(HAPTICS.bell);
      f.renderer.props.ring(e.id);
      f.renderer.flock.salute();
      hud.toast(n === all.length
        ? (e.region < REGIONS.length - 1 ? 'Tous les carillons chantent : le sanctuaire t\'attend' : 'Les cinq carillons chantent…')
        : `Carillon ${n}/${all.length}`, n === all.length ? 'gold' : 'info');
      f.save();
      break;
    }
    case 'plume': {
      audio.plume();
      buzz(HAPTICS.plume);
      const s = g.glider;
      const p = f.project?.(s.x, s.y, s.z);
      const ecran = p && !p.behind ? p : { x: innerWidth / 2, y: innerHeight * 0.6 };
      hud.envolPlume(ecran.x, ecran.y, matchMedia('(prefers-reduced-motion: reduce)').matches);
      break;
    }
    case 'souffle':
      buzz(HAPTICS.souffle);
      hud.toast(`Ton souffle grandit (${e.max.toFixed(2).replace('.', ',')})`, 'gold');
      break;
    case 'shrine':
      audio.shrine();
      buzz(HAPTICS.shrine);
      hud.toast(`Le sanctuaire s'éveille : ${REGIONS[e.region + 1].name} s'ouvre`, 'big', 5000);
      f.save();
      break;
    case 'column':
      audio.shrine();
      buzz(HAPTICS.shrine);
      hud.toast('La Colonne s\'élève : monte jusqu\'à l\'Œil', 'big', 5000);
      f.save();
      break;
    case 'eye':
      audio.shrine();
      buzz(HAPTICS.shrine);
      f.save();
      setTimeout(f.onEnd, 2500);
      break;
    case 'region':
      if (!f.seen.has(e.region)) { f.seen.add(e.region); regionCard(e.region); }
      break;
    case 'land': audio.land(); buzz(HAPTICS.land); f.save(); break;
    case 'bump': audio.bump(); buzz(HAPTICS.bump); break;
    case 'mist':
      hud.fade.classList.add('on');
      setTimeout(() => hud.fade.classList.remove('on'), 900);
      hud.toast('La brume te rend au dernier perchoir', 'info');
      break;
    case 'vista':
      hud.toast(`${VISTAS[e.region].title} — ${VISTAS[e.region].text}`, 'big', 7000);
      f.save();
      break;
    case 'ring': audio.ring(); break;
    case 'course':
      if (e.medal) buzz(HAPTICS.medal);
      hud.toast(courseLine(e, g.world.courses[e.region]), e.medal ? 'gold' : 'info', 4500, courseTitle(e));
      f.save();
      break;
    case 'courseFail': hud.toast(courseFailLine(e.reason, g.world.courses[e.region]), 'info', 4500); break;
    case 'takeoff': audio.envol(); buzz(HAPTICS.envol); hud.rafale(matchMedia('(prefers-reduced-motion: reduce)').matches || f.renderer.lite); break;
  }
}
