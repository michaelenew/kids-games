import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTex } from '../city';
import type { Dropship } from '../dropship';
import { cylGeo, glow, glowSprite, glowTexture, mesh, rboxGeo, sphereGeo, torusGeo } from '../kit';
import type { Turret } from '../moon';

/**
 * STRIKER's star cruiser: a sleek interstellar ship in STRIKER's yellow, for
 * the flight to another star. A wide flat manta: the railed deck on a broad
 * low hull, a forked arrowhead nose running on ahead of him, a slim outrigger
 * hull on each side. Each part he builds bolts on more:
 *
 *   1. Warp engines: big nacelles behind the outriggers, a centre engine, and a great warp ring turning at the stern.
 *   2. Star wings: wide swept manta wings, drooping a little, glowing yellow edges and a star at each tip.
 *   3. Star map dish: a dish turning on a mast behind him, a little hologram of the stars floating over it.
 *   4. Laser turrets: a laser turret on each outrigger.
 *   5. Nova cannon: a huge cannon cradled in the fork of the nose, and two more turrets.
 *
 * Rig space: the robot's feet at the origin on the deck (y = 0), +Z forward,
 * +X to his left. Nothing tall right in front of him: he shoots forward and up.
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
const STERN = -16;
const POD_X = 7.6;
const POD_Y = -1.25;
const WING_Y = -1.15;
const NOSE_Z = 8;
const YELLOW = 0xffd60a;
const GUN = 0x2f343f;

// ---- Textures -----------------------------------------------------------------------

/** A five-pointed star path, one point towards canvas-down (the nose). */
function starPath(g: CanvasRenderingContext2D, cx: number, cy: number, r: number, inner = 0.42) {
  g.beginPath();
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2 + Math.PI / 2;
    const rr = k % 2 ? r * inner : r;
    g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  g.closePath();
}

/**
 * The deck: pale armour plates, a yellow-and-dark hazard edge, a gunmetal
 * lane with yellow chevrons running to the nose, and a star badge in a
 * yellow ring under his feet. Canvas top is the back of the ship.
 */
function deckTexture() {
  return ct('cruiserDeck', () => canvasTex(DECK_HW * 2 * PX, (DECK_FRONT - DECK_BACK) * PX, (g) => {
    const W = DECK_HW * 2 * PX;
    const H = (DECK_FRONT - DECK_BACK) * PX;
    let seed = 11;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const P = PX * 2;
    for (let y = 0; y < H; y += P) {
      for (let x = -P / 2; x < W; x += P) {
        const v = 168 + Math.floor(rnd() * 20);
        g.fillStyle = `rgb(${v},${v + 2},${v + 8})`;
        g.fillRect(x, y, P, P);
        g.fillStyle = 'rgba(255,255,255,0.25)';
        g.fillRect(x + 3, y + 3, P - 6, 2);
        g.fillStyle = 'rgba(20,24,34,0.3)';
        g.fillRect(x + 3, y + P - 5, P - 6, 2);
        g.fillStyle = 'rgba(40,44,56,0.6)';
        for (const [bx, by] of [[7, 7], [P - 9, 7], [7, P - 9], [P - 9, P - 9]]) g.fillRect(x + bx, y + by, 3, 3);
      }
    }
    g.fillStyle = '#434957';
    for (let x = P / 2; x < W; x += P) g.fillRect(x - 1.5, 0, 3, H);
    for (let y = 0; y <= H; y += P) g.fillRect(0, y - 1.5, W, 3);
    const cx = W / 2;
    const cy = -DECK_BACK * PX;
    // The gunmetal lane to the nose, with yellow chevrons pointing forward.
    g.fillStyle = '#2c313c';
    g.fillRect(cx - PX * 1.1, cy + PX * 1.6, PX * 2.2, H - cy - PX * 1.6);
    g.fillStyle = '#ffd60a';
    g.fillRect(cx - PX * 1.1 - 4, cy + PX * 1.6, 4, H - cy - PX * 1.6);
    g.fillRect(cx + PX * 1.1, cy + PX * 1.6, 4, H - cy - PX * 1.6);
    for (let y = cy + PX * 2.4; y < H - PX * 0.6; y += PX * 1.25) {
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
    // The badge under his feet: a yellow ring, dark inside, a yellow star.
    g.fillStyle = '#ffd60a';
    g.beginPath();
    g.arc(cx, cy, PX * 1.75, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#1d2029';
    g.beginPath();
    g.arc(cx, cy, PX * 1.45, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#343a48';
    g.beginPath();
    g.arc(cx, cy, PX * 1.2, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#ffe14a';
    starPath(g, cx, cy, PX * 1.1);
    g.fill();
    // Little stars scattered on the plates behind him.
    g.fillStyle = 'rgba(255,214,10,0.85)';
    for (const [sx, sy] of [[1.1, 1.3], [7.7, 1.3], [1.1, 9.2], [7.7, 9.2]]) {
      starPath(g, sx * PX, sy * PX, PX * 0.42);
      g.fill();
    }
    // A cyan walkway line across, behind him.
    g.fillStyle = 'rgba(76,240,255,0.6)';
    g.fillRect(0, PX * 2.5, W, 6);
    // "STRIKER" across the bow, upside down on the canvas so it reads right from behind him.
    g.save();
    g.translate(cx, H - PX * 1.25);
    g.rotate(Math.PI);
    g.font = `bold ${PX * 0.95}px sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#ffd60a';
    g.strokeStyle = '#1b1e26';
    g.lineWidth = 5;
    g.strokeText('STRIKER', 0, 0);
    g.fillText('STRIKER', 0, 0);
    g.restore();
    // Hazard edge, yellow and dark.
    g.save();
    g.beginPath();
    g.rect(0, 0, W, H);
    g.rect(9, 9, W - 18, H - 18);
    g.clip('evenodd');
    g.fillStyle = '#ffd60a';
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

/** Panel lines for the yellow paint: long sleek plates with rivets (multiplies the paint). */
function plateTexture() {
  return ct('cruiserPlates', () => {
    const t = canvasTex(128, 128, (g) => {
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, 128, 128);
      g.fillStyle = 'rgba(40,28,0,0.4)';
      g.fillRect(0, 0, 128, 3);
      g.fillRect(0, 64, 128, 2);
      g.fillRect(0, 0, 3, 128);
      g.fillRect(84, 0, 2, 64);
      g.fillRect(44, 64, 2, 64);
      g.fillStyle = 'rgba(255,255,255,0.5)';
      g.fillRect(0, 3, 128, 2);
      g.fillStyle = 'rgba(40,28,0,0.45)';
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
  return ct('cruiserPlume', () => canvasTex(16, 128, (g) => {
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
    hull: d(new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, metalness: 0.4, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12, flatShading: true })),
    yellow: d(new THREE.MeshPhysicalMaterial({ color: YELLOW, map: plateTexture(), metalness: 0.4, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.12 })),
    yellowDark: d(new THREE.MeshPhysicalMaterial({ color: 0xd69a00, metalness: 0.5, roughness: 0.35, clearcoat: 0.8 })),
    gun: d(new THREE.MeshStandardMaterial({ color: GUN, metalness: 0.7, roughness: 0.38 })),
    dark: d(new THREE.MeshStandardMaterial({ color: 0x15171c, metalness: 0.6, roughness: 0.45 })),
    steel: d(new THREE.MeshStandardMaterial({ color: 0xaeb6c2, metalness: 0.8, roughness: 0.3 })),
    white: d(new THREE.MeshStandardMaterial({ color: 0xeef1f6, metalness: 0.2, roughness: 0.38 })),
    dish: d(new THREE.MeshStandardMaterial({ color: 0xeef1f6, metalness: 0.3, roughness: 0.35, side: THREE.DoubleSide })),
    deck: d(new THREE.MeshStandardMaterial({ map: deckTexture(), color: 0xdde1ea, metalness: 0.3, roughness: 0.6 })),
    deckSide: d(new THREE.MeshStandardMaterial({ color: 0x5e6472, metalness: 0.6, roughness: 0.4 })),
    edge: glow(YELLOW, 2.4),
    cyan: glow(0x4cf0ff, 2.4),
    beam: glow(0x4cc9f0, 2.4),
    core: glow(0xfff1b8, 2.8),
    red: glow(0xff4a3a, 2.6),
    hot: glow(0xff5dc8, 2.4),
    nozzle: glow(0xbfe6ff, 1.9),
    warp: glow(0x5ab4ff, 2.2),
    coil: glow(0x4cf0ff, 2.6),
  };
}
type Mats = ReturnType<typeof makeMats>;

/** Things that move, collected while building. */
interface Anim {
  spin: { o: THREE.Object3D; speed: number; axis: 'x' | 'y' | 'z' }[];
  blink: { m: THREE.Object3D; phase: number }[];
  pulse: { o: THREE.Object3D; base: number; speed: number; phase: number }[];
  flames: { o: THREE.Object3D; phase: number }[];
  chase: THREE.Object3D[][];
  holo: THREE.Material[];
}
const newAnim = (): Anim => ({ spin: [], blink: [], pulse: [], flames: [], chase: [], holo: [] });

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

/** A flat shape (x, z in the plane) extruded downwards from y = 0. */
function slab(key: string, pts: [number, number][], depth: number, bevel = 0.1) {
  return cg(key, () => {
    const s = new THREE.Shape();
    pts.forEach(([x, z], i) => (i ? s.lineTo(x, z) : s.moveTo(x, z)));
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1 });
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.22, uv.getY(i) * 0.22);
    geo.rotateX(Math.PI / 2);
    return geo;
  });
}

/** A flat star (x, y in its plane), `n` points, thin. */
function starGeo(n: number, r: number, inner: number, depth: number) {
  return cg(`cruiserStar${n},${r},${inner},${depth}`, () => {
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

// ---- The hull -----------------------------------------------------------------------

/** One ring of the manta cross-section: a wide flat top, a sharp chine, the belly tucking in underneath. */
function ringPts(hw: number, yt: number, yb: number): [number, number][] {
  const h = yt - yb;
  const half: [number, number][] = [[hw * 0.8, yt], [hw, yt - h * 0.3], [hw * 0.62, yb + h * 0.1], [hw * 0.28, yb]];
  return [...half, ...half.slice().reverse().map(([x, y]) => [-x, y] as [number, number])];
}

/**
 * A long low body lofted through cross-sections [z, half-width, top, bottom],
 * flat-shaded, coloured per band: yellow on top, gunmetal under the chine, a dark belly.
 */
function loft(key: string, secs: [number, number, number, number][], cols: number[]) {
  return cg(key, () => {
    const rings = secs.map(([z, hw, yt, yb]) => ringPts(hw, yt, yb).map(([x, y]) => v3(x, y, z)));
    const pos: number[] = [];
    const col: number[] = [];
    const c = new THREE.Color();
    const tri = (a: THREE.Vector3, b: THREE.Vector3, d: THREE.Vector3, hex: number) => {
      pos.push(a.x, a.y, a.z, b.x, b.y, b.z, d.x, d.y, d.z);
      c.setHex(hex);
      for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b);
    };
    const n = rings[0].length;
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
        if (back) tri(ctr, a, b, 0x1b1e26);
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
const HULL_COLS = [YELLOW, GUN, 0x1b1e26, 0x15171c, 0x1b1e26, GUN, YELLOW, 0xf2c800];

/** Posts and two glowing bars along a straight line: the deck rail. */
function rail(parent: THREE.Object3D, m: Mats, a: THREE.Vector3, b: THREE.Vector3, h = 1.0) {
  const len = a.distanceTo(b);
  const n = Math.max(1, Math.round(len / 2));
  for (let k = 0; k <= n; k++) {
    const p = a.clone().lerp(b, k / n);
    mesh(parent, boxGeo(0.22, h, 0.22), m.yellow, p.x, p.y + h / 2, p.z);
    mesh(parent, boxGeo(0.34, 0.16, 0.34), m.gun, p.x, p.y + 0.08, p.z, { shadow: false });
    mesh(parent, boxGeo(0.3, 0.12, 0.3), m.cyan, p.x, p.y + h + 0.04, p.z, { shadow: false });
  }
  bar(parent, m.beam, a.clone().setY(a.y + h * 0.42), b.clone().setY(b.y + h * 0.42), 0.07);
  bar(parent, m.steel, a.clone().setY(a.y + h), b.clone().setY(b.y + h), 0.12, 0.1);
}

/** A slim outrigger hull: a flattened spindle with a white nose, dark bands, a glowing strip on top. Stern at z = -13.5. */
function pod(parent: THREE.Object3D, m: Mats, x: number, y: number) {
  const g = new THREE.Group();
  g.position.set(x, y, 0);
  g.scale.y = 0.8;
  parent.add(g);
  const R = 1.3;
  const prof = (z0: number, z1: number, key: string) => cg(key, () => {
    // The whole spindle runs z -13.5 … 9; this cuts the slice z0 … z1 out of it.
    const r = (z: number) => (z < -12.5 ? 1.0 + (z + 13.5) * 0.3 : z < 0 ? R : R * Math.sqrt(Math.max(0, 1 - (z / 9) ** 2)));
    const pts: THREE.Vector2[] = [];
    for (let k = 0; k <= 14; k++) {
      const z = z0 + ((z1 - z0) * k) / 14;
      pts.push(new THREE.Vector2(Math.max(0.001, r(z)), z));
    }
    return new THREE.LatheGeometry(pts, 22).rotateX(Math.PI / 2);
  });
  mesh(g, prof(-13.5, 4.6, 'cruiserPodBody'), m.yellow, 0, 0, 0);
  mesh(g, prof(4.6, 9, 'cruiserPodNose'), m.white, 0, 0, 0);
  mesh(g, cylGeo(1.0, 1.0, 0.1, 22), m.dark, 0, 0, -13.48, { rx: Math.PI / 2, shadow: false });
  for (const [z, mat, w] of [[4.4, m.gun, 0.4], [-4, m.gun, 0.5], [-4.7, m.white, 0.3], [-12.3, m.gun, 0.5]] as [number, THREE.Material, number][]) {
    const rr = z > 0 ? R * Math.sqrt(1 - (z / 9) ** 2) : R;
    mesh(g, cylGeo(rr + 0.03, rr + 0.03, w, 22), mat, 0, 0, z, { rx: Math.PI / 2, shadow: false });
  }
  // A dark window strip along the top, cyan-lit, and a blinker on the nose.
  mesh(g, rboxGeo(0.7, 0.3, 4.2, 0.12), m.dark, 0, R - 0.08, 0);
  mesh(g, boxGeo(0.34, 0.1, 3.6), m.cyan, 0, R + 0.08, 0, { shadow: false });
  mesh(g, boxGeo(0.5, 0.1, 5), m.edge, 0, R - 0.02, -8.5, { shadow: false });
  return g;
}

function hull(root: THREE.Object3D, m: Mats, anim: Anim) {
  // The body: broad and low under the deck.
  const secs: [number, number, number, number][] = [
    [STERN, 4.6, -0.4, -2.3],
    [-14.5, 5.6, -0.15, -2.7],
    [-12, 5.9, -0.1, -2.8],
    [3, 5.9, -0.1, -2.7],
    [NOSE_Z + 1, 5.2, -0.2, -2.3],
  ];
  mesh(root, loft('cruiserHull', secs, HULL_COLS), m.hull, 0, 0, 0);
  // The forked nose: two long prongs, splayed a little, a cradle between them.
  const prong: [number, number, number, number][] = [
    [0, 2.3, -0.2, -2.3],
    [4, 2.0, -0.3, -2.05],
    [9, 1.25, -0.55, -1.7],
    [14, 0.25, -0.95, -1.3],
  ];
  const tips: THREE.Object3D[] = [];
  for (const s of [-1, 1]) {
    const p = new THREE.Group();
    p.position.set(s * 2.95, 0, NOSE_Z);
    p.rotation.y = s * 0.07;
    root.add(p);
    mesh(p, loft('cruiserProng', prong, HULL_COLS), m.hull, 0, 0, 0);
    // A white stripe and yellow lights running to the tip.
    bar(p, m.white, v3(0, -0.17, 0.6), v3(0, -0.9, 13.6), 0.5, 0.06);
    for (let i = 0; i < 4; i++) {
      const z = 2 + i * 2.8;
      mesh(p, boxGeo(1.5 - i * 0.3, 0.06, 0.3), m.edge, 0, -0.2 - z * 0.054 + 0.06, z, { shadow: false });
    }
    // The inside of the fork glows cyan.
    bar(p, m.cyan, v3(-s * 1.85, -0.3, 0.8), v3(-s * 0.22, -0.98, 13.8), 0.08, 0.1);
    tips.push(dynamic(mesh(p, sphereGeo(0.16, 8), m.red, 0, -1.05, 14.1, { shadow: false })));
  }
  tips.forEach((l, i) => anim.blink.push({ m: l, phase: i * 1.5 }));
  // The cradle in the fork: a dark trough with cyan lights.
  mesh(root, rboxGeo(1.7, 0.5, 5, 0.15), m.gun, 0, -1.9, NOSE_Z + 2.2);
  for (let i = 0; i < 3; i++) mesh(root, boxGeo(0.7, 0.08, 0.3), m.cyan, 0, -1.62, NOSE_Z + 1.4 + i * 1.3, { shadow: false });
  // The deck plate he stands on, with yellow lights round its edge.
  const W = DECK_HW * 2;
  const D = DECK_FRONT - DECK_BACK;
  const zc = (DECK_BACK + DECK_FRONT) / 2;
  mesh(root, cg('cruiserDeckTop', () => new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2)), m.deck, 0, 0, zc, { shadow: false }).receiveShadow = true;
  mesh(root, boxGeo(W + 0.2, 0.3, D + 0.2), m.deckSide, 0, -0.16, zc, { shadow: false });
  for (let z = DECK_BACK + 1; z < DECK_FRONT; z += 2) {
    for (const x of [-DECK_HW - 0.1, DECK_HW + 0.1]) mesh(root, boxGeo(0.12, 0.12, 0.5), m.edge, x, -0.12, z, { shadow: false });
  }
  // The shoulders: flat plates sweeping out to the outriggers, and the outriggers themselves.
  for (const s of [-1, 1]) {
    const pts: [number, number][] = [[s * 5.0, 7.5], [s * 7.4, 3.5], [s * 7.4, -13], [s * 5.0, -14.6]];
    mesh(root, slab(`cruiserShoulder${s}`, pts, 0.55, 0.1), m.yellow, 0, -0.62, 0);
    const inner: [number, number][] = [[s * 5.5, 4.2], [s * 6.5, 2.6], [s * 6.5, -12], [s * 5.5, -12.8]];
    mesh(root, slab(`cruiserShoulderIn${s}`, inner, 0.08, 0.03), m.gun, 0, -0.5, 0);
    bar(root, m.white, v3(s * 6.0, -0.47, -11.5), v3(s * 6.0, -0.47, 2.5), 0.3, 0.06);
    bar(root, m.edge, v3(s * 5.05, -0.6, 7.6), v3(s * 7.3, -0.6, 3.85), 0.14, 0.14);
    for (let k = 0; k < 4; k++) mesh(root, boxGeo(0.6, 0.08, 0.9), m.dark, s * 6.0, -0.44, -10 + k * 3.4, { shadow: false });
    pod(root, m, s * POD_X, POD_Y);
    const nose = dynamic(mesh(root, sphereGeo(0.14, 8), m.cyan, s * POD_X, POD_Y, 9.05, { shadow: false }));
    anim.blink.push({ m: nose, phase: 3 + s });
  }
  // Under the belly: a dark keel with blue lights.
  mesh(root, rboxGeo(3, 0.6, 20, 0.25), m.dark, 0, -2.75, -4);
  for (let i = 0; i < 6; i++) mesh(root, boxGeo(0.5, 0.15, 1.4), m.beam, 0, -3.08, -12 + i * 3.4, { shadow: false });
  // Rails down both sides, and short ones across the bow (a gap to shoot through).
  for (const s of [-1, 1]) {
    rail(root, m, v3(s * (DECK_HW - 0.25), 0, DECK_BACK + 0.6), v3(s * (DECK_HW - 0.25), 0, DECK_FRONT - 0.3));
    rail(root, m, v3(s * (DECK_HW - 0.25), 0, DECK_FRONT - 0.3), v3(s * 1.6, 0, DECK_FRONT - 0.3), 0.55);
  }
  // Runway lights in the lane, running forward one after another.
  for (const s of [-1, 1]) {
    const row: THREE.Object3D[] = [];
    for (let z = 2.4; z < DECK_FRONT - 0.6; z += 1.25) row.push(dynamic(mesh(root, boxGeo(0.28, 0.06, 0.28), m.cyan, s * 1.55, 0.03, z, { shadow: false })));
    anim.chase.push(row);
  }
  // The spine behind him: a low sleek ridge, white on top, with a dark cockpit band.
  mesh(root, rboxGeo(3.4, 1.2, 5.2, 0.4), m.yellow, 0, 0.4, DECK_BACK - 0.7);
  mesh(root, boxGeo(3.5, 0.14, 4.8), m.gun, 0, 0.66, DECK_BACK - 0.7, { shadow: false });
  mesh(root, rboxGeo(2.3, 0.9, 3.6, 0.35), m.white, 0, 1.3, DECK_BACK - 1.2);
  mesh(root, rboxGeo(2.36, 0.3, 1.2, 0.1), m.dark, 0, 1.4, DECK_BACK + 0.1);
  for (const s of [-1, 1]) mesh(root, boxGeo(0.3, 0.2, 2.4), m.cyan, s * 0.75, 1.76, DECK_BACK - 1.4, { shadow: false });
}

// ---- Engines ------------------------------------------------------------------------

/** A flame: three nested cones (blue outside, white in the middle), shock diamonds, a glow at the nozzle. Points down -Z. */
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
  const cone = (rr: number, l: number) => cg(`cruiserFlame${rr},${l}`, () => new THREE.ConeGeometry(rr, l, 20, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -l / 2));
  const layers: [number, number, number, number, number][] = [
    [r * 1.05, len, 0x3a8cff, 1.0, 0.42],
    [r * 0.75, len * 0.7, 0x9fd8ff, 1.1, 0.5],
    [r * 0.4, len * 0.42, 0xf2fbff, 1.3, 0.75],
  ];
  for (const [rr, l, c, b, o] of layers) {
    const f = new THREE.Mesh(cone(rr, l), pm(c, b, o));
    f.renderOrder = 2;
    plume.add(f);
  }
  for (let k = 1; k <= 3; k++) {
    const d = glowSprite(0xdff2ff, r * (1.1 - k * 0.2), 1.1 - k * 0.2);
    d.position.z = -len * 0.16 * k;
    plume.add(d);
  }
  const flare = glowSprite(0x9fd8ff, r * 4.2, 0.9);
  flare.position.z = -0.3;
  plume.add(flare);
  anim.flames.push({ o: plume, phase: Math.random() * 6 });
  return plume;
}

/** One engine: a housing, a dark bell glowing inside, and its flame. Nozzle at z = 0, pointing -Z. */
function engine(parent: THREE.Object3D, m: Mats, anim: Anim, x: number, y: number, z: number, r: number, len: number, flameLen: number) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  mesh(g, cylGeo(r, r * 0.92, len, 20), m.gun, 0, 0, len / 2, { rx: Math.PI / 2 });
  mesh(g, cylGeo(r * 1.06, r * 1.06, 0.3, 20), m.yellow, 0, 0, len * 0.3, { rx: Math.PI / 2, shadow: false });
  const bell = cg(`cruiserBell${r}`, () => {
    const pts: THREE.Vector2[] = [];
    for (let k = 0; k <= 8; k++) {
      const t = k / 8;
      pts.push(new THREE.Vector2(r * (0.66 + 0.42 * t * t), t * r * 1.2));
    }
    return new THREE.LatheGeometry(pts, 22).rotateX(-Math.PI / 2);
  });
  mesh(g, bell, m.dark, 0, 0, 0);
  mesh(g, cg(`cruiserBellIn${r}`, () => new THREE.LatheGeometry(
    Array.from({ length: 9 }, (_, k) => new THREE.Vector2(r * (0.64 + 0.42 * (k / 8) ** 2) - 0.05, (k / 8) * r * 1.2)), 22).rotateX(-Math.PI / 2).scale(-1, 1, 1)), m.nozzle, 0, 0, 0, { shadow: false });
  mesh(g, torusGeo(r * 1.08, 0.08, 24), m.warp, 0, 0, -r * 1.2, { shadow: false });
  mesh(g, cylGeo(r * 0.62, r * 0.62, 0.06, 20), m.core, 0, 0, -0.1, { rx: Math.PI / 2, shadow: false });
  const f = flame(g, anim, r * 1.0, flameLen);
  f.position.z = -r * 0.85;
  return g;
}

/** A warp nacelle behind an outrigger: a fat yellow drum with glowing blue slits, a canted tail fin, its engine. Front at z = -12.6. */
function nacelle(parent: THREE.Object3D, m: Mats, anim: Anim, x: number, y: number, flameK = 1, finSide = Math.sign(x) || 1) {
  const g = new THREE.Group();
  g.position.set(x, y, 0);
  parent.add(g);
  const R = 1.6;
  mesh(g, cylGeo(R, R, 5.6, 24), m.yellow, 0, 0, -16.2, { rx: Math.PI / 2 });
  // The cowl at the front: a dark collar with a glowing intake ring.
  mesh(g, cylGeo(1.2, R, 1.0, 24), m.gun, 0, 0, -12.9, { rx: Math.PI / 2 });
  mesh(g, torusGeo(1.32, 0.09, 24), m.warp, 0, 0, -12.5, { shadow: false });
  for (const z of [-13.7, -18.7]) mesh(g, cylGeo(R + 0.05, R + 0.05, 0.4, 24), m.gun, 0, 0, z, { rx: Math.PI / 2, shadow: false });
  mesh(g, cylGeo(R + 0.04, R + 0.04, 0.3, 24), m.white, 0, 0, -14.3, { rx: Math.PI / 2, shadow: false });
  // Warp coils showing through slits all round.
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
    mesh(g, boxGeo(0.34, 0.12, 3.0), m.warp, Math.cos(a) * (R + 0.01), Math.sin(a) * (R + 0.01), -16.6, { rz: a + Math.PI / 2, shadow: false });
    mesh(g, boxGeo(0.6, 0.1, 3.4), m.dark, Math.cos(a) * (R - 0.03), Math.sin(a) * (R - 0.03), -16.6, { rz: a + Math.PI / 2, shadow: false });
  }
  engine(g, m, anim, 0, 0, -20.6, 1.4, 1.7, 20 * flameK);
  // The tail fin, leaning outwards.
  const fin = new THREE.Group();
  fin.position.set(finSide * 0.5, R - 0.3, -14.2);
  fin.rotation.z = -finSide * 0.42;
  g.add(fin);
  mesh(fin, cg('cruiserFin', () => {
    const sh = new THREE.Shape();
    sh.moveTo(0, 0);
    sh.lineTo(4.6, 0);
    sh.lineTo(1.0, 3.3);
    sh.lineTo(-0.5, 3.3);
    sh.closePath();
    const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.26, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 1 });
    geo.translate(0, 0, -0.13);
    geo.rotateY(-Math.PI / 2);
    return geo;
  }), m.yellow, 0, 0, 0);
  bar(fin, m.edge, v3(0, 0.1, 4.5), v3(0, 3.28, 1.05), 0.12, 0.12);
  mesh(fin, boxGeo(0.34, 0.26, 1.7), m.gun, 0, 3.3, 0.25);
  mesh(fin, starGeo(5, 0.55, 0.45, 0.3), m.white, 0, 1.3, 1.5, { ry: Math.PI / 2, shadow: false });
  const tip = dynamic(mesh(fin, sphereGeo(0.15, 8), m.red, 0, 3.52, -0.4, { shadow: false }));
  anim.blink.push({ m: tip, phase: finSide * 2 });
  return g;
}

/** The warp ring: a dark hoop with yellow clamps, glowing sleeves racing round it, sparks orbiting inside. Its axis is Z. */
function warpRing(parent: THREE.Object3D, m: Mats, anim: Anim, x: number, y: number, z: number, R: number) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  mesh(g, cg(`cruiserHoop${R}`, () => new THREE.TorusGeometry(R, 0.3, 10, 48)), m.gun, 0, 0, 0);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    mesh(g, rboxGeo(0.9, 0.9, 0.9, 0.12), m.yellow, Math.cos(a) * R, Math.sin(a) * R, 0, { rz: a });
  }
  const sleeves = dynamic(new THREE.Group());
  g.add(sleeves);
  const arc = cg(`cruiserArc${R}`, () => new THREE.TorusGeometry(R, 0.37, 8, 10, Math.PI / 5));
  for (let k = 0; k < 5; k++) mesh(sleeves, arc, m.warp, 0, 0, 0, { rz: (k / 5) * Math.PI * 2, shadow: false });
  anim.spin.push({ o: sleeves, speed: 1.6, axis: 'z' });
  const sparks = dynamic(new THREE.Group());
  g.add(sparks);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    mesh(sparks, sphereGeo(0.2, 10), m.core, Math.cos(a) * (R - 0.75), Math.sin(a) * (R - 0.75), 0, { shadow: false });
    const sp = glowSprite(0x9fd8ff, 1.3, 1.4);
    sp.position.set(Math.cos(a) * (R - 0.75), Math.sin(a) * (R - 0.75), 0);
    sparks.add(sp);
  }
  anim.spin.push({ o: sparks, speed: -2.6, axis: 'z' });
  const halo = glowSprite(0x6fbaff, R * 2.6, 0.5);
  g.add(halo);
  anim.pulse.push({ o: halo, base: R * 2.6, speed: 2.4, phase: 0 });
  return g;
}

/** Part 1: a nacelle behind each outrigger, the centre engine, and the warp ring round it. */
function engines(root: THREE.Object3D, m: Mats, anim: Anim, flameK = 1) {
  const y = -1.45;
  const rz = STERN - 2.4;
  engine(root, m, anim, 0, y, STERN - 2.8, 1.35, 3.2, 22 * flameK);
  // The thrust frame, and the struts that hold the ring.
  mesh(root, rboxGeo(7.6, 2.2, 0.9, 0.3), m.gun, 0, y, STERN - 0.2);
  mesh(root, boxGeo(7.8, 0.16, 0.8), m.yellow, 0, -0.4, STERN - 0.2, { shadow: false });
  warpRing(root, m, anim, 0, y, rz, 3.3);
  for (const s of [-1, 1]) {
    nacelle(root, m, anim, s * POD_X, POD_Y, flameK);
    bar(root, m.steel, v3(s * 3.4, y, rz), v3(s * 6.2, POD_Y, rz + 0.6), 0.5, 0.36, true);
    bar(root, m.yellow, v3(s * 2.5, y + 2.1, rz), v3(s * 2.2, -0.5, STERN + 0.6), 0.34, 0.3, true);
    bar(root, m.yellow, v3(s * 2.5, y - 2.1, rz), v3(s * 2.2, -2.2, STERN + 0.6), 0.34, 0.3, true);
    bar(root, m.yellowDark, v3(s * 5.0, -0.9, -13.4), v3(s * 6.4, -1.0, -14.4), 1.6, 0.4, true);
  }
}

// ---- Wings --------------------------------------------------------------------------

/** The wing's outline (x out from its root, z), for the left side; the right is its mirror. A manta: swept, a notched trailing edge. */
const WING: [number, number][] = [[0, 5.6], [2.2, 4.2], [13.6, -7.4], [14.3, -11], [9.6, -9], [6.4, -13.2], [0, -11.6]];
const WING_ROOT = 8.0;
const WING_DROOP = 0.1;

/** Part 2: wide swept wings drooping a little, glowing yellow edges, a star turning at each tip. */
function wings(root: THREE.Object3D, m: Mats, anim: Anim, sides = [-1, 1]) {
  for (const s of sides) {
    const w = new THREE.Group();
    w.position.set(s * WING_ROOT, WING_Y, 0);
    w.rotation.z = -s * WING_DROOP;
    root.add(w);
    const pts = WING.map(([x, z]) => [s * x, z] as [number, number]);
    mesh(w, slab(`cruiserWing${s}`, pts, 0.36, 0.1), m.yellow, 0, 0, 0);
    // A gunmetal inset, a white band near the root, and a big white star painted on top.
    const inset: [number, number][] = [[s * 1.6, 2.6], [s * 2.6, 2.0], [s * 11.6, -7.2], [s * 9.4, -8.0], [s * 6.2, -11.4], [s * 1.6, -10.2]];
    mesh(w, slab(`cruiserWingIn${s}`, inset, 0.1, 0.04), m.gun, 0, 0.15, 0);
    bar(w, m.white, v3(s * 1.0, 0.13, 4.6), v3(s * 1.0, 0.13, -11.2), 0.5, 0.1);
    mesh(w, starGeo(5, 1.7, 0.42, 0.08), m.white, s * 5.0, 0.2, -4.6, { rx: Math.PI / 2, shadow: false });
    mesh(w, starGeo(5, 0.75, 0.42, 0.08), m.edge, s * 8.6, 0.2, -6.2, { rx: Math.PI / 2, shadow: false });
    // Glowing yellow leading edge and tip, on a dark lip.
    const le = [v3(0, 0.02, 5.7), v3(s * 2.3, 0.02, 4.3), v3(s * 13.75, 0.02, -7.4), v3(s * 14.45, 0.02, -11)];
    for (let k = 0; k + 1 < le.length; k++) {
      bar(w, m.gun, le[k].clone().setY(-0.2), le[k + 1].clone().setY(-0.2), 0.3, 0.36);
      bar(w, m.edge, le[k], le[k + 1], 0.18, 0.18);
    }
    // The notched trailing edge, in cyan.
    bar(w, m.cyan, v3(s * 14.2, 0.02, -11), v3(s * 9.6, 0.02, -9.1), 0.12, 0.08);
    bar(w, m.cyan, v3(s * 9.6, 0.02, -9.1), v3(s * 6.4, 0.02, -13.25), 0.12, 0.08);
    bar(w, m.cyan, v3(s * 6.4, 0.02, -13.25), v3(s * 0.6, 0.02, -11.7), 0.12, 0.08);
    // A light line along the span.
    bar(w, m.beam, v3(s * 2.0, 0.21, 1.2), v3(s * 12.4, 0.21, -8.8), 0.1, 0.05);
    // The tip: a small down-turned blade, and a four-pointed star turning on it.
    mesh(w, rboxGeo(0.3, 1.5, 3.4, 0.1), m.gun, s * 14.3, -0.6, -9.4, { rz: s * 0.25 });
    mesh(w, cylGeo(0.2, 0.2, 1.2, 10), m.steel, s * 14.4, 0.1, -11.4, { rx: Math.PI / 2, shadow: false });
    const star = dynamic(mesh(w, starGeo(4, 1.0, 0.3, 0.14), m.edge, s * 14.4, 0.1, -12.1, { shadow: false }));
    anim.spin.push({ o: star, speed: s * 1.4, axis: 'z' });
    const glowTip = glowSprite(0xffd60a, 2.4, 1.3);
    glowTip.position.set(s * 14.4, 0.1, -12.1);
    w.add(glowTip);
    anim.pulse.push({ o: glowTip, base: 2.4, speed: 3, phase: s });
  }
}

// ---- Star map dish ------------------------------------------------------------------

/** The hologram: a little spiral of stars in a faint globe, a route picked out between the bright ones. Turns slowly. */
function starMap(parent: THREE.Object3D, anim: Anim, r: number) {
  const g = dynamic(new THREE.Group());
  parent.add(g);
  const add = <M extends THREE.Material>(mat: M) => {
    mat.userData.disposable = true;
    anim.holo.push(mat);
    return mat;
  };
  let seed = 5;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pos: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color();
  for (let i = 0; i < 90; i++) {
    // Two spiral arms and a bright middle.
    const t = rnd();
    const a = t * 5.2 + (i % 2) * Math.PI + (rnd() - 0.5) * 0.5;
    const d = r * (0.08 + t * 0.9);
    pos.push(Math.cos(a) * d, (rnd() - 0.5) * r * 0.3 * (1 - t * 0.7), Math.sin(a) * d);
    c.setHex(rnd() < 0.3 ? 0xffe06a : rnd() < 0.5 ? 0xffffff : 0x6fe8ff).multiplyScalar(1.2 + rnd() * 1.2);
    col.push(c.r, c.g, c.b);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const stars = new THREE.Points(geo, add(new THREE.PointsMaterial({
    map: glowTexture(), size: r * 0.2, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  })));
  stars.renderOrder = 3;
  stars.frustumCulled = false;
  g.add(stars);
  // The route: a zig-zag between four bright stars, the last one the target.
  const way = [v3(-0.75, -0.1, 0.25), v3(-0.2, 0.12, -0.35), v3(0.3, -0.05, 0.2), v3(0.72, 0.16, -0.3)].map((p) => p.multiplyScalar(r));
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(way), add(new THREE.LineBasicMaterial({
    color: new THREE.Color(0xffd60a).multiplyScalar(1.6), transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  })));
  line.renderOrder = 3;
  g.add(line);
  way.forEach((p, i) => {
    const sp = glowSprite(i === way.length - 1 ? 0xff5dc8 : 0xffe06a, r * (i === way.length - 1 ? 0.6 : 0.36), 2);
    sp.position.copy(p);
    g.add(sp);
    if (i === way.length - 1) anim.pulse.push({ o: sp, base: r * 0.6, speed: 6, phase: 0 });
  });
  // The globe: three faint hoops.
  const hoopMat = add(new THREE.MeshBasicMaterial({
    color: new THREE.Color(0x4cf0ff).multiplyScalar(1.4), transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  }));
  const hoop = cg(`cruiserHolo${r}`, () => new THREE.TorusGeometry(r * 1.08, r * 0.018, 6, 40));
  for (const [rx, ry] of [[Math.PI / 2, 0], [0, 0], [0, Math.PI / 2]]) {
    const h = new THREE.Mesh(hoop, hoopMat);
    h.rotation.set(rx, ry, 0);
    h.renderOrder = 3;
    g.add(h);
  }
  g.rotation.z = 0.3;
  anim.spin.push({ o: g, speed: 0.5, axis: 'y' });
  return g;
}

/** The star map dish: a base and mast, a white dish turning on a yoke, and the hologram floating above in a beam of light. */
function dishMast(parent: THREE.Object3D, m: Mats, anim: Anim, x: number, y: number, z: number) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  mesh(g, cylGeo(1.0, 1.25, 0.45, 18), m.gun, 0, 0.22, 0);
  mesh(g, cylGeo(1.05, 1.05, 0.1, 18), m.edge, 0, 0.5, 0, { shadow: false });
  mesh(g, cylGeo(0.3, 0.46, 1.1, 12), m.yellow, 0, 1.05, 0);
  mesh(g, cylGeo(0.5, 0.5, 0.14, 14), m.white, 0, 1.55, 0, { shadow: false });
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 0.5;
    bar(g, m.steel, v3(Math.cos(a) * 0.95, 0.45, Math.sin(a) * 0.95), v3(Math.cos(a) * 0.3, 1.35, Math.sin(a) * 0.3), 0.1);
  }
  // Everything above the mast turns.
  const turn = dynamic(new THREE.Group());
  turn.position.y = 1.62;
  g.add(turn);
  mesh(turn, rboxGeo(0.8, 0.6, 0.8, 0.14), m.gun, 0, 0.3, 0);
  for (const s of [-1, 1]) mesh(turn, rboxGeo(0.14, 0.9, 0.5, 0.05), m.yellow, s * 0.47, 0.55, 0.1);
  mesh(turn, rboxGeo(0.5, 0.4, 0.7, 0.1), m.gun, 0, 0.35, -0.7);
  const dish = new THREE.Group();
  dish.position.set(0, 0.75, 0.55);
  dish.rotation.x = 1.0;
  turn.add(dish);
  const R = 1.45;
  mesh(dish, cg('cruiserDish', () => new THREE.LatheGeometry(
    Array.from({ length: 9 }, (_, k) => new THREE.Vector2(Math.max(0.001, (k / 8) * R), ((k / 8) ** 2) * 0.5)), 28)), m.dish, 0, 0, 0);
  mesh(dish, torusGeo(R, 0.06, 28), m.edge, 0, 0.5, 0, { rx: Math.PI / 2, shadow: false });
  mesh(dish, torusGeo(R * 0.6, 0.035, 24), m.gun, 0, 0.2, 0, { rx: Math.PI / 2, shadow: false });
  mesh(dish, cylGeo(0.3, 0.42, 0.3, 12), m.gun, 0, -0.1, 0);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    bar(dish, m.steel, v3(Math.cos(a) * R * 0.8, 0.33, Math.sin(a) * R * 0.8), v3(0, 1.15, 0), 0.05);
  }
  mesh(dish, cylGeo(0.12, 0.16, 0.3, 10), m.yellow, 0, 1.15, 0);
  mesh(dish, sphereGeo(0.13, 10), m.cyan, 0, 1.0, 0, { shadow: false });
  // The projector on top of the yoke, the beam, and the star map.
  mesh(turn, cylGeo(0.24, 0.34, 0.3, 12), m.white, 0, 0.72, -0.5);
  mesh(turn, cylGeo(0.18, 0.18, 0.06, 12), m.cyan, 0, 0.89, -0.5, { shadow: false });
  const beamMat = new THREE.MeshBasicMaterial({
    map: plumeTexture(), color: new THREE.Color(0x4cf0ff).multiplyScalar(1.2), transparent: true, opacity: 0.3,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });
  beamMat.userData.disposable = true;
  const beam = new THREE.Mesh(cg('cruiserHoloBeam', () => new THREE.CylinderGeometry(0.75, 0.12, 1.5, 16, 1, true)), beamMat);
  beam.position.set(0, 3.25, -0.5);
  beam.renderOrder = 2;
  g.add(dynamic(beam));
  const map = starMap(g, anim, 0.8);
  map.position.set(0, 4.1, -0.5);
  const halo = glowSprite(0x4cf0ff, 2.6, 0.5);
  halo.position.set(0, 4.1, -0.5);
  g.add(halo);
  anim.pulse.push({ o: halo, base: 2.6, speed: 2.5, phase: 1 });
  anim.spin.push({ o: turn, speed: 0.9, axis: 'y' });
  return g;
}

// ---- Turrets ------------------------------------------------------------------------

/** A laser turret: a base, a head that turns (twin long laser barrels along +Z), muzzle at the barrel tips. */
function turret(parent: THREE.Object3D, m: Mats, x: number, y: number, z: number, s = 1): Turret {
  const root = new THREE.Group();
  root.position.set(x, y, z);
  root.scale.setScalar(s);
  parent.add(root);
  mesh(root, cylGeo(0.95, 1.15, 0.45, 16), m.gun, 0, 0.22, 0);
  mesh(root, cylGeo(1.0, 1.0, 0.12, 16), m.edge, 0, 0.46, 0, { shadow: false });
  mesh(root, cylGeo(0.45, 0.6, 1.2, 12), m.yellow, 0, 1.05, 0);
  mesh(root, cylGeo(0.66, 0.66, 0.16, 14), m.white, 0, 1.6, 0, { shadow: false });
  const head = dynamic(new THREE.Group());
  head.position.y = 2.05;
  root.add(head);
  mesh(head, rboxGeo(1.3, 0.8, 1.5, 0.3), m.yellow, 0, 0, 0);
  mesh(head, rboxGeo(1.36, 0.18, 1.1, 0.06), m.gun, 0, 0.2, -0.1, { shadow: false });
  mesh(head, rboxGeo(0.7, 0.3, 0.6, 0.1), m.white, 0, 0.5, -0.3);
  mesh(head, sphereGeo(0.13, 8), m.hot, 0, 0.68, -0.3, { shadow: false });
  for (const bx of [-0.3, 0.3]) {
    mesh(head, cylGeo(0.09, 0.13, 2.0, 10), m.steel, bx, 0.05, 1.25, { rx: Math.PI / 2 });
    mesh(head, cylGeo(0.18, 0.18, 0.5, 10), m.gun, bx, 0.05, 0.8, { rx: Math.PI / 2, shadow: false });
    for (const zz of [1.3, 1.6, 1.9]) mesh(head, cylGeo(0.15, 0.15, 0.08, 10), m.coil, bx, 0.05, zz, { rx: Math.PI / 2, shadow: false });
    mesh(head, sphereGeo(0.15, 10), m.cyan, bx, 0.05, 2.26, { shadow: false });
  }
  mesh(head, boxGeo(0.4, 0.14, 0.05), m.cyan, 0, 0.18, 0.76, { shadow: false });
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.05, 2.4);
  head.add(muzzle);
  return { root, head, muzzle };
}

/** Part 4: a laser turret on each outrigger, on an armoured pad. */
function lasers(root: THREE.Object3D, m: Mats): Turret[] {
  return [-1, 1].map((s) => {
    mesh(root, rboxGeo(2.0, 0.5, 2.2, 0.15), m.gun, s * POD_X, -0.42, 3.4);
    mesh(root, boxGeo(2.1, 0.1, 0.3), m.edge, s * POD_X, -0.3, 4.4, { shadow: false });
    return turret(root, m, s * POD_X, -0.2, 3.4, 0.85);
  });
}

// ---- Nova cannon --------------------------------------------------------------------

/** The nova cannon: a breech, a long barrel with yellow rings and glowing coils, and three claws round a blazing nova at the muzzle. */
function novaCannon(parent: THREE.Object3D, m: Mats, anim: Anim, z0 = NOSE_Z + 0.4, z1 = 25, y = -1.05) {
  const L = z1 - z0;
  mesh(parent, rboxGeo(1.5, 1.1, 3.4, 0.25), m.yellow, 0, y, z0 + 1.7);
  mesh(parent, boxGeo(1.56, 0.14, 2.8), m.gun, 0, y + 0.42, z0 + 1.7, { shadow: false });
  for (const s of [-1, 1]) mesh(parent, boxGeo(0.1, 0.3, 2.6), m.cyan, s * 0.77, y, z0 + 1.7, { shadow: false });
  mesh(parent, cylGeo(0.42, 0.42, L, 18), m.steel, 0, y, z0 + L / 2, { rx: Math.PI / 2 });
  mesh(parent, cylGeo(0.56, 0.56, L * 0.4, 18), m.gun, 0, y, z0 + 3 + L * 0.2, { rx: Math.PI / 2 });
  // A white fairing on top of the barrel, a star on it.
  mesh(parent, rboxGeo(0.7, 0.3, L * 0.3, 0.12), m.white, 0, y + 0.5, z0 + 3.2 + L * 0.15);
  for (let k = 0; k < 5; k++) {
    const zz = z0 + 4.4 + k * (L - 7.4) / 4;
    mesh(parent, cylGeo(0.64, 0.64, 0.34, 18), m.yellow, 0, y, zz, { rx: Math.PI / 2, shadow: false });
    if (k === 4) break;
    const coil = dynamic(mesh(parent, torusGeo(0.52, 0.08, 20), m.coil, 0, y, zz + (L - 7.4) / 8, { shadow: false }));
    anim.pulse.push({ o: coil, base: 1, speed: 6, phase: -k * 0.9 });
  }
  // The muzzle: a flared collar, three claws, the nova burning between them.
  mesh(parent, cylGeo(0.95, 0.62, 1.5, 18), m.yellow, 0, y, z1 - 1.6, { rx: Math.PI / 2 });
  mesh(parent, cylGeo(1.0, 1.0, 0.22, 18), m.gun, 0, y, z1 - 0.8, { rx: Math.PI / 2, shadow: false });
  mesh(parent, cylGeo(0.7, 0.7, 0.08, 18), m.core, 0, y, z1 - 0.68, { rx: Math.PI / 2, shadow: false });
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + Math.PI / 2;
    const cx = Math.cos(a);
    const cy = Math.sin(a);
    bar(parent, m.gun, v3(cx * 0.85, y + cy * 0.85, z1 - 0.9), v3(cx * 0.95, y + cy * 0.95, z1 + 0.4), 0.3, 0.26, true);
    bar(parent, m.yellow, v3(cx * 0.95, y + cy * 0.95, z1 + 0.4), v3(cx * 0.5, y + cy * 0.5, z1 + 1.3), 0.24, 0.2, true);
    bar(parent, m.edge, v3(cx * 0.72, y + cy * 0.72, z1 - 0.6), v3(cx * 0.8, y + cy * 0.8, z1 + 0.35), 0.1, 0.08);
  }
  mesh(parent, sphereGeo(0.42, 14), m.core, 0, y, z1 + 0.35, { shadow: false });
  const star = dynamic(mesh(parent, starGeo(4, 1.25, 0.22, 0.06), m.core, 0, y, z1 + 0.35, { shadow: false }));
  anim.spin.push({ o: star, speed: 2.2, axis: 'z' });
  const nova = glowSprite(0xffe06a, 3.4, 1.5);
  nova.position.set(0, y, z1 + 0.4);
  parent.add(nova);
  anim.pulse.push({ o: nova, base: 3.4, speed: 4, phase: 0 });
}

/** Part 5: the nova cannon in the fork of the nose, and two more turrets on the prongs. */
function cannon(root: THREE.Object3D, m: Mats, anim: Anim): Turret[] {
  novaCannon(root, m, anim);
  return [-1, 1].map((s) => {
    mesh(root, rboxGeo(1.8, 0.5, 1.8, 0.15), m.gun, s * 3.25, -0.55, 12.4);
    return turret(root, m, s * 3.25, -0.34, 12.4, 0.72);
  });
}

// ---- The ship -----------------------------------------------------------------------

function animate(anim: Anim, m: Mats, dt: number, t: number) {
  for (const s of anim.spin) s.o.rotation[s.axis] += s.speed * dt;
  for (const b of anim.blink) b.m.visible = Math.sin(t * 4 + b.phase) > -0.2;
  for (const p of anim.pulse) p.o.scale.setScalar(p.base * (1 + Math.sin(t * p.speed + p.phase) * 0.15));
  for (const p of anim.flames) {
    const f = 0.86 + Math.sin(t * 27 + p.phase) * 0.06 + Math.random() * 0.14;
    const w = 0.94 + Math.random() * 0.1;
    p.o.scale.set(w, w, f);
  }
  for (const row of anim.chase) {
    const n = row.length;
    const head = (t * 6) % (n + 2);
    row.forEach((l, i) => (l.visible = head - i >= 0 && head - i < 2));
  }
  // The hologram flickers a little.
  const flick = 0.85 + Math.sin(t * 11) * 0.08 + Math.sin(t * 37) * 0.05;
  for (const h of anim.holo) h.opacity = ((h.userData.base as number | undefined) ?? (h.userData.base = h.opacity)) * flick;
  m.edge.color.setRGB(1, 0.84, 0.04).multiplyScalar(2.1 + Math.sin(t * 2.6) * 0.5);
  m.core.color.setRGB(1, 0.95, 0.72).multiplyScalar(2.5 + Math.sin(t * 3.1) * 0.5);
  m.coil.color.setRGB(0.3, 0.94, 1).multiplyScalar(2.0 + Math.sin(t * 7) * 0.8);
  m.warp.color.setRGB(0.3, 0.62, 1).multiplyScalar(1.9 + Math.sin(t * 4.2) * 0.6);
  m.beam.color.setRGB(0.3, 0.79, 0.94).multiplyScalar(2.3 + Math.sin(t * 9) * 0.3);
}

/** STRIKER's star cruiser. `parts`: how many of its parts he has built (0 to 5). */
export function build(parts: number): Dropship & { turrets: Turret[] } {
  const n = Math.max(0, Math.min(5, Math.floor(parts)));
  const root = new THREE.Group();
  // Everything banks gently inside the root (the engine moves the root itself).
  const body = new THREE.Group();
  root.add(body);
  const m = makeMats();
  const anim = newAnim();
  const turrets: Turret[] = [];
  hull(body, m, anim);
  if (n >= 1) engines(body, m, anim);
  else {
    // No engines yet: a plain stern plate glowing a little.
    mesh(body, rboxGeo(7.0, 1.9, 0.5, 0.15), m.gun, 0, -1.4, STERN - 0.2);
    mesh(body, cylGeo(0.9, 0.9, 0.1, 18), m.nozzle, 0, -1.4, STERN - 0.5, { rx: Math.PI / 2, shadow: false });
  }
  if (n >= 2) wings(body, m, anim);
  if (n >= 3) dishMast(body, m, anim, 0, 1.75, DECK_BACK - 1.6);
  if (n >= 4) turrets.push(...lasers(body, m));
  if (n >= 5) turrets.push(...cannon(body, m, anim));
  mergeStatic(body);
  return {
    root,
    turrets,
    update(dt: number, t: number) {
      animate(anim, m, dt, t);
      body.rotation.z = Math.sin(t * 0.55) * 0.022 + Math.sin(t * 1.3) * 0.006;
      body.rotation.x = Math.sin(t * 0.42 + 1) * 0.006;
    },
  };
}

/** One part on its own, for the bay's turntable (0 warp engines … 4 nova cannon), about 6 units across on y = 0. */
export function partModel(part: number): THREE.Group {
  const p = Math.max(0, Math.min(4, Math.floor(part)));
  const m = makeMats();
  const anim = newAnim();
  const inner = new THREE.Group();
  if (p === 0) {
    // One nacelle, roaring, with a warp ring of its own.
    nacelle(inner, m, anim, 0, 0, 0.4);
    warpRing(inner, m, anim, 0, 0, -16.4, 2.7);
  } else if (p === 1) {
    wings(inner, m, anim, [1]);
    pod(inner, m, POD_X, POD_Y);
  } else if (p === 2) {
    dishMast(inner, m, anim, 0, 0, 0);
  } else if (p === 3) {
    turret(inner, m, -1.9, 0.4, 0, 0.85);
    turret(inner, m, 1.9, 0.4, 0, 0.85);
    mesh(inner, rboxGeo(6.4, 0.4, 3.2, 0.12), m.yellow, 0, 0.2, 0);
    mesh(inner, boxGeo(6.5, 0.1, 0.3), m.edge, 0, 0.35, 1.5, { shadow: false });
  } else {
    novaCannon(inner, m, anim, -8, 7, 1.1);
    turret(inner, m, 2.4, 0, -5.4, 0.72);
    mesh(inner, boxGeo(2.6, 0.5, 5), m.gun, 0, 0.25, -5.6);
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
