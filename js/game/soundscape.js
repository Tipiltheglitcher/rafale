// Paysage sonore d'une partie : observe l'état du jeu et en déduit pas, surfaces, rechargements, ambiance et alertes.
import { F } from './proto.js';
import { topAt } from '../world/world.js';
import { WEAPONS } from '../data/weapons.js';
import { clamp } from '../core/util.js';

const _q = [];
// matériau d'un bâtiment -> famille de sons (tout le reste sonne comme du béton)
const BOX = { metal: 'metal', wood: 'wood' };
// ground = sol nu puis sols peints 1 à 4 · bed = boucle de fond · far = évènements lointains [son, niveau] · gap = secondes entre deux
const MAPS = {
  port: { ground: ['dirt', 'concrete', 'dirt', 'concrete', 'sand'], bed: 0.34, far: [['gull', 0.5], ['gull', 0.5], ['clank', 0.55], ['horn', 0.6]], gap: [5, 13], space: { dur: 1.7, tau: 0.36, fc: 3200, echo: [[0.14, 0.5], [0.29, 0.3]] } },
  dunes: { ground: ['sand', 'concrete', 'dirt', 'dirt', 'sand'], bed: 0.34, far: [['gust', 0.5], ['gust', 0.5], ['hawk', 0.4]], gap: [8, 18], space: { dur: 1, tau: 0.2, fc: 2200 } },
  givre: { ground: ['snow', 'concrete', 'snow', 'concrete', 'concrete'], bed: 0.36, far: [['gust', 0.6], ['creak', 0.4]], gap: [7, 16], space: { dur: 0.9, tau: 0.17, fc: 1500 } },
  canopee: { ground: ['dirt', 'concrete', 'dirt', 'concrete', 'sand'], bed: 0.3, far: [['bird', 0.4], ['bird', 0.4], ['bird', 0.4], ['frog', 0.4]], gap: [1.5, 5], space: { dur: 1.2, tau: 0.27, fc: 1900, pre: 0.02 } },
  neon: { ground: ['concrete', 'concrete', 'dirt', 'concrete', 'dirt'], bed: 0.4, far: [['car', 0.7], ['car', 0.7], ['buzz', 0.3], ['siren', 0.35]], gap: [6, 14], space: { dur: 1.9, tau: 0.42, fc: 4200, echo: [[0.09, 0.6], [0.17, 0.45], [0.31, 0.3]] } },
};
// étapes d'un rechargement : [progression, son]
const MAG = [[0, 'magout'], [0.5, 'magin'], [0.84, 'bolt']];
const RELOAD = {
  shotgun: [[0, 'magout'], [0.16, 'shell'], [0.31, 'shell'], [0.46, 'shell'], [0.61, 'shell'], [0.8, 'pump']],
  launcher: [[0, 'magout'], [0.4, 'tube'], [0.84, 'magin']],
  energy: [[0, 'cellout'], [0.55, 'cellin']],
};

export class Soundscape {
  constructor(game) {
    this.g = game; this.snd = game.app.sound; this.world = game.world;
    this.map = MAPS[game.world.def.id] || MAPS.port;
    this.snd.setSpace(this.map.space);
    this.snd.occluded = (x, y, z, d) => {
      const L = this.snd.listener;
      return this.world.raycast(L.x, L.y, L.z, (x - L.x) / d, (y - L.y) / d, (z - L.z) / d, d) < d - 0.8;
    };
    this.farT = 4; this.roomT = 0; this.indoor = 0; this.roof = 0; this.beatT = 0; this.vy = 0; this.rl = -1;
    this.was = { alive: true, sh: game.me.sh, slot: 0, wid: null, ads: false, glide: game.me.ch.glide, heal: false };
  }

  // ---------------------------------------------------------------- surfaces
  groundKind(x, y, z) {
    const w = this.world;
    if (y < w.water - 0.05) return 'water';
    const list = w.query(x - 0.2, z - 0.2, x + 0.2, z + 0.2, _q);
    for (const b of list) if (Math.abs(topAt(b, clamp(x, b.x0, b.x1), clamp(z, b.z0, b.z1)) - y) < 0.12) return BOX[b.k] || 'concrete';
    const n = w.n, i = clamp(Math.round((x + w.half) / w.res), 0, n - 1), j = clamp(Math.round((z + w.half) / w.res), 0, n - 1);
    return this.map.ground[w.paint[j * n + i]] || 'dirt';
  }

  /** Matière touchée par une balle au point (x,y,z). */
  hitKind(x, y, z) {
    const e = 0.06;
    for (const b of this.world.query(x - e, z - e, x + e, z + e, _q)) {
      if (b.np || y < b.y0 - e || y > b.y1 + e) continue;
      return b.k ? BOX[b.k] || 'concrete' : b.y1 - b.y0 > 2.6 ? 'wood' : 'concrete'; // sans matériau : arbre (haut) ou rocher
    }
    return this.groundKind(x, y, z);
  }

  // ---------------------------------------------------------------- évènements signalés par la partie
  impact(p) { this.snd.impact(this.hitKind(p.x, p.y, p.z), p.x, p.y, p.z); }

  /** Balle adverse qui passe près de l'oreille. */
  bullet(e, W, ox, oy, oz, dx, dy, dz) {
    if (W.proj || !this.g.me.alive || (e && e.team === this.g.myTeam)) return;
    const L = this.snd.listener, t = (L.x - ox) * dx + (L.y - oy) * dy + (L.z - oz) * dz;
    if (t < 7) return;
    const x = ox + dx * t, y = oy + dy * t, z = oz + dz * t;
    if (Math.hypot(x - L.x, y - L.y, z - L.z) > 3.5 || this.world.raycast(ox, oy, oz, dx, dy, dz, t) < t - 1) return;
    this.snd.whiz(x, y, z, 0);
  }

  jump() { this.snd.jump(); }
  land() { const c = this.g.me.ch; this.snd.land(this.groundKind(c.x, c.y, c.z), null, clamp((-this.vy - 4) / 14, 0, 1)); }
  step(crouch, sprint) { const c = this.g.me.ch; this.snd.step(this.groundKind(c.x, c.y, c.z), null, crouch, sprint); }
  otherStep(e, sprint) { this.snd.step(this.groundKind(e.rx, e.ry, e.rz), [e.rx, e.ry + 0.4, e.rz], false, sprint); }

  // ---------------------------------------------------------------- suivi continu
  update(dt) {
    this.updateMe(dt);
    this.updateOthers();
    this.updateAmbience(dt);
  }

  updateMe(dt) {
    const g = this.g, me = g.me, was = this.was, snd = this.snd, wid = g.curItem() ? g.curItem().id : null;
    if (was.alive && !me.alive) snd.death();
    if (was.alive && me.alive && was.sh > 0 && me.sh <= 0) snd.shieldBreak();
    if (me.alive) {
      if (wid && was.alive && (wid !== was.wid || me.slot !== was.slot)) snd.handle('draw');
      if (me.ads !== was.ads) snd.play('ads', { gain: me.ads ? 0.12 : 0.08 });
      if (me.ch.glide && !was.glide) snd.play('canopy', { gain: 0.4 });
      if (me.healT > 0 && !was.heal) snd.play(me.healK === 'med' ? 'medic' : 'charge', { gain: 0.22, jitter: 0 });
      // rechargement : on joue chaque étape quand la progression la dépasse
      if (me.reloadT > 0 && wid) {
        const p = 1 - me.reloadT / me.reloadDur, cues = RELOAD[WEAPONS[wid].cls] || MAG;
        if (p < this.rl) this.rl = -1;
        for (const [at, n] of cues) if (at > this.rl && at <= p) snd.handle(n);
        this.rl = p;
      } else this.rl = -1;
      // cœur qui s'accélère quand la vie est basse
      this.beatT -= dt;
      if (me.hp <= 30 && this.beatT <= 0 && !g.over) { snd.heart(0.6 + (30 - me.hp) / 60); this.beatT = 0.62 + me.hp * 0.012; }
    } else this.rl = -1;
    this.vy = me.ch.vy;
    Object.assign(was, { alive: me.alive, sh: me.sh, slot: me.slot, wid, ads: me.ads, glide: me.ch.glide, heal: me.healT > 0 });
  }

  /** Autres joueurs proches : réception de saut et rechargement audibles. */
  updateOthers() {
    const L = this.snd.listener;
    for (const e of this.g.ents.values()) {
      if (e.id === this.g.me.id || !e.vis || e.dead) { e.sfl = undefined; continue; }
      const fl = e.rfl, old = e.sfl;
      e.sfl = fl;
      if (old === undefined || old === fl || Math.abs(e.rx - L.x) > 26 || Math.abs(e.rz - L.z) > 26) continue;
      const up = fl & ~old, at = [e.rx, e.ry + 0.9, e.rz];
      if (up & F.GROUND) this.snd.land(this.groundKind(e.rx, e.ry, e.rz), at, 0.3);
      if (up & F.RELOAD) this.snd.handle('magout', at);
      if (old & ~fl & F.RELOAD) this.snd.handle('bolt', at);
    }
  }

  updateAmbience(dt) {
    const g = this.g, me = g.me, snd = this.snd, L = snd.listener, p = g.camPos;
    this.roomT -= dt;
    if (this.roomT <= 0) { this.roomT = 0.25; this.roof = this.world.ceilAt(p.x, p.z, p.y) < p.y + 9 ? 1 : 0; }
    this.indoor += (this.roof - this.indoor) * Math.min(1, dt * 5);
    snd.setIndoor(this.indoor);
    snd.loop('bed', g.world.def.id, this.map.bed * (1 - this.indoor * 0.45));
    // vent de la descente en parachute et des longues chutes
    const c = me.ch, sp = Math.hypot(c.vx, c.vy, c.vz);
    snd.loop('fall', 'fall', !me.alive ? 0 : c.glide ? 0.16 + sp * 0.007 : clamp((-c.vy - 9) / 20, 0, 0.6), 'sfx', 0.8 + Math.min(sp, 30) * 0.015);
    // grondement de la zone à l'approche de son bord
    const z = g.zoneNow();
    const edge = z ? z.r - Math.hypot(p.x - z.x, p.z - z.z) : 1e9;
    snd.loop('zone', 'storm', edge < 0 ? 0.42 : 0.42 * clamp(1 - edge / 32, 0, 1) ** 2, 'sfx');
    // évènements lointains, à un endroit au hasard autour du joueur
    this.farT -= dt;
    if (this.farT <= 0) {
      const [a, b] = this.map.gap, [n, v] = this.map.far[(Math.random() * this.map.far.length) | 0], ang = Math.random() * 6.283, d = 25 + Math.random() * 45;
      this.farT = a + Math.random() * (b - a);
      snd.play(n, { at: [L.x + Math.cos(ang) * d, L.y + 6, L.z + Math.sin(ang) * d], ref: 30, gain: v * (1 - this.indoor * 0.5), jitter: 0.08, wet: 0.3, bus: 'amb' });
    }
  }

  dispose() { this.snd.occluded = null; this.snd.stopLoops(); this.snd.setIndoor(0); }
}
