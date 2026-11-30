import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Dropship } from '../dropship';
import { glowSprite, mesh } from '../kit';
import type { Turret } from '../moon';

/**
 * PIXEL's block cruiser: a starship built out of nothing but chunky glowing
 * cubes, like a toy made of building blocks, in PIXEL's cyan and deep blue
 * with white highlights and magenta and yellow accents. The robot stands on
 * a flat deck of square tiles, on a stepped, blocky hull. Each part he builds
 * adds more blocks:
 *
 *   1. Block hull: the stepped voxel hull round and under the deck, a low blocky prow, magenta and yellow stripes, pixel thrusters.
 *   2. Pixel wings: wide stepped wings like an 8-bit sprite, running lights chasing along their edges.
 *   3. Data sails: two tall grids of glowing see-through squares at the sides, flickering in patterns like screens.
 *   4. Glitch shield: a ring of loose blocks orbiting the ship, flickering and snapping about, and two block turrets.
 *   5. Byte cannons: two chunky cannons beside the prow, barrels of stacked cubes round a pulsing magenta core, and two more turrets.
 *
 * Every cube is an instance of one of three instanced meshes per group (lit
 * blocks with a colour each, glowing blocks, and see-through glowing ones),
 * so the whole ship is a handful of draw calls. A ripple of brightness runs
 * along the hull from the nose to the stern.
 *
 * Rig space: the robot's feet at the origin on the deck (y = 0), +Z forward,
 * +X to his left. Nothing tall right in front of him: he shoots forward and up.
 */

// ---- Caches (geometry is shared, never freed) ----------------------------------------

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
/** A lit block: a cube with softly bevelled edges, so every block catches a highlight. */
const blockGeo = () => cg('blockshipBlock', () => new RoundedBoxGeometry(1, 1, 1, 1, 0.075));
/** A glowing block: a plain cube. */
const cubeGeo = () => boxGeo(1, 1, 1);

// ---- Layout -------------------------------------------------------------------------

/** Deck: 9 tiles across (x -4.5 … 4.5), 20 long. */
const DECK_HW = 4.5;
const DECK_BACK = -12;
const DECK_FRONT = 8;
/** The top of the hull beside the deck (a step down from the tiles). */
const HULL_TOP = -0.3;

// PIXEL's colours.
const CYAN = 0x10a8dc;
const SKY = 0x48cdf2;
const BLUE = 0x1232a8;
const DEEP = 0x0c1c6a;
const NAVY = 0x081236;
const WHITE = 0xcfdfe8;
const MAGENTA = 0xd81c96;
const YELLOW = 0xeaa60c;
const G_CYAN = 0x35e0ff;
const G_EYE = 0x9fefff;
const G_MAGENTA = 0xff3fc8;
const G_YELLOW = 0xffd23a;
const G_WHITE = 0xe8f8ff;

// ---- Blocks -------------------------------------------------------------------------

/** What a block does each frame. */
const PLAIN = 0; // lit by the ripple running along the hull
const DECK = 1; // a deck tile: a fainter ripple
const STEADY = 2; // never changes
const CHASE = 3; // a running light: p0 its place in the row, p1 the row's length
const PULSE = 4; // breathes: p0 its phase
const BLINK = 5; // on and off: p0 its phase
const CORE = 6; // a cannon's core: a pulse travelling forward, p0 its place along the barrel
const SAIL = 7; // a data sail's pixel: p0 column, p1 row, p2 rows, p3 which sail
const GLITCH = 8; // a loose block orbiting: p0 angle, p1 radius, p2 its seed, p3 speed (moves)
const EXHAUST = 9; // a thruster cube flying back and fading: p0 phase, p1 length, p2 rate (moves)
const MOVES = (r: number) => r === GLITCH || r === EXHAUST;

interface Vox { x: number; y: number; z: number; sx: number; sy: number; sz: number; col: number; k: number; role: number; p: [number, number, number, number] }

let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const hash2 = (a: number, b: number) => hash(a * 57.31 + b * 13.77);

type Size = number | [number, number, number];

/** Blocks collected while building one group, turned into instanced meshes by `flush`. */
class Blocks {
  solid: Vox[] = [];
  glow: Vox[] = [];
  clear: Vox[] = [];
  private vox(x: number, y: number, z: number, col: number, size: Size, role: number, p: number[], k: number): Vox {
    const [sx, sy, sz] = typeof size === 'number' ? [size, size, size] : size;
    return { x, y, z, sx, sy, sz, col, k, role, p: [p[0] ?? 0, p[1] ?? 0, p[2] ?? 0, p[3] ?? 0] };
  }
  /** A lit block, its colour varied a little so the cubes read one by one. */
  s(x: number, y: number, z: number, col: number, size: Size = 1, role = PLAIN, ...p: number[]) {
    this.solid.push(this.vox(x, y, z, col, size, role, p, 0.9 + rnd() * 0.17));
  }
  /** A glowing block (bright enough to bloom). */
  g(x: number, y: number, z: number, col: number, size: Size = 1, role = STEADY, ...p: number[]) {
    this.glow.push(this.vox(x, y, z, col, size, role, p, 1));
  }
  /** A see-through glowing block (added on top of what is behind it). */
  c(x: number, y: number, z: number, col: number, size: Size = 1, role = STEADY, ...p: number[]) {
    this.clear.push(this.vox(x, y, z, col, size, role, p, 1));
  }
  flush(parent: THREE.Object3D, m: Mats, anim: Anim) {
    const out: THREE.InstancedMesh[] = [];
    const add = (list: Vox[], geo: THREE.BufferGeometry, mat: THREE.Material, boost: number) => {
      if (!list.length) return;
      const c = makeCloud(list, geo, mat, boost);
      parent.add(c.mesh);
      anim.clouds.push(c);
      out.push(c.mesh);
    };
    add(this.solid, blockGeo(), m.solid, 1);
    add(this.glow, cubeGeo(), m.glow, 1.7);
    add(this.clear, cubeGeo(), m.clear, 1.25);
    if (out[0] && this.solid.length) {
      out[0].castShadow = true;
      out[0].receiveShadow = true;
    }
    for (const o of out) if ((o.material as THREE.Material).transparent) o.renderOrder = 2;
    this.solid = [];
    this.glow = [];
    this.clear = [];
    return out;
  }
}

// ---- Instanced clouds of blocks -----------------------------------------------------

/** Per block: x y z, sx sy sz, r g b, p0 p1 p2 p3. */
const STRIDE = 13;

interface Cloud { mesh: THREE.InstancedMesh; d: Float32Array; role: Uint8Array; n: number; moving: boolean }

const tmpCol = new THREE.Color();
const M4 = new THREE.Matrix4();
const P = new THREE.Vector3();
const S = new THREE.Vector3();
const Q = new THREE.Quaternion();
const AX = new THREE.Vector3();
const NOQ = new THREE.Quaternion();

function makeCloud(list: Vox[], geo: THREE.BufferGeometry, mat: THREE.Material, boost: number): Cloud {
  const n = list.length;
  const im = new THREE.InstancedMesh(geo, mat, n);
  im.castShadow = false;
  im.receiveShadow = false;
  im.userData.dynamic = true;
  const d = new Float32Array(n * STRIDE);
  const role = new Uint8Array(n);
  let moving = false;
  list.forEach((v, i) => {
    const o = i * STRIDE;
    tmpCol.set(v.col).multiplyScalar(boost * v.k);
    d.set([v.x, v.y, v.z, v.sx, v.sy, v.sz, tmpCol.r, tmpCol.g, tmpCol.b, ...v.p], o);
    role[i] = v.role;
    if (MOVES(v.role)) moving = true;
    im.setMatrixAt(i, M4.compose(P.set(v.x, v.y, v.z), NOQ, S.set(v.sx, v.sy, v.sz)));
  });
  im.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
  if (moving) {
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.frustumCulled = false;
  }
  const c = { mesh: im, d, role, n, moving };
  poseCloud(c, 0);
  return c;
}

/** The ripple of brightness running from the nose to the stern. */
const ripple = (z: number, t: number) => {
  const w = Math.max(0, Math.sin(-z * 0.42 - t * 2.6));
  return w * w * w * w * w * w * w * w;
};

/** A loose block of the glitch shield: circling, tumbling, and now and then snapping to a new spot. Returns its brightness. */
function poseGlitch(d: Float32Array, o: number, t: number) {
  const th0 = d[o + 9];
  const R = d[o + 10];
  const sd = d[o + 11];
  const sp = d[o + 12];
  const per = 2.4 + hash(sd) * 4;
  const tt = t + hash(sd + 1) * per;
  const k = Math.floor(tt / per);
  const since = tt - k * per;
  const th = th0 + t * sp + (hash2(sd, k) - 0.5) * 0.8;
  const rr = R * (1 + (hash2(sd, k + 13) - 0.5) * 0.14);
  P.set(
    Math.cos(th) * rr,
    d[o + 1] + R * 0.27 * Math.cos(2 * th) + Math.sin(t * 1.3 + sd) * 0.15 + (hash2(sd, k + 5) - 0.5) * R * 0.04,
    Math.sin(th) * rr,
  );
  Q.setFromAxisAngle(AX.set(hash(sd + 2) - 0.5, hash(sd + 3) - 0.2, hash(sd + 4) - 0.5).normalize(), t * (0.6 + hash(sd + 5)) + sd);
  const flash = since < 0.16;
  S.set(d[o + 3], d[o + 4], d[o + 5]).multiplyScalar(flash ? 1.45 : 1);
  const fl = Math.sin(t * 17 + sd * 3) * Math.sin(t * 6.3 + sd);
  return 0.65 + 0.5 * fl * fl + (fl > 0.86 ? 1 : 0) + (flash ? 1.4 : 0);
}

/** A thruster cube: flies back from the nozzle, shrinking and fading. Returns its brightness. */
function poseExhaust(d: Float32Array, o: number, i: number, t: number) {
  const ph = t * d[o + 11] + d[o + 9];
  const u = ph - Math.floor(ph);
  const cyc = Math.floor(ph);
  P.set(
    d[o] + (hash2(i, cyc) - 0.5) * 0.35 * u,
    d[o + 1] + (hash2(i + 7, cyc) - 0.5) * 0.35 * u,
    d[o + 2] - u * d[o + 10],
  );
  Q.copy(NOQ);
  S.set(d[o + 3], d[o + 4], d[o + 5]).multiplyScalar(1 - 0.72 * u);
  return Math.pow(1 - u, 1.6) * (0.85 + 0.3 * hash2(i, cyc + 3));
}

/** A data sail's pixel: which of three patterns is showing, and whether this pixel is lit in it. */
function sailPixel(col: number, row: number, rows: number, id: number, t: number) {
  const pattern = Math.floor(t / 5 + id * 2.5) % 3;
  let v: number;
  if (pattern === 0) {
    // Bits scrolling upwards.
    v = hash2(col + id * 31, row - Math.floor(t * 6)) > 0.62 ? 1 : 0.1;
  } else if (pattern === 1) {
    // Rain falling down each column.
    const head = (t * (5 + hash(col + id) * 4) + hash(col + 9 + id) * rows * 2) % (rows + 8);
    const dd = head - (rows - 1 - row);
    v = dd >= 0 && dd < 6 ? 1 - dd / 6.5 : 0.08;
  } else {
    // Equaliser bars.
    const level = rows * (0.45 + 0.4 * Math.sin(t * 3.1 + col * 0.9 + id) * Math.sin(t * 1.7 + col * 0.37));
    v = row < level ? (row > level - 1 ? 1.1 : 0.7) : 0.07;
  }
  // Now and then the whole screen glitches.
  if (hash2(Math.floor(t * 12), id) > 0.965) v *= 0.2;
  return v;
}

function poseCloud(c: Cloud, t: number) {
  const { d, role, n, mesh: im } = c;
  const col = im.instanceColor!.array as Float32Array;
  for (let i = 0; i < n; i++) {
    const o = i * STRIDE;
    const r = role[i];
    let f = 1;
    switch (r) {
      case PLAIN:
        f = 1 + 0.6 * ripple(d[o + 2], t);
        break;
      case DECK:
        f = 1 + 0.14 * ripple(d[o + 2], t);
        break;
      case CHASE: {
        const head = (t * 7) % (d[o + 10] + 5);
        const dd = head - d[o + 9];
        f = dd >= 0 && dd < 4 ? 1.9 - dd * 0.35 : 0.4;
        break;
      }
      case PULSE:
        f = 0.85 + 0.25 * Math.sin(t * 3 + d[o + 9]);
        break;
      case BLINK:
        f = Math.sin(t * 4 + d[o + 9]) > -0.2 ? 1.1 : 0.08;
        break;
      case CORE: {
        const w = Math.max(0, Math.sin(t * 5 - d[o + 9] * 0.8));
        f = 0.55 + 0.95 * w * w;
        break;
      }
      case SAIL:
        f = sailPixel(d[o + 9], d[o + 10], d[o + 11], d[o + 12], t);
        break;
      case GLITCH:
        f = poseGlitch(d, o, t);
        im.setMatrixAt(i, M4.compose(P, Q, S));
        break;
      case EXHAUST:
        f = poseExhaust(d, o, i, t);
        im.setMatrixAt(i, M4.compose(P, Q, S));
        break;
      default:
        break;
    }
    const j = i * 3;
    col[j] = d[o + 6] * f;
    col[j + 1] = d[o + 7] * f;
    col[j + 2] = d[o + 8] * f;
  }
  im.instanceColor!.needsUpdate = true;
  if (c.moving) im.instanceMatrix.needsUpdate = true;
}

// ---- Materials ----------------------------------------------------------------------

function makeMats() {
  const d = <M extends THREE.Material>(m: M) => {
    m.userData.disposable = true;
    return m;
  };
  return {
    solid: d(new THREE.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0.15, roughness: 0.5, clearcoat: 0.4, clearcoatRoughness: 0.3, emissive: 0x020c14 })),
    glow: d(new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })),
    clear: d(new THREE.MeshBasicMaterial({
      color: 0xffffff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    })),
    /** The dark inside of the hull, seen through the gaps between blocks. */
    inside: d(new THREE.MeshStandardMaterial({ color: 0x050a1e, metalness: 0.2, roughness: 0.8 })),
  };
}
type Mats = ReturnType<typeof makeMats>;

/** Things that move, collected while building. */
interface Anim {
  clouds: Cloud[];
  pulse: { o: THREE.Object3D; base: number; speed: number; phase: number }[];
}
const newAnim = (): Anim => ({ clouds: [], pulse: [] });

/** Keep this object (and everything under it) out of the merge: it moves. */
function dynamic<O extends THREE.Object3D>(o: O): O {
  o.userData.dynamic = true;
  return o;
}

/** Merge every static, opaque mesh into one mesh per material, to keep draw calls low (the block clouds are left alone). */
function mergeStatic(root: THREE.Object3D) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const groups = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[]; meshes: THREE.Mesh[] }>();
  const m4 = new THREE.Matrix4();
  const walk = (o: THREE.Object3D) => {
    if (o.userData.dynamic) return;
    for (const c of o.children) walk(c);
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || Array.isArray(m.material)) return;
    const mat = m.material as THREE.Material;
    if (mat.transparent || m.renderOrder !== 0) return;
    const src = m.geometry;
    if (!src.attributes.position || !src.attributes.normal) return;
    m4.multiplyMatrices(inv, m.matrixWorld);
    if (m4.determinant() < 0) return;
    let gr = groups.get(mat.uuid);
    if (!gr) {
      gr = { mat, geos: [], meshes: [] };
      groups.set(mat.uuid, gr);
    }
    const g = src.index ? src.toNonIndexed() : src.clone();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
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
    big.castShadow = false;
    big.receiveShadow = false;
    root.add(big);
  }
}

/** A soft glow that breathes. */
function halo(parent: THREE.Object3D, anim: Anim, color: number, size: number, x: number, y: number, z: number, boost = 1.4, speed = 3, phase = 0) {
  const sp = glowSprite(color, size, boost);
  sp.position.set(x, y, z);
  parent.add(sp);
  anim.pulse.push({ o: sp, base: size, speed, phase });
  return sp;
}

// ---- The deck -----------------------------------------------------------------------

/**
 * The deck: a clean floor of square tiles, pale blue and white in a checker,
 * deep blue round the edge, a blue lane with running lights to the bow, and
 * PIXEL's badge under his feet (a magenta frame round two glowing tiles).
 */
function deck(root: THREE.Object3D, m: Mats, b: Blocks) {
  for (let i = -4; i <= 4; i++) {
    for (let c = DECK_BACK; c < DECK_FRONT; c++) {
      const x = i;
      const z = c + 0.5;
      const ai = Math.abs(i);
      let col = (i + c) & 1 ? 0xa8c8de : 0x7fb4d6;
      const edge = ai === 4 || c === DECK_BACK || c === DECK_FRONT - 1;
      if (edge) col = (i + c) & 1 ? BLUE : 0x1a44c4;
      else if (i === 0 && c >= 2) col = DEEP;
      else if (ai === 1 && c >= 2) col = 0xc4d6e4;
      if (ai <= 1 && c >= -2 && c <= 1) {
        if (i === 0 && (c === -1 || c === 0)) {
          b.g(x, -0.15, z, 0x2a9fc8, [0.94, 0.3, 0.94], PULSE, 0);
          continue;
        }
        col = ai === 1 && (c === -2 || c === 1) ? YELLOW : MAGENTA;
      }
      b.s(x, -0.15, z, col, [0.95, 0.3, 0.95], DECK);
    }
  }
  // Runway lights in the lane, chasing forward.
  const lane: number[] = [];
  for (let c = 2; c < DECK_FRONT - 1; c++) lane.push(c);
  lane.forEach((c, k) => b.g(0, 0.012, c + 0.5, G_CYAN, [0.3, 0.04, 0.3], CHASE, k, lane.length));
  // A row of small lights across the deck behind him.
  for (let i = -3; i <= 3; i++) b.g(i, 0.012, -4.5, G_MAGENTA, [0.22, 0.04, 0.22], PULSE, i * 0.7);
  // The dark plate under the tiles.
  mesh(root, boxGeo(DECK_HW * 2 - 0.1, 0.06, DECK_FRONT - DECK_BACK - 0.1), m.inside, 0, -0.31, (DECK_FRONT + DECK_BACK) / 2, { shadow: false });
}

/** Nothing built yet: the deck on a thin frame of blocks, a few spare cubes stacked at the stern. */
function frame(root: THREE.Object3D, b: Blocks, anim: Anim) {
  const y = -0.56;
  for (let c = DECK_BACK; c < DECK_FRONT; c++) {
    for (const i of [-4, 0, 4]) b.s(i, y, c + 0.5, i ? BLUE : DEEP, [0.94, 0.5, 0.94]);
  }
  for (const c of [DECK_BACK, -6, 0, DECK_FRONT - 1]) {
    for (let i = -3; i <= 3; i++) if (i) b.s(i, y, c + 0.5, DEEP, [0.94, 0.5, 0.94]);
  }
  // Spare blocks waiting at the stern.
  b.s(-1.5, -0.3, -12.6, BLUE, 0.95);
  b.s(-0.5, -0.3, -12.7, CYAN, 0.95);
  b.s(0.6, -0.3, -12.6, BLUE, 0.95);
  b.s(-1.0, 0.66, -12.65, SKY, 0.95);
  b.s(1.7, -0.45, -12.9, WHITE, 0.7);
  b.g(0.15, 0.55, -12.7, G_CYAN, 0.6, PULSE, 1);
  b.g(1.6, 0.12, -12.9, G_MAGENTA, 0.36, BLINK, 2);
  halo(root, anim, 0x35e0ff, 2.2, 0.15, 0.6, -12.7, 0.8, 2.5);
  // The deck's corners glow.
  for (const x of [-DECK_HW, DECK_HW]) for (const z of [DECK_BACK, DECK_FRONT]) b.g(x, -0.1, z, G_CYAN, 0.34, PULSE, x + z);
}

// ---- The hull -----------------------------------------------------------------------

/**
 * The hull as a grid of cells: x = i, z = c + 0.5, and layer k centred at
 * y = -0.8 - k (k = 0 the top layer, just under the deck tiles; negative k
 * stacks above it). Returns the occupied cells; `false` marks a cell that is
 * covered (by the deck or a rail) but not drawn.
 */
function hullCells() {
  const cells = new Map<string, boolean>();
  const key = (i: number, k: number, c: number) => `${i},${k},${c}`;
  const fill = (k: number, hw: number, c0: number, c1: number) => {
    for (let c = c0; c <= c1; c++) for (let i = -hw; i <= hw; i++) cells.set(key(i, k, c), true);
  };
  // The main body, stepping in towards the keel, the stern corners cut.
  fill(0, 6, -14, 7);
  fill(0, 5, -15, -15);
  fill(1, 6, -14, 7);
  fill(1, 5, -15, -15);
  fill(2, 5, -14, 7);
  fill(3, 3, -12, 6);
  fill(4, 1, -9, 3);
  // The prow: narrowing, and stepping down so it stays low in front of him.
  for (const [c, hw, k0, k1] of [[8, 5, 0, 2], [9, 4, 0, 2], [10, 3, 0, 2], [11, 3, 1, 2], [12, 2, 1, 2], [13, 2, 1, 2], [14, 1, 1, 2], [15, 0, 2, 2]]) {
    for (let k = k0; k <= k1; k++) fill(k, hw, c, c);
  }
  // The stepped cabin at the stern, behind him.
  fill(-1, 3, -15, -13);
  fill(-2, 2, -15, -14);
  fill(-3, 1, -15, -15);
  // Covered by the deck tiles and the rails beside them: not drawn.
  for (let c = DECK_BACK; c < DECK_FRONT; c++) for (let i = -5; i <= 5; i++) cells.set(key(i, -1, c), false);
  return { cells, has: (i: number, k: number, c: number) => cells.has(key(i, k, c)) };
}

function hull(root: THREE.Object3D, m: Mats, b: Blocks, anim: Anim) {
  const { cells, has } = hullCells();
  for (const [kk, real] of cells) {
    if (!real) continue;
    const [i, k, c] = kk.split(',').map(Number);
    const exposed = !has(i + 1, k, c) || !has(i - 1, k, c) || !has(i, k + 1, c) || !has(i, k - 1, c) || !has(i, k, c + 1) || !has(i, k, c - 1);
    if (!exposed) continue;
    const x = i;
    const y = -0.8 - k;
    const z = c + 0.5;
    const ai = Math.abs(i);
    const top = !has(i, k - 1, c);
    const side = !has(i + 1, k, c) || !has(i - 1, k, c);
    let col: number;
    if (k === -3) col = WHITE;
    else if (k === -2) {
      // PIXEL's eyes look out of the cabin.
      if (c === -14 && ai === 1) {
        b.g(x, y, z, G_EYE, 0.96, PULSE, i);
        continue;
      }
      col = CYAN;
    } else if (k === -1) col = top ? SKY : BLUE;
    else if (k === 0) {
      if (top && c >= 10 && (c + ai) % 3 === 0) col = YELLOW;
      else if (top) col = rnd() < 0.07 ? WHITE : (i + c) & 1 ? SKY : CYAN;
      else col = CYAN;
    } else if (k === 1) col = MAGENTA;
    else if (k === 2) {
      // Glowing windows along the sides.
      if (side && c % 3 === 0 && c > -14) {
        b.g(x, y, z, G_CYAN, 0.96, PULSE, c * 0.5);
        continue;
      }
      col = BLUE;
    } else if (k === 3) col = DEEP;
    else {
      if (!has(i, k + 1, c) && i === 0 && c % 2 === 0) {
        b.g(x, y, z, G_MAGENTA, 0.96, CHASE, c + 9, 13);
        continue;
      }
      col = NAVY;
    }
    b.s(x, y, z, col, 0.97);
  }
  // The dark inside, seen through the gaps between the blocks.
  for (const [k, hw, c0, c1] of [[0, 6, -14, 7], [1, 6, -14, 7], [2, 5, -14, 7], [3, 3, -12, 6], [4, 1, -9, 3], [-1, 3, -15, -13]]) {
    mesh(root, boxGeo(hw * 2 + 0.5, 0.8, c1 - c0 + 0.5), m.inside, 0, -0.8 - k, (c0 + c1) / 2 + 0.5, { shadow: false });
  }
  // A thin yellow stripe down each side, between the cyan and the magenta.
  for (const s of [-1, 1]) {
    for (let c = -14; c <= 7; c++) b.s(s * 6.52, -1.3, c + 0.5, YELLOW, [0.1, 0.22, 0.96]);
    for (let c = 8; c <= 10; c++) {
      const hw = c === 8 ? 5 : c === 9 ? 4 : 3;
      b.s(s * (hw + 0.52), -1.3, c + 0.5, YELLOW, [0.1, 0.22, 0.96]);
    }
  }
  // Low rails beside the deck: half blocks, every other one with a light on top chasing forward.
  for (const s of [-1, 1]) {
    for (let c = DECK_BACK; c < DECK_FRONT; c++) {
      b.s(s * 5, -0.05, c + 0.5, (c & 1) ? WHITE : SKY, [0.92, 0.5, 0.92]);
      if (!(c & 1)) b.g(s * 5, 0.24, c + 0.5, G_CYAN, [0.36, 0.08, 0.36], CHASE, (c - DECK_BACK) / 2, 10);
    }
  }
  // "PIXEL" spelled in glowing pixels on the foredeck, to read from behind him.
  const FONT: Record<string, string[]> = {
    P: ['111', '101', '111', '100', '100'],
    I: ['111', '010', '010', '010', '111'],
    X: ['101', '101', '010', '101', '101'],
    E: ['111', '100', '110', '100', '111'],
    L: ['100', '100', '100', '100', '111'],
  };
  const PXL = 0.25;
  'PIXEL'.split('').forEach((ch, li) => {
    FONT[ch].forEach((row, r) => {
      row.split('').forEach((bit, cc) => {
        if (bit !== '1') return;
        const colIdx = li * 4 + cc; // 0 … 18 across, left to right as he sees it
        const x = (9 - colIdx) * PXL; // his left is +X
        const z = 9.75 - r * PXL;
        b.g(x, HULL_TOP + 0.03, z, G_MAGENTA, [PXL * 0.86, 0.06, PXL * 0.86], PULSE, li);
      });
    });
  });
  // The prow's tip: a glowing nose block.
  b.g(0, -2.8, 16.1, G_CYAN, 0.6, BLINK, 0);
  halo(root, anim, 0x35e0ff, 1.8, 0, -2.8, 16.3, 1.2, 4);
  // Antenna light on the cabin.
  b.s(0, 2.45, -14.5, BLUE, [0.3, 0.5, 0.3]);
  b.g(0, 2.85, -14.5, G_MAGENTA, 0.36, BLINK, 1);
  thrusters(root, b, anim);
}

/** Three square thrusters at the stern, blowing glowing cubes out behind. */
function thrusters(root: THREE.Object3D, b: Blocks, anim: Anim, at: [number, number][] = [[-3, -1.8], [0, -1.8], [3, -1.8]], z = -15.3) {
  for (const [x, y] of at) {
    for (const dx of [-0.66, 0, 0.66]) {
      for (const dy of [-0.66, 0, 0.66]) {
        if (!dx && !dy) continue;
        b.s(x + dx, y + dy, z, dx && dy ? NAVY : DEEP, [0.64, 0.64, 0.6], STEADY);
      }
    }
    b.g(x, y, z + 0.1, G_WHITE, [0.7, 0.7, 0.4], PULSE, x);
    const N = 14;
    for (let k = 0; k < N; k++) {
      b.c(x, y, z - 0.4, k % 4 === 0 ? G_WHITE : k % 3 === 0 ? 0x4a7bff : G_CYAN, 0.62, EXHAUST, k / N + x * 0.13, 8, 1.1);
    }
    halo(root, anim, 0x35e0ff, 3.0, x, y, z - 0.6, 1.3, 7, x);
  }
}

// ---- Wings --------------------------------------------------------------------------

/** For each column of the wing (out from the hull): its front and back cells (z = c + 0.5). An 8-bit sprite of a swept wing, a notch at the back. */
const WING_FRONT = [3, 2, 1, 0, -1, -2, -4, -5, -6, -8, -9];
const WING_BACK = [-12, -12, -12, -11, -11, -12, -12, -11, -11, -10, -10];
const WING_Y = -0.8;

/** Part 2: wide stepped wings level with the top of the hull, running lights chasing out along the leading edges. */
function wings(root: THREE.Object3D, b: Blocks, anim: Anim, sides = [-1, 1], x0 = 7) {
  const n = WING_FRONT.length;
  for (const s of sides) {
    for (let col = 0; col < n; col++) {
      const x = s * (x0 + col);
      const f = WING_FRONT[col];
      const bk = WING_BACK[col];
      for (let c = bk; c <= f; c++) {
        const z = c + 0.5;
        if (c === f) {
          b.g(x, WING_Y, z, G_CYAN, 0.96, CHASE, col, n);
          continue;
        }
        let colr = (col + c) & 1 ? BLUE : DEEP;
        if (c === bk) colr = MAGENTA;
        else if (c === f - 2 && col > 0) colr = CYAN;
        else if (col >= 9) colr = WHITE;
        else if (col === 4 && c === -6) colr = YELLOW;
        else if (rnd() < 0.06) colr = SKY;
        b.s(x, WING_Y, z, colr, 0.97);
        // The stepped top on the inner part.
        if (col <= 3 && c > bk + 1 && c < f - 2) b.s(x, WING_Y + 0.75, z, c === f - 3 ? WHITE : (col + c) & 1 ? SKY : CYAN, [0.95, 0.5, 0.95]);
      }
      // A glowing yellow pixel under each column's trailing edge.
      if (col % 2 === 0) b.g(x, WING_Y - 0.56, bk + 0.5, G_YELLOW, [0.5, 0.12, 0.5], PULSE, col);
    }
    // The tip fin: a short stack, a blinking light on top.
    const tx = s * (x0 + n - 1);
    b.s(tx, WING_Y + 1, -9.5, BLUE, 0.97);
    b.s(tx, WING_Y + 2, -9.5, CYAN, 0.97);
    b.s(tx, WING_Y + 1, -8.5, SKY, [0.97, 0.97, 0.97]);
    b.g(tx, WING_Y + 2.7, -9.5, G_YELLOW, 0.44, BLINK, s * 2);
    halo(root, anim, 0xffd23a, 2.2, tx, WING_Y + 2.7, -9.5, 1.2, 3, s);
  }
}

// ---- Data sails ---------------------------------------------------------------------

const SAIL_COLS = 11;
const SAIL_ROWS = 13;

/** One data sail: a tall frame of blocks holding a grid of see-through glowing squares that flicker in patterns. Faces ±X, base at y = 0. */
function sail(parent: THREE.Object3D, m: Mats, anim: Anim, s: number, x: number, y: number, z: number, id: number) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.z = -s * 0.17;
  parent.add(g);
  const b = new Blocks();
  const pitch = 0.5;
  const z0 = -((SAIL_COLS - 1) / 2) * pitch;
  for (let j = 0; j < SAIL_COLS; j++) {
    for (let r = 0; r < SAIL_ROWS; r++) {
      const h = hash2(j + id * 17, r);
      const colr = r === SAIL_ROWS - 1 ? G_WHITE : h < 0.12 ? G_MAGENTA : h < 0.18 ? G_YELLOW : G_CYAN;
      b.c(0, 0.9 + r * pitch, z0 + j * pitch, colr, [0.05, 0.42, 0.42], SAIL, j, r, SAIL_ROWS, id);
    }
  }
  // The frame: two posts of small cubes, a bar of them along the top, a heavy base.
  const H = 0.9 + SAIL_ROWS * pitch;
  const zEnd = -z0 + 0.42;
  for (const zz of [-zEnd, zEnd]) {
    for (let yy = 0.25; yy < H; yy += 0.4) b.s(0, yy, zz, Math.round(yy / 0.4) % 2 ? BLUE : CYAN, 0.38);
    b.g(0, H + 0.1, zz, G_YELLOW, 0.36, PULSE, zz);
  }
  for (let zz = -zEnd + 0.4; zz < zEnd - 0.2; zz += 0.4) b.s(0, H, zz, WHITE, 0.36);
  for (let zz = -zEnd; zz <= zEnd + 0.01; zz += zEnd / 3) b.s(0, 0.25, zz, DEEP, [0.8, 0.5, (zEnd / 3) * 0.96]);
  b.g(0, H + 0.45, 0, G_MAGENTA, 0.32, BLINK, id * 2);
  b.flush(g, m, anim);
  halo(g, anim, 0x35e0ff, 4, 0, H / 2 + 0.4, 0, 0.22, 1.6, id);
  return g;
}

/** Part 3: a data sail on each side, out on the wing roots beside him and a little behind, leaning out. */
function sails(root: THREE.Object3D, m: Mats, anim: Anim) {
  for (const s of [-1, 1]) sail(root, m, anim, s, s * 7.6, HULL_TOP, -3.5, s > 0 ? 0 : 1);
}

// ---- Glitch shield ------------------------------------------------------------------

/** A ring of loose blocks circling at radius R round (0, y, z): saddle-shaped, low in front and behind (under his line of fire), high at the sides. */
function glitchRing(parent: THREE.Object3D, m: Mats, anim: Anim, R: number, y: number, z: number, n: number) {
  const g = dynamic(new THREE.Group());
  g.position.set(0, 0, z);
  parent.add(g);
  const b = new Blocks();
  for (let k = 0; k < n; k++) {
    const th = (k / n) * Math.PI * 2 + (rnd() - 0.5) * 0.12;
    const rr = R * (0.95 + rnd() * 0.1);
    const size = R * (0.025 + rnd() * 0.03);
    const sd = k * 3.7 + R;
    const sp = 0.12 + rnd() * 0.05;
    const pick = rnd();
    if (pick < 0.3) b.s(0, y, 0, pick < 0.15 ? BLUE : CYAN, size, GLITCH, th, rr, sd, sp);
    else b.g(0, y, 0, pick < 0.55 ? G_MAGENTA : pick < 0.85 ? G_CYAN : G_WHITE, size * 0.8, GLITCH, th, rr, sd, sp);
  }
  b.flush(g, m, anim);
  return g;
}

// ---- Turrets ------------------------------------------------------------------------

/** A block turret: a stepped base, a head that turns (two barrels of stacked cubes along +Z, glowing eyes), muzzle at the barrel tips. */
function turret(parent: THREE.Object3D, m: Mats, anim: Anim, x: number, y: number, z: number, s = 1): Turret {
  const root = new THREE.Group();
  root.position.set(x, y, z);
  root.scale.setScalar(s);
  parent.add(root);
  const b = new Blocks();
  for (const dx of [-0.33, 0.33]) for (const dz of [-0.33, 0.33]) b.s(dx, 0.2, dz, DEEP, [0.64, 0.4, 0.64]);
  b.s(0, 0.62, 0, BLUE, [0.86, 0.44, 0.86]);
  for (const dx of [-0.48, 0.48]) for (const dz of [-0.48, 0.48]) b.g(dx, 0.62, dz, G_MAGENTA, 0.16, PULSE, dx + dz);
  b.s(0, 1.04, 0, CYAN, [0.6, 0.42, 0.6]);
  b.s(0, 1.38, 0, WHITE, [0.96, 0.26, 0.96]);
  b.flush(root, m, anim);
  const head = dynamic(new THREE.Group());
  head.position.y = 1.95;
  root.add(head);
  const h = new Blocks();
  h.s(0, 0, -0.05, CYAN, [1.3, 0.8, 1.4]);
  h.s(0, 0.52, -0.25, WHITE, [0.8, 0.26, 0.8]);
  h.s(0, -0.47, -0.05, BLUE, [1.0, 0.16, 1.1]);
  for (const sx of [-1, 1]) h.s(sx * 0.72, -0.02, -0.15, BLUE, [0.16, 0.62, 1.0]);
  h.s(0, 0.05, -0.85, BLUE, [0.9, 0.5, 0.3]);
  for (const ex of [-0.3, 0.3]) h.g(ex, 0.16, 0.66, G_EYE, [0.24, 0.22, 0.08], PULSE, ex);
  h.g(0, 0.72, -0.25, G_MAGENTA, 0.18, BLINK, x);
  for (const bx of [-0.34, 0.34]) {
    for (let k = 0; k < 4; k++) h.s(bx, -0.14, 0.86 + k * 0.38, k % 2 ? WHITE : BLUE, 0.3);
    for (let k = 0; k < 3; k++) h.g(bx, -0.14, 1.05 + k * 0.38, G_CYAN, [0.36, 0.36, 0.07], CHASE, k, 3);
    h.g(bx, -0.14, 2.36, G_MAGENTA, 0.3, PULSE, bx);
  }
  h.flush(head, m, anim);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, -0.14, 2.55);
  head.add(muzzle);
  return { root, head, muzzle };
}

/** Part 4: the glitch shield, and a turret on each rail beside him, on a pad of blocks. */
function shield(root: THREE.Object3D, m: Mats, b: Blocks, anim: Anim): Turret[] {
  glitchRing(root, m, anim, 15, 0.4, -3, 60);
  return [-1, 1].map((s) => {
    for (const c of [3, 4]) b.s(s * 6, -0.05, c + 0.5, BLUE, [0.92, 0.5, 0.92]);
    b.g(s * 6.52, -0.05, 4, G_CYAN, [0.06, 0.2, 1.6], PULSE, s);
    return turret(root, m, anim, s * 5.5, 0.2, 4, 0.9);
  });
}

// ---- Byte cannons -------------------------------------------------------------------

/** A byte cannon: a chunky breech, a barrel of cube rings round a pulsing magenta core, a glowing muzzle. Breech at z = 0, pointing +Z. */
function byteCannon(parent: THREE.Object3D, m: Mats, anim: Anim, x: number, y: number, z: number, len = 9) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  const b = new Blocks();
  // The breech: big blocks, a cyan top, magenta vents on its sides.
  for (const dz of [0.5, 1.5, 2.5]) {
    b.s(0, -0.2, dz, BLUE, [1.4, 0.96, 0.97]);
    b.s(0, 0.5, dz, dz === 1.5 ? WHITE : CYAN, [1.2, 0.44, 0.97]);
    for (const sx of [-1, 1]) b.g(sx * 0.72, -0.2, dz, G_MAGENTA, [0.06, 0.3, 0.6], PULSE, dz * 2);
  }
  b.s(0, -0.2, -0.2, DEEP, [1.2, 0.8, 0.4]);
  // The barrel: rings of four cubes round the glowing core, a collar every third ring.
  const seg = 0.6;
  const n = Math.floor((len - 3) / seg);
  for (let k = 0; k < n; k++) {
    const zz = 3.3 + k * seg;
    const collar = k % 3 === 2;
    const sz = collar ? 0.5 : 0.34;
    const r = collar ? 0.46 : 0.42;
    const colr = collar ? WHITE : k % 2 ? BLUE : DEEP;
    b.s(0, r, zz, colr, sz);
    b.s(0, -r, zz, colr, sz);
    b.s(r, 0, zz, colr, sz);
    b.s(-r, 0, zz, colr, sz);
    if (collar) for (const [cx, cy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) b.s(cx * 0.4, cy * 0.4, zz, CYAN, 0.34);
    b.g(0, 0, zz, G_MAGENTA, [0.52, 0.52, collar ? 0.5 : 0.62], CORE, k);
  }
  // The muzzle: a frame of glowing cubes round the bright mouth.
  const mz = 3.3 + n * seg + 0.1;
  for (const [cx, cy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) b.g(cx * 0.48, cy * 0.48, mz, cx && cy ? G_YELLOW : G_MAGENTA, 0.4, PULSE, cx + cy);
  b.g(0, 0, mz, G_WHITE, 0.4, PULSE, 0);
  b.flush(g, m, anim);
  halo(g, anim, 0xff3fc8, 2.8, 0, 0, mz + 0.3, 1.4, 5);
  return g;
}

/** Part 5: a byte cannon on each side of the prow, and a turret riding on each breech. */
function cannons(root: THREE.Object3D, m: Mats, anim: Anim): Turret[] {
  return [-1, 1].map((s) => {
    byteCannon(root, m, anim, s * 5.2, -0.8, 9.0);
    return turret(root, m, anim, s * 5.2, -0.1, 10.0, 0.72);
  });
}

// ---- The ship -----------------------------------------------------------------------

function animate(anim: Anim, t: number) {
  for (const c of anim.clouds) poseCloud(c, t);
  for (const p of anim.pulse) p.o.scale.setScalar(p.base * (1 + Math.sin(t * p.speed + p.phase) * 0.15));
}

/** PIXEL's block cruiser. `parts`: how many of its parts he has built (0 to 5). */
export function build(parts: number): Dropship & { turrets: Turret[] } {
  const n = Math.max(0, Math.min(5, Math.floor(parts)));
  seed = 7;
  const root = new THREE.Group();
  // Everything bobs and banks gently inside the root (the engine moves the root itself).
  const body = new THREE.Group();
  root.add(body);
  const m = makeMats();
  const anim = newAnim();
  const turrets: Turret[] = [];
  const b = new Blocks();
  deck(body, m, b);
  if (n >= 1) hull(body, m, b, anim);
  else frame(body, b, anim);
  if (n >= 2) wings(body, b, anim);
  if (n >= 3) sails(body, m, anim);
  if (n >= 4) turrets.push(...shield(body, m, b, anim));
  if (n >= 5) turrets.push(...cannons(body, m, anim));
  b.flush(body, m, anim);
  mergeStatic(body);
  return {
    root,
    turrets,
    update(_dt: number, t: number) {
      animate(anim, t);
      body.position.y = Math.sin(t * 1.1) * 0.04;
      body.rotation.z = Math.sin(t * 0.55) * 0.02 + Math.sin(t * 1.3) * 0.005;
      body.rotation.x = Math.sin(t * 0.42 + 1) * 0.006;
    },
  };
}

/** One part on its own, for the bay's turntable (0 block hull … 4 byte cannons), about 6 units across on y = 0. */
export function partModel(part: number): THREE.Group {
  const p = Math.max(0, Math.min(4, Math.floor(part)));
  seed = 7 + p;
  const m = makeMats();
  const anim = newAnim();
  const inner = new THREE.Group();
  const b = new Blocks();
  if (p === 0) {
    deck(inner, m, b);
    hull(inner, m, b, anim);
  } else if (p === 1) {
    wings(inner, b, anim, [1], 0);
    for (let c = -12; c <= 3; c++) b.s(-1, WING_Y, c + 0.5, c & 1 ? CYAN : SKY, 0.97);
  } else if (p === 2) {
    sail(inner, m, anim, 1, 0, 0, 0, 0);
  } else if (p === 3) {
    turret(inner, m, anim, 0, 0.5, 0, 1);
    for (let i = -1; i <= 1; i++) for (let c = -1; c <= 1; c++) b.s(i * 0.9, 0.25, c * 0.9, (i + c) & 1 ? BLUE : DEEP, [0.86, 0.5, 0.86]);
    glitchRing(inner, m, anim, 3, 1.8, 0, 26);
  } else {
    byteCannon(inner, m, anim, 0, 0.7, -4.5);
    turret(inner, m, anim, 0, 1.4, -3.5, 0.72);
  }
  b.flush(inner, m, anim);
  mergeStatic(inner);
  const box = new THREE.Box3();
  inner.updateMatrixWorld(true);
  inner.traverse((o) => {
    const mm = o as THREE.Mesh;
    if (!mm.isMesh || (mm.material as THREE.Material).transparent) return;
    const im = mm as THREE.InstancedMesh;
    if (im.isInstancedMesh) {
      im.computeBoundingBox();
      box.union(im.boundingBox!.clone().applyMatrix4(im.matrixWorld));
    } else box.expandByObject(mm);
  });
  const size = box.getSize(new THREE.Vector3());
  const k = 6 / Math.max(size.x, size.z, size.y);
  const g = new THREE.Group();
  inner.scale.setScalar(k);
  inner.position.set(-((box.min.x + box.max.x) / 2) * k, -box.min.y * k, -((box.min.z + box.max.z) / 2) * k);
  g.add(inner);
  // The showroom has no update hook, so keep things moving here.
  let first: THREE.Mesh | undefined;
  inner.traverse((o) => {
    if (!first && (o as THREE.InstancedMesh).isInstancedMesh) first = o as THREE.Mesh;
  });
  if (first) first.onBeforeRender = () => animate(anim, performance.now() / 1000);
  return g;
}
