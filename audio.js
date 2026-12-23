// audio.js – komplett prozedurale Sounds (Web Audio API), keine Audio-Dateien
import * as THREE from 'three';

const NULL_HANDLE = { setPosition() {}, stop() {} };

export class AudioEngine {
  constructor(game) {
    this.game = game;
    this.ctx = null;
    this.voices = 0;
    this.loops = 0;
    this.volume = 0.8;
    this.listenerPos = new THREE.Vector3();
    this._fwd = new THREE.Vector3();
    this._up = new THREE.Vector3();
  }

  // ---------- Setup ----------
  init() {
    if (this.ctx) { this.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    let ctx;
    try { ctx = new AC(); } catch (e) { return; }
    this.ctx = ctx;

    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10; comp.knee.value = 10; comp.ratio.value = 6;
    comp.attack.value = 0.003; comp.release.value = 0.25;
    this.master.connect(comp);
    comp.connect(ctx.destination);

    // Hall
    this.reverbSend = ctx.createGain();
    this.reverbSend.gain.value = 1;
    const conv = ctx.createConvolver();
    const len = Math.floor(ctx.sampleRate * 2.5);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.5);
    }
    conv.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.25;
    this.reverbSend.connect(conv);
    conv.connect(wet);
    wet.connect(this.master);

    // Rausch-Puffer
    const n = ctx.sampleRate * 2;
    this.white = ctx.createBuffer(1, n, ctx.sampleRate);
    this.brown = ctx.createBuffer(1, n, ctx.sampleRate);
    const w = this.white.getChannelData(0), b = this.brown.getChannelData(0);
    let last = 0;
    for (let i = 0; i < n; i++) {
      const r = Math.random() * 2 - 1;
      w[i] = r;
      last = (last + 0.02 * r) / 1.02;
      b[i] = last * 3.5;
    }

    this.resume();
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  setVolume(v) {
    this.volume = v;
    if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02);
  }

  updateListener(camera) {
    this.listenerPos.copy(camera.position);
    if (!this.ctx) return;
    const L = this.ctx.listener;
    this._fwd.set(0, 0, -1).applyQuaternion(camera.quaternion);
    this._up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    const p = camera.position;
    if (L.positionX) {
      L.positionX.value = p.x; L.positionY.value = p.y; L.positionZ.value = p.z;
      L.forwardX.value = this._fwd.x; L.forwardY.value = this._fwd.y; L.forwardZ.value = this._fwd.z;
      L.upX.value = this._up.x; L.upY.value = this._up.y; L.upZ.value = this._up.z;
    } else {
      L.setPosition(p.x, p.y, p.z);
      L.setOrientation(this._fwd.x, this._fwd.y, this._fwd.z, this._up.x, this._up.y, this._up.z);
    }
  }

  delayFor(pos) {
    const dx = pos.x - this.listenerPos.x, dy = pos.y - this.listenerPos.y, dz = pos.z - this.listenerPos.z;
    return Math.min(3, Math.hypot(dx, dy, dz) / 343);
  }

  // ---------- Bausteine ----------
  _setPos(panner, p) {
    if (panner.positionX) {
      panner.positionX.value = p.x; panner.positionY.value = p.y; panner.positionZ.value = p.z;
    } else {
      panner.setPosition(p.x, p.y, p.z);
    }
  }

  _out(pos) {
    const ctx = this.ctx;
    if (!pos) {
      const g = ctx.createGain();
      g.connect(this.master);
      return { input: g, panner: null, dispose: () => g.disconnect() };
    }
    const p = ctx.createPanner();
    p.panningModel = 'equalpower';
    p.distanceModel = 'inverse';
    p.refDistance = 3; p.rolloffFactor = 1; p.maxDistance = 250;
    this._setPos(p, pos);
    p.connect(this.master);
    p.connect(this.reverbSend);
    return { input: p, panner: p, dispose: () => p.disconnect() };
  }

  _oneShot(pos, delay, dur, build) {
    if (!this.ctx || this.voices >= 60) return;
    const ctx = this.ctx;
    const t0 = ctx.currentTime + (delay || 0) + 0.01;
    const out = this._out(pos);
    this.voices++;
    try { build(ctx, out.input, t0); } catch (e) { /* Audio-Fehler nie das Spiel stören lassen */ }
    setTimeout(() => { this.voices--; out.dispose(); }, (dur + (delay || 0) + 0.4) * 1000);
  }

  _noiseSrc(t0, dur, brown = false, loop = true) {
    const s = this.ctx.createBufferSource();
    s.buffer = brown ? this.brown : this.white;
    s.loop = loop;
    const off = Math.random() * 1.5;
    s.start(t0, off);
    s.stop(t0 + dur);
    return s;
  }

  // Rauschstoß mit Filterverlauf
  _noiseBurst(dest, t0, dur, o) {
    const ctx = this.ctx;
    const src = this._noiseSrc(t0, dur + 0.05, !!o.brown);
    const f = ctx.createBiquadFilter();
    f.type = o.type || 'lowpass';
    f.Q.value = o.q || 0.7;
    f.frequency.setValueAtTime(o.f0, t0);
    if (o.f1) f.frequency.exponentialRampToValueAtTime(Math.max(20, o.f1), t0 + dur);
    const g = ctx.createGain();
    const at = o.attack || 0.002;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(o.gain, t0 + at);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
    src.connect(f); f.connect(g); g.connect(dest);
  }

  _tone(dest, t0, dur, o) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f0, t0);
    if (o.f1) osc.frequency.exponentialRampToValueAtTime(Math.max(10, o.f1), t0 + dur);
    const g = ctx.createGain();
    const at = o.attack || 0.003;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(o.gain, t0 + at);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
    osc.connect(g); g.connect(dest);
    osc.start(t0); osc.stop(t0 + at + dur + 0.05);
  }

  // Dauerhafte Quelle mit Handle
  _loop(pos, build) {
    if (!this.ctx || this.loops >= 20) return NULL_HANDLE;
    const ctx = this.ctx;
    const out = this._out(pos);
    const master = ctx.createGain();
    master.gain.value = 1;
    master.connect(out.input);
    const nodes = [];
    build(ctx, master, nodes);
    this.loops++;
    let stopped = false;
    return {
      setPosition: (p) => { if (out.panner) this._setPos(out.panner, p); },
      stop: () => {
        if (stopped) return;
        stopped = true;
        this.loops--;
        const t = ctx.currentTime;
        master.gain.cancelScheduledValues(t);
        master.gain.setTargetAtTime(0, t, 0.03);
        setTimeout(() => {
          for (const n of nodes) { try { n.stop(); } catch (e) { /* schon gestoppt */ } }
          out.dispose();
        }, 300);
      },
    };
  }

  // ---------- Sounds ----------
  fuseHiss(pos) {
    return this._loop(pos, (ctx, dest, nodes) => {
      const s = ctx.createBufferSource(); s.buffer = this.white; s.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 5000; f.Q.value = 1;
      const g = ctx.createGain(); g.gain.value = 0.12;
      const l = ctx.createOscillator(); l.type = 'sawtooth'; l.frequency.value = 23 + Math.random() * 10;
      const lg = ctx.createGain(); lg.gain.value = 0.06;
      l.connect(lg); lg.connect(g.gain);
      s.connect(f); f.connect(g); g.connect(dest);
      s.start(0, Math.random()); l.start();
      nodes.push(s, l);
    });
  }

  ignite(pos) {
    this._oneShot(pos, 0, 0.2, (ctx, dest, t0) => {
      this._noiseBurst(dest, t0, 0.08, { type: 'highpass', f0: 3500, gain: 0.35 });
      this._tone(dest, t0, 0.03, { type: 'square', f0: 1800, f1: 600, gain: 0.08 });
    });
  }

  launchThump(pos) {
    this._oneShot(pos, 0, 0.3, (ctx, dest, t0) => {
      this._tone(dest, t0, 0.15, { f0: 120, f1: 40, gain: 0.6 });
      this._noiseBurst(dest, t0, 0.12, { f0: 900, f1: 200, gain: 0.35 });
    });
  }

  whistle(pos, duration = 2) {
    return this._loop(pos, (ctx, dest, nodes) => {
      const t = ctx.currentTime;
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(800, t);
      o.frequency.linearRampToValueAtTime(2500, t + duration);
      const vib = ctx.createOscillator(); vib.frequency.value = 9;
      const vg = ctx.createGain(); vg.gain.value = 40;
      vib.connect(vg); vg.connect(o.frequency);
      const g = ctx.createGain(); g.gain.value = 0.1;
      o.connect(g); g.connect(dest);
      const s = ctx.createBufferSource(); s.buffer = this.white; s.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2000; f.Q.value = 0.8;
      const ng = ctx.createGain(); ng.gain.value = 0.05;
      s.connect(f); f.connect(ng); ng.connect(dest);
      o.start(); vib.start(); s.start(0, Math.random());
      nodes.push(o, vib, s);
    });
  }

  explosion(pos, size, delay = 0) {
    if (size === 'flash') { this.flashbangCrack(pos, delay); return; }
    if (size === 'carpet') { this.carpetPop(pos, delay); return; }
    if (size === 'cluster') { this.clusterPop(pos, delay); return; }
    if (size === 'nuke') { this.nukeExplosion(pos, delay); return; }
    const cfg = {
      small: { dur: 0.5, f0: 3500, f1: 250, gain: 0.7, sub: 90, subDur: 0.25, subGain: 0.6 },
      large: { dur: 1.0, f0: 3000, f1: 160, gain: 0.95, sub: 70, subDur: 0.5, subGain: 0.9 },
      mega: { dur: 3.0, f0: 2800, f1: 100, gain: 1.0, sub: 55, subDur: 1.2, subGain: 1.0 },
      burst: { dur: 0.9, f0: 6000, f1: 700, gain: 0.55, sub: 110, subDur: 0.2, subGain: 0.3 },
    }[size] || null;
    if (!cfg) return;
    this._oneShot(pos, delay, cfg.dur + 4, (ctx, dest, t0) => {
      this._noiseBurst(dest, t0, cfg.dur, { f0: cfg.f0, f1: cfg.f1, gain: cfg.gain });
      this._tone(dest, t0, cfg.subDur, { f0: cfg.sub, f1: 25, gain: cfg.subGain });
      if (size === 'burst') {
        this._noiseBurst(dest, t0, 0.06, { type: 'highpass', f0: 2500, gain: 0.7 });
      } else {
        this._noiseBurst(dest, t0, 0.08, { type: 'highpass', f0: 1500, gain: 0.5 });
      }
      if (size === 'mega' || size === 'large') {
        this._noiseBurst(dest, t0 + 0.05, size === 'mega' ? 4 : 1.8, { brown: true, f0: 400, f1: 50, gain: size === 'mega' ? 1.4 : 0.8, attack: 0.15 });
      }
    });
  }

  crackle(pos, count = 5) {
    const n = Math.min(30, Math.max(2, Math.round(count * 2)));
    this._oneShot(pos, this.delayFor(pos), 0.8, (ctx, dest, t0) => {
      for (let i = 0; i < n; i++) {
        const t = t0 + Math.random() * 0.6;
        this._noiseBurst(dest, t, 0.005 + Math.random() * 0.01, { type: 'highpass', f0: 2500 + Math.random() * 3000, gain: 0.12 + Math.random() * 0.2 });
      }
    });
  }

  fountain(pos) {
    return this._loop(pos, (ctx, dest, nodes) => {
      const s = ctx.createBufferSource(); s.buffer = this.white; s.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 3000; f.Q.value = 0.6;
      const g = ctx.createGain(); g.gain.value = 0.2;
      for (const fr of [11.3, 17.9]) {
        const l = ctx.createOscillator(); l.frequency.value = fr; l.type = 'triangle';
        const lg = ctx.createGain(); lg.gain.value = 0.07;
        l.connect(lg); lg.connect(g.gain); l.start(); nodes.push(l);
      }
      s.connect(f); f.connect(g); g.connect(dest);
      s.start(0, Math.random());
      nodes.push(s);
    });
  }

  woodBreak(pos, gain = 1) {
    this._oneShot(pos, this.delayFor(pos), 0.8, (ctx, dest, t0) => {
      const n = 4 + Math.floor(Math.random() * 3);
      for (let i = 0; i < n; i++) {
        const t = t0 + i * (0.01 + Math.random() * 0.05);
        this._noiseBurst(dest, t, 0.05 + Math.random() * 0.08, { type: 'bandpass', f0: 400 + Math.random() * 1100, q: 3, gain: 0.5 * gain });
      }
      this._tone(dest, t0, 0.15, { type: 'triangle', f0: 150, f1: 70, gain: 0.5 * gain });
    });
  }

  glassBreak(pos) {
    this._oneShot(pos, this.delayFor(pos), 0.8, (ctx, dest, t0) => {
      const n = 10 + Math.floor(Math.random() * 10);
      for (let i = 0; i < n; i++) {
        const t = t0 + Math.random() * 0.25;
        this._tone(dest, t, 0.05 + Math.random() * 0.25, { f0: 2500 + Math.random() * 4500, gain: 0.05 + Math.random() * 0.08, attack: 0.001 });
      }
      this._noiseBurst(dest, t0, 0.2, { type: 'highpass', f0: 3000, gain: 0.35 });
    });
  }

  impact(pos, strength = 0.5, metal = false) {
    this._oneShot(pos, this.delayFor(pos), 0.5, (ctx, dest, t0) => {
      if (metal) {
        const f = 300 + Math.random() * 300;
        this._tone(dest, t0, 0.35, { type: 'triangle', f0: f, f1: f * 0.9, gain: 0.25 * strength });
        this._tone(dest, t0, 0.2, { type: 'square', f0: f * 2.7, gain: 0.04 * strength });
        this._noiseBurst(dest, t0, 0.04, { type: 'highpass', f0: 2000, gain: 0.2 * strength });
      } else {
        this._tone(dest, t0, 0.12, { f0: 130, f1: 60, gain: 0.4 * strength });
        this._noiseBurst(dest, t0, 0.06, { f0: 800, f1: 200, gain: 0.25 * strength });
      }
    });
  }

  flashbangCrack(pos, delay = 0) {
    this._oneShot(pos, delay, 1.8, (ctx, dest, t0) => {
      this._tone(dest, t0, 0.14, { type: 'triangle', f0: 700, f1: 110, gain: 1.0, attack: 0.001 });
      this._noiseBurst(dest, t0, 0.22, { type: 'bandpass', f0: 2800, f1: 900, q: 0.9, gain: 1.0, attack: 0.001 });
      this._noiseBurst(dest, t0, 0.1, { type: 'highpass', f0: 1800, gain: 0.8, attack: 0.001 });
      this._tone(dest, t0, 0.35, { f0: 85, f1: 28, gain: 0.9, attack: 0.002 });
      this._noiseBurst(dest, t0 + 0.04, 1.2, { brown: true, f0: 450, f1: 70, gain: 0.6, attack: 0.04 });
    });
  }

  carpetPop(pos, delay = 0) {
    this._oneShot(pos, delay, 0.35, (ctx, dest, t0) => {
      this._tone(dest, t0, 0.09, { f0: 180, f1: 70, gain: 0.55, attack: 0.001 });
      this._noiseBurst(dest, t0, 0.18, { type: 'bandpass', f0: 2200, f1: 600, q: 0.8, gain: 0.65, attack: 0.001 });
    });
  }

  clusterPop(pos, delay = 0) {
    this._oneShot(pos, delay, 0.9, (ctx, dest, t0) => {
      this._tone(dest, t0, 0.18, { f0: 130, f1: 40, gain: 0.75, attack: 0.002 });
      this._noiseBurst(dest, t0, 0.45, { type: 'bandpass', f0: 2600, f1: 350, q: 0.6, gain: 0.85, attack: 0.002 });
      this._noiseBurst(dest, t0, 0.07, { type: 'highpass', f0: 2000, gain: 0.5 });
    });
  }

  bomberJet(pos, duration = 2.5) {
    return this._loop(pos, (ctx, dest, nodes) => {
      const t = ctx.currentTime;
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(110, t);
      o.frequency.linearRampToValueAtTime(190, t + duration);
      const of = ctx.createBiquadFilter(); of.type = 'lowpass'; of.frequency.value = 420;
      const og = ctx.createGain(); og.gain.value = 0.14;
      o.connect(of); of.connect(og); og.connect(dest);

      const s = ctx.createBufferSource(); s.buffer = this.brown; s.loop = true;
      const sf = ctx.createBiquadFilter(); sf.type = 'lowpass'; sf.frequency.value = 650;
      const sg = ctx.createGain(); sg.gain.value = 0.45;
      s.connect(sf); sf.connect(sg); sg.connect(dest);

      o.start(); s.start(0, Math.random());
      nodes.push(o, s);
    });
  }

  spinnerWhir(pos, duration = 2.5) {
    return this._loop(pos, (ctx, dest, nodes) => {
      const t = ctx.currentTime;
      const o = ctx.createOscillator(); o.type = 'triangle';
      o.frequency.setValueAtTime(500, t);
      o.frequency.exponentialRampToValueAtTime(2300, t + duration);
      const g = ctx.createGain(); g.gain.value = 0.14;
      o.connect(g); g.connect(dest);

      const s = ctx.createBufferSource(); s.buffer = this.white; s.loop = true;
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 2.2;
      const lfo = ctx.createOscillator(); lfo.frequency.value = 22;
      const lg = ctx.createGain(); lg.gain.value = 0.09;
      const ng = ctx.createGain(); ng.gain.value = 0.12;
      lfo.connect(lg); lg.connect(ng.gain);
      s.connect(f); f.connect(ng); ng.connect(dest);

      o.start(); lfo.start(); s.start(0, Math.random());
      nodes.push(o, lfo, s);
    });
  }

  siren(pos) {
    return this._loop(pos, (ctx, dest, nodes) => {
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.value = 510;
      const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 0.85;
      const lg = ctx.createGain(); lg.gain.value = 170;
      lfo.connect(lg); lg.connect(o.frequency);

      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1400;
      const g = ctx.createGain(); g.gain.value = 0.22;
      o.connect(f); f.connect(g); g.connect(dest);

      o.start(); lfo.start();
      nodes.push(o, lfo);
    });
  }

  nukeExplosion(pos, delay = 0) {
    this._oneShot(pos, delay, 8.0, (ctx, dest, t0) => {
      // Harter Initial-Crack
      this._noiseBurst(dest, t0, 0.14, { type: 'highpass', f0: 1400, gain: 0.9, attack: 0.001 });
      // Tiefer Sub-Drop
      this._tone(dest, t0, 2.5, { f0: 95, f1: 18, gain: 1.0, attack: 0.004 });
      // Massives Druckwellen-Rauschen
      this._noiseBurst(dest, t0, 4.5, { f0: 4500, f1: 80, gain: 1.0, attack: 0.01 });
      // Tektonisches Beben
      this._noiseBurst(dest, t0 + 0.08, 7.0, { brown: true, f0: 280, f1: 35, gain: 1.5, attack: 0.2 });
      // Verzögerte Druckwellen-Windwand
      this._noiseBurst(dest, t0 + 0.6, 4.5, { type: 'bandpass', f0: 360, f1: 90, q: 0.6, gain: 0.7, attack: 0.4 });
    });
  }
}
