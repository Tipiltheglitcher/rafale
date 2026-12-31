// Ambiance météo autour de la caméra : neige, pluie, sable, pollen, embruns.
// Un seul objet dessiné par carte. Chaque particule connaît la hauteur du toit (ou du sol) sous elle
// et recommence en haut quand elle l'atteint : il ne neige donc pas à l'intérieur des bâtiments.
import * as THREE from 'three';
import { glowTexture } from '../engine/geo.js';

// n : nombre de particules ; r : demi-largeur du volume (m) ; h : hauteur ; fall : chute (m/s) ; wind : vent (m/s)
const KINDS = {
  givre: { n: 700, r: 22, h: 16, fall: 1.9, wind: [1.1, 0.5], sway: 0.6, size: 0.14, color: 0xffffff, op: 0.85 },
  neon: { n: 420, r: 18, h: 16, fall: 17, wind: [1.2, 0.4], sway: 0, streak: 0.5, color: 0xa8b8ff, op: 0.3 },
  dunes: { n: 320, r: 22, h: 7, fall: 0.35, wind: [5.5, 1.8], sway: 0.5, size: 0.08, color: 0xe8c88a, op: 0.6 },
  canopee: { n: 220, r: 18, h: 9, fall: 0.22, wind: [0.35, 0.2], sway: 0.5, size: 0.09, color: 0xf4ffb0, op: 0.7 },
  port: { n: 180, r: 20, h: 8, fall: 0.15, wind: [1.6, 0.6], sway: 0.35, size: 0.07, color: 0xe6eef6, op: 0.5 },
};

export class Weather {
  /** density : 0 (aucune météo) à 1. */
  constructor(world, density = 1) {
    const K = (this.K = KINDS[world.def.id]);
    this.world = world; this.mesh = null; this.t = 0;
    const n = K ? Math.round(K.n * density) : 0;
    if (!n) return;
    this.n = n;
    this.p = new Float32Array(n * 3); this.floor = new Float32Array(n).fill(1e9); this.ph = new Float32Array(n); this.hid = new Uint8Array(n);
    for (let i = 0; i < n; i++) this.ph[i] = Math.random() * 6.283;
    this.per = K.streak ? 6 : 3;
    this.attr = new THREE.BufferAttribute(new Float32Array(n * this.per), 3);
    this.attr.setUsage(THREE.DynamicDrawUsage);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', this.attr);
    const common = { color: K.color, transparent: true, opacity: K.op, depthWrite: false };
    this.mesh = K.streak
      ? new THREE.LineSegments(g, new THREE.LineBasicMaterial(common))
      : new THREE.Points(g, new THREE.PointsMaterial({ ...common, size: K.size, map: glowTexture() }));
    this.mesh.frustumCulled = false;
    this.started = false;
  }

  _place(i, x, y, z) {
    const k = i * 3, p = this.p;
    p[k] = x; p[k + 1] = y; p[k + 2] = z;
    this.floor[i] = Math.max(this.world.groundAt(x, z, 500), this.world.water);
    this.hid[i] = y < this.floor[i] ? 1 : 0;
  }

  update(dt, cam) {
    if (!this.mesh) return;
    const { K, p, n, floor, ph, per } = this, a = this.attr.array, R = K.r, D = R * 2;
    const cx = cam.position.x, cy = cam.position.y, cz = cam.position.z, top = cy + K.h * 0.65, bot = cy - K.h * 0.35;
    if (!this.started) {
      this.started = true;
      for (let i = 0; i < n; i++) this._place(i, cx + (Math.random() - 0.5) * D, bot + Math.random() * K.h, cz + (Math.random() - 0.5) * D);
    }
    this.t += dt;
    for (let i = 0; i < n; i++) {
      const k = i * 3, s = K.sway ? Math.sin(this.t * 1.3 + ph[i]) * K.sway : 0;
      let x = p[k] + (K.wind[0] + s) * dt, y = p[k + 1] - K.fall * dt, z = p[k + 2] + (K.wind[1] + s * 0.6) * dt;
      // le volume suit la caméra : une particule sortie d'un côté revient de l'autre
      const wx = x - D * Math.round((x - cx) / D), wz = z - D * Math.round((z - cz) / D);
      const moved = wx !== x || wz !== z;
      if (y < bot || y > top + 1 || (y < floor[i] && !this.hid[i])) {
        // arrivée au sol, sur un toit ou en bas du volume : elle repart d'en haut, ailleurs
        this._place(i, cx + (Math.random() - 0.5) * D, y > top + 1 ? top - Math.random() * K.h : top - Math.random() * 1.5, cz + (Math.random() - 0.5) * D);
      } else if (moved) this._place(i, wx, y, wz);
      else { p[k] = x; p[k + 1] = y; p[k + 2] = z; }
      x = p[k]; y = p[k + 1]; z = p[k + 2];
      if (this.hid[i]) y = -999; // née sous un toit : elle reste cachée jusqu'à son prochain départ
      const j = i * per;
      a[j] = x; a[j + 1] = y; a[j + 2] = z;
      if (per === 6) { const q = K.streak / K.fall; a[j + 3] = x - K.wind[0] * q; a[j + 4] = y + K.streak; a[j + 5] = z - K.wind[1] * q; }
    }
    this.attr.needsUpdate = true;
  }

  dispose() { if (this.mesh) { this.mesh.geometry.dispose(); this.mesh.material.dispose(); } }
}
