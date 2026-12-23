// map.js – Die eine Map: Vorstadt bei Nacht (ca. 60 x 60 m)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ============================================================================
// Hilfsfunktionen: Texturen, Geometrie- und Materialcaches
// ============================================================================
const rnd = (a, b) => a + Math.random() * (b - a);

export function canvasTexture(size, draw, w = size, h = size) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  draw(g, w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  return t;
}

function speckle(g, w, h, n, cols, smin, smax) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = cols[(Math.random() * cols.length) | 0];
    const s = rnd(smin, smax);
    g.fillRect(Math.random() * w, Math.random() * h, s, s);
  }
}

const TEX = {};
function tex(name, make) { return TEX[name] || (TEX[name] = make()); }

const textures = {
  grass: () => tex('grass', () => canvasTexture(256, (g, w, h) => {
    g.fillStyle = '#34502c'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 2500, ['#2a4423', '#3d5f32', '#2f4a28', '#456b36', '#26391f'], 1, 3);
  })),
  asphalt: () => tex('asphalt', () => canvasTexture(256, (g, w, h) => {
    g.fillStyle = '#35373d'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 3000, ['#2c2e33', '#40424a', '#4a4c54', '#25272b'], 1, 2.5);
  })),
  road: () => tex('road', () => canvasTexture(512, (g, w, h) => {
    g.fillStyle = '#35373d'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 5000, ['#2c2e33', '#40424a', '#4a4c54', '#25272b'], 1, 2.5);
    g.fillStyle = '#d8d8c8';
    g.fillRect(0, h * 0.05, w, 6);
    g.fillRect(0, h * 0.95 - 6, w, 6);
    g.fillStyle = '#e8c840';
    g.fillRect(0, h * 0.5 - 3, w * 0.5, 6);
  })),
  sidewalk: () => tex('sidewalk', () => canvasTexture(256, (g, w, h) => {
    g.fillStyle = '#767880'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 1200, ['#6a6c74', '#82848c', '#70727a'], 1, 2);
    g.strokeStyle = '#4c4e55'; g.lineWidth = 3;
    g.strokeRect(1, 1, w - 2, h - 2);
    g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.moveTo(0, h / 2); g.lineTo(w, h / 2); g.stroke();
  })),
  cobble: () => tex('cobble', () => canvasTexture(256, (g, w, h) => {
    g.fillStyle = '#34343a'; g.fillRect(0, 0, w, h);
    const cols = ['#6b6a70', '#77757a', '#5e5d63', '#7d7872', '#68666b'];
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        g.fillStyle = cols[(Math.random() * cols.length) | 0];
        const ox = (y % 2) * 16;
        g.beginPath();
        g.roundRect(x * 32 + ox + 2, y * 32 + 2, 28, 28, 6);
        g.fill();
      }
    }
  })),
  planks: () => tex('planks', () => canvasTexture(256, (g, w, h) => {
    const cols = ['#7a5a38', '#86623c', '#6e5032', '#8c6a42'];
    for (let i = 0; i < 8; i++) {
      g.fillStyle = cols[(Math.random() * cols.length) | 0];
      g.fillRect(0, i * 32, w, 32);
      g.strokeStyle = 'rgba(40,25,10,0.35)'; g.lineWidth = 1;
      for (let k = 0; k < 6; k++) {
        const y = i * 32 + rnd(3, 29);
        g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + rnd(-2, 2)); g.stroke();
      }
      g.fillStyle = '#2a1a0a'; g.fillRect(0, i * 32, w, 2);
    }
  })),
  siding: (name, color, line) => tex(name, () => canvasTexture(256, (g, w, h) => {
    g.fillStyle = color; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 800, ['rgba(0,0,0,0.05)', 'rgba(255,255,255,0.04)'], 1, 3);
    for (let i = 0; i < 8; i++) {
      g.fillStyle = line; g.fillRect(0, i * 32, w, 3);
      g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(0, i * 32 + 3, w, 2);
    }
  })),
  shingles: () => tex('shingles', () => canvasTexture(256, (g, w, h) => {
    g.fillStyle = '#3a2420'; g.fillRect(0, 0, w, h);
    const cols = ['#5a3a30', '#4e302a', '#64423a', '#4a2c28'];
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        g.fillStyle = cols[(Math.random() * cols.length) | 0];
        g.beginPath(); g.roundRect(x * 32 + (y % 2) * 16, y * 32, 30, 30, [0, 0, 10, 10]); g.fill();
      }
    }
  })),
  brick: () => tex('brick', () => canvasTexture(256, (g, w, h) => {
    g.fillStyle = '#3a3030'; g.fillRect(0, 0, w, h);
    const cols = ['#8a4a3a', '#7a4034', '#95523f', '#6e382e'];
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 8; x++) {
        g.fillStyle = cols[(Math.random() * cols.length) | 0];
        g.fillRect(x * 32 + (y % 2) * 16 + 1, y * 16 + 1, 30, 14);
      }
    }
  })),
  crate: () => tex('crate', () => canvasTexture(256, (g, w, h) => {
    g.fillStyle = '#7e5a34'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 600, ['#6a4a2a', '#8c6840'], 1, 3);
    g.strokeStyle = '#4a3018'; g.lineWidth = 6;
    g.strokeRect(6, 6, w - 12, h - 12);
    g.lineWidth = 5;
    g.beginPath(); g.moveTo(8, 8); g.lineTo(w - 8, h - 8); g.moveTo(w - 8, 8); g.lineTo(8, h - 8); g.stroke();
    for (let i = 1; i < 4; i++) { g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(8, i * 64, w - 16, 2); }
  })),
  barrelLabel: () => tex('barrelLabel', () => canvasTexture(256, (g, w, h) => {
    g.fillStyle = '#b01c1c'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 500, ['#8a1414', '#c42828'], 1, 3);
    // Warnstreifen
    g.fillStyle = '#f0c020';
    for (let i = -8; i < 16; i++) {
      g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32 + 16, 0); g.lineTo(i * 32 + 16 + 40, 40); g.lineTo(i * 32 + 40, 40); g.fill();
      g.beginPath(); g.moveTo(i * 32, h - 40); g.lineTo(i * 32 + 16, h - 40); g.lineTo(i * 32 + 56, h); g.lineTo(i * 32 + 40, h); g.fill();
    }
    // Flamme
    g.fillStyle = '#f8e8a0';
    g.beginPath(); g.moveTo(128, 70); g.quadraticCurveTo(170, 120, 150, 160); g.quadraticCurveTo(128, 200, 106, 160); g.quadraticCurveTo(88, 120, 128, 70); g.fill();
    g.fillStyle = '#b01c1c';
    g.beginPath(); g.moveTo(128, 110); g.quadraticCurveTo(145, 140, 128, 170); g.quadraticCurveTo(112, 140, 128, 110); g.fill();
  })),
  hedge: () => tex('hedge', () => canvasTexture(128, (g, w, h) => {
    g.fillStyle = '#1f3a1c'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, 1500, ['#2a4a24', '#183016', '#32562b', '#142812'], 2, 5);
  })),
  stripes: () => tex('stripes', () => canvasTexture(128, (g, w, h) => {
    g.fillStyle = '#e8e8e8'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#e05a14';
    for (let i = -4; i < 8; i++) {
      g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32 + 16, 0); g.lineTo(i * 32 + 16 + h, h); g.lineTo(i * 32 + h, h); g.fill();
    }
  })),
};

const geoCache = new Map();
export function boxGeo(w, h, d) {
  const k = `b${w.toFixed(3)},${h.toFixed(3)},${d.toFixed(3)}`;
  let g = geoCache.get(k);
  if (!g) { g = new THREE.BoxGeometry(w, h, d); geoCache.set(k, g); }
  return g;
}

// Box mit weltmaßstäblichen UVs (Textur wiederholt sich alle `tile` Meter)
export function boxGeoUV(w, h, d, tile = 2) {
  const k = `u${w.toFixed(3)},${h.toFixed(3)},${d.toFixed(3)},${tile}`;
  let g = geoCache.get(k);
  if (!g) {
    g = new THREE.BoxGeometry(w, h, d);
    const uv = g.attributes.uv;
    const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) {
      for (let v = 0; v < 4; v++) {
        const i = f * 4 + v;
        uv.setXY(i, (uv.getX(i) * dims[f][0]) / tile, (uv.getY(i) * dims[f][1]) / tile);
      }
    }
    geoCache.set(k, g);
  }
  return g;
}

function colored(geo, color) {
  const c = new THREE.Color(color);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}
const bx = (w, h, d, x, y, z, color) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return colored(g, color); };
const cyl = (rt, rb, h, x, y, z, color, seg = 10) => { const g = new THREE.CylinderGeometry(rt, rb, h, seg); g.translate(x, y, z); return colored(g, color); };
const cone = (r, h, x, y, z, color, seg = 8) => { const g = new THREE.ConeGeometry(r, h, seg); g.translate(x, y, z); return colored(g, color); };

const mergedCache = new Map();
function merged(name, build) {
  let g = mergedCache.get(name);
  if (!g) {
    g = mergeGeometries(build(), false);
    mergedCache.set(name, g);
  }
  return g;
}

const matCache = {};
function M(name, make) { return matCache[name] || (matCache[name] = make()); }
const lambert = (name, opts) => M(name, () => new THREE.MeshLambertMaterial(opts));

// ============================================================================
export class GameMap {
  constructor(game) {
    this.game = game;
    this.physics = game.physics;
    this.root = this.physics.staticRoot;
    this.openings = [];
    this.fencePanels = [];
    this.vertexMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.buildStatic();
  }

  // --------------------------------------------------------------------------
  mesh(geo, mat, x, y, z, o = {}) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (o.rotY) m.rotation.y = o.rotY;
    if (o.rotX) m.rotation.x = o.rotX;
    if (o.rotZ) m.rotation.z = o.rotZ;
    m.castShadow = !!o.cast;
    m.receiveShadow = o.receive !== false;
    (o.parent || this.root).add(m);
    return m;
  }

  // Box als sichtbares Mesh + statischer Collider
  solidBox(cx, cy, cz, w, h, d, mat, o = {}) {
    const geo = o.uv ? boxGeoUV(w, h, d, o.uv) : boxGeo(w, h, d);
    const m = this.mesh(geo, mat, cx, cy, cz, { cast: o.cast !== false, ...o });
    if (o.collide !== false) this.physics.addStaticBox(cx, cy, cz, w / 2, h / 2, d / 2, o.rotY || 0);
    return m;
  }

  // --------------------------------------------------------------------------
  buildStatic() {
    this.buildAtmosphere();
    this.buildGround();
    this.buildBoundary();

    const sidingCream = lambert('sidingCream', { map: textures.siding('sidingCream', '#d9cdb0', '#a89c80') });
    const sidingBlue = lambert('sidingBlue', { map: textures.siding('sidingBlue', '#8fb0cc', '#6a8aa6') });
    const woodWall = lambert('woodWall', { map: textures.planks() });

    this.buildHouse({
      name: 'A', x0: -24, x1: -14, z0: -20, z1: -12, h: 3, mat: sidingCream,
      openings: {
        south: [{ at: 5, width: 1.0, bottom: 0, top: 2.1, type: 'door' }, { at: 2, width: 1.2, bottom: 0.9, top: 2.0, type: 'window' }, { at: 8, width: 1.2, bottom: 0.9, top: 2.0, type: 'window' }],
        north: [{ at: 3, width: 1.2, bottom: 0.9, top: 2.0, type: 'window' }, { at: 7, width: 1.2, bottom: 0.9, top: 2.0, type: 'window' }],
        west: [{ at: 4, width: 1.2, bottom: 0.9, top: 2.0, type: 'window' }],
        east: [{ at: 4, width: 1.2, bottom: 0.9, top: 2.0, type: 'window' }],
      },
    });
    this.buildHouse({
      name: 'B', x0: 13.5, x1: 22.5, z0: -21, z1: -13, h: 3, mat: sidingBlue,
      openings: {
        south: [{ at: 4.5, width: 1.0, bottom: 0, top: 2.1, type: 'door' }, { at: 1.8, width: 1.2, bottom: 0.9, top: 2.0, type: 'window' }, { at: 7.2, width: 1.2, bottom: 0.9, top: 2.0, type: 'window' }],
        north: [{ at: 4.5, width: 1.2, bottom: 0.9, top: 2.0, type: 'window' }],
        west: [{ at: 3.5, width: 1.2, bottom: 0, top: 2.2, type: 'open' }],
        east: [{ at: 4, width: 2.4, bottom: 0.7, top: 2.2, type: 'window' }],
      },
    });
    this.buildShed(woodWall);
    this.buildLamps();
    this.buildTrees();
    this.buildDistant();
  }

  // --------------------------------------------------------------------------
  buildAtmosphere() {
    const scene = this.game.scene;
    const horizon = new THREE.Color(0x1c2038);
    scene.fog = new THREE.Fog(horizon, 35, 150);

    this.skyGroup = new THREE.Group();
    scene.add(this.skyGroup);

    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        top: { value: new THREE.Color(0x03050f) },
        horizon: { value: horizon },
        glow: { value: new THREE.Color(0x6a3a55) },
      },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 top; uniform vec3 horizon; uniform vec3 glow; varying vec3 vDir;
        void main(){
          float y = vDir.y;
          float t = clamp(y, 0.0, 1.0);
          vec3 c = mix(horizon, top, pow(t, 0.45));
          float g = smoothstep(0.0, 0.06, y) * (1.0 - smoothstep(0.06, 0.35, y));
          c += glow * g * 0.5;
          if (y < 0.0) c = horizon;
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 16), skyMat);
    sky.renderOrder = -10;
    sky.frustumCulled = false;
    this.skyGroup.add(sky);

    // Sterne
    const N = 2000;
    const sp = new Float32Array(N * 3);
    for (let i = 0; i < N; i++) {
      const u = Math.random(), v = Math.random() * 0.97 + 0.03;
      const th = u * Math.PI * 2, y = v;
      const r = Math.sqrt(1 - y * y);
      sp[i * 3] = Math.cos(th) * r * 280; sp[i * 3 + 1] = y * 280; sp[i * 3 + 2] = Math.sin(th) * r * 280;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
    const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 1.3, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.85, depthWrite: false }));
    stars.frustumCulled = false;
    stars.renderOrder = -9;
    this.skyGroup.add(stars);

    // Mond
    const moonDir = new THREE.Vector3(-30, 50, -20).normalize();
    const moonMat = new THREE.MeshBasicMaterial({ fog: false });
    moonMat.color.setRGB(2.4, 2.5, 2.9);
    const moon = new THREE.Mesh(new THREE.SphereGeometry(6, 20, 14), moonMat);
    moon.position.copy(moonDir).multiplyScalar(250);
    moon.renderOrder = -8;
    this.skyGroup.add(moon);

    // Lichter
    scene.add(new THREE.HemisphereLight(0x3a4a7a, 0x10101a, 0.75));
    scene.add(new THREE.AmbientLight(0x202840, 0.35));
    const sun = new THREE.DirectionalLight(0x8fa8ff, 0.6);
    sun.position.set(-30, 50, -20);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    const sc = sun.shadow.camera;
    sc.left = -40; sc.right = 40; sc.top = 40; sc.bottom = -40; sc.near = 10; sc.far = 140;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.04;
    scene.add(sun);
    this.moon = sun;
  }

  // --------------------------------------------------------------------------
  buildGround() {
    const flat = (geo, mat, y) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.y = y;
      m.receiveShadow = true;
      this.root.add(m);
      return m;
    };
    const scaleUV = (geo, su, sv) => {
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
      return geo;
    };

    // Gras
    const grass = new THREE.PlaneGeometry(220, 220); grass.rotateX(-Math.PI / 2); scaleUV(grass, 55, 55);
    flat(grass, lambert('grass', { map: textures.grass() }), 0);

    // Straße (z 10..18)
    const road = new THREE.PlaneGeometry(220, 8); road.rotateX(-Math.PI / 2); scaleUV(road, 27.5, 1);
    flat(road, lambert('road', { map: textures.road() }), 0.01).position.z = 14;

    // Gehwege
    for (const z of [9, 19]) {
      const sw = new THREE.PlaneGeometry(220, 2); sw.rotateX(-Math.PI / 2); scaleUV(sw, 110, 1);
      flat(sw, lambert('sidewalk', { map: textures.sidewalk() }), 0.015).position.z = z;
    }

    // Platz
    const plaza = new THREE.CircleGeometry(9, 48); plaza.rotateX(-Math.PI / 2); scaleUV(plaza, 6, 6);
    flat(plaza, lambert('cobble', { map: textures.cobble() }), 0.02).position.z = -1;

    // Abschusszone: gestrichelter Ring
    const parts = [];
    const N = 28;
    for (let i = 0; i < N; i++) {
      const a = (i / N) * Math.PI * 2;
      const g = new THREE.BoxGeometry(0.9, 0.01, 0.12);
      g.rotateY(-a + Math.PI / 2);
      g.translate(Math.cos(a) * 7.6, 0, Math.sin(a) * 7.6);
      parts.push(g);
    }
    const ring = new THREE.Mesh(mergeGeometries(parts, false), M('ring', () => {
      const m = new THREE.MeshBasicMaterial({ toneMapped: false });
      m.color.setRGB(1.4, 0.7, 0.15);
      return m;
    }));
    ring.position.set(0, 0.03, -1);
    this.root.add(ring);
  }

  buildBoundary() {
    const hedge = M('hedgeMat', () => new THREE.MeshLambertMaterial({ map: textures.hedge() }));
    const H = 2;
    // Nord / Süd
    this.solidBox(0, H / 2, -30.5, 62, H, 1, hedge, { uv: 2 });
    this.solidBox(0, H / 2, 30.5, 62, H, 1, hedge, { uv: 2 });
    // West / Ost mit Lücke für die Straße (z 8..20)
    for (const sx of [-30.5, 30.5]) {
      this.solidBox(sx, H / 2, (-30 + 8) / 2, 1, H, 38, hedge, { uv: 2 });
      this.solidBox(sx, H / 2, (20 + 30) / 2, 1, H, 10, hedge, { uv: 2 });
      // Absperrung
      const bar = M('barricade', () => new THREE.MeshLambertMaterial({ map: textures.stripes() }));
      this.solidBox(sx, 0.9, 11, 0.25, 0.25, 4, bar, { uv: 1 });
      this.solidBox(sx, 0.5, 11, 0.25, 0.25, 4, bar, { uv: 1 });
      this.solidBox(sx, 0.9, 17, 0.25, 0.25, 4, bar, { uv: 1 });
      this.solidBox(sx, 0.5, 17, 0.25, 0.25, 4, bar, { uv: 1 });
      this.solidBox(sx, 0.7, 14, 0.2, 1.4, 8.2, M('invis', () => { const m = new THREE.MeshBasicMaterial({ visible: false }); return m; }), { collide: true, cast: false });
    }
  }

  // --------------------------------------------------------------------------
  // Wand mit Öffnungen; axis-aligned. ext verlängert/verkürzt die Wand an beiden Enden.
  buildWall(x1, z1, x2, z2, h, t, openings, mat, ext = 0) {
    const axisX = z1 === z2;
    const L = (axisX ? x2 - x1 : z2 - z1) + 2 * ext;
    const start = (axisX ? x1 : z1) - ext;
    const ops = openings.map((o) => ({ ...o, at: o.at + ext })).sort((a, b) => a.at - b.at);
    const seg = (sa, sb, y0, y1) => {
      const len = sb - sa;
      if (len < 0.01 || y1 - y0 < 0.01) return;
      const s = start + (sa + sb) / 2, y = (y0 + y1) / 2;
      const cx = axisX ? s : x1, cz = axisX ? z1 : s;
      const w = axisX ? len : t, d = axisX ? t : len;
      this.solidBox(cx, y, cz, w, y1 - y0, d, mat, { uv: 2 });
    };
    let cur = 0;
    for (const o of ops) {
      const s0 = o.at - o.width / 2, s1 = o.at + o.width / 2;
      seg(cur, s0, 0, h);
      if (o.bottom > 0) seg(s0, s1, 0, o.bottom);
      if (o.top < h) seg(s0, s1, o.top, h);
      cur = s1;
      if (o.type === 'door' || o.type === 'window') {
        const s = start + o.at;
        this.openings.push({
          type: o.type, axis: axisX ? 'x' : 'z', cx: axisX ? s : x1, cz: axisX ? z1 : s,
          width: o.width, bottom: o.bottom, top: o.top, lit: true,
        });
        if (o.type === 'window') this.windowFrame(axisX, axisX ? s : x1, axisX ? z1 : s, o);
      }
    }
    seg(cur, L, 0, h);
  }

  windowFrame(axisX, cx, cz, o) {
    const white = lambert('frameWhite', { color: 0xe8e4d8 });
    const th = 0.06, dp = 0.26;
    const w = o.width, hgt = o.top - o.bottom, yc = (o.top + o.bottom) / 2;
    const add = (ww, hh, ox, oy) => {
      const bw = axisX ? ww : dp, bd = axisX ? dp : ww;
      this.mesh(boxGeo(bw, hh, bd), white, cx + (axisX ? ox : 0), yc + oy, cz + (axisX ? 0 : ox), { cast: false });
    };
    add(w + th, th, 0, hgt / 2); add(w + th, th, 0, -hgt / 2);
    add(th, hgt, -w / 2, 0); add(th, hgt, w / 2, 0);
    add(th * 0.6, hgt, 0, 0); add(w, th * 0.6, 0, 0);
  }

  buildHouse(def) {
    const { x0, x1, z0, z1, h, mat } = def;
    const t = 0.2;
    const o = def.openings;
    this.buildWall(x0, z1, x1, z1, h, t, o.south || [], mat, -t / 2);
    this.buildWall(x0, z0, x1, z0, h, t, o.north || [], mat, -t / 2);
    this.buildWall(x0, z0, x0, z1, h, t, o.west || [], mat, t / 2);
    this.buildWall(x1, z0, x1, z1, h, t, o.east || [], mat, t / 2);

    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    const w = x1 - x0, d = z1 - z0;

    // Boden & Decke
    const floorGeo = new THREE.PlaneGeometry(w - t, d - t);
    floorGeo.rotateX(-Math.PI / 2);
    const uv = floorGeo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / 2), uv.getY(i) * (d / 2));
    this.mesh(floorGeo, lambert('planks', { map: textures.planks() }), cx, 0.03, cz);
    this.solidBox(cx, h + 0.05, cz, w + t, 0.1, d + t, lambert('ceiling', { color: 0xb8ad98 }), { cast: true });

    // Satteldach (First entlang X)
    const rise = 1.8, over = 0.5, halfD = d / 2;
    const run = halfD + over;
    const slopeLen = Math.hypot(run, rise), ang = Math.atan2(rise, run);
    const roofMat = lambert('roof', { map: textures.shingles(), side: THREE.DoubleSide });
    const rg = new THREE.BoxGeometry(w + 1.0, 0.12, slopeLen);
    const ruv = rg.attributes.uv;
    for (let i = 0; i < ruv.count; i++) ruv.setXY(i, ruv.getX(i) * ((w + 1) / 2), ruv.getY(i) * (slopeLen / 2));
    for (const side of [-1, 1]) {
      this.mesh(rg, roofMat, cx, h + 0.1 + rise / 2, cz + (side * run) / 2, { rotX: side * ang, cast: true });
    }
    // Giebel
    const shape = new THREE.Shape();
    shape.moveTo(-halfD, 0); shape.lineTo(halfD, 0); shape.lineTo(halfD, 0.3);
    shape.lineTo(0, 0.1 + rise); shape.lineTo(-halfD, 0.3); shape.closePath();
    const gableGeo = new THREE.ShapeGeometry(shape);
    const gMat = M('gable_' + def.name, () => { const m = mat.clone(); m.side = THREE.DoubleSide; m.map = mat.map.clone(); m.map.needsUpdate = true; m.map.repeat.set(0.3, 0.3); return m; });
    for (const gx of [x0, x1]) {
      const gm = this.mesh(gableGeo, gMat, gx, h, cz, { rotY: Math.PI / 2, cast: true });
      gm.receiveShadow = false;
    }
    // Schornstein
    this.mesh(boxGeoUV(0.6, 1.8, 0.6, 1), lambert('brick', { map: textures.brick() }), x1 - 2, h + 1.0, cz - 1.5, { cast: true });
    // Solide Dach-Collider (damit nichts durch das Dach "fällt")
    // (Decke ist bereits Collider.)

    // Innenlicht
    const light = new THREE.PointLight(0xffaa55, 12, 12, 2);
    light.position.set(cx, h - 0.4, cz);
    this.game.scene.add(light);
    const lampMat = M('lampEmissive', () => { const m = new THREE.MeshBasicMaterial({ toneMapped: false }); m.color.setRGB(2.2, 1.5, 0.7); return m; });
    this.mesh(boxGeo(0.4, 0.06, 0.4), lampMat, cx, h - 0.08, cz, { cast: false, receive: false });
  }

  buildShed(woodWall) {
    const x0 = -23.5, x1 = -18.5, z0 = 0, z1 = 6, h = 2.5, t = 0.18;
    this.buildWall(x0, z1, x1, z1, h, t, [], woodWall, -t / 2);                         // Süd
    this.buildWall(x0, z0, x0, z1, h, t, [], woodWall, t / 2);                          // West
    this.buildWall(x1, z0, x1, z1, h, t, [{ at: 3, width: 3.6, bottom: 0, top: 2.4, type: 'open' }], woodWall, t / 2); // Ost
    // Nordwand: zerstörbare Bretter (buildDynamic)
    this.shedNorth = { x0, x1, z: z0, h };
    // Boden
    const fg = new THREE.PlaneGeometry(x1 - x0, z1 - z0); fg.rotateX(-Math.PI / 2);
    this.mesh(fg, lambert('shedFloor', { color: 0x5a4630 }), (x0 + x1) / 2, 0.03, (z0 + z1) / 2);
    // Dach
    this.solidBox((x0 + x1) / 2, h + 0.05, (z0 + z1) / 2, x1 - x0 + 0.3, 0.1, z1 - z0 + 0.3, lambert('shedRoof', { color: 0x3a3028 }), { cast: true });
    const slab = this.mesh(boxGeo(x1 - x0 + 0.9, 0.1, z1 - z0 + 0.9), lambert('shedRoofTop', { color: 0x4a3c30 }), (x0 + x1) / 2, h + 0.3, (z0 + z1) / 2, { rotX: 0.1, cast: true });
    slab.receiveShadow = true;
  }

  buildLamps() {
    const pts = [[-14, 8.6, 1], [2, 8.6, 1], [18, 8.6, 1], [-10.5, -8.5, -1], [10.5, -8.5, -1]];
    const pole = lambert('pole', { color: 0x2a2c32 });
    const bulbMat = M('bulb', () => { const m = new THREE.MeshBasicMaterial({ toneMapped: false }); m.color.setRGB(3.2, 2.2, 1.1); return m; });
    for (const [x, z, face] of pts) {
      this.solidBox(x, 2.25, z, 0.14, 4.5, 0.14, pole, { collide: false });
      this.physics.addStaticBox(x, 2.25, z, 0.1, 2.25, 0.1);
      // Arm in Richtung Straße/Platz
      this.mesh(boxGeo(0.1, 0.1, 1.0), pole, x, 4.5, z + 0.5 * face, { cast: true });
      this.mesh(boxGeo(0.35, 0.12, 0.35), pole, x, 4.5, z + 1.0 * face, { cast: true });
      this.mesh(boxGeo(0.25, 0.1, 0.25), bulbMat, x, 4.4, z + 1.0 * face, { cast: false, receive: false });
      const l = new THREE.PointLight(0xffb36b, 50, 22, 2);
      l.position.set(x, 4.2, z + 1.0 * face);
      this.game.scene.add(l);
    }
  }

  buildTrees() {
    const geoA = merged('treeA', () => [
      cyl(0.18, 0.26, 3.2, 0, 1.6, 0, 0x5a3c22, 7),
      cone(1.9, 2.4, 0, 3.4, 0, 0x1f4a26), cone(1.5, 2.2, 0, 4.6, 0, 0x255a2c), cone(1.0, 1.8, 0, 5.8, 0, 0x2c6a33),
    ]);
    const geoB = merged('treeB', () => {
      const s1 = new THREE.SphereGeometry(1.7, 8, 6); s1.translate(0, 4.2, 0); colored(s1, 0x2a5a2a);
      const s2 = new THREE.SphereGeometry(1.2, 8, 6); s2.translate(0.7, 5.3, 0.3); colored(s2, 0x34703a);
      const s3 = new THREE.SphereGeometry(1.1, 8, 6); s3.translate(-0.8, 4.9, -0.4); colored(s3, 0x2e6434);
      return [cyl(0.2, 0.3, 3.4, 0, 1.7, 0, 0x4e3420, 7), s1, s2, s3];
    });
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const pts = [[-27, -26], [-10, -25], [0, -27], [8, -24], [27, -26], [-24, 26], [-12, 27], [-2, 25], [10, 27], [22, 26], [-28, -4], [28, 0], [27, 5], [-12, 4], [12, 4]];
    pts.forEach(([x, z], i) => {
      const m = this.mesh(i % 2 ? geoB : geoA, mat, x, 0, z, { cast: true, rotY: Math.random() * 6 });
      m.scale.setScalar(0.9 + Math.random() * 0.4);
      this.physics.addStaticBox(x, 1.5, z, 0.3, 1.5, 0.3);
    });
  }

  buildDistant() {
    const dark = M('distant', () => new THREE.MeshBasicMaterial({ color: 0x0c0f1a }));
    const win = M('distWin', () => { const m = new THREE.MeshBasicMaterial({ toneMapped: false }); m.color.setRGB(2.0, 1.3, 0.6); return m; });
    const spots = [[-50, -40], [-35, -48], [-10, -55], [15, -50], [40, -45], [55, -20], [52, 10], [50, 35], [30, 52], [-5, 55], [-35, 50], [-55, 28], [-56, 0], [-52, -22]];
    for (const [x, z] of spots) {
      const w = rnd(8, 14), d = rnd(7, 10), hh = rnd(5, 9);
      this.mesh(boxGeo(w, hh, d), dark, x, hh / 2, z, { receive: false });
      const dx = -x, dz = -z, l = Math.hypot(dx, dz);
      const nx = dx / l, nz = dz / l;
      const n = 1 + ((Math.random() * 3) | 0);
      for (let i = 0; i < n; i++) {
        const wm = this.mesh(boxGeo(0.9, 0.9, 0.05), win, x + nx * (d / 2 + 0.05) + rnd(-2, 2), rnd(1.5, hh - 1), z + nz * (d / 2 + 0.05), { cast: false, receive: false });
        wm.rotation.y = Math.atan2(nx, nz);
      }
    }
  }

  // ==========================================================================
  // Dynamische Objekte (werden bei Reset neu aufgebaut)
  // ==========================================================================
  buildDynamic() {
    const P = this.physics;
    const game = this.game;
    const V = (x, y, z) => new THREE.Vector3(x, y, z);

    // ---- Fenster & Türen ----
    const glassMat = M('glass', () => new THREE.MeshStandardMaterial({
      color: 0x99bbff, transparent: true, opacity: 0.35, roughness: 0.1, metalness: 0.1,
      emissive: 0xffaa55, emissiveIntensity: 0.35, depthWrite: false,
    }));
    const doorMat = lambert('door', { map: textures.planks(), color: 0xc09060 });
    const knobMat = lambert('knob', { color: 0xd4af37, emissive: 0x332200 });

    for (const o of this.openings) {
      const yaw = o.axis === 'z' ? Math.PI / 2 : 0;
      if (o.type === 'window') {
        const w = o.width - 0.04, h = o.top - o.bottom - 0.04;
        const model = new THREE.Group();
        const pane = new THREE.Mesh(boxGeo(w, h, 0.02), glassMat);
        pane.position.y = h / 2;
        pane.renderOrder = 3;
        model.add(pane);
        P.addProp(model, {
          parts: [{ type: 'box', half: [w / 2, h / 2, 0.03], offset: [0, h / 2, 0] }], mass: 0, comY: h / 2,
          pos: V(o.cx, o.bottom + 0.02, o.cz), yaw, tag: 'dynamic', kind: 'glass', destructible: true,
          health: 10, breakSpeed: 4, debrisCount: 16, size: [w, h, 0.03], radius: Math.max(w, h) * 0.5,
        });
      } else if (o.type === 'door') {
        const w = o.width - 0.05, h = o.top - 0.02;
        const model = new THREE.Group();
        const door = new THREE.Mesh(boxGeoUV(w, h, 0.06, 1.2), doorMat);
        door.position.y = h / 2; door.castShadow = true;
        model.add(door);
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), knobMat);
        knob.position.set(w / 2 - 0.1, h / 2, 0.06);
        model.add(knob);
        const knob2 = knob.clone(); knob2.position.z = -0.06; model.add(knob2);
        P.addProp(model, {
          parts: [{ type: 'box', half: [w / 2, h / 2, 0.04], offset: [0, h / 2, 0] }], mass: 0, comY: h / 2,
          pos: V(o.cx, 0.02, o.cz), yaw, tag: 'dynamic', kind: 'wood', destructible: true,
          health: 120, looseAt: 70, looseMass: 25, breakSpeed: 10, debrisCount: 10, size: [w, h, 0.06], debrisColor: 0x9a6a3a,
        });
      }
    }

    // ---- Bretterwand am Schuppen ----
    if (this.shedNorth) {
      const sn = this.shedNorth;
      const plankMat = lambert('plankWall', { map: textures.planks() });
      for (let x = sn.x0 + 0.5; x < sn.x1; x += 1) {
        const model = new THREE.Group();
        const m = new THREE.Mesh(boxGeoUV(0.98, sn.h, 0.15, 1.5), plankMat);
        m.position.y = sn.h / 2; m.castShadow = true;
        model.add(m);
        P.addProp(model, {
          parts: [{ type: 'box', half: [0.49, sn.h / 2, 0.075], offset: [0, sn.h / 2, 0] }], mass: 0, comY: sn.h / 2,
          pos: V(x, 0, sn.z), tag: 'dynamic', kind: 'wood', destructible: true,
          health: 50, looseAt: 30, looseMass: 8, breakSpeed: 9, debrisCount: 8, size: [0.98, sn.h, 0.15],
        });
      }
    }

    // ---- Zäune ----
    const fenceLine = (xa, xb, z, skipEvery = 0) => {
      const n = Math.floor((xb - xa) / 2);
      for (let i = 0; i < n; i++) {
        if (skipEvery && i % skipEvery === skipEvery - 2) continue;
        this.spawnProp('fence', xa + 1 + i * 2, z, 0);
      }
    };
    fenceLine(-26, -21, -8); fenceLine(-17, -12, -8);
    fenceLine(11, 16, -9); fenceLine(20, 25, -9);
    fenceLine(-28, 28, 24, 9);

    // ---- Möbel & Requisiten ----
    const S = (type, x, z, yaw = 0, y = 0, variant = '') => this.spawnProp(type, x, z, yaw, y, variant);
    // Haus A
    S('table', -19, -16.5); S('chair', -19.95, -16.5, Math.PI / 2); S('chair', -18.05, -16.5, -Math.PI / 2);
    S('chair', -19, -17.4, 0); S('chair', -19, -15.6, Math.PI);
    S('sofa', -21.5, -19.35, 0); S('shelf', -15.0, -19.65, 0);
    S('crate', -15.1, -13.0); S('crate', -15.95, -13.0); S('crate', -15.5, -13.0, 0.3, 0.83);
    // Haus B
    S('table', 18, -17.5); S('chair', 17.05, -17.5, Math.PI / 2); S('chair', 18.95, -17.5, -Math.PI / 2);
    S('chair', 18, -18.4, 0); S('chair', 18, -16.6, Math.PI);
    S('sofa', 16.5, -20.35, 0); S('shelf', 21.8, -20.65, 0);
    S('crate', 21.9, -14.0); S('crate', 21.9, -14.9); S('barrel', 14.5, -20.4, 0, 0, 'blue');
    // Schuppen
    S('crate', -22.8, 5.2); S('crate', -22.8, 4.35); S('crate', -22.8, 4.8, 0.2, 0.83);
    S('crate', -22.8, 3.5);
    S('workbench', -21, 5.45);
    S('barrel', -23.0, 1.0, 0, 0, 'blue'); S('barrel', -22.3, 1.0, 0, 0, 'blue');
    S('barrel', -23.0, 1.7, 0, 0, 'blue'); S('barrel', -22.3, 1.7, 0, 0, 'blue');
    S('barrel', -19.45, 0.7, 0, 0, 'red'); S('barrel', -19.45, 5.3, 0, 0, 'red');
    // Platz
    S('crate', -6, 3); S('crate', -6.9, 3); S('crate', -6.45, 3, 0.4, 0.83); S('crate', -6, 2.1);
    S('barrel', 6, 4, 0, 0, 'red'); S('barrel', 7, 3.2, 0, 0, 'red'); S('barrel', -7, -5, 0, 0, 'red');
    S('picnic', 5, -6, 0.2);
    S('bench', -3, 7, Math.PI); S('bench', 3, 7, Math.PI);
    S('bin', 8.2, 8.1); S('bin', -8.2, 8.1);
    // Südwiese
    S('barrel', -8, 22.5, 0, 0, 'blue'); S('barrel', -7.2, 23.1, 0, 0, 'blue'); S('barrel', 6, 22, 0, 0, 'red');
    S('bin', 12, 22); S('bin', -14, 24.5); S('crate', 14, 25.5); S('crate', 14.9, 25.5);

    // ---- Autos ----
    const cars = [
      [-20, 11.3, 0, 0xc02020], [-13, 16.7, Math.PI, 0xd8b020], [-6, 16.7, Math.PI, 0x2050b8],
      [7, 11.3, 0, 0xe8e8e8], [21, 16.7, Math.PI, 0x20904a],
    ];
    for (const [x, z, yaw, color] of cars) this.spawnCar(x, z, yaw, color);

    void game;
  }

  // --------------------------------------------------------------------------
  spawnProp(type, x, z, yaw = 0, y = 0, variant = '') {
    const def = this.makeProp(type, variant);
    const entry = this.physics.addProp(def.model, {
      parts: def.parts, mass: def.mass, comY: def.comY,
      pos: new THREE.Vector3(x, y + 0.02, z), yaw, tag: 'dynamic', ...def.opts,
    });
    if (def.red) this.game.fireworks.registerBarrel(entry);
    return entry;
  }

  makeProp(type, variant) {
    const wood = 0x8a5a2b, dark = 0x4a3220;
    const vm = this.vertexMat;
    const mk = (name, build) => new THREE.Mesh(merged(name, build), vm);
    const shadow = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };
    const grp = (m) => { const g = new THREE.Group(); g.add(shadow(m)); return g; };

    switch (type) {
      case 'crate': {
        const g = new THREE.Group();
        const m = shadow(new THREE.Mesh(boxGeo(0.8, 0.8, 0.8), lambert('crateMat', { map: textures.crate() })));
        m.position.y = 0.4; g.add(m);
        return { model: g, parts: [{ type: 'box', half: [0.4, 0.4, 0.4], offset: [0, 0.4, 0] }], mass: 15, comY: 0.4,
          opts: { kind: 'wood', destructible: true, health: 60, breakSpeed: 12, debrisCount: 9, size: [0.8, 0.8, 0.8], debrisColor: 0x9a6a38 } };
      }
      case 'chair':
        return { model: grp(mk('chair', () => [
          bx(0.45, 0.05, 0.45, 0, 0.45, 0, wood), bx(0.45, 0.45, 0.05, 0, 0.72, -0.2, wood),
          bx(0.05, 0.43, 0.05, 0.2, 0.215, 0.2, dark), bx(0.05, 0.43, 0.05, -0.2, 0.215, 0.2, dark),
          bx(0.05, 0.43, 0.05, 0.2, 0.215, -0.2, dark), bx(0.05, 0.43, 0.05, -0.2, 0.215, -0.2, dark),
        ])), parts: [{ type: 'box', half: [0.225, 0.425, 0.225], offset: [0, 0.425, 0] }], mass: 6, comY: 0.425,
        opts: { kind: 'wood', destructible: true, health: 40, breakSpeed: 14, debrisCount: 6, size: [0.45, 0.9, 0.45] } };
      case 'table':
        return { model: grp(mk('table', () => [
          bx(1.4, 0.06, 0.8, 0, 0.73, 0, 0x9a6a3a),
          bx(0.06, 0.7, 0.06, 0.65, 0.35, 0.35, dark), bx(0.06, 0.7, 0.06, -0.65, 0.35, 0.35, dark),
          bx(0.06, 0.7, 0.06, 0.65, 0.35, -0.35, dark), bx(0.06, 0.7, 0.06, -0.65, 0.35, -0.35, dark),
        ])), parts: [
          { type: 'box', half: [0.7, 0.03, 0.4], offset: [0, 0.73, 0] },
          { type: 'box', half: [0.03, 0.35, 0.03], offset: [0.65, 0.35, 0.35] }, { type: 'box', half: [0.03, 0.35, 0.03], offset: [-0.65, 0.35, 0.35] },
          { type: 'box', half: [0.03, 0.35, 0.03], offset: [0.65, 0.35, -0.35] }, { type: 'box', half: [0.03, 0.35, 0.03], offset: [-0.65, 0.35, -0.35] },
        ], mass: 20, comY: 0.4, opts: { kind: 'wood', destructible: true, health: 80, breakSpeed: 14, debrisCount: 8, size: [1.4, 0.76, 0.8] } };
      case 'sofa':
        return { model: grp(mk('sofa', () => [
          bx(1.9, 0.4, 0.85, 0, 0.25, 0, 0x7a3040), bx(1.9, 0.55, 0.2, 0, 0.65, -0.33, 0x6a2838),
          bx(0.2, 0.3, 0.85, 0.85, 0.55, 0, 0x6a2838), bx(0.2, 0.3, 0.85, -0.85, 0.55, 0, 0x6a2838),
          bx(1.4, 0.12, 0.6, 0, 0.5, 0.1, 0x8a3a4a),
        ])), parts: [
          { type: 'box', half: [0.95, 0.2, 0.425], offset: [0, 0.25, 0] },
          { type: 'box', half: [0.95, 0.3, 0.1], offset: [0, 0.65, -0.33] },
        ], mass: 45, comY: 0.35, opts: { kind: 'fabric', destructible: true, health: 150, breakSpeed: 16, debrisCount: 10, size: [1.9, 0.9, 0.85], debrisColor: 0x7a3040 } };
      case 'shelf':
        return { model: grp(mk('shelf', () => {
          const p = [bx(0.04, 1.8, 0.35, 0.48, 0.9, 0, wood), bx(0.04, 1.8, 0.35, -0.48, 0.9, 0, wood), bx(1, 1.8, 0.02, 0, 0.9, -0.165, dark)];
          for (const y of [0.1, 0.5, 0.9, 1.3, 1.78]) p.push(bx(0.96, 0.03, 0.35, 0, y, 0, 0x9a6a3a));
          p.push(bx(0.2, 0.25, 0.2, -0.2, 0.25, 0, 0x3060a0), bx(0.25, 0.3, 0.2, 0.2, 0.67, 0, 0xa04030), bx(0.3, 0.2, 0.2, 0, 1.05, 0, 0x30a060));
          return p;
        })), parts: [{ type: 'box', half: [0.5, 0.9, 0.175], offset: [0, 0.9, 0] }], mass: 30, comY: 0.9,
        opts: { kind: 'wood', destructible: true, health: 90, breakSpeed: 14, debrisCount: 9, size: [1, 1.8, 0.35] } };
      case 'bench':
        return { model: grp(mk('bench', () => [
          bx(1.6, 0.06, 0.4, 0, 0.45, 0, 0x7a5a32), bx(0.06, 0.45, 0.35, 0.7, 0.225, 0, 0x2a2c32), bx(0.06, 0.45, 0.35, -0.7, 0.225, 0, 0x2a2c32),
        ])), parts: [
          { type: 'box', half: [0.8, 0.03, 0.2], offset: [0, 0.45, 0] },
          { type: 'box', half: [0.03, 0.225, 0.175], offset: [0.7, 0.225, 0] }, { type: 'box', half: [0.03, 0.225, 0.175], offset: [-0.7, 0.225, 0] },
        ], mass: 40, comY: 0.3, opts: { kind: 'wood', destructible: true, health: 100, breakSpeed: 14, debrisCount: 7, size: [1.6, 0.5, 0.4] } };
      case 'bin':
        return { model: grp(mk('bin', () => [cyl(0.25, 0.22, 0.7, 0, 0.35, 0, 0x5a6068, 12), cyl(0.27, 0.27, 0.05, 0, 0.72, 0, 0x3a3e44, 12)])),
          parts: [{ type: 'cylinder', r: 0.25, h: 0.7, offset: [0, 0.35, 0] }], mass: 8, comY: 0.35,
          opts: { kind: 'metal', destructible: false, size: [0.5, 0.7, 0.5] } };
      case 'picnic':
        return { model: grp(mk('picnic', () => [
          bx(1.8, 0.06, 0.7, 0, 0.76, 0, 0x8a5a2b), bx(1.8, 0.05, 0.25, 0, 0.46, 0.62, 0x7a4a22), bx(1.8, 0.05, 0.25, 0, 0.46, -0.62, 0x7a4a22),
          bx(0.07, 0.76, 1.1, 0.7, 0.38, 0, 0x5a3a1a), bx(0.07, 0.76, 1.1, -0.7, 0.38, 0, 0x5a3a1a),
        ])), parts: [
          { type: 'box', half: [0.9, 0.03, 0.35], offset: [0, 0.76, 0] },
          { type: 'box', half: [0.9, 0.025, 0.125], offset: [0, 0.46, 0.62] }, { type: 'box', half: [0.9, 0.025, 0.125], offset: [0, 0.46, -0.62] },
          { type: 'box', half: [0.035, 0.38, 0.55], offset: [0.7, 0.38, 0] }, { type: 'box', half: [0.035, 0.38, 0.55], offset: [-0.7, 0.38, 0] },
        ], mass: 50, comY: 0.4, opts: { kind: 'wood', destructible: true, health: 120, breakSpeed: 15, debrisCount: 10, size: [1.8, 0.8, 1.5] } };
      case 'workbench':
        return { model: grp(mk('workbench', () => [
          bx(1.6, 0.08, 0.7, 0, 0.9, 0, 0x6a4a28), bx(0.08, 0.86, 0.08, 0.7, 0.43, 0.28, dark), bx(0.08, 0.86, 0.08, -0.7, 0.43, 0.28, dark),
          bx(0.08, 0.86, 0.08, 0.7, 0.43, -0.28, dark), bx(0.08, 0.86, 0.08, -0.7, 0.43, -0.28, dark), bx(1.4, 0.04, 0.6, 0, 0.25, 0, 0x5a3e22),
          bx(0.3, 0.12, 0.2, -0.4, 0.99, 0, 0xb03030),
        ])), parts: [
          { type: 'box', half: [0.8, 0.04, 0.35], offset: [0, 0.9, 0] },
          { type: 'box', half: [0.04, 0.43, 0.04], offset: [0.7, 0.43, 0.28] }, { type: 'box', half: [0.04, 0.43, 0.04], offset: [-0.7, 0.43, 0.28] },
          { type: 'box', half: [0.04, 0.43, 0.04], offset: [0.7, 0.43, -0.28] }, { type: 'box', half: [0.04, 0.43, 0.04], offset: [-0.7, 0.43, -0.28] },
        ], mass: 40, comY: 0.5, opts: { kind: 'wood', destructible: true, health: 110, breakSpeed: 15, debrisCount: 9, size: [1.6, 0.95, 0.7] } };
      case 'fence':
        return { model: grp(mk('fence', () => {
          const p = [bx(2, 0.06, 0.04, 0, 0.3, 0, 0xd8d2c0), bx(2, 0.06, 0.04, 0, 0.8, 0, 0xd8d2c0)];
          for (let i = 0; i < 10; i++) p.push(bx(0.12, 1.0, 0.02, -0.9 + 0.2 * i, 0.5, 0.03, 0xe6e0d0));
          return p;
        })), parts: [{ type: 'box', half: [1, 0.5, 0.04], offset: [0, 0.5, 0] }], mass: 0, comY: 0.5,
        opts: { kind: 'wood', destructible: true, health: 40, looseAt: 25, looseMass: 6, breakSpeed: 8, debrisCount: 6, size: [2, 1, 0.08], debrisColor: 0xd8d2c0 } };
      case 'barrel': {
        const red = variant === 'red';
        const g = new THREE.Group();
        const bodyMat = red
          ? lambert('barrelRed', { map: textures.barrelLabel() })
          : lambert('barrelBlue', { color: 0x2f56a0 });
        const body = shadow(new THREE.Mesh(M('barrelGeo', () => new THREE.CylinderGeometry(0.3, 0.3, 0.9, 16)), bodyMat));
        body.position.y = 0.45; g.add(body);
        const band = M('bandGeo', () => new THREE.CylinderGeometry(0.31, 0.31, 0.04, 16));
        const bandMat = lambert('band', { color: 0x1a1a1e });
        for (const y of [0.15, 0.75]) { const b = new THREE.Mesh(band, bandMat); b.position.y = y; g.add(b); }
        return { model: g, parts: [{ type: 'cylinder', r: 0.3, h: 0.9, offset: [0, 0.45, 0] }], mass: 20, comY: 0.45, red,
          opts: red
            ? { kind: 'barrel', destructible: true, health: 35, breakSpeed: 14, debrisCount: 8, size: [0.6, 0.9, 0.6], debrisColor: 0xb02020 }
            : { kind: 'metal', destructible: false, size: [0.6, 0.9, 0.6] } };
      }
      default:
        throw new Error('Unbekannter Prop-Typ: ' + type);
    }
  }

  spawnCar(x, z, yaw, color) {
    const paint = new THREE.MeshStandardMaterial({ color, metalness: 0.5, roughness: 0.35 });
    const glass = M('carGlass', () => new THREE.MeshStandardMaterial({ color: 0x0c1218, metalness: 0.8, roughness: 0.1 }));
    const black = lambert('carBlack', { color: 0x101012 });
    const head = M('carHead', () => { const m = new THREE.MeshBasicMaterial({ toneMapped: false }); m.color.setRGB(2.6, 2.4, 1.6); return m; });
    const tail = M('carTail', () => { const m = new THREE.MeshBasicMaterial({ toneMapped: false }); m.color.setRGB(2.2, 0.12, 0.1); return m; });

    const g = new THREE.Group();
    const add = (geo, mat, x, y, zz, o = {}) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, zz); m.castShadow = true; m.receiveShadow = true;
      if (o.rx) m.rotation.x = o.rx;
      g.add(m); return m;
    };
    add(boxGeo(4.2, 0.7, 1.8), paint, 0, 0.65, 0);
    add(boxGeo(2.2, 0.6, 1.6), glass, -0.2, 1.25, 0);
    add(boxGeo(2.1, 0.04, 1.55), paint, -0.2, 1.57, 0);   // Dach
    add(boxGeo(1.0, 0.06, 1.7), paint, 1.5, 1.0, 0);       // Haube
    const wheelGeo = M('wheelGeo', () => { const w = new THREE.CylinderGeometry(0.35, 0.35, 0.25, 14); w.rotateX(Math.PI / 2); return w; });
    for (const sx of [-1.3, 1.3]) for (const sz of [-0.9, 0.9]) add(wheelGeo, black, sx, 0.35, sz);
    for (const sz of [-0.6, 0.6]) {
      add(boxGeo(0.06, 0.16, 0.3), head, 2.11, 0.72, sz);
      add(boxGeo(0.06, 0.16, 0.3), tail, -2.11, 0.72, sz);
    }
    add(boxGeo(0.12, 0.2, 1.8), black, 2.1, 0.4, 0);   // Stoßstange
    add(boxGeo(0.12, 0.2, 1.8), black, -2.1, 0.4, 0);

    const entry = this.physics.addProp(g, {
      parts: [
        { type: 'box', half: [2.1, 0.45, 0.9], offset: [0, 0.6, 0] },
        { type: 'box', half: [1.1, 0.3, 0.8], offset: [-0.2, 1.25, 0] },
        { type: 'sphere', r: 0.35, offset: [1.3, 0.35, 0.85] }, { type: 'sphere', r: 0.35, offset: [1.3, 0.35, -0.85] },
        { type: 'sphere', r: 0.35, offset: [-1.3, 0.35, 0.85] }, { type: 'sphere', r: 0.35, offset: [-1.3, 0.35, -0.85] },
      ],
      mass: 1100, comY: 0.6, pos: new THREE.Vector3(x, 0.02, z), yaw, tag: 'dynamic', kind: 'car',
      destructible: true, noBreak: true, health: 900, breakSpeed: 999, radius: 2.3, size: [4.2, 1.5, 1.8],
    });
    entry.body.linearDamping = 0.05;
    entry.body.angularDamping = 0.1;
    this.game.fireworks.registerCar(entry, paint);
    return entry;
  }
}
