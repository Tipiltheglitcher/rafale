// Synthèse des sons du jeu : chaque recette calcule un tampon d'échantillons (aucun fichier audio à télécharger).
// Module pur (ni Web Audio, ni DOM) : engine/audio.js met les tampons en cache et les joue.
import { mulberry32 } from '../core/util.js';

const TAU = Math.PI * 2;

/** Tampon de travail avec les briques de base : bruit filtré, son balayé, résonances, échos, saturation. */
class Mix {
  constructor(sr, dur, rng) { this.sr = sr; this.n = Math.ceil(sr * dur); this.d = new Float32Array(this.n); this.r = rng; }

  /** Bruit filtré (type lp/bp/hp) à décroissance exponentielle ; la fréquence glisse de f0 à f1. */
  noise({ t = 0, a = 0.0008, tau, amp = 1, type = 'lp', f0, f1 = f0, ft = tau, q = 0.7 }) {
    const { sr, d, r } = this, i0 = (t * sr) | 0, i1 = Math.min(this.n, i0 + ((a + tau * 7) * sr) | 0), k = 1 / q, max = sr * 0.45;
    const de = Math.exp(-1 / (tau * sr)), an = Math.max(1, a * sr);
    let s1 = 0, s2 = 0, e = 1, a1 = 0, a2 = 0, a3 = 0;
    for (let i = i0; i < i1; i++) {
      const j = i - i0;
      if ((j & 15) === 0) {
        const g = Math.tan(Math.PI * Math.min(max, f1 + (f0 - f1) * Math.exp(-j / (ft * sr))) / sr);
        a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2;
      }
      const x = r() * 2 - 1, v3 = x - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3;
      s1 = 2 * v1 - s1; s2 = 2 * v2 - s2;
      if (j > an) e *= de;
      d[i] += (type === 'lp' ? v2 : type === 'bp' ? v1 * k : x - k * v1 - v2) * e * (j < an ? j / an : 1) * amp;
    }
    return this;
  }

  /** Oscillateur dont la hauteur glisse de f0 à f1. fm = [rapport, indice] ajoute une modulation de fréquence. */
  tone({ t = 0, a = 0.001, tau, hold = 0, amp = 1, f0, f1 = f0, ft = tau, fm = null, shape = 'sin', vib = 0, vf = 6 }) {
    const { sr, d } = this, i0 = (t * sr) | 0, i1 = Math.min(this.n, i0 + ((a + hold + tau * 7) * sr) | 0);
    const de = Math.exp(-1 / (tau * sr)), an = Math.max(1, a * sr), hn = an + hold * sr;
    let p = 0, pm = 0, e = 1;
    for (let i = i0; i < i1; i++) {
      const j = i - i0;
      let f = f1 + (f0 - f1) * Math.exp(-j / (ft * sr));
      if (vib) f *= 1 + vib * Math.sin((TAU * vf * j) / sr);
      p += (TAU * f) / sr;
      if (j > hn) e *= de;
      let s;
      if (fm) { pm += (TAU * f * fm[0]) / sr; s = Math.sin(p + fm[1] * e * Math.sin(pm)); } else s = Math.sin(p);
      if (shape === 'tri') s = Math.asin(s) * 0.6366; else if (shape === 'soft') s = Math.tanh(s * 2.5);
      d[i] += s * e * (j < an ? j / an : 1) * amp;
    }
    return this;
  }

  /** Résonances d'un objet frappé : liste de [fréquence, durée, niveau]. */
  modes(t, amp, list, jit = 0.02) {
    for (const [f, tau, a] of list) this.tone({ t, a: 0.0004, tau, amp: amp * a, f0: f * (1 + (this.r() * 2 - 1) * jit) });
    return this;
  }

  /** Clic mécanique : choc sec + petite résonance métallique. */
  click(t, amp, f = 2600, tau = 0.012) {
    this.noise({ t, a: 0.0003, tau: 0.004, amp: amp * 0.9, type: 'bp', f0: f * 1.4, q: 0.8 });
    return this.modes(t, amp * 0.34, [[f, tau, 1], [f * 1.53, tau * 0.7, 0.7], [f * 2.31, tau * 0.45, 0.45], [f * 0.31, tau * 1.2, 0.8]], 0.05);
  }

  /** Frottement (tissu, glissière) : bruit à montée et descente douces. */
  rub(t, dur, amp, f0, f1 = f0, q = 1) { return this.noise({ t, a: dur * 0.45, tau: dur * 0.16, ft: dur * 0.5, amp, type: 'bp', f0, f1, q }); }

  /** Grains : une multitude de minuscules craquements (neige, gravier, débris). */
  grains(t, dur, n, amp, f0, f1, tau = 0.003) {
    for (let i = 0; i < n; i++) {
      const u = this.r();
      this.noise({ t: t + u * dur, a: 0.0004, tau: tau * (0.5 + this.r()), amp: amp * (0.3 + this.r() * 0.7) * (1 - u * 0.6), type: 'bp', f0: f0 + (f1 - f0) * this.r(), q: 1.4 });
    }
    return this;
  }

  /** Échos étouffés des façades et du relief. */
  echoes(list, fc = 1800) {
    const { sr, d, n } = this, src = d.slice(), k = 1 - Math.exp((-TAU * fc) / sr);
    for (const [dt, g] of list) {
      const o = (dt * sr) | 0;
      let y = 0;
      for (let i = o; i < n; i++) { y += (src[i - o] - y) * k; d[i] += y * g; }
    }
    return this;
  }

  lowpass(fc) { const { d, n, sr } = this, k = 1 - Math.exp((-TAU * fc) / sr); let y = 0; for (let i = 0; i < n; i++) { y += (d[i] - y) * k; d[i] = y; } return this; }

  drive(k) { const { d, n } = this, m = 1 / Math.tanh(k); for (let i = 0; i < n; i++) d[i] = Math.tanh(d[i] * k) * m; return this; }

  /** Retire le continu, ramène la crête à `peak` et adoucit la fin du tampon. */
  done(peak = 1) {
    const { d, n, sr } = this, k = 1 - Math.exp((-TAU * 22) / sr), f = Math.min(n, (sr * 0.02) | 0);
    let y = 0, m = 1e-6;
    for (let i = 0; i < n; i++) { y += (d[i] - y) * k; d[i] -= y; const v = Math.abs(d[i]); if (v > m) m = v; }
    for (let i = 0; i < n; i++) d[i] *= peak / m;
    for (let i = 0; i < f; i++) d[n - 1 - i] *= i / f;
    return d;
  }
}

// ---------------------------------------------------------------- armes
// crack = claquement initial · blast = [f0, f1, durée] du souffle · body = [f0, f1, durée, niveau] du coup grave
// tail = [fréquence, durée, niveau] de la traîne · mech = [retard, niveau, fréquence] de la culasse · dr = saturation
const GUN = {
  p9: { len: 0.45, crack: 1, blast: [7500, 1300, 0.022], body: [230, 85, 0.03, 0.75], tail: [1500, 0.07, 0.16], mech: [0.035, 0.2, 3100], dr: 2.2 },
  rex: { len: 0.95, crack: 1.1, blast: [6200, 700, 0.045], body: [170, 44, 0.075, 1.25], tail: [950, 0.17, 0.3], mech: [0.07, 0.13, 1700], dr: 3 },
  guepe: { len: 0.32, crack: 0.8, blast: [8800, 2100, 0.014], body: [270, 120, 0.02, 0.55], tail: [2100, 0.045, 0.13], mech: [0.022, 0.26, 3900], dr: 1.9 },
  frelon: { len: 0.4, crack: 0.8, blast: [7000, 1500, 0.018], body: [225, 90, 0.028, 0.75], tail: [1600, 0.06, 0.15], mech: [0.03, 0.24, 2900], dr: 2.1 },
  vecteur: { len: 0.45, crack: 0.55, blast: [4600, 900, 0.024], body: [185, 66, 0.042, 1.05], tail: [1050, 0.075, 0.16], mech: [0.036, 0.24, 2200], dr: 2.1 },
  mistral: { len: 0.6, crack: 1.2, blast: [8200, 1200, 0.026], body: [205, 70, 0.038, 0.95], tail: [1700, 0.11, 0.24], mech: [0.036, 0.2, 2700], dr: 2.6 },
  kodiak: { len: 0.75, crack: 1.1, blast: [5800, 760, 0.036], body: [165, 50, 0.06, 1.25], tail: [1150, 0.14, 0.28], mech: [0.048, 0.24, 1900], dr: 3 },
  faucon: { len: 0.55, crack: 1.3, blast: [9400, 1700, 0.02], body: [245, 88, 0.03, 0.8], tail: [2200, 0.1, 0.21], mech: [0.03, 0.18, 3400], dr: 2.4 },
  brise: { len: 1.15, crack: 0.9, blast: [5200, 480, 0.065], body: [135, 38, 0.105, 1.45], tail: [800, 0.22, 0.38], mech: null, dr: 3.4 },
  tempete: { len: 0.85, crack: 0.9, blast: [5800, 640, 0.048], body: [155, 46, 0.078, 1.25], tail: [950, 0.15, 0.3], mech: [0.07, 0.24, 1600], dr: 3 },
  chasseur: { len: 0.95, crack: 1.5, blast: [7400, 860, 0.036], body: [175, 50, 0.065, 1.15], tail: [1350, 0.2, 0.33], mech: [0.055, 0.17, 2100], dr: 3 },
  longuevue: { len: 1.7, crack: 1.9, blast: [7000, 420, 0.06], body: [130, 32, 0.12, 1.5], tail: [900, 0.38, 0.42], mech: null, dr: 3.6 },
  titan: { len: 0.6, crack: 1, blast: [5400, 880, 0.032], body: [160, 54, 0.05, 1.2], tail: [1200, 0.1, 0.24], mech: [0.04, 0.34, 1500], dr: 3 },
};
const ECHO = [[0.071, 0.2], [0.127, 0.15], [0.213, 0.11], [0.331, 0.07]];

function gun(sr, r, id) {
  const G = GUN[id], m = new Mix(sr, G.len, r), j = () => 0.94 + r() * 0.12;
  m.noise({ a: 0.0002, tau: 0.0016, amp: G.crack * 1.1, type: 'hp', f0: 2200 });
  m.noise({ a: 0.0005, tau: G.blast[2], ft: G.blast[2] * 0.6, amp: 1.15, f0: G.blast[0] * j(), f1: G.blast[1] * j() });
  m.noise({ a: 0.0008, tau: G.blast[2] * 1.7, amp: 0.55, type: 'bp', f0: G.blast[1] * 0.75 * j(), q: 0.9 });
  m.tone({ a: 0.0008, tau: G.body[2], ft: G.body[2] * 0.45, amp: G.body[3], f0: G.body[0] * j(), f1: G.body[1] });
  m.drive(G.dr);
  m.noise({ t: 0.008, a: 0.012, tau: G.tail[1], amp: G.tail[2], f0: G.tail[0] * 1.5, f1: G.tail[0] * 0.45, ft: G.tail[1] * 1.6 });
  if (G.mech) { m.click(G.mech[0] * j(), G.mech[1], G.mech[2] * j()); m.click(G.mech[0] * 1.8 * j(), G.mech[1] * 0.6, G.mech[2] * 0.72 * j()); }
  return m.echoes(ECHO.slice(0, G.len > 0.8 ? 4 : 2).map(([t, g]) => [t * j(), g * 0.55]), 1500).done();
}

/** Tir lointain : claquement adouci, coup grave et long roulement. */
function gunFar(sr, r, id) {
  const G = GUN[id], heavy = G.body[3], m = new Mix(sr, 1 + heavy * 0.5, r);
  m.noise({ a: 0.003, tau: G.blast[2] * 1.5, amp: 0.8, f0: G.blast[0] * 0.3, f1: G.blast[1] * 0.6 });
  m.tone({ a: 0.003, tau: G.body[2] * 1.6, ft: G.body[2] * 0.6, amp: heavy, f0: G.body[0] * 0.8, f1: G.body[1] });
  m.drive(1.6);
  m.noise({ t: 0.03, a: 0.05, tau: 0.13 + heavy * 0.12, amp: 0.34, f0: 1000, f1: 260, ft: 0.25 });
  return m.echoes([[0.09, 0.4], [0.17, 0.32], [0.29, 0.24], [0.46, 0.15]], 900).done();
}

const SPECIAL = {
  volcan(sr, r) {
    const m = new Mix(sr, 1.7, r);
    m.noise({ a: 0.002, tau: 0.09, amp: 1.2, f0: 3000, f1: 350 }).tone({ a: 0.002, tau: 0.15, ft: 0.06, amp: 1.2, f0: 125, f1: 38 }).drive(2.4);
    m.noise({ t: 0.03, a: 0.1, tau: 0.3, amp: 0.75, type: 'bp', f0: 2600, f1: 600, q: 0.6, ft: 0.4 });
    return m.noise({ t: 0.03, a: 0.06, tau: 0.34, amp: 0.55, f0: 520, f1: 160 }).echoes([[0.13, 0.2], [0.27, 0.12]], 1200).done();
  },
  mortier(sr, r) {
    const m = new Mix(sr, 0.75, r);
    m.tone({ a: 0.001, tau: 0.075, ft: 0.03, amp: 1.2, f0: 330, f1: 108 }).modes(0, 0.55, [[214, 0.09, 1], [402, 0.055, 0.7], [688, 0.03, 0.4]]);
    m.noise({ a: 0.001, tau: 0.03, amp: 0.85, f0: 2600, f1: 500 }).drive(1.8);
    return m.click(0.13, 0.22, 1500).noise({ t: 0.01, a: 0.02, tau: 0.12, amp: 0.2, f0: 900, f1: 300 }).done();
  },
  eclair(sr, r) {
    const m = new Mix(sr, 1.5, r);
    m.noise({ a: 0.0003, tau: 0.02, amp: 1.1, f0: 14000, f1: 2500 });
    m.tone({ a: 0.001, tau: 0.13, ft: 0.05, amp: 0.7, f0: 3200, f1: 150, fm: [1.41, 5] });
    m.tone({ a: 0.001, tau: 0.17, ft: 0.05, amp: 1.05, f0: 210, f1: 38 }).drive(2.4);
    for (let i = 0; i < 24; i++) m.noise({ t: 0.05 + r() ** 1.6 * 0.75, a: 0.0003, tau: 0.004 + r() * 0.007, amp: 0.32 * r(), type: 'bp', f0: 2500 + r() * 5500, q: 2 });
    return m.tone({ t: 0.03, a: 0.02, tau: 0.3, amp: 0.15, f0: 1250, f1: 420, ft: 0.35, fm: [2.76, 2] }).echoes([[0.11, 0.25], [0.24, 0.16], [0.41, 0.1]], 2200).done();
  },
  nova(sr, r) {
    const m = new Mix(sr, 0.42, r), k = 0.96 + r() * 0.08;
    m.tone({ a: 0.0008, tau: 0.04, ft: 0.022, amp: 0.8, f0: 1900 * k, f1: 230, fm: [1.5, 2.4] });
    m.tone({ a: 0.001, tau: 0.04, ft: 0.02, amp: 0.85, f0: 240, f1: 72 }).noise({ a: 0.0004, tau: 0.012, amp: 0.55, type: 'bp', f0: 5200, f1: 1800, q: 0.8 }).drive(1.9);
    return m.tone({ t: 0.02, a: 0.01, tau: 0.055, amp: 0.13, f0: 880 * k, f1: 520 }).done();
  },
};

// ---------------------------------------------------------------- pas, réception, impacts
export const SURFACES = ['concrete', 'metal', 'wood', 'dirt', 'sand', 'snow', 'water'];
const METAL = [[318, 0.05, 0.6], [742, 0.06, 0.8], [1287, 0.045, 0.6], [2130, 0.03, 0.4], [3380, 0.018, 0.25]];
const WOOD = [[142, 0.035, 1], [268, 0.026, 0.7], [455, 0.016, 0.45], [820, 0.009, 0.25]];

const STEP = {
  concrete: (m) => m.noise({ tau: 0.009, amp: 0.8, type: 'bp', f0: 1900, f1: 1100, q: 0.7 }).noise({ t: 0.035, a: 0.008, tau: 0.016, amp: 0.28, type: 'bp', f0: 3000, q: 0.8 }),
  metal: (m) => m.modes(0, 0.36, METAL, 0.06).noise({ tau: 0.008, amp: 0.6, type: 'bp', f0: 2600, q: 0.8 }),
  wood: (m) => m.modes(0, 0.6, WOOD, 0.08).noise({ tau: 0.008, amp: 0.45, type: 'bp', f0: 1300, q: 0.8 }),
  dirt: (m) => m.noise({ a: 0.004, tau: 0.02, amp: 0.7, f0: 900, f1: 400 }).rub(0.005, 0.09, 0.42, 4200, 2600, 0.7).grains(0.01, 0.07, 7, 0.32, 1800, 5000),
  sand: (m) => m.noise({ a: 0.008, tau: 0.028, amp: 0.6, f0: 1100, f1: 500 }).rub(0.005, 0.12, 0.62, 3000, 1900, 0.6),
  snow: (m) => m.noise({ a: 0.01, tau: 0.03, amp: 0.45, f0: 700, f1: 380 }).grains(0, 0.12, 42, 0.7, 900, 3400, 0.004),
  water: (m) => {
    m.noise({ a: 0.006, tau: 0.05, amp: 0.7, type: 'bp', f0: 1500, f1: 700, q: 0.6 }).rub(0.02, 0.2, 0.38, 3800, 2200, 0.6);
    for (let i = 0; i < 6; i++) { const f = 420 + m.r() * 900; m.tone({ t: 0.03 + m.r() * 0.16, a: 0.003, tau: 0.014, amp: 0.2, f0: f, f1: f * 1.7, ft: 0.03 }); }
  },
};
const thump = (m, amp, f = 95) => m.tone({ a: 0.002, tau: 0.02, ft: 0.012, amp, f0: f * 1.5, f1: f * 0.6 });

const IMPACT = {
  concrete: (m) => m.noise({ tau: 0.008, amp: 1, type: 'bp', f0: 3400, f1: 1500, q: 0.6 }).grains(0.015, 0.16, 10, 0.3, 2200, 6000),
  metal: (m) => m.noise({ tau: 0.004, amp: 0.9, type: 'hp', f0: 3000 }).modes(0, 0.45, [[1420, 0.07, 1], [2390, 0.09, 0.8], [3870, 0.055, 0.6], [5610, 0.035, 0.4]], 0.12),
  wood: (m) => m.modes(0, 0.7, [[310, 0.022, 1], [590, 0.016, 0.8], [1150, 0.009, 0.5]], 0.1).noise({ tau: 0.007, amp: 0.8, type: 'bp', f0: 2200, q: 0.7 }).grains(0.01, 0.07, 6, 0.25, 1500, 4000),
  dirt: (m) => m.noise({ a: 0.001, tau: 0.024, amp: 1, f0: 1500, f1: 350 }).grains(0.02, 0.14, 8, 0.2, 1200, 3600),
  sand: (m) => m.noise({ a: 0.001, tau: 0.03, amp: 0.9, f0: 2200, f1: 500 }).rub(0.01, 0.16, 0.35, 3600, 2200, 0.6),
  snow: (m) => m.noise({ a: 0.002, tau: 0.03, amp: 0.9, f0: 1100, f1: 320 }).grains(0.01, 0.12, 14, 0.25, 900, 2800),
  water: (m) => { m.noise({ a: 0.002, tau: 0.045, amp: 0.9, type: 'bp', f0: 1900, f1: 800, q: 0.6 }); m.tone({ t: 0.02, a: 0.004, tau: 0.03, amp: 0.5, f0: 420, f1: 1050, ft: 0.05 }); },
};

// ---------------------------------------------------------------- recettes : [durée, fonction(mix), crête, variantes]
const R = {
  boom: [2.6, (m) => {
    m.noise({ a: 0.0006, tau: 0.12, amp: 1.3, f0: 6500, f1: 420, ft: 0.06 }).tone({ a: 0.002, tau: 0.3, ft: 0.11, amp: 1.5, f0: 105, f1: 25 }).drive(3.2);
    m.noise({ t: 0.03, a: 0.05, tau: 0.42, amp: 0.7, f0: 900, f1: 130, ft: 0.45 }).grains(0.18, 1.1, 26, 0.13, 900, 4200, 0.007);
    m.echoes([[0.16, 0.22], [0.31, 0.15], [0.52, 0.1]], 700);
  }, 1, 2],
  boomfar: [3, (m) => {
    m.tone({ a: 0.012, tau: 0.35, ft: 0.15, amp: 1.2, f0: 75, f1: 27 }).noise({ a: 0.01, tau: 0.3, amp: 0.9, f0: 700, f1: 120 }).drive(1.6);
    m.noise({ t: 0.08, a: 0.15, tau: 0.45, amp: 0.45, f0: 320, f1: 100 }).echoes([[0.21, 0.4], [0.44, 0.28], [0.75, 0.16]], 420);
  }],
  whiz: [0.32, (m) => { m.noise({ a: 0.0003, tau: 0.003, amp: 0.8, type: 'hp', f0: 3500 }); m.noise({ a: 0.012, tau: 0.045, amp: 0.7, type: 'bp', f0: 5200, f1: 1100, q: 3, ft: 0.06 }); }, 1, 3],

  // rechargement et maniement
  magout: [0.3, (m) => m.click(0, 0.7, 2300).rub(0.02, 0.12, 0.3, 1500, 900, 1.5).click(0.12, 0.35, 1100, 0.02)],
  magin: [0.3, (m) => { m.rub(0, 0.08, 0.25, 1100, 1700, 1.5).click(0.075, 1, 1250, 0.022).click(0.1, 0.55, 2700); thump(m, 0, 120); m.tone({ t: 0.075, tau: 0.018, amp: 0.6, f0: 210, f1: 110 }); }],
  bolt: [0.36, (m) => m.click(0, 0.6, 2100).rub(0.01, 0.1, 0.32, 2300, 1500, 2).click(0.13, 1, 1700, 0.02).click(0.145, 0.5, 3300)],
  pump: [0.48, (m) => m.rub(0, 0.12, 0.4, 1300, 800, 1.2).click(0.09, 0.8, 980, 0.026).rub(0.19, 0.12, 0.4, 900, 1500, 1.2).click(0.28, 1, 1350, 0.026).click(0.3, 0.4, 2900)],
  shell: [0.22, (m) => m.rub(0, 0.06, 0.25, 1500, 2100, 1.5).click(0.05, 0.8, 880, 0.02).click(0.075, 0.45, 2200), 0.9, 3],
  tube: [0.5, (m) => m.rub(0, 0.2, 0.4, 700, 1100, 1.5).modes(0.2, 0.6, [[176, 0.06, 1], [392, 0.04, 0.6], [905, 0.025, 0.4]]).click(0.2, 0.7, 760, 0.03)],
  cellout: [0.4, (m) => m.tone({ a: 0.004, tau: 0.09, ft: 0.12, amp: 0.5, f0: 900, f1: 130, fm: [2, 1.5] }).noise({ a: 0.01, tau: 0.06, amp: 0.4, type: 'hp', f0: 3800 }).click(0.02, 0.5, 1900)],
  cellin: [0.6, (m) => m.click(0, 0.8, 1500, 0.02).tone({ t: 0.03, a: 0.22, tau: 0.06, ft: 0.16, amp: 0.45, f0: 160, f1: 980, fm: [2, 1.5] })],
  draw: [0.3, (m) => m.rub(0, 0.16, 0.6, 1700, 900, 0.7).click(0.11, 0.42, 1900).click(0.15, 0.24, 2900), 1, 2],
  ads: [0.16, (m) => m.rub(0, 0.1, 0.6, 1500, 1000, 0.7).click(0.05, 0.1, 2400), 1, 2],
  empty: [0.12, (m) => m.click(0, 1, 2500, 0.01).click(0.018, 0.4, 3800, 0.006)],
  lowmag: [0.1, (m) => m.modes(0, 1, [[2850, 0.018, 1], [4300, 0.01, 0.5]])],
  casing: [0.5, (m) => { let t = 0, a = 1; for (let i = 0; i < 4; i++) { m.modes(t, a * 0.6, [[4650, 0.03, 1], [6900, 0.02, 0.6], [3120, 0.02, 0.4]], 0.05); t += 0.13 * a + 0.02 + m.r() * 0.02; a *= 0.55; } }, 1, 3],

  // joueur
  jump: [0.25, (m) => { STEP.dirt(m); m.rub(0, 0.18, 0.7, 800, 1400, 0.7); }],
  hurt: [0.35, (m) => { m.tone({ a: 0.001, tau: 0.045, ft: 0.02, amp: 1.1, f0: 230, f1: 68 }).noise({ a: 0.001, tau: 0.025, amp: 0.8, f0: 1700, f1: 380 }).drive(1.8); m.rub(0.02, 0.12, 0.25, 900, 600, 0.8); }, 1, 3],
  death: [1.5, (m) => { m.tone({ a: 0.002, tau: 0.25, ft: 0.12, amp: 1.1, f0: 170, f1: 36 }).noise({ a: 0.002, tau: 0.05, amp: 0.6, f0: 1100, f1: 200 }).drive(1.8); m.tone({ t: 0.05, a: 0.05, tau: 0.35, ft: 0.6, amp: 0.3, f0: 330, f1: 98, shape: 'tri' }).tone({ t: 0.05, a: 0.05, tau: 0.35, ft: 0.6, amp: 0.22, f0: 392, f1: 104, shape: 'tri' }); }],
  shield: [0.35, (m) => m.modes(0, 0.5, [[1860, 0.05, 1], [2790, 0.04, 0.7], [4210, 0.025, 0.5]], 0.06).tone({ a: 0.001, tau: 0.045, ft: 0.03, amp: 0.45, f0: 900, f1: 320, fm: [1.5, 1.2] }).noise({ tau: 0.012, amp: 0.4, type: 'hp', f0: 4500 }), 1, 3],
  shieldbreak: [1, (m) => {
    m.noise({ a: 0.0005, tau: 0.05, amp: 0.8, type: 'hp', f0: 2600 }).tone({ a: 0.001, tau: 0.15, ft: 0.12, amp: 0.75, f0: 1500, f1: 90, fm: [1.41, 3] });
    for (let i = 0; i < 20; i++) m.modes(0.01 + m.r() ** 1.5 * 0.45, 0.2 * (0.4 + m.r()), [[2200 + m.r() * 5200, 0.035, 1]]);
  }],
  heart: [0.55, (m) => m.tone({ a: 0.008, tau: 0.045, ft: 0.03, amp: 1, f0: 88, f1: 44 }).tone({ t: 0.17, a: 0.008, tau: 0.05, ft: 0.03, amp: 0.7, f0: 76, f1: 40 })],
  medic: [0.9, (m) => m.rub(0, 0.25, 0.5, 2600, 1500, 0.8).rub(0.3, 0.3, 0.55, 1500, 3200, 0.8).click(0.02, 0.3, 1800).rub(0.62, 0.2, 0.4, 2300, 1700, 0.8)],
  charge: [1.7, (m) => m.click(0, 0.4, 1700).tone({ a: 1.2, tau: 0.06, ft: 0.8, amp: 0.5, f0: 170, f1: 720, fm: [2, 1.6] }).tone({ a: 1.2, tau: 0.06, ft: 0.8, amp: 0.25, f0: 340, f1: 1450, vib: 0.01, vf: 14 })],
  healed: [0.9, (m) => [523, 659, 784, 1047].forEach((f, i) => m.tone({ t: i * 0.065, a: 0.004, tau: 0.14, amp: 0.5, f0: f }).tone({ t: i * 0.065, a: 0.004, tau: 0.07, amp: 0.14, f0: f * 2 }))],
  canopy: [0.7, (m) => { m.noise({ a: 0.02, tau: 0.09, amp: 1, f0: 1300, f1: 300 }); for (let i = 0; i < 5; i++) m.rub(0.08 + i * 0.075, 0.07, 0.45 - i * 0.07, 1000, 700, 0.7); }],

  // retours de tir et interface
  hit: [0.09, (m) => m.noise({ tau: 0.004, amp: 0.6, type: 'bp', f0: 3200, q: 1 }).tone({ a: 0.0006, tau: 0.012, ft: 0.008, amp: 0.8, f0: 1750, f1: 1050, shape: 'tri' })],
  head: [0.3, (m) => m.noise({ tau: 0.004, amp: 0.5, type: 'hp', f0: 4000 }).modes(0, 0.8, [[2350, 0.045, 1], [3530, 0.03, 0.6], [5900, 0.015, 0.3]], 0)],
  kill: [0.65, (m) => { m.tone({ tau: 0.03, ft: 0.012, amp: 0.8, f0: 260, f1: 90 }); [[0, 880], [0.075, 1319]].forEach(([t, f]) => m.tone({ t, a: 0.002, tau: 0.09, amp: 0.55, f0: f }).tone({ t, a: 0.002, tau: 0.04, amp: 0.2, f0: f * 3 })); }],
  pickup: [0.25, (m) => m.rub(0, 0.09, 0.6, 1300, 2300, 0.8).click(0.06, 0.5, 1700), 1, 2],
  pickgun: [0.42, (m) => m.rub(0, 0.12, 0.5, 1100, 1900, 0.8).click(0.08, 0.8, 1300, 0.022).click(0.17, 0.7, 2300)],
  picklight: [0.35, (m) => m.grains(0, 0.1, 9, 0.5, 2500, 6000, 0.004).modes(0.03, 0.35, [[3900, 0.02, 1], [5300, 0.018, 0.7]]).click(0.09, 0.4, 1500)],
  warn: [0.4, (m) => m.tone({ a: 0.004, tau: 0.03, hold: 0.07, amp: 0.6, f0: 620, shape: 'soft' }).tone({ t: 0.15, a: 0.004, tau: 0.03, hold: 0.07, amp: 0.6, f0: 494, shape: 'soft' })],
  zone: [2.6, (m) => { for (const [t, f] of [[0, 174], [0.55, 130.8]]) for (const [k, a] of [[1, 0.6], [1.5, 0.3], [2, 0.3], [3.01, 0.13], [0.5, 0.4]]) m.tone({ t, a: 0.06, hold: 0.25, tau: 0.28, amp: a, f0: f * k, vib: 0.004, vf: 5 }); }],
  click: [0.08, (m) => m.noise({ tau: 0.002, amp: 0.5, type: 'bp', f0: 3000, q: 0.8 }).tone({ a: 0.0006, tau: 0.011, ft: 0.01, amp: 0.7, f0: 1300, f1: 820 })],
  buy: [0.8, (m) => [[0, 988], [0.075, 1319], [0.15, 1976]].forEach(([t, f]) => m.modes(t, 0.45, [[f, 0.11, 1], [f * 2.01, 0.06, 0.4], [f * 3.9, 0.025, 0.25]], 0))],
  win: [3.4, (m) => {
    [[0, 392], [0.15, 523.3], [0.3, 659.3], [0.45, 784]].forEach(([t, f]) => brass(m, t, f, 0.1, 0.12, 0.5));
    [[523.3, 0.42], [659.3, 0.36], [784, 0.36], [1046.5, 0.28], [261.6, 0.4]].forEach(([f, a]) => brass(m, 0.68, f, 1, 0.35, a));
    m.noise({ t: 0.68, a: 0.002, tau: 0.5, amp: 0.13, type: 'hp', f0: 5000 }).tone({ t: 0.68, a: 0.002, tau: 0.2, ft: 0.06, amp: 0.7, f0: 130, f1: 60 });
  }],
  lose: [2.8, (m) => { [[0, 392], [0.32, 349.2], [0.64, 311.1]].forEach(([t, f]) => brass(m, t, f, 0.18, 0.12, 0.45)); [[261.6, 0.42], [311.1, 0.32], [196, 0.4]].forEach(([f, a]) => brass(m, 0.98, f, 0.6, 0.35, a)); }],

  // évènements d'ambiance (joués au loin, à des endroits aléatoires)
  gull: [1.7, (m) => { const n = 2 + ((m.r() * 3) | 0), f = 1150 + m.r() * 350; for (let i = 0; i < n; i++) m.tone({ t: i * 0.36, a: 0.04, hold: 0.07, tau: 0.045, ft: 0.12, amp: 0.7, f0: f * 1.45, f1: f * 0.85, fm: [1, 1.3], vib: 0.02, vf: 28 }); }, 1, 3],
  horn: [4, (m) => { for (const [f, a] of [[87, 1], [110, 0.7], [174, 0.4], [261, 0.18]]) m.tone({ a: 0.25, hold: 1.7, tau: 0.35, amp: a * 0.5, f0: f, fm: [1, 0.9] }); m.lowpass(520); }],
  clank: [1.6, (m) => { m.modes(0, 0.7, [[212, 0.28, 1], [487, 0.22, 0.7], [903, 0.14, 0.5], [1530, 0.08, 0.3]], 0.1); m.modes(0.16 + m.r() * 0.2, 0.35, [[236, 0.22, 1], [531, 0.16, 0.7], [1010, 0.1, 0.4]], 0.1); }, 1, 2],
  hawk: [1.5, (m) => m.tone({ a: 0.05, hold: 0.45, tau: 0.13, ft: 0.4, amp: 0.7, f0: 2900, f1: 1750, fm: [0.5, 0.7], vib: 0.012, vf: 34 })],
  gust: [3.8, (m) => m.noise({ a: 1.3, tau: 0.34, amp: 1, type: 'bp', f0: 260, f1: 760, q: 1.6, ft: 1.3 }).noise({ a: 1.4, tau: 0.32, amp: 0.4, type: 'bp', f0: 900, f1: 2100, q: 0.8, ft: 1.4 }), 1, 2],
  creak: [1.6, (m) => { let t = 0; for (let i = 0; i < 26; i++) { m.modes(t, 0.35 * Math.sin(((i + 1) / 27) * Math.PI), [[190 + i * 5, 0.02, 1], [512 + i * 9, 0.014, 0.6], [1180, 0.007, 0.3]], 0.04); t += 0.022 + m.r() * 0.04; } }, 1, 2],
  bird: [1.6, (m) => { const f = 2100 + m.r() * 1900, n = 3 + ((m.r() * 5) | 0), up = 0.7 + m.r() * 0.8, g = 0.09 + m.r() * 0.11; for (let i = 0; i < n; i++) m.tone({ t: i * g, a: 0.012, hold: 0.02, tau: 0.014, ft: 0.03, amp: 0.7, f0: f * (0.9 + m.r() * 0.2), f1: f * up }); }, 1, 6],
  frog: [0.9, (m) => { for (let k = 0; k < 2; k++) for (let i = 0; i < 9; i++) m.tone({ t: k * 0.38 + i * 0.02, a: 0.002, tau: 0.007, amp: 0.7, f0: 330 + i * 9, fm: [2, 1.2] }); }, 1, 2],
  car: [5, (m) => m.noise({ a: 2, tau: 0.42, amp: 1, f0: 420, f1: 900, ft: 2 }).tone({ a: 2, tau: 0.4, amp: 0.3, f0: 96, f1: 74, ft: 2.4, fm: [1, 1.4] })],
  siren: [6, (m) => { for (let i = 0; i < 5; i++) for (const [o, f] of [[0, 435], [0.5, 580]]) m.tone({ t: i * 1 + o, a: 0.02, hold: 0.4, tau: 0.02, amp: 0.5 * Math.sin(((i + o + 0.6) / 5.8) * Math.PI), f0: f, fm: [1, 0.8] }); m.lowpass(1300); }],
  buzz: [0.8, (m) => { for (let i = 0; i < 5; i++) m.tone({ t: m.r() * 0.5, a: 0.002, hold: 0.02 + m.r() * 0.05, tau: 0.01, amp: 0.5, f0: 100, fm: [12, 3] }); }, 1, 2],
};

function brass(m, t, f, hold, tau, amp) {
  for (let k = 1; k <= 6; k++) m.tone({ t, a: 0.012 + k * 0.006, hold, tau: tau / (1 + k * 0.25), amp: (amp * 0.62) / k ** 1.15, f0: f * k * (1 + (k & 1 ? 0.0012 : -0.0012)), vib: 0.0025, vf: 5.2 });
}

// ---------------------------------------------------------------- boucles d'ambiance
/** Bruit modulé lentement ; layers = [type, fréquence, q, niveau, profondeur de modulation, balayage de fréquence]. */
function bed(sr, r, dur, layers, extra) {
  const n = (sr * dur) | 0, x = (sr * 1.2) | 0, d = new Float32Array(n + x);
  for (const [type, fc, q, amp, depth, sweep] of layers) {
    const p1 = r() * TAU, p2 = r() * TAU, w1 = TAU * (0.09 + r() * 0.08), w2 = TAU * (0.23 + r() * 0.2), k = 1 / q;
    let s1 = 0, s2 = 0, a1 = 0, a2 = 0, a3 = 0, e = 0;
    for (let i = 0; i < d.length; i++) {
      if ((i & 63) === 0) {
        const m = 0.6 * Math.sin((w1 * i) / sr + p1) + 0.4 * Math.sin((w2 * i) / sr + p2);
        const g = Math.tan((Math.PI * Math.min(sr * 0.45, fc * 2 ** (m * sweep))) / sr);
        a1 = 1 / (1 + g * (g + k)); a2 = g * a1; a3 = g * a2; e = amp * (1 - depth * (0.5 - 0.5 * m));
      }
      const v = r() * 2 - 1, v3 = v - s2, v1 = a1 * s1 + a2 * v3, v2 = s2 + a2 * s1 + a3 * v3;
      s1 = 2 * v1 - s1; s2 = 2 * v2 - s2;
      d[i] += (type === 'lp' ? v2 : type === 'bp' ? v1 * k : v - k * v1 - v2) * e;
    }
  }
  if (extra) extra(d, sr, r);
  // raccord sans couture : la fin se fond dans le début
  for (let i = 0; i < x; i++) { const u = (i / x) * Math.PI * 0.5; d[i] = d[i] * Math.sin(u) + d[n + i] * Math.cos(u); }
  const out = d.slice(0, n);
  let e = 0;
  for (let i = 0; i < n; i++) e += out[i] * out[i];
  const g = 0.16 / Math.sqrt(e / n + 1e-9);
  for (let i = 0; i < n; i++) out[i] = Math.tanh(out[i] * g);
  return out;
}

const hum = (list, amp) => (d, sr) => { for (const [f, a] of list) for (let i = 0; i < d.length; i++) d[i] += Math.sin((TAU * f * i) / sr) * a * amp; };
const insects = (d, sr, r) => {
  for (let k = 0; k < 5; k++) {
    const f = 3300 + r() * 3000, w = 17 + r() * 24, s = 0.12 + r() * 0.2, p = r() * TAU, a = 0.035 + r() * 0.03;
    for (let i = 0; i < d.length; i++) { const t = i / sr, g = Math.sin(TAU * s * t + p); if (g > 0) d[i] += Math.sin(TAU * f * t) * a * Math.sqrt(g) * (0.5 + 0.5 * Math.sin(TAU * w * t)); }
  }
};
const BED = {
  port: [9, [['lp', 340, 0.7, 1, 0.6, 0.4], ['bp', 900, 0.5, 0.35, 0.9, 0.5], ['bp', 2600, 0.6, 0.1, 0.9, 0.3]]],
  dunes: [9, [['bp', 420, 0.8, 1, 0.75, 0.7], ['bp', 3400, 0.6, 0.12, 0.9, 0.4], ['lp', 160, 0.7, 0.8, 0.4, 0.2]]],
  givre: [10, [['bp', 520, 5, 1, 0.75, 0.7], ['bp', 340, 1, 0.7, 0.6, 0.5], ['hp', 4200, 0.7, 0.05, 0.8, 0.2]]],
  canopee: [9, [['bp', 700, 0.5, 0.4, 0.6, 0.4], ['bp', 3000, 0.5, 0.12, 0.7, 0.3]], insects],
  neon: [9, [['lp', 190, 0.7, 1.6, 0.4, 0.3], ['bp', 620, 0.5, 0.25, 0.6, 0.3]], hum([[60, 0.05], [120, 0.03], [180, 0.012]], 1)],
  fall: [5, [['bp', 700, 0.6, 1, 0.35, 0.4], ['bp', 2600, 0.6, 0.35, 0.6, 0.4], ['lp', 180, 0.7, 0.8, 0.3, 0.2]]],
  storm: [6, [['lp', 210, 0.9, 1.5, 0.5, 0.4], ['bp', 1500, 1.5, 0.25, 0.9, 0.8]], (d, sr, r) => { for (let k = 0; k < 70; k++) { const o = (r() * (d.length - 900)) | 0, a = 0.5 * r(); for (let i = 0; i < 800; i++) d[o + i] += (r() * 2 - 1) * a * Math.exp(-i / 90); } }],
};
export const BEDS = Object.keys(BED);

/** Nombre de variantes d'un son : elles évitent l'effet « mitraillette de copies ». */
export function variants(name) {
  const [k, id] = name.split(':');
  if (k === 'shot') return id === 'nova' || (GUN[id] && GUN[id].len < 0.8) ? 3 : 2;
  if (k === 'step') return 5;
  if (k === 'impact') return 3;
  return (R[name] && R[name][3]) || 1;
}

/** Calcule un son. Le résultat ne dépend que de (nom, variante, fréquence d'échantillonnage). */
export function render(name, v = 0, sr = 44100) {
  const [k, id] = name.split(':');
  let seed = 7 + v * 7919;
  for (let i = 0; i < name.length; i++) seed = (Math.imul(seed, 31) + name.charCodeAt(i)) >>> 0;
  const r = mulberry32(seed);
  if (k === 'shot') return SPECIAL[id] ? SPECIAL[id](sr, r) : gun(sr, r, GUN[id] ? id : 'mistral');
  if (k === 'far') return gunFar(sr, r, GUN[id] ? id : 'mistral');
  if (k === 'bed') return bed(sr, r, BED[id][0], BED[id][1], BED[id][2]);
  if (k === 'step') { const m = new Mix(sr, id === 'water' ? 0.4 : 0.26, r); thump(m, id === 'metal' || id === 'water' ? 0.35 : 0.6, 80 + r() * 30); STEP[id](m); return m.done(); }
  if (k === 'land') { const m = new Mix(sr, 0.5, r); thump(m, 1.4, 70); m.noise({ a: 0.002, tau: 0.035, amp: 0.7, f0: 900, f1: 250 }); STEP[id](m); m.rub(0.03, 0.2, 0.25, 1000, 700, 0.7); return m.done(); }
  if (k === 'impact') { const m = new Mix(sr, 0.4, r); IMPACT[id](m); return m.done(); }
  const [dur, fn, peak = 1] = R[name], m = new Mix(sr, dur, r);
  fn(m);
  return m.done(peak);
}

/** Armes ayant une version lointaine distincte. */
export const hasFar = (id) => !SPECIAL[id];

/** Réponse d'un lieu pour la réverbération. echo = [[retard, niveau]…] pour les façades. */
export function impulse(sr, { dur, tau, fc, pre = 0.012, echo = [] }, side) {
  const r = mulberry32(side ? 90210 : 1337), n = (sr * dur) | 0, d = new Float32Array(n);
  let y = 0;
  for (let i = (pre * sr) | 0; i < n; i++) {
    const t = i / sr, k = 1 - Math.exp((-TAU * (fc * Math.exp(-t / (tau * 2)) + 250)) / sr);
    y += ((r() * 2 - 1) - y) * k;
    d[i] = y * Math.exp(-t / tau);
  }
  for (const [dt, g] of echo) {
    const o = ((dt * (side ? 1.13 : 1)) * sr) | 0;
    for (let i = 0; i < 300 && o + i < n; i++) d[o + i] += (r() * 2 - 1) * g * Math.exp(-i / 60);
  }
  let e = 0;
  for (let i = 0; i < n; i++) e += d[i] * d[i];
  const g = 1 / Math.sqrt(e + 1e-9);
  for (let i = 0; i < n; i++) d[i] *= g * Math.min(1, (n - i) / (sr * 0.05));
  return d;
}

/** Tous les sons à préparer d'avance, les plus urgents d'abord. */
export function catalog(weaponIds) {
  const out = ['hit', 'head', 'kill', 'hurt', 'shield', 'pickup'];
  for (const id of weaponIds) { out.push('shot:' + id); if (hasFar(id)) out.push('far:' + id); }
  for (const s of SURFACES) out.push('step:' + s, 'land:' + s, 'impact:' + s);
  return out.concat(Object.keys(R).filter((k) => !out.includes(k)));
}
