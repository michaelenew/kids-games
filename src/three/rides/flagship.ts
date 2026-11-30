import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTex } from '../city';
import type { Dropship } from '../dropship';
import { cylGeo, glow, glowSprite, mesh, rboxGeo, sphereGeo, torusGeo } from '../kit';
import type { Turret } from '../moon';

/**
 * THE FLAGSHIP: the last and greatest ship of all, built by every robot
 * together, for the flight to the black hole at the centre of the galaxy.
 * The railed deck he stands on is only the forward command deck of a vast
 * white-and-gunmetal ship that spreads out beside and behind him, nine
 * stripes in the team's colours (BOLT to NOVA) running down its length,
 * gold trim everywhere. Each part they build bolts on more:
 *
 *   1. Main hull: the great hull with its nine colour stripes, rows of warm portholes, and a tall command tower at the stern.
 *   2. Gravity engines: a bank of five big engines at the stern, deep orange-gold, with slow counter-rotating gravity rings.
 *   3. Hangar deck: open hangar bays down both sides, glowing inside, chasing landing lights, little craft parked; two turrets.
 *   4. Shield ring: a great ring round the ship amidships, pulsing emitters, a faint shimmering shield round everything; two turrets.
 *   5. Star lance: an enormous spinal cannon slung under the bow, a white-gold core, spiralling coils, a flare at the tip; two turrets.
 *
 * Rig space: the robot's feet at the origin on the deck (y = 0), +Z forward,
 * +X to his left. Nothing tall right in front of him: he shoots forward and up.
 * The bulk all goes below the deck, beside him and behind him.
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

// ---- Layout -------------------------------------------------------------------------

const PX = 32;
const DECK_HW = 4.4;
const DECK_BACK = -12;
const DECK_FRONT = 8;
const KEEL_STERN = -22;
const STERN = -44;
const RING_Z = -4;
const RING_Y = -3;
const RING_R = 26;
const LANCE_Y = -7.4;
const GUN = 0x30353f;
const GUN_L = 0x5a6170;
const WHITE = 0xe9ecf1;
const WHITE2 = 0xd3d8e0;
const GOLD = 0xffc940;
const DARK = 0x16181d;
/** The team, in order: BOLT, STRIKER, TITAN, RHINO, TRIDENT, PHANTOM, ASTRO, PIXEL, NOVA. */
const TEAM = [0x3a86ff, 0xffd60a, 0xff8c1a, 0x5a9a2e, 0x1fb5c4, 0x7a3cff, 0xfff0c4, 0x35e0ff, 0xff7a2e];
const css = (hex: number) => `#${hex.toString(16).padStart(6, '0')}`;

// ---- Textures -----------------------------------------------------------------------

/** An n-pointed star path. */
function starPath(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, n = 5, inner = 0.42) {
  g.beginPath();
  for (let k = 0; k < n * 2; k++) {
    const a = (k / (n * 2)) * Math.PI * 2 + Math.PI / 2;
    const rr = k % 2 ? r * inner : r;
    g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  g.closePath();
}

/**
 * The command deck: pale armour plates, a gold-and-dark hazard edge, a
 * gunmetal lane with gold chevrons to the bow, and the team badge under his
 * feet: nine coloured wedges in a gold ring round a white star. Canvas top is the back.
 */
function deckTexture() {
  return ct('flagshipDeck', () => canvasTex(DECK_HW * 2 * PX, (DECK_FRONT - DECK_BACK) * PX, (g) => {
    const W = DECK_HW * 2 * PX;
    const H = (DECK_FRONT - DECK_BACK) * PX;
    let seed = 23;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const P = PX * 2;
    for (let y = 0; y < H; y += P) {
      for (let x = -P / 2; x < W; x += P) {
        const v = 176 + Math.floor(rnd() * 18);
        g.fillStyle = `rgb(${v},${v + 3},${v + 9})`;
        g.fillRect(x, y, P, P);
        g.fillStyle = 'rgba(255,255,255,0.28)';
        g.fillRect(x + 3, y + 3, P - 6, 2);
        g.fillStyle = 'rgba(20,24,34,0.3)';
        g.fillRect(x + 3, y + P - 5, P - 6, 2);
        g.fillStyle = 'rgba(40,44,56,0.6)';
        for (const [bx, by] of [[7, 7], [P - 9, 7], [7, P - 9], [P - 9, P - 9]]) g.fillRect(x + bx, y + by, 3, 3);
      }
    }
    g.fillStyle = '#4a505e';
    for (let x = P / 2; x < W; x += P) g.fillRect(x - 1.5, 0, 3, H);
    for (let y = 0; y <= H; y += P) g.fillRect(0, y - 1.5, W, 3);
    const cx = W / 2;
    const cy = -DECK_BACK * PX;
    // The gunmetal lane to the bow, gold-edged, gold chevrons pointing forward.
    g.fillStyle = '#2c313c';
    g.fillRect(cx - PX * 1.1, cy + PX * 1.6, PX * 2.2, H - cy - PX * 1.6);
    g.fillStyle = '#ffc940';
    g.fillRect(cx - PX * 1.1 - 4, cy + PX * 1.6, 4, H - cy - PX * 1.6);
    g.fillRect(cx + PX * 1.1, cy + PX * 1.6, 4, H - cy - PX * 1.6);
    for (let y = cy + PX * 2.4; y < H - PX * 2.2; y += PX * 1.25) {
      g.beginPath();
      g.moveTo(cx - PX * 0.8, y);
      g.lineTo(cx, y + PX * 0.55);
      g.lineTo(cx + PX * 0.8, y);
      g.lineTo(cx + PX * 0.8, y + PX * 0.3);
      g.lineTo(cx, y + PX * 0.85);
      g.lineTo(cx - PX * 0.8, y + PX * 0.3);
      g.closePath();
      g.fill();
    }
    // The team badge: a gold ring, nine coloured wedges, a dark middle, a white-gold star.
    g.fillStyle = '#ffc940';
    g.beginPath();
    g.arc(cx, cy, PX * 1.9, 0, Math.PI * 2);
    g.fill();
    TEAM.forEach((c, i) => {
      const a0 = (i / 9) * Math.PI * 2 - Math.PI / 2;
      g.fillStyle = css(c);
      g.beginPath();
      g.moveTo(cx, cy);
      g.arc(cx, cy, PX * 1.66, a0 + 0.03, a0 + (Math.PI * 2) / 9 - 0.03);
      g.closePath();
      g.fill();
    });
    g.fillStyle = '#1d2029';
    g.beginPath();
    g.arc(cx, cy, PX * 1.0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#fff3cf';
    starPath(g, cx, cy, PX * 0.92, 9, 0.55);
    g.fill();
    // Nine coloured squares across the walkway behind him.
    TEAM.forEach((c, i) => {
      g.fillStyle = css(c);
      g.fillRect(cx + (i - 4) * PX * 0.82 - PX * 0.3, PX * 2.3, PX * 0.6, PX * 0.6);
    });
    // Gold stars on the plates.
    g.fillStyle = 'rgba(255,201,64,0.85)';
    for (const [sx, sy] of [[1.1, 1.3], [7.7, 1.3], [1.1, 9.2], [7.7, 9.2]]) {
      starPath(g, sx * PX, sy * PX, PX * 0.42);
      g.fill();
    }
    // "FLAGSHIP" across the bow, upside down on the canvas so it reads right from behind him.
    g.save();
    g.translate(cx, H - PX * 1.25);
    g.rotate(Math.PI);
    g.font = `bold ${PX * 0.9}px sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#ffc940';
    g.strokeStyle = '#1b1e26';
    g.lineWidth = 5;
    g.strokeText('FLAGSHIP', 0, 0);
    g.fillText('FLAGSHIP', 0, 0);
    g.restore();
    // Hazard edge, gold and dark.
    g.save();
    g.beginPath();
    g.rect(0, 0, W, H);
    g.rect(9, 9, W - 18, H - 18);
    g.clip('evenodd');
    g.fillStyle = '#ffc940';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#1d2029';
    for (let q = -H; q < W + H; q += 18) {
      g.beginPath();
      g.moveTo(q, 0);
      g.lineTo(q + 9, 0);
      g.lineTo(q + 9 - H, H);
      g.lineTo(q - H, H);
      g.fill();
    }
    g.restore();
  }));
}

/** Panel lines for the white plating: long plates with rivets (multiplies the paint). */
function plateTexture() {
  return ct('flagshipPlates', () => {
    const t = canvasTex(128, 128, (g) => {
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, 128, 128);
      g.fillStyle = 'rgba(30,34,48,0.35)';
      g.fillRect(0, 0, 128, 3);
      g.fillRect(0, 64, 128, 2);
      g.fillRect(0, 0, 3, 128);
      g.fillRect(84, 0, 2, 64);
      g.fillRect(44, 64, 2, 64);
      g.fillStyle = 'rgba(30,34,48,0.4)';
      for (let x = 8; x < 128; x += 16) {
        g.fillRect(x, 8, 2, 2);
        g.fillRect(x, 70, 2, 2);
      }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  });
}

/** For the flames: bright at the bottom (the nozzle), fading to nothing at the top. */
function plumeTexture() {
  return ct('flagshipPlume', () => canvasTex(16, 128, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.3)');
    grad.addColorStop(0.85, 'rgba(255,255,255,0.8)');
    grad.addColorStop(1, 'rgba(255,255,255,1)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 16, 128);
  }));
}

// ---- Materials ----------------------------------------------------------------------

function makeMats() {
  const d = <M extends THREE.Material>(m: M) => {
    m.userData.disposable = true;
    return m;
  };
  return {
    hull: d(new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, metalness: 0.3, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.12, flatShading: true })),
    white: d(new THREE.MeshPhysicalMaterial({ color: WHITE, map: plateTexture(), metalness: 0.25, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.12 })),
    whitePlain: d(new THREE.MeshPhysicalMaterial({ color: WHITE, metalness: 0.25, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.12 })),
    gold: d(new THREE.MeshStandardMaterial({ color: GOLD, emissive: 0x3a2600, metalness: 0.55, roughness: 0.28 })),
    gun: d(new THREE.MeshStandardMaterial({ color: GUN, metalness: 0.7, roughness: 0.38 })),
    gunL: d(new THREE.MeshStandardMaterial({ color: GUN_L, metalness: 0.7, roughness: 0.36 })),
    dark: d(new THREE.MeshStandardMaterial({ color: DARK, metalness: 0.6, roughness: 0.45 })),
    steel: d(new THREE.MeshStandardMaterial({ color: 0xaeb6c2, metalness: 0.8, roughness: 0.3 })),
    deck: d(new THREE.MeshStandardMaterial({ map: deckTexture(), color: 0xdde1ea, metalness: 0.3, roughness: 0.6 })),
    deckSide: d(new THREE.MeshStandardMaterial({ color: 0x5e6472, metalness: 0.6, roughness: 0.4 })),
    dish: d(new THREE.MeshStandardMaterial({ color: 0xeef1f6, metalness: 0.3, roughness: 0.35, side: THREE.DoubleSide })),
    paint: TEAM.map((c) => d(new THREE.MeshPhysicalMaterial({ color: c, metalness: 0.35, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 }))),
    team: TEAM.map((c) => glow(c, 2.0)),
    edge: glow(GOLD, 2.4),
    port: glow(0xffc27a, 2.0),
    window: glow(0xffd9a0, 1.7),
    cyan: glow(0x7fe8ff, 2.2),
    beam: glow(0x9feaff, 2.2),
    core: glow(0xfff1c8, 2.9),
    coil: glow(0xffd27a, 2.6),
    red: glow(0xff4a3a, 2.6),
    green: glow(0x4cff7a, 2.4),
    nozzle: glow(0xffa14a, 2.0),
    grav: glow(0xff9a2e, 2.4),
    shield: glow(0x7fd8ff, 2.4),
    bay: glow(0xffe6c0, 1.35),
  };
}
type Mats = ReturnType<typeof makeMats>;

/** Things that move, collected while building. */
interface Anim {
  spin: { o: THREE.Object3D; speed: number; axis: 'x' | 'y' | 'z' }[];
  blink: { m: THREE.Object3D; phase: number }[];
  pulse: { o: THREE.Object3D; base: number; speed: number; phase: number }[];
  flare: { o: THREE.Object3D; base: THREE.Vector3; speed: number; phase: number }[];
  flames: { o: THREE.Object3D; phase: number }[];
  chase: THREE.Object3D[][];
  shaders: THREE.ShaderMaterial[];
}
const newAnim = (): Anim => ({ spin: [], blink: [], pulse: [], flare: [], flames: [], chase: [], shaders: [] });

/** Keep this object (and everything under it) out of the merge: it moves. */
function dynamic<O extends THREE.Object3D>(o: O): O {
  o.userData.dynamic = true;
  return o;
}

/** Merge every static, opaque mesh into one mesh per material, to keep draw calls low. */
function mergeStatic(root: THREE.Object3D) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const groups = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[]; meshes: THREE.Mesh[]; colors: boolean }>();
  const m4 = new THREE.Matrix4();
  const walk = (o: THREE.Object3D) => {
    if (o.userData.dynamic) return;
    for (const c of o.children) walk(c);
    const m = o as THREE.Mesh;
    if (!m.isMesh || Array.isArray(m.material)) return;
    const mat = m.material as THREE.Material;
    if (mat.transparent || m.renderOrder !== 0) return;
    const src = m.geometry;
    if (!src.attributes.position || !src.attributes.normal) return;
    m4.multiplyMatrices(inv, m.matrixWorld);
    if (m4.determinant() < 0) return;
    const colors = !!(mat as THREE.MeshStandardMaterial).vertexColors;
    let gr = groups.get(mat.uuid);
    if (!gr) {
      gr = { mat, geos: [], meshes: [], colors };
      groups.set(mat.uuid, gr);
    }
    const g = src.index ? src.toNonIndexed() : src.clone();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv' && !(colors && name === 'color')) g.deleteAttribute(name);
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
    big.receiveShadow = false;
    root.add(big);
  }
}

// ---- Helpers ------------------------------------------------------------------------

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** A box stretched between two points. */
function bar(parent: THREE.Object3D, mat: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, w: number, h = w, shadow = false) {
  const len = a.distanceTo(b);
  const m = mesh(parent, boxGeo(w, h, 1), mat, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, { shadow });
  m.scale.z = len;
  m.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(b, a, new THREE.Vector3(0, 1, Math.abs(b.y - a.y) > len * 0.99 ? 0.01 : 0)));
  return m;
}

/** A flat star (x, y in its plane), `n` points, thin. */
function starGeo(n: number, r: number, inner: number, depth: number) {
  return cg(`flagshipStar${n},${r},${inner},${depth}`, () => {
    const s = new THREE.Shape();
    for (let k = 0; k < n * 2; k++) {
      const a = (k / (n * 2)) * Math.PI * 2 + Math.PI / 2;
      const rr = k % 2 ? r * inner : r;
      if (k) s.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      else s.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false });
    g.translate(0, 0, -depth / 2);
    return g;
  });
}

// ---- Lofted bodies ------------------------------------------------------------------

/** Cross-sections [z, half-width, top, bottom]. */
type Sec = [number, number, number, number];
/** Half a cross-section, from the top middle out round the +X side to the bottom middle: [x / half-width, height 0 (bottom) … 1 (top), colour of the face that starts here]. */
type Prof = [number, number, number][];

/** Half-width, top and bottom at `z`, straight between the sections. */
function secAt(secs: Sec[], z: number): [number, number, number] {
  if (z <= secs[0][0]) return [secs[0][1], secs[0][2], secs[0][3]];
  for (let i = 0; i + 1 < secs.length; i++) {
    const a = secs[i];
    const b = secs[i + 1];
    if (z <= b[0]) {
      const t = (z - a[0]) / (b[0] - a[0]);
      return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, a[3] + (b[3] - a[3]) * t];
    }
  }
  const l = secs[secs.length - 1];
  return [l[1], l[2], l[3]];
}

/** The height (0 … 1) of the top of a profile at `fx` across. */
function profTop(prof: Prof, fx: number) {
  for (let i = 0; i + 1 < prof.length; i++) {
    const a = prof[i];
    const b = prof[i + 1];
    if (b[0] <= a[0]) break;
    if (fx <= b[0]) return a[1] + ((b[1] - a[1]) * (fx - a[0])) / (b[0] - a[0]);
  }
  return prof[0][1];
}

/** A point on the top of a lofted body: `fx` across (negative for the right), at `z`, `lift` above the skin. */
function topPt(secs: Sec[], prof: Prof, fx: number, z: number, lift = 0) {
  const [hw, yt, yb] = secAt(secs, z);
  return v3(fx * hw, yb + (yt - yb) * profTop(prof, Math.abs(fx)) + lift, z);
}

/** A long body lofted through cross-sections, flat-shaded, coloured face band by face band. */
function loft(key: string, secs: Sec[], prof: Prof) {
  return cg(key, () => {
    const k = prof.length - 1;
    const ring2d: [number, number][] = prof.map(([x, y]) => [x, y]);
    const cols: number[] = prof.slice(0, k).map((p) => p[2]);
    for (let i = k - 1; i >= 1; i--) ring2d.push([-prof[i][0], prof[i][1]]);
    for (let i = k - 1; i >= 0; i--) cols.push(prof[i][2]);
    const rings = secs.map(([z, hw, yt, yb]) => ring2d.map(([x, y]) => v3(x * hw, yb + (yt - yb) * y, z)));
    const pos: number[] = [];
    const col: number[] = [];
    const c = new THREE.Color();
    const tri = (a: THREE.Vector3, b: THREE.Vector3, d: THREE.Vector3, hex: number) => {
      pos.push(a.x, a.y, a.z, b.x, b.y, b.z, d.x, d.y, d.z);
      c.setHex(hex);
      for (let q = 0; q < 3; q++) col.push(c.r, c.g, c.b);
    };
    const n = ring2d.length;
    for (let i = 0; i + 1 < rings.length; i++) {
      for (let j = 0; j < n; j++) {
        const a0 = rings[i][j];
        const b0 = rings[i][(j + 1) % n];
        const a1 = rings[i + 1][j];
        const b1 = rings[i + 1][(j + 1) % n];
        tri(a0, a1, b0, cols[j]);
        tri(b0, a1, b1, cols[j]);
      }
    }
    for (const [ring, back] of [[rings[0], true], [rings[rings.length - 1], false]] as [THREE.Vector3[], boolean][]) {
      const ctr = ring.reduce((s, p) => s.add(p), v3(0, 0, 0)).multiplyScalar(1 / n);
      for (let j = 0; j < n; j++) {
        const a = ring[j];
        const b = ring[(j + 1) % n];
        if (back) tri(ctr, a, b, 0x22262e);
        else tri(ctr, b, a, cols[j]);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    geo.computeVertexNormals();
    return geo;
  });
}

/** The keel under the command deck: white flanks, a gold trim line, a gunmetal top, a dark belly. */
const KEEL_SECS: Sec[] = [
  [KEEL_STERN, 4.4, -0.45, -2.6],
  [KEEL_STERN + 2.5, 5.6, -0.15, -3.2],
  [5, 5.6, -0.15, -3.2],
  [11, 4.6, -0.3, -2.9],
  [16, 2.2, -0.75, -2.4],
];
const KEEL_PROF: Prof = [
  [0, 1, GUN_L], [0.82, 1, GOLD], [0.87, 0.96, WHITE], [1, 0.74, WHITE], [1, 0.45, GUN_L], [0.72, 0.08, DARK], [0.3, 0, DARK], [0, 0, DARK],
];

/** The great hull: a broad arrowhead, gold trim, the nine team stripes on each side, white plating, a white flank for the portholes. */
const HULL_SECS: Sec[] = [
  [STERN, 17, -1.8, -5.6],
  [STERN + 2.5, 21, -1.0, -6.8],
  [-26, 22, -0.75, -7.3],
  [-10, 20.5, -0.7, -7.1],
  [2, 16.5, -0.72, -6.5],
  [10, 12.5, -0.85, -5.4],
  [16, 7, -1.5, -4.4],
  [20.5, 1.2, -2.5, -3.5],
];
const STRIPE_X0 = 0.3;
const STRIPE_W = 0.03;
const HULL_PROF: Prof = (() => {
  const p: Prof = [[0, 1, GUN_L], [0.2, 0.995, GOLD], [0.225, 0.993, WHITE]];
  const y0 = 0.985;
  const y1 = 0.952;
  TEAM.forEach((c, i) => p.push([STRIPE_X0 + i * STRIPE_W, y0 + ((y1 - y0) * i) / 9, c]));
  p.push(
    [STRIPE_X0 + 9 * STRIPE_W, y1, GOLD],
    [STRIPE_X0 + 9 * STRIPE_W + 0.014, y1 - 0.002, WHITE],
    [0.75, 0.915, WHITE2],
    [0.9, 0.87, GOLD],
    [0.915, 0.865, GUN],
    [0.97, 0.82, GUN_L],
    [1, 0.76, WHITE],
    [1, 0.52, GUN],
    [0.95, 0.4, GUN_L],
    [0.75, 0.12, GUN],
    [0.35, 0, DARK],
    [0, 0, DARK],
  );
  return p;
})();

/** Posts and two glowing bars along a straight line: the deck rail. */
function rail(parent: THREE.Object3D, m: Mats, a: THREE.Vector3, b: THREE.Vector3, h = 1.0) {
  const len = a.distanceTo(b);
  const n = Math.max(1, Math.round(len / 2));
  for (let k = 0; k <= n; k++) {
    const p = a.clone().lerp(b, k / n);
    mesh(parent, boxGeo(0.22, h, 0.22), m.whitePlain, p.x, p.y + h / 2, p.z);
    mesh(parent, boxGeo(0.34, 0.16, 0.34), m.gun, p.x, p.y + 0.08, p.z, { shadow: false });
    mesh(parent, boxGeo(0.3, 0.12, 0.3), m.edge, p.x, p.y + h + 0.04, p.z, { shadow: false });
  }
  bar(parent, m.beam, a.clone().setY(a.y + h * 0.42), b.clone().setY(b.y + h * 0.42), 0.07);
  bar(parent, m.gold, a.clone().setY(a.y + h), b.clone().setY(b.y + h), 0.12, 0.1);
}

// ---- The keel and command deck (always there) ---------------------------------------

function keel(root: THREE.Object3D, m: Mats, anim: Anim) {
  mesh(root, loft('flagshipKeel', KEEL_SECS, KEEL_PROF), m.hull, 0, 0, 0);
  // The deck plate he stands on, with lights in the team's colours round its edge.
  const W = DECK_HW * 2;
  const D = DECK_FRONT - DECK_BACK;
  const zc = (DECK_BACK + DECK_FRONT) / 2;
  mesh(root, cg('flagshipDeckTop', () => new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2)), m.deck, 0, 0, zc, { shadow: false }).receiveShadow = true;
  mesh(root, boxGeo(W + 0.2, 0.3, D + 0.2), m.deckSide, 0, -0.16, zc, { shadow: false });
  let i = 0;
  for (let z = DECK_BACK + 1; z < DECK_FRONT; z += 2.2) {
    for (const x of [-DECK_HW - 0.1, DECK_HW + 0.1]) mesh(root, boxGeo(0.12, 0.12, 0.6), m.team[i % 9], x, -0.12, z, { shadow: false });
    i++;
  }
  // Rails down both sides, and short ones across the bow (a gap to shoot through).
  for (const s of [-1, 1]) {
    rail(root, m, v3(s * (DECK_HW - 0.25), 0, DECK_BACK + 0.6), v3(s * (DECK_HW - 0.25), 0, DECK_FRONT - 0.3));
    rail(root, m, v3(s * (DECK_HW - 0.25), 0, DECK_FRONT - 0.3), v3(s * 1.6, 0, DECK_FRONT - 0.3), 0.55);
  }
  // Runway lights in the lane, running forward one after another.
  for (const s of [-1, 1]) {
    const row: THREE.Object3D[] = [];
    for (let z = 2.4; z < DECK_FRONT - 0.6; z += 1.25) row.push(dynamic(mesh(root, boxGeo(0.28, 0.06, 0.28), m.edge, s * 1.55, 0.03, z, { shadow: false })));
    anim.chase.push(row);
  }
  // The prow on ahead of the deck: a gold chevron line, nav lights.
  for (const s of [-1, 1]) {
    bar(root, m.gold, topPt(KEEL_SECS, KEEL_PROF, s * 0.5, DECK_FRONT + 0.4, 0.03), topPt(KEEL_SECS, KEEL_PROF, s * 0.05, 15.6, 0.03), 0.3, 0.06);
    const nav = dynamic(mesh(root, sphereGeo(0.16, 8), s > 0 ? m.red : m.green, s * 4.7, -0.35, 10.5, { shadow: false }));
    anim.blink.push({ m: nav, phase: s * 1.5 });
  }
  for (let k = 0; k < 4; k++) mesh(root, boxGeo(1.6 - k * 0.3, 0.06, 0.3), m.gold, 0, -0.17 - k * 0.12, DECK_FRONT + 1.2 + k * 1.8, { shadow: false });
  // The command console behind him: a low bank of screens, nine team lights, gold trim.
  mesh(root, rboxGeo(5.6, 1.1, 3.2, 0.35), m.whitePlain, 0, 0.4, DECK_BACK - 1.0);
  mesh(root, boxGeo(5.7, 0.14, 2.9), m.gold, 0, 0.62, DECK_BACK - 1.0, { shadow: false });
  mesh(root, rboxGeo(4.2, 0.8, 2.2, 0.3), m.gun, 0, 1.15, DECK_BACK - 1.4);
  mesh(root, boxGeo(3.6, 0.36, 0.08), m.cyan, 0, 1.2, DECK_BACK - 0.27, { shadow: false });
  TEAM.forEach((_, k) => mesh(root, boxGeo(0.3, 0.12, 0.3), m.team[k], (k - 4) * 0.45, 1.6, DECK_BACK - 1.4, { shadow: false }));
  // The dark belly with gold lights.
  mesh(root, rboxGeo(3, 0.6, 26, 0.25), m.dark, 0, -3.25, -6);
  for (let k = 0; k < 7; k++) mesh(root, boxGeo(0.5, 0.15, 1.4), m.edge, 0, -3.58, -17 + k * 3.6, { shadow: false });
}

/** No hull yet: a bare frame of girders where the great hull will go, work lights on the ends. */
function frame(root: THREE.Object3D, m: Mats, anim: Anim) {
  const y = -2.4;
  const zs = [-20, -14, -8, -2, 4];
  for (const z of zs) {
    const hw = secAt(HULL_SECS, z)[0] * 0.82;
    bar(root, m.gun, v3(-hw, y, z), v3(hw, y, z), 0.45, 0.5, true);
    for (const s of [-1, 1]) {
      mesh(root, rboxGeo(0.8, 0.8, 0.8, 0.12), m.gold, s * hw, y, z);
      const l = dynamic(mesh(root, sphereGeo(0.16, 8), m.edge, s * hw, y + 0.55, z, { shadow: false }));
      anim.blink.push({ m: l, phase: z * 0.7 + s });
    }
  }
  for (const fx of [0.45, 0.82]) {
    for (const s of [-1, 1]) {
      for (let i = 0; i + 1 < zs.length; i++) {
        const a = zs[i];
        const b = zs[i + 1];
        bar(root, m.gunL, v3(s * secAt(HULL_SECS, a)[0] * fx, y, a), v3(s * secAt(HULL_SECS, b)[0] * fx, y, b), 0.3, 0.36);
        if (fx > 0.5) bar(root, m.steel, v3(s * secAt(HULL_SECS, a)[0] * 0.45, y, a), v3(s * secAt(HULL_SECS, b)[0] * fx, y, b), 0.14);
      }
    }
  }
}

/** A plain stern: a gunmetal plate with a dim glow. */
function plainStern(root: THREE.Object3D, m: Mats, z: number, w: number, y: number) {
  mesh(root, rboxGeo(w, 2.2, 0.5, 0.15), m.gun, 0, y, z - 0.2);
  mesh(root, cylGeo(0.9, 0.9, 0.1, 18), m.nozzle, 0, y, z - 0.5, { rx: Math.PI / 2, shadow: false });
}

// ---- Part 1: the main hull -----------------------------------------------------------

/** The command tower at the stern: tiers of white plating, a glowing bridge, the team's stripes down its face, a mast and a turning radar. */
function tower(root: THREE.Object3D, m: Mats, anim: Anim, z: number) {
  const g = new THREE.Group();
  g.position.set(0, -0.8, z);
  root.add(g);
  mesh(g, rboxGeo(12, 4, 12, 0.5), m.white, 0, 1.9, 0);
  mesh(g, boxGeo(12.1, 0.3, 12.1), m.gold, 0, 3.7, 0, { shadow: false });
  mesh(g, rboxGeo(9, 4.2, 9, 0.45), m.white, 0, 5.9, -0.6);
  mesh(g, boxGeo(9.1, 0.5, 9.1), m.gun, 0, 4.4, -0.6, { shadow: false });
  mesh(g, rboxGeo(6.6, 3.2, 7, 0.4), m.white, 0, 9.4, -1);
  // The bridge: wide wings, a dark glass band with warm light behind it.
  mesh(g, rboxGeo(12.5, 2.4, 5, 0.4), m.whitePlain, 0, 12, -0.4);
  mesh(g, boxGeo(12.6, 0.9, 5.1), m.dark, 0, 12.2, -0.4, { shadow: false });
  for (let k = 0; k < 11; k++) mesh(g, boxGeo(0.85, 0.6, 0.06), m.window, -5.4 + k * 1.08, 12.2, 2.17, { shadow: false });
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) mesh(g, boxGeo(0.06, 0.6, 0.85), m.window, s * 6.32, 12.2, -2.2 + k * 1.2, { shadow: false });
  mesh(g, rboxGeo(10, 0.5, 4.2, 0.2), m.gun, 0, 13.4, -0.4);
  mesh(g, boxGeo(12.7, 0.14, 5.2), m.gold, 0, 11.0, -0.4, { shadow: false });
  // The nine stripes down the front of the tower.
  TEAM.forEach((_, k) => mesh(g, boxGeo(0.62, 7.4, 0.1), m.paint[k], (k - 4) * 0.7, 5.4, 3.92, { shadow: false }));
  mesh(g, boxGeo(6.8, 0.2, 0.14), m.gold, 0, 9.15, 3.95, { shadow: false });
  mesh(g, boxGeo(6.8, 0.2, 0.14), m.gold, 0, 1.65, 3.95, { shadow: false });
  // Portholes round the tiers.
  for (const [w, d, y, zc] of [[12, 12, 1.4, 0], [12, 12, 2.6, 0], [9, 9, 5.2, -0.6], [9, 9, 6.6, -0.6], [6.6, 7, 9.4, -1]] as [number, number, number, number][]) {
    for (const s of [-1, 1]) for (let zz = zc - d / 2 + 1; zz <= zc + d / 2 - 0.9; zz += 1.1) mesh(g, boxGeo(0.08, 0.34, 0.34), m.port, s * (w / 2 + 0.01), y, zz, { shadow: false });
    for (let xx = -w / 2 + 1; xx <= w / 2 - 0.9; xx += 1.1) mesh(g, boxGeo(0.34, 0.34, 0.08), m.port, xx, y, zc - d / 2 - 0.01, { shadow: false });
  }
  // The mast, a radar that turns, antennas and a beacon.
  mesh(g, cylGeo(0.3, 0.45, 5, 10), m.steel, 0, 16, -0.8);
  mesh(g, boxGeo(4, 0.18, 0.18), m.gold, 0, 16.4, -0.8, { shadow: false });
  mesh(g, boxGeo(2.6, 0.18, 0.18), m.gold, 0, 17.4, -0.8, { shadow: false });
  for (const s of [-1, 1]) {
    mesh(g, cylGeo(0.06, 0.06, 2.6, 6), m.steel, s * 3.4, 15, 0.6, { shadow: false });
    const tip = dynamic(mesh(g, sphereGeo(0.14, 8), m.red, s * 3.4, 16.35, 0.6, { shadow: false }));
    anim.blink.push({ m: tip, phase: s * 2 });
  }
  const radar = dynamic(new THREE.Group());
  radar.position.set(0, 14.2, -2.4);
  g.add(radar);
  mesh(radar, cylGeo(0.2, 0.3, 0.6, 8), m.gun, 0, 0.3, 0);
  const dish = new THREE.Group();
  dish.position.set(0, 0.9, 0.2);
  dish.rotation.x = 1.1;
  radar.add(dish);
  mesh(dish, cg('flagshipRadar', () => new THREE.LatheGeometry(
    Array.from({ length: 7 }, (_, k) => new THREE.Vector2(Math.max(0.001, (k / 6) * 1.3), ((k / 6) ** 2) * 0.45)), 20)), m.dish, 0, 0, 0);
  mesh(dish, torusGeo(1.3, 0.05, 20), m.edge, 0, 0.45, 0, { rx: Math.PI / 2, shadow: false });
  anim.spin.push({ o: radar, speed: 0.8, axis: 'y' });
  const beacon = dynamic(mesh(g, sphereGeo(0.28, 10), m.red, 0, 18.7, -0.8, { shadow: false }));
  anim.blink.push({ m: beacon, phase: 0 });
  const bh = glowSprite(0xff4a3a, 2.2, 1.2);
  bh.position.set(0, 18.7, -0.8);
  g.add(bh);
  anim.pulse.push({ o: bh, base: 2.2, speed: 4, phase: 0 });
}

/** A block of superstructure on the hull, white, portholes along its sides, gunmetal roof, gold trim. */
function block(root: THREE.Object3D, m: Mats, x: number, y: number, z: number, w: number, h: number, d: number) {
  mesh(root, rboxGeo(w, h, d, 0.3), m.white, x, y + h / 2, z);
  mesh(root, rboxGeo(w - 0.6, 0.3, d - 0.6, 0.1), m.gunL, x, y + h + 0.1, z, { shadow: false });
  mesh(root, boxGeo(w + 0.06, 0.12, d + 0.06), m.gold, x, y + h * 0.78, z, { shadow: false });
  for (let zz = z - d / 2 + 0.8; zz <= z + d / 2 - 0.7; zz += 0.95) {
    for (const s of [-1, 1]) mesh(root, boxGeo(0.08, 0.3, 0.3), m.port, x + s * (w / 2 + 0.01), y + h * 0.45, zz, { shadow: false });
  }
}

function mainHull(root: THREE.Object3D, m: Mats, anim: Anim) {
  mesh(root, loft('flagshipHull', HULL_SECS, HULL_PROF), m.hull, 0, 0, 0);
  for (const s of [-1, 1]) {
    // Rows of warm portholes down the white flank.
    for (let z = STERN + 3.2; z <= 3; z += 1.15) {
      const [hw, yt, yb] = secAt(HULL_SECS, z);
      for (const fy of [0.69, 0.59]) mesh(root, boxGeo(0.1, 0.32, 0.32), m.port, s * (hw + 0.01), yb + (yt - yb) * fy, z, { shadow: false });
    }
    // Gold lights along the chine trim.
    for (let z = STERN + 3; z <= 15; z += 2.4) {
      const p = topPt(HULL_SECS, HULL_PROF, s * 0.905, z, 0.04);
      mesh(root, boxGeo(0.2, 0.1, 0.6), m.edge, p.x, p.y, p.z, { shadow: false });
    }
    // Panel lines across the white plating.
    for (let z = STERN + 4; z <= 8; z += 3.6) {
      bar(root, m.gunL, topPt(HULL_SECS, HULL_PROF, s * 0.6, z, 0.02), topPt(HULL_SECS, HULL_PROF, s * 0.885, z, 0.02), 0.08, 0.05);
    }
    for (let z = STERN + 3; z < 10; z += 6) {
      bar(root, m.gunL, topPt(HULL_SECS, HULL_PROF, s * 0.74, z, 0.02), topPt(HULL_SECS, HULL_PROF, s * 0.74, Math.min(10, z + 6), 0.02), 0.08, 0.05);
    }
    // Superstructure blocks either side, aft, out past the stripes.
    block(root, m, s * 15.5, -1.6, -24, 4.6, 2.6, 16);
    block(root, m, s * 15.5, -1.4, -11.5, 3.6, 1.6, 6);
    // Radiator fins on the stern quarters.
    for (let k = 0; k < 5; k++) mesh(root, rboxGeo(0.3, 1.6, 3.6, 0.08), m.gunL, s * (8.5 + k * 1.1), -0.6, -38);
    mesh(root, boxGeo(5.6, 0.12, 3.8), m.gold, s * 10.7, -1.3, -38, { shadow: false });
    // Red and green running lights at the widest point, a light at the bow.
    const nav = dynamic(mesh(root, sphereGeo(0.24, 8), s > 0 ? m.red : m.green, s * 22.05, -3.2, -26, { shadow: false }));
    anim.blink.push({ m: nav, phase: s });
    // Three big gold chevrons on the forward hull, pointing at the bow.
    for (let k = 0; k < 3; k++) {
      const z = 2 + k * 3.2;
      bar(root, m.gold, topPt(HULL_SECS, HULL_PROF, s * 0.86, z - 1.6, 0.03), topPt(HULL_SECS, HULL_PROF, s * 0.62, z + 0.6, 0.03), 0.32, 0.06);
    }
  }
  // Rows of lights under the belly.
  for (let z = STERN + 3; z <= 14; z += 2.6) {
    const [hw, , yb] = secAt(HULL_SECS, z);
    for (const fx of [-0.25, 0.25]) mesh(root, boxGeo(0.3, 0.06, 1.0), m.port, fx * hw, yb - 0.03, z, { shadow: false });
  }
  // The stern: a big plain plate the engines bolt onto.
  mesh(root, rboxGeo(30, 3.4, 0.6, 0.2), m.gun, 0, -3.7, STERN - 0.15);
  mesh(root, boxGeo(30.2, 0.16, 0.5), m.gold, 0, -2.1, STERN - 0.2, { shadow: false });
  tower(root, m, anim, -34);
}

// ---- Part 2: gravity engines -------------------------------------------------------

/** A flame: three nested cones (orange outside, gold, white in the middle), shock diamonds, a glow at the nozzle. Points down -Z. */
function flame(parent: THREE.Object3D, anim: Anim, r: number, len: number) {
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
  const cone = (rr: number, l: number) => cg(`flagshipFlame${rr},${l}`, () => new THREE.ConeGeometry(rr, l, 20, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -l / 2));
  const layers: [number, number, number, number, number][] = [
    [r * 1.05, len, 0xff5a12, 1.0, 0.45],
    [r * 0.75, len * 0.7, 0xffa53a, 1.1, 0.52],
    [r * 0.4, len * 0.42, 0xfff0c8, 1.3, 0.75],
  ];
  for (const [rr, l, c, b, o] of layers) {
    const f = new THREE.Mesh(cone(rr, l), pm(c, b, o));
    f.renderOrder = 2;
    plume.add(f);
  }
  for (let k = 1; k <= 3; k++) {
    const d = glowSprite(0xffe2a8, r * (1.1 - k * 0.2), 1.1 - k * 0.2);
    d.position.z = -len * 0.16 * k;
    plume.add(d);
  }
  const flare = glowSprite(0xff9a3a, r * 4.4, 0.9);
  flare.position.z = -0.3;
  plume.add(flare);
  anim.flames.push({ o: plume, phase: Math.random() * 6 });
  return plume;
}

/** A gravity ring: a dark hoop with gold clamps and glowing orange arcs, floating round an engine. Its axis is Z. */
function gravRing(parent: THREE.Object3D, m: Mats, anim: Anim, z: number, R: number, speed: number) {
  const g = dynamic(new THREE.Group());
  g.position.z = z;
  parent.add(g);
  mesh(g, cg(`flagshipHoop${R}`, () => new THREE.TorusGeometry(R, 0.24, 8, 48)), m.gun, 0, 0, 0);
  const arc = cg(`flagshipGArc${R}`, () => new THREE.TorusGeometry(R, 0.3, 8, 10, Math.PI / 4));
  for (let k = 0; k < 3; k++) mesh(g, arc, m.grav, 0, 0, 0, { rz: (k / 3) * Math.PI * 2, shadow: false });
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + Math.PI / 3;
    mesh(g, rboxGeo(0.7, 0.7, 0.7, 0.1), m.gold, Math.cos(a) * R, Math.sin(a) * R, 0, { rz: a });
  }
  anim.spin.push({ o: g, speed, axis: 'z' });
  return g;
}

/** One gravity engine: a white housing with gold bands, a dark bell glowing orange inside, two counter-rotating gravity rings and its flame. Nozzle at z, pointing -Z. */
function gravEngine(parent: THREE.Object3D, m: Mats, anim: Anim, x: number, y: number, z: number, r: number, len: number, flameLen: number) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  mesh(g, cylGeo(r * 1.02, r * 0.95, len, 24), m.whitePlain, 0, 0, len / 2 + r * 0.3, { rx: Math.PI / 2 });
  for (const zz of [len * 0.25, len * 0.62]) mesh(g, cylGeo(r * 1.07, r * 1.07, 0.4, 24), m.gold, 0, 0, zz + r * 0.3, { rx: Math.PI / 2, shadow: false });
  mesh(g, cylGeo(r * 1.04, r * 1.04, 0.5, 24), m.gun, 0, 0, len * 0.44 + r * 0.3, { rx: Math.PI / 2, shadow: false });
  // The front: a gunmetal cap with a glowing intake ring.
  mesh(g, cylGeo(r * 0.7, r * 1.0, r * 0.4, 24), m.gun, 0, 0, len + r * 0.5, { rx: Math.PI / 2 });
  mesh(g, torusGeo(r * 0.82, 0.08, 28), m.grav, 0, 0, len + r * 0.62, { shadow: false });
  mesh(g, cylGeo(r * 0.3, r * 0.3, 0.2, 16), m.gold, 0, 0, len + r * 0.72, { rx: Math.PI / 2, shadow: false });
  // Glowing slots round the housing.
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    mesh(g, boxGeo(0.28, 0.1, len * 0.3), m.grav, Math.cos(a) * (r * 1.0), Math.sin(a) * (r * 1.0), len * 0.8 + r * 0.3, { rz: a + Math.PI / 2, shadow: false });
  }
  const bell = cg(`flagshipBell${r}`, () => {
    const pts: THREE.Vector2[] = [];
    for (let k = 0; k <= 8; k++) {
      const t = k / 8;
      pts.push(new THREE.Vector2(r * (0.66 + 0.42 * t * t), t * r * 1.2));
    }
    return new THREE.LatheGeometry(pts, 24).rotateX(-Math.PI / 2).translate(0, 0, r * 0.3);
  });
  mesh(g, bell, m.gun, 0, 0, 0);
  mesh(g, cg(`flagshipBellIn${r}`, () => new THREE.LatheGeometry(
    Array.from({ length: 9 }, (_, k) => new THREE.Vector2(r * (0.64 + 0.42 * (k / 8) ** 2) - 0.05, (k / 8) * r * 1.2)), 24).rotateX(-Math.PI / 2).scale(-1, 1, 1).translate(0, 0, r * 0.3)), m.nozzle, 0, 0, 0, { shadow: false });
  mesh(g, torusGeo(r * 1.08, 0.1, 28), m.edge, 0, 0, -r * 0.9, { shadow: false });
  mesh(g, cylGeo(r * 0.62, r * 0.62, 0.06, 20), m.core, 0, 0, r * 0.2, { rx: Math.PI / 2, shadow: false });
  gravRing(g, m, anim, len * 0.35, r * 1.5, 0.45);
  gravRing(g, m, anim, -r * 1.3, r * 1.68, -0.6);
  const halo = glowSprite(0xff8a2a, r * 3.6, 0.8);
  halo.position.z = -r * 1.3;
  g.add(halo);
  anim.pulse.push({ o: halo, base: r * 3.6, speed: 1.8, phase: x });
  const f = flame(g, anim, r, flameLen);
  f.position.z = -r * 0.6;
  return g;
}

const ENGINES: [number, number, number, number][] = [
  [0, -4.0, 3.2, STERN - 5],
  [9.2, -4.0, 2.8, STERN - 3.6],
  [-9.2, -4.0, 2.8, STERN - 3.6],
  [17, -3.6, 2.2, STERN - 2.6],
  [-17, -3.6, 2.2, STERN - 2.6],
];

/** Part 2: the bank of five gravity engines across the stern, on a thrust frame. */
function engines(root: THREE.Object3D, m: Mats, anim: Anim) {
  for (const [x, y, r, z] of ENGINES) {
    gravEngine(root, m, anim, x, y, z, r, STERN - z + 4, 18 + r * 4);
  }
  mesh(root, rboxGeo(40, 1.4, 3.2, 0.3), m.gun, 0, -7.2, STERN - 1.2);
  mesh(root, boxGeo(40.2, 0.16, 3.0), m.gold, 0, -6.5, STERN - 1.2, { shadow: false });
  for (let k = 0; k < 8; k++) mesh(root, boxGeo(1.2, 0.1, 0.2), m.grav, -17.5 + k * 5, -7.2, STERN - 2.85, { shadow: false });
}

// ---- Part 3: hangar deck -----------------------------------------------------------

/** A tiny parked craft in the team's colours, nose along +Z. */
function craft(parent: THREE.Object3D, m: Mats, k: number, x: number, y: number, z: number, ry: number) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = ry;
  parent.add(g);
  mesh(g, rboxGeo(0.7, 0.5, 2.3, 0.2), m.paint[k], 0, 0.45, 0);
  mesh(g, rboxGeo(2.4, 0.1, 0.9, 0.04), m.whitePlain, 0, 0.36, -0.35);
  mesh(g, boxGeo(0.1, 0.6, 0.6), m.paint[k], 0, 0.85, -0.85);
  mesh(g, sphereGeo(0.24, 10), m.cyan, 0, 0.7, 0.45, { shadow: false });
  mesh(g, boxGeo(0.6, 0.06, 0.06), m.edge, 0, 0.36, 1.13, { shadow: false });
  for (const s of [-1, 1]) mesh(g, boxGeo(0.08, 0.3, 0.08), m.gun, s * 0.3, 0.1, 0.3, { shadow: false });
}

/** A long hangar wing down one side of the hull, four open bays facing out. */
function hangar(root: THREE.Object3D, m: Mats, anim: Anim, s: number, x0: number) {
  const W = 5.6;
  const yb = -6.4;
  const yt = -1.6;
  const H = yt - yb;
  const bays = 4;
  const bayL = 5.6;
  const div = 0.8;
  const zFront = -8.4;
  const L = bays * bayL + (bays + 1) * div;
  const zc = zFront - L / 2;
  const xc = x0 + s * (W / 2);
  const xo = x0 + s * W;
  // Roof, floor and back wall.
  mesh(root, rboxGeo(W + 0.4, 0.7, L + 0.4, 0.2), m.white, xc, yt + 0.1, zc);
  mesh(root, boxGeo(W + 0.5, 0.14, L + 0.5), m.gold, xc, yt + 0.25, zc, { shadow: false });
  mesh(root, rboxGeo(W + 0.4, 0.7, L + 0.4, 0.2), m.gun, xc, yb - 0.1, zc);
  mesh(root, boxGeo(0.5, H, L), m.gun, x0 + s * 0.25, yb + H / 2, zc);
  // Stripes in the team's colours along the roof.
  TEAM.forEach((_, k) => mesh(root, boxGeo(0.26, 0.06, L - 1), m.paint[k], xc + s * (k - 4) * 0.3, yt + 0.47, zc, { shadow: false }));
  // Fairings at the ends.
  mesh(root, rboxGeo(W + 0.4, H + 0.9, 2.2, 0.6), m.white, xc, yb + H / 2, zFront + 0.6);
  mesh(root, rboxGeo(W + 0.4, H + 0.9, 2.2, 0.6), m.white, xc, yb + H / 2, zFront - L - 0.6);
  for (let i = 0; i < bays; i++) {
    const z0 = zFront - div - i * (bayL + div);
    const bz = z0 - bayL / 2;
    // The divider in front of this bay (and one after the last).
    mesh(root, boxGeo(W, H, div), m.whitePlain, xc, yb + H / 2, z0 + div / 2);
    bar(root, m.gold, v3(xo, yb, z0 + div / 2), v3(xo, yt, z0 + div / 2), 0.25, div + 0.1);
    if (i === bays - 1) {
      mesh(root, boxGeo(W, H, div), m.whitePlain, xc, yb + H / 2, z0 - bayL - div / 2);
      bar(root, m.gold, v3(xo, yb, z0 - bayL - div / 2), v3(xo, yt, z0 - bayL - div / 2), 0.25, div + 0.1);
    }
    // The glowing interior: back wall, ceiling lights, a light over the mouth.
    mesh(root, boxGeo(0.06, H - 0.8, bayL - 0.6), m.bay, x0 + s * 0.53, yb + H / 2, bz, { shadow: false });
    for (const dz of [-1.5, 0, 1.5]) mesh(root, boxGeo(W - 1.2, 0.06, 0.2), m.beam, xc, yt - 0.27, bz + dz, { shadow: false });
    mesh(root, boxGeo(0.1, 0.16, bayL - 0.4), m.edge, xo, yt - 0.35, bz, { shadow: false });
    // Landing lights on the floor running out of the bay.
    for (const dz of [-2.1, 2.1]) {
      const row: THREE.Object3D[] = [];
      for (let k = 0; k < 6; k++) row.push(dynamic(mesh(root, boxGeo(0.3, 0.06, 0.3), m.edge, x0 + s * (0.9 + k * 0.85), yb + 0.28, bz + dz, { shadow: false })));
      anim.chase.push(row);
    }
    // Red and green lights at the mouth.
    for (const [dz, mat] of [[-bayL / 2 + 0.2, m.red], [bayL / 2 - 0.2, m.green]] as [number, THREE.Material][]) {
      const l = dynamic(mesh(root, sphereGeo(0.14, 8), mat, xo, yb + 0.4, bz + dz, { shadow: false }));
      anim.blink.push({ m: l, phase: i + dz });
    }
    // A little craft parked inside, nose out.
    craft(root, m, (i * 2 + (s > 0 ? 0 : 1)) % 9, xc + s * 0.2, yb + 0.25, bz, (s * Math.PI) / 2);
    // A faint force field across the mouth.
    const fm = new THREE.MeshBasicMaterial({
      color: new THREE.Color(0x7fd8ff).multiplyScalar(1.2), transparent: true, opacity: 0.12, blending: THREE.AdditiveBlending,
      depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    });
    fm.userData.disposable = true;
    const film = new THREE.Mesh(cg(`flagshipBayFilm${bayL},${H}`, () => new THREE.PlaneGeometry(bayL, H - 0.2).rotateY(Math.PI / 2)), fm);
    film.position.set(xo + s * 0.05, yb + H / 2, bz);
    film.renderOrder = 2;
    root.add(dynamic(film));
  }
}

/** Part 3: hangar wings down both sides, and a turret on each forward shoulder. */
function hangars(root: THREE.Object3D, m: Mats, anim: Anim): Turret[] {
  for (const s of [-1, 1]) hangar(root, m, anim, s, s * 20.6);
  return [-1, 1].map((s) => {
    const p = topPt(HULL_SECS, HULL_PROF, (s * 8.4) / secAt(HULL_SECS, 6)[0], 6, 0);
    mesh(root, rboxGeo(2.4, 0.8, 2.4, 0.2), m.gun, p.x, p.y + 0.1, p.z);
    mesh(root, boxGeo(2.5, 0.1, 0.3), m.edge, p.x, p.y + 0.4, p.z + 1.1, { shadow: false });
    return turret(root, m, p.x, p.y + 0.5, p.z, 0.85);
  });
}

// ---- Part 4: shield ring -----------------------------------------------------------

/** The shield: a faint film, brighter where you look across it, a honeycomb shimmering over it. */
function shieldFilm(anim: Anim, k = 1) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(0x7fd8ff) }, uK: { value: k } },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        vUv = uv;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uK;
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        float fres = pow(clamp(1.0 - abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0), 2.5);
        vec2 p = vec2(vUv.x * 150.0, vUv.y * 84.0);
        vec2 r = vec2(1.0, 1.7320508);
        vec2 h = r * 0.5;
        vec2 a = mod(p, r) - h;
        vec2 b = mod(p - h, r) - h;
        vec2 gv = dot(a, a) < dot(b, b) ? a : b;
        vec2 q = abs(gv);
        float d = max(dot(q, vec2(0.5, 0.8660254)), q.x);
        float edge = smoothstep(0.41, 0.49, d);
        float sweep = pow(clamp(0.5 + 0.5 * sin(vUv.y * 18.0 - uTime * 1.6 + sin(vUv.x * 12.566) * 1.5), 0.0, 1.0), 8.0);
        // Looked at face-on (the mission camera looks out through it) it is nearly clear, so the
        // sky and the black hole stay dark; the hex lines and glow gather where it curves away.
        float al = uK * (fres * 0.1 + edge * (0.002 + fres * 0.06 + sweep * 0.03) + sweep * 0.003);
        gl_FragColor = vec4(uColor * 1.6, clamp(al, 0.0, 1.0));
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

/** The shield ring round the Z axis at (0, y, z): a gunmetal hoop clad in white and gold, eight pulsing emitters, two turrets on top of its sides. */
function shieldRing(parent: THREE.Object3D, m: Mats, anim: Anim, y: number, z: number, R: number, tube: number): Turret[] {
  const g = new THREE.Group();
  g.position.set(0, y, z);
  parent.add(g);
  mesh(g, cg(`flagshipRing${R},${tube}`, () => new THREE.TorusGeometry(R, tube, 12, 128)), m.gun, 0, 0, 0);
  const seg = cg(`flagshipClad${R},${tube}`, () => new THREE.TorusGeometry(R, tube * 1.3, 10, 12, ((Math.PI * 2) / 16) * 0.62));
  const band = cg(`flagshipBand${R},${tube}`, () => new THREE.TorusGeometry(R, tube * 1.42, 10, 2, 0.012));
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2 + 0.06;
    mesh(g, seg, m.whitePlain, 0, 0, 0, { rz: a });
    mesh(g, band, m.gold, 0, 0, 0, { rz: a - 0.03, shadow: false });
    mesh(g, band, m.gold, 0, 0, 0, { rz: a + ((Math.PI * 2) / 16) * 0.62 + 0.018, shadow: false });
  }
  // Glowing lines round its inside and outside, and its two faces.
  mesh(g, cg(`flagshipRingIn${R}`, () => new THREE.TorusGeometry(R - tube * 1.2, tube * 0.14, 6, 128)), m.shield, 0, 0, 0, { shadow: false });
  mesh(g, cg(`flagshipRingOut${R}`, () => new THREE.TorusGeometry(R + tube * 1.25, tube * 0.12, 6, 128)), m.edge, 0, 0, 0, { shadow: false });
  // Eight emitters, glowing domes on both faces, pulsing in turn.
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
    const cx = Math.cos(a) * R;
    const cy = Math.sin(a) * R;
    mesh(g, rboxGeo(tube * 2.2, tube * 2.2, tube * 4.2, tube * 0.4), m.gun, cx, cy, 0, { rz: a });
    for (const sz of [-1, 1]) {
      mesh(g, cylGeo(tube * 0.9, tube * 1.05, tube * 0.3, 14), m.gold, cx, cy, sz * tube * 2.15, { rx: Math.PI / 2, shadow: false });
      const dome = dynamic(mesh(g, sphereGeo(tube * 0.75, 12), m.shield, cx, cy, sz * tube * 2.3, { shadow: false }));
      anim.pulse.push({ o: dome, base: 1, speed: 3, phase: -k * 0.8 });
      const sp = glowSprite(0x7fd8ff, tube * 5, 1.1);
      sp.position.set(cx, cy, sz * tube * 2.6);
      g.add(sp);
      anim.pulse.push({ o: sp, base: tube * 5, speed: 3, phase: -k * 0.8 });
    }
  }
  // A gun platform on top of each side, and a turret on it.
  return [-1, 1].map((s) => {
    mesh(g, rboxGeo(tube * 3, tube * 0.5, tube * 3, tube * 0.15), m.gun, s * R, tube * 1.3, 0);
    mesh(g, boxGeo(tube * 3.1, tube * 0.1, tube * 0.3), m.edge, s * R, tube * 1.5, tube * 1.4, { shadow: false });
    return turret(g, m, s * R, tube * 1.5, 0, tube * 1.1);
  });
}

/** Part 4: the great ring amidships, braced to the hull, and the faint shield round the whole ship. */
function shield(root: THREE.Object3D, m: Mats, anim: Anim): Turret[] {
  const turrets = shieldRing(root, m, anim, RING_Y, RING_Z, RING_R, 0.9);
  const [hw, yt, yb] = secAt(HULL_SECS, RING_Z);
  for (const s of [-1, 1]) {
    for (const [a, fy] of [[0.28, 0.85], [-0.55, 0.45]]) {
      const p = v3(s * Math.cos(a) * RING_R * 0.97, RING_Y + Math.sin(a) * RING_R * 0.97, RING_Z);
      const q = v3(s * hw * (fy > 0.6 ? 0.85 : 0.95), yb + (yt - yb) * fy, RING_Z);
      bar(root, m.whitePlain, p, q, 0.9, 0.7, true);
      bar(root, m.gold, p.clone().setZ(RING_Z + 0.4), q.clone().setZ(RING_Z + 0.4), 0.2, 0.2);
    }
  }
  bar(root, m.whitePlain, v3(0, RING_Y - RING_R * 0.97, RING_Z), v3(0, yb + 0.3, RING_Z), 1.0, 0.8, true);
  const bubble = new THREE.Mesh(cg('flagshipBubble', () => new THREE.SphereGeometry(1, 64, 40)), shieldFilm(anim, 0.45));
  bubble.scale.set(29, 25, 50);
  bubble.position.set(0, -3, -10);
  bubble.renderOrder = 4;
  root.add(dynamic(bubble));
  return turrets;
}

// ---- Part 5: star lance ------------------------------------------------------------

/** A helix round the Z axis. */
class Helix extends THREE.Curve<THREE.Vector3> {
  constructor(private r: number, private z0: number, private z1: number, private turns: number, private phase: number) {
    super();
  }
  getPoint(t: number, target = new THREE.Vector3()) {
    const a = this.phase + t * this.turns * Math.PI * 2;
    return target.set(Math.cos(a) * this.r, Math.sin(a) * this.r, this.z0 + (this.z1 - this.z0) * t);
  }
}

/** The star lance: a breech under the hull, a long white barrel in sleeves with the white-gold core showing between, two coils spiralling round it, four claws and a blazing flare at the tip. Along +Z at height y. */
function starLance(parent: THREE.Object3D, m: Mats, anim: Anim, z0: number, z1: number, y: number) {
  const g = new THREE.Group();
  g.position.set(0, y, 0);
  parent.add(g);
  // The breech.
  mesh(g, rboxGeo(4.8, 3.8, 12, 0.6), m.white, 0, 0, z0 + 6);
  mesh(g, rboxGeo(3.6, 1.0, 11, 0.3), m.gun, 0, -1.9, z0 + 6);
  for (const zz of [z0 + 1.5, z0 + 10.5]) mesh(g, boxGeo(4.9, 3.9, 0.4), m.gold, 0, 0, zz, { shadow: false });
  for (const s of [-1, 1]) {
    for (let k = 0; k < 4; k++) mesh(g, boxGeo(0.08, 1.6, 1.0), m.core, s * 2.42, 0, z0 + 3.4 + k * 1.8, { shadow: false });
    // Pylons up into the hull.
    bar(g, m.gunL, v3(s * 1.4, 1.6, z0 + 2), v3(s * 2.2, 3.4, z0 + 4), 0.6, 0.6, true);
    bar(g, m.gunL, v3(s * 1.4, 1.6, z0 + 10), v3(s * 1.8, 3.2, z0 + 8), 0.6, 0.6, true);
  }
  // The core, burning white-gold all the way along.
  const za = z0 + 12;
  const zb = z1 - 3;
  mesh(g, cylGeo(0.95, 0.95, zb - za, 18), m.core, 0, 0, (za + zb) / 2, { rx: Math.PI / 2, shadow: false });
  // The sleeves, with gaps to show the core.
  const sl = 4.2;
  const gap = 1.8;
  for (let zz = za; zz + sl <= zb - 2; zz += sl + gap) {
    mesh(g, cylGeo(1.55, 1.55, sl, 24), m.whitePlain, 0, 0, zz + sl / 2, { rx: Math.PI / 2 });
    for (const e of [zz + 0.2, zz + sl - 0.2]) mesh(g, cylGeo(1.68, 1.68, 0.35, 24), m.gold, 0, 0, e, { rx: Math.PI / 2, shadow: false });
    mesh(g, boxGeo(0.5, 0.1, sl - 1), m.gun, 0, 1.56, zz + sl / 2, { shadow: false });
  }
  mesh(g, boxGeo(0.8, 0.5, zb - za), m.gun, 0, -1.55, (za + zb) / 2);
  // Two coils spiralling round the barrel; they turn so the spiral runs forward.
  const coils = dynamic(new THREE.Group());
  g.add(coils);
  const turns = Math.round((zb - 2 - za) / 3.2);
  for (const ph of [0, Math.PI]) {
    mesh(coils, cg(`flagshipCoil${za},${zb},${ph}`, () => new THREE.TubeGeometry(new Helix(1.95, za + 0.5, zb - 2, turns, ph), turns * 18, 0.13, 6)), m.coil, 0, 0, 0, { shadow: false });
  }
  anim.spin.push({ o: coils, speed: -2.4, axis: 'z' });
  // The muzzle: a flared collar, four claws, the core blazing between them.
  mesh(g, cylGeo(2.3, 1.6, 2.6, 24), m.white, 0, 0, z1 - 2.2, { rx: Math.PI / 2 });
  mesh(g, cylGeo(2.4, 2.4, 0.3, 24), m.gold, 0, 0, z1 - 0.95, { rx: Math.PI / 2, shadow: false });
  mesh(g, cylGeo(1.6, 1.6, 0.1, 24), m.core, 0, 0, z1 - 0.8, { rx: Math.PI / 2, shadow: false });
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    const cx = Math.cos(a);
    const cy = Math.sin(a);
    bar(g, m.gun, v3(cx * 1.9, cy * 1.9, z1 - 1.2), v3(cx * 2.2, cy * 2.2, z1 + 1.0), 0.5, 0.42, true);
    bar(g, m.gold, v3(cx * 2.2, cy * 2.2, z1 + 1.0), v3(cx * 1.1, cy * 1.1, z1 + 2.4), 0.4, 0.34, true);
    bar(g, m.edge, v3(cx * 1.72, cy * 1.72, z1 - 0.9), v3(cx * 1.9, cy * 1.9, z1 + 0.9), 0.14, 0.1);
  }
  mesh(g, sphereGeo(0.9, 16), m.core, 0, 0, z1 + 0.8, { shadow: false });
  const star = dynamic(mesh(g, starGeo(8, 2.0, 0.25, 0.08), m.core, 0, 0, z1 + 0.8, { shadow: false }));
  anim.spin.push({ o: star, speed: 1.6, axis: 'z' });
  // The flare: a soft halo, a hot middle and a long streak across.
  const halo = glowSprite(0xffd27a, 7, 1.0);
  halo.position.set(0, 0, z1 + 1);
  g.add(halo);
  anim.pulse.push({ o: halo, base: 7, speed: 2.6, phase: 0 });
  const hot = glowSprite(0xfff6e0, 3.2, 2.2);
  hot.position.set(0, 0, z1 + 1.1);
  g.add(hot);
  anim.pulse.push({ o: hot, base: 3.2, speed: 5, phase: 1 });
  const streak = glowSprite(0xffe2a0, 1, 1.4);
  streak.position.set(0, 0, z1 + 1.2);
  g.add(streak);
  anim.flare.push({ o: streak, base: v3(20, 0.7, 1), speed: 2.6, phase: 0 });
  const ghost = glowSprite(0xff9a3a, 1.4, 0.8);
  ghost.position.set(0, 0, z1 - 5);
  g.add(ghost);
  anim.pulse.push({ o: ghost, base: 1.4, speed: 3.3, phase: 2 });
  return g;
}

/** Part 5: the star lance slung under the bow, and two more turrets on the bow. */
function lance(root: THREE.Object3D, m: Mats, anim: Anim): Turret[] {
  starLance(root, m, anim, -10, 50, LANCE_Y);
  return [-1, 1].map((s) => {
    const p = topPt(HULL_SECS, HULL_PROF, (s * 4.6) / secAt(HULL_SECS, 13.6)[0], 13.6, 0);
    mesh(root, rboxGeo(1.9, 0.6, 1.9, 0.15), m.gun, p.x, p.y + 0.1, p.z);
    return turret(root, m, p.x, p.y + 0.35, p.z, 0.72);
  });
}

// ---- Turrets ------------------------------------------------------------------------

/** A turret: a gunmetal base, a white head that turns (twin long barrels along +Z, gold coils), nine team lights on top, muzzle at the barrel tips. */
function turret(parent: THREE.Object3D, m: Mats, x: number, y: number, z: number, s = 1): Turret {
  const root = new THREE.Group();
  root.position.set(x, y, z);
  root.scale.setScalar(s);
  parent.add(root);
  mesh(root, cylGeo(0.95, 1.15, 0.45, 16), m.gun, 0, 0.22, 0);
  mesh(root, cylGeo(1.0, 1.0, 0.12, 16), m.edge, 0, 0.46, 0, { shadow: false });
  mesh(root, cylGeo(0.45, 0.6, 1.2, 12), m.whitePlain, 0, 1.05, 0);
  mesh(root, cylGeo(0.66, 0.66, 0.16, 14), m.gold, 0, 1.6, 0, { shadow: false });
  const head = dynamic(new THREE.Group());
  head.position.y = 2.05;
  root.add(head);
  mesh(head, rboxGeo(1.4, 0.82, 1.6, 0.3), m.whitePlain, 0, 0, 0);
  mesh(head, rboxGeo(1.46, 0.2, 1.2, 0.06), m.gun, 0, 0.18, -0.1, { shadow: false });
  mesh(head, rboxGeo(0.7, 0.3, 0.6, 0.1), m.gun, 0, 0.5, -0.35);
  mesh(head, sphereGeo(0.13, 8), m.core, 0, 0.68, -0.35, { shadow: false });
  TEAM.forEach((_, k) => mesh(head, boxGeo(0.1, 0.06, 0.1), m.team[k], (k - 4) * 0.13, 0.43, 0.45, { shadow: false }));
  for (const bx of [-0.32, 0.32]) {
    mesh(head, cylGeo(0.09, 0.13, 2.1, 10), m.steel, bx, 0.05, 1.3, { rx: Math.PI / 2 });
    mesh(head, cylGeo(0.19, 0.19, 0.5, 10), m.gun, bx, 0.05, 0.82, { rx: Math.PI / 2, shadow: false });
    for (const zz of [1.35, 1.65, 1.95]) mesh(head, cylGeo(0.15, 0.15, 0.08, 10), m.coil, bx, 0.05, zz, { rx: Math.PI / 2, shadow: false });
    mesh(head, sphereGeo(0.15, 10), m.core, bx, 0.05, 2.36, { shadow: false });
  }
  mesh(head, boxGeo(0.4, 0.14, 0.05), m.edge, 0, 0.18, 0.81, { shadow: false });
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.05, 2.5);
  head.add(muzzle);
  return { root, head, muzzle };
}

// ---- The ship -----------------------------------------------------------------------

function animate(anim: Anim, m: Mats, dt: number, t: number) {
  for (const s of anim.spin) s.o.rotation[s.axis] += s.speed * dt;
  for (const b of anim.blink) b.m.visible = Math.sin(t * 4 + b.phase) > -0.2;
  for (const p of anim.pulse) p.o.scale.setScalar(p.base * (1 + Math.sin(t * p.speed + p.phase) * 0.15));
  for (const p of anim.flare) {
    const k = 1 + Math.sin(t * p.speed + p.phase) * 0.12;
    p.o.scale.set(p.base.x * k, p.base.y * (2 - k), 1);
  }
  for (const p of anim.flames) {
    const f = 0.86 + Math.sin(t * 23 + p.phase) * 0.06 + Math.random() * 0.12;
    const w = 0.95 + Math.random() * 0.08;
    p.o.scale.set(w, w, f);
  }
  for (const row of anim.chase) {
    const n = row.length;
    const head = (t * 6) % (n + 2);
    row.forEach((l, i) => (l.visible = head - i >= 0 && head - i < 2));
  }
  for (const s of anim.shaders) s.uniforms.uTime.value = t;
  m.edge.color.setRGB(1, 0.79, 0.25).multiplyScalar(2.1 + Math.sin(t * 2.6) * 0.45);
  m.core.color.setRGB(1, 0.95, 0.78).multiplyScalar(2.6 + Math.sin(t * 3.1) * 0.5);
  m.coil.color.setRGB(1, 0.66, 0.2).multiplyScalar(1.5 + Math.sin(t * 7) * 0.5);
  m.grav.color.setRGB(1, 0.6, 0.18).multiplyScalar(2.1 + Math.sin(t * 1.7) * 0.6);
  m.shield.color.setRGB(0.5, 0.85, 1).multiplyScalar(2.0 + Math.sin(t * 3) * 0.7);
  m.port.color.setRGB(1, 0.76, 0.48).multiplyScalar(1.9 + Math.sin(t * 0.9) * 0.15);
}

/** THE FLAGSHIP. `parts`: how many of its parts they have built (0 to 5). */
export function build(parts: number): Dropship & { turrets: Turret[] } {
  const n = Math.max(0, Math.min(5, Math.floor(parts)));
  const root = new THREE.Group();
  // Everything rolls gently inside the root (the engine moves the root itself).
  const body = new THREE.Group();
  root.add(body);
  const m = makeMats();
  const anim = newAnim();
  const turrets: Turret[] = [];
  keel(body, m, anim);
  if (n >= 1) mainHull(body, m, anim);
  else {
    frame(body, m, anim);
    plainStern(body, m, KEEL_STERN, 8, -1.6);
  }
  if (n >= 2) engines(body, m, anim);
  else if (n >= 1) {
    for (const x of [-9, 0, 9]) mesh(body, cylGeo(1.4, 1.4, 0.1, 18), m.nozzle, x, -3.7, STERN - 0.5, { rx: Math.PI / 2, shadow: false });
  }
  if (n >= 3) turrets.push(...hangars(body, m, anim));
  if (n >= 4) turrets.push(...shield(body, m, anim));
  if (n >= 5) turrets.push(...lance(body, m, anim));
  mergeStatic(body);
  return {
    root,
    turrets,
    update(dt: number, t: number) {
      animate(anim, m, dt, t);
      body.rotation.z = Math.sin(t * 0.4) * 0.012 + Math.sin(t * 1.1) * 0.003;
      body.rotation.x = Math.sin(t * 0.33 + 1) * 0.004;
    },
  };
}

/** One part on its own, for the bay's turntable (0 main hull … 4 star lance), about 6 units across on y = 0. */
export function partModel(part: number): THREE.Group {
  const p = Math.max(0, Math.min(4, Math.floor(part)));
  const m = makeMats();
  const anim = newAnim();
  const inner = new THREE.Group();
  if (p === 0) {
    mainHull(inner, m, anim);
  } else if (p === 1) {
    // Three gravity engines on a piece of the thrust frame.
    for (const [x, y, r, z] of ENGINES.slice(0, 3)) gravEngine(inner, m, anim, x, y, z - STERN, r, 7, 10 + r * 2);
    mesh(inner, rboxGeo(24, 1.4, 3.2, 0.3), m.gun, 0, -7.2, 0);
    mesh(inner, boxGeo(24.2, 0.16, 3.0), m.gold, 0, -6.5, 0, { shadow: false });
  } else if (p === 2) {
    // Two hangar wings back to back, so the open bays show from both sides.
    hangar(inner, m, anim, 1, 0.3);
    hangar(inner, m, anim, -1, -0.3);
    turret(inner, m, 0, -1.2, -21.4, 0.85);
  } else if (p === 3) {
    shieldRing(inner, m, anim, 0, 0, 9, 0.55);
    const bubble = new THREE.Mesh(cg('flagshipBubble', () => new THREE.SphereGeometry(1, 64, 40)), shieldFilm(anim, 0.7));
    bubble.scale.setScalar(9);
    bubble.renderOrder = 4;
    inner.add(dynamic(bubble));
  } else {
    starLance(inner, m, anim, -10, 24, 0);
    mesh(inner, rboxGeo(6.6, 0.8, 4.4, 0.2), m.white, 0, 3.6, -4);
    turret(inner, m, 0, 4.0, -4, 0.8);
  }
  mergeStatic(inner);
  const box = new THREE.Box3();
  inner.updateMatrixWorld(true);
  inner.traverse((o) => {
    const mm = o as THREE.Mesh;
    if (!mm.isMesh || (mm.material as THREE.Material).transparent) return;
    box.expandByObject(mm);
  });
  const size = box.getSize(new THREE.Vector3());
  const k = 6 / Math.max(size.x, size.z, size.y);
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
