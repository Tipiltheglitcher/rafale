// Modèles des volumes du décor : véhicules, barils, rayonnages, et habillage des bâtiments (cadres, volets, ferrures…).
// Purement visuel : les collisions restent les volumes simples du monde. `b.d` nomme le modèle posé sur un volume,
// `world.decos` liste les éléments sans volume propre. S = pièces toujours visibles, T = finitions masquées au loin.
import * as THREE from 'three';
import { Geo } from '../engine/geo.js';
import { shade } from '../world/mapgen.js';
import { mulberry32 } from '../core/util.js';

const H = Math.PI / 2, TAU = Math.PI * 2;
const PAINT = [0.28, 0.35, 0], GLASS = [0.06, 0.6, 0], RUB = [0.9, 0, 0], STEEL = [0.4, 0.6, 0], CHROME = [0.18, 0.85, 0], WOOD = [0.88, 0, 0], CLOTH = [0.95, 0, 0], STONE = [0.95, 0, 0], MATTE = [0.75, 0.1, 0], LIGHT = [0.2, 0, 0.8];

// ------------------------------------------------------------------ tampons : un modèle construit une fois, copié partout
const stamps = new Map();
const _m = new THREE.Matrix4(), _v = new THREE.Vector3();
function stamp(g, key, make, x, y, z, ry = 0) {
  let s = stamps.get(key);
  if (!s) { s = new Geo(); make(s); stamps.set(key, s); }
  _m.makeRotationY(ry);
  const { p, n, c, s: sf } = s;
  for (let i = 0; i < p.length; i += 3) {
    _v.set(p[i], p[i + 1], p[i + 2]).applyMatrix4(_m); g.p.push(_v.x + x, _v.y + y, _v.z + z);
    _v.set(n[i], n[i + 1], n[i + 2]).applyMatrix4(_m); g.n.push(_v.x, _v.y, _v.z);
    g.c.push(c[i], c[i + 1], c[i + 2]); g.s.push(sf[i], sf[i + 1], sf[i + 2]);
  }
}
const seedOf = (x, z) => (Math.round(x * 10) * 73856093) ^ (Math.round(z * 10) * 19349663);

// ------------------------------------------------------------------ véhicules (avant vers +Z, sol à y = 0)
function wheel(g, x, y, z, r, w, rim = 0xa8b0b8) {
  const s = Math.sign(x), o = [0, 0, -s * H];
  g.surf = RUB; g.lathe([[r * 0.6, -w / 2], [r * 0.93, -w / 2], [r, -w * 0.32], [r, w * 0.32], [r * 0.93, w / 2], [r * 0.64, w / 2]], x, y, z, 0x16171a, o, 18);
  g.surf = CHROME; g.lathe([[r * 0.64, w * 0.5], [r * 0.6, w * 0.36], [r * 0.2, w * 0.4], [r * 0.16, w * 0.5], [0, w * 0.5]], x, y, z, rim, o, 16);
  g.surf = MATTE; for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; g.box(0.012, r * 0.26, r * 0.16, x + s * w * 0.4, y + Math.cos(a) * r * 0.4, z + Math.sin(a) * r * 0.4, 0x1c1d20, [a, 0, 0]); }
}
const arch = (zc, r, y0) => { const P = []; for (let i = 0; i <= 7; i++) { const a = Math.PI * (i / 7); P.push([zc - Math.cos(a) * r, y0 + Math.sin(a) * r]); } return P; };

function carModel(g, c, suv) {
  // caisse avec passages de roue, capot plongeant
  g.surf = PAINT;
  g.prof([[-2.12, 0.34], [-1.78, 0.27], ...arch(-1.35, 0.4, 0.3), [-0.9, 0.24], [0.9, 0.24], ...arch(1.35, 0.4, 0.3), [1.8, 0.27], [2.1, 0.32], [2.15, 0.52], [2.08, 0.7], [1.1, 0.88], [0.9, 0.92], [-1.3, 0.92], [-2.02, 0.88], [-2.15, 0.76]], 1.82, 0, 0, 0, c, 0.045);
  g.prof([[-1.95, 0.66], [2.0, 0.6], [2.0, 0.64], [-1.95, 0.7]], 1.85, 0, 0, 0, shade(c, 1.12), 0.008);
  // habitacle : vitrage, pavillon et montants
  const rz = suv ? -1.95 : -1.42, rt = suv ? -1.75 : -0.98, zf = 1.02, zt = 0.36, y0 = 0.89, y1 = 1.42;
  g.surf = GLASS; g.loft([[y0, 0.83, (zf - rz) / 2, 0, (zf + rz) / 2, 7], [y1, 0.64, (zt - rt) / 2, 0, (zt + rt) / 2, 7]], 0x1a222c, 28);
  g.surf = PAINT; g.loft([[y1 - 0.025, 0.66, (zt - rt) / 2 + 0.03, 0, (zt + rt) / 2, 6], [y1 + 0.015, 0.65, (zt - rt) / 2 + 0.01, 0, (zt + rt) / 2, 6], [y1 + 0.04, 0.55, (zt - rt) / 2 - 0.1, 0, (zt + rt) / 2, 5]], c, 24);
  const bar = (a, b, r = 0.032) => { const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length(), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.cyl(r, r, l, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, c, [e.x, e.y, e.z], 6); };
  for (const s of [-1, 1]) {
    bar([s * 0.76, y0, zf - 0.07], [s * 0.6, y1, zt - 0.03]); bar([s * 0.745, y0, rz + 0.12], [s * 0.585, y1, rt + 0.08]); bar([s * 0.825, y0, -0.3], [s * 0.645, y1, -0.32]);
    g.surf = MATTE; for (const z of [0.78, -0.3, -1.1]) g.box(0.006, 0.5, 0.012, s * 0.912, 0.62, z, 0x0c0d10); g.box(0.02, 0.07, 2.0, s * 0.905, 0.3, 0, 0x16171a);
    g.surf = CHROME; for (const z of [-0.12, -0.95]) g.bbox(0.025, 0.028, 0.15, s * 0.918, 0.77, z, 0xb8c0c8);
    g.surf = PAINT; g.bbox(0.17, 0.11, 0.1, s * 0.93, 0.98, 0.72, c, null, 0.03); g.surf = GLASS; g.box(0.12, 0.08, 0.006, s * 0.935, 0.98, 0.668, 0x8a9ab0);
    g.surf = LIGHT; g.bbox(0.38, 0.11, 0.06, s * 0.64, 0.6, 2.095, 0xe8f0ff, [-0.15, s * 0.18, 0], 0.02); g.bbox(0.3, 0.09, 0.05, s * 0.7, 0.73, -2.125, 0xc01818, null, 0.015); g.surf = [0.3, 0, 0.3]; g.bbox(0.07, 0.09, 0.052, s * 0.5, 0.73, -2.124, 0xe8902a, null, 0.012);
    for (const z of [1.35, -1.35]) wheel(g, s * 0.8, 0.33, z, 0.33, 0.22);
  }
  g.surf = MATTE; g.bbox(0.84, 0.15, 0.05, 0, 0.55, 2.13, 0x101114); for (let i = 0; i < 3; i++) { g.surf = CHROME; g.box(0.8, 0.012, 0.055, 0, 0.51 + i * 0.04, 2.135, 0x9aa2aa); }
  g.surf = MATTE; g.bbox(1.72, 0.14, 0.12, 0, 0.36, 2.09, 0x22242a, null, 0.03); g.bbox(1.72, 0.16, 0.12, 0, 0.38, -2.09, 0x22242a, null, 0.03); g.box(1.5, 0.1, 3.4, 0, 0.27, 0, 0x101114);
  g.surf = [0.5, 0, 0]; g.box(0.46, 0.1, 0.012, 0, 0.4, 2.156, 0xe8e8e0); g.box(0.46, 0.1, 0.012, 0, 0.56, -2.158, 0xe8e8e0); g.surf = CHROME; g.tube(0.03, 0.03, 0.12, 0.5, 0.27, -2.12, 0x8a9098, 10);
  g.surf = MATTE; for (const s of [-1, 1]) g.box(0.5, 0.012, 0.016, s * 0.3, 0.935, 0.98, 0x101114, [0, s * 0.12, 0]); if (suv) for (const s of [-1, 1]) { g.surf = CHROME; g.bbox(0.035, 0.03, 1.7, s * 0.56, 1.47, -0.75, 0x6a7078); }
}

function truckModel(g, c) {
  g.surf = MATTE; g.box(0.95, 0.24, 10.1, 0, 0.78, -0.1, 0x1a1b1e); g.bbox(2.3, 0.3, 0.16, 0, 0.55, 5.4, 0x2a2c32, null, 0.04); g.bbox(2.2, 0.16, 0.12, 0, 0.55, -5.2, 0x2a2c32, null, 0.03);
  // cabine
  g.surf = PAINT; g.prof([[3.02, 0.62], [3.62, 0.62], ...arch(4.1, 0.6, 0.62), [4.8, 0.55], [5.38, 0.55], [5.42, 1.55], [5.18, 2.72], [5.02, 2.88], [3.1, 2.92], [3.02, 2.8]], 2.46, 0, 0, 0, c, 0.06); g.prof([[3.0, 2.9], [4.6, 2.9], [4.35, 3.3], [3.05, 3.62]], 2.2, 0, 0, 0, shade(c, 0.94), 0.05);
  g.surf = GLASS; g.box(2.12, 0.98, 0.02, 0, 2.1, 5.32, 0x1a222c, [-0.205, 0, 0]); for (const s of [-1, 1]) { g.prof([[3.75, 1.65], [5.1, 1.65], [4.92, 2.55], [3.75, 2.55]], 0.02, s * 1.232, 0, 0, 0x1a222c, 0.004); g.surf = MATTE; g.box(0.012, 2.0, 0.02, s * 1.233, 1.75, 3.65, 0x0c0d10); g.surf = GLASS; }
  g.surf = MATTE; g.bbox(1.5, 0.62, 0.05, 0, 1.12, 5.41, 0x14151a); g.surf = CHROME; for (let i = 0; i < 5; i++) g.bbox(1.44, 0.03, 0.06, 0, 0.9 + i * 0.11, 5.42, 0xa8b0b8);
  for (const s of [-1, 1]) {
    g.surf = LIGHT; g.bbox(0.34, 0.2, 0.06, s * 0.98, 0.98, 5.41, 0xe8f0ff, null, 0.03); g.bbox(0.2, 0.12, 0.05, s * 0.9, 0.98, -5.29 + 0.03, 0xc01818, null, 0.02); g.surf = MATTE; g.bbox(0.09, 0.5, 0.22, s * 1.42, 2.05, 5.1, 0x1c1d22, null, 0.03); g.box(0.24, 0.03, 0.03, s * 1.3, 2.25, 5.1, 0x1c1d22);
    g.surf = CHROME; g.cyl(0.29, 0.29, 1.2, s * 0.94, 0.72, 1.9, 0x9aa2aa, [H, 0, 0], 18); g.cyl(0.075, 0.075, 2.7, s * 1.08, 2.05, 2.82, 0xa8b0b8, null, 12); g.bbox(0.04, 0.04, 0.24, s * 1.25, 1.52, 3.95, 0xb8c0c8);
    g.surf = MATTE; for (const y of [0.45, 0.75]) g.bbox(0.3, 0.05, 0.42, s * 1.1, y, 3.3, 0x3a3e44); g.box(0.5, 0.45, 0.02, s * 0.95, 0.42, -4.95, 0x101114);
    wheel(g, s * 1.05, 0.48, 4.1, 0.48, 0.32); for (const z of [-2.6, -3.75]) { wheel(g, s * 1.05, 0.48, z, 0.48, 0.34); g.surf = RUB; g.cyl(0.47, 0.47, 0.28, s * 0.7, 0.48, z, 0x141518, [0, 0, H], 16); }
  }
  // caisse nervurée, portes arrière
  const w = 0xd8d4cc; g.surf = [0.45, 0.3, 0]; g.bbox(2.44, 2.62, 7.96, 0, 2.36, -1.4, w, null, 0.04); for (const s of [-1, 1]) { for (let i = 0; i < 17; i++) g.box(0.035, 2.36, 0.09, s * 1.235, 2.37, -5.1 + i * 0.46, shade(w, 0.93)); g.box(0.045, 0.1, 7.98, s * 1.235, 1.1, -1.4, 0x8a9098); g.box(0.045, 0.08, 7.98, s * 1.235, 3.63, -1.4, 0x8a9098); g.surf = PAINT; g.box(0.05, 0.34, 7.9, s * 1.236, 1.75, -1.4, c); g.surf = [0.45, 0.3, 0]; }
  g.surf = MATTE; g.box(0.015, 2.5, 0.02, 0, 2.36, -5.39, 0x3a3e44); g.surf = CHROME; for (const x of [-0.8, -0.35, 0.35, 0.8]) { g.cyl(0.022, 0.022, 2.5, x, 2.36, -5.42, 0x9aa2aa, null, 8); g.bbox(0.05, 0.05, 0.05, x, 1.8, -5.43, 0x6a7078); }
}

function busModel(g, c) {
  g.surf = PAINT; g.prof([[-5.45, 0.42], [-4.0, 0.36], ...arch(-3.4, 0.56, 0.4), [-2.7, 0.36], [2.7, 0.36], ...arch(3.4, 0.56, 0.4), [4.1, 0.36], [5.42, 0.42], [5.48, 1.3], [5.36, 2.86], [5.2, 3.02], [-5.3, 3.02], [-5.46, 2.86]], 2.62, 0, 0, 0, c, 0.09);
  g.surf = [0.4, 0.2, 0]; g.prof([[-4.9, 3.0], [-1.8, 3.0], [-1.9, 3.1], [-4.8, 3.1]], 1.7, 0, 0, 0, 0xd8dce0, 0.02);
  g.surf = GLASS; g.box(2.32, 1.42, 0.02, 0, 1.98, 5.445, 0x18202a, [-0.077, 0, 0]); g.box(2.1, 0.8, 0.02, 0, 2.2, -5.47, 0x18202a);
  for (const s of [-1, 1]) {
    g.surf = GLASS; g.box(0.02, 0.95, 9.7, s * 1.306, 2.02, -0.2, 0x18202a); g.surf = MATTE; for (let i = 0; i < 8; i++) g.box(0.03, 0.97, 0.07, s * 1.308, 2.02, -4.6 + i * 1.3, 0x101216);
    g.surf = PAINT; g.box(0.03, 0.13, 10.6, s * 1.306, 1.28, 0, 0xf2f2f2); g.surf = LIGHT; g.bbox(0.32, 0.18, 0.06, s * 0.98, 0.82, 5.46, 0xe8f0ff, null, 0.03); g.bbox(0.14, 0.4, 0.05, s * 1.12, 1.1, -5.46, 0xc01818, null, 0.03);
    g.surf = MATTE; g.bbox(0.1, 0.36, 0.2, s * 1.46, 2.3, 5.35, 0x16171a, null, 0.03); for (const z of [3.4, -3.4]) wheel(g, s * 1.14, 0.46, z, 0.46, 0.3);
  }
  g.surf = MATTE; for (const z of [4.45, -0.6]) { g.box(0.03, 2.05, 1.0, 1.31, 1.45, z, 0x14161a); g.surf = GLASS; for (const k of [-0.25, 0.25]) g.box(0.02, 1.8, 0.4, 1.325, 1.5, z + k, 0x222c38); g.surf = MATTE; }
  g.surf = LIGHT; g.box(1.6, 0.24, 0.03, 0, 2.82, 5.4, 0xffb040); g.surf = MATTE; g.bbox(2.4, 0.2, 0.1, 0, 0.5, 5.44, 0x22242a, null, 0.03); g.bbox(2.4, 0.2, 0.1, 0, 0.5, -5.44, 0x22242a, null, 0.03);
}

// ------------------------------------------------------------------ mobilier
const barrel = (g, c) => {
  g.surf = [0.42, 0.45, 0]; g.lathe([[0, 0.0], [0.34, 0], [0.36, 0.015], [0.35, 0.04], [0.345, 0.3], [0.362, 0.325], [0.345, 0.35], [0.345, 0.64], [0.362, 0.665], [0.345, 0.69], [0.35, 0.96], [0.36, 0.985], [0.345, 1], [0.33, 0.97], [0, 0.97]], 0, 0, 0, c, null, 20);
  g.surf = STEEL; g.cyl(0.04, 0.04, 0.025, 0.2, 0.985, 0, 0x9aa2aa, null, 10); g.cyl(0.022, 0.022, 0.02, -0.21, 0.98, 0.05, 0x9aa2aa, null, 8); g.surf = [0.5, 0, 0]; g.loft([[0.42, 0.353, 0.353], [0.58, 0.353, 0.353]], shade(c, 1.45), 20);
};
const jersey = (g, c) => {
  g.surf = STONE; const pts = [[-0.275, 0], [0.275, 0], [0.275, 0.12], [0.16, 0.38], [0.1, 1.02], [0.075, 1.05], [-0.075, 1.05], [-0.1, 1.02], [-0.16, 0.38], [-0.275, 0.12]]; g.prof(pts, 3.18, 0, 0, 0, c, 0.02);
  g.surf = MATTE; for (const s of [-1, 1]) for (const x of [-1, 1]) g.box(0.4, 0.09, 0.02, x * 0.95, 0.055, s * 0.272, 0x2a2a28); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) g.box(0.27, 0.13, 0.004, -1.3 + i * 0.52, 0.82, s * 0.124, i % 2 ? 0xd8d4c8 : 0xc0482a, [s * 0.094, 0, 0]);
  g.surf = STEEL; for (const x of [-0.8, 0.8]) g.torus(0.06, 0.012, x, 1.06, 0, 0x5a5e64, null, null, 10);
};
const bench = (g) => { g.surf = WOOD; for (let i = 0; i < 4; i++) g.bbox(2.2, 0.05, 0.13, 0, 0.46, -0.22 + i * 0.148, i % 2 ? 0x6a5236 : 0x5a4630, null, 0.012); g.surf = STEEL; for (const s of [-1, 1]) { g.bbox(0.07, 0.42, 0.52, s * 0.85, 0.21, 0, 0x2a2c32, null, 0.015); g.bbox(0.09, 0.05, 0.66, s * 0.85, 0.02, 0, 0x2a2c32); } };
const dumpster = (g, c) => {
  g.surf = PAINT; g.prof([[-0.52, 0.18], [0.52, 0.18], [0.62, 1.2], [-0.62, 1.12]], 2.1, 0, 0, 0, c, 0.02); for (let i = 0; i < 6; i++) for (const s of [-1, 1]) g.box(0.07, 0.9, 0.05, -0.88 + i * 0.35, 0.68, s * 0.585, shade(c, 0.85), [s * 0.09, 0, 0]);
  g.surf = RUB; for (const s of [-1, 1]) { g.bbox(1.06, 0.06, 1.3, s * 0.54, 1.25, 0, 0x1c1e22, [-0.065, 0, 0], 0.02); g.bbox(0.12, 0.12, 0.7, s * 1.1, 0.86, 0, 0x3a3e44); for (const z of [-0.42, 0.42]) g.cyl(0.09, 0.09, 0.07, s * 0.85, 0.09, z, 0x101114, [0, 0, H], 12); }
};

const BOX = {
  crate(S, T, b) {
    const { x0, x1, y0, y1, z0, z1 } = b, w = x1 - x0, h = y1 - y0, t = w * 0.1, e = 0.022, c = shade(b.c, 0.72), xc = (x0 + x1) / 2, yc = (y0 + y1) / 2, zc = (z0 + z1) / 2;
    T.surf = WOOD;
    for (const s of [-1, 1]) { // cadre et écharpe sur les quatre faces
      for (const k of [-1, 1]) { T.box(w + e * 2, t, e * 2, xc, yc + k * (h - t) / 2, zc + s * w / 2, c); T.box(e * 2, t, w, xc + s * w / 2, yc + k * (h - t) / 2, zc, c); T.box(t, h, e * 2.2, xc + k * (w - t) / 2, yc, zc + s * w / 2, c); T.box(e * 2.2, h, t, xc + s * w / 2, yc, zc + k * (w - t) / 2, c); }
      const L = Math.hypot(w - t * 2, h - t * 2), a = Math.atan2(h - t * 2, w - t * 2); T.box(L, t * 0.85, e * 1.4, xc, yc, zc + s * w / 2, shade(b.c, 0.85), [0, 0, s * a]); T.box(e * 1.4, t * 0.85, L, xc + s * w / 2, yc, zc, shade(b.c, 0.85), [s * a, 0, 0]);
    }
  },
  cont(S, T, b) {
    const { x0, x1, y0, y1, z0, z1 } = b, ax = x1 - x0 > z1 - z0, c = shade(b.c, 0.72), e = 0.035, h = y1 - y0, yc = (y0 + y1) / 2, xc = (x0 + x1) / 2, zc = (z0 + z1) / 2;
    T.surf = [0.6, 0.3, 0];
    for (const x of [x0, x1]) for (const z of [z0, z1]) { T.box(0.17, h, 0.17, x, yc, z, c); for (const y of [y0 + 0.07, y1 - 0.07]) T.box(0.24, 0.16, 0.24, x, y, z, shade(b.c, 0.5)); }
    for (const y of [y0 + 0.08, y1 - 0.06]) { for (const z of [z0, z1]) T.box(x1 - x0, 0.12, e * 2, xc, y, z, c); for (const x of [x0, x1]) T.box(e * 2, 0.12, z1 - z0, x, y, zc, c); }
    if (b.open) return;
    // portes d'un côté : joints, barres de verrouillage, poignées
    const P = (w, hh, d, u, y, k, col) => (ax ? T.box(d, hh, w, x1 + k, y, zc + u, col) : T.box(w, hh, d, xc + u, y, z1 + k, col));
    P(2.2, h - 0.3, 0.02, 0, yc, 0.01, shade(b.c, 0.9)); P(0.03, h - 0.3, 0.02, 0, yc, 0.025, 0x16181a);
    T.surf = STEEL; for (const u of [-0.82, -0.32, 0.32, 0.82]) { P(0.045, h - 0.2, 0.045, u, yc, 0.05, 0xa8b0b8); P(0.22, 0.05, 0.03, u + 0.1 * Math.sign(-u), y0 + 1.05, 0.08, 0x6a7078); for (const y of [y0 + 0.4, y1 - 0.4]) P(0.11, 0.07, 0.06, u, y, 0.045, 0x6a7078); }
    T.surf = [0.5, 0, 0]; P(0.5, 0.2, 0.01, 0.56, y1 - 0.75, 0.026, 0xe8e8e0); P(0.34, 0.24, 0.01, -0.56, y1 - 0.85, 0.026, 0xe0a020);
  },
  barrel(S, T, b) { stamp(S, 'barrel' + b.c, (g) => barrel(g, b.c), (b.x0 + b.x1) / 2, b.y0, (b.z0 + b.z1) / 2, seedOf(b.x0, b.z0) % 6); },
  jersey(S, T, b) { const ax = b.x1 - b.x0 > b.z1 - b.z0; stamp(S, 'jersey' + b.c, (g) => jersey(g, b.c), (b.x0 + b.x1) / 2, b.y0, (b.z0 + b.z1) / 2, ax ? 0 : H); },
  plate(S, T, b) { const ax = b.x1 - b.x0 > b.z1 - b.z0; stamp(T, 'plate' + b.c, (g) => { g.surf = STEEL; for (const y of [0.06, 0.55, 1.0]) g.box(3.26, 0.09, 0.6, 0, y, 0, shade(b.c, 0.65)); for (const x of [-1.5, 0, 1.5]) g.box(0.1, 1.06, 0.61, x, 0.53, 0, shade(b.c, 0.65)); for (const s of [-1, 1]) for (const x of [-1.2, 1.2]) g.box(0.12, 0.05, 0.9, x, 0.12, 0, 0x2a2c32); }, (b.x0 + b.x1) / 2, b.y0, (b.z0 + b.z1) / 2, ax ? 0 : H); },
  bench(S, T, b) { stamp(S, 'bench', bench, (b.x0 + b.x1) / 2, b.y0 + 0.2, (b.z0 + b.z1) / 2); },
  dumpster(S, T, b) { stamp(S, 'dump' + b.c, (g) => dumpster(g, b.c), (b.x0 + b.x1) / 2, b.y0 + 0.1, (b.z0 + b.z1) / 2); },
  logs(S, T, b) {
    const ax = b.x1 - b.x0 > b.z1 - b.z0, W = ax ? b.z1 - b.z0 : b.x1 - b.x0, L = ax ? b.x1 - b.x0 : b.z1 - b.z0, h = b.y1 - b.y0, r = 0.275, xc = (b.x0 + b.x1) / 2, zc = (b.z0 + b.z1) / 2, rows = Math.max(1, Math.round(h / 0.5)), rng = mulberry32(seedOf(xc, zc)); S.surf = WOOD;
    for (let j = 0; j < rows; j++) { const n = Math.max(1, Math.floor(W / (r * 2))) - (j & 1); for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * r * 2, y = b.y0 + r + j * (h - r * 2) / Math.max(1, rows - 1), l = L - rng() * 0.3, k = 0.85 + rng() * 0.3, x = ax ? xc : xc + u, z = ax ? zc + u : zc, rot = ax ? [0, 0, H] : [H, 0, 0]; S.cyl(r, r, l, x, y, z, shade(0x6a4a2e, k), rot, 10); S.cyl(r * 0.86, r * 0.86, l + 0.02, x, y, z, shade(0xc49a64, k), rot, 10); S.cyl(r * 0.4, r * 0.4, l + 0.03, x, y, z, shade(0xa87c48, k), rot, 8); } }
  },
  rack(S, T, b) {
    const ax = b.x1 - b.x0 > b.z1 - b.z0, L = ax ? b.x1 - b.x0 : b.z1 - b.z0, D = ax ? b.z1 - b.z0 : b.x1 - b.x0, h = b.y1 - b.y0, xc = (b.x0 + b.x1) / 2, zc = (b.z0 + b.z1) / 2, rng = mulberry32(seedOf(xc, zc)), n = Math.max(1, Math.round(L / 2.4)), bay = L / n;
    const P = (l, hh, d, u, y, v, col) => (ax ? S.box(l, hh, d, xc + u, b.y0 + y, zc + v, col) : S.box(d, hh, l, xc + v, b.y0 + y, zc + u, col));
    S.surf = STEEL; for (let i = 0; i <= n; i++) for (const s of [-1, 1]) P(0.09, h, 0.09, -L / 2 + i * bay * 0.995 + 0.04, h / 2, s * (D / 2 - 0.045), 0x2f5a8a);
    for (let k = 0; k < 3; k++) { const y = 0.12 + k * 1.12; S.surf = STEEL; for (const s of [-1, 1]) P(L, 0.11, 0.05, 0, y, s * (D / 2 - 0.03), 0xd96a1e); S.surf = WOOD; P(L - 0.05, 0.04, D - 0.1, 0, y + 0.06, 0, 0x8a7048);
      for (let i = 0; i < n; i++) { let u = -L / 2 + i * bay + 0.12; const end = u + bay - 0.24; while (end - u > 0.45) { const w = Math.min(end - u, 0.55 + rng() * 0.75), hh = 0.66 + rng() * 0.3, q = rng(); S.surf = WOOD; P(w - 0.04, hh, D - 0.16 - rng() * 0.1, u + w / 2, y + 0.08 + hh / 2, 0, q < 0.6 ? shade(0xb08a58, 0.85 + rng() * 0.3) : q < 0.8 ? 0x5a6a4a : 0x3a5a7a); if (q < 0.6) { P(0.07, hh + 0.004, D - 0.14, u + w / 2, y + 0.08 + hh / 2, 0, 0xd8c49a); } u += w; } } }
  },
  mesa(S, T, b) {
    // strates en saillie et éboulis : la falaise n'est plus un pavé lisse
    const rng = mulberry32(seedOf(b.x0, b.z0)), w = b.x1 - b.x0, d = b.z1 - b.z0, xc = (b.x0 + b.x1) / 2, zc = (b.z0 + b.z1) / 2, h = b.y1 - b.y0; S.surf = STONE;
    for (let i = 0, y = b.y0 + 3.6; y < b.y1 - 0.5; i++, y += 0.9 + rng() * 0.9) S.box(w + 0.16 + rng() * 0.24, 0.24 + rng() * 0.3, d + 0.16 + rng() * 0.24, xc, y, zc, shade(b.c, 0.78 + rng() * 0.34));
    const per = (w + d) * 2, n = Math.round(per / 1.5); for (let i = 0; i < n; i++) { let u = rng() * per, x, z; if (u < w) { x = b.x0 + u; z = b.z0; } else if ((u -= w) < d) { x = b.x1; z = b.z0 + u; } else if ((u -= d) < w) { x = b.x0 + u; z = b.z1; } else { x = b.x0; z = b.z0 + u - w; } const low = rng() < 0.45, r = low ? 0.4 + rng() * 0.5 : 0.35 + rng() * 0.45; S.blob(r, x, low ? b.y0 + 4 + rng() * 0.2 : b.y0 + 4 + rng() * (h - 4.7), z, shade(b.c, 0.8 + rng() * 0.3), [1, 0.8 + rng() * 0.5, 1], 1 + (i % 6), 1, 0.4, true); }
  },
};

/** Habillage automatique des cylindres : colonnes de pierre (base et chapiteau), cuves (échelle, cerclages). */
function autoCyl(S, T, b) {
  const r = b.cyl, h = b.y1 - b.y0, x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2;
  if (b.k === 'rock' && r < 1 && h > 1.6 && !b.nc) {
    const buried = h > 2.9 && r !== 0.3 ? 1 : 0, y = b.y0 + buried; S.surf = STONE;
    S.box(r * 2.5, 0.2, r * 2.5, x, y + 0.08, z, shade(b.c, 0.9)); S.cyl(r * 1.08, r * 1.2, 0.16, x, y + 0.26, z, b.c, null, 14); S.cyl(r * 1.2, r * 1.04, 0.2, x, b.y1 - 0.24, z, b.c, null, 14); S.box(r * 2.5, 0.16, r * 2.5, x, b.y1 - 0.07, z, shade(b.c, 0.94));
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; T.surf = STONE; T.box(r * 0.2, b.y1 - y - 0.7, r * 0.2, x + Math.cos(a) * r * 0.97, (y + b.y1) / 2, z + Math.sin(a) * r * 0.97, shade(b.c, 1.05), [0, -a, 0]); }
  } else if (b.k === 'smooth' && r > 1.8 && h > 3 && !b.nc) {
    T.surf = STEEL; for (let y = b.y0 + h * 0.3; y < b.y1; y += h * 0.23) T.torus(r * 1.004, 0.05, x, y, z, shade(b.c, 0.78), [H, 0, 0], null, 40); S.surf = STEEL; S.torus(r, 0.09, x, b.y1, z, shade(b.c, 0.7), [H, 0, 0], null, 36);
    for (const s of [-1, 1]) T.box(0.05, h, 0.05, x + s * 0.24, b.y0 + h / 2, z + r + 0.14, 0xd9a520); for (let y = b.y0 + 0.3; y < b.y1; y += 0.34) T.box(0.46, 0.035, 0.035, x, y, z + r + 0.14, 0xd9a520); T.surf = STEEL; T.cyl(0.35, 0.35, 0.16, x + r * 0.45, b.y1 + 0.06, z, 0x6a7078, null, 14);
  }
}

// ------------------------------------------------------------------ éléments sans volume propre
const DECO = {
  car(S, T, o) { const suv = seedOf(o.x, o.z) & 1; stamp(S, `car${o.c}|${suv}`, (g) => carModel(g, o.c, suv), o.x, o.y, o.z, o.ax ? H : 0); },
  truck(S, T, o) { stamp(S, 'truck' + o.c, (g) => truckModel(g, o.c), o.x, o.y, o.z, o.ax ? H : 0); },
  bus(S, T, o) { stamp(S, 'bus' + o.c, (g) => busModel(g, o.c), o.x, o.y, o.z, o.ax ? H : 0); },
  /** Ouverture d'un mur : cadre, appui, volets ou lampe. out = côté extérieur (-1 / 1). */
  open(S, T, o) {
    const { f0, f1, c, w, y0, y1, out, st } = o, m = (f0 + f1) / 2, d = f1 - f0 + 0.08, fr = st.tr ?? 0x4a4e56, ex = out > 0 ? f1 : f0, door = y0 <= o.base + 0.01, t = door ? 0.1 : 0.07;
    const P = (l, h, dd, u, y, v, col) => (o.ax === 'x' ? T.box(l, h, dd, c + u, y, v, col) : T.box(dd, h, l, v, y, c + u, col));
    T.surf = st.trm ? STEEL : WOOD;
    for (const s of [-1, 1]) P(t, y1 - y0, d, s * (w / 2 - t / 2), (y0 + y1) / 2, m, fr); P(w, t, d, 0, y1 - t / 2, m, fr); P(w + 0.24, 0.11, 0.1, 0, y1 + 0.05, ex + out * 0.04, shade(fr, 0.85));
    if (door) { P(w + 0.1, 0.05, 0.36, 0, y0 + 0.012, ex + out * 0.16, shade(fr, 0.7)); T.surf = MATTE; P(0.3, 0.1, 0.16, 0, y1 + 0.24, ex + out * 0.1, 0x2a2c32); T.surf = LIGHT; P(0.22, 0.03, 0.1, 0, y1 + 0.18, ex + out * 0.11, 0xffe2b0); return; }
    P(w + 0.2, 0.07, 0.2, 0, y0 - 0.02, ex + out * 0.07, shade(fr, 1.15));
    if (st.sh) { T.surf = WOOD; for (const s of [-1, 1]) { const u = s * (w / 2 + 0.33), k = st.sh; P(0.6, y1 - y0, 0.05, u, (y0 + y1) / 2, ex + out * 0.03, k); for (const y of [0.12, 0.5, 0.88]) P(0.62, 0.07, 0.08, u, y0 + (y1 - y0) * y, ex + out * 0.035, shade(k, 0.72)); } }
    else if (st.ac && (Math.abs(seedOf(c, f0)) % 5) === 0) { T.surf = [0.6, 0.2, 0]; P(0.8, 0.52, 0.34, 0, y0 - 0.38, ex + out * 0.18, 0xb8bcc0); P(0.44, 0.4, 0.02, -0.12, y0 - 0.38, ex + out * 0.36, 0x2a2c32); for (let i = 0; i < 4; i++) P(0.44, 0.02, 0.03, -0.12, y0 - 0.53 + i * 0.1, ex + out * 0.365, 0x8a8e94); }
  },
  /** Angles, corniche, gouttière et cheminée d'un bâtiment. */
  house(S, T, o) {
    const { x0, x1, z0, z1, g, top, st, wc, roof } = o, fr = st.tr ?? 0x4a4e56, ov = roof ? 0 : st.ov ?? 0.35;
    T.surf = st.wk === 'wood' ? WOOD : STONE;
    for (const x of [x0, x1]) for (const z of [z0, z1]) {
      if (st.wk === 'brick' || st.wk === 'rock') for (let y = g + 0.2, i = 0; y < top - 0.4; y += 0.36, i++) T.box(i & 1 ? 0.6 : 0.4, 0.33, i & 1 ? 0.4 : 0.6, x - Math.sign(x - (x0 + x1) / 2) * (i & 1 ? 0.26 : 0.16), y + 0.17, z - Math.sign(z - (z0 + z1) / 2) * (i & 1 ? 0.16 : 0.26), shade(st.wk === 'brick' ? 0xb8a890 : wc, 0.92 + (i % 3) * 0.05));
      else if (st.ov !== 0) T.box(0.22, top - g - 0.2, 0.22, x, (top + g) / 2, z, st.wk === 'wood' ? shade(wc, 0.7) : fr);
    }
    if (st.ov === 0) { // adobe : poutres apparentes
      T.surf = WOOD; const W = x1 - x0; for (let x = x0 + 0.7; x < x1 - 0.4; x += 1.1) for (const [z, s] of [[z0, -1], [z1, 1]]) if (!(roof && s > 0)) T.cyl(0.08, 0.08, 0.5, x, top - 0.36, z + s * 0.2, 0x6a4a2e, [H, 0, 0], 7);
      if (W > 0 && !roof) { S.surf = STONE; }
      return;
    }
    if (!roof) { T.surf = MATTE; for (const [z, s] of [[z0 - ov, -1], [z1 + ov, 1]]) T.box(x1 - x0 + ov * 2 + 0.1, 0.2, 0.08, (x0 + x1) / 2, top - 0.12, z + s * 0.03, fr); for (const [x, s] of [[x0 - ov, -1], [x1 + ov, 1]]) T.box(0.08, 0.2, z1 - z0 + ov * 2 + 0.1, x + s * 0.03, top - 0.12, (z0 + z1) / 2, fr); }
    T.surf = STEEL; if (st.wk !== 'rock') { T.cyl(0.045, 0.045, top - g - 0.3, x1 + 0.09, (top + g) / 2 - 0.1, z0 + 0.35, shade(fr, 0.85), null, 7); for (let y = g + 0.8; y < top; y += 1.4) T.box(0.14, 0.04, 0.13, x1 + 0.06, y, z0 + 0.35, shade(fr, 0.7)); }
    if (st.gable && !roof) { const alongX = x1 - x0 >= z1 - z0, h = Math.min(x1 - x0, z1 - z0) * 0.32; S.surf = WOOD; const L = (alongX ? x1 - x0 : z1 - z0) + 1.1, xc = (x0 + x1) / 2, zc = (z0 + z1) / 2, half = (alongX ? z1 - z0 : x1 - x0) / 2 + 0.5, sl = Math.hypot(half, h), an = Math.atan2(h, half);
      if (alongX) S.box(L, 0.12, 0.26, xc, top + h, zc, shade(wc, 0.7)); else S.box(0.26, 0.12, L, xc, top + h, zc, shade(wc, 0.7));
      for (const e of [-1, 1]) for (const s of [-1, 1]) if (alongX) S.box(0.1, 0.2, sl + 0.1, xc + e * (L / 2 - 0.02), top + h / 2, zc + s * half / 2, shade(wc, 0.7), [s * an, 0, 0]); else S.box(sl + 0.1, 0.2, 0.1, xc + s * half / 2, top + h / 2, zc + e * (L / 2 - 0.02), shade(wc, 0.7), [0, 0, -s * an]);
      if (st.chim) { S.surf = STONE; const cx = xc + (alongX ? (x1 - x0) * 0.27 : 0.9), cz = zc + (alongX ? 0.9 : (z1 - z0) * 0.27); S.box(0.7, h + 0.9, 0.7, cx, top + (h + 0.9) / 2, cz, 0x7a746c); S.box(0.86, 0.14, 0.86, cx, top + h + 0.9, cz, 0x5a554e); S.surf = STEEL; S.cyl(0.14, 0.16, 0.3, cx, top + h + 1.1, cz, 0x2a2c30, null, 8); } }
  },
  /** Nervures et portail d'entrepôt. */
  shed(S, T, o) {
    const { x0, x1, z0, z1, y0, y1, alongX, c } = o, k = shade(c, 0.7); T.surf = STEEL;
    for (const s of [0, 1]) { if (alongX) for (let x = x0 + 0.5; x < x1; x += 7) T.box(0.24, y1 - y0, 0.14, x, (y0 + y1) / 2, s ? z1 + 0.05 : z0 - 0.05, k); else for (let z = z0 + 0.9; z < z1; z += 7) T.box(0.14, y1 - y0, 0.24, s ? x1 + 0.05 : x0 - 0.05, (y0 + y1) / 2, z, k); }
    const mid = Math.floor(((alongX ? z0 + 0.4 : x0) + (alongX ? z1 - 0.4 : x1)) / 2) + 0.5, P = (w, h, d, u, y, v, col) => (alongX ? S.box(d, h, w, v, y, u, col) : S.box(w, h, d, u, y, v, col));
    for (const [v, s] of alongX ? [[x0, -1], [x1, 1]] : [[z0, -1], [z1, 1]]) {
      S.surf = STEEL; for (const e of [-1, 1]) for (let i = 0; i < 8; i++) P(0.24, 0.575, 0.6, mid + e * 3.5, y0 + 0.2875 + i * 0.575, v - s * 0.16, i % 2 ? 0x1c1d20 : 0xd9a520); P(7.3, 0.28, 0.6, mid, y0 + 4.68, v - s * 0.16, 0x3a3e46); // montants rayés
      S.surf = [0.5, 0.4, 0]; P(7.1, 0.55, 0.42, mid, y0 + 5.05, v + s * 0.2, 0x8a9098); S.surf = LIGHT; P(0.5, 0.08, 0.2, mid, y0 + 5.5, v + s * 0.3, 0xffe2b0);
    }
    T.surf = STEEL; for (const s of [-1, 1]) { if (alongX) T.box(x1 - x0 + 1.1, 0.18, 0.16, (x0 + x1) / 2, y1 + 0.02, (s < 0 ? z0 - 0.55 : z1 + 0.55), 0x3a3e46); else T.box(0.16, 0.18, z1 - z0 + 1.1, (s < 0 ? x0 - 0.55 : x1 + 0.55), y1 + 0.02, (z0 + z1) / 2, 0x3a3e46); }
  },
  /** Croisillons entre quatre poteaux : miradors, grues, derrick. */
  brace(S, T, o) {
    const { x, z, hx, hz, y0, y1, n, c, r = 0.06, skip } = o, h = (y1 - y0) / n; S.surf = STEEL;
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) for (const k of [-1, 1]) { const y = y0 + h * (i + 0.5); S.box(Math.hypot(hx * 2, h), r, r, x, y, z + s * hz, c, [0, 0, k * Math.atan2(h, hx * 2)]); if (skip !== s) S.box(r, r, Math.hypot(hz * 2, h), x + s * hx, y, z, c, [k * Math.atan2(h, hz * 2), 0, 0]); }
  },
  /** Portique de quai : rails, cabine vitrée, échelle, poulies. */
  crane(S, T, o) {
    const { x } = o, c = 0xd9a520; S.surf = STEEL; DECO.brace(S, T, { x, z: 138, hx: 5, hz: 4, y0: 14, y1: 26, n: 1, c: 0xb88a1a, r: 0.22 });
    for (const s of [-1, 1]) { S.box(0.09, 0.09, 78, x + s * 1.15, 31.3, 149, 0xd9a520); S.box(0.06, 0.06, 78, x + s * 1.15, 30.8, 149, 0xd9a520); for (let z = 111; z < 188; z += 2.6) T.box(0.06, 1.0, 0.06, x + s * 1.15, 30.8, z, c); S.box(0.28, 0.4, 77, x + s * 0.7, 28.1, 149, shade(c, 0.7)); for (const sz of [-4, 4]) { S.surf = RUB; for (const k of [-1, 1]) S.cyl(0.5, 0.5, 0.4, x + s * 5, 2.6, 138 + sz + k * 0.95, 0x1c1d20, [0, 0, H], 14); S.surf = STEEL; } }
    for (const [z, y] of [[111, 28.5], [187, 28.5]]) S.box(0.12, 0.12, Math.hypot(z - 138, 9), x, y + 6, (z + 138) / 2, 0x3a3e46, [Math.sign(z - 138) * Math.atan2(9, Math.abs(z - 138)), 0, 0]); S.box(0.7, 10, 0.7, x, 35, 138, shade(c, 0.85));
    S.surf = GLASS; S.box(3.44, 1.6, 4.1, x, 24.9, 149, 0x5a7a90); S.surf = STEEL; for (const s of [-1, 1]) for (const sz of [-1, 1]) S.box(0.16, 3.3, 0.16, x + s * 1.7, 24.65, 149 + sz * 2, 0x2a3340); S.box(1.8, 0.5, 2.6, x, 27.9, 178, 0x2a3340); for (const s of [-1, 1]) for (const sz of [-3, 3]) S.box(0.05, 15.4, 0.05, x + s * 0.7, 20.3, 178 + sz * 0.4, 0x1a1a1a, [sz * 0.012, 0, 0]); S.box(2.5, 0.3, 6.4, x, 12.75, 178, c);
  },
  /** Cargo : hublots, vitrages, bandes, bossoirs. */
  ship(S, T) {
    S.surf = PAINT; for (const z of [156.97, 173.03]) { S.box(92, 0.5, 0.06, 26, 3.4, z, 0xf2f2f2); S.box(92, 0.5, 0.06, 26, 0.4, z, 0x1c1e24); } T.surf = STEEL; for (let i = 0; i < 20; i++) for (const z of [156.95, 173.05]) { const x = -16 + i * 4.5; T.cyl(0.26, 0.26, 0.05, x, 2.5, z, 0x9aa2aa, [H, 0, 0], 12); T.cyl(0.19, 0.19, 0.08, x, 2.5, z, 0x10161e, [H, 0, 0], 12); }
    S.surf = GLASS; for (const [x, w] of [[53.98, 0.05]]) for (const y of [7, 9]) for (let i = 0; i < 5; i++) S.box(w, 0.8, 1.2, x, y, 160.8 + i * 2.1, 0x1a2430); for (let i = 0; i < 6; i++) for (const y of [7, 9, 11.4]) for (const z of [158.98, 171.02]) S.box(1.1, 0.8, 0.05, 55.8 + i * 2.1, y, y > 11 ? (z < 165 ? 159.98 : 170.02) : z, 0x1a2430);
    S.surf = [0.4, 0.1, 0]; for (const z of [157.9, 172.1]) { S.loft([[0, 0.45, 1.8, 0, 0, 2.4], [0.5, 0.75, 2.4, 0, 0, 2.4], [0.7, 0.76, 2.4, 0, 0, 2.4], [1.15, 0.5, 1.8, 0, 0, 2.2]], 0xe8641e, 16, 61, 13.2, z, [0, H, 0]); S.surf = STEEL; for (const x of [59.4, 62.6]) S.box(0.14, 2.4, 0.14, x, 14.2, z, 0xe8e6e0); S.surf = [0.4, 0.1, 0]; }
    S.surf = STEEL; S.cyl(0.12, 0.2, 6, 58, 19.5, 165, 0xe8e6e0, null, 10); S.box(0.12, 0.3, 3.2, 58, 21.4, 165, 0xe8e6e0); S.cyl(1.64, 1.64, 0.7, 61, 19.4, 165, 0xb8322a, null, 24);
  },
  /** Épave d'avion : hublots, bandes, hélice, nez. */
  plane(S, T, { x, y, z }) {
    S.surf = GLASS; for (const [x0, n, zz] of [[x - 15, 9, z], [x + 5, 7, z + 3.5]]) for (let i = 0; i < n; i++) for (const s of [-1, 1]) S.cyl(0.24, 0.24, 0.04, x0 + i * 1.42, y + 2.5, zz + s * 2.32, 0x1a2430, [H, 0, 0], 12); S.surf = PAINT; for (const [a, b, zz] of [[x - 16, x - 2, z], [x + 4, x + 15, z + 3.5]]) for (const s of [-1, 1]) S.box(b - a, 0.35, 0.04, (a + b) / 2, y + 1.6, zz + s * 2.31, 0xd96a2a);
    S.surf = STEEL; for (const [a, b, zz] of [[x - 16, x - 2, z], [x + 4, x + 15, z + 3.5]]) for (let q = a; q <= b; q += (b - a) / 6) for (const s of [-1, 1]) T.box(0.06, 3.9, 0.05, q, y + 2, zz + s * 2.31, 0x9aa2aa); S.cyl(0.35, 1.2, 0.8, x - 9, y + 2.4, z - 7, 0x3a3e44, null, 16); for (let i = 0; i < 4; i++) S.box(2.4, 0.06, 0.28, x - 9 + Math.cos(i * H + 0.4) * 1.2, y + 2.6, z - 7 + Math.sin(i * H + 0.4) * 1.2, i ? 0x22252a : 0x6a6e74, [0.4, -(i * H + 0.4), i === 1 ? 0.35 : 0]);
  },
  tent(S, T, { x, z, g, ax, c }) {
    stamp(T, 'tent' + c, (G) => {
      G.surf = WOOD; for (const s of [-1, 1]) G.cyl(0.05, 0.05, 3.1, s * 2.55, 1.5, 0, 0x6a5234, null, 7); G.cyl(0.045, 0.045, 5.5, 0, 3.0, 0, 0x6a5234, [0, 0, H], 7);
      G.surf = CLOTH; for (const s of [-1, 1]) { G.box(5.5, 0.16, 0.05, 0, 1.46, s * 2.22, shade(c, 0.7)); for (const e of [-1, 0, 1]) { G.box(0.025, 0.025, 2.0, e * 2.5, 0.75, s * 2.95, 0xd8d0b8, [s * 0.82, 0, 0]); G.surf = STEEL; G.box(0.05, 0.3, 0.05, e * 2.5, 0.08, s * 3.63, 0x6a7078, [s * -0.3, 0, 0]); G.surf = CLOTH; } }
      G.surf = CLOTH; for (let i = -1; i <= 1; i++) G.box(1.5, 0.12, 0.62, i * 1.6, 0.06, -1.1, [0x5a6a4a, 0x7a5a3a, 0x4a5a6a][i + 1]); for (let i = -1; i <= 1; i++) G.cyl(0.13, 0.13, 0.6, i * 1.6 - 0.62, 0.2, -1.1, 0xd8cdb0, [H, 0, 0], 8);
    }, x, g, z, ax ? 0 : -H);
  },
  stall(S, T, { x, z, g, c }) {
    stamp(S, 'stall' + c, (G) => {
      G.surf = CLOTH; for (let i = 0; i < 9; i++) { const k = i % 2 ? 0xf0e8d8 : c, u = -1.6 + i * 0.4; G.box(0.4, 0.05, 3.1, u, 2.645, 0, k); for (const s of [-1, 1]) G.prof([[s * 1.52, 2.66], [s * 1.56, 2.66], [s * 1.56, 2.36], [s * 1.52, 2.36]], 0.4, u, 0, 0, k, 0.004); }
      G.surf = WOOD; for (const s of [-1, 1]) { G.box(3.1, 0.09, 0.09, 0, 2.44, s * 1.2, 0x5a4428); G.box(0.09, 0.09, 2.5, s * 1.5, 2.44, 0, 0x5a4428); } G.bbox(3.16, 0.07, 0.86, 0, 1.02, -0.9, 0x9a7a4c, null, 0.015); for (let i = 0; i < 7; i++) G.box(0.4, 0.9, 0.03, -1.29 + i * 0.43, 0.5, -0.54, shade(0x8a6a40, 0.85 + (i % 3) * 0.1));
      const F = [0xd9641e, 0x5a9a34, 0xc02a2a, 0xe0b82a]; for (let i = 0; i < 4; i++) { const u = -1.12 + i * 0.75; G.surf = WOOD; for (const s of [-1, 1]) { G.box(0.64, 0.15, 0.03, u, 1.13, -0.9 + s * 0.28, 0x7a5c36); G.box(0.03, 0.15, 0.56, u + s * 0.31, 1.13, -0.9, 0x7a5c36); } G.surf = [0.5, 0, 0]; for (let k = 0; k < 12; k++) G.sph(0.082, u - 0.21 + (k % 4) * 0.14, 1.12 + ((k * 5) % 3) * 0.022, -1.07 + ((k / 4) | 0) * 0.165, shade(F[i], 0.88 + (k % 3) * 0.1), null, 7); }
    }, x, g, z);
  },
};

/** Volume habillé isolé (décor des menus) : centre (x, z), base y, rotation ry. */
export function stampBox(g, type, w, h, d, c, x, y, z, ry, solid = true) {
  stamp(g, `menu${type}|${w}|${h}|${d}|${c}`, (s) => { const b = { x0: -w / 2, x1: w / 2, y0: 0, y1: h, z0: -d / 2, z1: d / 2, c, d: type }; s.surf = [0.7, 0.1, 0]; if (solid) s.box(w, h, d, 0, h / 2, 0, c); if (type === 'cont') for (let i = 0; i < 40; i++) for (const k of [-1, 1]) s.box(w / 80, h - 0.2, 0.07, -w / 2 + (i + 0.5) * w / 40, h / 2, k * d / 2, shade(c, 0.9)); BOX[type](s, s, b); }, x, y, z, ry);
}

/** Remplit les géométries de décor d'une tuile. pick(x, z) renvoie { S, T }. */
export function buildDecos(world, pick) {
  for (const b of world.boxes) {
    if (b.nr || (!b.d && !b.cyl)) continue;
    const { S, T } = pick((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2);
    if (b.d) { if (BOX[b.d]) BOX[b.d](S, T, b); } else autoCyl(S, T, b);
  }
  for (const o of world.decos || []) { const { S, T } = pick(o.x ?? (o.x0 + o.x1) / 2, o.z ?? (o.z0 + o.z1) / 2); DECO[o.t](S, T, o); }
}
