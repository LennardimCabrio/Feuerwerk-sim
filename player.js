// player.js – First-Person-Steuerung (Laufen) und freie Flugkamera
import * as CANNON from 'cannon-es';
import { GROUP } from './physics.js';

export class Player {
  constructor(game) {
    this.game = game;
    this.keys = new Set();
    this.yaw = 0;
    this.pitch = 0;
    this.fly = false;
    this.sens = 0.0022;
    this.eye = 1.2;

    const phys = game.physics;
    const body = new CANNON.Body({
      mass: 70,
      material: phys.playerMat,
      shape: new CANNON.Sphere(0.4),
      position: new CANNON.Vec3(0, 1, 6),
      fixedRotation: true,
      allowSleep: false,
      linearDamping: 0.0,
      collisionFilterGroup: GROUP.PLAYER,
      collisionFilterMask: GROUP.WORLD,
    });
    body.updateMassProperties();
    phys.world.addBody(body);
    this.body = body;

    this._ray = new CANNON.RaycastResult();
    this._from = new CANNON.Vec3();
    this._to = new CANNON.Vec3();

    window.addEventListener('keydown', (e) => {
      if (game.locked && (e.code === 'Space' || e.code === 'Tab')) e.preventDefault();
      this.keys.add(e.code);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
    window.addEventListener('mousemove', (e) => {
      if (!game.locked) return;
      this.yaw -= e.movementX * this.sens;
      this.pitch -= e.movementY * this.sens;
      const lim = (89 * Math.PI) / 180;
      this.pitch = Math.max(-lim, Math.min(lim, this.pitch));
    });

    game.camera.rotation.order = 'YXZ';
    this.applyCamera();
  }

  toggleFly() {
    const b = this.body;
    this.fly = !this.fly;
    if (this.fly) {
      b.type = CANNON.Body.KINEMATIC;
      b.collisionResponse = false;
      b.velocity.set(0, 0, 0);
      b.mass = 0;
      b.updateMassProperties();
      this.game.ui.setMode('Flugkamera');
    } else {
      b.type = CANNON.Body.DYNAMIC;
      b.collisionResponse = true;
      b.mass = 70;
      b.updateMassProperties();
      b.velocity.set(0, 0, 0);
      b.position.y = Math.max(b.position.y, 0.5);
      b.wakeUp();
      this.game.ui.setMode('Gehen');
    }
  }

  grounded() {
    const p = this.body.position;
    this._from.set(p.x, p.y, p.z);
    this._to.set(p.x, p.y - 0.55, p.z);
    this._ray.reset();
    this.game.physics.world.raycastClosest(this._from, this._to, { collisionFilterMask: GROUP.WORLD, skipBackfaces: true }, this._ray);
    return this._ray.hasHit;
  }

  update(dt) {
    const k = this.keys;
    const b = this.body;
    let fx = 0, fz = 0;
    if (k.has('KeyW')) fz -= 1;
    if (k.has('KeyS')) fz += 1;
    if (k.has('KeyA')) fx -= 1;
    if (k.has('KeyD')) fx += 1;
    const len = Math.hypot(fx, fz) || 1;
    fx /= len; fz /= len;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const sprint = k.has('ShiftLeft') || k.has('ShiftRight');

    if (this.fly) {
      const speed = sprint ? 25 : 10;
      const cp = Math.cos(this.pitch), sp = Math.sin(this.pitch);
      // Blickrichtung (inkl. Neigung) + Seitwärts
      const dirX = -sin * cp, dirY = sp, dirZ = -cos * cp;
      const rightX = cos, rightZ = -sin;
      let vx = dirX * -fz * speed + rightX * fx * speed;
      let vy = dirY * -fz * speed;
      let vz = dirZ * -fz * speed + rightZ * fx * speed;
      if (k.has('Space')) vy += speed;
      if (k.has('KeyX')) vy -= speed;
      b.velocity.set(vx, vy, vz);
      b.position.x = Math.max(-29.5, Math.min(29.5, b.position.x));
      b.position.z = Math.max(-29.5, Math.min(29.5, b.position.z));
      b.position.y = Math.max(0.5, Math.min(60, b.position.y));
    } else {
      const speed = sprint ? 9 : 5;
      const wx = (fx * cos + fz * sin) * speed;
      const wz = (-fx * sin + fz * cos) * speed;
      const a = Math.min(1, dt * 12);
      b.velocity.x += (wx - b.velocity.x) * a;
      b.velocity.z += (wz - b.velocity.z) * a;
      if (k.has('Space') && this.grounded() && b.velocity.y < 1) b.velocity.y = 5;
      if (b.position.y < -5) { b.position.set(0, 1, 6); b.velocity.set(0, 0, 0); }
    }
    this.applyCamera();
  }

  applyCamera() {
    const cam = this.game.camera;
    const p = this.body.position;
    cam.position.set(p.x, p.y + this.eye, p.z);
    cam.rotation.set(this.pitch, this.yaw, 0);
  }
}
