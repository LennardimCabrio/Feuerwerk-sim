// main.js – Renderer, Post-Processing, Game-Loop, Eingaben
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { Physics } from './physics.js';
import { AudioEngine } from './audio.js';
import { Effects } from './effects.js';
import { FireworkManager, PRESETS, SLOTS } from './fireworks.js';
import { GameMap } from './map.js';
import { Player } from './player.js';
import { UI } from './ui.js';

const QUALITY = {
  low: { particleScale: 0.4, sparkLimit: 3000, smokeLimit: 400, maxDebris: 40, bloom: false, shadow: 0, pr: () => 1, lights: 3 },
  medium: { particleScale: 0.7, sparkLimit: 6000, smokeLimit: 900, maxDebris: 80, bloom: true, shadow: 1024, pr: () => Math.min(window.devicePixelRatio, 1.25), lights: 6 },
  high: { particleScale: 1.0, sparkLimit: 10000, smokeLimit: 1500, maxDebris: 150, bloom: true, shadow: 2048, pr: () => Math.min(window.devicePixelRatio, 2), lights: 6 },
};

const game = {
  settings: { quality: 'medium', volume: 0.8 },
  q: QUALITY.medium,
  paused: true,
  locked: false,
  timers: [],
  trauma: 0,
};
window.game = game;

// ---------- Renderer / Szene / Kamera ----------
const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setPixelRatio(game.q.pr());
renderer.setSize(window.innerWidth, window.innerHeight);
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.05, 400);
scene.add(camera);
Object.assign(game, { renderer, scene, camera });

// Post-Processing (MSAA-Rendertarget, HDR)
const target = new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, target);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.8, 0.5, 0.85);
composer.addPass(bloom);
composer.addPass(new OutputPass());
game.composer = composer;

// ---------- Zeit-Hilfen ----------
game.after = (delay, fn) => { game.timers.push({ t: delay, fn }); };
game.addShake = (strength, pos, radius) => {
  const d = camera.position.distanceTo(pos);
  const k = Math.max(0, Math.min(1, 1 - d / (radius * 5)));
  game.trauma = Math.min(1, game.trauma + strength * k);
};

// ---------- Module ----------
game.physics = new Physics(game);
game.audio = new AudioEngine(game);
game.effects = new Effects(game);
game.fireworks = new FireworkManager(game);
game.map = new GameMap(game);
game.player = new Player(game);
game.ui = new UI(game);

game.setQuality = (name) => {
  const q = QUALITY[name] || QUALITY.medium;
  game.settings.quality = name in QUALITY ? name : 'medium';
  game.q = q;
  renderer.setPixelRatio(q.pr());
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setPixelRatio(q.pr());
  composer.setSize(window.innerWidth, window.innerHeight);
  game.physics.setQuality(q);
  game.effects.setQuality(q);
  const moon = game.map.moon;
  if (q.shadow > 0) {
    moon.castShadow = true;
    if (moon.shadow.mapSize.x !== q.shadow) {
      moon.shadow.mapSize.set(q.shadow, q.shadow);
      if (moon.shadow.map) { moon.shadow.map.dispose(); moon.shadow.map = null; }
    }
  } else {
    moon.castShadow = false;
  }
};

game.reset = () => {
  game.fireworks.clear();
  game.physics.removeByTag('firework');
  game.physics.removeByTag('dynamic');
  game.physics.removeByTag('debris');
  game.effects.clear();
  game.timers.length = 0;
  game.trauma = 0;
  game.map.buildDynamic();
  game.ui.toast('Map zurückgesetzt');
};

game.setQuality('medium');
game.map.buildDynamic();
game.fireworks.refreshHotbar();

// ---------- Resize ----------
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setPixelRatio(game.q.pr());
  composer.setSize(window.innerWidth, window.innerHeight);
  game.effects.onResize();
});

// ---------- Pointer-Lock / Start ----------
const canvas = renderer.domElement;
function requestLock() {
  try {
    const r = canvas.requestPointerLock();
    if (r && r.catch) r.catch(() => {});
  } catch (e) { /* Browser lehnt ab – Overlay bleibt */ }
}
game.ui.startBtn.addEventListener('click', () => {
  game.audio.init();
  game.audio.resume();
  requestLock();
});
document.addEventListener('pointerlockchange', () => {
  game.locked = document.pointerLockElement === canvas;
  if (game.locked) {
    game.ui.hideOverlay();
    game.paused = false;
  } else {
    game.ui.showOverlay(true);
    game.paused = true;
    game.player.keys.clear();
  }
});
document.addEventListener('pointerlockerror', () => {
  game.ui.toast('Pointer-Lock fehlgeschlagen – bitte erneut klicken');
});

// ---------- Eingaben ----------
window.addEventListener('keydown', (e) => {
  if (!game.locked || e.repeat) return;
  if (e.code === 'Space') e.preventDefault();
  const fw = game.fireworks;
  if (e.code.startsWith('Digit')) {
    const n = parseInt(e.code.slice(5), 10);
    if (n >= 1 && n <= SLOTS.length) fw.selectSlot(n - 1);
    return;
  }
  switch (e.code) {
    case 'KeyT': fw.cycleVariant(); break;
    case 'KeyV': fw.cycleTilt(); break;
    case 'KeyF': fw.igniteTarget(); break;
    case 'KeyG': fw.finale(); break;
    case 'KeyR': game.reset(); break;
    case 'KeyC': game.player.toggleFly(); break;
    case 'KeyH': game.ui.toggleHelp(); break;
  }
});
window.addEventListener('mousedown', (e) => {
  if (!game.locked) return;
  if (e.button === 0) game.fireworks.primaryAction(e.shiftKey);
  else if (e.button === 2) game.fireworks.igniteTarget();
});
window.addEventListener('contextmenu', (e) => e.preventDefault());
let lastWheel = 0;
window.addEventListener('wheel', (e) => {
  if (!game.locked) return;
  e.preventDefault();
  const now = performance.now();
  if (now - lastWheel < 100) return;
  lastWheel = now;
  game.fireworks.nextSlot(e.deltaY > 0 ? 1 : -1);
}, { passive: false });

// ---------- Debug-Hook (für automatische Tests) ----------
const _ray = new THREE.Raycaster();
game.debug = {
  unpause() {
    game.audio.init();
    game.ui.hideOverlay();
    game.paused = false;
  },
  groundAt(x, z) {
    _ray.set(new THREE.Vector3(x, 50, z), new THREE.Vector3(0, -1, 0));
    const hits = _ray.intersectObjects([game.physics.staticRoot], true);
    return hits.length ? hits[0].point.y : 0;
  },
  place(typeId, variantIdx, x, z) {
    const y = game.debug.groundAt(x, z);
    return game.fireworks.spawn(typeId, variantIdx, new THREE.Vector3(x, y, z), 0);
  },
  finale() { game.fireworks.finale(); },
  reset() { game.reset(); },
  explode(x, y, z) { game.fireworks.explosion(new THREE.Vector3(x, y, z), PRESETS.largeCracker); },
  mega(x, y, z) { game.fireworks.explosion(new THREE.Vector3(x, y, z), PRESETS.mega); },
};

// ---------- Loop ----------
const clock = new THREE.Clock();
const shakeRot = new THREE.Euler();
function loop() {
  requestAnimationFrame(loop);
  const dt = Math.min(clock.getDelta(), 0.05);

  if (!game.paused) {
    for (let i = game.timers.length - 1; i >= 0; i--) {
      const t = game.timers[i];
      t.t -= dt;
      if (t.t <= 0) { game.timers.splice(i, 1); try { t.fn(); } catch (err) { console.error(err); } }
    }
    game.physics.step(dt);
    game.player.update(dt);
    game.fireworks.update(dt);
    game.effects.update(dt);
  }

  // Kamera-Shake (Basis-Pose jedes Frame neu setzen, damit nichts driftet)
  game.player.applyCamera();
  if (game.trauma > 0) {
    const s = game.trauma * game.trauma;
    camera.position.x += (Math.random() - 0.5) * 0.5 * s;
    camera.position.y += (Math.random() - 0.5) * 0.5 * s;
    camera.position.z += (Math.random() - 0.5) * 0.5 * s;
    shakeRot.set(camera.rotation.x + (Math.random() - 0.5) * 0.06 * s, camera.rotation.y + (Math.random() - 0.5) * 0.06 * s, (Math.random() - 0.5) * 0.06 * s, 'YXZ');
    camera.rotation.copy(shakeRot);
    game.trauma = Math.max(0, game.trauma - 1.5 * dt);
  }

  camera.updateMatrixWorld();
  game.audio.updateListener(camera);
  game.map.skyGroup.position.copy(camera.position);

  if (game.q.bloom) composer.render(dt);
  else renderer.render(scene, camera);
  game.ui.update(dt);
}

game.ui.ready();
loop();
