// fireworks.js – Feuerwerkstypen, Explosionen, Zündschnur-System, Fässer & Autos
import * as THREE from 'three';
import { rgb } from './effects.js';
import { canvasTexture } from './map.js';

const DEG = Math.PI / 180;
const rand = (a, b) => a + Math.random() * (b - a);
const PALETTE = [0xff3030, 0x30ff60, 0x4080ff, 0xc050ff, 0xffc040, 0xffffff, 0x40ffff, 0xff60c0];
const pick = (arr) => arr[(Math.random() * arr.length) | 0];

export const PRESETS = {
  smallCracker: { radius: 4, force: 120, damage: 45, flash: 150, shake: 0.25, sound: 'small', sparks: 25, sparkSpeed: 7, smoke: 4, smokeSize: 0.5 },
  largeCracker: { radius: 7, force: 450, damage: 130, flash: 400, shake: 0.5, sound: 'large', sparks: 45, sparkSpeed: 10, smoke: 6, smokeSize: 0.8 },
  barrel: { radius: 8, force: 1500, damage: 220, flash: 800, shake: 0.7, sound: 'large', sparks: 60, sparkSpeed: 12, smoke: 8, smokeSize: 1.2, fireball: 2.5, dirt: 20 },
  car: { radius: 9, force: 5000, damage: 300, flash: 1200, shake: 0.8, sound: 'large', sparks: 80, sparkSpeed: 14, smoke: 10, smokeSize: 1.5, fireball: 3, dirt: 25 },
  mega: { radius: 18, force: 40000, damage: 900, flash: 3000, shake: 1.0, sound: 'mega', sparks: 160, sparkSpeed: 22, smoke: 20, smokeSize: 2.2, fireball: 6, dirt: 50, shock: true },
};

export const SLOTS = [
  { id: 'firecracker', name: 'Böller', emoji: '🧨', variants: ['Klein', 'Groß'] },
  { id: 'rocket', name: 'Rakete', emoji: '🚀', variants: ['Chrysantheme', 'Weide', 'Ring', 'Crackling', 'Zufall'] },
  { id: 'cake', name: 'Batterie', emoji: '🎆', variants: ['Fächer (12)', 'Salve (15)'] },
  { id: 'fountain', name: 'Vulkan', emoji: '🌋', variants: ['Vulkan', 'Römische Kerze'] },
  { id: 'mega', name: 'Mega-Bombe', emoji: '💣', variants: ['Kugelbombe'] },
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
      const big = v === 1;
      const r = big ? 0.05 : 0.035, h = big ? 0.2 : 0.14;
      g.add(mesh(gcyl(r, r, h, 10), solid(0xc01818, 0.15), 0, h / 2, 0));
      g.add(mesh(gcyl(r * 1.04, r * 1.04, 0.02, 10), solid(0xd4af37, 0.2), 0, h * 0.7, 0));
      g.add(mesh(gcyl(0.006, 0.006, 0.07, 5), fuseMat, 0, h + 0.03, 0));
      return { model: g, fuse: [0, h + 0.065, 0], top: [0, h, 0], mass: big ? 0.4 : 0.2, comY: h / 2, radius: 0.12, size: [r * 2, h, r * 2],
        parts: [{ type: 'box', half: [r, h / 2, r], offset: [0, h / 2, 0] }] };
    }
    case 'rocket': {
      const cols = [0xd02020, 0xd0a020, 0x2060d0, 0x20a040, 0x9030c0];
      const col = cols[v] ?? cols[0];
      g.add(mesh(gbox(0.36, 0.04, 0.36), solid(0x4a3220), 0, 0.02, 0));
      g.add(mesh(gcyl(0.008, 0.008, 0.7, 5), solid(0x9a7a4a), 0.05, 0.38, 0));
      g.add(mesh(gcyl(0.05, 0.05, 0.45, 12), paperMat(col, 0xffffff), 0, 0.265, 0));
      g.add(mesh(gcone(0.05, 0.13, 12), solid(0xd8d8d8, 0.1), 0, 0.555, 0));
      g.add(mesh(gcyl(0.006, 0.006, 0.07, 5), fuseMat, 0.052, 0.12, 0));
      return { model: g, fuse: [0.056, 0.14, 0], top: [0, 0.64, 0], mass: 1.2, comY: 0.25, radius: 0.35, size: [0.36, 0.64, 0.36], color: col,
        parts: [{ type: 'box', half: [0.18, 0.02, 0.18], offset: [0, 0.02, 0] }, { type: 'box', half: [0.07, 0.25, 0.07], offset: [0, 0.29, 0] }] };
    }
    case 'cake': {
      g.add(mesh(gbox(0.4, 0.3, 0.4), paperMat(0x2a3a8a, 0xffc040), 0, 0.15, 0));
      const hole = gcyl(0.04, 0.04, 0.02, 8);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) g.add(mesh(hole, solid(0x050505), -0.12 + i * 0.12, 0.305, -0.12 + j * 0.12));
      g.add(mesh(gbox(0.1, 0.012, 0.012), fuseMat, 0.24, 0.2, 0));
      return { model: g, fuse: [0.29, 0.2, 0], top: [0, 0.3, 0], mass: 2, comY: 0.15, radius: 0.3, size: [0.4, 0.3, 0.4],
        parts: [{ type: 'box', half: [0.2, 0.15, 0.2], offset: [0, 0.15, 0] }] };
    }
    case 'fountain': {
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
    this.hiss = null;
    this.light = null;
    this.age = 0;
    this._p = new THREE.Vector3();
    this._f = new THREE.Vector3();
    this._d = new THREE.Vector3();
    this._q = new THREE.Quaternion();
    this.shotsLeft = 0; this.shotIdx = 0; this.shotT = 0;
    this.time = 0; this.accum = 0; this.starT = 0; this.stars = 0;
    this.fountainHandle = null;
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
    const fuseTimes = { firecracker: [2.0, 2.5], rocket: [1.8, 1.8, 1.8, 1.8, 1.8], cake: [2.0, 2.0], fountain: [1.5, 1.5], mega: [4.0] };
    this.fuseT = override ?? (fuseTimes[this.typeId][this.variant] ?? 2);
    this.fuseTotal = this.fuseT;
    const fp = this.getFuseWorldPos();
    this.game.audio.ignite(fp);
    this.hiss = this.game.audio.fuseHiss(fp);
    this.game.effects.sparkBurst(fp, { count: 10, speed: 3, color: 0xffdd88, life: 0.3, size: 0.05, gravity: 4, brightness: 4 });
  }

  update(dt) {
    if (!this.alive) return;
    const b = this.entry.body;
    if (b.position.y < -20) { this.mgr.removeFirework(this); return; }

    if (this.state === 'lit') {
      this.fuseT -= dt;
      const fp = this.getFuseWorldPos();
      const intense = this.typeId === 'mega' && this.fuseT < 1.5 ? 2 : 1;
      this.game.effects.sparkBurst(fp, { count: 2 * intense, speed: 2 * intense, color: 0xffcc66, life: 0.3, size: 0.04, gravity: 4, brightness: 4, noScale: true });
      this.hiss.setPosition(fp);
      if (this.fuseT <= 0) { this.hiss.stop(); this.hiss = null; this.fire(); }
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
        mgr.explosion(pos, this.variant === 1 ? PRESETS.largeCracker : PRESETS.smallCracker);
        mgr.effects.smokePuff(pos, { count: 5, size: 0.3, sizeEnd: 1.2, life: 1.5, color: 0xaa2020, alpha: 0.5, spread: 3 });
        this.finish(true);
        break;
      }
      case 'rocket': mgr.launchRocket(this); this.finish(true); break;
      case 'cake':
        this.state = 'active';
        this.shotsLeft = this.variant === 0 ? 12 : 15;
        this.shotT = 0;
        break;
      case 'fountain':
        this.state = 'active';
        this.time = 0;
        if (this.variant === 0) {
          this.light = mgr.effects.acquireLight();
          this.fountainHandle = this.game.audio.fountain(pos);
        } else {
          this.stars = 8; this.starT = 0;
        }
        break;
      case 'mega':
        mgr.explosion(pos, PRESETS.mega);
        this.finish(true);
        break;
    }
  }

  finish(remove) {
    this.alive = false;
    this.state = 'done';
    this.mgr.dropIgnitable(this);
    if (this.hiss) { this.hiss.stop(); this.hiss = null; }
    if (this.fountainHandle) { this.fountainHandle.stop(); this.fountainHandle = null; }
    if (this.light) { this.mgr.effects.releaseLight(this.light); this.light = null; }
    if (remove) { this.mgr.removeFirework(this, true); return; }
    this.entry.object3d.traverse((o) => { if (o.isMesh) o.material = huskMat; });
    this.alive = true; // Hülle bleibt (wird nach 30 s entfernt)
    this.state = 'done';
  }

  updateActive(dt) {
    const mgr = this.mgr, e = mgr.effects;
    if (this.typeId === 'cake') {
      this.shotT -= dt;
      while (this.shotT <= 0 && this.shotsLeft > 0) {
        this.fireShot();
        this.shotT += rand(0.35, 0.5);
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
    } else {
      ax = rand(-20, 20) * DEG; az = rand(-20, 20) * DEG;
    }
    const dir = new THREE.Vector3(-Math.cos(ax) * Math.sin(az), Math.cos(ax) * Math.cos(az), Math.sin(ax));
    const b = this.entry.body;
    this._q.set(b.quaternion.x, b.quaternion.y, b.quaternion.z, b.quaternion.w);
    dir.applyQuaternion(this._q);
    const top = this._toWorld(this.def.top, new THREE.Vector3());
    mgr.addComet(top, dir.multiplyScalar(28), pick(PALETTE), rand(1.1, 1.4), pick(['chrysanthemum', 'chrysanthemum', 'ring', 'crackling']), 0.5);
    this.game.audio.launchThump(top);
    e.sparkBurst(top, { count: 12, speed: 5, color: 0xffcc66, life: 0.35, size: 0.07, up: 1, brightness: 4 });
    e.smokePuff(top, { count: 2, size: 0.3, sizeEnd: 1.2, life: 1.5, spread: 1.5, color: 0x666670, alpha: 0.3 });
    e.flash(top, 0xffaa55, 80, 0.2);
    this.shotLightRecoil();
  }

  shotLightRecoil() {
    const b = this.entry.body;
    b.wakeUp();
  }

  dispose() {
    if (this.hiss) { this.hiss.stop(); this.hiss = null; }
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
    this.links = [];
    this.selected = 0;
    this.variantIdx = SLOTS.map(() => 0);
    this.yaw = 0;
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

  selectSlot(i) {
    if (i < 0 || i >= SLOTS.length) return;
    if (i === this.selected) { this.cycleVariant(); return; }
    this.selected = i;
    if (i !== 5) this.fuseStart = null;
    this.refreshHotbar();
  }
  nextSlot(d) { this.selected = (this.selected + d + SLOTS.length) % SLOTS.length; if (this.selected !== 5) this.fuseStart = null; this.refreshHotbar(); }
  cycleVariant() {
    if (this.selected === 5) { this.fuseStart = null; this.game.ui.toast('Zündschnur-Start zurückgesetzt'); return; }
    const n = SLOTS[this.selected].variants.length;
    this.variantIdx[this.selected] = (this.variantIdx[this.selected] + 1) % n;
    this.refreshHotbar();
  }

  // ---------- Erzeugen ----------
  spawn(typeId, variantIdx, pos, yaw = 0, o = {}) {
    if (this.fireworks.length >= 80) { this.game.ui.toast('Limit erreicht (80 Feuerwerkskörper)'); return null; }
    const def = makeModel(typeId, variantIdx);
    const entry = this.physics.addProp(def.model, {
      parts: def.parts, mass: def.mass, comY: def.comY,
      pos: new THREE.Vector3(pos.x, pos.y + 0.02, pos.z), yaw, tag: 'firework', kind: 'firework',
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
    if (this.selected === 5) { this.fuseClick(); return; }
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
    this.spawn(slot.id, variant, this.preview.pos, this.yaw);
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
    if (pattern === 'random') pattern = pick(['chrysanthemum', 'willow', 'ring', 'crackling']);
    const c3 = rgb(color, 3.2), c1 = rgb(color, 0.5);

    if (pattern === 'chrysanthemum') {
      const n = N(220), ga = Math.PI * (3 - Math.sqrt(5));
      for (let i = 0; i < n; i++) {
        const y = 1 - (i / (n - 1)) * 2, r = Math.sqrt(1 - y * y), th = ga * i;
        const sp = rand(13, 18) * (0.5 + 0.5 * scale);
        e.emitSpark({ x: pos.x, y: pos.y, z: pos.z, vx: Math.cos(th) * r * sp, vy: y * sp, vz: Math.sin(th) * r * sp,
          life: rand(1.6, 2.2), drag: 1.4, gravity: 3, c0: c3, c1, s0: 0.13, s1: 0.05, trail: i % 3 === 0 ? 0.08 : 0 });
      }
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
    let pattern = ['chrysanthemum', 'willow', 'ring', 'crackling', 'random'][fw.variant];
    if (pattern === 'random') pattern = pick(['chrysanthemum', 'willow', 'ring', 'crackling']);
    const color = pattern === 'willow' || pattern === 'crackling' ? 0xffc060 : pick(PALETTE);
    this.flights.push(new RocketFlight(this, top, dir, pattern, color));
    this.game.audio.launchThump(top);
    this.effects.sparkBurst(top, { count: 25, speed: 6, color: 0xffcc66, life: 0.5, size: 0.08, brightness: 4, gravity: 6 });
    this.effects.smokePuff(top, { count: 4, size: 0.4, sizeEnd: 1.6, life: 2, spread: 2, color: 0x777780, alpha: 0.4 });
    this.effects.flash(top, 0xffaa55, 100, 0.25);
  }

  // ---------- Vorschau / Update ----------
  updatePreview(dt) {
    const g = this.game;
    const slotId = SLOTS[this.selected].id;
    const show = g.locked && this.selected < 5;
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
    this.ghost.position.set(p.x, p.y + 0.01, p.z);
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
      if (this.selected === 5) {
        hint = this.fuseStart ? `Zündschnur: Start „${this.fuseStart.name}“ – Ziel anklicken (6 = zurücksetzen)` : 'Zündschnur: erstes Objekt anklicken';
      } else if (t) {
        hint = `${t.name} – [F]/Rechtsklick: Zünden`;
      } else if (this.preview.valid) {
        hint = 'Linksklick: Platzieren · Shift+Klick: Werfen · Q/E: Drehen';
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
    for (const l of this.links) l.dispose();
    this.fireworks = []; this.ignitables = []; this.barrels = []; this.cars = [];
    this.flights = []; this.links = [];
    this.fuseStart = null;
    this.markerHover.visible = false; this.markerStart.visible = false;
  }
}
