// Décors instanciés (végétation, rochers, mobilier de rue) : chaque modèle existe en version proche et allégée.
import { Geo, surfMaterial } from '../engine/geo.js';
import * as THREE from 'three';
import { mulberry32 } from '../core/util.js';

const BARK = [0.95, 0, 0], LEAF = [0.8, 0, 0], STONE = [0.93, 0, 0], SNOW = [0.6, 0, 0], STEEL = [0.45, 0.6, 0];
const TAU = Math.PI * 2;

/** Sapin : tronc évasé et étages de branches tombantes, avec neige en option. */
function conifer(g, bark, green, snow) {
  const r = mulberry32(7), rows = g.low ? 4 : 7, n = g.low ? 6 : 11;
  g.surf = BARK; g.loft([[0, 0.34, 0.32], [0.35, 0.21, 0.21], [2.2, 0.17, 0.17], [6.2, 0.04, 0.04]], bark, 8);
  for (let k = 0; k < rows; k++) {
    const t = k / (rows - 1), y = 1.35 + t * 4.55, R = 2.05 * (1 - t) ** 0.85 + 0.3, h = (g.low ? 1.9 : 1.35) * (1 - t * 0.35), P = [];
    for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * TAU + k * 0.7, q = i % 2 ? 0.66 : 0.92 + r() * 0.16; P.push([Math.cos(a) * R * q, y - (i % 2 ? 0 : 0.3 * (1 - t * 0.4)) + r() * 0.08, Math.sin(a) * R * q]); }
    const top = [0, y + h, 0], lo = [0, y + 0.18, 0], c = green[k % green.length];
    for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; g.surf = LEAF; g.quad(b, a, top, top, c); g.quad(a, b, lo, lo, 0x16301c); }
    if (snow) { g.surf = SNOW; for (let i = 0; i < P.length; i++) { const f = (p, m) => [p[0] * m, p[1] + (top[1] - p[1]) * (1 - m) + 0.05, p[2] * m], j = (i + 1) % P.length, ma = i % 2 ? 0.55 : 0.84, mb = j % 2 ? 0.55 : 0.84; g.quad(f(P[j], mb), f(P[i], ma), [0, top[1] + 0.05, 0], [0, top[1] + 0.05, 0], 0xf2f6fa); } }
  }
}

/** Branche d'un point à un autre. */
function limb(g, a, b, r0, r1, c, seg = 6) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length();
  const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  g.cyl(r1, r0, l, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, c, [e.x, e.y, e.z], seg);
}

/** Rocher à facettes : un bloc principal et des éclats, puis une calotte (neige ou mousse). */
function boulder(g, c, cap, capSurf) {
  g.surf = STONE;
  g.blob(0.84, 0, 0.36, 0, c[0], [1.02, 0.74, 0.88], 3, 2, 0.34, true); g.blob(0.5, 0.56, 0.2, 0.3, c[1], [1, 0.76, 1.05], 8, 1, 0.4, true, [0.3, 1, 0]); g.blob(0.42, -0.54, 0.16, -0.32, c[2], [1.1, 0.75, 0.9], 5, 1, 0.4, true, [0, 2, 0.3]);
  if (!g.low) { g.blob(0.17, 0.2, 0.06, 0.82, c[1], null, 11, 1, 0.5, true); g.blob(0.13, -0.75, 0.05, 0.34, c[0], null, 12, 1, 0.5, true); }
  if (cap) { g.surf = capSurf; g.blob(0.68, -0.02, 0.62, 0, cap, [1.02, 0.56, 0.88], 4, 2, 0.2); if (!g.low) g.blob(0.32, 0.55, 0.42, 0.28, cap, [1.1, 0.5, 1], 6, 1, 0.2); }
}

export const PROPS = {
  pine(g) { conifer(g, 0x5a4028, [0x24502e, 0x2c5a36, 0x28562f], false); },
  snowpine(g) { conifer(g, 0x4a3626, [0x244a30, 0x2a5238], true); },
  oak(g) {
    g.surf = BARK; g.loft([[-0.1, 0.52, 0.46], [0.2, 0.33, 0.31], [0.9, 0.24, 0.24, 0.04], [2.2, 0.2, 0.2, 0.06, 0.03], [3.2, 0.15, 0.15, 0, 0]], 0x5a4028, 9);
    for (const [a, b, r] of [[[0.05, 2.0, 0], [1.25, 3.5, 0.35], 0.11], [[0.05, 2.2, 0], [-1.1, 3.6, -0.45], 0.11], [[0, 2.5, 0], [0.25, 3.6, -1.15], 0.09], [[0, 2.6, 0], [-0.3, 4.4, 0.6], 0.09]]) limb(g, a, b, r, 0.045, 0x54391f);
    g.surf = LEAF; [[0, 4.35, 0, 1.55], [1.3, 3.85, 0.35, 1.15], [-1.2, 3.95, -0.45, 1.2], [0.25, 3.75, -1.25, 1.05], [-0.3, 4.1, 1.15, 1.1], [0.5, 5.15, 0.2, 1.0], [-0.55, 5.0, -0.3, 0.95]].forEach(([x, y, z, r], i) => g.blob(r, x, y, z, [0x35692c, 0x3f7a34, 0x477f36][i % 3], [1.05, 0.8, 1.05], i + 2, 2, 0.34));
  },
  jungle(g) {
    g.surf = BARK; g.loft([[-0.2, 0.62, 0.58], [0.5, 0.42, 0.42], [2, 0.32, 0.32, 0.05], [4.4, 0.27, 0.27, 0.08, 0.05], [6.9, 0.2, 0.2]], 0x4a3a26, 10);
    for (let i = 0; i < 5; i++) { const a = i * 1.257, c = Math.cos(a), s = Math.sin(a); g.prof([[0, -0.2], [0.85, -0.2], [0.42, 0.3], [0.12, 1.5], [0, 1.6]], 0.12, c * 0.22, 0, s * 0.22, 0x44351f, 0.02, [0, Math.PI / 2 - a, 0]); }
    for (const [b, r] of [[[2.2, 6.7, 0.6], 0.14], [[-2, 6.8, -0.8], 0.14], [[0.5, 6.6, -2.1], 0.12], [[-0.6, 6.9, 2.0], 0.12]]) limb(g, [0.05, 5.0, 0], b, r, 0.05, 0x44351f);
    g.surf = LEAF; [[0, 7.7, 0, 2.7], [2.3, 7.0, 0.6, 1.8], [-2.1, 7.1, -0.8, 1.9], [0.5, 6.9, -2.3, 1.75], [-0.6, 7.2, 2.2, 1.8], [0.2, 8.9, 0.1, 1.7]].forEach(([x, y, z, r], i) => g.blob(r, x, y, z, [0x2c6a2c, 0x245a26, 0x347a30][i % 3], [1.08, 0.6, 1.08], i + 3, 2, 0.36));
    if (!g.low) { for (const [x, z, h] of [[1.6, 0.8, 2.6], [-1.4, -0.9, 2], [0.4, -1.8, 2.3], [-0.9, 1.7, 1.6]]) { g.cyl(0.018, 0.018, h, x, 6.5 - h / 2, z, 0x3a6a2a, [0.05, 0, 0.04], 5); g.blob(0.13, x, 6.5 - h, z, 0x4a8a34, [1, 1.4, 1], 3, 0, 0.3); } for (let i = 0; i < 3; i++) g.leaf(0.7, 0.3, 0.2 * Math.cos(i * 2.1), 1.9 + i * 0.7, 0.2 * Math.sin(i * 2.1), 0x3f8a3a, -i * 2.1, 0.6, 0.7, 3); }
  },
  palm(g) {
    const R = [], n = g.low ? 5 : 13; for (let i = 0; i <= n; i++) { const t = i / n; R.push([t * 6.1 - 0.1, (0.2 - t * 0.08) * (i % 2 ? 1.12 : 0.94) + (t < 0.06 ? 0.1 : 0), (0.2 - t * 0.08) * (i % 2 ? 1.12 : 0.94) + (t < 0.06 ? 0.1 : 0), t * t * 1.25, 0, 2, i % 2 ? 0x7a6040 : 0x8c6d44]); }
    g.surf = BARK; g.loft(R, 0x7a6040, 8);
    const tx = 1.25, ty = 5.95; g.surf = LEAF;
    const f = g.low ? 9 : 15; for (let i = 0; i < f; i++) { const up = i % 3; g.leaf(2.9 - up * 0.25, 0.78, tx, ty, 0, [0x35782c, 0x3f8a34, 0x4c9640][up], (i / f) * TAU + up * 0.1, 0.18 + up * 0.32, 0.72 + (i % 2) * 0.12, 6); }
    if (!g.low) { g.leaf(1.6, 0.4, tx, ty - 0.1, 0.05, 0x9a7f48, 1, -0.5, 0.7, 4); g.leaf(1.5, 0.4, tx, ty - 0.1, -0.05, 0x8c7340, 3.7, -0.5, 0.7, 4); }
    g.surf = BARK; for (let i = 0; i < 4; i++) g.sph(0.14, tx + Math.cos(i * 1.6) * 0.17, ty - 0.2, Math.sin(i * 1.6) * 0.17, i % 2 ? 0x4a3420 : 0x5e4a26, [1, 1.15, 1], 8);
  },
  dead(g) {
    g.surf = BARK; const c = 0x4a4038; g.loft([[-0.1, 0.32, 0.28], [0.3, 0.19, 0.18], [1.6, 0.14, 0.14, 0.05], [2.7, 0.09, 0.09, -0.03, 0.04], [3.7, 0.03, 0.03, 0.08]], c, 8);
    const B = [[[0.04, 1.7, 0], [0.95, 2.75, 0.1], 0.065], [[0.95, 2.75, 0.1], [1.15, 3.5, -0.1], 0.035], [[0.6, 2.35, 0.05], [1.35, 2.6, 0.5], 0.03], [[0.02, 2.0, 0], [-0.85, 2.7, 0.35], 0.06], [[-0.85, 2.7, 0.35], [-1.0, 3.35, 0.2], 0.032], [[-0.5, 2.4, 0.2], [-1.1, 2.5, -0.15], 0.028], [[0, 2.6, 0.03], [0.15, 3.5, -0.75], 0.05], [[0.08, 3.05, -0.38], [-0.3, 3.7, -0.7], 0.026], [[0, 1.2, 0], [0.1, 1.55, 0.5], 0.04]];
    for (const [a, b, r] of g.low ? B.filter((_, i) => i % 2 === 0 || i === 3) : B) limb(g, a, b, r, r * 0.45, c, 5);
  },
  bush(g) {
    g.surf = LEAF; [[0, 0.42, 0, 0.6], [0.55, 0.32, 0.2, 0.45], [-0.42, 0.3, -0.35, 0.44], [-0.1, 0.32, 0.5, 0.42], [0.2, 0.3, -0.5, 0.4]].forEach(([x, y, z, r], i) => g.blob(r, x, y, z, [0x3a7030, 0x447c36, 0x32662a][i % 3], [1.05, 0.86, 1.05], i + 2, 1, 0.42));
    if (!g.low) for (let i = 0; i < 9; i++) g.leaf(0.6, 0.2, Math.cos(i * 0.7) * 0.35, 0.45, Math.sin(i * 0.7) * 0.35, i % 2 ? 0x4c883c : 0x3f7a34, -i * 0.7, 0.75, 0.5, 2);
  },
  drybush(g) { g.surf = BARK; const n = g.low ? 9 : 22; for (let i = 0; i < n; i++) { const a = i * 2.4, h = 0.42 + (i % 5) * 0.09, s = 0.28 + (i % 4) * 0.12; g.leaf(Math.hypot(h, s) * 1.15, 0.075, Math.cos(a) * 0.05, 0, Math.sin(a) * 0.05, [0xa89058, 0x94804c, 0xb89f66][i % 3], -a, h / s * 0.62, 0.35, 2); } if (!g.low) for (let i = 0; i < 5; i++) limb(g, [0, 0, 0], [Math.cos(i * 1.3) * 0.42, 0.42, Math.sin(i * 1.3) * 0.42], 0.014, 0.006, 0x6e5a34, 4); },
  fern(g) { g.surf = LEAF; const n = g.low ? 6 : 11; for (let i = 0; i < n; i++) g.leaf(1.0 - (i % 3) * 0.14, 0.3, 0, 0.04, 0, [0x3f8a3a, 0x327a30, 0x4a9640][i % 3], (i / n) * TAU, 0.75 + (i % 3) * 0.3, 0.95, 5); },
  cactus(g) {
    g.surf = [0.75, 0, 0]; const c = 0x4a8a4a, d = 0x3c743e;
    // section en étoile : côtes verticales
    const col = (pts, r) => { const seg = g.low ? 7 : 16; for (let k = 0; k < pts.length - 1; k++) { const A = pts[k], B = pts[k + 1]; for (let i = 0; i < seg; i++) { const V = (P, j) => { const a = (j / seg) * TAU, q = r * P[2] * (j % 2 && !g.low ? 0.8 : 1.05); return [P[0] + Math.cos(a) * q, P[1], Math.sin(a) * q]; }; g.quad(V(A, i), V(B, i), V(B, i + 1), V(A, i + 1), i % 2 ? c : d); } } };
    const X = (x, y0, y1, r) => col([[x, y0, 0.85], [x, y0 + (y1 - y0) * 0.5, 1], [x, y1 - r, 0.95], [x, y1 - r * 0.35, 0.7], [x, y1, 0.05]], r);
    X(0, -0.1, 2.15, 0.21); X(0.66, 1.18, 2.1, 0.13); X(-0.6, 0.86, 1.7, 0.12); g.cap(0.12, 0.42, 0.4, 1.24, 0, c, [0, 0, 1.45]); g.cap(0.11, 0.36, -0.36, 0.92, 0, c, [0, 0, -1.45]); g.sph(0.13, 0.66, 1.25, 0, c, null, 8); g.sph(0.12, -0.6, 0.94, 0, c, null, 8);
    if (!g.low) { for (const [x, y] of [[0, 2.17], [0.66, 2.12]]) for (let i = 0; i < 5; i++) g.leaf(0.12, 0.07, x, y - 0.02, 0, 0xe86a8a, i * 1.257, 0.8, 0.4, 2); }
  },
  rock(g) { boulder(g, [0x8a8478, 0x7c766a, 0x948e82]); },
  snowrock(g) { boulder(g, [0x7a8088, 0x6e747c, 0x848a92], 0xf2f6fa, SNOW); },
  mossrock(g) { boulder(g, [0x7a7c70, 0x6c6e62, 0x84867a], 0x4a7a3a, LEAF); },
  lamp(g) {
    g.surf = STEEL; const c = 0x2a2c32; g.lathe([[0.2, 0], [0.2, 0.08], [0.13, 0.14], [0.12, 0.7], [0.09, 0.78], [0.065, 0.9], [0.05, 4.7], [0.07, 4.75], [0.05, 4.95], [0, 5]], 0, 0, 0, c, null, 12);
    g.bbox(0.012, 0.36, 0.1, -0.115, 0.45, 0, 0x3a3c44); limb(g, [0, 4.55, 0], [0.42, 4.97, 0], 0.035, 0.03, c); limb(g, [0.4, 4.97, 0], [0.82, 4.97, 0], 0.03, 0.03, c);
    g.prof([[-0.15, 4.84], [0.15, 4.84], [0.11, 4.94], [0.06, 4.99], [-0.06, 4.99], [-0.11, 4.94]], 0.56, 1.0, 0, 0, 0x3a3c44, 0.012); g.surf = [0.4, 0, 1]; g.box(0.44, 0.02, 0.2, 1.0, 4.835, 0, 0xffe2b0);
  },
  dome(g) {
    g.surf = [0.4, 0.2, 0]; const n = g.low ? 16 : 32; g.dome(1, 0, 0, 0, 0xe8ecf0, null, null, n); g.torus(1.0, 0.02, 0, 0.01, 0, 0xb8c0c8, [Math.PI / 2, 0, 0], null, n);
    for (let i = 0; i < 6; i++) g.torus(1.002, 0.006, 0, 0, 0, 0xc4ccd4, [0, i * Math.PI / 6, 0], null, n); // nervures
    for (let i = 0; i < 9; i++) { const a = 0.25 + i * 0.13; g.box(0.2, 0.14, 0.02, 0, Math.sin(a) * 1.004, Math.cos(a) * 1.004, 0x2a2c32, [-a, 0, 0]); } for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const a = 0.25 + i * 0.13; g.box(0.025, 0.14, 0.04, s * 0.11, Math.sin(a) * 1.005, Math.cos(a) * 1.005, 0xd96a2a, [-a, 0, 0]); }
  },
};
export const NO_SHADOW = { fern: 1, drybush: 1, bush: 1 };

const cache = new Map();
/** Géométrie partagée d'un décor (le relief change à chaque partie, pas les modèles). */
export function propGeo(t, low) {
  const k = t + (low ? '|0' : '|1');
  let g = cache.get(k);
  if (!g) { const b = new Geo(low); PROPS[t](b); cache.set(k, (g = b.build())); }
  return g;
}

/** Liste pour la visionneuse de développement. */
export function propList(low) { const m = surfMaterial(); return Object.keys(PROPS).map((t) => { const o = new THREE.Mesh(propGeo(t, low), m); if (t === 'dome') o.scale.setScalar(3); return [t, o]; }); }
