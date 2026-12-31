// Assembleur de géométrie : fusionne des primitives colorées (couleur par sommet) en un seul maillage.
// Les personnages et les armes sont entièrement modélisés par code avec cet outil.
import * as THREE from 'three';
import { weld } from './batch.js';

const _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _c = new THREE.Color();
const cache = new Map();

function prim(key, make) {
  let g = cache.get(key);
  if (!g) { g = make(); if (g.index) g = g.toNonIndexed(); cache.set(key, g); }
  return g;
}

// ------------------------------------------------------------------ primitives détaillées
const tri = (P, N, M, a, b, c, na, nb, nc, m) => {
  // oriente le triangle vers l'extérieur d'après ses normales
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
  if (x * x + y * y + z * z < 1e-18) return;
  const flip = x * (na[0] + nb[0] + nc[0]) + y * (na[1] + nb[1] + nc[1]) + z * (na[2] + nb[2] + nc[2]) < 0;
  for (const [q, n] of flip ? [[a, na], [c, nc], [b, nb]] : [[a, na], [b, nb], [c, nc]]) { P.push(q[0], q[1], q[2]); N.push(n[0], n[1], n[2]); M.push(m); }
};
function pack(P, N, M) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  if (M) g.mul = M;
  return g;
}
/** Pavé à arêtes chanfreinées ; les arêtes sont un peu plus claires (usure). */
function bevelBox(w, h, d, b) {
  const P = [], N = [], M = [], H = [w / 2, h / 2, d / 2], AX = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  // sommet du coin (sx,sy,sz) appartenant à la face d'axe a
  const V = (s, a) => [0, 1, 2].map((i) => s[i] * (i === a ? H[i] : H[i] - b));
  const nn = (s, a) => AX[a].map((v) => v * s[a]);
  const W = 1.22;
  for (let a = 0; a < 3; a++) {
    const u = (a + 1) % 3, v = (a + 2) % 3;
    for (const s of [-1, 1]) {
      const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const q = [0, 0, 0]; q[a] = s; q[u] = i; q[v] = j; return q; });
      const n = nn(c[0], a);
      tri(P, N, M, V(c[0], a), V(c[1], a), V(c[2], a), n, n, n, 1); tri(P, N, M, V(c[0], a), V(c[2], a), V(c[3], a), n, n, n, 1);
    }
    // arêtes parallèles à l'axe a
    for (const i of [-1, 1]) for (const j of [-1, 1]) {
      const p = [0, 0, 0], q = [0, 0, 0]; p[a] = -1; q[a] = 1; p[u] = q[u] = i; p[v] = q[v] = j;
      const nu = nn(p, u), nv = nn(p, v);
      tri(P, N, M, V(p, u), V(q, u), V(q, v), nu, nu, nv, W); tri(P, N, M, V(p, u), V(q, v), V(p, v), nu, nv, nv, W);
    }
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) { const s = [x, y, z]; tri(P, N, M, V(s, 0), V(s, 1), V(s, 2), nn(s, 0), nn(s, 1), nn(s, 2), W); }
  return pack(P, N, M);
}
/** Bruit déterministe d'une direction : même décalage pour deux sommets confondus. */
const jit = (x, y, z, s) => { const v = Math.sin(Math.round(x * 50) * 12.9898 + Math.round(y * 50) * 78.233 + Math.round(z * 50) * 37.719 + s * 4.137) * 43758.5453; return v - Math.floor(v); };
/** Boule irrégulière : feuillage (normales douces, bas assombri) ou rocher (facettes). */
function blobGeo(det, amp, seed, facet) {
  const src = new THREE.IcosahedronGeometry(1, det).attributes.position.array, P = [], N = [], M = [];
  for (let i = 0; i < src.length; i += 9) {
    const v = [0, 3, 6].map((o) => { const x = src[i + o], y = src[i + o + 1], z = src[i + o + 2], k = 1 - amp / 2 + jit(x, y, z, seed) * amp; return [x * k, y * k, z * k, x, y, z]; });
    let ns = v.map((q) => [q[3], q[4], q[5]]);
    if (facet) {
      const [a, b, c] = v, ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], wx = c[0] - a[0], wy = c[1] - a[1], wz = c[2] - a[2];
      const n = [uy * wz - uz * wy, uz * wx - ux * wz, ux * wy - uy * wx], l = Math.hypot(...n) || 1; ns = [0, 1, 2].map(() => n.map((q) => q / l));
    }
    const f = facet ? 0.86 + jit(v[0][0], v[1][1], v[2][2], seed + 3) * 0.24 : 0;
    v.forEach((q, k) => { P.push(q[0], q[1], q[2]); N.push(...ns[k]); M.push(facet ? f : 0.8 + 0.36 * (q[1] * 0.5 + 0.5) + (jit(q[3], q[4], q[5], seed + 9) - 0.5) * 0.22); });
  }
  return pack(P, N, M);
}

/** surf = [rugosité, métal, émission] appliqué aux pièces ajoutées ensuite ; `tints` associe une couleur à une matière. */
export class Geo {
  constructor(low = false) { this.p = []; this.n = []; this.c = []; this.s = []; this.low = low; this.surf = [0.7, 0.05, 0]; this.tints = null; }

  /** Ajoute une géométrie transformée (position, rotation d'Euler XYZ, échelle) avec une couleur unie. */
  add(g, x, y, z, color, rot, scale) {
    _e.set(rot ? rot[0] : 0, rot ? rot[1] : 0, rot ? rot[2] : 0);
    _q.setFromEuler(_e);
    if (scale) _s.set(scale[0], scale[1], scale[2]); else _s.set(1, 1, 1);
    _m.compose(_p.set(x, y, z), _q, _s);
    _n.getNormalMatrix(_m);
    _c.setHex(color, THREE.SRGBColorSpace);
    const pa = g.attributes.position.array, na = g.attributes.normal.array, P = this.p, N = this.n, C = this.c, S = this.s, mu = g.mul, vc = g.vc;
    const sf = (this.tints && this.tints.get(color)) || this.surf;
    for (let i = 0; i < pa.length; i += 3) {
      _v.set(pa[i], pa[i + 1], pa[i + 2]).applyMatrix4(_m); P.push(_v.x, _v.y, _v.z);
      _v.set(na[i], na[i + 1], na[i + 2]).applyMatrix3(_n).normalize(); N.push(_v.x, _v.y, _v.z);
      const k = mu ? mu[i / 3] : 1;
      if (vc) C.push(vc[i], vc[i + 1], vc[i + 2]); else C.push(Math.min(1, _c.r * k), Math.min(1, _c.g * k), Math.min(1, _c.b * k));
      S.push(sf[0], sf[1], sf[2]);
    }
    return this;
  }

  box(w, h, d, x, y, z, c, rot) { return this.add(prim('b', () => new THREE.BoxGeometry(1, 1, 1)), x, y, z, c, rot, [w, h, d]); }
  /** Pavé à arêtes adoucies (b = largeur du chanfrein). */
  bbox(w, h, d, x, y, z, c, rot, b) {
    const m = Math.min(w, h, d);
    if (this.low || m < 0.005) return this.box(w, h, d, x, y, z, c, rot);
    b = Math.min(b ?? 0.012, m * 0.28);
    return this.add(prim(`B${w}|${h}|${d}|${b}`, () => bevelBox(w, h, d, b)), x, y, z, c, rot);
  }
  _seg(n) { return this.low ? Math.max(5, Math.ceil(n * 0.55)) : n; }
  /** Cylindre d'axe Y (rt = rayon haut, rb = rayon bas). */
  cyl(rt, rb, h, x, y, z, c, rot, seg = 12, scale) {
    seg = this._seg(seg);
    return this.add(prim(`c${rt}|${rb}|${h}|${seg}`, () => new THREE.CylinderGeometry(rt, rb, h, seg)), x, y, z, c, rot, scale);
  }
  /** Cylindre d'axe Z (canons, tubes) : r1 côté -Z (avant), r2 côté +Z. */
  tube(r1, r2, len, x, y, z, c, seg = 12) {
    seg = this._seg(seg);
    return this.add(prim(`c${r2}|${r1}|${len}|${seg}`, () => new THREE.CylinderGeometry(r2, r1, len, seg)), x, y, z, c, [Math.PI / 2, 0, 0]);
  }
  /** Tuyau creux d'axe Z : on voit l'intérieur (bouches de canon, lunettes). */
  pipe(ro, ri, len, x, y, z, c, seg = 12) {
    if (this.low) return this.tube(ro, ro, len, x, y, z, c, seg);
    const pts = [[ri, -len / 2], [ro, -len / 2], [ro, len / 2], [ri, len / 2], [ri, -len / 2]];
    const g = prim(`p${ro}|${ri}|${len}|${seg}`, () => { const q = []; for (let i = 0; i < 4; i++) q.push(new THREE.LatheGeometry([pts[i], pts[i + 1]].map((v) => new THREE.Vector2(v[0], v[1])), seg).toNonIndexed()); return pack(q.flatMap((k) => [...k.attributes.position.array]), q.flatMap((k) => [...k.attributes.normal.array])); });
    return this.add(g, x, y, z, c, [Math.PI / 2, 0, 0]);
  }
  /** Solide de révolution d'axe Y : pts = [[rayon, y], …] de bas en haut. */
  lathe(pts, x, y, z, c, rot, seg = 14, scale) {
    seg = this._seg(seg);
    return this.add(prim(`L${pts}|${seg}`, () => new THREE.LatheGeometry(pts.map((v) => new THREE.Vector2(v[0], v[1])), seg)), x, y, z, c, rot, scale);
  }
  sph(r, x, y, z, c, scale, seg = 12) {
    seg = this._seg(seg);
    return this.add(prim(`s${seg}`, () => new THREE.SphereGeometry(1, seg, Math.max(5, seg - 3))), x, y, z, c, null, scale ? [r * scale[0], r * scale[1], r * scale[2]] : [r, r, r]);
  }
  /** Demi-sphère (dôme vers +Y). */
  dome(r, x, y, z, c, scale, rot, seg = 14) {
    seg = this._seg(seg);
    return this.add(prim(`d${seg}`, () => new THREE.SphereGeometry(1, seg, Math.ceil(seg / 2), 0, Math.PI * 2, 0, Math.PI / 2)), x, y, z, c, rot, scale ? [r * scale[0], r * scale[1], r * scale[2]] : [r, r, r]);
  }
  /** Capsule d'axe Y : len = longueur du tronçon droit. */
  cap(r, len, x, y, z, c, rot, scale) {
    const l = this.low;
    return this.add(prim(`k${r}|${len}|${l}`, () => new THREE.CapsuleGeometry(r, len, l ? 2 : 4, l ? 6 : 10)), x, y, z, c, rot, scale);
  }
  cone(r, h, x, y, z, c, rot, seg = 8, scale) {
    return this.add(prim(`o${r}|${h}|${seg}`, () => new THREE.ConeGeometry(r, h, seg)), x, y, z, c, rot, scale);
  }
  torus(r, t, x, y, z, c, rot, scale, seg = 16) {
    seg = this._seg(seg);
    return this.add(prim(`t${r}|${t}|${seg}`, () => new THREE.TorusGeometry(r, t, this.low ? 4 : 6, seg)), x, y, z, c, rot, scale);
  }
  /** Boule irrégulière (feuillage) ; facet = rocher à facettes. */
  blob(r, x, y, z, c, scale, seed = 1, det = 1, amp = 0.3, facet = false, rot = null) {
    if (this.low) det = Math.max(0, det - 1);
    return this.add(prim(`j${det}|${amp}|${seed}|${facet}`, () => blobGeo(det, amp, seed, facet)), x, y, z, c, rot, scale ? [r * scale[0], r * scale[1], r * scale[2]] : [r, r, r]);
  }
  /** Profil latéral [[z, y], …] extrudé sur la largeur w (axe X), arêtes adoucies : carcasses, crosses, carrosseries. */
  prof(pts, w, x, y, z, c, b = 0.004, rot = null) {
    const low = this.low; if (low) b = 0;
    const g = prim(`P${pts}|${w}|${b}`, () => {
      const sh = new THREE.Shape(pts.map((p) => new THREE.Vector2(p[0], p[1])));
      const e = new THREE.ExtrudeGeometry(sh, { depth: w - b * 2, bevelEnabled: b > 0, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 1, steps: 1, curveSegments: 1 });
      e.translate(0, 0, -(w - b * 2) / 2); e.rotateY(-Math.PI / 2);
      return e;
    });
    return this.add(g, x, y, z, c, rot);
  }
  /**
   * Volume lissé d'axe Y passant par des anneaux [y, rx, rz, x, z, exposant, couleur] : membres, torse, crosses, bottes.
   * L'exposant arrondit (2 = ellipse) ou équarrit (4 = rectangle adouci) la section.
   */
  loft(rings, c, seg = 14, x = 0, y = 0, z = 0, rot = null, scale = null) {
    seg = this._seg(seg);
    if (this.low && rings.length > 4) rings = rings.filter((_, i) => i % 2 === 0 || i === rings.length - 1);
    const n = rings.length, V = [], NN = [], K = [];
    for (const [ry, rx, rz, ox = 0, oz = 0, e = 2, col] of rings) {
      _c.setHex(col ?? c, THREE.SRGBColorSpace); K.push([_c.r, _c.g, _c.b]);
      for (let i = 0; i < seg; i++) {
        const a = ((i + 0.5) / seg) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), q = 2 / e;
        V.push([ox + Math.sign(ca) * Math.abs(ca) ** q * rx, ry, oz + Math.sign(sa) * Math.abs(sa) ** q * rz]); NN.push([0, 0, 0]);
      }
    }
    const up = rings[n - 1][0] > rings[0][0] ? 1 : -1, F = [];
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) { const a = j * seg + i, b = j * seg + ((i + 1) % seg), d = a + seg, e = b + seg; if (up > 0) F.push([a, d, b], [b, d, e]); else F.push([a, b, d], [b, e, d]); }
    for (const [a, b, d] of F) {
      const A = V[a], B = V[b], D = V[d], ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = D[0] - A[0], vy = D[1] - A[1], vz = D[2] - A[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      for (const k of [a, b, d]) { NN[k][0] += nx; NN[k][1] += ny; NN[k][2] += nz; }
    }
    for (const q of NN) { const l = Math.hypot(q[0], q[1], q[2]) || 1; q[0] /= l; q[1] /= l; q[2] /= l; }
    const P = [], N = [], vc = [], put = (v, nn, k) => { P.push(v[0], v[1], v[2]); N.push(nn[0], nn[1], nn[2]); vc.push(k[0], k[1], k[2]); };
    for (const f of F) for (const k of f) put(V[k], NN[k], K[(k / seg) | 0]);
    for (const j of [0, n - 1]) {
      const r = rings[j], nn = [0, j ? up : -up, 0], C = [r[3] || 0, r[0], r[4] || 0];
      for (let i = 0; i < seg; i++) { const a = V[j * seg + i], b = V[j * seg + ((i + 1) % seg)]; for (const v of nn[1] > 0 ? [C, b, a] : [C, a, b]) put(v, nn, K[j]); }
    }
    const g = pack(P, N); g.vc = vc;
    return this.add(g, x, y, z, c, rot, scale);
  }
  /** Quadrilatère isolé (tissu, bords de chapeau) ; off = décalage le long de la normale. */
  quad(a, b, c, d, col, off = 0) {
    const u = [0, 1, 2].map((i) => c[i] - a[i]), v = [0, 1, 2].map((i) => d[i] - b[i]);
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1;
    for (let i = 0; i < 3; i++) n[i] /= l;
    const P = [];
    for (const q of [a, b, c, a, c, d]) P.push(q[0] - n[0] * off, q[1] - n[1] * off, q[2] - n[2] * off);
    return this.add(pack(P, [...n, ...n, ...n, ...n, ...n, ...n]), 0, 0, 0, col);
  }
  /** Feuille ou palme courbée, visible des deux côtés : part de (x,y,z), longueur len, retombe de `drop`. */
  leaf(len, w, x, y, z, c, yaw, rise = 0.3, drop = 0.8, n = 4) {
    if (this.low) n = 2;
    const P = [], N = [], M = [], pt = (t, s) => [len * t * (1 - drop * 0.18 * t), len * (rise * t - drop * t * t) - Math.abs(s) * w * 0.25, s * w * Math.sin(Math.PI * Math.min(1, 0.12 + t * 0.88)) * 0.5];
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
      const a = pt(i / n, 0), b = pt((i + 1) / n, 0), d = pt(i / n, s), e = pt((i + 1) / n, s), m = 0.75 + 0.35 * (i / n);
      for (const u of [1, -1]) { const nn = [-0.25, u * 0.9, s * u * 0.35]; tri(P, N, M, a, b, e, nn, nn, nn, u > 0 ? m : m * 0.75); tri(P, N, M, a, e, d, nn, nn, nn, u > 0 ? m : m * 0.75); }
    }
    return this.add(pack(P, N, M), x, y, z, c, [0, yaw, 0]);
  }

  get empty() { return this.p.length === 0; }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    const S = new Uint8Array(this.s.length);
    for (let i = 0; i < S.length; i++) S[i] = Math.round(Math.min(1, Math.max(0, this.s[i])) * 255);
    g.setAttribute('surf', new THREE.BufferAttribute(S, 3, true));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return weld(g);
  }
}

/** Matériau unique dont la rugosité, le métal et l'émission viennent de chaque sommet (attribut `surf` de Geo). */
export function surfMaterial(opts = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, ...opts });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = 'attribute vec3 surf;\nvarying vec3 vSurf;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvSurf = surf;');
    sh.fragmentShader = 'varying vec3 vSurf;\n' + sh.fragmentShader
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vSurf.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vSurf.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vSurf.z * 1.6;');
  };
  m.customProgramCacheKey = () => 'surf';
  return m;
}

/** Réflexions de studio (menus et vignettes) : sans elles, le métal paraît noir. */
export function studioEnv(renderer) {
  const s = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer);
  const add = (w, h, d, x, y, z, c, k, side) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: side || THREE.FrontSide })); m.position.set(x, y, z); s.add(m); };
  add(20, 12, 20, 0, 3, 0, 0x2a3040, 1, THREE.BackSide);
  add(6, 0.2, 6, 0, 8.6, 0, 0xffffff, 6); add(0.2, 4, 7, 9.6, 4, 2, 0xffd2a0, 5); add(0.2, 4, 7, -9.6, 4, -2, 0x9ac0ff, 4); add(7, 3, 0.2, 0, 4, -9.6, 0xffffff, 3); add(7, 3, 0.2, 0, 4, 9.6, 0xffffff, 3);
  const t = pm.fromScene(s, 0.03).texture;
  pm.dispose(); s.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  return t;
}

/** Maillage à deux niveaux de détail : `far` bascule sur la version allégée. */
export function setFar(mesh, far) { const l = mesh.userData.lod; if (l) mesh.geometry = far ? l.lo : l.hi; }

/** Texture de point lumineux (halo radial) réutilisée par les effets. */
let _glow = null;
export function glowTexture() {
  if (_glow) return _glow;
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const x = cv.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.55)'); gr.addColorStop(0.6, 'rgba(255,255,255,.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
  _glow = new THREE.CanvasTexture(cv); _glow.colorSpace = THREE.SRGBColorSpace;
  return _glow;
}
