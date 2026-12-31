// Outils de rendu : mêmes images, moins de travail pour le processeur et la carte graphique.
//  - weld           : fusionne les sommets identiques (chaque sommet partagé n'est calculé qu'une fois) ;
//  - bakeSkin/RigidSkin : dessine un personnage articulé en 1 ou 2 appels de rendu au lieu d'un par pièce ;
//  - InstanceBatch  : dessine tous les objets identiques (butin) en un seul appel ;
//  - LiveGroup      : groupe dont les enfants masqués ne coûtent rien.
import * as THREE from 'three';

/** Indexe une géométrie en fusionnant les sommets strictement identiques (l'image ne change pas). */
export function weld(g) {
  if (g.index) return g;
  const names = Object.keys(g.attributes), n = g.attributes.position.count;
  if (!n) return g;
  const at = names.map((k) => g.attributes[k]);
  if (at.some((a) => a.isInterleavedBufferAttribute || a.array.BYTES_PER_ELEMENT > 4)) return g;
  const size = at.map((a) => a.itemSize), stride = size.reduce((a, b) => a + b, 0);
  const V = new Float32Array(n * stride), bits = new Uint32Array(V.buffer);
  let cap = 16;
  while (cap < n * 2) cap *= 2;
  const table = new Int32Array(cap).fill(-1), remap = new Uint32Array(n);
  let m = 0;
  for (let i = 0; i < n; i++) {
    const base = m * stride;
    let o = base, h = 0;
    for (let a = 0; a < at.length; a++) { const s = size[a], src = at[a].array; for (let c = 0; c < s; c++) V[o++] = src[i * s + c] + 0; } // + 0 : -0 devient 0
    for (let c = 0; c < stride; c++) { h = Math.imul(h ^ bits[base + c], 0x9e3779b1); h ^= h >>> 15; }
    let k = h & (cap - 1), j;
    for (;;) {
      j = table[k];
      if (j < 0) break;
      let c = 0;
      const q = j * stride;
      while (c < stride && bits[q + c] === bits[base + c]) c++;
      if (c === stride) break;
      k = (k + 1) & (cap - 1);
    }
    if (j < 0) { table[k] = m; j = m++; }
    remap[i] = j;
  }
  let off = 0;
  names.forEach((name, a) => {
    const s = size[a], out = new at[a].array.constructor(m * s);
    for (let i = 0; i < m; i++) for (let c = 0; c < s; c++) out[i * s + c] = V[i * stride + off + c];
    g.setAttribute(name, new THREE.BufferAttribute(out, s, at[a].normalized));
    off += s;
  });
  g.setIndex(new THREE.BufferAttribute(m < 65536 ? new Uint16Array(remap) : remap, 1));
  return g;
}

const depthMats = {};
/**
 * Matériau d'ombre propre à chaque famille d'objets (skin, inst, decor). Par défaut three.js en partage un seul pour tout
 * et doit retrouver le bon shader à chaque alternance entre objet simple, instancié et articulé.
 */
export function depthMaterial(kind) { return depthMats[kind] || (depthMats[kind] = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })); }

/** Groupe qui ignore ses enfants masqués lors du calcul des matrices (three.js les recalcule toutes sinon). */
export class LiveGroup extends THREE.Group {
  updateMatrixWorld(force) {
    if (this.matrixAutoUpdate) this.updateMatrix();
    if (this.matrixWorldNeedsUpdate || force) {
      if (this.parent === null) this.matrixWorld.copy(this.matrix); else this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
      this.matrixWorldNeedsUpdate = false; force = true;
    }
    for (const c of this.children) if (c.visible) c.updateMatrixWorld(force);
  }
}

// ------------------------------------------------------------------ personnages
const _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _v = new THREE.Vector3();

/** Regroupe par matériau les pièces rigides (Mesh) d'un squelette de groupes. Le résultat se partage entre personnages identiques. */
function bakeSkin(meshes, bones) {
  const by = new Map(), made = [];
  for (const m of meshes) {
    m.updateMatrix();
    const q = { matrix: m.matrix, bone: bones.indexOf(m.parent), lod: m.userData.lod || { hi: m.geometry, lo: m.geometry } }, l = by.get(m.material);
    if (l) l.list.push(q); else by.set(m.material, { list: [q], cast: m.castShadow, receive: m.receiveShadow });
  }
  const parts = [...by].map(([mat, { list, cast, receive }]) => {
    let lo = null;
    const make = (k) => { const g = mergeRigid(list.map((q) => ({ ...q, geometry: q.lod[k] }))); made.push(g); return g; };
    // version allégée (personnages éloignés) construite à la première utilisation
    return { mat, cast, receive, lod: { hi: make('hi'), get lo() { return lo || (lo = make('lo')); } } };
  });
  parts.dispose = () => made.forEach((g) => g.dispose());
  return parts;
}
function mergeRigid(list) {
  const names = Object.keys(list[0].geometry.attributes);
  let nv = 0, ni = 0;
  for (const m of list) { const g = m.geometry; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
  const out = new THREE.BufferGeometry(), idx = nv < 65536 ? new Uint16Array(ni) : new Uint32Array(ni);
  const arr = {}, si = new Uint8Array(nv * 4), sw = new Uint8Array(nv * 4);
  for (const k of names) arr[k] = new Float32Array(nv * list[0].geometry.attributes[k].itemSize);
  let v0 = 0, i0 = 0;
  for (const m of list) {
    const g = m.geometry, n = g.attributes.position.count, b = m.bone;
    _n.getNormalMatrix(m.matrix);
    for (const k of names) {
      const a = g.attributes[k], s = a.itemSize, dst = arr[k];
      for (let i = 0; i < n; i++) {
        if (k === 'position' || k === 'normal') {
          _v.fromBufferAttribute(a, i);
          if (k === 'position') _v.applyMatrix4(m.matrix); else _v.applyMatrix3(_n).normalize();
          _v.toArray(dst, (v0 + i) * 3);
        } else for (let c = 0; c < s; c++) dst[(v0 + i) * s + c] = a.getComponent(i, c);
      }
    }
    for (let i = 0; i < n; i++) { si[(v0 + i) * 4] = b; sw[(v0 + i) * 4] = 255; }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx[i0++] = g.index.array[i] + v0;
    else for (let i = 0; i < n; i++) idx[i0++] = v0 + i;
    v0 += n;
  }
  for (const k of names) out.setAttribute(k, new THREE.BufferAttribute(arr[k], list[0].geometry.attributes[k].itemSize));
  out.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); out.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4, true));
  out.setIndex(new THREE.BufferAttribute(idx, 1));
  return out;
}

/**
 * Remplace les pièces d'un personnage par un maillage « skinné » par matériau : chaque groupe (hanches, bras…) sert d'os.
 * L'animation continue de piloter les groupes, rien d'autre ne change. cache = objet où garder la géométrie fusionnée.
 * À appeler une fois toutes les pièces fixes en place ; ce qu'on ajoute après (l'arme) reste un maillage à part.
 */
export class RigidSkin {
  constructor(root, cache) {
    const meshes = [], bones = [], sig = (m) => Object.keys(m.geometry.attributes).sort().join() + m.castShadow + m.receiveShadow, first = new Map();
    root.traverse((o) => {
      if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || o.children.length || !o.visible || Array.isArray(o.material)) return;
      // pièces fusionnables : mêmes attributs et mêmes réglages d'ombre que les autres du même matériau
      if (!first.has(o.material)) first.set(o.material, sig(o)); else if (first.get(o.material) !== sig(o)) return;
      meshes.push(o);
      if (!bones.includes(o.parent)) bones.push(o.parent);
    });
    const parts = cache.skin || (cache.skin = bakeSkin(meshes, bones));
    this.skeleton = new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4()));
    for (const m of meshes) m.parent.remove(m);
    for (const p of parts) {
      const s = new THREE.SkinnedMesh(p.lod.hi, p.mat);
      s.userData.lod = p.lod; // voir setFar (geo.js)
      s.castShadow = p.cast; s.receiveShadow = p.receive;
      s.customDepthMaterial = depthMaterial('skin');
      s.bind(this.skeleton, _m.identity());
      s.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 2.6); // couvre toutes les poses (couché, parachute, ailes)
      root.add(s);
    }
  }
  dispose() { this.skeleton.dispose(); }
}

// ------------------------------------------------------------------ objets identiques
const _f = new THREE.Frustum(), _s = new THREE.Sphere(), _I = new THREE.Matrix4();

/** Dessine en un appel par modèle les objets répétés. Chaque objet garde sa position, son ombre et son masquage hors champ. */
export class InstanceBatch {
  constructor(parent) { this.parent = parent; this.pools = new Map(); this.mats = new Map(); this.items = new Set(); }

  /** Extrait les Mesh opaques de obj (qui sert ensuite seulement de repère) et renvoie l'élément à passer à remove(). */
  add(obj) {
    const parts = [], found = [];
    obj.updateMatrixWorld(true);
    _I.copy(obj.matrixWorld).invert();
    obj.traverse((o) => { if (o.isMesh && !Array.isArray(o.material) && !o.material.transparent && !o.children.length) found.push(o); });
    for (const o of found) {
      parts.push({ pool: this._pool(o.userData.lod || { hi: o.geometry, lo: o.geometry }, o.material), m: new THREE.Matrix4().multiplyMatrices(_I, o.matrixWorld) });
      o.parent.remove(o);
    }
    const it = { obj, parts, visible: false, shadow: false };
    this.items.add(it);
    return it;
  }
  remove(it) { this.items.delete(it); }

  /** Objets proches (ombre portée) : modèle détaillé ; éloignés : modèle allégé. */
  _pool(lod, mat) {
    const geo = lod.hi, key = geo.uuid + mat.uuid;
    let p = this.pools.get(key);
    if (p) return p;
    // matériau dédié : partager le même entre objets instanciés et simples forcerait three.js à changer de shader sans arrêt
    let c = this.mats.get(mat);
    if (!c) { c = mat.clone(); c.onBeforeCompile = mat.onBeforeCompile; c.customProgramCacheKey = mat.customProgramCacheKey; this.mats.set(mat, c); }
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    this.pools.set(key, (p = { geo, lo: lod.lo, mat: c, near: null, far: null }));
    return p;
  }

  _put(pool, near, m) {
    const k = near ? 'near' : 'far';
    let im = pool[k];
    if (!im || im.count >= im.instanceMatrix.count) {
      const old = im;
      im = pool[k] = new THREE.InstancedMesh(near ? pool.geo : pool.lo, pool.mat, old ? old.count * 2 : 8);
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.frustumCulled = false; im.castShadow = near; im.count = 0; im.customDepthMaterial = depthMaterial('inst');
      if (old) { im.instanceMatrix.array.set(old.instanceMatrix.array); im.count = old.count; this.parent.remove(old); old.dispose(); }
      this.parent.add(im);
    }
    m.toArray(im.instanceMatrix.array, im.count++ * 16);
  }

  /** À appeler à chaque image, une fois la caméra et les objets en place. */
  update(cam) {
    for (const p of this.pools.values()) { if (p.near) p.near.count = 0; if (p.far) p.far.count = 0; }
    cam.updateMatrixWorld();
    _f.setFromProjectionMatrix(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    for (const it of this.items) {
      if (!it.visible) continue;
      it.obj.updateMatrix();
      for (const q of it.parts) {
        _I.multiplyMatrices(it.obj.matrix, q.m);
        // hors champ : inutile de le dessiner, sauf s'il projette une ombre
        if (!it.shadow && !_f.intersectsSphere(_s.copy(q.pool.geo.boundingSphere).applyMatrix4(_I))) continue;
        this._put(q.pool, it.shadow, _I);
      }
    }
    for (const p of this.pools.values()) for (const im of [p.near, p.far]) if (im) {
      im.visible = im.count > 0;
      if (im.visible) { const a = im.instanceMatrix; a.clearUpdateRanges(); a.addUpdateRange(0, im.count * 16); a.needsUpdate = true; }
    }
  }

  dispose() {
    for (const p of this.pools.values()) for (const im of [p.near, p.far]) if (im) { this.parent.remove(im); im.dispose(); }
    for (const m of this.mats.values()) m.dispose();
    this.pools.clear(); this.mats.clear(); this.items.clear();
  }
}
