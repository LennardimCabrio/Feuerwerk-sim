// fireworks.js – Feuerwerkstypen, Explosionen, Zündschnur-System, Fässer & Autos
import * as THREE from 'three';
import { rgb } from './effects.js';
import { canvasTexture } from './map.js';

const DEG = Math.PI / 180;
const rand = (a, b) => a + Math.random() * (b - a);
const PALETTE = [0xff3030, 0x30ff60, 0x4080ff, 0xc050ff, 0xffc040, 0xffffff, 0x40ffff, 0xff60c0];
const pick = (arr) => arr[(Math.random() * arr.length) | 0];

export const PRESETS = {
  miniCracker: { radius: 2.8, force: 60, damage: 22, flash: 80, shake: 0.12, sound: 'small', sparks: 14, sparkSpeed: 5, smoke: 2, smokeSize: 0.35 },
  smallCracker: { radius: 4, force: 120, damage: 45, flash: 150, shake: 0.25, sound: 'small', sparks: 25, sparkSpeed: 7, smoke: 4, smokeSize: 0.5 },
  largeCracker: { radius: 7, force: 450, damage: 130, flash: 400, shake: 0.5, sound: 'large', sparks: 45, sparkSpeed: 10, smoke: 6, smokeSize: 0.8 },
  carpetCracker: { radius: 2.5, force: 45, damage: 18, flash: 70, shake: 0.08, sound: 'carpet', sparks: 12, sparkSpeed: 6, smoke: 2, smokeSize: 0.3 },
  flashCracker: { radius: 11, force: 2400, damage: 260, flash: 1800, shake: 0.75, sound: 'flash', sparks: 90, sparkSpeed: 16, smoke: 8, smokeSize: 1.1, shock: true },
  bomblet: { radius: 5, force: 320, damage: 90, flash: 240, shake: 0.2, sound: 'cluster', sparks: 28, sparkSpeed: 9, smoke: 4, smokeSize: 0.6 },
  barrel: { radius: 8, force: 1500, damage: 220, flash: 800, shake: 0.7, sound: 'large', sparks: 60, sparkSpeed: 12, smoke: 8, smokeSize: 1.2, fireball: 2.5, dirt: 20 },
  fuelBarrel: { radius: 14, force: 18000, damage: 600, flash: 2200, shake: 0.9, sound: 'large', sparks: 120, sparkSpeed: 18, smoke: 15, smokeSize: 1.8, fireball: 5, dirt: 35, shock: true },
  tnt: { radius: 13, force: 16000, damage: 550, flash: 1600, shake: 0.85, sound: 'large', sparks: 110, sparkSpeed: 17, smoke: 14, smokeSize: 1.6, fireball: 4.5, dirt: 35, shock: true },
  car: { radius: 9, force: 5000, damage: 300, flash: 1200, shake: 0.8, sound: 'large', sparks: 80, sparkSpeed: 14, smoke: 10, smokeSize: 1.5, fireball: 3, dirt: 25 },
  mega: { radius: 18, force: 40000, damage: 900, flash: 3000, shake: 1.0, sound: 'mega', sparks: 160, sparkSpeed: 22, smoke: 20, smokeSize: 2.2, fireball: 6, dirt: 50, shock: true },
  tacticalNuke: { radius: 38, force: 140000, damage: 2500, flash: 4500, shake: 1.0, sound: 'nuke', sparks: 280, sparkSpeed: 32, smoke: 25, smokeSize: 3.5, fireball: 10, dirt: 90, shock: true },
  tsarNuke: { radius: 65, force: 260000, damage: 5000, flash: 6000, shake: 1.0, sound: 'nuke', sparks: 420, sparkSpeed: 42, smoke: 35, smokeSize: 4.5, fireball: 14, dirt: 140, shock: true },
};

export const SLOTS = [
  { id: 'firecracker', name: 'Böller', emoji: '🧨', variants: ['Mini-Knaller', 'China-Böller D', 'Kanonenschlag', 'Blitzknaller', 'Knallkette'] },
  { id: 'rocket', name: 'Rakete', emoji: '🚀', variants: ['Chrysantheme', 'Weide', 'Ring', 'Crackling', 'Multicolor-Palme', 'Zufall'] },
  { id: 'bombrocket', name: 'Bomben-Rakete', emoji: '🧨🚀', variants: ['Sprengkopf', 'Cluster-Rakete', 'Fass-Rakete'] },
  { id: 'cake', name: 'Batterie', emoji: '🎆', variants: ['Fächer (12)', 'Salve (15)', 'Chaos-Salve (25)'] },
  { id: 'fountain', name: 'Boden & Wirbel', emoji: '🌋', variants: ['Vulkan', 'Römische Kerze', 'Bodenwirbel'] },
  { id: 'mega', name: 'Bomben', emoji: '💣', variants: ['Kugelbombe', 'Dynamit-Bündel', 'Splitter-Bombe'] },
  { id: 'nuke', name: 'Atombombe', emoji: '☢️', variants: ['Taktische Nuke', 'Zar-Bombe'] },
  { id: 'fuse', name: 'Zündschnur', emoji: '🔗', variants: [''] },
];

const NULL_HANDLE = { setPosition() {}, stop() {} };

// ---------------------------------------------------------------------------
// Materialien / Texturen
// ---------------------------------------------------------------------------
const paperCache = new Map();
function paperMat(c1, c2) {
  const key = c1 + ':' + c2;
  let m = paperCache.get(key);
  if (!m) {
    const t = canvasTexture(64, (g, w, h) => {
      g.fillStyle = '#' + c1.toString(16).padStart(6, '0'); g.fillRect(0, 0, w, h);
      g.fillStyle = '#' + c2.toString(16).padStart(6, '0');
      for (let i = 0; i < 4; i++) g.fillRect(0, i * 16 + 3, w, 5);
    });
    m = new THREE.MeshLambertMaterial({ map: t, emissive: c1, emissiveIntensity: 0.12 });
    paperCache.set(key, m);
  }
  return m;
}
const solid = (() => {
  const c = new Map();
  return (color, emissive = 0) => {
    const k = color + ':' + emissive;
    if (!c.has(k)) c.set(k, new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: emissive }));
    return c.get(k);
  };
})();
const fuseMat = new THREE.MeshLambertMaterial({ color: 0x3a2a18 });
const huskMat = new THREE.MeshLambertMaterial({ color: 0x151313 });
const ghostMat = new THREE.MeshBasicMaterial({ color: 0x40ff80, transparent: true, opacity: 0.45, depthWrite: false });
const tubeFuseMat = new THREE.MeshLambertMaterial({ color: 0x241a10 });

function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}
const gcache = new Map();
function cached(key, make) { let g = gcache.get(key); if (!g) { g = make(); gcache.set(key, g); } return g; }
const gcyl = (rt, rb, h, seg = 12) => cached('c' + [rt, rb, h, seg], () => new THREE.CylinderGeometry(rt, rb, h, seg));
const gbox = (w, h, d) => cached('b' + [w, h, d], () => new THREE.BoxGeometry(w, h, d));
const gcone = (r, h, seg = 12) => cached('n' + [r, h, seg], () => new THREE.ConeGeometry(r, h, seg));
const gsph = (r, w, h) => cached('s' + [r, w, h], () => new THREE.SphereGeometry(r, w, h));
const gtorus = (r, t, a, b) => cached('t' + [r, t, a, b], () => { const g = new THREE.TorusGeometry(r, t, a, b); g.rotateX(Math.PI / 2); return g; });

// ---------------------------------------------------------------------------
// Modelle: Ursprung = Bodenmitte
// ---------------------------------------------------------------------------
function makeModel(typeId, v) {
  const g = new THREE.Group();
  switch (typeId) {
    case 'firecracker': {
      if (v === 4) {
        // Knallkette
        g.add(mesh(gbox(0.45, 0.025, 0.16), solid(0x9a1818, 0.1), 0, 0.0125, 0));
        for (let i = 0; i < 6; i++) {
          const x = -0.18 + i * 0.07;
          const b1 = mesh(gcyl(0.016, 0.016, 0.07, 6), solid(0xd02020), x, 0.03, -0.04); b1.rotation.z = Math.PI / 2;
          const b2 = mesh(gcyl(0.016, 0.016, 0.07, 6), solid(0xd02020), x, 0.03, 0.04); b2.rotation.z = Math.PI / 2;
          g.add(b1, b2);
        }
        g.add(mesh(gcyl(0.005, 0.005, 0.08, 5), fuseMat, 0.25, 0.04, 0));
        return { model: g, fuse: [0.25, 0.08, 0], top: [0, 0.05, 0], mass: 0.45, comY: 0.025, radius: 0.22, size: [0.45, 0.05, 0.16],
          parts: [{ type: 'box', half: [0.225, 0.025, 0.08], offset: [0, 0.025, 0] }] };
      }
      if (v === 3) {
        // Blitzknaller (schwarz + neongrüner Ring)
        const r = 0.05, h = 0.21;
        g.add(mesh(gcyl(r, r, h, 12), solid(0x18181e, 0.05), 0, h / 2, 0));
        g.add(mesh(gcyl(r * 1.05, r * 1.05, 0.035, 12), solid(0x30ff60, 0.4), 0, h * 0.72, 0));
        g.add(mesh(gcyl(0.007, 0.007, 0.08, 5), fuseMat, 0, h + 0.035, 0));
        return { model: g, fuse: [0, h + 0.075, 0], top: [0, h, 0], mass: 0.5, comY: h / 2, radius: 0.14, size: [r * 2, h, r * 2],
          parts: [{ type: 'box', half: [r, h / 2, r], offset: [0, h / 2, 0] }] };
      }
      const cfg = [
        { r: 0.024, h: 0.1, col: 0x208838, ring: 0xff3030, m: 0.12 },
        { r: 0.038, h: 0.15, col: 0xc01818, ring: 0xd4af37, m: 0.22 },
        { r: 0.06, h: 0.22, col: 0x8a1010, ring: 0xffc020, m: 0.45 },
      ][v] || { r: 0.038, h: 0.15, col: 0xc01818, ring: 0xd4af37, m: 0.22 };
      g.add(mesh(gcyl(cfg.r, cfg.r, cfg.h, 10), solid(cfg.col, 0.15), 0, cfg.h / 2, 0));
      g.add(mesh(gcyl(cfg.r * 1.04, cfg.r * 1.04, 0.024, 10), solid(cfg.ring, 0.2), 0, cfg.h * 0.72, 0));
      g.add(mesh(gcyl(0.006, 0.006, 0.07, 5), fuseMat, 0, cfg.h + 0.03, 0));
      return { model: g, fuse: [0, cfg.h + 0.065, 0], top: [0, cfg.h, 0], mass: cfg.m, comY: cfg.h / 2, radius: 0.12, size: [cfg.r * 2, cfg.h, cfg.r * 2],
        parts: [{ type: 'box', half: [cfg.r, cfg.h / 2, cfg.r], offset: [0, cfg.h / 2, 0] }] };
    }
    case 'rocket': {
      const cols = [0xd02020, 0xd0a020, 0x2060d0, 0x20a040, 0xff40b0, 0x9030c0];
      const col = cols[v] ?? cols[0];
      g.add(mesh(gbox(0.36, 0.04, 0.36), solid(0x4a3220), 0, 0.02, 0));
      g.add(mesh(gcyl(0.008, 0.008, 0.7, 5), solid(0x9a7a4a), 0.05, 0.38, 0));
      g.add(mesh(gcyl(0.05, 0.05, 0.45, 12), paperMat(col, 0xffffff), 0, 0.265, 0));
      g.add(mesh(gcone(0.05, 0.13, 12), solid(0xd8d8d8, 0.1), 0, 0.555, 0));
      g.add(mesh(gcyl(0.006, 0.006, 0.07, 5), fuseMat, 0.052, 0.12, 0));
      return { model: g, fuse: [0.056, 0.14, 0], top: [0, 0.64, 0], mass: 1.2, comY: 0.25, radius: 0.35, size: [0.36, 0.64, 0.36], color: col,
        parts: [{ type: 'box', half: [0.18, 0.02, 0.18], offset: [0, 0.02, 0] }, { type: 'box', half: [0.07, 0.25, 0.07], offset: [0, 0.29, 0] }] };
    }
    case 'bombrocket': {
      g.add(mesh(gbox(0.46, 0.04, 0.46), solid(0x3a2818), 0, 0.02, 0));
      if (v === 2) {
        // Fass-Rakete (rotes Fass + 3 Booster)
        g.add(mesh(gcyl(0.22, 0.22, 0.62, 14), solid(0xb81c1c, 0.12), 0, 0.36, 0));
        g.add(mesh(gcyl(0.228, 0.228, 0.05, 14), solid(0xf0c020, 0.2), 0, 0.55, 0));
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2;
          g.add(mesh(gcyl(0.045, 0.045, 0.45, 8), paperMat(0x2040a0, 0xffffff), Math.cos(a) * 0.24, 0.27, Math.sin(a) * 0.24));
        }
        g.add(mesh(gcyl(0.008, 0.008, 0.1, 5), fuseMat, 0.25, 0.12, 0));
        return { model: g, fuse: [0.25, 0.17, 0], top: [0, 0.68, 0], mass: 4.5, comY: 0.3, radius: 0.45, size: [0.55, 0.7, 0.55],
          parts: [{ type: 'box', half: [0.23, 0.02, 0.23], offset: [0, 0.02, 0] }, { type: 'cylinder', r: 0.24, h: 0.62, offset: [0, 0.36, 0] }] };
      }
      g.add(mesh(gcyl(0.065, 0.075, 0.52, 12), paperMat(v === 1 ? 0xb02020 : 0x3a3e48, 0xffc040), 0, 0.3, 0));
      if (v === 1) {
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2;
          g.add(mesh(gcyl(0.055, 0.055, 0.18, 8), solid(0xd02020, 0.2), Math.cos(a) * 0.09, 0.58, Math.sin(a) * 0.09));
        }
        g.add(mesh(gcone(0.09, 0.16, 10), solid(0xf0c020, 0.15), 0, 0.74, 0));
      } else {
        g.add(mesh(gsph(0.16, 14, 10), solid(0x16161e, 0.08), 0, 0.66, 0));
        g.add(mesh(gtorus(0.16, 0.015, 6, 18), solid(0xd4af37, 0.3), 0, 0.66, 0));
      }
      g.add(mesh(gcyl(0.007, 0.007, 0.08, 5), fuseMat, 0.08, 0.14, 0));
      return { model: g, fuse: [0.08, 0.18, 0], top: [0, 0.78, 0], mass: 2.4, comY: 0.32, radius: 0.42, size: [0.46, 0.82, 0.46],
        parts: [{ type: 'box', half: [0.23, 0.02, 0.23], offset: [0, 0.02, 0] }, { type: 'box', half: [0.12, 0.38, 0.12], offset: [0, 0.42, 0] }] };
    }
    case 'cake': {
      const col = v === 2 ? 0xa01850 : 0x2a3a8a;
      g.add(mesh(gbox(0.4, 0.3, 0.4), paperMat(col, 0xffc040), 0, 0.15, 0));
      const hole = gcyl(0.04, 0.04, 0.02, 8);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) g.add(mesh(hole, solid(0x050505), -0.12 + i * 0.12, 0.305, -0.12 + j * 0.12));
      g.add(mesh(gbox(0.1, 0.012, 0.012), fuseMat, 0.24, 0.2, 0));
      return { model: g, fuse: [0.29, 0.2, 0], top: [0, 0.3, 0], mass: 2, comY: 0.15, radius: 0.3, size: [0.4, 0.3, 0.4],
        parts: [{ type: 'box', half: [0.2, 0.15, 0.2], offset: [0, 0.15, 0] }] };
    }
    case 'fountain': {
      if (v === 2) {
        g.add(mesh(gcyl(0.16, 0.16, 0.06, 16), paperMat(0x8020c0, 0x40ffff), 0, 0.03, 0));
        g.add(mesh(gcyl(0.04, 0.04, 0.07, 10), solid(0xffc040, 0.2), 0, 0.035, 0));
        g.add(mesh(gcyl(0.006, 0.006, 0.06, 5), fuseMat, 0.14, 0.08, 0));
        return { model: g, fuse: [0.14, 0.11, 0], top: [0, 0.07, 0], mass: 0.7, comY: 0.03, radius: 0.18, size: [0.32, 0.08, 0.32],
          parts: [{ type: 'cylinder', r: 0.16, h: 0.06, offset: [0, 0.03, 0] }] };
      }
      if (v === 1) {
        g.add(mesh(gbox(0.2, 0.03, 0.2), solid(0x4a3220), 0, 0.015, 0));
        g.add(mesh(gcyl(0.03, 0.03, 0.8, 10), paperMat(0x1a6a3a, 0xd4af37), 0, 0.43, 0));
        g.add(mesh(gcyl(0.006, 0.006, 0.06, 5), fuseMat, 0, 0.86, 0));
        return { model: g, fuse: [0, 0.89, 0], top: [0, 0.83, 0], mass: 1, comY: 0.3, radius: 0.45, size: [0.2, 0.83, 0.2],
          parts: [{ type: 'box', half: [0.1, 0.015, 0.1], offset: [0, 0.015, 0] }, { type: 'box', half: [0.035, 0.4, 0.035], offset: [0, 0.43, 0] }] };
      }
      g.add(mesh(gcyl(0.08, 0.14, 0.3, 12), paperMat(0xd05a10, 0xffe080), 0, 0.15, 0));
      g.add(mesh(gcyl(0.006, 0.006, 0.07, 5), fuseMat, 0, 0.33, 0));
      return { model: g, fuse: [0, 0.36, 0], top: [0, 0.3, 0], mass: 1, comY: 0.15, radius: 0.22, size: [0.28, 0.3, 0.28],
        parts: [{ type: 'box', half: [0.12, 0.15, 0.12], offset: [0, 0.15, 0] }] };
    }
    case 'mega': {
      if (v === 1) {
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * Math.PI * 2;
          g.add(mesh(gcyl(0.045, 0.045, 0.46, 8), solid(0xc81818, 0.12), Math.cos(a) * 0.085, 0.23, Math.sin(a) * 0.085));
        }
        g.add(mesh(gcyl(0.045, 0.045, 0.46, 8), solid(0xc81818, 0.12), 0, 0.23, 0));
        g.add(mesh(gcyl(0.135, 0.135, 0.04, 12), solid(0x16161a), 0, 0.14, 0));
        g.add(mesh(gcyl(0.135, 0.135, 0.04, 12), solid(0x16161a), 0, 0.32, 0));
        g.add(mesh(gcyl(0.007, 0.007, 0.12, 5), fuseMat, 0, 0.51, 0));
        return { model: g, fuse: [0, 0.57, 0], top: [0, 0.46, 0], mass: 4.5, comY: 0.23, radius: 0.26, size: [0.27, 0.46, 0.27],
          parts: [{ type: 'cylinder', r: 0.14, h: 0.46, offset: [0, 0.23, 0] }] };
      }
      if (v === 2) {
        g.add(mesh(gcyl(0.18, 0.18, 0.42, 14), solid(0x22242a, 0.08), 0, 0.21, 0));
        g.add(mesh(gcyl(0.188, 0.188, 0.06, 14), solid(0xe8b820, 0.25), 0, 0.28, 0));
        g.add(mesh(gcyl(0.04, 0.06, 0.05, 8), solid(0xd02020, 0.2), 0, 0.44, 0));
        g.add(mesh(gcyl(0.007, 0.007, 0.12, 5), fuseMat, 0, 0.52, 0));
        return { model: g, fuse: [0, 0.58, 0], top: [0, 0.45, 0], mass: 6, comY: 0.22, radius: 0.3, size: [0.38, 0.45, 0.38],
          parts: [{ type: 'cylinder', r: 0.19, h: 0.45, offset: [0, 0.225, 0] }] };
      }
      g.add(mesh(gsph(0.3, 20, 14), solid(0x16161c, 0.05), 0, 0.3, 0));
      const band = gtorus(0.3, 0.025, 6, 24);
      g.add(mesh(band, solid(0xd4af37, 0.3), 0, 0.3, 0));
      const band2 = gtorus(0.26, 0.02, 6, 24);
      g.add(mesh(band2, solid(0xc01818, 0.3), 0, 0.46, 0));
      g.add(mesh(gcyl(0.05, 0.07, 0.06, 8), solid(0x666a70), 0, 0.62, 0));
      g.add(mesh(gcyl(0.008, 0.008, 0.2, 5), fuseMat, 0, 0.73, 0));
      return { model: g, fuse: [0, 0.83, 0], top: [0, 0.6, 0], mass: 8, comY: 0.3, radius: 0.4, size: [0.6, 0.6, 0.6], damp: [0.3, 0.6],
        parts: [{ type: 'sphere', r: 0.3, offset: [0, 0.3, 0] }] };
    }
    case 'nuke': {
      const tsar = v === 1;
      const sc = tsar ? 1.25 : 1.0;
      const col = tsar ? 0x1a1e24 : 0x3b4834;
      g.add(mesh(gcyl(0.26 * sc, 0.22 * sc, 0.82 * sc, 16), solid(col, 0.05), 0, 0.46 * sc, 0));
      g.add(mesh(gsph(0.26 * sc, 16, 12), solid(col, 0.05), 0, 0.87 * sc, 0));
      g.add(mesh(gcyl(0.27 * sc, 0.27 * sc, 0.07 * sc, 16), solid(0xf0c010, 0.35), 0, 0.68 * sc, 0));
      g.add(mesh(gbox(0.62 * sc, 0.22 * sc, 0.03 * sc), solid(0x282a30), 0, 0.14 * sc, 0));
      g.add(mesh(gbox(0.03 * sc, 0.22 * sc, 0.62 * sc), solid(0x282a30), 0, 0.14 * sc, 0));
      g.add(mesh(gcyl(0.009, 0.009, 0.14, 5), fuseMat, 0, 1.18 * sc, 0));
      return { model: g, fuse: [0, 1.24 * sc, 0], top: [0, 1.15 * sc, 0], mass: tsar ? 35 : 22, comY: 0.5 * sc, radius: 0.6 * sc,
        size: [0.6 * sc, 1.2 * sc, 0.6 * sc], damp: [0.25, 0.5],
        parts: [{ type: 'cylinder', r: 0.28 * sc, h: 1.05 * sc, offset: [0, 0.525 * sc, 0] }] };
    }
    default:
      throw new Error('Unbekannter Typ: ' + typeId);
  }
}

// ---------------------------------------------------------------------------
// Feuerwerkskörper (zündbar)
// ---------------------------------------------------------------------------
class Firework {
  constructor(mgr, typeId, variant, entry, def) {
    this.mgr = mgr;
    this.game = mgr.game;
    this.typeId = typeId;
    this.variant = variant;
    this.entry = entry;
    this.def = def;
    const slot = SLOTS.find((s) => s.id === typeId);
    this.name = slot.name + (slot.variants[variant] ? ' (' + slot.variants[variant] + ')' : '');
    this.state = 'idle';
    this.lit = false;
    this.alive = true;
    this.fuseT = 0;
    this.preburnT = 0;
    this.hiss = null;
    this.sirenHandle = null;
    this.light = null;
    this.age = 0;
    this._p = new THREE.Vector3();
    this._f = new THREE.Vector3();
    this._d = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this.shotsLeft = 0; this.shotIdx = 0; this.shotT = 0;
    this.time = 0; this.accum = 0; this.starT = 0; this.stars = 0;
    this.fountainHandle = null;
    this.popsLeft = 0; this.popT = 0;
  }

  getPosition() {
    const p = this.entry.body.position;
    return this._p.set(p.x, p.y, p.z);
  }

  _toWorld(local, out) {
    const b = this.entry.body;
    this._q.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
    out.set(local[0], local[1] - this.def.comY, local[2]).applyQuaternion(this._q);
    out.x += b.position.x; out.y += b.position.y; out.z += b.position.z;
    return out;
  }

  getFuseWorldPos() { return this._toWorld(this.def.fuse, this._f); }
  _upDir() {
    const b = this.entry.body;
    this._q.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
    return this._d.set(0, 1, 0).applyQuaternion(this._q);
  }

  ignite(override) {
    if (this.state !== 'idle' || !this.alive) return;
    this.state = 'lit';
    this.lit = true;
    const fuseTimes = {
      firecracker: [1.1, 2.0, 2.3, 1.5, 1.2],
      rocket: [1.8, 1.8, 1.8, 1.8, 1.8, 1.8],
      bombrocket: [2.0, 2.0, 2.4],
      cake: [2.0, 2.0, 2.0],
      fountain: [1.5, 1.5, 1.2],
      mega: [4.0, 2.4, 3.0],
      nuke: [5.2, 6.0],
    };
    this.fuseT = override ?? (fuseTimes[this.typeId]?.[this.variant] ?? 2);
    this.fuseTotal = this.fuseT;
    const fp = this.getFuseWorldPos();
    this.game.audio.ignite(fp);
    this.hiss = this.game.audio.fuseHiss(fp);
    this.game.effects.sparkBurst(fp, { count: 10, speed: 3, color: 0xffdd88, life: 0.3, size: 0.05, gravity: 4, brightness: 4 });
    if (this.typeId === 'nuke') {
      this.sirenHandle = this.game.audio.siren(this.getPosition());
      this.light = this.mgr.effects.acquireLight();
      this.game.ui.toast(this.variant === 1 ? '☢️ ZAR-BOMBE AKTIVIERT!' : '☢️ ATOMBOMBE AKTIVIERT!');
    }
  }

  update(dt) {
    if (!this.alive) return;
    const b = this.entry.body;
    if (b.position.y < -20) { this.mgr.removeFirework(this); return; }

    if (this.state === 'lit') {
      this.fuseT -= dt;
      const fp = this.getFuseWorldPos();
      const intense = (this.typeId === 'mega' || this.typeId === 'nuke') && this.fuseT < 1.5 ? 2 : 1;
      this.game.effects.sparkBurst(fp, {
        count: 2 * intense, speed: 2 * intense,
        color: this.typeId === 'nuke' && this.fuseT < 1.2 ? 0x60ccff : 0xffcc66,
        life: 0.3, size: 0.04, gravity: 4, brightness: 4, noScale: true,
      });
      if (this.hiss) this.hiss.setPosition(fp);
      if (this.sirenHandle) this.sirenHandle.setPosition(this.getPosition());
      if (this.light && this.typeId === 'nuke') {
        const p = this.getPosition();
        this.light.light.position.set(p.x, p.y + 1.2, p.z);
        this.light.light.color.set(this.fuseT < 1.2 ? 0x60ccff : 0xff2010);
        this.light.light.intensity = Math.sin(this.fuseT * 14) > 0 ? 70 : 6;
      }
      if (this.fuseT <= 0) {
        if (this.hiss) { this.hiss.stop(); this.hiss = null; }
        this.fire();
      }
    } else if (this.state === 'active') {
      this.updateActive(dt);
    } else if (this.state === 'done') {
      this.age += dt;
      if (this.age > 30) this.mgr.removeFirework(this);
    }
  }

  fire() {
    const mgr = this.mgr;
    const pos = this.getPosition().clone();
    switch (this.typeId) {
      case 'firecracker': {
        if (this.variant === 3) {
          this.state = 'active';
          this.preburnT = 1.0;
          this.light = mgr.effects.acquireLight();
          this.fountainHandle = this.game.audio.fountain(pos);
          break;
        }
        if (this.variant === 4) {
          this.state = 'active';
          this.popsLeft = 24;
          this.popT = 0;
          break;
        }
        const preset = this.variant === 0 ? PRESETS.miniCracker : (this.variant === 2 ? PRESETS.largeCracker : PRESETS.smallCracker);
        mgr.explosion(pos, preset);
        mgr.effects.smokePuff(pos, { count: 5, size: 0.3, sizeEnd: 1.2, life: 1.5, color: 0xaa2020, alpha: 0.5, spread: 3 });
        this.finish(true);
        break;
      }
      case 'rocket': mgr.launchRocket(this); this.finish(true); break;
      case 'bombrocket': mgr.launchBombRocket(this); this.finish(true); break;
      case 'cake':
        this.state = 'active';
        this.shotsLeft = this.variant === 0 ? 12 : (this.variant === 1 ? 15 : 25);
        this.shotT = 0;
        break;
      case 'fountain':
        this.state = 'active';
        this.time = 0;
        if (this.variant === 0) {
          this.light = mgr.effects.acquireLight();
          this.fountainHandle = this.game.audio.fountain(pos);
        } else if (this.variant === 2) {
          this.light = mgr.effects.acquireLight();
          this.fountainHandle = this.game.audio.spinnerWhir(pos, 1.8);
        } else {
          this.stars = 8; this.starT = 0;
        }
        break;
      case 'mega':
        if (this.variant === 1) {
          mgr.explosion(pos, PRESETS.tnt);
        } else if (this.variant === 2) {
          mgr.explosion(pos, PRESETS.barrel);
          mgr.spawnBomblets(pos, 12);
        } else {
          mgr.explosion(pos, PRESETS.mega);
        }
        this.finish(true);
        break;
      case 'nuke':
        if (this.sirenHandle) { this.sirenHandle.stop(); this.sirenHandle = null; }
        if (this.light) { mgr.effects.releaseLight(this.light); this.light = null; }
        mgr.effects.nukeDetonation(pos, this.variant === 1 ? 1.45 : 1.0);
        mgr.explosion(pos, this.variant === 1 ? PRESETS.tsarNuke : PRESETS.tacticalNuke);
        this.finish(true);
        break;
    }
  }

  finish(remove) {
    this.alive = false;
    this.state = 'done';
    this.mgr.dropIgnitable(this);
    if (this.hiss) { this.hiss.stop(); this.hiss = null; }
    if (this.sirenHandle) { this.sirenHandle.stop(); this.sirenHandle = null; }
    if (this.fountainHandle) { this.fountainHandle.stop(); this.fountainHandle = null; }
    if (this.light) { this.mgr.effects.releaseLight(this.light); this.light = null; }
    if (remove) { this.mgr.removeFirework(this, true); return; }
    this.entry.object3d.traverse((o) => { if (o.isMesh) o.material = huskMat; });
    this.alive = true; // Hülle bleibt (wird nach 30 s entfernt)
    this.state = 'done';
  }

  updateActive(dt) {
    const mgr = this.mgr, e = mgr.effects;
    if (this.typeId === 'firecracker') {
      if (this.variant === 3) {
        this.preburnT -= dt;
        const pos = this.getPosition().clone();
        e.sparkBurst(pos, { count: 4, speed: 5, color: 0x40ff80, colorEnd: 0xffffff, life: 0.25, size: 0.08, gravity: 4, brightness: 4, noScale: true });
        if (this.light) {
          this.light.light.position.set(pos.x, pos.y + 0.3, pos.z);
          this.light.light.color.set(0x40ff80);
          this.light.light.intensity = rand(60, 110);
        }
        if (this.fountainHandle) this.fountainHandle.setPosition(pos);
        if (this.preburnT <= 0) {
          mgr.explosion(pos, PRESETS.flashCracker);
          e.flash(pos, 0x90ffaa, 2200, 0.35);
          this.finish(true);
        }
      } else if (this.variant === 4) {
        this.popT -= dt;
        if (this.popT <= 0 && this.popsLeft > 0) {
          this.popsLeft--;
          this.popT = 0.09;
          const b = this.entry.body;
          const p = this.getPosition().clone();
          p.x += rand(-0.22, 0.22); p.z += rand(-0.22, 0.22);
          mgr.explosion(p, PRESETS.carpetCracker);
          b.wakeUp();
          b.velocity.set(rand(-1.8, 1.8), rand(1.2, 3.0), rand(-1.8, 1.8));
          b.angularVelocity.set(rand(-8, 8), rand(-8, 8), rand(-8, 8));
        }
        if (this.popsLeft <= 0) {
          mgr.explosion(this.getPosition().clone(), PRESETS.smallCracker);
          this.finish(true);
        }
      }
      return;
    }
    if (this.typeId === 'cake') {
      this.shotT -= dt;
      while (this.shotT <= 0 && this.shotsLeft > 0) {
        this.fireShot();
        this.shotT += this.variant === 2 ? rand(0.12, 0.18) : rand(0.35, 0.5);
      }
      if (this.shotsLeft <= 0) { this.finishHusk(); }
    } else if (this.typeId === 'fountain') {
      this.time += dt;
      const up = this._upDir().clone();
      const top = this._toWorld(this.def.top, new THREE.Vector3());
      if (this.variant === 0) {
        const rate = { high: 400, medium: 250, low: 120 }[this.game.settings.quality] || 250;
        this.accum += rate * dt;
        const c0 = rgb(0xffc860, 3.5), c1 = rgb(0xff5a10, 0.8);
        while (this.accum >= 1) {
          this.accum -= 1;
          const a = Math.random() * Math.PI * 2, r = Math.tan(15 * DEG) * Math.random();
          const sp = rand(6, 10);
          let vx = Math.cos(a) * r, vz = Math.sin(a) * r, vy = 1;
          const l = Math.hypot(vx, vy, vz);
          vx /= l; vy /= l; vz /= l;
          // lokal -> Welt (Neigung des Körpers)
          const dir = new THREE.Vector3(vx, vy, vz).applyQuaternion(this._q);
          e.emitSpark({ x: top.x, y: top.y, z: top.z, vx: dir.x * sp, vy: dir.y * sp, vz: dir.z * sp, life: rand(0.8, 1.4), gravity: 9, drag: 0.3, c0, c1, s0: 0.07, s1: 0.02 });
        }
        if (this.light) {
          this.light.light.position.set(top.x, top.y + 0.8, top.z);
          this.light.light.color.set(0xffa040);
          this.light.light.intensity = rand(30, 55);
        }
        if (this.fountainHandle) this.fountainHandle.setPosition(top);
        if (this.time > 8) this.finishHusk();
      } else if (this.variant === 2) {
        const b = this.entry.body;
        const p = this.getPosition().clone();
        b.wakeUp();
        b.angularVelocity.set(rand(-1, 1), 26, rand(-1, 1));
        if (Math.random() < 0.2) { b.velocity.x += rand(-1.5, 1.5); b.velocity.z += rand(-1.5, 1.5); }
        const col = pick(PALETTE);
        const c0 = rgb(col, 3.5), c1 = rgb(col, 0.5);
        for (let i = 0; i < 4; i++) {
          const a = this.time * 24 + i * Math.PI * 0.5;
          e.emitSpark({ x: p.x, y: p.y + 0.04, z: p.z, vx: Math.cos(a) * 7, vy: rand(0.5, 2.5), vz: Math.sin(a) * 7, life: 0.45, gravity: 4, drag: 1.5, c0, c1, s0: 0.08, s1: 0.02 });
        }
        if (this.light) {
          this.light.light.position.set(p.x, p.y + 0.4, p.z);
          this.light.light.color.set(col);
          this.light.light.intensity = rand(35, 65);
        }
        if (this.fountainHandle) this.fountainHandle.setPosition(p);
        if (this.time > 1.8) {
          mgr.flights.push(new SpinnerFlight(mgr, p));
          this.finish(true);
        }
      } else {
        this.starT -= dt;
        if (this.starT <= 0 && this.stars > 0) {
          this.starT += 0.6; this.stars--;
          this.game.audio.launchThump(top);
          const dir = up.clone().add(new THREE.Vector3(rand(-0.05, 0.05), 0, rand(-0.05, 0.05))).normalize();
          mgr.addComet(top, dir.multiplyScalar(20), pick(PALETTE), 1.3, null, 1);
          e.sparkBurst(top, { count: 8, speed: 3, color: 0xffcc66, life: 0.3, size: 0.06, up: 1, brightness: 4 });
          e.flash(top, 0xffaa44, 40, 0.2);
        }
        if (this.stars <= 0 && this.starT < -0.5) this.finishHusk();
      }
    }
  }

  finishHusk() {
    if (this.state === 'done') return;
    this.finish(false);
  }

  fireShot() {
    const mgr = this.mgr, e = mgr.effects;
    this.shotsLeft--;
    const idx = this.shotIdx++;
    let ax, az;
    if (this.variant === 0) {
      const j = Math.floor(idx / 2);
      ax = (idx % 2 === 0 ? -1 : 1) * (4 + j * 3.5) * DEG;
      az = rand(-0.03, 0.03);
    } else if (this.variant === 2) {
      ax = rand(-28, 28) * DEG; az = rand(-28, 28) * DEG;
    } else {
      ax = rand(-20, 20) * DEG; az = rand(-20, 20) * DEG;
    }
    const dir = new THREE.Vector3(-Math.cos(ax) * Math.sin(az), Math.cos(ax) * Math.cos(az), Math.sin(ax));
    const b = this.entry.body;
    this._q.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
    dir.applyQuaternion(this._q);
    const top = this._toWorld(this.def.top, new THREE.Vector3());
    mgr.addComet(top, dir.multiplyScalar(28), pick(PALETTE), rand(1.1, 1.4), pick(['chrysanthemum', 'chrysanthemum', 'ring', 'crackling', 'palm']), 0.5);
    this.game.audio.launchThump(top);
    e.sparkBurst(top, { count: 12, speed: 5, color: 0xffcc66, life: 0.35, size: 0.07, up: 1, brightness: 4 });
    e.smokePuff(top, { count: 2, size: 0.3, sizeEnd: 1.2, life: 1.5, spread: 1.5, color: 0x666670, alpha: 0.3 });
    e.flash(top, 0xffaa55, 80, 0.2);
    this.shotLightRecoil();
  }

  shotLightRecoil() {
    const b = this.entry.body;
    b.wakeUp();
    if (this.variant === 2) b.angularVelocity.set(rand(-1.5, 1.5), rand(-2, 2), rand(-1.5, 1.5));
  }

  dispose() {
    if (this.hiss) { this.hiss.stop(); this.hiss = null; }
    if (this.sirenHandle) { this.sirenHandle.stop(); this.sirenHandle = null; }
    if (this.fountainHandle) { this.fountainHandle.stop(); this.fountainHandle = null; }
    if (this.light) { this.mgr.effects.releaseLight(this.light); this.light = null; }
  }
}

// ---------------------------------------------------------------------------
// Fliegende Objekte: Raketen und Kometen (Batterie-Schüsse)
// ---------------------------------------------------------------------------
class Comet {
  constructor(mgr, pos, vel, color, life, pattern, scale) {
    this.mgr = mgr; this.pos = pos.clone(); this.vel = vel.clone(); this.color = color;
    this.life = life; this.pattern = pattern; this.scale = scale; this.t = 0;
  }
  update(dt) {
    this.t += dt;
    this.vel.y -= 9.8 * dt;
    this.pos.addScaledVector(this.vel, dt);
    const e = this.mgr.effects;
    e.emitSpark({
      x: this.pos.x, y: this.pos.y, z: this.pos.z,
      vx: rand(-0.5, 0.5), vy: rand(-0.5, 0.5), vz: rand(-0.5, 0.5),
      life: 0.5, gravity: 1, c0: rgb(this.color, 3), c1: rgb(this.color, 0.4), s0: 0.1, s1: 0.02,
    });
    if (this.t >= this.life || this.pos.y < 0.05) {
      if (this.pattern) this.mgr.burst(this.pos, this.pattern, this.color, this.scale);
      return false;
    }
    return true;
  }
  dispose() {}
}

const rocketGeo = (() => {
  const g = new THREE.Group();
  return g;
})();
void rocketGeo;

class RocketFlight {
  constructor(mgr, pos, dir, pattern, color) {
    this.mgr = mgr; this.pos = pos.clone(); this.dir = dir.clone().normalize();
    this.vel = this.dir.clone().multiplyScalar(8);
    this.pattern = pattern; this.color = color;
    this.t = 0; this.burn = 1.3; this.thrust = 20;
    this.sparkAcc = 0; this.smokeT = 0;
    this.mesh = new THREE.Group();
    this.mesh.add(mesh(gcyl(0.04, 0.04, 0.35, 8), solid(0xcc2020, 0.3), 0, 0, 0));
    this.mesh.add(mesh(gcone(0.04, 0.1, 8), solid(0xdddddd, 0.3), 0, 0.22, 0));
    const tail = new THREE.Mesh(gcone(0.05, 0.35, 8), new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: 0.9 }));
    tail.material.color.setRGB(3, 1.6, 0.4);
    tail.rotation.x = Math.PI; tail.position.y = -0.32;
    this.mesh.add(tail);
    this.tail = tail;
    this.mesh.position.copy(this.pos);
    mgr.game.scene.add(this.mesh);
    this.whistle = mgr.game.audio.whistle(this.pos, 2);
    this.tmp = new THREE.Vector3();
  }
  update(dt) {
    this.t += dt;
    const e = this.mgr.effects;
    if (this.t < this.burn) {
      const sp = this.vel.length();
      const td = sp > 2 ? this.tmp.copy(this.vel).normalize() : this.dir;
      this.vel.addScaledVector(td, this.thrust * dt);
      this.vel.x += (Math.random() - 0.5) * 6 * dt;
      this.vel.z += (Math.random() - 0.5) * 6 * dt;
    }
    this.vel.y -= 9.8 * dt;
    this.vel.multiplyScalar(1 - 0.12 * dt);
    this.pos.addScaledVector(this.vel, dt);
    this.mesh.position.copy(this.pos);
    const vd = this.tmp.copy(this.vel).normalize();
    this.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vd);
    this.tail.visible = this.t < this.burn;
    this.whistle.setPosition(this.pos);

    if (this.t < this.burn + 0.3) {
      this.sparkAcc += 120 * this.mgr.effects.ps * dt;
      const c0 = rgb(0xffc060, 3.5), c1 = rgb(0xff5a10, 0.6);
      while (this.sparkAcc >= 1) {
        this.sparkAcc -= 1;
        const bx = this.pos.x - vd.x * 0.3, by = this.pos.y - vd.y * 0.3, bz = this.pos.z - vd.z * 0.3;
        e.emitSpark({ x: bx, y: by, z: bz, vx: rand(-1, 1) - vd.x * 2, vy: rand(-1, 1) - vd.y * 2, vz: rand(-1, 1) - vd.z * 2, life: 0.5, gravity: 3, drag: 1, c0, c1, s0: 0.09, s1: 0.02 });
      }
      this.smokeT -= dt;
      if (this.smokeT <= 0) {
        this.smokeT = 0.04;
        e.emitSmoke({ x: this.pos.x - vd.x * 0.4, y: this.pos.y - vd.y * 0.4, z: this.pos.z - vd.z * 0.4, vx: rand(-0.3, 0.3), vy: rand(-0.3, 0.3), vz: rand(-0.3, 0.3), life: 2.5, drag: 1, rise: 0.2,
          c0: rgb(0x555560, 1), c1: rgb(0x555560, 1), s0: 0.2, s1: 1.4, alpha: 0.35 });
      }
    }
    if (this.t >= this.burn + 0.5 || (this.pos.y < 0.1 && this.t > 0.3)) {
      this.mgr.burst(this.pos, this.pattern, this.color, 1);
      this.dispose();
      return false;
    }
    return true;
  }
  dispose() {
    this.whistle.stop();
    this.mgr.game.scene.remove(this.mesh);
  }
}

// Schwere Bomben-Rakete mit Aufprallzündung (Raycast)
class WarheadRocketFlight {
  constructor(mgr, pos, dir, variant) {
    this.mgr = mgr; this.pos = pos.clone(); this.dir = dir.clone().normalize();
    this.variant = variant;
    this.vel = this.dir.clone().multiplyScalar(variant === 2 ? 7 : 10);
    this.t = 0;
    this.burn = variant === 2 ? 1.8 : 1.5;
    this.thrust = variant === 2 ? 22 : 24;
    this.sparkAcc = 0; this.smokeT = 0;
    this.mesh = new THREE.Group();
    if (variant === 2) {
      this.mesh.add(mesh(gcyl(0.2, 0.2, 0.56, 12), solid(0xb81c1c, 0.2), 0, 0, 0));
      this.mesh.add(mesh(gcyl(0.21, 0.21, 0.05, 12), solid(0xf0c020, 0.3), 0, 0.14, 0));
    } else {
      this.mesh.add(mesh(gcyl(0.06, 0.07, 0.45, 10), solid(variant === 1 ? 0xb02020 : 0x3a3e48, 0.2), 0, 0, 0));
      this.mesh.add(mesh(gsph(variant === 1 ? 0.11 : 0.15, 12, 8), solid(variant === 1 ? 0xd02020 : 0x16161e, 0.2), 0, 0.28, 0));
    }
    const tail = new THREE.Mesh(gcone(0.09, 0.5, 8), new THREE.MeshBasicMaterial({ toneMapped: false, transparent: true, opacity: 0.9 }));
    tail.material.color.setRGB(3.5, 1.5, 0.3);
    tail.rotation.x = Math.PI; tail.position.y = -0.45;
    this.mesh.add(tail);
    this.tail = tail;
    this.mesh.position.copy(this.pos);
    mgr.game.scene.add(this.mesh);
    this.jet = mgr.game.audio.bomberJet(this.pos, 2.5);
    this.tmp = new THREE.Vector3();
    this.ray = new THREE.Raycaster();
  }
  update(dt) {
    this.t += dt;
    const e = this.mgr.effects;
    if (this.t < this.burn) {
      const sp = this.vel.length();
      const td = sp > 2 ? this.tmp.copy(this.vel).normalize() : this.dir;
      this.vel.addScaledVector(td, this.thrust * dt);
      const wob = this.variant === 2 ? 12 : 4;
      this.vel.x += (Math.random() - 0.5) * wob * dt;
      this.vel.z += (Math.random() - 0.5) * wob * dt;
    }
    this.vel.y -= 9.8 * dt;
    this.vel.multiplyScalar(1 - 0.08 * dt);

    const step = this.tmp.copy(this.vel).multiplyScalar(dt);
    const stepLen = step.length();
    let hit = false;
    if (this.t > 0.14 && stepLen > 0.01) {
      this.ray.set(this.pos, step.clone().normalize());
      this.ray.far = stepLen + 0.35;
      const hits = this.ray.intersectObjects([this.mgr.physics.staticRoot, this.mgr.physics.dynamicRoot], true);
      if (hits.length) {
        this.pos.copy(hits[0].point);
        hit = true;
      }
    }
    if (!hit) this.pos.add(step);
    this.mesh.position.copy(this.pos);
    const vd = this.tmp.copy(this.vel).normalize();
    this.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), vd);
    this.tail.visible = this.t < this.burn;
    this.jet.setPosition(this.pos);

    if (this.t < this.burn + 0.3) {
      this.sparkAcc += 160 * e.ps * dt;
      const c0 = rgb(0xff9933, 3.8), c1 = rgb(0xff3300, 0.5);
      while (this.sparkAcc >= 1) {
        this.sparkAcc -= 1;
        e.emitSpark({
          x: this.pos.x - vd.x * 0.4, y: this.pos.y - vd.y * 0.4, z: this.pos.z - vd.z * 0.4,
          vx: rand(-1.5, 1.5) - vd.x * 3, vy: rand(-1.5, 1.5) - vd.y * 3, vz: rand(-1.5, 1.5) - vd.z * 3,
          life: 0.55, gravity: 3, drag: 1, c0, c1, s0: 0.13, s1: 0.03,
        });
      }
      this.smokeT -= dt;
      if (this.smokeT <= 0) {
        this.smokeT = 0.03;
        e.emitSmoke({
          x: this.pos.x - vd.x * 0.5, y: this.pos.y - vd.y * 0.5, z: this.pos.z - vd.z * 0.5,
          vx: rand(-0.5, 0.5), vy: rand(-0.5, 0.5), vz: rand(-0.5, 0.5), life: 3, drag: 1, rise: 0.3,
          c0: rgb(0x404048, 1), c1: rgb(0x303036, 1), s0: 0.35, s1: 1.9, alpha: 0.45,
        });
      }
    }

    if (hit || this.t >= this.burn + 0.5 || (this.pos.y < 0.15 && this.t > 0.18)) {
      if (this.variant === 0) {
        this.mgr.explosion(this.pos, PRESETS.mega);
        this.mgr.burst(this.pos, 'chrysanthemum', 0xff5522, 0.8);
      } else if (this.variant === 1) {
        this.mgr.explosion(this.pos, PRESETS.barrel);
        this.mgr.spawnBomblets(this.pos, 9);
      } else {
        this.mgr.explosion(this.pos, PRESETS.fuelBarrel);
      }
      this.dispose();
      return false;
    }
    return true;
  }
  dispose() {
    this.jet.stop();
    this.mgr.game.scene.remove(this.mesh);
  }
}

// Aufsteigender Bodenwirbel-UFO
class SpinnerFlight {
  constructor(mgr, pos) {
    this.mgr = mgr; this.pos = pos.clone();
    this.vel = new THREE.Vector3(rand(-2, 2), 16, rand(-2, 2));
    this.t = 0; this.life = rand(0.9, 1.3);
    this.mesh = new THREE.Mesh(gcyl(0.16, 0.16, 0.06, 12), paperMat(0x8020c0, 0x40ffff));
    this.mesh.position.copy(this.pos);
    mgr.game.scene.add(this.mesh);
    this.whir = mgr.game.audio.spinnerWhir(this.pos, 1.4);
  }
  update(dt) {
    this.t += dt;
    this.vel.y -= 9.8 * dt;
    this.pos.addScaledVector(this.vel, dt);
    this.mesh.position.copy(this.pos);
    this.mesh.rotation.y += dt * 30;
    this.whir.setPosition(this.pos);
    const col = pick(PALETTE);
    this.mgr.effects.emitSpark({
      x: this.pos.x, y: this.pos.y, z: this.pos.z,
      vx: rand(-2, 2), vy: rand(-2, 2), vz: rand(-2, 2),
      life: 0.4, gravity: 2, c0: rgb(col, 3.2), c1: rgb(col, 0.4), s0: 0.09, s1: 0.02,
    });
    if (this.t >= this.life || this.pos.y < 0.1) {
      this.mgr.burst(this.pos, 'crackling', 0xffc060, 0.65);
      this.dispose();
      return false;
    }
    return true;
  }
  dispose() {
    this.whir.stop();
    this.mgr.game.scene.remove(this.mesh);
  }
}

// Kleiner Splitter-Körper (Cluster)
class Bomblet {
  constructor(mgr, entry, timer) {
    this.mgr = mgr; this.entry = entry; this.t = timer; this.done = false;
  }
  update(dt) {
    if (this.done || !this.entry.alive) { this.done = true; return false; }
    this.t -= dt;
    const p = this.entry.body.position;
    this.mgr.effects.emitSpark({
      x: p.x, y: p.y, z: p.z, vx: rand(-0.6, 0.6), vy: rand(0.5, 1.5), vz: rand(-0.6, 0.6),
      life: 0.3, gravity: 4, c0: rgb(0xff4422, 3), c1: rgb(0xffaa00, 0.4), s0: 0.07, s1: 0.02,
    });
    if (this.t <= 0) {
      const pos = new THREE.Vector3(p.x, p.y, p.z);
      this.mgr.game.physics.remove(this.entry);
      this.mgr.explosion(pos, PRESETS.bomblet);
      this.done = true;
      return false;
    }
    return true;
  }
  dispose() {
    if (this.entry.alive) this.mgr.game.physics.remove(this.entry);
  }
}

// ---------------------------------------------------------------------------
// Explosives Fass
// ---------------------------------------------------------------------------
class Barrel {
  constructor(mgr, entry) {
    this.mgr = mgr; this.entry = entry;
    this.name = 'Explosives Fass';
    this.lit = false; this.alive = true; this.exploded = false; this.pending = false;
    this.fuseT = 0; this.hiss = null;
    this._p = new THREE.Vector3(); this._f = new THREE.Vector3(); this._q = new THREE.Quaternion();
    entry.owner = this;
    entry.onBreak = () => this.scheduleExplode();
  }
  getPosition() { const p = this.entry.body.position; return this._p.set(p.x, p.y, p.z); }
  getFuseWorldPos() {
    const b = this.entry.body;
    this._q.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
    this._f.set(0, 0.5, 0).applyQuaternion(this._q);
    this._f.x += b.position.x; this._f.y += b.position.y; this._f.z += b.position.z;
    return this._f;
  }
  ignite(override) {
    if (this.lit || !this.alive) return;
    this.lit = true;
    this.fuseT = override ?? 2.0;
    const fp = this.getFuseWorldPos();
    this.mgr.game.audio.ignite(fp);
    this.hiss = this.mgr.game.audio.fuseHiss(fp);
  }
  scheduleExplode() {
    if (this.pending || this.exploded) return;
    this.pending = true;
    this.mgr.game.after(rand(0.15, 0.35), () => this.explode());
  }
  update(dt) {
    if (!this.lit || this.exploded) return;
    this.fuseT -= dt;
    const fp = this.getFuseWorldPos();
    this.mgr.effects.sparkBurst(fp, { count: 3, speed: 2.5, color: 0xffcc66, life: 0.3, size: 0.05, gravity: 4, brightness: 4, noScale: true });
    if (this.hiss) this.hiss.setPosition(fp);
    if (this.fuseT <= 0) this.explode();
  }
  explode() {
    if (this.exploded) return;
    this.exploded = true; this.alive = false; this.lit = true;
    if (this.hiss) { this.hiss.stop(); this.hiss = null; }
    const pos = this.getPosition().clone();
    if (this.entry.alive) {
      this.entry.onBreak = null;
      this.mgr.game.physics.breakEntry(this.entry, { x: 0, y: 1, z: 0 });
    }
    this.mgr.dropIgnitable(this);
    this.mgr.explosion(pos, PRESETS.barrel);
  }
  dispose() { if (this.hiss) { this.hiss.stop(); this.hiss = null; } }
}

// ---------------------------------------------------------------------------
// Auto-Zustand (Rauch, Brand, Explosion)
// ---------------------------------------------------------------------------
class Car {
  constructor(mgr, entry, paint) {
    this.mgr = mgr; this.entry = entry; this.paint = paint;
    this.smoking = false; this.exploded = false; this.pending = false;
    this.smokeT = 0; this.burnT = 0; this.smokeLeft = 15; this.light = null;
    this._v = new THREE.Vector3(); this._q = new THREE.Quaternion();
    entry.onDamage = (e) => {
      if (this.exploded) return;
      if (e.health < 500) this.smoking = true;
      if (e.health <= 0 && !this.pending) {
        this.pending = true;
        mgr.game.after(rand(0.05, 0.25), () => this.explode());
      }
    };
  }
  worldPoint(x, y, z) {
    const b = this.entry.body;
    this._q.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
    this._v.set(x, y, z).applyQuaternion(this._q);
    this._v.x += b.position.x; this._v.y += b.position.y; this._v.z += b.position.z;
    return this._v;
  }
  explode() {
    if (this.exploded || !this.entry.alive) return;
    this.exploded = true;
    const b = this.entry.body;
    const pos = new THREE.Vector3(b.position.x, b.position.y, b.position.z);
    this.mgr.explosion(pos, PRESETS.car);
    b.wakeUp();
    b.velocity.y += 7;
    b.angularVelocity.set(rand(-2, 2), rand(-1, 1), rand(-2, 2));
    this.paint.color.set(0x0a0a0a);
    this.paint.metalness = 0.1; this.paint.roughness = 0.9;
    this.burnT = 20;
    this.light = this.mgr.effects.acquireLight();
  }
  update(dt) {
    const e = this.mgr.effects;
    if (!this.entry.alive) { this.dispose(); return; }
    if (this.exploded) {
      if (this.burnT > 0) {
        this.burnT -= dt;
        this.smokeT -= dt;
        const p = this.worldPoint(0.8, 0.9, 0);
        if (this.smokeT <= 0) {
          this.smokeT = 0.07;
          e.sparkBurst(p, { count: 3, speed: 2, color: 0xffaa33, colorEnd: 0xff2200, life: 0.7, size: 0.35, gravity: -3, drag: 1, up: 0.8, brightness: 1.6 });
          e.smokePuff(p, { count: 1, size: 0.6, sizeEnd: 2.4, life: 3.5, spread: 1, rise: 1.4, alpha: 0.55, color: 0x151518 });
        }
        if (this.light) {
          this.light.light.position.set(p.x, p.y + 0.8, p.z);
          this.light.light.color.set(0xff8030);
          this.light.light.intensity = this.burnT > 0 ? rand(40, 90) * Math.min(1, this.burnT / 3) : 0;
        }
        if (this.burnT <= 0) this.dispose();
      }
    } else if (this.smoking && this.smokeLeft > 0) {
      this.smokeLeft -= dt;
      this.smokeT -= dt;
      if (this.smokeT <= 0) {
        this.smokeT = 0.12;
        const p = this.worldPoint(1.5, 0.9, 0);
        e.smokePuff(p, { count: 1, size: 0.4, sizeEnd: 1.8, life: 3, spread: 0.6, rise: 1, alpha: 0.4, color: 0x2a2a2e });
        if (Math.random() < 0.15) e.sparkBurst(p, { count: 4, speed: 3, color: 0xffcc66, life: 0.5, size: 0.06, gravity: 9, brightness: 4 });
      }
    }
  }
  dispose() {
    if (this.light) { this.mgr.effects.releaseLight(this.light); this.light = null; }
  }
}

// ---------------------------------------------------------------------------
// Zündschnur-Verbindung
// ---------------------------------------------------------------------------
class FuseLink {
  constructor(mgr, a, b) {
    this.mgr = mgr; this.a = a; this.b = b;
    const A = a.getFuseWorldPos().clone(), B = b.getFuseWorldPos().clone();
    const mid = A.clone().add(B).multiplyScalar(0.5);
    mid.y = Math.max(0.03, mid.y - 0.3);
    this.curve = new THREE.QuadraticBezierCurve3(A, mid, B);
    this.length = Math.max(0.1, this.curve.getLength());
    this.tub = 24; this.rad = 4;
    this.geo = new THREE.TubeGeometry(this.curve, this.tub, 0.015, this.rad, false);
    this.mesh = new THREE.Mesh(this.geo, tubeFuseMat);
    this.mesh.frustumCulled = false;
    mgr.game.scene.add(this.mesh);
    this.state = 'idle'; this.t = 0; this.hiss = null;
    this.dur = Math.max(0.5, this.length / 1.5);
    this.p = new THREE.Vector3();
    this.done = false;
  }
  update(dt) {
    if (this.state === 'idle') {
      if (this.a.lit) {
        this.state = 'burning';
        this.hiss = this.mgr.game.audio.fuseHiss(this.a.getFuseWorldPos());
      }
      return;
    }
    this.t += dt / this.dur;
    const t = Math.min(1, this.t);
    this.curve.getPoint(t, this.p);
    this.mgr.effects.sparkBurst(this.p, { count: 3, speed: 2.5, color: 0xffcc66, life: 0.3, size: 0.05, gravity: 4, brightness: 4, noScale: true });
    if (this.hiss) this.hiss.setPosition(this.p);
    this.geo.setDrawRange(Math.floor(t * this.tub) * this.rad * 6, Infinity);
    if (this.t >= 1) {
      if (this.b.alive && !this.b.lit) this.b.ignite();
      this.dispose();
      this.done = true;
    }
  }
  dispose() {
    if (this.hiss) { this.hiss.stop(); this.hiss = null; }
    if (this.mesh.parent) this.mgr.game.scene.remove(this.mesh);
    this.geo.dispose();
  }
}

// ===========================================================================
export class FireworkManager {
  constructor(game) {
    this.game = game;
    this.effects = game.effects;
    this.physics = game.physics;
    this.fireworks = [];
    this.ignitables = [];
    this.barrels = [];
    this.cars = [];
    this.flights = [];
    this.bomblets = [];
    this.links = [];
    this.selected = 0;
    this.variantIdx = SLOTS.map(() => 0);
    this.yaw = 0;
    this.tiltSteps = [0, 45 * DEG, 82 * DEG];
    this.tiltIdx = 0;
    this.fuseStart = null;
    this.target = null;
    this.hintText = null;

    this.ray = new THREE.Raycaster();
    this.ray.far = 12;
    this.mouse = new THREE.Vector2(0, 0);
    this.preview = { valid: false, pos: new THREE.Vector3() };
    this._dir = new THREE.Vector3();
    this._v = new THREE.Vector3();

    // Ghost
    this.ghost = new THREE.Group();
    this.ghost.visible = false;
    game.scene.add(this.ghost);
    this.ghostKey = '';

    // Marker
    const tg = new THREE.TorusGeometry(0.2, 0.02, 6, 24); tg.rotateX(Math.PI / 2);
    const mk = (r, g, b) => {
      const m = new THREE.MeshBasicMaterial({ toneMapped: false, depthTest: false, transparent: true });
      m.color.setRGB(r, g, b);
      const mm = new THREE.Mesh(tg, m);
      mm.visible = false; mm.renderOrder = 10; mm.frustumCulled = false;
      game.scene.add(mm);
      return mm;
    };
    this.markerHover = mk(2, 1.6, 0.3);
    this.markerStart = mk(0.3, 1.8, 2);
  }

  // ---------- Hotbar ----------
  slotInfo() {
    return SLOTS.map((s, i) => ({ emoji: s.emoji, name: s.name, variant: s.variants[this.variantIdx[i]] || '' }));
  }
  refreshHotbar() { this.game.ui.renderHotbar(this.slotInfo(), this.selected); }

  isFuseSelected() { return SLOTS[this.selected].id === 'fuse'; }
  getTilt() { return this.tiltSteps[this.tiltIdx]; }
  cycleTilt() {
    this.tiltIdx = (this.tiltIdx + 1) % this.tiltSteps.length;
    const labels = ['Aufrecht', '45° Schräg', 'Flach (Torpedo)'];
    this.game.ui.toast('Winkel: ' + labels[this.tiltIdx]);
  }

  selectSlot(i) {
    if (i < 0 || i >= SLOTS.length) return;
    if (i === this.selected) { this.cycleVariant(); return; }
    this.selected = i;
    if (!this.isFuseSelected()) this.fuseStart = null;
    this.refreshHotbar();
  }
  nextSlot(d) { this.selected = (this.selected + d + SLOTS.length) % SLOTS.length; if (!this.isFuseSelected()) this.fuseStart = null; this.refreshHotbar(); }
  cycleVariant() {
    if (this.isFuseSelected()) { this.fuseStart = null; this.game.ui.toast('Zündschnur-Start zurückgesetzt'); return; }
    const n = SLOTS[this.selected].variants.length;
    this.variantIdx[this.selected] = (this.variantIdx[this.selected] + 1) % n;
    this.refreshHotbar();
  }

  // ---------- Erzeugen ----------
  spawn(typeId, variantIdx, pos, yaw = 0, o = {}) {
    if (this.fireworks.length >= 80) { this.game.ui.toast('Limit erreicht (80 Feuerwerkskörper)'); return null; }
    const def = makeModel(typeId, variantIdx);
    const tilt = o.tilt || 0;
    const spawnY = pos.y + 0.02 + (!o.velocity && tilt ? Math.sin(tilt) * 0.22 : 0);
    const entry = this.physics.addProp(def.model, {
      parts: def.parts, mass: def.mass, comY: def.comY,
      pos: new THREE.Vector3(pos.x, spawnY, pos.z), yaw, tilt, tag: 'firework', kind: 'firework',
      destructible: false, radius: def.radius, size: def.size,
    });
    if (def.damp) { entry.body.linearDamping = def.damp[0]; entry.body.angularDamping = def.damp[1]; }
    const fw = new Firework(this, typeId, variantIdx, entry, def);
    entry.owner = fw;
    this.fireworks.push(fw);
    this.ignitables.push(fw);
    if (o.velocity) {
      entry.body.velocity.set(o.velocity.x, o.velocity.y, o.velocity.z);
      entry.body.angularVelocity.set(rand(-6, 6), rand(-6, 6), rand(-6, 6));
    }
    if (o.lit) fw.ignite();
    return fw;
  }

  removeFirework(fw, silentEntry) {
    fw.dispose();
    fw.alive = false;
    this.dropIgnitable(fw);
    const i = this.fireworks.indexOf(fw);
    if (i >= 0) this.fireworks.splice(i, 1);
    if (fw.entry.alive) this.physics.remove(fw.entry);
    void silentEntry;
  }
  dropIgnitable(ig) {
    const i = this.ignitables.indexOf(ig);
    if (i >= 0) this.ignitables.splice(i, 1);
  }

  registerBarrel(entry) {
    const b = new Barrel(this, entry);
    this.barrels.push(b);
    this.ignitables.push(b);
    return b;
  }
  registerCar(entry, paint) {
    const c = new Car(this, entry, paint);
    this.cars.push(c);
    return c;
  }

  // ---------- Aktionen ----------
  primaryAction(shift) {
    if (this.isFuseSelected()) { this.fuseClick(); return; }
    const slot = SLOTS[this.selected];
    const variant = this.variantIdx[this.selected];
    const cam = this.game.camera;
    if (shift) {
      cam.getWorldDirection(this._dir);
      const p = cam.position.clone().addScaledVector(this._dir, 0.7);
      p.y -= 0.25;
      const vel = this._dir.clone().multiplyScalar(14); vel.y += 2;
      this.spawn(slot.id, variant, p, this.game.player.yaw, { velocity: vel, lit: true });
      return;
    }
    if (!this.preview.valid) return;
    this.spawn(slot.id, variant, this.preview.pos, this.yaw, { tilt: this.getTilt() });
  }

  igniteTarget() {
    const t = this.getTarget();
    if (t) t.ignite();
  }

  finale() {
    const list = this.fireworks.filter((f) => f.state === 'idle');
    if (!list.length) { this.game.ui.toast('Nichts zu zünden'); return; }
    this.game.ui.toast('FINALE! (' + list.length + ')');
    for (const f of list) this.game.after(Math.random() * 0.3, () => f.ignite());
  }

  getTarget() {
    if (!this.game.locked) return null;
    const cam = this.game.camera;
    cam.getWorldDirection(this._dir);
    const o = cam.position;
    let best = null, bestPerp = 0.7;
    for (const ig of this.ignitables) {
      if (!ig.alive) continue;
      const p = ig.getPosition();
      const vx = p.x - o.x, vy = p.y + 0.15 - o.y, vz = p.z - o.z;
      const along = vx * this._dir.x + vy * this._dir.y + vz * this._dir.z;
      if (along < 0.2 || along > 8) continue;
      const px = vx - this._dir.x * along, py = vy - this._dir.y * along, pz = vz - this._dir.z * along;
      const perp = Math.hypot(px, py, pz);
      const limit = ig.typeId === 'firecracker' ? 0.45 : 0.7;
      if (perp < Math.min(limit, bestPerp)) { best = ig; bestPerp = perp; }
    }
    return best;
  }

  fuseClick() {
    const t = this.getTarget();
    if (!t) { this.game.ui.toast('Kein Ziel anvisiert'); return; }
    if (!this.fuseStart || !this.fuseStart.alive) { this.fuseStart = t; this.game.ui.toast('Start: ' + t.name + ' – nun Ziel anklicken'); return; }
    if (this.fuseStart === t) return;
    this.links.push(new FuseLink(this, this.fuseStart, t));
    this.game.ui.toast('Zündschnur verbunden');
    this.fuseStart = t;
  }

  // ---------- Explosionen ----------
  explosion(pos, p) {
    const g = this.game, e = this.effects;
    e.sparkBurst(pos, { count: p.sparks, speed: p.sparkSpeed, color: 0xffcc66, colorEnd: 0xff4400, life: 0.9, size: 0.14, gravity: 9, drag: 1.2, brightness: 3.5 });
    e.smokePuff(pos, { count: p.smoke, size: p.smokeSize, sizeEnd: p.smokeSize * 3, life: 3, spread: p.radius * 0.5, rise: 1, alpha: 0.5 });
    if (p.fireball) e.fireball(pos, p.fireball);
    if (p.dirt && pos.y < 2) e.dirt(pos, p.dirt);
    if (p.shock) e.shockwave(pos, p.radius * 1.5);
    e.flash(pos, 0xffaa55, p.flash, p.sound === 'mega' ? 1.0 : 0.5);
    e.scorch(pos, p.radius * 0.4);
    g.physics.applyExplosion(pos, p.radius, p.force, p.damage);
    g.addShake(p.shake, pos, p.radius);
    g.audio.explosion(pos, p.sound, g.audio.delayFor(pos));

    // Kettenreaktion
    for (const ig of [...this.ignitables]) {
      if (!ig.alive || ig.lit) continue;
      const q = ig.getPosition();
      const d = Math.hypot(q.x - pos.x, q.y - pos.y, q.z - pos.z);
      if (d < p.radius * 0.6 && Math.random() < 0.7) ig.ignite(rand(0.1, 0.5));
    }
  }

  burst(pos, pattern, color, scale = 1) {
    const g = this.game, e = this.effects;
    const ps = e.ps;
    const N = (n) => Math.max(8, Math.round(n * ps * scale));
    if (pattern === 'random') pattern = pick(['chrysanthemum', 'willow', 'ring', 'crackling', 'palm']);
    const c3 = rgb(color, 3.2), c1 = rgb(color, 0.5);

    if (pattern === 'chrysanthemum') {
      const n = N(220), ga = Math.PI * (3 - Math.sqrt(5));
      for (let i = 0; i < n; i++) {
        const y = 1 - (i / (n - 1)) * 2, r = Math.sqrt(1 - y * y), th = ga * i;
        const sp = rand(13, 18) * (0.5 + 0.5 * scale);
        e.emitSpark({ x: pos.x, y: pos.y, z: pos.z, vx: Math.cos(th) * r * sp, vy: y * sp, vz: Math.sin(th) * r * sp,
          life: rand(1.6, 2.2), drag: 1.4, gravity: 3, c0: c3, c1, s0: 0.13, s1: 0.05, trail: i % 3 === 0 ? 0.08 : 0 });
      }
    } else if (pattern === 'palm') {
      const arms = 10;
      for (let a = 0; a < arms; a++) {
        const col = pick(PALETTE);
        const pc0 = rgb(col, 3.5), pc1 = rgb(col, 0.5);
        const th = (a / arms) * Math.PI * 2 + rand(-0.2, 0.2);
        const y = rand(-0.3, 0.8), r = Math.sqrt(Math.max(0.05, 1 - y * y));
        const dx = Math.cos(th) * r, dy = y, dz = Math.sin(th) * r;
        for (let k = 0; k < Math.max(4, Math.round(6 * ps)); k++) {
          const sp = rand(13, 19) * (0.6 + 0.4 * scale);
          e.emitSpark({
            x: pos.x, y: pos.y, z: pos.z,
            vx: dx * sp + rand(-0.8, 0.8), vy: dy * sp + rand(-0.8, 0.8), vz: dz * sp + rand(-0.8, 0.8),
            life: rand(1.8, 2.5), drag: 1.3, gravity: 4.2, c0: pc0, c1: pc1, s0: 0.18, s1: 0.05, trail: 0.05,
          });
        }
      }
      e.sparkBurst(pos, { count: 24, speed: 6, color: 0xffd070, life: 0.8, size: 0.11, gravity: 3, brightness: 3.5 });
    } else if (pattern === 'willow') {
      const n = N(130), ga = Math.PI * (3 - Math.sqrt(5));
      const w0 = rgb(0xffc060, 3), w1 = rgb(0xff7a20, 0.4);
      for (let i = 0; i < n; i++) {
        const y = 1 - (i / (n - 1)) * 2, r = Math.sqrt(1 - y * y), th = ga * i;
        const sp = rand(8, 10) * (0.5 + 0.5 * scale);
        e.emitSpark({ x: pos.x, y: pos.y, z: pos.z, vx: Math.cos(th) * r * sp, vy: y * sp, vz: Math.sin(th) * r * sp,
          life: rand(3.5, 4.5), drag: 1.6, gravity: 2.5, c0: w0, c1: w1, s0: 0.12, s1: 0.04, trail: i % 2 === 0 ? 0.07 : 0 });
      }
    } else if (pattern === 'ring') {
      const nrm = new THREE.Vector3(rand(-1, 1), rand(-0.3, 1), rand(-1, 1)).normalize();
      const u = new THREE.Vector3(1, 0, 0).cross(nrm);
      if (u.lengthSq() < 0.01) u.set(0, 0, 1).cross(nrm);
      u.normalize();
      const v = nrm.clone().cross(u);
      const n = N(70);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2, sp = 14 * (0.5 + 0.5 * scale);
        const dx = u.x * Math.cos(a) + v.x * Math.sin(a), dy = u.y * Math.cos(a) + v.y * Math.sin(a), dz = u.z * Math.cos(a) + v.z * Math.sin(a);
        e.emitSpark({ x: pos.x, y: pos.y, z: pos.z, vx: dx * sp, vy: dy * sp, vz: dz * sp, life: rand(1.5, 1.8), drag: 1.6, gravity: 2, c0: c3, c1, s0: 0.14, s1: 0.05, trail: i % 2 ? 0.08 : 0 });
      }
      e.sparkBurst(pos, { count: 10, speed: 4, color: 0xffffff, life: 0.6, size: 0.1, gravity: 2 });
    } else { // crackling
      const n = N(110), ga = Math.PI * (3 - Math.sqrt(5));
      const g0 = rgb(0xffd070, 3), g1 = rgb(0xffffff, 1.5);
      for (let i = 0; i < n; i++) {
        const y = 1 - (i / (n - 1)) * 2, r = Math.sqrt(1 - y * y), th = ga * i;
        const sp = rand(10, 13) * (0.5 + 0.5 * scale);
        e.emitSpark({ x: pos.x, y: pos.y, z: pos.z, vx: Math.cos(th) * r * sp, vy: y * sp, vz: Math.sin(th) * r * sp,
          life: rand(1.6, 2.0), drag: 1.8, gravity: 3, c0: g0, c1: g1, s0: 0.12, s1: 0.05, crackle: rand(0.9, 1.4), trail: i % 3 === 0 ? 0.08 : 0 });
      }
    }
    e.sparkBurst(pos, { count: 12, speed: 3, color: 0xffffff, life: 0.25, size: 0.5, brightness: 4, gravity: 0, noScale: true });
    e.smokePuff(pos, { count: 2, size: 2, sizeEnd: 7, life: 6, spread: 0.5, rise: 0.1, alpha: 0.18, color: 0x50505a, noScale: true });
    e.flash(pos, color, 3000 * Math.min(1, scale + 0.3), 0.8);
    g.audio.explosion(pos, 'burst', g.audio.delayFor(pos));
    g.addShake(0.07 * scale, pos, 35);
  }

  addComet(pos, vel, color, life, pattern, scale) {
    this.flights.push(new Comet(this, pos, vel, color, life, pattern, scale));
  }

  launchRocket(fw) {
    const top = fw._toWorld(fw.def.top, new THREE.Vector3());
    const dir = fw._upDir().clone();
    let pattern = ['chrysanthemum', 'willow', 'ring', 'crackling', 'palm', 'random'][fw.variant];
    if (pattern === 'random') pattern = pick(['chrysanthemum', 'willow', 'ring', 'crackling', 'palm']);
    const color = pattern === 'willow' || pattern === 'crackling' ? 0xffc060 : pick(PALETTE);
    this.flights.push(new RocketFlight(this, top, dir, pattern, color));
    this.game.audio.launchThump(top);
    this.effects.sparkBurst(top, { count: 25, speed: 6, color: 0xffcc66, life: 0.5, size: 0.08, brightness: 4, gravity: 6 });
    this.effects.smokePuff(top, { count: 4, size: 0.4, sizeEnd: 1.6, life: 2, spread: 2, color: 0x777780, alpha: 0.4 });
    this.effects.flash(top, 0xffaa55, 100, 0.25);
  }

  launchBombRocket(fw) {
    const top = fw._toWorld(fw.def.top, new THREE.Vector3());
    const dir = fw._upDir().clone();
    this.flights.push(new WarheadRocketFlight(this, top, dir, fw.variant));
    this.game.audio.launchThump(top);
    this.effects.sparkBurst(top, { count: 35, speed: 7, color: 0xff9944, life: 0.6, size: 0.1, brightness: 4, gravity: 6 });
    this.effects.smokePuff(top, { count: 6, size: 0.5, sizeEnd: 2.0, life: 2.5, spread: 2.5, color: 0x666670, alpha: 0.45 });
    this.effects.flash(top, 0xff8833, 180, 0.3);
  }

  spawnBomblets(pos, count) {
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(gsph(0.08, 8, 6), solid(0xd02020, 0.3));
      const a = Math.random() * Math.PI * 2;
      const sp = rand(5, 12);
      const entry = this.physics.addProp(m, {
        parts: [{ type: 'sphere', r: 0.08, offset: [0, 0, 0] }],
        mass: 0.6, comY: 0,
        pos: new THREE.Vector3(pos.x + Math.cos(a) * 0.2, Math.max(0.2, pos.y + 0.2), pos.z + Math.sin(a) * 0.2),
        tag: 'firework', kind: 'firework', destructible: false, radius: 0.1, size: [0.16, 0.16, 0.16],
      });
      entry.body.velocity.set(Math.cos(a) * sp, rand(5, 11), Math.sin(a) * sp);
      this.bomblets.push(new Bomblet(this, entry, rand(0.9, 1.8)));
    }
  }

  // ---------- Vorschau / Update ----------
  updatePreview(dt) {
    const g = this.game;
    const slotId = SLOTS[this.selected].id;
    const show = g.locked && !this.isFuseSelected();
    const keys = g.player.keys;
    if (keys.has('KeyQ')) this.yaw += 2.6 * dt;
    if (keys.has('KeyE')) this.yaw -= 2.6 * dt;

    this.preview.valid = false;
    if (!show) { this.ghost.visible = false; return; }

    const key = slotId + ':' + this.variantIdx[this.selected];
    if (key !== this.ghostKey) {
      this.ghostKey = key;
      while (this.ghost.children.length) this.ghost.remove(this.ghost.children[0]);
      const m = makeModel(slotId, this.variantIdx[this.selected]).model;
      m.traverse((o) => { if (o.isMesh) { o.material = ghostMat; o.castShadow = false; } });
      this.ghost.add(m);
    }
    this.ray.setFromCamera(this.mouse, g.camera);
    const hits = this.ray.intersectObjects([this.physics.staticRoot, this.physics.dynamicRoot], true);
    let hit = null;
    for (const h of hits) {
      if (!h.object.visible || (h.object.material && h.object.material.visible === false)) continue;
      hit = h; break;
    }
    if (!hit) { this.ghost.visible = false; return; }
    const n = hit.face ? this._v.copy(hit.face.normal).transformDirection(hit.object.matrixWorld) : this._v.set(0, 1, 0);
    const p = hit.point.clone();
    if (n.y < 0.5) p.addScaledVector(n, 0.25);
    this.preview.pos.copy(p);
    this.preview.valid = true;
    this.ghost.position.set(p.x, p.y + 0.01 + Math.sin(this.getTilt()) * 0.22, p.z);
    this.ghost.rotation.order = 'YXZ';
    this.ghost.rotation.x = this.getTilt();
    this.ghost.rotation.y = this.yaw;
    this.ghost.visible = true;
  }

  update(dt) {
    const g = this.game;
    for (const fw of [...this.fireworks]) fw.update(dt);
    for (const b of [...this.barrels]) b.update(dt);
    for (const c of this.cars) c.update(dt);
    for (let i = this.flights.length - 1; i >= 0; i--) {
      if (!this.flights[i].update(dt)) this.flights.splice(i, 1);
    }
    for (let i = this.bomblets.length - 1; i >= 0; i--) {
      if (!this.bomblets[i].update(dt)) this.bomblets.splice(i, 1);
    }
    for (let i = this.links.length - 1; i >= 0; i--) {
      this.links[i].update(dt);
      if (this.links[i].done) this.links.splice(i, 1);
    }
    this.barrels = this.barrels.filter((b) => !b.exploded);

    this.updatePreview(dt);

    // Ziel & Marker
    this.target = this.getTarget();
    const t = this.target;
    if (t) {
      const p = t.getPosition();
      this.markerHover.visible = true;
      this.markerHover.position.set(p.x, p.y + 0.6, p.z);
      this.markerHover.rotation.y += dt * 3;
    } else this.markerHover.visible = false;
    if (this.fuseStart && this.fuseStart.alive) {
      const p = this.fuseStart.getPosition();
      this.markerStart.visible = true;
      this.markerStart.position.set(p.x, p.y + 0.9, p.z);
      this.markerStart.rotation.y -= dt * 2;
    } else { this.markerStart.visible = false; if (this.fuseStart && !this.fuseStart.alive) this.fuseStart = null; }

    // Hinweis
    let hint = '';
    if (g.locked) {
      if (this.isFuseSelected()) {
        hint = this.fuseStart ? `Zündschnur: Start „${this.fuseStart.name}“ – Ziel anklicken (8 = zurücksetzen)` : 'Zündschnur: erstes Objekt anklicken';
      } else if (t) {
        hint = `${t.name} – [F]/Rechtsklick: Zünden`;
      } else if (this.preview.valid) {
        hint = 'Linksklick: Platzieren · Shift+Klick: Werfen · Q/E: Drehen · V: Neigen · T: Variante';
      }
    }
    if (hint !== this.hintText) { this.hintText = hint; g.ui.setHint(hint); }
  }

  // ---------- Reset ----------
  clear() {
    for (const f of this.fireworks) f.dispose();
    for (const b of this.barrels) b.dispose();
    for (const c of this.cars) c.dispose();
    for (const f of this.flights) f.dispose();
    for (const b of this.bomblets) b.dispose();
    for (const l of this.links) l.dispose();
    this.fireworks = []; this.ignitables = []; this.barrels = []; this.cars = [];
    this.flights = []; this.bomblets = []; this.links = [];
    this.fuseStart = null;
    this.markerHover.visible = false; this.markerStart.visible = false;
  }
}
