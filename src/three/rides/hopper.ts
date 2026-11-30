import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTex } from '../city';
import type { Dropship } from '../dropship';
import { cylGeo, glow, glowSprite, glowTexture, mesh, rboxGeo, sphereGeo, torusGeo } from '../kit';
import type { Turret } from '../moon';

/**
 * ASTRO's planet hopper, for hopping between the seven planets of TRAPPIST-1.
 * A chunky white lander-skimmer in ASTRO's colours: a round-cornered hexagonal
 * deck of white honeycomb plates with an orange rim, over a sloping belly
 * wrapped in crinkly gold foil, like a lunar lander crossed with a hoverboard.
 * Each part he builds bolts on more:
 *
 *   1. Hover pads: six glowing pads under the rim, shimmering downwash rings, and the landing legs fold up.
 *   2. Jump jets: four big angled rocket nozzles at the corners, flames flaring in pulses (it hops!).
 *   3. Planet scanner: a mast behind him, a dish turning on top, and a little holographic planet.
 *   4. Shield bubble: an emitter ring round the bow, a faint hex shield dome, and 2 turrets.
 *   5. Twin star cannons: two big cannons on arms out of the sides, and 2 more turrets.
 *
 * With nothing built it is a bare deck standing on its four landing legs.
 *
 * Rig space: the robot's feet at the origin on the deck (y = 0), +Z forward,
 * +X to his left. The ground is 3 below the deck. Nothing tall right in front
 * of him: the bow is open, the shield is a faint glass bubble.
 */

// ---- Caches (geometry and textures are shared, never freed) ---------------------------

const geoCache = new Map<string, THREE.BufferGeometry>();
function cg(key: string, make: () => THREE.BufferGeometry) {
  let g = geoCache.get(key);
  if (!g) {
    g = make();
    geoCache.set(key, g);
  }
  return g;
}
const boxGeo = (w: number, h: number, d: number) => cg(`box${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d));
const texCache = new Map<string, THREE.Texture>();
function ct(key: string, make: () => THREE.Texture) {
  let t = texCache.get(key);
  if (!t) {
    t = make();
    texCache.set(key, t);
  }
  return t;
}
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// ---- Layout -------------------------------------------------------------------------

/** The deck's middle (it reaches further back than forward). */
const ZC = -0.6;
/** The hexagon's corners (x, z): points at his left and right, flat bow and stern. */
const VERTS: [number, number][] = ([[7.0, 0], [3.9, 6.2], [-3.9, 6.2], [-7.0, 0], [-3.9, -6.2], [3.9, -6.2]] as [number, number][]).map(([x, z]) => [x, z + ZC]);
const CORNER_R = 1.5;
/** The ground, in rig space. */
const GROUND = -3;
/** The slab under the deck, the orange band, and the gold belly sloping in under it. */
const SLAB = 0.5;
const BAND_Y = -0.82;
const BELLY_Y = -1.75;
const BELLY_S = 0.7;
const PX = 40;
const ORANGE = 0xff6a1a;
const BLUE = 0x2b6cff;
const GOLD = 0xffb21e;
/** The jump jets' corners, and the landing legs'. */
const DIAG = [1, 2, 4, 5];

interface Corner { c: THREE.Vector2; a0: number; da: number; a: THREE.Vector2; b: THREE.Vector2; dir: THREE.Vector2; mid: THREE.Vector2 }
/** Each corner's rounding: the arc's centre and its sweep. */
const CORNERS: Corner[] = VERTS.map((v, i) => {
  const p = VERTS[(i + 5) % 6];
  const n = VERTS[(i + 1) % 6];
  const V = new THREE.Vector2(v[0], v[1]);
  const d1 = new THREE.Vector2(p[0] - v[0], p[1] - v[1]).normalize();
  const d2 = new THREE.Vector2(n[0] - v[0], n[1] - v[1]).normalize();
  const half = Math.acos(d1.dot(d2)) / 2;
  const t = CORNER_R / Math.tan(half);
  const a = V.clone().addScaledVector(d1, t);
  const b = V.clone().addScaledVector(d2, t);
  const c = V.clone().addScaledVector(d1.clone().add(d2).normalize(), CORNER_R / Math.sin(half));
  const a0 = Math.atan2(a.y - c.y, a.x - c.x);
  let da = Math.atan2(b.y - c.y, b.x - c.x) - a0;
  while (da > Math.PI) da -= Math.PI * 2;
  while (da < -Math.PI) da += Math.PI * 2;
  const dir = V.clone().sub(c).normalize();
  return { c, a0, da, a, b, dir, mid: c.clone().addScaledVector(dir, CORNER_R) };
});

/** Scale a point (x, z) about the deck's middle. */
const sc = (p: THREE.Vector2, s: number) => new THREE.Vector2(p.x * s, ZC + (p.y - ZC) * s);

/** The deck's outline (x, z), round-cornered, scaled about its middle. */
function outline(s = 1, seg = 6) {
  const pts: THREE.Vector2[] = [];
  for (const k of CORNERS) {
    for (let j = 0; j <= seg; j++) {
      const ang = k.a0 + (k.da * j) / seg;
      pts.push(sc(new THREE.Vector2(k.c.x + Math.cos(ang) * CORNER_R, k.c.y + Math.sin(ang) * CORNER_R), s));
    }
  }
  return pts;
}

/** The straight part of edge i (from corner i to corner i + 1), scaled. */
function edge(i: number, s = 1): [THREE.Vector2, THREE.Vector2] {
  return [sc(CORNERS[i].b, s), sc(CORNERS[(i + 1) % 6].a, s)];
}

// ---- Textures -----------------------------------------------------------------------

const XMIN = -7.3;
const ZMIN = ZC - 6.5;
const DW = 14.6;
const DD = 13;

/** The deck: white honeycomb plates, an orange stripe round the edge, a gold ring and blue star where he stands, arrows to the bow. Canvas top is the back. */
function deckTexture() {
  return ct('hopperDeck', () => canvasTex(DW * PX, DD * PX, (g) => {
    const W = DW * PX;
    const H = DD * PX;
    const X = (x: number) => (x - XMIN) * PX;
    const Y = (z: number) => (z - ZMIN) * PX;
    const path = (pts: THREE.Vector2[]) => {
      g.beginPath();
      pts.forEach((p, i) => (i ? g.lineTo(X(p.x), Y(p.y)) : g.moveTo(X(p.x), Y(p.y))));
      g.closePath();
    };
    g.fillStyle = '#c9ced8';
    g.fillRect(0, 0, W, H);
    // Honeycomb plates.
    const r = PX * 0.62;
    const hx = (cx: number, cy: number, rr: number) => {
      g.beginPath();
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        const px = cx + Math.cos(a) * rr;
        const py = cy + Math.sin(a) * rr;
        if (k) g.lineTo(px, py);
        else g.moveTo(px, py);
      }
      g.closePath();
    };
    let col = 0;
    for (let x = 0; x < W + r * 2; x += r * 1.5, col++) {
      for (let y = col % 2 ? (r * Math.sqrt(3)) / 2 : 0; y < H + r * 2; y += r * Math.sqrt(3)) {
        const v = Math.floor(Math.random() * 12);
        hx(x, y, r - 1.5);
        g.fillStyle = `rgb(${232 + v},${235 + v},${240 + Math.min(v, 12)})`;
        g.fill();
        // A soft shade on one side of each plate.
        hx(x + 2, y + 2, r * 0.55);
        g.fillStyle = 'rgba(160,170,186,0.18)';
        g.fill();
        g.fillStyle = 'rgba(90,100,118,0.55)';
        g.fillRect(x - 1.5, y - 1.5, 3, 3);
      }
    }
    // A dark edge, then an orange stripe and a thin blue line inside it.
    g.save();
    path(outline(1.02));
    g.lineWidth = PX * 0.25;
    g.strokeStyle = '#5d6676';
    g.stroke();
    path(outline(0.92));
    g.lineWidth = PX * 0.26;
    g.strokeStyle = '#ff6a1a';
    g.stroke();
    path(outline(0.875));
    g.lineWidth = PX * 0.07;
    g.strokeStyle = '#2b6cff';
    g.stroke();
    g.restore();
    // A hatch at the back, striped.
    const hw = 2.4 * PX;
    const hh = 1.2 * PX;
    const hxp = X(0) - hw / 2;
    const hyp = Y(-5.0) - hh / 2;
    g.fillStyle = '#8d96a6';
    g.fillRect(hxp - 4, hyp - 4, hw + 8, hh + 8);
    g.fillStyle = '#5d6676';
    g.fillRect(hxp, hyp, hw, hh);
    g.fillStyle = 'rgba(255,106,26,0.85)';
    for (let k = 0; k < 6; k++) g.fillRect(hxp + 8 + k * (hw - 16) / 5 - 3, hyp + 6, 6, hh - 12);
    // Blue arrows to the bow.
    g.fillStyle = '#4c8dff';
    for (let z = 1.9; z < 4.8; z += 0.95) {
      const y = Y(z);
      const cx = X(0);
      g.beginPath();
      g.moveTo(cx - PX * 0.6, y);
      g.lineTo(cx, y + PX * 0.45);
      g.lineTo(cx + PX * 0.6, y);
      g.lineTo(cx + PX * 0.6, y + PX * 0.24);
      g.lineTo(cx, y + PX * 0.69);
      g.lineTo(cx - PX * 0.6, y + PX * 0.24);
      g.closePath();
      g.fill();
    }
    // His spot: a gold ring, and ASTRO's blue star.
    const cx = X(0);
    const cy = Y(0);
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.beginPath();
    g.arc(cx, cy, PX * 1.3, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = '#ffb21e';
    g.lineWidth = PX * 0.24;
    g.stroke();
    g.strokeStyle = '#ff6a1a';
    g.lineWidth = PX * 0.06;
    g.beginPath();
    g.arc(cx, cy, PX * 1.55, 0, Math.PI * 2);
    g.stroke();
    g.beginPath();
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 + Math.PI / 2;
      const rr = (k % 2 ? 0.36 : 0.85) * PX;
      const px = cx + Math.cos(a) * rr;
      const py = cy + Math.sin(a) * rr;
      if (k) g.lineTo(px, py);
      else g.moveTo(px, py);
    }
    g.closePath();
    g.fillStyle = '#2b6cff';
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = '#ffffff';
    g.stroke();
  }));
}

/** Crinkly gold foil, like on a real lander. */
function foilTexture() {
  return ct('hopperFoil', () => {
    const t = canvasTex(256, 256, (g) => {
      g.fillStyle = '#f0b432';
      g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 700; i++) {
        const x = Math.random() * 256;
        const y = Math.random() * 256;
        const s = 8 + Math.random() * 26;
        const l = 48 + Math.random() * 38;
        g.fillStyle = `hsla(${36 + Math.random() * 10},${80 + Math.random() * 15}%,${l}%,0.5)`;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + (Math.random() - 0.5) * s * 2, y + (Math.random() - 0.5) * s);
        g.lineTo(x + (Math.random() - 0.5) * s, y + (Math.random() - 0.5) * s * 2);
        g.closePath();
        g.fill();
      }
      for (let i = 0; i < 90; i++) {
        g.strokeStyle = `rgba(255,248,210,${0.2 + Math.random() * 0.4})`;
        g.lineWidth = 1 + Math.random() * 1.5;
        const x = Math.random() * 256;
        const y = Math.random() * 256;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + (Math.random() - 0.5) * 40, y + (Math.random() - 0.5) * 20);
        g.stroke();
      }
      // Dark creases.
      for (let i = 0; i < 60; i++) {
        g.strokeStyle = `rgba(120,70,10,${0.25 + Math.random() * 0.3})`;
        g.lineWidth = 1;
        const x = Math.random() * 256;
        const y = Math.random() * 256;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + (Math.random() - 0.5) * 30, y + (Math.random() - 0.5) * 30);
        g.stroke();
      }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  });
}

/** For flames: bright at the bottom (the nozzle), fading to nothing at the top. */
function plumeTexture() {
  return ct('hopperPlume', () => canvasTex(16, 128, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.3)');
    grad.addColorStop(0.85, 'rgba(255,255,255,0.8)');
    grad.addColorStop(1, 'rgba(255,255,255,1)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 16, 128);
  }));
}

/** For light pouring down: bright at the top, fading to nothing at the bottom. */
function fadeTexture() {
  return ct('hopperFade', () => canvasTex(16, 128, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.35)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 16, 128);
  }));
}

/** A TRAPPIST-1 planet for the hologram: blue sea, green-brown land, white ice caps and clouds. */
function planetTexture() {
  return ct('hopperPlanet', () => canvasTex(256, 128, (g) => {
    g.fillStyle = '#1d5fd0';
    g.fillRect(0, 0, 256, 128);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 9; i++) {
      const x = rnd() * 256;
      const y = 30 + rnd() * 68;
      const n = 10 + Math.floor(rnd() * 10);
      for (let k = 0; k < n; k++) {
        g.fillStyle = rnd() < 0.5 ? '#3fae5a' : '#b08a4a';
        g.beginPath();
        const rr = 4 + rnd() * 12;
        for (const dx of [-256, 0, 256]) g.ellipse(x + dx + (rnd() - 0.5) * 34, y + (rnd() - 0.5) * 20, rr * 1.4, rr, 0, 0, Math.PI * 2);
        g.fill();
      }
    }
    g.fillStyle = '#f4fbff';
    g.fillRect(0, 0, 256, 13);
    g.fillRect(0, 115, 256, 13);
    for (let i = 0; i < 40; i++) {
      g.fillStyle = 'rgba(255,255,255,0.55)';
      const x = rnd() * 256;
      const y = 14 + rnd() * 100;
      g.fillRect(x, y, 14 + rnd() * 30, 2 + rnd() * 3);
    }
  }));
}

/** Scan lines for the hologram. */
function scanTexture() {
  return ct('hopperScan', () => {
    const t = canvasTex(8, 64, (g) => {
      g.fillStyle = '#000';
      g.fillRect(0, 0, 8, 64);
      for (let y = 0; y < 64; y += 8) {
        g.fillStyle = '#fff';
        g.fillRect(0, y, 8, 2);
      }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1, 4);
    return t;
  });
}

// ---- Materials ----------------------------------------------------------------------

function makeMats() {
  const d = <M extends THREE.Material>(m: M) => {
    m.userData.disposable = true;
    return m;
  };
  const add = (color: number, boost: number, opacity: number, map?: THREE.Texture) => d(new THREE.MeshBasicMaterial({
    color: new THREE.Color(color).multiplyScalar(boost), map, transparent: true, opacity,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  }));
  return {
    white: d(new THREE.MeshPhysicalMaterial({ color: 0xe2e6ec, metalness: 0.12, roughness: 0.34, clearcoat: 0.9, clearcoatRoughness: 0.15 })),
    orange: d(new THREE.MeshPhysicalMaterial({ color: ORANGE, metalness: 0.25, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.15 })),
    blue: d(new THREE.MeshPhysicalMaterial({ color: BLUE, metalness: 0.25, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.15 })),
    gold: d(new THREE.MeshPhysicalMaterial({ color: GOLD, metalness: 1, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05, emissive: 0x4a2c00 })),
    foil: d(new THREE.MeshStandardMaterial({ map: foilTexture(), color: 0xffffff, metalness: 0.6, roughness: 0.28, emissive: 0x4a3000, side: THREE.DoubleSide })),
    trim: d(new THREE.MeshStandardMaterial({ color: 0x8d96a6, metalness: 0.7, roughness: 0.35 })),
    gun: d(new THREE.MeshStandardMaterial({ color: 0x3a404c, metalness: 0.7, roughness: 0.4 })),
    dark: d(new THREE.MeshStandardMaterial({ color: 0x1b1e24, metalness: 0.6, roughness: 0.5 })),
    chrome: d(new THREE.MeshStandardMaterial({ color: 0xe6ecf2, metalness: 0.9, roughness: 0.15 })),
    dish: d(new THREE.MeshStandardMaterial({ color: 0xeef1f6, metalness: 0.3, roughness: 0.35, side: THREE.DoubleSide })),
    deck: d(new THREE.MeshStandardMaterial({ map: deckTexture(), color: 0xe6e9ee, metalness: 0.15, roughness: 0.55 })),
    pad: glow(0xcdeeff, 2.6),
    cyan: glow(0x4cc8ff, 2.4),
    amber: glow(0xffb347, 2.4),
    red: glow(0xff4a3a, 2.6),
    green: glow(0x5fe36b, 2.4),
    nozzle: glow(0xffc27a, 2.0),
    coil: glow(0x6fd8ff, 2.6),
    star: glow(0xfff3a0, 3),
    beamDown: add(0x9fdcff, 1.0, 0.22, fadeTexture()),
    ring: add(0xcdeeff, 1.4, 0.5),
    pool: add(0x7fcfff, 1.0, 0.45, glowTexture()),
    holoBeam: add(0x4cf0ff, 1.2, 0.28, plumeTexture()),
  };
}
type Mats = ReturnType<typeof makeMats>;

/** Things that move, collected while building. */
interface Anim {
  spin: { o: THREE.Object3D; speed: number; axis: 'x' | 'y' | 'z' }[];
  blink: { m: THREE.Object3D; phase: number }[];
  pulse: { o: THREE.Object3D; base: number; speed: number; phase: number }[];
  /** Downwash rings under the pads: sink, spread out and fade. */
  rings: { o: THREE.Mesh; phase: number; y0: number; y1: number }[];
  /** Jump-jet flames: small, then flaring when it hops. */
  jets: { o: THREE.Object3D; flare: THREE.Sprite; base: number; phase: number }[];
  chase: THREE.Object3D[][];
  particles: ((dt: number, t: number) => void)[];
  holo: THREE.Material[];
  scroll: THREE.Texture[];
  shaders: THREE.ShaderMaterial[];
  pads: boolean;
}
const newAnim = (): Anim => ({ spin: [], blink: [], pulse: [], rings: [], jets: [], chase: [], particles: [], holo: [], scroll: [], shaders: [], pads: false });

/** Keep this object (and everything under it) out of the merge: it moves. */
function dynamic<O extends THREE.Object3D>(o: O): O {
  o.userData.dynamic = true;
  return o;
}

/** Merge every static, opaque mesh into one mesh per material, to keep draw calls low. */
function mergeStatic(root: THREE.Object3D) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const groups = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[]; meshes: THREE.Mesh[] }>();
  const m4 = new THREE.Matrix4();
  const walk = (o: THREE.Object3D) => {
    if (o.userData.dynamic) return;
    for (const c of o.children) walk(c);
    const m = o as THREE.Mesh;
    if (!m.isMesh || Array.isArray(m.material)) return;
    const mat = m.material as THREE.Material;
    if (mat.transparent || m.renderOrder !== 0) return;
    const src = m.geometry;
    if (!src.attributes.position || !src.attributes.normal || !src.attributes.uv) return;
    m4.multiplyMatrices(inv, m.matrixWorld);
    if (m4.determinant() < 0) return;
    let gr = groups.get(mat.uuid);
    if (!gr) {
      gr = { mat, geos: [], meshes: [] };
      groups.set(mat.uuid, gr);
    }
    const g = src.index ? src.toNonIndexed() : src.clone();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    g.morphAttributes = {};
    g.clearGroups();
    g.applyMatrix4(m4);
    gr.geos.push(g);
    gr.meshes.push(m);
  };
  walk(root);
  for (const gr of groups.values()) {
    if (gr.meshes.length < 2) continue;
    const merged = mergeGeometries(gr.geos);
    if (!merged) continue;
    for (const m of gr.meshes) m.removeFromParent();
    const big = new THREE.Mesh(merged, gr.mat);
    big.castShadow = gr.mat.type !== 'MeshBasicMaterial';
    big.receiveShadow = gr.mat.type !== 'MeshBasicMaterial';
    root.add(big);
  }
}

/** A cloud of points, recycled at its source. */
function particles(parent: THREE.Object3D, anim: Anim, n: number, mat: THREE.PointsMaterial, spawn: (p: THREE.Vector3, v: THREE.Vector3) => void, life: number, gravity = 0) {
  const pos = new Float32Array(n * 3);
  const vel: THREE.Vector3[] = [];
  const age = new Float32Array(n);
  const p = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const v = new THREE.Vector3();
    spawn(p, v);
    age[i] = Math.random() * life;
    p.addScaledVector(v, age[i]);
    pos.set([p.x, p.y, p.z], i * 3);
    vel.push(v);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = dynamic(new THREE.Points(geo, mat));
  pts.frustumCulled = false;
  pts.renderOrder = 3;
  parent.add(pts);
  anim.particles.push((dt) => {
    for (let i = 0; i < n; i++) {
      age[i] += dt;
      const v = vel[i];
      if (age[i] > life || pos[i * 3 + 1] < GROUND) {
        age[i] = 0;
        spawn(p, v);
        pos.set([p.x, p.y, p.z], i * 3);
        continue;
      }
      v.y -= gravity * dt;
      pos[i * 3] += v.x * dt;
      pos[i * 3 + 1] += v.y * dt;
      pos[i * 3 + 2] += v.z * dt;
    }
    geo.attributes.position.needsUpdate = true;
  });
  return pts;
}

function moteMat(color: number, size: number, opacity = 0.8) {
  const m = new THREE.PointsMaterial({ map: glowTexture(), color: new THREE.Color(color).multiplyScalar(1.6), size, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false });
  m.userData.disposable = true;
  return m;
}

/** A box stretched between two points. */
function bar(parent: THREE.Object3D, mat: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, w: number, h = w) {
  const d = b.clone().sub(a);
  const len = d.length();
  const m = new THREE.Mesh(boxGeo(w, h, Math.round(len * 100) / 100), mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), d.normalize());
  m.castShadow = true;
  parent.add(m);
  return m;
}

/** A group at (x, y, z) turned so its +X points along (dx, dz). */
function facing(parent: THREE.Object3D, x: number, y: number, z: number, dx: number, dz: number) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = Math.atan2(-dz, dx);
  parent.add(g);
  return g;
}

/** A flat five-pointed star (in its x, y plane). */
function starGeo(r: number, depth: number) {
  return cg(`hopperStar${r},${depth}`, () => {
    const s = new THREE.Shape();
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2 + Math.PI / 2;
      const rr = k % 2 ? r * 0.42 : r;
      if (k) s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    s.closePath();
    return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2);
  });
}

// ---- Hull geometry ------------------------------------------------------------------

/** The outline as a Shape for a face looking up (shape y = -z). */
function shapeUp(s: number) {
  return new THREE.Shape(outline(s).map((p) => new THREE.Vector2(p.x, -p.y)));
}

/** A band of the hull between two scaled outlines at two heights (a sloping or straight wall), facing out. */
function wallGeo(key: string, s0: number, y0: number, s1: number, y1: number, uRepeat: number) {
  return cg(key, () => {
    const a = outline(s0, 8);
    const b = outline(s1, 8);
    a.push(a[0].clone());
    b.push(b[0].clone());
    const pos: number[] = [];
    const uv: number[] = [];
    let len = 0;
    const lens = [0];
    for (let i = 1; i < a.length; i++) lens.push((len += a[i].distanceTo(a[i - 1])));
    for (let i = 0; i < a.length; i++) {
      pos.push(a[i].x, y0, a[i].y, b[i].x, y1, b[i].y);
      const u = (lens[i] / len) * uRepeat;
      uv.push(u, 1, u, 0);
    }
    const idx: number[] = [];
    for (let i = 0; i < a.length - 1; i++) {
      const p = i * 2;
      idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    // Face outward: check the first triangle against the way out from the middle.
    const p0 = v3(pos[0], pos[1], pos[2]);
    const p1 = v3(pos[3], pos[4], pos[5]);
    const p2 = v3(pos[6], pos[7], pos[8]);
    const nrm = p1.clone().sub(p0).cross(p2.clone().sub(p0));
    const out = v3(p0.x, 0, p0.z - ZC);
    if (nrm.dot(out) < 0) for (let i = 0; i < idx.length; i += 3) [idx[i + 1], idx[i + 2]] = [idx[i + 2], idx[i + 1]];
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  });
}

/** The hull: the deck, the orange band, the gold belly, rails at the back, a console and running lights. */
function hull(root: THREE.Object3D, m: Mats, anim: Anim) {
  // The slab under the deck, round-edged.
  mesh(root, cg('hopperSlab', () => new THREE.ExtrudeGeometry(shapeUp(1), { depth: SLAB - 0.1, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.1, bevelSegments: 2 })
    .rotateX(-Math.PI / 2).translate(0, -SLAB + 0.02, 0)), m.white, 0, 0, 0);
  // The deck top, textured.
  const top = mesh(root, cg('hopperDeckTop', () => {
    const geo = new THREE.ShapeGeometry(shapeUp(1)).rotateX(-Math.PI / 2);
    const p = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - XMIN) / DW, (ZMIN + DD - p.getZ(i)) / DD);
    return geo;
  }), m.deck, 0, 0.006, 0, { shadow: false });
  top.receiveShadow = true;
  // An orange tube round the rim.
  mesh(root, cg('hopperRim', () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(outline(1.012, 4).map((p) => v3(p.x, 0, p.y)), true), 160, 0.13, 8, true)), m.orange, 0, -0.03, 0);
  // The orange band under the slab, and the gold belly sloping in under that.
  mesh(root, wallGeo('hopperBand', 0.995, -SLAB + 0.02, 0.985, BAND_Y, 1), m.orange, 0, 0, 0);
  mesh(root, cg('hopperBandUnder', () => new THREE.ShapeGeometry(shapeUp(0.995)).rotateX(Math.PI / 2)), m.orange, 0, -SLAB + 0.02, 0);
  mesh(root, wallGeo('hopperBelly', 0.985, BAND_Y, BELLY_S, BELLY_Y, 14), m.foil, 0, 0, 0);
  mesh(root, cg('hopperBottom', () => new THREE.ShapeGeometry(new THREE.Shape(outline(BELLY_S).map((p) => new THREE.Vector2(p.x, p.y)))).rotateX(Math.PI / 2)), m.trim, 0, BELLY_Y, 0);
  mesh(root, cg('hopperBellyRim', () => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(outline(BELLY_S, 4).map((p) => v3(p.x, 0, p.y)), true), 120, 0.08, 6, true)), m.white, 0, BELLY_Y, 0);
  // A white ring under the belly, a hatch, and blue stars on the bow and sides.
  mesh(root, torusGeo(1.6, 0.12, 32), m.white, 0, BELLY_Y - 0.05, ZC, { rx: Math.PI / 2 });
  mesh(root, cylGeo(1.4, 1.4, 0.12, 28), m.gun, 0, BELLY_Y - 0.05, ZC);
  for (const i of [0, 1, 2]) {
    const [a, b] = edge(i, 0.995);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const out = new THREE.Vector2(b.y - a.y, -(b.x - a.x)).normalize();
    if (out.dot(new THREE.Vector2(mid.x, mid.y - ZC)) < 0) out.negate();
    const g = facing(root, mid.x + out.x * 0.02, -0.66, mid.y + out.y * 0.02, out.x, out.y);
    mesh(g, starGeo(0.24, 0.06), m.blue, 0, 0, 0, { ry: Math.PI / 2, shadow: false });
  }
  // Rails round the back edges: white posts, an orange top tube.
  for (const i of [3, 4, 5]) {
    const [a, b] = edge(i, 0.955);
    const n = Math.max(1, Math.round(a.distanceTo(b) / 1.7));
    for (let k = 0; k <= n; k++) {
      const p = a.clone().lerp(b, k / n);
      mesh(root, cylGeo(0.07, 0.07, 0.9, 8), m.white, p.x, 0.45, p.y);
      mesh(root, cylGeo(0.14, 0.16, 0.12, 10), m.trim, p.x, 0.06, p.y, { shadow: false });
    }
    bar(root, m.orange, v3(a.x, 0.9, a.y), v3(b.x, 0.9, b.y), 0.14);
    bar(root, m.trim, v3(a.x, 0.48, a.y), v3(b.x, 0.48, b.y), 0.08);
  }
  // A low glowing lip round the bow edges instead (nothing in his way).
  for (const i of [0, 1, 2]) {
    const [a, b] = edge(i, 0.975);
    bar(root, m.cyan, v3(a.x, 0.1, a.y), v3(b.x, 0.1, b.y), 0.08, 0.06).castShadow = false;
  }
  // A little control console at the back, on his right, and a locker on his left.
  mesh(root, rboxGeo(1.4, 0.95, 0.9, 0.18), m.white, -2.4, 0.47, -5.4);
  mesh(root, boxGeo(1.42, 0.14, 0.92), m.orange, -2.4, 0.7, -5.4, { shadow: false });
  mesh(root, boxGeo(1.1, 0.5, 0.05), m.cyan, -2.4, 1.05, -4.95, { rx: -0.6, shadow: false });
  mesh(root, rboxGeo(1.25, 0.12, 0.6, 0.04), m.gold, -2.4, 1.0, -5.25, { rx: -0.6 });
  mesh(root, cylGeo(0.05, 0.07, 1.4, 6), m.chrome, -2.95, 1.6, -5.7);
  const tip = dynamic(mesh(root, sphereGeo(0.13, 8), m.red, -2.95, 2.36, -5.7, { shadow: false }));
  anim.blink.push({ m: tip, phase: 0 });
  // Running lights round the side of the slab, chasing forward down both sides.
  const rim = outline(1.008, 10);
  const lights: { p: THREE.Vector2; o: THREE.Vector2 }[] = [];
  let acc = 0;
  for (let i = 1; i < rim.length; i++) {
    acc += rim[i].distanceTo(rim[i - 1]);
    if (acc < 1.1) continue;
    acc = 0;
    const d = rim[(i + 1) % rim.length].clone().sub(rim[i - 1]);
    lights.push({ p: rim[i], o: new THREE.Vector2(d.y, -d.x).normalize() });
  }
  for (const s of [-1, 1]) {
    const row = lights.filter((l) => l.p.x * s > 0.2).sort((p, q) => p.p.y - q.p.y);
    anim.chase.push(row.map((l) => {
      const g = dynamic(facing(root, l.p.x, -0.27, l.p.y, l.o.x * (l.o.dot(new THREE.Vector2(l.p.x, l.p.y - ZC)) < 0 ? -1 : 1), l.o.y * (l.o.dot(new THREE.Vector2(l.p.x, l.p.y - ZC)) < 0 ? -1 : 1)));
      mesh(g, boxGeo(0.06, 0.1, 0.34), m.amber, 0.04, 0, 0, { shadow: false });
      return g;
    }));
  }
}

// ---- Landing legs -------------------------------------------------------------------

const LEG_L = 1.95;

/** A landing leg at a corner: a strut on a hinge, a round foot. `folded` tucks it up against the gold belly. */
function leg(parent: THREE.Object3D, m: Mats, corner: number, folded: boolean, piece = false) {
  const k = CORNERS[corner];
  const hinge = piece ? new THREE.Vector2(0, 0) : sc(k.mid, BELLY_S + 0.02);
  const g = piece ? facing(parent, 0, 0, 0, 1, 0) : facing(parent, hinge.x, BELLY_Y + 0.02, hinge.y, k.dir.x, k.dir.y);
  // The hinge block on the belly.
  mesh(g, rboxGeo(0.6, 0.35, 0.9, 0.1), m.white, -0.15, 0.1, 0);
  mesh(g, cylGeo(0.14, 0.14, 1.0, 10), m.chrome, 0, 0, 0, { rx: Math.PI / 2 });
  const th = folded ? 1.98 : 0.88;
  const lg = new THREE.Group();
  lg.rotation.z = th;
  g.add(lg);
  mesh(lg, cylGeo(0.15, 0.13, LEG_L * 0.62, 10), m.white, 0, -LEG_L * 0.31, 0);
  mesh(lg, cylGeo(0.1, 0.1, LEG_L * 0.5, 10), m.chrome, 0, -LEG_L * 0.72, 0);
  mesh(lg, cylGeo(0.17, 0.17, 0.14, 10), m.orange, 0, -LEG_L * 0.6, 0, { shadow: false });
  mesh(lg, foilBox(), m.foil, 0, -LEG_L * 0.25, 0);
  // The foot: a round pad on a ball joint, kept flat.
  const foot = new THREE.Group();
  foot.position.y = -LEG_L;
  foot.rotation.z = -th + (folded ? 0.35 : 0);
  lg.add(foot);
  mesh(foot, sphereGeo(0.14, 10), m.trim, 0, 0.05, 0);
  mesh(foot, cylGeo(0.42, 0.5, 0.16, 18), m.white, 0, -0.08, 0);
  mesh(foot, cylGeo(0.5, 0.5, 0.05, 18), m.orange, 0, -0.17, 0, { shadow: false });
  if (!folded) {
    // Braces from the belly to the middle of the leg.
    const knee = v3(Math.sin(th) * LEG_L * 0.55, -Math.cos(th) * LEG_L * 0.55, 0);
    for (const s of [-1, 1]) bar(g, m.trim, v3(-0.9, 0.04, s * 0.45), knee, 0.08);
  } else {
    // A little actuator holding it up.
    bar(g, m.trim, v3(-0.7, 0.05, 0), v3(Math.sin(th) * LEG_L * 0.4, -Math.cos(th) * LEG_L * 0.4 + 0.12, 0), 0.1);
  }
  return g;
}

/** Gold foil wrapped round the top of a leg. */
function foilBox() {
  return cg('hopperLegFoil', () => new THREE.CylinderGeometry(0.2, 0.18, 0.5, 10));
}

// ---- Part 1: hover pads ------------------------------------------------------------

/** A hover pad: a white dome housing on a strut, a glowing disc underneath, light pouring down and rings of downwash. Disc at y = 0. */
function hoverPad(parent: THREE.Object3D, m: Mats, anim: Anim, x: number, y: number, z: number, groundY: number | null, phase: number) {
  anim.pads = true;
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  mesh(g, cg('hopperPadShell', () => new THREE.SphereGeometry(0.95, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.55, 1)), m.white, 0, 0.12, 0);
  mesh(g, cylGeo(0.98, 0.98, 0.16, 24), m.orange, 0, 0.12, 0);
  mesh(g, cylGeo(0.9, 0.82, 0.16, 24), m.gun, 0, -0.02, 0);
  mesh(g, cylGeo(0.7, 0.7, 0.04, 24), m.pad, 0, -0.1, 0, { shadow: false });
  mesh(g, torusGeo(0.78, 0.05, 24), m.cyan, 0, -0.1, 0, { rx: Math.PI / 2, shadow: false });
  mesh(g, cylGeo(0.22, 0.3, 0.7, 10), m.trim, 0, 0.75, 0);
  mesh(g, cylGeo(0.32, 0.32, 0.1, 10), m.gold, 0, 0.55, 0, { shadow: false });
  const flare = glowSprite(0xbfe8ff, 2.2, 0.9);
  flare.position.y = -0.3;
  g.add(flare);
  anim.pulse.push({ o: flare, base: 2.2, speed: 5, phase });
  // Light pouring down.
  const drop = groundY === null ? 1.0 : Math.max(0.6, y - 0.1 - groundY);
  const beam = new THREE.Mesh(cg(`hopperPadBeam${drop}`, () => new THREE.CylinderGeometry(0.72, 1.25, drop, 20, 1, true).translate(0, -drop / 2, 0)), m.beamDown);
  beam.position.y = -0.1;
  beam.renderOrder = 2;
  g.add(dynamic(beam));
  // Downwash rings: three, sinking and spreading.
  for (let k = 0; k < 3; k++) {
    const mat = m.ring.clone();
    mat.userData.disposable = true;
    const r = new THREE.Mesh(cg('hopperRing', () => new THREE.RingGeometry(0.72, 0.86, 36).rotateX(-Math.PI / 2)), mat);
    r.renderOrder = 2;
    g.add(dynamic(r));
    anim.rings.push({ o: r, phase: phase + k / 3, y0: -0.15, y1: -drop + 0.05 });
  }
  if (groundY !== null) {
    // A soft pool of light on the ground under it.
    const pool = new THREE.Mesh(cg('hopperPool', () => new THREE.PlaneGeometry(3.6, 3.6).rotateX(-Math.PI / 2)), m.pool);
    pool.position.y = groundY - y + 0.04;
    pool.renderOrder = 2;
    g.add(dynamic(pool));
    anim.pulse.push({ o: pool, base: 1, speed: 4, phase });
  }
  return g;
}

/** Part 1: six hover pads under the rim, at the middle of each edge, and sparkles drifting down off them. */
function hoverPads(root: THREE.Object3D, m: Mats, anim: Anim) {
  const at: THREE.Vector3[] = [];
  for (let i = 0; i < 6; i++) {
    const [a, b] = edge(i, 0.84);
    const p = a.clone().add(b).multiplyScalar(0.5);
    at.push(v3(p.x, -1.95, p.y));
    hoverPad(root, m, anim, p.x, -1.95, p.y, GROUND, i * 0.37);
  }
  particles(root, anim, 70, moteMat(0xbfe8ff, 0.16), (p, v) => {
    const q = at[Math.floor(Math.random() * at.length)];
    const a = Math.random() * Math.PI * 2;
    p.set(q.x + Math.cos(a) * 0.6, q.y - 0.15, q.z + Math.sin(a) * 0.6);
    v.set(Math.cos(a) * (0.6 + Math.random()), -0.8 - Math.random() * 0.8, Math.sin(a) * (0.6 + Math.random()));
  }, 1.2);
}

// ---- Part 2: jump jets -------------------------------------------------------------

/** A flame: three nested cones (orange outside, white in the middle) and glows, pointing down -Y from y = 0. */
function flame(parent: THREE.Object3D, anim: Anim, r: number, len: number, phase: number) {
  const plume = dynamic(new THREE.Group());
  parent.add(plume);
  const pm = (color: number, boost: number, opacity: number) => {
    const mat = new THREE.MeshBasicMaterial({
      map: plumeTexture(), color: new THREE.Color(color).multiplyScalar(boost), transparent: true, opacity,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    });
    mat.userData.disposable = true;
    return mat;
  };
  const cone = (rr: number, l: number) => cg(`hopperFlame${rr},${l}`, () => new THREE.ConeGeometry(rr, l, 20, 1, true).rotateX(Math.PI).translate(0, -l / 2, 0));
  const layers: [number, number, number, number, number][] = [
    [r * 1.05, len, 0xff6a1a, 1.0, 0.5],
    [r * 0.75, len * 0.72, 0xffb347, 1.1, 0.55],
    [r * 0.42, len * 0.45, 0xfff6d8, 1.3, 0.8],
  ];
  for (const [rr, l, c, b, o] of layers) {
    const f = new THREE.Mesh(cone(rr, l), pm(c, b, o));
    f.renderOrder = 2;
    plume.add(f);
  }
  for (let k = 1; k <= 3; k++) {
    const d = glowSprite(0xffe0b0, r * (1.2 - k * 0.22), 1.1 - k * 0.2);
    d.position.y = -len * 0.17 * k;
    plume.add(d);
  }
  const flare = glowSprite(0xff9a4a, r * 4, 1.0);
  flare.position.y = -0.2;
  parent.add(dynamic(flare));
  anim.jets.push({ o: plume, flare, base: r * 4, phase });
  return plume;
}

/** A jump jet: a white pod with an orange band and gold cap, and a big nozzle tipped out and down. Local +X is outward; the pod sits at y = 0. */
function jumpJet(parent: THREE.Object3D, m: Mats, anim: Anim, x: number, z: number, dx: number, dz: number, y = 0) {
  const g = facing(parent, x, y, z, dx, dz);
  // A bracket back onto the deck.
  mesh(g, rboxGeo(1.4, 0.4, 1.0, 0.12), m.trim, -0.6, 0.05, 0);
  mesh(g, cylGeo(0.62, 0.68, 1.3, 20), m.white, 0, 0.45, 0);
  mesh(g, cylGeo(0.7, 0.7, 0.24, 20), m.orange, 0, 0.55, 0, { shadow: false });
  mesh(g, cg('hopperJetCap', () => new THREE.SphereGeometry(0.62, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2)), m.gold, 0, 1.1, 0);
  mesh(g, cylGeo(0.12, 0.12, 0.3, 8), m.trim, 0, 1.7, 0);
  const tip = dynamic(mesh(g, sphereGeo(0.12, 8), m.amber, 0, 1.88, 0, { shadow: false }));
  anim.blink.push({ m: tip, phase: x + z });
  for (let k = 0; k < 3; k++) mesh(g, boxGeo(0.04, 0.5, 0.2), m.dark, 0.66, 0.35, -0.3 + k * 0.3, { shadow: false });
  // The nozzle, tipped out.
  const nz = new THREE.Group();
  nz.position.set(0.1, -0.2, 0);
  nz.rotation.z = 0.45;
  g.add(nz);
  mesh(nz, cylGeo(0.45, 0.55, 0.4, 20), m.gun, 0, 0, 0);
  mesh(nz, cylGeo(0.58, 0.58, 0.1, 20), m.gold, 0, -0.15, 0, { shadow: false });
  const R = 0.55;
  const bell = cg('hopperBell', () => {
    const pts: THREE.Vector2[] = [];
    for (let k = 0; k <= 8; k++) {
      const t = k / 8;
      pts.push(new THREE.Vector2(R * (0.7 + 0.55 * t * t), -t * 0.9));
    }
    return new THREE.LatheGeometry(pts, 22);
  });
  mesh(nz, bell, m.dark, 0, -0.2, 0);
  mesh(nz, cg('hopperBellIn', () => new THREE.LatheGeometry(
    Array.from({ length: 9 }, (_, k) => new THREE.Vector2(R * (0.7 + 0.55 * (k / 8) ** 2) - 0.05, -(k / 8) * 0.9)), 22).scale(-1, 1, 1)), m.nozzle, 0, -0.2, 0, { shadow: false });
  mesh(nz, torusGeo(R * 1.26, 0.06, 24), m.orange, 0, -1.1, 0, { rx: Math.PI / 2, shadow: false });
  const f = new THREE.Group();
  f.position.y = -0.9;
  nz.add(f);
  flame(f, anim, 0.62, 2.0, 0);
  return g;
}

/** Part 2: a jump jet at each of the four corners. */
function jumpJets(root: THREE.Object3D, m: Mats, anim: Anim) {
  for (const i of DIAG) {
    const k = CORNERS[i];
    const p = k.mid.clone().addScaledVector(k.dir, 0.25);
    jumpJet(root, m, anim, p.x, p.y, k.dir.x, k.dir.y);
  }
  // Embers off the flames.
  const tips = DIAG.map((i) => {
    const k = CORNERS[i];
    const p = k.mid.clone().addScaledVector(k.dir, 0.25 + 0.7);
    return { p, d: k.dir };
  });
  particles(root, anim, 50, moteMat(0xffa24a, 0.18), (p, v) => {
    const q = tips[Math.floor(Math.random() * tips.length)];
    p.set(q.p.x, -1.4, q.p.y);
    v.set(q.d.x * (1 + Math.random() * 1.5) + (Math.random() - 0.5), -2 - Math.random() * 2, q.d.y * (1 + Math.random() * 1.5) + (Math.random() - 0.5));
  }, 0.6);
}

// ---- Part 3: planet scanner --------------------------------------------------------

/** The holographic planet: a see-through glowing globe with scan lines, hoops, an orbit ring and a little moon. Turns slowly. */
function holoPlanet(parent: THREE.Object3D, anim: Anim, r: number) {
  const g = dynamic(new THREE.Group());
  parent.add(g);
  const add = <M extends THREE.Material>(mat: M) => {
    mat.userData.disposable = true;
    anim.holo.push(mat);
    return mat;
  };
  const planet = new THREE.Mesh(cg(`hopperPlanet${r}`, () => new THREE.SphereGeometry(r, 32, 20)), add(new THREE.MeshBasicMaterial({
    map: planetTexture(), color: new THREE.Color(0xbfeaff).multiplyScalar(1.25), transparent: true, opacity: 0.85, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  })));
  planet.renderOrder = 3;
  g.add(planet);
  const scanTex = scanTexture();
  anim.scroll.push(scanTex);
  const lines = new THREE.Mesh(cg(`hopperScanGlobe${r}`, () => new THREE.SphereGeometry(r * 1.04, 32, 20)), add(new THREE.MeshBasicMaterial({
    map: scanTex, color: new THREE.Color(0x4cf0ff).multiplyScalar(1.3), transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  })));
  lines.renderOrder = 3;
  g.add(lines);
  const hoopMat = add(new THREE.MeshBasicMaterial({
    color: new THREE.Color(0x4cf0ff).multiplyScalar(1.4), transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  }));
  for (const [rx, ry] of [[Math.PI / 2, 0], [0, 0], [0, Math.PI / 2]]) {
    const h = new THREE.Mesh(cg(`hopperHoop${r}`, () => new THREE.TorusGeometry(r * 1.12, r * 0.015, 6, 48)), hoopMat);
    h.rotation.set(rx, ry, 0);
    h.renderOrder = 3;
    g.add(h);
  }
  // An orbit ring, tipped, with a little moon going round on it.
  const orbit = dynamic(new THREE.Group());
  orbit.rotation.set(0.45, 0, 0.25);
  parent.add(orbit);
  const ringMat = add(new THREE.MeshBasicMaterial({
    color: new THREE.Color(0xffd27a).multiplyScalar(1.5), transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  }));
  const ring = new THREE.Mesh(cg(`hopperOrbit${r}`, () => new THREE.TorusGeometry(r * 1.7, r * 0.02, 6, 64).rotateX(Math.PI / 2)), ringMat);
  ring.renderOrder = 3;
  orbit.add(ring);
  const moonArm = dynamic(new THREE.Group());
  orbit.add(moonArm);
  const moon = glowSprite(0xfff3a0, r * 0.5, 2);
  moon.position.x = r * 1.7;
  moonArm.add(moon);
  anim.spin.push({ o: moonArm, speed: 1.4, axis: 'y' });
  g.rotation.z = 0.35;
  anim.spin.push({ o: planet, speed: 0.6, axis: 'y' });
  return g;
}

/** The scanner mast: a base, a white mast with orange bands, a dish turning on top, and the holographic planet on an arm in a beam of light. Base at y = 0. */
function scannerMast(parent: THREE.Object3D, m: Mats, anim: Anim, x: number, y: number, z: number, armSide = -1) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  const H = 3.4;
  mesh(g, cylGeo(0.85, 1.05, 0.4, 18), m.trim, 0, 0.2, 0);
  mesh(g, cylGeo(0.9, 0.9, 0.08, 18), m.orange, 0, 0.42, 0, { shadow: false });
  mesh(g, cylGeo(0.2, 0.3, H, 12), m.white, 0, H / 2 + 0.4, 0);
  for (const yy of [1.2, 2.3, 3.3]) mesh(g, cylGeo(0.3, 0.3, 0.14, 12), yy === 2.3 ? m.gold : m.orange, 0, yy, 0, { shadow: false });
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 0.4;
    bar(g, m.trim, v3(Math.cos(a) * 0.85, 0.4, Math.sin(a) * 0.85), v3(Math.cos(a) * 0.22, 1.6, Math.sin(a) * 0.22), 0.08);
  }
  // The dish on top, turning and nodding.
  const turn = dynamic(new THREE.Group());
  turn.position.y = H + 0.4;
  g.add(turn);
  mesh(turn, rboxGeo(0.7, 0.5, 0.7, 0.14), m.white, 0, 0.2, 0);
  for (const s of [-1, 1]) mesh(turn, rboxGeo(0.12, 0.8, 0.4, 0.05), m.orange, s * 0.42, 0.5, 0);
  const dish = new THREE.Group();
  dish.position.set(0, 0.7, 0.2);
  dish.rotation.x = 0.9;
  turn.add(dish);
  const R = 1.25;
  mesh(dish, cg('hopperDish', () => new THREE.LatheGeometry(
    Array.from({ length: 9 }, (_, k) => new THREE.Vector2(Math.max(0.001, (k / 8) * R), ((k / 8) ** 2) * 0.45)), 28)), m.dish, 0, 0, 0);
  mesh(dish, torusGeo(R, 0.06, 28), m.orange, 0, 0.45, 0, { rx: Math.PI / 2, shadow: false });
  mesh(dish, torusGeo(R * 0.55, 0.03, 24), m.gold, 0, 0.15, 0, { rx: Math.PI / 2, shadow: false });
  mesh(dish, cylGeo(0.26, 0.36, 0.26, 12), m.gun, 0, -0.08, 0);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    bar(dish, m.trim, v3(Math.cos(a) * R * 0.85, 0.36, Math.sin(a) * R * 0.85), v3(0, 1.0, 0), 0.05);
  }
  mesh(dish, sphereGeo(0.13, 10), m.cyan, 0, 1.02, 0, { shadow: false });
  const top = dynamic(mesh(turn, sphereGeo(0.1, 8), m.red, 0, 0.52, -0.35, { shadow: false }));
  anim.blink.push({ m: top, phase: 2 });
  anim.spin.push({ o: turn, speed: 1.1, axis: 'y' });
  // The arm out to the side with a projector, a beam of light, and the planet floating in it.
  const ax = armSide * 1.25;
  bar(g, m.white, v3(0, 2.3, 0), v3(ax, 2.0, 0), 0.18);
  mesh(g, cylGeo(0.3, 0.38, 0.3, 14), m.white, ax, 1.95, 0);
  mesh(g, cylGeo(0.25, 0.25, 0.05, 14), m.cyan, ax, 2.12, 0, { shadow: false });
  const beam = new THREE.Mesh(cg('hopperHoloBeam', () => new THREE.CylinderGeometry(0.75, 0.2, 1.1, 16, 1, true)), m.holoBeam);
  beam.position.set(ax, 2.7, 0);
  beam.renderOrder = 2;
  g.add(dynamic(beam));
  const planet = new THREE.Group();
  planet.position.set(ax, 3.4, 0);
  g.add(dynamic(planet));
  holoPlanet(planet, anim, 0.5);
  const halo = glowSprite(0x4cf0ff, 2.0, 0.45);
  halo.position.set(ax, 3.4, 0);
  g.add(halo);
  anim.pulse.push({ o: halo, base: 2.0, speed: 2.5, phase: 1 });
  return g;
}

// ---- Turrets ------------------------------------------------------------------------

/** A turret in ASTRO's colours: a white head with a gold visor, twin barrels along +Z glowing blue at the tips, muzzle at the tips. */
function turret(parent: THREE.Object3D, m: Mats, x: number, y: number, z: number, s = 1): Turret {
  const root = new THREE.Group();
  root.position.set(x, y, z);
  root.scale.setScalar(s);
  parent.add(root);
  mesh(root, cylGeo(0.95, 1.15, 0.45, 18), m.trim, 0, 0.22, 0);
  mesh(root, cylGeo(1.0, 1.0, 0.12, 18), m.orange, 0, 0.46, 0, { shadow: false });
  mesh(root, cylGeo(0.45, 0.6, 1.2, 14), m.white, 0, 1.05, 0);
  mesh(root, cylGeo(0.62, 0.62, 0.16, 14), m.gold, 0, 1.6, 0, { shadow: false });
  const head = dynamic(new THREE.Group());
  head.position.y = 2.05;
  root.add(head);
  mesh(head, rboxGeo(1.35, 0.85, 1.5, 0.32), m.white, 0, 0, 0);
  mesh(head, rboxGeo(1.4, 0.2, 1.1, 0.06), m.orange, 0, -0.18, -0.15, { shadow: false });
  // A gold visor on the front, like ASTRO's.
  mesh(head, rboxGeo(1.0, 0.36, 0.2, 0.09), m.gold, 0, 0.16, 0.7);
  mesh(head, sphereGeo(0.11, 8), m.blue, 0.5, 0.36, 0.5);
  for (const bx of [-0.36, 0.36]) {
    mesh(head, cylGeo(0.2, 0.2, 0.5, 12), m.white, bx, -0.12, 0.85, { rx: Math.PI / 2 });
    mesh(head, cylGeo(0.1, 0.13, 1.7, 10), m.trim, bx, -0.12, 1.55, { rx: Math.PI / 2 });
    for (const zz of [1.35, 1.65]) mesh(head, cylGeo(0.15, 0.15, 0.08, 10), m.coil, bx, -0.12, zz, { rx: Math.PI / 2, shadow: false });
    mesh(head, cylGeo(0.15, 0.15, 0.18, 10), m.blue, bx, -0.12, 2.3, { rx: Math.PI / 2 });
    mesh(head, sphereGeo(0.12, 10), m.cyan, bx, -0.12, 2.42, { shadow: false });
  }
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, -0.12, 2.5);
  head.add(muzzle);
  return { root, head, muzzle };
}

// ---- Part 4: shield bubble ---------------------------------------------------------

/** The shield: faint at the middle (where he looks through it), a glowing rim at the edges, hex lines with a shimmer running up. */
function shieldMat(anim: Anim) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, color: { value: new THREE.Color(0x6fd8ff) } },
    vertexShader: /* glsl */ `
      varying vec3 vN;
      varying vec3 vV;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vV = -mv.xyz;
        vN = normalMatrix * normal;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float time;
      uniform vec3 color;
      varying vec3 vN;
      varying vec3 vV;
      varying vec2 vUv;
      float hexD(vec2 p) { p = abs(p); return max(dot(p, normalize(vec2(1.0, 1.732))), p.x); }
      void main() {
        float d = dot(normalize(vN), normalize(vV));
        // From inside (where he stands) it is much fainter than from outside.
        float inside = d < 0.0 ? 0.0 : 1.0;
        float f = 1.0 - abs(d);
        float fres = pow(f, 3.0);
        vec2 p = vUv * vec2(26.0, 9.0);
        vec2 r = vec2(1.0, 1.732);
        vec2 h = r * 0.5;
        vec2 a = mod(p, r) - h;
        vec2 b = mod(p - h, r) - h;
        vec2 gv = dot(a, a) < dot(b, b) ? a : b;
        float line = smoothstep(0.41, 0.49, hexD(gv));
        float band = pow(0.5 + 0.5 * sin(vUv.y * 12.0 - time * 2.4 + vUv.x * 4.0), 8.0);
        float sparkle = pow(0.5 + 0.5 * sin(time * 3.0 + floor(p.x) * 7.1 + floor(p.y) * 3.3), 20.0);
        float edge = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x) * smoothstep(1.0, 0.8, vUv.y);
        float base = 1.0 + 1.2 * smoothstep(0.1, 0.0, vUv.y);
        // Looked at face-on (in a mission the camera is outside the dome, looking through it at the
        // way ahead) it is nearly clear; the hex lines and glow gather at the rim where it curves away.
        float outer = fres * 0.22 + line * (0.004 + band * 0.03 + fres * 0.16 + sparkle * 0.03) + band * 0.004;
        float inner = line * (0.002 + band * 0.016 + sparkle * 0.03) + fres * 0.01;
        float alpha = mix(inner, outer, inside) * edge * base;
        gl_FragColor = vec4(color * 1.6, clamp(alpha, 0.0, 1.0));
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  mat.userData.disposable = true;
  anim.shaders.push(mat);
  return mat;
}

const SH_R = 7.5;
const SH_Y = -0.4;
const SH_Z = -0.9;
const SH_ARC = 1.3;

/** The emitter ring round the bow (an orange hoop with glowing emitters) and the dome rising off it. */
function shieldBubble(parent: THREE.Object3D, m: Mats, anim: Anim, R = SH_R, cy = SH_Y, cz = SH_Z, brackets = true) {
  const g = new THREE.Group();
  g.position.set(0, cy, cz);
  parent.add(g);
  // The hoop, a torus arc round the front.
  mesh(g, cg(`hopperEmitRing${R}`, () => new THREE.TorusGeometry(R, 0.16, 10, 64, SH_ARC * 2).rotateZ(-SH_ARC).rotateX(Math.PI / 2).rotateY(-Math.PI / 2)), m.white, 0, 0, 0);
  mesh(g, cg(`hopperEmitGlow${R}`, () => new THREE.TorusGeometry(R, 0.06, 6, 64, SH_ARC * 2).rotateZ(-SH_ARC).rotateX(Math.PI / 2).rotateY(-Math.PI / 2)), m.cyan, 0, 0.16, 0, { shadow: false });
  // Emitters along it.
  for (let k = 0; k <= 6; k++) {
    const a = -SH_ARC + (k / 6) * SH_ARC * 2;
    const x = Math.sin(a) * R;
    const z = Math.cos(a) * R;
    const e = facing(g, x, 0, z, Math.sin(a), Math.cos(a));
    mesh(e, rboxGeo(0.5, 0.5, 0.6, 0.12), m.orange, 0, 0, 0);
    mesh(e, cylGeo(0.16, 0.2, 0.3, 10), m.white, 0, 0.35, 0);
    const lamp = dynamic(mesh(e, sphereGeo(0.15, 10), m.cyan, 0, 0.55, 0, { shadow: false }));
    anim.pulse.push({ o: lamp, base: 1, speed: 4, phase: k * 0.8 });
    if (brackets) {
      // A strut back in under the deck.
      bar(e, m.trim, v3(-0.2, -0.1, 0), v3(-1.6, -0.25, 0), 0.16);
    }
  }
  // The dome: a slice of a sphere round the front, hex lines and a glowing rim.
  const dome = new THREE.Mesh(cg(`hopperDome${R}`, () => new THREE.SphereGeometry(R, 56, 24, Math.PI / 2 - SH_ARC, SH_ARC * 2, 0.5, Math.PI / 2 - 0.5)), shieldMat(anim));
  dome.renderOrder = 4;
  dome.position.y = 0.1;
  g.add(dynamic(dome));
  return g;
}

/** Part 4: the shield bubble round the bow, and a turret each side of him at the front. */
function shieldAndTurrets(root: THREE.Object3D, m: Mats, anim: Anim): Turret[] {
  shieldBubble(root, m, anim);
  return [-1, 1].map((s) => {
    mesh(root, cylGeo(0.95, 1.05, 0.16, 18), m.trim, s * 3.4, 0.08, 2.9);
    return turret(root, m, s * 3.4, 0.12, 2.9, 0.7);
  });
}

// ---- Part 5: twin star cannons -----------------------------------------------------

/** A star cannon on its arm: a white breech, a long barrel with orange rings and blue coils, a star glowing at the muzzle. Barrel along +Z. */
function starCannon(parent: THREE.Object3D, m: Mats, anim: Anim, x: number, y: number, z: number, side: number, arm = true) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  if (arm) {
    // The arm reaching out from the deck's side.
    bar(g, m.white, v3(-side * 2.1, -0.55, 0), v3(-side * 0.3, -0.1, 0), 0.6, 0.45);
    bar(g, m.orange, v3(-side * 2.1, -0.28, 0), v3(-side * 0.3, 0.17, 0), 0.62, 0.08);
    mesh(g, rboxGeo(1.0, 0.8, 1.2, 0.2), m.trim, 0, -0.2, 0);
  }
  mesh(g, cylGeo(0.62, 0.62, 0.9, 18), m.gold, 0, 0.35, 0, { rz: Math.PI / 2 });
  // The breech.
  mesh(g, rboxGeo(1.25, 1.15, 2.4, 0.4), m.white, 0, 0.4, -0.3);
  mesh(g, rboxGeo(1.3, 0.24, 2.0, 0.08), m.orange, 0, 0.62, -0.3, { shadow: false });
  mesh(g, starGeo(0.3, 0.06), m.blue, side * 0.64, 0.25, -0.4, { ry: Math.PI / 2, shadow: false });
  mesh(g, cylGeo(0.48, 0.48, 0.3, 16), m.gun, 0, 0.4, -1.55, { rx: Math.PI / 2 });
  mesh(g, cylGeo(0.3, 0.3, 0.08, 16), m.red, 0, 0.4, -1.72, { rx: Math.PI / 2, shadow: false });
  // The barrel.
  const L = 4.4;
  mesh(g, cylGeo(0.44, 0.5, 0.6, 18), m.gun, 0, 0.4, 1.1, { rx: Math.PI / 2 });
  mesh(g, cylGeo(0.26, 0.32, L, 16), m.white, 0, 0.4, 1.0 + L / 2, { rx: Math.PI / 2 });
  for (let k = 0; k < 4; k++) mesh(g, cylGeo(0.38, 0.38, 0.12, 16), k % 2 ? m.orange : m.coil, 0, 0.4, 1.9 + k * 0.6, { rx: Math.PI / 2, shadow: false });
  // The muzzle: a flared gold crown with a glowing star in it.
  mesh(g, cylGeo(0.5, 0.34, 0.55, 18), m.gold, 0, 0.4, 1.0 + L + 0.15, { rx: Math.PI / 2 });
  mesh(g, cylGeo(0.36, 0.36, 0.05, 18), m.star, 0, 0.4, 1.0 + L + 0.43, { rx: Math.PI / 2, shadow: false });
  const star = dynamic(new THREE.Group());
  star.position.set(0, 0.4, 1.0 + L + 0.5);
  g.add(star);
  mesh(star, starGeo(0.34, 0.04), m.star, 0, 0, 0, { shadow: false });
  anim.spin.push({ o: star, speed: 1.5 * side, axis: 'z' });
  const glowAt = glowSprite(0xfff0a0, 1.6, 1.0);
  glowAt.position.set(0, 0.4, 1.0 + L + 0.6);
  g.add(glowAt);
  anim.pulse.push({ o: glowAt, base: 1.6, speed: 3.2, phase: side });
  return g;
}

/** Part 5: a star cannon on an arm out of each side, and two more turrets on the back half. */
function cannonsAndTurrets(root: THREE.Object3D, m: Mats, anim: Anim): Turret[] {
  for (const s of [-1, 1]) starCannon(root, m, anim, s * 8.0, -0.1, 0.1, s);
  return [-1, 1].map((s) => {
    mesh(root, cylGeo(0.95, 1.05, 0.16, 18), m.trim, s * 4.3, 0.08, -3.0);
    return turret(root, m, s * 4.3, 0.12, -3.0, 0.7);
  });
}

// ---- The craft ----------------------------------------------------------------------

/** The hop: every few seconds the jump jets fire hard for a moment (0 .. 1). */
function hop(t: number) {
  const k = (t % 3.4) / 3.4;
  return k < 0.2 ? Math.sin((k / 0.2) * Math.PI) ** 2 : 0;
}

function animate(anim: Anim, m: Mats, dt: number, t: number) {
  for (const s of anim.spin) s.o.rotation[s.axis] += s.speed * dt;
  for (const b of anim.blink) b.m.visible = Math.sin(t * 4 + b.phase) > -0.2;
  for (const p of anim.pulse) p.o.scale.setScalar(p.base * (1 + Math.sin(t * p.speed + p.phase) * 0.15));
  for (const r of anim.rings) {
    const k = (t * 0.9 + r.phase) % 1;
    r.o.position.y = r.y0 + (r.y1 - r.y0) * k;
    r.o.scale.setScalar(1 + k * 1.3);
    (r.o.material as THREE.MeshBasicMaterial).opacity = (1 - k) * Math.min(1, k * 5) * 0.6;
  }
  const h = hop(t);
  for (const j of anim.jets) {
    const f = 0.45 + h * 1.4 + Math.sin(t * 27 + j.phase) * 0.04 + Math.random() * 0.1;
    const w = 0.8 + h * 0.35 + Math.random() * 0.08;
    j.o.scale.set(w, f, w);
    j.flare.scale.setScalar(j.base * (0.5 + h * 1.1 + Math.random() * 0.08));
  }
  for (const row of anim.chase) {
    const n = row.length;
    const head = (t * 7) % (n + 3);
    row.forEach((l, i) => (l.visible = head - i >= 0 && head - i < 2.5));
  }
  for (const p of anim.particles) p(dt, t);
  const flick = 0.85 + Math.sin(t * 11) * 0.08 + Math.sin(t * 37) * 0.05;
  for (const hm of anim.holo) hm.opacity = ((hm.userData.base as number | undefined) ?? (hm.userData.base = hm.opacity)) * flick;
  for (const tx of anim.scroll) tx.offset.y = -t * 0.3;
  for (const s of anim.shaders) s.uniforms.time.value = t;
  if (anim.pads) m.pad.color.setRGB(0.8, 0.93, 1).multiplyScalar(2.3 + Math.sin(t * 5) * 0.4);
  m.coil.color.setRGB(0.44, 0.85, 1).multiplyScalar(2.0 + Math.sin(t * 7) * 0.7);
  m.star.color.setRGB(1, 0.95, 0.63).multiplyScalar(2.6 + Math.sin(t * 3.2) * 0.5);
}

/** ASTRO's planet hopper. `parts`: how many of its parts he has built (0 to 5). */
export function build(parts: number): Dropship & { turrets: Turret[] } {
  const n = Math.max(0, Math.min(5, Math.floor(parts)));
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const m = makeMats();
  const anim = newAnim();
  const turrets: Turret[] = [];
  hull(body, m, anim);
  // The landing legs: standing on them with nothing built, folded up once it hovers.
  for (const i of DIAG) leg(body, m, i, n >= 1);
  if (n >= 1) hoverPads(body, m, anim);
  if (n >= 2) jumpJets(body, m, anim);
  if (n >= 3) scannerMast(body, m, anim, 2.7, 0, -5.0);
  if (n >= 4) turrets.push(...shieldAndTurrets(body, m, anim));
  if (n >= 5) turrets.push(...cannonsAndTurrets(body, m, anim));
  mergeStatic(body);
  const hovering = n >= 1;
  return {
    root,
    turrets,
    update(dt: number, t: number) {
      animate(anim, m, dt, t);
      if (!hovering) return;
      // Hovering: a gentle bob and sway (small, he's standing on it), and a little lift when the jets fire.
      const h = n >= 2 ? hop(t) : 0;
      body.position.y = Math.sin(t * 1.6) * 0.06 + h * 0.12;
      body.rotation.z = Math.sin(t * 1.1) * 0.012;
      body.rotation.x = Math.sin(t * 1.3 + 1) * 0.009;
    },
  };
}

/** One part on its own, for the bay's turntable (0 hover pads … 4 star cannons), about 6 units across on y = 0. */
export function partModel(part: number): THREE.Group {
  const p = Math.max(0, Math.min(4, Math.floor(part)));
  const m = makeMats();
  const anim = newAnim();
  const inner = new THREE.Group();
  if (p === 0) {
    // A little hexagon of deck on two landing legs, a hover pad glowing under it.
    mesh(inner, cylGeo(2.0, 2.0, 0.35, 6), m.white, 0, 2.0, 0, { ry: Math.PI / 6 });
    mesh(inner, cylGeo(2.04, 2.04, 0.16, 6), m.orange, 0, 1.76, 0, { ry: Math.PI / 6 });
    mesh(inner, cg('hopperMiniFoil', () => {
      const c = new THREE.CylinderGeometry(1.98, 1.45, 0.5, 6, 1, true);
      const uv = c.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 6);
      return c;
    }), m.foil, 0, 1.43, 0, { ry: Math.PI / 6 });
    mesh(inner, cylGeo(1.45, 1.45, 0.04, 6), m.trim, 0, 1.18, 0, { ry: Math.PI / 6 });
    mesh(inner, starGeo(0.35, 0.05), m.blue, 0, 2.18, 0, { rx: -Math.PI / 2, shadow: false });
    hoverPad(inner, m, anim, 0, 0.95, 0, null, 0);
    for (const s of [-1, 1]) {
      const l = leg(inner, m, 1, false, true);
      l.position.set(s * 1.35, 1.2, 0);
      l.rotation.y = s > 0 ? 0 : Math.PI;
    }
  } else if (p === 1) {
    // One jump jet laid on a cradle, its nozzle pointing out sideways (the flame roars out flat).
    const g = new THREE.Group();
    g.rotation.z = 1.12;
    inner.add(g);
    jumpJet(g, m, anim, 0, 0, 1, 0);
    mesh(inner, rboxGeo(2.6, 0.5, 1.8, 0.15), m.white, -0.6, -1.0, 0);
    mesh(inner, rboxGeo(2.62, 0.14, 1.82, 0.05), m.orange, -0.6, -0.8, 0);
    for (const z of [-0.55, 0.55]) mesh(inner, rboxGeo(0.3, 0.9, 0.25, 0.08), m.trim, -0.4, -0.5, z);
  } else if (p === 2) {
    scannerMast(inner, m, anim, 0.5, 0, 0);
  } else if (p === 3) {
    // A piece of the emitter ring with its dome, and a turret.
    shieldBubble(inner, m, anim, 3.2, 0.55, -1.6, false);
    turret(inner, m, 0, 0.2, -0.2, 0.75);
    mesh(inner, rboxGeo(5.4, 0.3, 3.6, 0.1), m.white, 0, 0.05, 0.1);
  } else {
    starCannon(inner, m, anim, 1.1, 0.7, -1.6, 1, false);
    mesh(inner, rboxGeo(1.4, 0.7, 1.6, 0.15), m.trim, 1.1, 0.35, -1.6);
    turret(inner, m, -1.6, 0, -0.6, 0.75);
    mesh(inner, rboxGeo(5.6, 0.3, 4.4, 0.1), m.white, -0.2, -0.15, 0.2);
  }
  mergeStatic(inner);
  // Sized by the solid parts (not the glows and flames).
  inner.updateMatrixWorld(true);
  const box = new THREE.Box3();
  inner.traverse((o) => {
    const mm = o as THREE.Mesh;
    if (!mm.isMesh || (mm.material as THREE.Material).transparent) return;
    box.expandByObject(mm, false);
  });
  const size = box.getSize(new THREE.Vector3());
  const k = 6 / Math.max(size.x, size.z, size.y * 1.3);
  const g = new THREE.Group();
  inner.scale.setScalar(k);
  inner.position.set(-((box.min.x + box.max.x) / 2) * k, -box.min.y * k, -((box.min.z + box.max.z) / 2) * k);
  g.add(inner);
  // The showroom has no update hook, so keep things moving here.
  let last = performance.now();
  const first = inner.children.find((c) => (c as THREE.Mesh).isMesh) as THREE.Mesh | undefined;
  if (first) {
    first.onBeforeRender = () => {
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      animate(anim, m, dt, now / 1000);
    };
  }
  return g;
}
