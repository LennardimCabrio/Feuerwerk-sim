// physics.js – Starrkörperphysik (cannon-es), Zerstörung, Trümmer, Druckwellen
import * as THREE from 'three';
import * as CANNON from 'cannon-es';

export const GROUP = { WORLD: 1, PLAYER: 2, DEBRIS: 4 };

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const debrisMats = new Map();

function debrisMaterial(color, kind) {
  const key = kind + ':' + color;
  let m = debrisMats.get(key);
  if (!m) {
    if (kind === 'glass') {
      m = new THREE.MeshLambertMaterial({ color: 0xaaccff, transparent: true, opacity: 0.5, emissive: 0x332211 });
    } else {
      m = new THREE.MeshLambertMaterial({ color });
    }
    debrisMats.set(key, m);
  }
  return m;
}

export class Physics {
  constructor(game) {
    this.game = game;
    const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.82, 0) });
    world.broadphase = new CANNON.SAPBroadphase(world);
    world.allowSleep = true;
    world.solver.iterations = 8;
    this.world = world;

    this.defaultMat = new CANNON.Material('default');
    this.playerMat = new CANNON.Material('player');
    world.defaultContactMaterial.friction = 0.4;
    world.addContactMaterial(new CANNON.ContactMaterial(this.defaultMat, this.defaultMat, { friction: 0.4, restitution: 0.15 }));
    world.addContactMaterial(new CANNON.ContactMaterial(this.playerMat, this.defaultMat, { friction: 0.0, restitution: 0.0 }));

    // Boden
    const ground = new CANNON.Body({ mass: 0, material: this.defaultMat, shape: new CANNON.Plane() });
    ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    world.addBody(ground);
    this.ground = ground;

    this.staticRoot = new THREE.Group();
    this.dynamicRoot = new THREE.Group();
    game.scene.add(this.staticRoot, this.dynamicRoot);

    this.entries = new Set();
    this.debris = [];
    this.breakQueue = [];
    this.maxDebris = 80;
    this._impactWindow = 0;
    this._impactCount = 0;

    this._tmpDir = new CANNON.Vec3();
    this._tmpImp = new CANNON.Vec3();
    this._tmpRel = new CANNON.Vec3();
  }

  setQuality(q) {
    this.maxDebris = q.maxDebris;
  }

  // ---------- Körper-Helfer ----------
  addStaticBox(cx, cy, cz, hx, hy, hz, rotY = 0) {
    const body = new CANNON.Body({
      mass: 0, material: this.defaultMat,
      collisionFilterGroup: GROUP.WORLD, collisionFilterMask: -1,
    });
    body.addShape(new CANNON.Box(new CANNON.Vec3(hx, hy, hz)));
    body.position.set(cx, cy, cz);
    if (rotY) body.quaternion.setFromAxisAngle(new CANNON.Vec3(0, 1, 0), rotY);
    this.world.addBody(body);
    return body;
  }

  boxBody(hx, hy, hz, mass, offsetY = 0) {
    return this.compoundBody(mass, [{ type: 'box', half: [hx, hy, hz], offset: [0, offsetY, 0] }], 0);
  }

  // parts im Modell-Rahmen (Ursprung = Boden-Mitte); comY verschiebt den Ursprung auf den Schwerpunkt
  compoundBody(mass, parts, comY = 0) {
    const body = new CANNON.Body({
      mass, material: this.defaultMat,
      collisionFilterGroup: GROUP.WORLD, collisionFilterMask: -1,
    });
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (const p of parts) {
      const off = p.offset || [0, 0, 0];
      const o = new CANNON.Vec3(off[0], off[1] - comY, off[2]);
      let ext;
      if (p.type === 'box') {
        body.addShape(new CANNON.Box(new CANNON.Vec3(p.half[0], p.half[1], p.half[2])), o);
        ext = p.half;
      } else if (p.type === 'sphere') {
        body.addShape(new CANNON.Sphere(p.r), o);
        ext = [p.r, p.r, p.r];
      } else {
        body.addShape(new CANNON.Cylinder(p.r, p.r, p.h, 8), o);
        ext = [p.r, p.h / 2, p.r];
      }
      for (let i = 0; i < 3; i++) {
        min[i] = Math.min(min[i], off[i] - ext[i]);
        max[i] = Math.max(max[i], off[i] + ext[i]);
      }
    }
    body.userSize = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
    body.userRadius = 0.5 * Math.hypot(body.userSize[0], body.userSize[1], body.userSize[2]);
    body.updateMassProperties();
    return body;
  }

  // Kompletter Prop: Modell (Ursprung unten) + Körper (Ursprung = Schwerpunkt)
  addProp(model, o) {
    const comY = o.comY || 0;
    const pivot = new THREE.Group();
    model.position.y = -comY;
    pivot.add(model);
    const body = this.compoundBody(o.mass, o.parts, comY);
    const pos = o.pos;
    body.position.set(pos.x, pos.y + comY, pos.z);
    if (o.yaw || o.tilt) {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(o.tilt || 0, o.yaw || 0, 0, 'YXZ'));
      body.quaternion.set(q.x, q.y, q.z, q.w);
    }
    if (o.mass === 0) body.type = CANNON.Body.STATIC;
    return this.add(pivot, body, o);
  }

  add(object3d, body, o = {}) {
    const entry = {
      body, object3d,
      tag: o.tag || 'dynamic',
      kind: o.kind || 'wood',
      destructible: !!o.destructible,
      health: o.health ?? 50,
      maxHealth: o.health ?? 50,
      looseAt: o.looseAt || 0,
      looseMass: o.looseMass || 5,
      breakSpeed: o.breakSpeed ?? 12,
      debrisColor: o.debrisColor ?? 0x8a5a2b,
      debrisCount: o.debrisCount ?? 6,
      radius: o.radius ?? body.userRadius ?? 0.5,
      size: o.size ?? body.userSize ?? [0.5, 0.5, 0.5],
      onBreak: o.onBreak || null,
      onDamage: o.onDamage || null,
      owner: o.owner || null,
      noBreak: !!o.noBreak,
      life: o.life || 0,
      baseScale: null,
      alive: true,
      queued: false,
    };
    object3d.position.copy(body.position);
    object3d.quaternion.copy(body.quaternion);
    object3d.userData.entry = entry;
    (o.parent || this.dynamicRoot).add(object3d);
    this.world.addBody(body);
    this.entries.add(entry);

    if (entry.destructible) {
      body.addEventListener('collide', (e) => {
        if (!entry.alive) return;
        let v = 0;
        try { v = Math.abs(e.contact.getImpactVelocityAlongNormal()); } catch (err) { return; }
        if (v > 3) this._impactSound(entry, v);
        if (v > entry.breakSpeed && !entry.noBreak) {
          this.queueBreak(entry);
        } else if (v > 6) {
          this.damage(entry, (v - 6) * 5);
        }
      });
    }
    return entry;
  }

  _impactSound(entry, v) {
    const now = performance.now();
    if (now - this._impactWindow > 1000) { this._impactWindow = now; this._impactCount = 0; }
    if (this._impactCount++ >= 8) return;
    const p = entry.body.position;
    const metal = entry.kind === 'metal' || entry.kind === 'barrel' || entry.kind === 'car';
    this.game.audio.impact(p, Math.min(1, v / 15), metal);
  }

  // ---------- Update ----------
  step(dt) {
    this.world.step(1 / 60, dt, 3);

    for (const e of this.entries) {
      const b = e.body;
      if (b.type === CANNON.Body.STATIC || b.sleepState === CANNON.Body.SLEEPING) continue;
      e.object3d.position.copy(b.position);
      e.object3d.quaternion.copy(b.quaternion);
    }

    if (this.breakQueue.length) {
      const q = this.breakQueue;
      this.breakQueue = [];
      for (const it of q) this.breakEntry(it.entry, it.dir);
    }

    // Trümmer-Lebensdauer
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const e = this.debris[i];
      if (!e.alive) { this.debris.splice(i, 1); continue; }
      e.life -= dt;
      if (e.life < 1) {
        const s = Math.max(0.001, e.life);
        e.object3d.scale.set(e.baseScale[0] * s, e.baseScale[1] * s, e.baseScale[2] * s);
      }
      if (e.life <= 0) { this.remove(e); this.debris.splice(i, 1); }
    }
    while (this.debris.length > this.maxDebris) {
      const e = this.debris.shift();
      if (e.alive) this.remove(e);
    }
  }

  // ---------- Schaden / Zerstörung ----------
  queueBreak(entry, dir) {
    if (entry.queued || !entry.alive) return;
    entry.queued = true;
    this.breakQueue.push({ entry, dir });
  }

  damage(entry, amount, dir) {
    if (!entry.alive || !entry.destructible) return;
    entry.health -= amount;
    if (entry.onDamage) entry.onDamage(entry, amount);
    if (entry.noBreak) return;
    if (entry.looseAt && entry.body.type === CANNON.Body.STATIC && entry.health < entry.looseAt) {
      const b = entry.body;
      b.type = CANNON.Body.DYNAMIC;
      b.mass = entry.looseMass;
      b.updateMassProperties();
      b.aabbNeedsUpdate = true;
      b.wakeUp();
    }
    if (entry.health <= 0) this.queueBreak(entry, dir);
  }

  breakEntry(entry, dir) {
    if (!entry.alive) return;
    const body = entry.body;
    const pos = new THREE.Vector3(body.position.x, body.position.y, body.position.z);
    const vel = new THREE.Vector3(body.velocity.x, body.velocity.y, body.velocity.z);
    const quat = new THREE.Quaternion(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w);
    this.remove(entry);
    this._spawnDebris(entry, pos, vel, quat, dir);

    const audio = this.game.audio;
    if (entry.kind === 'glass') audio.glassBreak(pos);
    else if (entry.kind === 'wood') audio.woodBreak(pos, 1);
    else if (entry.kind === 'fabric') audio.woodBreak(pos, 0.5);
    else audio.impact(pos, 1, true);

    if (entry.onBreak) entry.onBreak(entry);
  }

  _spawnDebris(entry, pos, vel, quat, dir) {
    const q = this.game.q;
    const count = Math.max(3, Math.round(entry.debrisCount * q.particleScale));
    const size = entry.size;
    const avg = (size[0] + size[1] + size[2]) / 3;
    const glass = entry.kind === 'glass';
    const mat = debrisMaterial(entry.debrisColor, glass ? 'glass' : 'solid');
    const d = dir ? new THREE.Vector3(dir.x, dir.y, dir.z).normalize() : new THREE.Vector3(0, 0.3, 0);

    for (let i = 0; i < count; i++) {
      let hx, hy, hz;
      if (glass) {
        hx = 0.04 + Math.random() * 0.1; hy = 0.04 + Math.random() * 0.1; hz = 0.008;
      } else {
        hx = avg * (0.08 + Math.random() * 0.17);
        hy = avg * (0.08 + Math.random() * 0.17);
        hz = avg * (0.08 + Math.random() * 0.17);
        hx = Math.max(0.025, hx); hy = Math.max(0.025, hy); hz = Math.max(0.025, hz);
      }
      const off = new THREE.Vector3(
        (Math.random() - 0.5) * size[0] * 0.8,
        (Math.random() - 0.5) * size[1] * 0.8,
        (Math.random() - 0.5) * size[2] * 0.8
      ).applyQuaternion(quat);

      const body = new CANNON.Body({
        mass: 0.4 + Math.random() * 1.2,
        material: this.defaultMat,
        collisionFilterGroup: GROUP.DEBRIS,
        collisionFilterMask: GROUP.WORLD,
        linearDamping: 0.1,
      });
      body.addShape(new CANNON.Box(new CANNON.Vec3(hx, hy, hz)));
      body.position.set(pos.x + off.x, Math.max(0.05, pos.y + off.y), pos.z + off.z);
      body.quaternion.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5, Math.random() + 0.2);
      body.quaternion.normalize();
      body.velocity.set(
        vel.x + off.x * 3 + d.x * 6 * Math.random() + (Math.random() - 0.5) * 2,
        vel.y + off.y * 3 + d.y * 4 * Math.random() + Math.random() * 2.5,
        vel.z + off.z * 3 + d.z * 6 * Math.random() + (Math.random() - 0.5) * 2
      );
      body.angularVelocity.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
      body.allowSleep = true;

      const mesh = new THREE.Mesh(UNIT_BOX, mat);
      mesh.scale.set(hx * 2, hy * 2, hz * 2);
      const e = this.add(mesh, body, { tag: 'debris', kind: 'debris', life: 4 + Math.random() * 3 });
      e.baseScale = [hx * 2, hy * 2, hz * 2];
      this.debris.push(e);
    }
  }

  // Öffentlich: Trümmerwolke ohne Entry (z. B. Pappe)
  remove(entry) {
    if (!entry.alive) return;
    entry.alive = false;
    this.world.removeBody(entry.body);
    if (entry.object3d.parent) entry.object3d.parent.remove(entry.object3d);
    this.entries.delete(entry);
  }

  removeByTag(tag) {
    for (const e of [...this.entries]) {
      if (e.tag === tag) this.remove(e);
    }
    if (tag === 'debris') this.debris.length = 0;
    this.breakQueue = this.breakQueue.filter((b) => b.entry.alive);
  }

  // ---------- Druckwelle ----------
  applyExplosion(center, radius, force, damage) {
    const dir = this._tmpDir, imp = this._tmpImp, rel = this._tmpRel;
    for (const e of [...this.entries]) {
      if (!e.alive) continue;
      const b = e.body;
      dir.set(b.position.x - center.x, b.position.y - center.y, b.position.z - center.z);
      const dist = dir.length();
      const d = Math.max(0, dist - e.radius);
      const fall = 1 - d / radius;
      if (fall <= 0) continue;

      if (dist < 0.0001) dir.set(0, 1, 0); else dir.scale(1 / dist, dir);
      const dmgDir = { x: dir.x, y: dir.y, z: dir.z };

      if (e.tag !== 'debris') this.damage(e, damage * fall, dmgDir);
      if (!e.alive || b.type !== CANNON.Body.DYNAMIC) continue;

      dir.y += 0.6;
      dir.normalize();
      const maxDv = force >= 80000 ? 42 : 25;
      const mag = Math.min(force * fall * fall, b.mass * maxDv);
      imp.set(dir.x * mag, dir.y * mag, dir.z * mag);
      const k = -0.3 * e.radius;
      rel.set(dir.x * k + (Math.random() - 0.5) * 0.2, dir.y * k, dir.z * k + (Math.random() - 0.5) * 0.2);
      b.wakeUp();
      b.applyImpulse(imp, rel);
    }

    // Spieler wegschubsen
    const pl = this.game.player;
    if (pl && pl.body && !pl.fly) {
      const pb = pl.body;
      const dx = pb.position.x - center.x, dy = pb.position.y - center.y, dz = pb.position.z - center.z;
      const dist = Math.hypot(dx, dy, dz);
      const fall = 1 - dist / radius;
      if (fall > 0) {
        const maxPl = force >= 80000 ? 22 : 12;
        const dv = Math.min(maxPl, (force * fall * fall) / 140);
        const inv = 1 / Math.max(0.001, dist);
        pb.velocity.x += dx * inv * dv;
        pb.velocity.y += Math.abs(dy * inv) * dv * 0.6 + dv * 0.2;
        pb.velocity.z += dz * inv * dv;
      }
    }
  }
}
