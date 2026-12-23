// effects.js – GPU-Partikel (Funken/Rauch), Lichtblitze, Schockwellen, Brandflecken
import * as THREE from 'three';

const _c = new THREE.Color();
const colorCache = new Map();
export function rgb(hex, brightness = 1) {
  const key = hex + ':' + brightness;
  let a = colorCache.get(key);
  if (!a) {
    _c.setHex(hex);
    a = [_c.r * brightness, _c.g * brightness, _c.b * brightness];
    colorCache.set(key, a);
  }
  return a;
}

const VERT = /* glsl */`
attribute float aSize;
attribute float aAlpha;
attribute vec3 aColor;
uniform float uScale;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vColor = aColor;
  vAlpha = aAlpha;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uScale / max(0.1, -mv.z);
  gl_Position = projectionMatrix * mv;
}`;

const FRAG_SPARK = /* glsl */`
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c);
  if (d > 0.5) discard;
  float a = pow(1.0 - d * 2.0, 1.6) * vAlpha;
  gl_FragColor = vec4(vColor, a);
}`;

const FRAG_SMOKE = /* glsl */`
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float d = length(c);
  if (d > 0.5) discard;
  float a = smoothstep(0.5, 0.0, d) * vAlpha;
  gl_FragColor = vec4(vColor, a);
}`;

// ---------------------------------------------------------------------------
class ParticleSystem {
  constructor(max, smoke, uniforms) {
    this.max = max;
    this.limit = max;
    this.cursor = 0;
    this.smoke = smoke;

    this.pos = new Float32Array(max * 3);
    this.col = new Float32Array(max * 3);
    this.size = new Float32Array(max);
    this.alpha = new Float32Array(max);

    this.vel = new Float32Array(max * 3);
    this.life = new Float32Array(max);
    this.maxLife = new Float32Array(max);
    this.drag = new Float32Array(max);
    this.grav = new Float32Array(max);
    this.c0 = new Float32Array(max * 3);
    this.c1 = new Float32Array(max * 3);
    this.s0 = new Float32Array(max);
    this.s1 = new Float32Array(max);
    this.a0 = new Float32Array(max);
    this.trailI = new Float32Array(max);
    this.trailT = new Float32Array(max);
    this.crackleAt = new Float32Array(max);
    this.rise = new Float32Array(max);

    const g = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage);
    this.aSize = new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage);
    this.aAlpha = new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.aPos);
    g.setAttribute('aColor', this.aCol);
    g.setAttribute('aSize', this.aSize);
    g.setAttribute('aAlpha', this.aAlpha);
    g.setDrawRange(0, max);
    this.geometry = g;

    const mat = new THREE.ShaderMaterial({
      uniforms: uniforms,
      vertexShader: VERT,
      fragmentShader: smoke ? FRAG_SMOKE : FRAG_SPARK,
      transparent: true,
      depthWrite: false,
      blending: smoke ? THREE.NormalBlending : THREE.AdditiveBlending,
      fog: false,
    });
    this.points = new THREE.Points(g, mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = smoke ? 1 : 2;

    this.crackleCount = 0;
    this.cx = 0; this.cy = 0; this.cz = 0;
  }

  setLimit(n) {
    this.limit = Math.min(this.max, n);
    this.geometry.setDrawRange(0, this.limit);
    for (let i = this.limit; i < this.max; i++) this._kill(i);
    if (this.cursor >= this.limit) this.cursor = 0;
  }

  _kill(i) {
    this.life[i] = 0;
    this.alpha[i] = 0;
    this.size[i] = 0;
  }

  clear() {
    for (let i = 0; i < this.max; i++) this._kill(i);
    this.aAlpha.needsUpdate = true;
    this.aSize.needsUpdate = true;
  }

  emit(o) {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.limit;
    const i3 = i * 3;
    this.pos[i3] = o.x; this.pos[i3 + 1] = o.y; this.pos[i3 + 2] = o.z;
    this.vel[i3] = o.vx || 0; this.vel[i3 + 1] = o.vy || 0; this.vel[i3 + 2] = o.vz || 0;
    this.life[i] = this.maxLife[i] = o.life || 1;
    this.drag[i] = o.drag || 0;
    this.grav[i] = o.gravity || 0;
    const c0 = o.c0 || [1, 1, 1];
    const c1 = o.c1 || c0;
    this.c0[i3] = c0[0]; this.c0[i3 + 1] = c0[1]; this.c0[i3 + 2] = c0[2];
    this.c1[i3] = c1[0]; this.c1[i3 + 1] = c1[1]; this.c1[i3 + 2] = c1[2];
    this.s0[i] = o.s0 || 0.1;
    this.s1[i] = o.s1 !== undefined ? o.s1 : this.s0[i];
    this.a0[i] = o.alpha !== undefined ? o.alpha : 1;
    this.trailI[i] = o.trail || 0;
    this.trailT[i] = o.trail ? Math.random() * o.trail : 0;
    this.crackleAt[i] = o.crackle || 0;
    this.rise[i] = o.rise || 0;
    this.col[i3] = c0[0]; this.col[i3 + 1] = c0[1]; this.col[i3 + 2] = c0[2];
    this.size[i] = this.s0[i];
    this.alpha[i] = 0;
  }

  update(dt) {
    const n = this.limit;
    const life = this.life, maxLife = this.maxLife, vel = this.vel, pos = this.pos;
    for (let i = 0; i < n; i++) {
      if (life[i] <= 0) continue;
      life[i] -= dt;
      if (life[i] <= 0) { this._kill(i); continue; }
      const i3 = i * 3;
      const age = maxLife[i] - life[i];
      const t = age / maxLife[i];

      const dk = 1 / (1 + this.drag[i] * dt);
      vel[i3] *= dk; vel[i3 + 1] = vel[i3 + 1] * dk - this.grav[i] * dt + this.rise[i] * dt; vel[i3 + 2] *= dk;
      pos[i3] += vel[i3] * dt; pos[i3 + 1] += vel[i3 + 1] * dt; pos[i3 + 2] += vel[i3 + 2] * dt;
      if (pos[i3 + 1] < 0.02 && !this.smoke) { pos[i3 + 1] = 0.02; vel[i3 + 1] *= -0.2; vel[i3] *= 0.6; vel[i3 + 2] *= 0.6; }

      const c0 = this.c0, c1 = this.c1;
      this.col[i3] = c0[i3] + (c1[i3] - c0[i3]) * t;
      this.col[i3 + 1] = c0[i3 + 1] + (c1[i3 + 1] - c0[i3 + 1]) * t;
      this.col[i3 + 2] = c0[i3 + 2] + (c1[i3 + 2] - c0[i3 + 2]) * t;
      this.size[i] = this.s0[i] + (this.s1[i] - this.s0[i]) * t;

      if (this.smoke) {
        this.alpha[i] = this.a0[i] * Math.min(1, t * 8) * (1 - t);
      } else {
        const f = 1 - t;
        this.alpha[i] = this.a0[i] * Math.min(1, age * 40) * Math.pow(f, 0.7) * (0.8 + 0.2 * Math.random());
      }

      // Schweif
      if (this.trailI[i] > 0) {
        this.trailT[i] -= dt;
        if (this.trailT[i] <= 0) {
          this.trailT[i] += this.trailI[i];
          const k = 0.45;
          this.emit({
            x: pos[i3], y: pos[i3 + 1], z: pos[i3 + 2],
            vx: vel[i3] * 0.05 + (Math.random() - 0.5) * 0.3,
            vy: vel[i3 + 1] * 0.05 + (Math.random() - 0.5) * 0.3,
            vz: vel[i3 + 2] * 0.05 + (Math.random() - 0.5) * 0.3,
            life: 0.4 + Math.random() * 0.2, gravity: 1,
            c0: [this.col[i3] * k, this.col[i3 + 1] * k, this.col[i3 + 2] * k],
            c1: [this.col[i3] * 0.2, this.col[i3 + 1] * 0.1, this.col[i3 + 2] * 0.05],
            s0: this.size[i] * 0.7, s1: 0.01, alpha: 0.8,
          });
        }
      }
      // Knistern
      if (this.crackleAt[i] > 0 && age >= this.crackleAt[i]) {
        this.crackleAt[i] = 0;
        for (let k = 0; k < 4; k++) {
          this.emit({
            x: pos[i3], y: pos[i3 + 1], z: pos[i3 + 2],
            vx: (Math.random() - 0.5) * 5, vy: (Math.random() - 0.5) * 5, vz: (Math.random() - 0.5) * 5,
            life: 0.18 + Math.random() * 0.15, drag: 2,
            c0: [3, 3, 2.6], c1: [1.5, 1, 0.5], s0: 0.07, s1: 0.02,
          });
        }
        this.crackleCount++;
        this.cx = pos[i3]; this.cy = pos[i3 + 1]; this.cz = pos[i3 + 2];
      }
    }
    this.aPos.needsUpdate = true;
    this.aCol.needsUpdate = true;
    this.aSize.needsUpdate = true;
    this.aAlpha.needsUpdate = true;
  }
}

// ---------------------------------------------------------------------------
export class Effects {
  constructor(game) {
    this.game = game;
    const scene = game.scene;

    this.uniforms = { uScale: { value: 800 } };
    this.sparks = new ParticleSystem(10000, false, this.uniforms);
    this.smoke = new ParticleSystem(1500, true, this.uniforms);
    scene.add(this.smoke.points, this.sparks.points);

    // Lichtpool (feste Anzahl – nie zur Laufzeit hinzufügen/entfernen)
    this.lights = [];
    this.lightLimit = 6;
    for (let i = 0; i < 6; i++) {
      const l = new THREE.PointLight(0xffffff, 0, 0, 2);
      l.castShadow = false;
      scene.add(l);
      this.lights.push({ light: l, t: 0, dur: 0, I: 0, used: false, sustained: false });
    }

    // Schockwellen
    this.waves = [];
    const ringGeo = new THREE.RingGeometry(0.9, 1, 48);
    ringGeo.rotateX(-Math.PI / 2);
    const sphGeo = new THREE.SphereGeometry(1, 16, 12);
    for (let i = 0; i < 4; i++) {
      const rm = new THREE.MeshBasicMaterial({ color: 0xffddaa, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
      const sm = new THREE.MeshBasicMaterial({ color: 0xffeecc, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
      const ring = new THREE.Mesh(ringGeo, rm);
      const sph = new THREE.Mesh(sphGeo, sm);
      ring.visible = sph.visible = false;
      ring.frustumCulled = sph.frustumCulled = false;
      scene.add(ring, sph);
      this.waves.push({ ring, sph, t: 1, R: 1, active: false });
    }

    // Brandflecken
    this.scorches = [];
    const cv = document.createElement('canvas');
    cv.width = cv.height = 128;
    const g = cv.getContext('2d');
    const grd = g.createRadialGradient(64, 64, 4, 64, 64, 62);
    grd.addColorStop(0, 'rgba(0,0,0,0.85)');
    grd.addColorStop(0.5, 'rgba(10,6,4,0.6)');
    grd.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.scorchMat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    this.scorchGeo = new THREE.CircleGeometry(1, 24);
    this.scorchGeo.rotateX(-Math.PI / 2);

    this.crackleTimer = 0;
    this.exposureBoost = 0;
    this.nukeWaves = [];
    this.nukeEmitters = [];
    this.nukeDomeGeo = new THREE.SphereGeometry(1, 24, 16);
    this.nukeRingGeo = new THREE.RingGeometry(0.84, 1, 48);
    this.nukeRingGeo.rotateX(-Math.PI / 2);
    this.onResize();
  }

  onResize() {
    const r = this.game.renderer;
    const h = r.domElement.height || window.innerHeight;
    this.uniforms.uScale.value = (h * 0.5) / Math.tan((this.game.camera.fov * Math.PI) / 360);
  }

  setQuality(q) {
    this.scale = q.particleScale;
    this.sparks.setLimit(q.sparkLimit);
    this.smoke.setLimit(q.smokeLimit);
    this.lightLimit = q.lights;
    for (let i = q.lights; i < this.lights.length; i++) {
      this.lights[i].light.intensity = 0;
      this.lights[i].used = false;
    }
    this.onResize();
  }

  get ps() { return this.game.q.particleScale; }

  // ---------- Partikel ----------
  emitSpark(o) { this.sparks.emit(o); }
  emitSmoke(o) { this.smoke.emit(o); }

  sparkBurst(pos, o = {}) {
    const n = Math.max(1, Math.round((o.count || 20) * (o.noScale ? 1 : this.ps)));
    const c0 = rgb(o.color ?? 0xffcc66, o.brightness ?? 3);
    const c1 = rgb(o.colorEnd ?? o.color ?? 0xff5500, (o.brightness ?? 3) * 0.4);
    const sp = o.speed || 5;
    for (let i = 0; i < n; i++) {
      let x = Math.random() * 2 - 1, y = Math.random() * 2 - 1, z = Math.random() * 2 - 1;
      const l = Math.hypot(x, y, z) || 1;
      x /= l; y /= l; z /= l;
      if (o.up) y = Math.abs(y) + (o.up || 0);
      const s = sp * (0.3 + Math.random() * 0.7);
      this.sparks.emit({
        x: pos.x, y: pos.y, z: pos.z,
        vx: x * s, vy: y * s, vz: z * s,
        life: (o.life || 0.8) * (0.6 + Math.random() * 0.6),
        drag: o.drag ?? 1, gravity: o.gravity ?? 9,
        c0, c1, s0: o.size || 0.1, s1: (o.size || 0.1) * 0.2,
        trail: o.trail || 0,
      });
    }
  }

  smokePuff(pos, o = {}) {
    const n = Math.max(1, Math.round((o.count || 10) * (o.noScale ? 1 : Math.max(0.4, this.ps))));
    const col = o.color ?? 0x2a2a2e;
    const c = rgb(col, 1);
    const spread = o.spread || 2;
    for (let i = 0; i < n; i++) {
      this.smoke.emit({
        x: pos.x + (Math.random() - 0.5) * 0.3, y: pos.y + (Math.random() - 0.5) * 0.3, z: pos.z + (Math.random() - 0.5) * 0.3,
        vx: (Math.random() - 0.5) * spread, vy: (Math.random() - 0.2) * spread * 0.8, vz: (Math.random() - 0.5) * spread,
        life: (o.life || 3) * (0.7 + Math.random() * 0.6),
        drag: o.drag ?? 1.2, gravity: 0, rise: o.rise ?? 0.8,
        c0: c, c1: c, s0: (o.size || 0.8) * 0.6, s1: o.sizeEnd || (o.size || 0.8) * 2.2,
        alpha: o.alpha ?? 0.5,
      });
    }
  }

  fireball(pos, radius) {
    const n = Math.max(6, Math.round(22 * this.ps));
    const c0 = rgb(0xffcc66, 2.2), c1 = rgb(0xff3300, 0.5);
    for (let i = 0; i < n; i++) {
      let x = Math.random() * 2 - 1, y = Math.random() * 2 - 1, z = Math.random() * 2 - 1;
      const l = Math.hypot(x, y, z) || 1;
      x /= l; y = Math.abs(y / l) + 0.1; z /= l;
      const s = radius * (0.6 + Math.random() * 1.2);
      this.sparks.emit({
        x: pos.x, y: pos.y, z: pos.z, vx: x * s, vy: y * s, vz: z * s,
        life: 0.5 + Math.random() * 0.5, drag: 3.2, gravity: -1,
        c0, c1, s0: radius * 0.5, s1: radius * 1.5, alpha: 0.5,
      });
    }
    this.smokePuff(pos, { count: 10, size: radius * 0.8, sizeEnd: radius * 2.6, life: 3.5, spread: radius * 0.8, rise: 1.2, alpha: 0.6, color: 0x1c1c20 });
  }

  dirt(pos, count = 30) {
    const n = Math.max(6, Math.round(count * this.ps));
    const c = rgb(0x3a2a1a, 1);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = 3 + Math.random() * 8;
      this.smoke.emit({
        x: pos.x, y: 0.1, z: pos.z, vx: Math.cos(a) * s, vy: 4 + Math.random() * 8, vz: Math.sin(a) * s,
        life: 1.2 + Math.random(), drag: 0.5, gravity: 1, c0: c, c1: c, s0: 0.25, s1: 0.5, alpha: 0.9,
      });
    }
  }

  // ---------- Licht ----------
  flash(pos, color, intensity, duration) {
    let slot = null;
    for (let i = 0; i < this.lightLimit; i++) {
      if (!this.lights[i].used) { slot = this.lights[i]; break; }
    }
    if (!slot) {
      let weakest = Infinity;
      for (let i = 0; i < this.lightLimit; i++) {
        const l = this.lights[i];
        if (l.sustained) continue;
        const cur = l.I * Math.pow(1 - l.t / l.dur, 2);
        if (cur < weakest) { weakest = cur; slot = l; }
      }
    }
    if (!slot || (slot.used && slot.I * Math.pow(1 - slot.t / slot.dur, 2) > intensity)) return;
    slot.used = true; slot.sustained = false;
    slot.t = 0; slot.dur = duration; slot.I = intensity;
    slot.light.color.set(color);
    slot.light.position.copy(pos);
    slot.light.intensity = intensity;
  }

  acquireLight() {
    for (let i = this.lightLimit - 1; i >= 0; i--) {
      if (!this.lights[i].used) {
        const l = this.lights[i];
        l.used = true; l.sustained = true; l.light.intensity = 0;
        return l;
      }
    }
    return null;
  }

  releaseLight(slot) {
    if (!slot) return;
    slot.used = false; slot.sustained = false; slot.light.intensity = 0;
  }

  // ---------- Schockwelle / Brandfleck ----------
  shockwave(pos, maxRadius) {
    let w = this.waves.find((x) => !x.active);
    if (!w) w = this.waves[0];
    w.active = true; w.t = 0; w.R = maxRadius;
    w.ring.position.set(pos.x, Math.max(0.15, Math.min(pos.y, 1.0)), pos.z);
    w.sph.position.copy(pos);
    w.ring.visible = w.sph.visible = true;
  }

  scorch(pos, radius) {
    if (pos.y > 1) return;
    const m = new THREE.Mesh(this.scorchGeo, this.scorchMat);
    m.position.set(pos.x, 0.04, pos.z);
    m.scale.setScalar(radius);
    m.rotation.y = Math.random() * 6.28;
    m.renderOrder = 0;
    this.game.scene.add(m);
    this.scorches.push(m);
    if (this.scorches.length > 25) this.game.scene.remove(this.scorches.shift());
  }

  nukeDetonation(pos, scale = 1) {
    this.exposureBoost = Math.max(this.exposureBoost, 3.2 * scale);
    this.flash(pos, 0xfff0cc, 12000 * scale, 3.0);
    this.scorch(pos, 14 * scale);

    const dm = new THREE.MeshBasicMaterial({
      color: 0xffffdd, transparent: true, opacity: 0.95,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    });
    const dome = new THREE.Mesh(this.nukeDomeGeo, dm);
    dome.position.set(pos.x, Math.max(0.2, pos.y), pos.z);
    dome.frustumCulled = false;

    const rm = new THREE.MeshBasicMaterial({
      color: 0xffe0aa, transparent: true, opacity: 0.85,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
    });
    const ring = new THREE.Mesh(this.nukeRingGeo, rm);
    ring.position.set(pos.x, Math.max(0.25, Math.min(pos.y, 1.0)), pos.z);
    ring.frustumCulled = false;

    this.game.scene.add(dome, ring);
    this.nukeWaves.push({ dome, ring, t: 0, scale });
    this.nukeEmitters.push({ pos: pos.clone(), t: 0, dur: 3.2, scale, acc: 0 });
  }

  // ---------- Update ----------
  update(dt) {
    this.sparks.update(dt);
    this.smoke.update(dt);

    // Knistern aggregieren
    const sp = this.sparks;
    if (sp.crackleCount > 0) {
      this.crackleTimer -= dt;
      if (this.crackleTimer <= 0) {
        this.crackleTimer = 0.08;
        this.game.audio.crackle({ x: sp.cx, y: sp.cy, z: sp.cz }, Math.min(12, sp.crackleCount));
        sp.crackleCount = 0;
      }
    }

    for (const l of this.lights) {
      if (!l.used || l.sustained) continue;
      l.t += dt;
      if (l.t >= l.dur) { l.used = false; l.light.intensity = 0; continue; }
      const k = 1 - l.t / l.dur;
      l.light.intensity = l.I * k * k;
    }

    for (const w of this.waves) {
      if (!w.active) continue;
      w.t += dt;
      const k = w.t / 0.5;
      if (k >= 1) { w.active = false; w.ring.visible = w.sph.visible = false; continue; }
      const e = 1 - Math.pow(1 - k, 3);
      w.ring.scale.setScalar(Math.max(0.1, w.R * e));
      w.ring.material.opacity = (1 - k) * 0.5;
      const sk = w.t / 0.22;
      if (sk < 1) {
        w.sph.scale.setScalar(Math.max(0.1, w.R * 0.3 * (0.3 + sk)));
        w.sph.material.opacity = (1 - sk) * 0.7;
      } else {
        w.sph.visible = false;
      }
    }

    // Nuklearer Lichtblitz (Exposure-Boost abbauen)
    if (this.exposureBoost > 0) {
      this.exposureBoost = Math.max(0, this.exposureBoost - dt * 2.4);
      if (this.game.renderer) this.game.renderer.toneMappingExposure = 1.0 + this.exposureBoost;
    }

    // Nukleare Feuerkugel + Mach-Ring
    for (let i = this.nukeWaves.length - 1; i >= 0; i--) {
      const nw = this.nukeWaves[i];
      nw.t += dt;
      const dk = nw.t / 2.2;
      if (dk < 1) {
        const e = 1 - Math.pow(1 - dk, 3);
        nw.dome.scale.setScalar(Math.max(0.5, 13 * nw.scale * e));
        nw.dome.material.opacity = (1 - dk) * 0.9;
        if (dk < 0.25) nw.dome.material.color.setHex(0xffffdd);
        else if (dk < 0.6) nw.dome.material.color.setHex(0xff8822);
        else nw.dome.material.color.setHex(0xaa2200);
      } else {
        nw.dome.visible = false;
      }

      const rk = nw.t / 1.6;
      if (rk < 1) {
        const re = 1 - Math.pow(1 - rk, 2.5);
        nw.ring.scale.setScalar(Math.max(0.5, 55 * nw.scale * re));
        nw.ring.material.opacity = (1 - rk) * 0.8;
      } else {
        nw.ring.visible = false;
      }

      if (dk >= 1 && rk >= 1) {
        this.game.scene.remove(nw.dome, nw.ring);
        nw.dome.material.dispose();
        nw.ring.material.dispose();
        this.nukeWaves.splice(i, 1);
      }
    }

    // Atompilz-Emitter
    for (let i = this.nukeEmitters.length - 1; i >= 0; i--) {
      const em = this.nukeEmitters[i];
      em.t += dt;
      const p = em.pos;
      const s = em.scale;
      const k = Math.min(1, em.t / em.dur);
      em.acc += 36 * this.ps * dt;
      while (em.acc >= 1) {
        em.acc -= 1;
        // 1. Boden-Staubring
        const a = Math.random() * Math.PI * 2;
        const r = (2 + k * 14) * s;
        this.smoke.emit({
          x: p.x + Math.cos(a) * r, y: 0.4 + Math.random() * 1.2, z: p.z + Math.sin(a) * r,
          vx: Math.cos(a) * (4 + Math.random() * 5) * s, vy: 0.5 + Math.random() * 1.5, vz: Math.sin(a) * (4 + Math.random() * 5) * s,
          life: 4 + Math.random() * 2.5, drag: 1.4, rise: 0.4,
          c0: rgb(0x3a322c, 1), c1: rgb(0x262220, 1), s0: 1.5 * s, s1: 4.0 * s, alpha: 0.55,
        });
        // 2. Aufsteigender Stamm
        this.smoke.emit({
          x: p.x + (Math.random() - 0.5) * 3.6 * s, y: 1 + k * 14 * s, z: p.z + (Math.random() - 0.5) * 3.6 * s,
          vx: (Math.random() - 0.5) * 1.6, vy: (8 + Math.random() * 5) * s, vz: (Math.random() - 0.5) * 1.6,
          life: 5 + Math.random() * 3, drag: 0.9, rise: 1.4,
          c0: rgb(0xff7722, 0.9), c1: rgb(0x28262a, 1), s0: 1.8 * s, s1: 4.2 * s, alpha: 0.6,
        });
        // 3. Pilzkrone (Glut + Rauch)
        const capY = (14 + k * 14) * s;
        const ca = Math.random() * Math.PI * 2;
        const cr = Math.random() * 9 * s;
        this.smoke.emit({
          x: p.x + Math.cos(ca) * cr, y: capY + (Math.random() - 0.5) * 3 * s, z: p.z + Math.sin(ca) * cr,
          vx: Math.cos(ca) * 3.5 * s, vy: (2 + Math.random() * 3) * s, vz: Math.sin(ca) * 3.5 * s,
          life: 7 + Math.random() * 3, drag: 1.3, rise: 0.8,
          c0: rgb(0x363236, 1), c1: rgb(0x201e22, 1), s0: 2.2 * s, s1: 5.5 * s, alpha: 0.65,
        });
        this.sparks.emit({
          x: p.x + Math.cos(ca) * cr * 0.8, y: capY + (Math.random() - 0.5) * 2 * s, z: p.z + Math.sin(ca) * cr * 0.8,
          vx: Math.cos(ca) * 4.5 * s, vy: (3 + Math.random() * 4) * s, vz: Math.sin(ca) * 4.5 * s,
          life: 4 + Math.random() * 2, drag: 1.5, gravity: 1.2,
          c0: rgb(0xffcc55, 2.5), c1: rgb(0xff3300, 0.4), s0: 1.2 * s, s1: 0.3 * s, alpha: 0.85,
        });
      }
      if (em.t >= em.dur) this.nukeEmitters.splice(i, 1);
    }
  }

  clear() {
    this.sparks.clear();
    this.smoke.clear();
    for (const l of this.lights) { l.used = false; l.sustained = false; l.light.intensity = 0; }
    for (const w of this.waves) { w.active = false; w.ring.visible = w.sph.visible = false; }
    for (const s of this.scorches) this.game.scene.remove(s);
    this.scorches.length = 0;
    for (const nw of this.nukeWaves) {
      this.game.scene.remove(nw.dome, nw.ring);
      nw.dome.material.dispose();
      nw.ring.material.dispose();
    }
    this.nukeWaves.length = 0;
    this.nukeEmitters.length = 0;
    this.exposureBoost = 0;
    if (this.game.renderer) this.game.renderer.toneMappingExposure = 1.0;
  }
}
