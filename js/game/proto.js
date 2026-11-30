// Protocole binaire compact pour les données envoyées en continu (positions) ; le reste passe en JSON.
export const VERSION = 2;
export const F = { CROUCH: 1, ADS: 2, GROUND: 4, GLIDE: 8, RELOAD: 16, SPRINT: 32, USE: 64 };

const wrap = (a) => { a %= 6.283185; if (a > 3.141593) a -= 6.283185; if (a < -3.141593) a += 6.283185; return a; };
const i16 = (v) => Math.max(-32767, Math.min(32767, Math.round(v)));

/** Instantané hôte → clients : 13 octets par joueur vivant. */
export function encodeSnap(tMs, ents) {
  const n = ents.length, buf = new ArrayBuffer(6 + n * 13), dv = new DataView(buf);
  dv.setUint8(0, 1); dv.setUint32(1, tMs >>> 0, true); dv.setUint8(5, n);
  let o = 6;
  for (const e of ents) {
    dv.setUint8(o, e.id); dv.setUint8(o + 1, e.fl); dv.setUint8(o + 2, e.widx);
    dv.setInt16(o + 3, i16(e.x * 50), true); dv.setInt16(o + 5, i16(e.y * 50), true); dv.setInt16(o + 7, i16(e.z * 50), true);
    dv.setInt16(o + 9, i16(wrap(e.yaw) * 10000), true); dv.setInt8(o + 11, Math.max(-127, Math.min(127, Math.round(e.pitch * 80))));
    dv.setUint8(o + 12, (Math.max(0, Math.min(100, Math.ceil(e.hp))) & 127));
    o += 13;
  }
  return buf;
}

/**
 * Instantané complet envoyé à un client : entités (13 o), puis un octet de bouclier par entité,
 * puis les tirs à impact immédiat survenus depuis le dernier instantané (18 o chacun).
 * Les tirs voyagent ici en binaire plutôt qu'en JSON (~65 o) : c'est l'essentiel du trafic en combat.
 */
export const FIRE_BYTES = 18;
export function buildSnap(tMs, ents, fires) {
  const n = ents.length, nf = fires ? Math.min(255, fires.length) : 0;
  const head = new Uint8Array(encodeSnap(tMs, ents)), out = new Uint8Array(head.length + n + 1 + nf * FIRE_BYTES);
  out.set(head, 0);
  let o = head.length;
  for (let i = 0; i < n; i++) out[o++] = Math.max(0, Math.min(100, Math.ceil(ents[i].sh)));
  out[o++] = nf;
  const dv = new DataView(out.buffer);
  for (let i = 0; i < nf; i++, o += FIRE_BYTES) {
    const f = fires[i];
    dv.setUint8(o, f.id); dv.setUint8(o + 1, f.w);
    dv.setInt16(o + 2, i16(f.ox * 50), true); dv.setInt16(o + 4, i16(f.oy * 50), true); dv.setInt16(o + 6, i16(f.oz * 50), true);
    dv.setInt16(o + 8, i16(f.dx * 32767), true); dv.setInt16(o + 10, i16(f.dy * 32767), true); dv.setInt16(o + 12, i16(f.dz * 32767), true);
    dv.setUint16(o + 14, f.seed & 0xffff, true); dv.setUint16(o + 16, Math.max(0, Math.min(65535, Math.round(f.spread * 100))), true);
  }
  return out.buffer;
}

export function decodeSnap(dv) {
  const t = dv.getUint32(1, true), n = dv.getUint8(5), list = new Array(n), fires = [];
  let o = 6;
  const hasSh = dv.byteLength >= 6 + n * 14;
  for (let i = 0; i < n; i++) {
    list[i] = {
      id: dv.getUint8(o), fl: dv.getUint8(o + 1), widx: dv.getUint8(o + 2),
      x: dv.getInt16(o + 3, true) / 50, y: dv.getInt16(o + 5, true) / 50, z: dv.getInt16(o + 7, true) / 50,
      yaw: dv.getInt16(o + 9, true) / 10000, pitch: dv.getInt8(o + 11) / 80, hp: dv.getUint8(o + 12),
      sh: hasSh ? dv.getUint8(6 + n * 13 + i) : 0,
    };
    o += 13;
  }
  o = 6 + n * 14;
  if (dv.byteLength > o) {
    const nf = dv.getUint8(o++);
    for (let i = 0; i < nf && o + FIRE_BYTES <= dv.byteLength; i++, o += FIRE_BYTES) {
      fires.push({
        id: dv.getUint8(o), w: dv.getUint8(o + 1),
        ox: dv.getInt16(o + 2, true) / 50, oy: dv.getInt16(o + 4, true) / 50, oz: dv.getInt16(o + 6, true) / 50,
        dx: dv.getInt16(o + 8, true) / 32767, dy: dv.getInt16(o + 10, true) / 32767, dz: dv.getInt16(o + 12, true) / 32767,
        seed: dv.getUint16(o + 14, true), spread: dv.getUint16(o + 16, true) / 100,
      });
    }
  }
  return { t, list, fires };
}

/** État client → hôte : 12 octets. */
export function encodeState(seq, x, y, z, yaw, pitch, fl) {
  const buf = new ArrayBuffer(12), dv = new DataView(buf);
  dv.setUint8(0, 2); dv.setUint8(1, seq & 255);
  dv.setInt16(2, i16(x * 50), true); dv.setInt16(4, i16(y * 50), true); dv.setInt16(6, i16(z * 50), true);
  dv.setInt16(8, i16(wrap(yaw) * 10000), true); dv.setInt8(10, Math.max(-127, Math.min(127, Math.round(pitch * 80)))); dv.setUint8(11, fl);
  return buf;
}

export function decodeState(dv, e) {
  e.x = dv.getInt16(2, true) / 50; e.y = dv.getInt16(4, true) / 50; e.z = dv.getInt16(6, true) / 50;
  e.yaw = dv.getInt16(8, true) / 10000; e.pitch = dv.getInt8(10) / 80; e.fl = dv.getUint8(11);
}
