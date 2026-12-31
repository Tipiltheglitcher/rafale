// Studio de contrôle des modèles (dev.html?studio=…) : fond neutre, éclairage fixe, compte des triangles.
import * as THREE from 'three';
import { Character } from './models/character.js';
import { weaponMesh } from './models/weapons.js';
import { WLIST } from './data/weapons.js';
import { OUTFITS, HEADS, BACKS, WSKINS } from './data/cosmetics.js';
import { setFar, studioEnv } from './engine/geo.js';

export async function studio(q, canvas, info) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true });
  r.setSize(innerWidth, innerHeight, false); r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true;
  const s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, innerWidth / innerHeight, 0.05, 200), far = q.get('far') === '1';
  s.background = new THREE.Color(0x59626e); s.environment = studioEnv(r); s.environmentIntensity = 0.6;
  s.add(new THREE.HemisphereLight(0xdfe8ff, 0x4a4038, 0.8));
  const sun = new THREE.DirectionalLight(0xfff0dc, 2.2); sun.position.set(-4, 8, 7); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); s.add(sun);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9 });
  const kind = q.get('studio'), skin = q.get('skin') || 'standard', view = (d, y, x = 0) => { cam.position.set(x, y + d * 0.12, d); cam.lookAt(x, y, 0); };
  const floor = () => { const f = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: 0x6a717c, roughness: 1 })); f.rotation.x = -Math.PI / 2; f.receiveShadow = true; s.add(f); };
  const names = [];
  const pose = { speed: 0, moveAng: 0, pitch: 0, crouch: false, air: false, glide: false, ads: false, sprint: false, reload: false, dead: false };
  const person = (cos, x, z, wid, ry, st) => { const c = new Character({ outfit: 'recrue', head: 'none', back: 'none', wskin: skin, tone: 1, hair: 0, ...cos }); c.setWeapon(wid); c.root.position.set(x, 0, z); c.root.rotation.y = ry; for (let i = 0; i < 40; i++) c.update(0.03, { ...pose, ...st }); if (far) c.setFar(true); s.add(c.root); return c; };
  if (kind === 'weapons') { WLIST.forEach((w, i) => { const m = weaponMesh(w.id, q.get('skin') || WSKINS[i % WSKINS.length].id); m.position.set((i % 4) * 1.15 - 1.75, 1.2 - ((i / 4) | 0) * 0.55, 0); m.rotation.y = Math.PI / 2; if (far) setFar(m, true); s.add(m); names.push(w.id + ' ' + m.geometry.attributes.position.count / 3); }); view(5.6, 0.1); }
  else if (kind === 'weapon') { const m = weaponMesh(q.get('id') || 'mistral', skin); m.rotation.set(0, Math.PI / 2 + 0.5, 0); s.add(m); view(2, 0.02); }
  else if (kind === 'chars') { floor(); const n = +(q.get('from') || 0), st = [{}, { speed: 5 }, { ads: true }, { crouch: true }, { speed: 7, sprint: true }, { reload: true }, { glide: true, air: true }, { air: true }]; OUTFITS.slice(n, n + 8).forEach((o, i) => person({ outfit: o.id, head: HEADS[(i + n) % HEADS.length].id, back: BACKS[(i + n) % BACKS.length].id, tone: i % 6, hair: i % 6 }, i * 1.15 - 4, 0, WLIST[(i + n) % WLIST.length].id, Math.PI + 0.35, q.get('pose') ? st[i] : {})); view(11, 1); }
  else if (kind === 'heads') { HEADS.forEach((h, i) => { const c = person({ head: h.id, tone: i % 6, hair: i % 6, outfit: OUTFITS[i % OUTFITS.length].id }, (i % 8) * 0.62 - 2.17, 0, null, Math.PI + 0.45); c.root.position.y = i < 8 ? 0 : -0.75; c.root.position.z = i < 8 ? 0 : 0.3; }); view(4.6, 1.35); }
  else if (kind === 'backs') { floor(); BACKS.forEach((b, i) => person({ back: b.id, outfit: OUTFITS[(i * 2) % OUTFITS.length].id }, i * 1.15 - 4, 0, 'p9', 0.5)); view(11, 1); }
  else if (kind === 'props' || kind === 'loot') {
    floor();
    const M = kind === 'props' ? await import('./models/props.js') : await import('./models/loot.js');
    const list = kind === 'props' ? M.propList(far) : M.lootList(far), per = +(q.get('per') || 5), gap = kind === 'props' ? +(q.get('gap') || 7) : 0.8;
    const from = +(q.get('from') || 0);
    list.slice(from, from + per * 2).forEach(([n, m], i) => { m.position.x += ((i % per) - (per - 1) / 2) * gap; m.position.z -= ((i / per) | 0) * gap; m.castShadow = m.receiveShadow = true; s.add(m); names.push(n + ' ' + m.geometry.attributes.position.count / 3); });
    if (kind === 'props') view(+(q.get('d') || 40), +(q.get('y') || 3)); else view(4.5, 0.2);
  }
  r.render(s, cam);
  info.textContent = `${r.info.render.triangles} triangles — ${names.join(', ')}`;
}
