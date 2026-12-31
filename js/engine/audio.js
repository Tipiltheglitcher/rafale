// Moteur sonore (Web Audio) : joue les sons calculés par synth.js, avec position, distance, obstacles et écho du lieu.
import { render, variants, catalog, impulse, hasFar } from './synth.js';
import { WLIST } from '../data/weapons.js';
import { clamp, lerp } from '../core/util.js';

const MAX_VOICES = 44, SOUND_SPEED = 343;
// sons graves ou lointains : une fréquence d'échantillonnage réduite suffit (moins de mémoire)
const LOW_RATE = /^(far:|bed:|boomfar$|horn$|car$|siren$|gust$|zone$|win$|lose$|death$)/;

const LEVEL = { pistol: 0.8, smg: 0.72, ar: 0.86, shotgun: 1.05, dmr: 1, sniper: 1.15, lmg: 0.92, launcher: 1, energy: 0.85 };
const SHOT = {};
for (const w of WLIST) SHOT[w.id] = { lvl: LEVEL[w.cls] || 0.85, casing: w.cls !== 'energy' && w.cls !== 'launcher' };
SHOT.guepe.lvl = 0.64; SHOT.nova.lvl = 0.6; SHOT.rex.lvl = 1;
const MANUAL = { brise: ['pump', 0.36], longuevue: ['bolt', 0.52] }; // armes réarmées à la main après chaque tir

const OUTDOOR = { dur: 1.3, tau: 0.3, fc: 3000 }, INDOOR = { dur: 0.75, tau: 0.16, fc: 4800, pre: 0.004 };

export class Sound {
  constructor() {
    this.ctx = null; this.vol = 0.8; this.mix = { sfx: 1, amb: 0.7, ui: 0.8 };
    this.listener = { x: 0, y: 0, z: 0, yaw: 0 };
    this.occluded = null; // (x,y,z) => true si un mur sépare la source de l'auditeur (fourni par la partie)
    this.last = {}; this.bank = new Map(); this.loops = new Map(); this.asked = new Set(); this.voices = 0; this.space = OUTDOOR; this.indoor = 0;
  }

  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC()), gain = (v, to) => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -13; comp.knee.value = 9; comp.ratio.value = 9; comp.attack.value = 0.002; comp.release.value = 0.16;
    comp.connect(c.destination);
    this.master = gain(this.vol, comp);
    // « coup de souffle » : filtre passe-bas refermé brièvement par une explosion proche
    this.blast = c.createBiquadFilter(); this.blast.type = 'lowpass'; this.blast.frequency.value = 20000; this.blast.connect(this.master);
    this.bus = { sfx: gain(this.mix.sfx, this.blast), ui: gain(this.mix.ui, this.master) };
    this.ambLp = c.createBiquadFilter(); this.ambLp.type = 'lowpass'; this.ambLp.frequency.value = 18000; this.ambLp.connect(this.blast);
    this.bus.amb = gain(this.mix.amb, this.ambLp);
    // réverbération : un écho extérieur propre à la carte et un écho de pièce, fondus selon l'endroit
    this.send = gain(1);
    this.revOut = c.createConvolver(); this.revIn = c.createConvolver();
    this.sendOut = gain(1, this.revOut); this.sendIn = gain(0, this.revIn);
    this.send.connect(this.sendOut); this.send.connect(this.sendIn);
    this.revOut.connect(gain(0.5, this.bus.sfx)); this.revIn.connect(gain(0.6, this.bus.sfx));
    this._ir(this.revIn, INDOOR); this._ir(this.revOut, this.space);
    try {
      this.worker = new Worker(new URL('./synthworker.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = ({ data }) => { if (!this.bank.has(data.name)) this._store(data.name, data.sr, data.list); };
      this.worker.onerror = () => { this.worker = null; };
      for (const n of catalog(WLIST.map((w) => w.id))) this._ask(n);
    } catch { this.worker = null; } // sans fil séparé, chaque son est calculé à sa première utilisation
  }

  _ir(node, space) {
    const c = this.ctx, l = impulse(c.sampleRate, space, 0), b = c.createBuffer(2, l.length, c.sampleRate);
    b.copyToChannel(l, 0); b.copyToChannel(impulse(c.sampleRate, space, 1), 1);
    node.normalize = false; node.buffer = b;
  }

  setVolume(v) { this.vol = v; if (this.master) this.master.gain.value = v; }
  setMix(sfx, amb, ui) {
    this.mix = { sfx, amb, ui };
    if (this.ctx) for (const k in this.mix) this.bus[k].gain.value = this.mix[k];
  }

  // ---------------------------------------------------------------- banque de sons
  _rate(name) { return LOW_RATE.test(name) ? 24000 : Math.min(48000, this.ctx.sampleRate); }
  _ask(name) { if (this.worker && !this.asked.has(name) && !this.bank.has(name)) { this.asked.add(name); this.worker.postMessage({ name, sr: this._rate(name) }); } }
  _store(name, sr, list) {
    const e = { list: list.map((d) => { const b = this.ctx.createBuffer(1, d.length, sr); b.copyToChannel(d, 0); return b; }), i: 0 };
    this.bank.set(name, e);
    return e;
  }
  _buffer(name) {
    let e = this.bank.get(name);
    if (!e) {
      const sr = this._rate(name), list = [];
      for (let v = 0; v < variants(name); v++) list.push(render(name, v, sr));
      e = this._store(name, sr, list);
    }
    // jamais deux fois de suite la même variante
    if (e.list.length > 1) e.i = (e.i + 1 + ((Math.random() * (e.list.length - 1)) | 0)) % e.list.length;
    return e.list[e.i];
  }

  // ---------------------------------------------------------------- lecture
  /**
   * Joue un son. Sans `at`, il est joué « dans la tête » du joueur.
   * at = [x,y,z] ; ref = distance (m) à laquelle le volume est divisé par deux ; wet = part d'écho ; far = nom de la version lointaine.
   */
  play(name, { gain = 1, at = null, ref = 18, rate = 1, jitter = 0.03, delay = 0, bus = 'sfx', wet = 0, far = null, travel = false } = {}) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const c = this.ctx, L = this.listener;
    let cut = 0, pan = 0, k = 0;
    if (at) {
      const dx = at[0] - L.x, dy = at[1] - L.y, dz = at[2] - L.z, d = Math.hypot(dx, dy, dz);
      gain *= 1 / (1 + d / ref);
      cut = 20000 / (1 + d / 45);
      if (d > 0.5) {
        const sx = Math.sin(L.yaw), cx = Math.cos(L.yaw);
        pan = clamp((dx * cx - dz * sx) / d, -1, 1) * 0.88;
        const front = (-dx * sx - dz * cx) / d;
        if (front < 0) { cut *= 1 + front * 0.5; gain *= 1 + front * 0.12; } // derrière soi : plus sourd
      }
      if (gain > 0.012 && d > 2 && d < 160 && this.occluded && this.occluded(at[0], at[1], at[2], d)) { cut = Math.min(cut * 0.35, 1500); gain *= 0.62; wet *= 1.4; }
      if (travel && d > 20) delay += d / SOUND_SPEED;
      if (far) k = clamp((d - 25) / 85, 0, 1);
    }
    // beaucoup de sons à la fois : on écarte d'abord les plus faibles, jamais ceux du joueur lui-même
    if (gain < 0.012 || (at && (this.voices > MAX_VOICES || gain < 0.16 * (this.voices / MAX_VOICES) ** 2))) return;
    const t = c.currentTime + delay, out = c.createGain();
    out.gain.value = gain;
    let tail = out;
    if (cut && cut < 17000) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.max(320, cut); f.Q.value = 0.5; tail = tail.connect(f); }
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = pan; tail = tail.connect(p); }
    tail.connect(this.bus[bus]);
    let s = null;
    if (wet && this.mix[bus]) { s = c.createGain(); s.gain.value = wet; tail.connect(s).connect(this.send); }
    let left = 0;
    const start = (n, g) => {
      const src = c.createBufferSource();
      src.buffer = this._buffer(n); src.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * jitter);
      if (g < 1) { const q = c.createGain(); q.gain.value = g; src.connect(q).connect(out); } else src.connect(out);
      left++; this.voices++;
      src.onended = () => { this.voices--; if (--left === 0) { tail.disconnect(); if (s) s.disconnect(); } };
      src.start(t);
    };
    if (k < 1) start(name, Math.cos(k * Math.PI * 0.5));
    if (k > 0) start(far, Math.sin(k * Math.PI * 0.5));
  }

  /** Boucle continue (vent, zone…) : appelée régulièrement avec le volume voulu, 0 pour l'éteindre. */
  loop(key, bed, gain, bus = 'amb', rate = 1) {
    if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    let L = this.loops.get(key);
    if (L && (L.bed !== bed || (gain < 0.002 && L.v < 0.002 && t > L.off))) { this._endLoop(L); this.loops.delete(key); L = null; }
    if (!L) {
      if (gain < 0.002) return;
      const name = 'bed:' + bed;
      if (this.worker && !this.bank.has(name)) { this._ask(name); return; } // il arrivera dans un instant
      const s = c.createBufferSource(), g = c.createGain();
      s.buffer = this._buffer(name); s.loop = true; g.gain.value = 0;
      s.connect(g).connect(this.bus[bus]); s.start(t, Math.random() * s.buffer.duration);
      L = { bed, s, g, v: 0, r: 1, off: 0 }; this.loops.set(key, L);
    }
    if (Math.abs(gain - L.v) > 0.008 || (gain === 0 && L.v)) { L.v = gain; L.off = t + 1.5; L.g.gain.setTargetAtTime(gain, t, 0.22); }
    if (Math.abs(rate - L.r) > 0.02) { L.r = rate; L.s.playbackRate.setTargetAtTime(rate, t, 0.2); }
  }
  _endLoop({ s, g }) { const t = this.ctx.currentTime; g.gain.setTargetAtTime(0, t, 0.12); s.stop(t + 0.8); s.onended = () => g.disconnect(); }
  stopLoops() { for (const L of this.loops.values()) this._endLoop(L); this.loops.clear(); }

  /** Écho de la carte (voir impulse()). */
  setSpace(space) { this.space = space; if (this.ctx) this._ir(this.revOut, space); }
  /** 0 = dehors, 1 = à l'intérieur : change l'écho et étouffe l'ambiance extérieure. */
  setIndoor(v) {
    if (!this.ctx || Math.abs(v - this.indoor) < 0.01) return;
    this.indoor = v;
    const t = this.ctx.currentTime;
    this.sendIn.gain.setTargetAtTime(v, t, 0.1); this.sendOut.gain.setTargetAtTime(1 - v * 0.8, t, 0.1);
    this.ambLp.frequency.setTargetAtTime(lerp(18000, 900, v), t, 0.15);
  }

  _ok(key, gap) {
    if (!this.ctx) return false;
    const n = this.ctx.currentTime;
    if (this.last[key] && n - this.last[key] < gap) return false;
    this.last[key] = n;
    return true;
  }

  // ---------------------------------------------------------------- armes
  /** Tir. left = part du chargeur restante (0 à 1), pour signaler les dernières balles au tireur. */
  shot(id, x, y, z, own, left = 1) {
    const S = SHOT[id], name = 'shot:' + id;
    if (!S) return;
    if (!own) { this.play(name, { at: [x, y, z], ref: 32, gain: 0.88 * S.lvl, wet: 0.45, far: hasFar(id) ? 'far:' + id : null, travel: true }); return; }
    this.play(name, { gain: 0.62 * S.lvl, wet: 0.32 });
    if (left < 0.25) this.play('lowmag', { gain: 0.1, rate: 1.25 - left, jitter: 0 });
    if (MANUAL[id]) this.play(MANUAL[id][0], { gain: 0.3, delay: MANUAL[id][1], wet: 0.08 });
    if (S.casing && this._ok('casing', 0.14)) this.play('casing', { gain: 0.035, delay: 0.4 + Math.random() * 0.15 + (MANUAL[id] ? MANUAL[id][1] : 0), jitter: 0.1, wet: 0.1 });
  }
  boom(x, y, z) {
    const L = this.listener, d = Math.hypot(x - L.x, y - L.y, z - L.z);
    this.play('boom', { at: [x, y + 0.4, z], ref: 45, gain: 1.25, wet: 0.6, far: 'boomfar', travel: true });
    if (d < 10 && this.ctx) {
      const f = this.blast.frequency, t = this.ctx.currentTime;
      f.cancelScheduledValues(t); f.setValueAtTime(20000, t + 0.08); f.exponentialRampToValueAtTime(420 + d * 90, t + 0.2); f.setValueAtTime(420 + d * 90, t + 0.5); f.exponentialRampToValueAtTime(20000, t + 1.9);
    }
  }
  impact(surface, x, y, z) { if (this._ok('imp', 0.025)) this.play('impact:' + surface, { at: [x, y, z], ref: 9, gain: 0.42, jitter: 0.1, wet: 0.25 }); }
  whiz(x, y, z, delay) { if (this._ok('whiz', 0.05)) this.play('whiz', { at: [x, y, z], ref: 5, gain: 0.55, jitter: 0.12, delay }); }
  empty() { if (this._ok('empty', 0.15)) this.play('empty', { gain: 0.35 }); }
  /** Bruit de maniement (rechargement, dégainage…), près de soi ou chez un autre joueur. */
  handle(name, at) { this.play(name, at ? { at, ref: 6, gain: 0.6, wet: 0.15 } : { gain: 0.3, wet: 0.06 }); }

  // ---------------------------------------------------------------- joueurs
  step(surface, at, soft, run) { this.play('step:' + surface, { at, ref: 9, gain: (at ? 0.42 : 0.16) * (soft ? 0.4 : run ? 1.25 : 1), jitter: 0.08, wet: 0.14 }); }
  land(surface, at, force = 0.5) { this.play('land:' + surface, { at, ref: 9, gain: (at ? 0.5 : 0.32) * (0.5 + force), rate: 1.12 - force * 0.2, wet: 0.16 }); }
  jump() { this.play('jump', { gain: 0.09 }); }
  hit(head) { if (this._ok('hit', 0.03)) this.play(head ? 'head' : 'hit', { gain: head ? 0.3 : 0.34, bus: 'ui', jitter: 0.02 }); }
  kill() { this.play('kill', { gain: 0.4, bus: 'ui', jitter: 0 }); }
  hurt() { if (this._ok('hurt', 0.1)) this.play('hurt', { gain: 0.5 }); }
  shieldHit() { if (this._ok('sh', 0.06)) this.play('shield', { gain: 0.3 }); }
  shieldBreak() { this.play('shieldbreak', { gain: 0.45, jitter: 0 }); }
  death() { this.play('death', { gain: 0.55, jitter: 0 }); }
  heart(v) { this.play('heart', { gain: 0.5 * v, jitter: 0 }); }
  heal() { this.play('healed', { gain: 0.24, jitter: 0 }); }
  /** kind : gun (arme), item (soins, bouclier) ou ammo (munitions). */
  pickup(kind) { this.play(kind === 'gun' ? 'pickgun' : kind === 'ammo' ? 'picklight' : 'pickup', { gain: 0.32 }); }

  // ---------------------------------------------------------------- interface et annonces
  warn() { if (this._ok('warn', 1)) this.play('warn', { gain: 0.09, bus: 'ui', jitter: 0 }); }
  zone() { this.play('zone', { gain: 0.3, bus: 'ui', jitter: 0 }); }
  click() { this.play('click', { gain: 0.22, bus: 'ui' }); }
  buy() { this.play('buy', { gain: 0.3, bus: 'ui', jitter: 0 }); }
  end(win) { this.play(win ? 'win' : 'lose', { gain: 0.45, bus: 'ui', jitter: 0 }); }
}
