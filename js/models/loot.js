// Objets à ramasser et projectiles : trousse de soins, cellule de bouclier, caisse de munitions, roquette, grenade.
import * as THREE from 'three';
import { Geo, surfMaterial } from '../engine/geo.js';
import { AMMO } from '../data/weapons.js';

const H = Math.PI / 2, SHELL = [0.55, 0.05, 0], STEEL = [0.35, 0.7, 0], GLOW = [0.2, 0.1, 0.9];
const mk = (f) => { const b = (low) => { const g = new Geo(low); f(g); return g.build(); }, hi = b(false); let lo = null; return { hi, get lo() { return lo || (lo = b(true)); } }; };

const medkit = () => mk((g) => {
  g.surf = SHELL; g.bbox(0.44, 0.15, 0.27, 0, -0.05, 0, 0xeeeeee, null, 0.03); g.bbox(0.44, 0.11, 0.27, 0, 0.084, 0, 0xf6f6f6, null, 0.03); g.bbox(0.445, 0.014, 0.275, 0, 0.0275, 0, 0x8a8f96);
  for (const s of [-1, 1]) { g.bbox(0.035, 0.11, 0.012, 0, 0.0, s * 0.135, 0xd92a2a); g.bbox(0.11, 0.035, 0.012, 0, 0.0, s * 0.1352, 0xd92a2a); g.surf = STEEL; g.bbox(0.035, 0.045, 0.014, s * 0.14, 0.03, 0.137, 0xa8b0b8); g.surf = SHELL; g.bbox(0.05, 0.13, 0.05, s * 0.2, -0.05, 0.115, 0xd0d4d8, null, 0.012); g.bbox(0.05, 0.13, 0.05, s * 0.2, -0.05, -0.115, 0xd0d4d8, null, 0.012); }
  g.bbox(0.045, 0.012, 0.16, 0, 0.14, 0, 0xd92a2a); g.bbox(0.16, 0.012, 0.045, 0, 0.1402, 0, 0xd92a2a);
  g.surf = [0.7, 0, 0]; for (const s of [-1, 1]) g.bbox(0.02, 0.045, 0.024, s * 0.07, 0.155, -0.1, 0x2a2c30); g.bbox(0.165, 0.02, 0.026, 0, 0.18, -0.1, 0x2a2c30, null, 0.008);
});
const cell = () => mk((g) => {
  g.surf = STEEL; const cap = [[0, 0], [0.1, 0], [0.118, 0.012], [0.118, 0.045], [0.1, 0.06], [0.088, 0.06], [0.088, 0.075], [0, 0.075]];
  g.lathe(cap, 0, -0.19, 0, 0xc8d0d8, null, 18); g.lathe(cap.map(([r, y]) => [r, 0.075 - y]).reverse(), 0, 0.115, 0, 0xc8d0d8, null, 18); g.cyl(0.03, 0.045, 0.03, 0, 0.2, 0, 0x2a3a4a, null, 12); g.torus(0.045, 0.008, 0, 0.225, 0, 0x8a949e, null, null, 14);
  g.surf = GLOW; g.cyl(0.068, 0.068, 0.24, 0, 0, 0, 0x4fd9e8, null, 16); g.surf = [0.25, 0.3, 0.5]; for (let i = 0; i < 3; i++) g.torus(0.073, 0.006, 0, -0.06 + i * 0.06, 0, 0x9ff2ff, [H, 0, 0], null, 18);
  g.surf = STEEL; for (let i = 0; i < 4; i++) { const a = i * H; g.bbox(0.022, 0.26, 0.022, Math.cos(a) * 0.092, 0, Math.sin(a) * 0.092, 0x2a3a4a, [0, -a, 0]); }
});
const ammo = (col) => mk((g) => {
  g.surf = [0.6, 0.3, 0]; g.bbox(0.34, 0.17, 0.2, 0, -0.025, 0, 0x4a5a3a, null, 0.012); g.bbox(0.355, 0.045, 0.215, 0, 0.075, 0, 0x55663f, null, 0.012); g.bbox(0.345, 0.035, 0.205, 0, -0.035, 0, col); // bande de couleur : type de munition
  for (const s of [-1, 1]) { g.bbox(0.012, 0.15, 0.03, s * 0.172, -0.025, 0.07, 0x3c4a30); g.bbox(0.012, 0.15, 0.03, s * 0.172, -0.025, -0.07, 0x3c4a30); }
  g.surf = STEEL; g.bbox(0.014, 0.07, 0.05, 0.178, 0.045, 0, 0x8a9088); for (const s of [-1, 1]) g.bbox(0.012, 0.03, 0.012, s * 0.06, 0.11, 0, 0x2a2a2a); g.bbox(0.135, 0.014, 0.03, 0, 0.126, 0, 0x2a2a2a);
  // cartouches posées contre la caisse
  if (!g.low) for (let i = 0; i < 4; i++) { const x = -0.09 + i * 0.045; g.cyl(0.012, 0.012, 0.07, x, -0.075, 0.125, 0xc9a24a, null, 8); g.cone(0.0115, 0.032, x, -0.024, 0.125, col, null, 8); g.cyl(0.0135, 0.0135, 0.006, x, -0.107, 0.125, 0x9a7a34, null, 8); }
});
/** Roquette, pointe vers +Z. */
const rocket = () => mk((g) => {
  g.surf = [0.4, 0.3, 0]; g.lathe([[0.03, -0.3], [0.034, -0.27], [0.03, -0.1], [0.032, 0.0], [0.056, 0.06], [0.058, 0.13], [0.046, 0.22], [0.02, 0.29], [0, 0.3]], 0, 0, 0, 0x5a6a48, [H, 0, 0], 16); g.surf = STEEL; g.torus(0.058, 0.004, 0, 0, 0.1, 0xd9a520, null, null, 16); g.cone(0.018, 0.05, 0, 0, 0.3, 0xb8c0c8, [H, 0, 0], 10);
  for (let i = 0; i < 4; i++) g.box(0.004, 0.09, 0.11, Math.cos(i * H) * 0.055, Math.sin(i * H) * 0.055, -0.24, 0x3a3e44, [0, 0, i * H - H]); g.surf = GLOW; g.cyl(0.024, 0.024, 0.01, 0, 0, -0.302, 0xffa040, [H, 0, 0], 12);
});
const grenade = () => mk((g) => {
  g.surf = [0.55, 0.3, 0]; g.lathe([[0, -0.09], [0.045, -0.085], [0.07, -0.05], [0.078, 0], [0.07, 0.05], [0.045, 0.08], [0.028, 0.088], [0, 0.088]], 0, 0, 0, 0x4a5a3a, null, 16); for (let i = -1; i <= 1; i++) g.torus(0.0785 - Math.abs(i) * 0.008, 0.005, 0, i * 0.036, 0, 0x36442a, [H, 0, 0], null, 16);
  g.surf = STEEL; g.cyl(0.024, 0.028, 0.035, 0, 0.1, 0, 0x8a9088, null, 10); g.bbox(0.018, 0.09, 0.008, 0.05, 0.075, 0, 0x8a9088, [0, 0, 0.5]); g.torus(0.02, 0.003, -0.035, 0.105, 0, 0xc8c8c8, null, null, 10); g.surf = GLOW; g.sph(0.009, 0, 0.12, 0, 0xff3a2a, null, 8);
});

let A = null;
/** Modèles partagés : { med, cell, ammo:{type}, rocket, grenade }, chacun avec .hi et .lo. */
export function lootModels() {
  if (!A) { A = { med: medkit(), cell: cell(), rocket: rocket(), grenade: grenade(), ammo: {}, mat: surfMaterial() }; for (const k in AMMO) A.ammo[k] = ammo(new THREE.Color(AMMO[k].color).getHex()); }
  return A;
}
export function lootMesh(m) { const o = new THREE.Mesh(m.hi, lootModels().mat); o.userData.lod = m; return o; }

export function lootList(low) { const M = lootModels(); return [['med', M.med], ['cell', M.cell], ...Object.entries(M.ammo), ['rocket', M.rocket], ['grenade', M.grenade]].map(([n, m]) => { const o = new THREE.Mesh(low ? m.lo : m.hi, M.mat); o.position.y = 0.3; o.rotation.y = 0.5; return [n, o]; }); }
