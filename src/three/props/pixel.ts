import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { PropSpec } from '../nasa';
import type { Prop } from '../perseverance';

/**
 * PIXEL, the robot from inside the internet. It is made of glowing blocks and
 * nothing else: a big-headed little robot (two bright eyes, an antenna, a
 * glowing core in its belly, chunky arms and legs) which REBUILDS ITSELF block
 * by block into a small arrowhead starship (`morph(1)`): the same cubes fly to
 * new places, each on its own slightly late, slightly curved, spinning path.
 * The eye blocks become the cockpit, the core the engines, the antenna's tip
 * the light on the nose.
 *
 * Two instanced meshes draw all of it: the solid blocks (lit, a colour each)
 * and the glowing ones (unlit and bright enough to bloom). Nothing is
 * allocated per frame.
 *
 * The add-ons Sprocket bolts on (see NasaBot in nasa.ts) hang on `userData.rig`.
 * When PIXEL changes shape, the armor panels, laser, boosters and gadgets ride
 * along to where they belong on the ship (found by the names NasaBot gives its
 * parts; if those ever change they simply stay where they were).
 *
 * Model space: +Z forward, +X its left, the feet on y = 0. One block is 0.27 (before the spec scales it).
 */

const C = 0.27;
/** The ship's lower deck sits this high (its middle). */
const SHIP_Y = 0.5;

const CYAN = 0x10a8dc;
const SKY = 0x48cdf2;
const BLUE = 0x1232a8;
const NAVY = 0x050a26;
const WHITE = 0xcfdfe8;
const MAGENTA = 0xd81c96;
const YELLOW = 0xeaa60c;
/** The glowing blocks' colours (these are multiplied up until they bloom). */
const G_CYAN = 0x35e0ff;
const G_EYE = 0x9fefff;
const G_MAGENTA = 0xff3fc8;
const G_YELLOW = 0xffd23a;
const G_WHITE = 0xe8f8ff;

interface Block { x: number; y: number; z: number; col: number; sx: number; sy: number; sz: number; role: number }

const PLAIN = 0;
const EYE = 1;
const CORE = 2;
const GLITCH = 3;
const LAMP = 4;

function blk(x: number, y: number, z: number, col: number, s: number | [number, number, number] = 1, role = PLAIN): Block {
  const [sx, sy, sz] = typeof s === 'number' ? [s, s, s] : s;
  return { x, y, z, col, sx, sy, sz, role };
}

/** A robot block, from its cell: the feet's cells are y = 0. */
const rob = (x: number, y: number, z: number, col: number, s: number | [number, number, number] = 1, role = PLAIN) =>
  blk(x * C, (y + 0.5) * C, z * C, col, s, role);
/** A ship block, from its cell: the lower deck is y = 0, the nose at z = 6. */
const shp = (x: number, y: number, z: number, col: number, s: number | [number, number, number] = 1, role = PLAIN) =>
  blk(x * C, SHIP_Y + y * C, (z - 0.5) * C, col, s, role);

const rnd = (i: number, seed = 0) => {
  const v = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

// ---- The robot ---------------------------------------------------------------------------

/** The arms' middle, in cells from the centre line. */
const ARM = 2.7;
/** How far the neck lifts the head, in cells. */
const NECK = 0.6;

function robotSolids(): Block[] {
  const out: Block[] = [];
  // Legs, toes and heels, and the hips between them.
  for (const sx of [-1, 1]) {
    for (const y of [0, 1]) for (const z of [-0.5, 0.5]) out.push(rob(sx, y, z, y === 0 ? CYAN : BLUE));
    out.push(rob(sx, 0, 1.5, YELLOW), rob(sx, 0, -1.5, BLUE));
  }
  for (const z of [-0.5, 0.5]) out.push(rob(0, 1, z, NAVY, 0.9));
  // Body: three wide, three tall, two deep. The core (front, low, middle) is a glowing block.
  for (const x of [-1, 0, 1]) for (const y of [2, 3, 4]) for (const z of [-0.5, 0.5]) {
    if (z > 0 && y === 2 && x === 0) continue;
    let col = BLUE;
    if (x === 0 && z > 0) col = y === 4 ? WHITE : CYAN;
    else if (y === 2 && z > 0) col = MAGENTA;
    out.push(rob(x, y, z, col));
  }
  // The pack on its back.
  for (const x of [-0.5, 0.5]) for (const y of [3, 4]) out.push(rob(x, y, -1.5, y === 4 ? MAGENTA : BLUE));
  // Arms, a little way off the body: magenta shoulders, yellow hands.
  // (The forearms point forwards: the right one is its cannon.)
  for (const sx of [-1, 1]) for (const y of [2, 3, 4]) for (const z of [-0.5, 0.5]) {
    out.push(rob(sx * ARM, y, y === 2 ? z + 1 : z, y === 4 ? MAGENTA : y === 2 ? YELLOW : CYAN));
  }
  // Head: a hollow box five wide, four tall, three deep, with a dark screen for a face.
  // It sits on a short neck.
  for (const x of [-0.5, 0.5]) out.push(rob(x, 4.8, 0, BLUE, 0.9));
  for (let x = -2; x <= 2; x++) for (let y = 5; y <= 8; y++) for (let z = -1; z <= 1; z++) {
    if (Math.abs(x) < 2 && y > 5 && y < 8 && z === 0) continue;
    if (z === 1 && y === 7 && Math.abs(x) === 1) continue; // the eyes
    let col = CYAN;
    if (z === 1 && Math.abs(x) < 2 && (y === 6 || y === 7)) col = NAVY;
    else if (y === 8 && Math.abs(x) === 2) col = WHITE;
    else if (rnd(x * 7 + y * 13 + z * 29, 3) < 0.22) col = SKY;
    out.push(rob(x, y + NECK, z, col));
  }
  // Ears and the antenna's stalk.
  for (const sx of [-1, 1]) out.push(rob(sx * 3, 7 + NECK, 0, YELLOW), rob(sx * 3, 6 + NECK, 0, MAGENTA, 0.7));
  out.push(rob(0, 9 + NECK, 0, WHITE, 0.6));
  return out;
}

function shipSolids(): Block[] {
  const out: Block[] = [];
  // Lower deck: an arrowhead, the nose at z = 5 (the nose light goes on its tip), the wings widest at the back.
  const half = [2, 5, 5, 4, 3, 3, 2, 2, 1, 1, 0]; // z = -5 .. 5
  half.forEach((w, i) => {
    const z = i - 5;
    for (let x = -w; x <= w; x++) {
      let col = BLUE;
      if (z === 5) col = YELLOW;
      else if (z === 4) col = x === 0 ? WHITE : CYAN;
      else if (Math.abs(x) === w) col = z <= -3 && w === 5 ? MAGENTA : CYAN;
      else if (z === -5) col = NAVY;
      else if (x === 0) col = CYAN;
      out.push(shp(x, 0, z, col));
    }
  });
  // Upper hull, behind the cockpit.
  for (let z = -4; z <= 2; z++) for (let x = -1; x <= 1; x++) out.push(shp(x, 1, z, x === 0 ? WHITE : z === 2 ? SKY : CYAN));
  // Twin tail fins.
  for (const sx of [-1, 1]) {
    for (const z of [-4, -5]) for (const y of [1, 2]) out.push(shp(sx * 2, y, z, y === 2 ? MAGENTA : BLUE));
    out.push(shp(sx * 2, 3, -5, YELLOW));
  }
  // Keel.
  for (let z = -4; z <= 3; z++) out.push(shp(0, -1, z, NAVY));
  return out;
}

/** The glowing blocks, as [robot, ship] pairs. */
function glowPairs(): [Block, Block][] {
  const eye = G_EYE;
  const out: [Block, Block][] = [
    // Eyes -> the cockpit.
    [rob(-1, 7 + NECK, 1.12, eye, [0.86, 0.86, 0.9], EYE), shp(-0.5, 1, 3, 0x58c8f0, [1, 0.9, 1], EYE)],
    [rob(1, 7 + NECK, 1.12, eye, [0.86, 0.86, 0.9], EYE), shp(0.5, 1, 3, 0x58c8f0, [1, 0.9, 1], EYE)],
    // Smile -> a light bar across the nose.
    [rob(0, 5.95 + NECK, 1.5, eye, [1.5, 0.3, 0.16], LAMP), shp(0, 0.56, 3.5, eye, [2.2, 0.16, 0.5], LAMP)],
    // Core -> the engine.
    [rob(0, 2, 0.5, G_MAGENTA, 1, CORE), shp(0, 0, -6, G_MAGENTA, [2.4, 0.8, 0.8], CORE)],
    // Antenna tip -> the nose light.
    [rob(0, 9.75 + NECK, 0, G_MAGENTA, 0.8, LAMP), shp(0, 0, 5.9, G_MAGENTA, 0.7, LAMP)],
    // Hand lights (the right one is its cannon) -> the wing guns.
    [rob(-ARM, 2, 2.25, G_CYAN, 0.62, LAMP), shp(-3, 0, 0.8, G_CYAN, 0.6, LAMP)],
    [rob(ARM, 2, 2.25, G_CYAN, 0.62, LAMP), shp(3, 0, 0.8, G_CYAN, 0.6, LAMP)],
    // Knee lights -> wingtip lights.
    [rob(-1, 1, 1.1, G_YELLOW, [0.6, 0.6, 0.3], LAMP), shp(-5.7, 0, -3.5, G_YELLOW, [0.4, 0.6, 1.6], LAMP)],
    [rob(1, 1, 1.1, G_YELLOW, [0.6, 0.6, 0.3], LAMP), shp(5.7, 0, -3.5, G_YELLOW, [0.4, 0.6, 1.6], LAMP)],
    // Shoulder strips -> strips along the fins.
    [rob(-ARM - 0.56, 4, 0, G_CYAN, [0.14, 0.5, 1.5], LAMP), shp(-2.56, 1.5, -4.5, G_CYAN, [0.14, 0.3, 1.7], LAMP)],
    [rob(ARM + 0.56, 4, 0, G_CYAN, [0.14, 0.5, 1.5], LAMP), shp(2.56, 1.5, -4.5, G_CYAN, [0.14, 0.3, 1.7], LAMP)],
  ];
  // Loose, glitchy blocks: they hover off the robot; behind the ship they are its trail.
  const loose: [number[], number[]][] = [
    [[3.7, 5.6, 0.7], [5.6, 0.3, -5.8]],
    [[-3.7, 4.9, -0.5], [-5.6, 0.3, -5.8]],
    [[3.0, 10.1, -0.7], [4.2, 0.7, -6.9]],
    [[-3.2, 9.8, 0.6], [-4.2, 0.7, -6.9]],
    [[3.8, 1.3, 0.2], [1.0, 0.2, -7.4]],
    [[-3.7, 0.9, -0.6], [-1.0, 0.2, -7.4]],
    [[1.4, 10.6, -1.2], [2.3, 1.6, -6.9]],
    [[-1.3, 3.4, -2.8], [-2.3, 1.6, -6.9]],
  ];
  loose.forEach(([a, b], i) => {
    const s = 0.42 + (i % 3) * 0.1;
    const col = [G_CYAN, G_MAGENTA, G_YELLOW, G_WHITE][i % 4];
    out.push([rob(a[0], a[1], a[2], col, s, GLITCH), shp(b[0], b[1], b[2], col, s * 0.9, GLITCH)]);
  });
  return out;
}

// ---- A cloud of blocks: one instanced mesh that can be in two shapes -------------------------

const STRIDE = 26;
// Per block: 0-2 robot place, 3-5 ship place, 6-8 robot size, 9-11 ship size, 12-14 robot colour,
// 15-17 ship colour, 18 delay, 19-21 the way it swings out, 22-24 spin axis, 25 turns.

interface Cloud { mesh: THREE.InstancedMesh; d: Float32Array; role: Uint8Array; n: number }

let blockGeo: THREE.BufferGeometry | null = null;
function geo() {
  blockGeo ??= new RoundedBoxGeometry(C * 0.95, C * 0.95, C * 0.95, 1, C * 0.11);
  return blockGeo;
}

const tmpCol = new THREE.Color();

function cloud(pairs: [Block, Block][], mat: THREE.Material, boost: number, seed: number): Cloud {
  const n = pairs.length;
  const d = new Float32Array(n * STRIDE);
  const role = new Uint8Array(n);
  let top = 0.001;
  for (const [a] of pairs) top = Math.max(top, a.y);
  pairs.forEach(([a, b], i) => {
    const o = i * STRIDE;
    d.set([a.x, a.y, a.z, b.x, b.y, b.z, a.sx, a.sy, a.sz, b.sx, b.sy, b.sz], o);
    tmpCol.set(a.col).multiplyScalar(boost);
    d.set([tmpCol.r, tmpCol.g, tmpCol.b], o + 12);
    tmpCol.set(b.col).multiplyScalar(boost);
    d.set([tmpCol.r, tmpCol.g, tmpCol.b], o + 15);
    // The head goes first, the feet last (and the other way round coming back).
    d[o + 18] = 0.4 * (0.62 * (1 - a.y / top) + 0.38 * rnd(i, seed));
    // It swings out from the middle on the way, some more than others.
    let ox = (a.x + b.x) / 2;
    let oy = (a.y + b.y) / 2 - 1.1 + 0.5;
    let oz = (a.z + b.z) / 2;
    ox += (rnd(i, seed + 1) - 0.5) * 0.8;
    oy += (rnd(i, seed + 2) - 0.5) * 0.8;
    oz += (rnd(i, seed + 3) - 0.5) * 0.8;
    const len = Math.hypot(ox, oy, oz) || 1;
    const out = (0.35 + rnd(i, seed + 4) * 0.6) / len;
    d.set([ox * out, oy * out, oz * out], o + 19);
    let ax = rnd(i, seed + 5) - 0.5;
    let ay = rnd(i, seed + 6) - 0.5;
    let az = rnd(i, seed + 7) - 0.5;
    const al = Math.hypot(ax, ay, az) || 1;
    ax /= al; ay /= al; az /= al;
    d.set([ax, ay, az, rnd(i, seed + 8) < 0.35 ? 2 : 1], o + 22);
    role[i] = a.role;
  });
  const mesh = new THREE.InstancedMesh(geo(), mat, n);
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
  mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  // The blocks move a long way from where they started: never cull by the first shape's bounds.
  mesh.frustumCulled = false;
  return { mesh, d, role, n };
}

/** Pair each robot block with a ship place: left stays left, top goes to the front. */
function pairSolids(): [Block, Block][] {
  const a = robotSolids();
  const b = shipSolids();
  if (a.length !== b.length) console.warn(`pixel: ${a.length} robot blocks but ${b.length} ship places`);
  a.sort((p, q) => p.x - q.x || p.y - q.y || p.z - q.z);
  b.sort((p, q) => p.x - q.x || p.z - q.z || p.y - q.y);
  return a.map((p, i) => [p, b[i % b.length]]);
}

// ---- Where the add-ons go in each shape ------------------------------------------------------

type V3 = readonly [number, number, number];

const CHEST_Z = 1.0 * C + 0.012;
const ARM_X = (ARM + 0.5) * C + 0.012;
const LEG_X = 1.5 * C + 0.012;
const FIN_X = 2.5 * C + 0.012;
const DECK_Y = SHIP_Y + 1.5 * C + 0.012;
const WING_Y = SHIP_Y + 0.5 * C + 0.012;

const MUZZLE: V3 = [-ARM * C, 2.5 * C, 2.5 * C];
const BOOST: V3 = [0, 3.4 * C, -2 * C];
const SHOULDER: V3 = [ARM * C + 0.02, 5 * C + 0.14, -0.05];
const BACK: V3 = [0, 4.3 * C, -2.3 * C];

/** Each add-on's place on the ship: [x, y, z] and how it is turned (Euler x, y). */
const SHIP_SPOT: Record<string, { p: V3; rx: number; ry: number }> = {
  'plate:chest:1': { p: [0, DECK_Y, -1.5 * C], rx: -Math.PI / 2, ry: 0 },
  'plate:armL:1': { p: [3.5 * C, WING_Y, -3.6 * C], rx: -Math.PI / 2, ry: 0 },
  'plate:armR:1': { p: [-3.5 * C, WING_Y, -3.6 * C], rx: -Math.PI / 2, ry: 0 },
  'plate:legL:1': { p: [FIN_X, SHIP_Y + 1.5 * C, -5 * C], rx: 0, ry: Math.PI / 2 },
  'plate:legR:1': { p: [-FIN_X, SHIP_Y + 1.5 * C, -5 * C], rx: 0, ry: -Math.PI / 2 },
};
const SHIP_MUZZLE: V3 = [0, SHIP_Y - 0.5 * C - 0.09, 4.1 * C];
const SHIP_BOOST: V3 = [0, SHIP_Y + 1 * C, -5 * C];
const SHIP_SHOULDER: V3 = [2.4 * C + 0.1, SHIP_Y + 0.5 * C + 0.1, -0.6 * C];
const SHIP_BACK: V3 = [0, SHIP_Y + 1.1 * C, -5.3 * C];
/** The shield's bubble on the ship, as a stretch of the robot's. */
const SHIP_FIELD: V3 = [1.42, 0.5, 2.0];
const SHIP_FIELD_DY = -0.25;
const SHIP_DRONE_DY = -0.9;

interface Rider { obj: THREE.Object3D; a: THREE.Vector3; b: THREE.Vector3; qa?: THREE.Quaternion; qb?: THREE.Quaternion; rest: boolean; sb?: THREE.Vector3 }

function findRiders(rig: THREE.Object3D): Rider[] {
  const out: Rider[] = [];
  const e = new THREE.Euler();
  for (const o of rig.children) {
    const first = o.children.find((c) => c.name.startsWith('plate:') || c.name === 'blaster0');
    if (first?.name === 'blaster0') {
      out.push({ obj: o, a: o.position.clone(), b: new THREE.Vector3(...SHIP_MUZZLE), rest: false });
    } else if (first && SHIP_SPOT[first.name]) {
      const s = SHIP_SPOT[first.name];
      out.push({
        obj: o, a: o.position.clone(), b: new THREE.Vector3(...s.p), rest: false,
        qa: o.quaternion.clone(), qb: new THREE.Quaternion().setFromEuler(e.set(s.rx, s.ry, 0, 'YXZ')),
      });
    } else if (o.name.startsWith('boots')) {
      out.push({ obj: o, a: o.position.clone(), b: new THREE.Vector3(...SHIP_BOOST), rest: true });
    } else if (o.name === 'gadget:mega') {
      out.push({ obj: o, a: o.position.clone(), b: new THREE.Vector3(...SHIP_SHOULDER), rest: true });
    } else if (o.name === 'gadget:hyper') {
      // Its pods stand up on the robot's back; on the ship they lie down and fire backwards.
      out.push({
        obj: o, a: o.position.clone(), b: new THREE.Vector3(...SHIP_BACK), rest: true,
        qa: o.quaternion.clone(), qb: new THREE.Quaternion().setFromEuler(e.set(Math.PI / 2, 0, 0)),
      });
    } else if (o.name === 'gadget:shield') {
      out.push({ obj: o, a: o.position.clone(), b: o.position.clone().setY(o.position.y + SHIP_FIELD_DY), rest: true, sb: new THREE.Vector3(...SHIP_FIELD) });
    } else if (o.name === 'gadget:drones') {
      out.push({ obj: o, a: o.position.clone(), b: o.position.clone().setY(o.position.y + SHIP_DRONE_DY), rest: true });
    }
  }
  return out;
}

// ---- The model ---------------------------------------------------------------------------------

const M = new THREE.Matrix4();
const P = new THREE.Vector3();
const S = new THREE.Vector3();
const Q = new THREE.Quaternion();
const AX = new THREE.Vector3();
const ONE = new THREE.Vector3(1, 1, 1);
const smooth = (t: number) => t * t * (3 - 2 * t);
/** How much of the change each block's own trip takes (the rest is the stagger). */
const TRIP = 0.6;

export function pixel(): Prop & { morph(k: number): void } {
  const root = new THREE.Group() as Prop & { morph(k: number): void };
  const bob = new THREE.Group();
  root.add(bob);
  const rig = new THREE.Group();
  rig.name = 'rig';
  bob.add(rig);
  root.userData.rig = rig;

  const solidMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.15, roughness: 0.5, emissive: 0x020c14 });
  solidMat.userData.disposable = true;
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  glowMat.userData.disposable = true;
  const solid = cloud(pairSolids(), solidMat, 1, 11);
  const lights = cloud(glowPairs(), glowMat, 1.6, 47);
  solid.mesh.castShadow = true;
  bob.add(solid.mesh, lights.mesh);

  let k = 0;
  let riders: Rider[] | null = null;
  let riderCount = -1;

  function pose(c: Cloud, t: number, glowing: boolean) {
    const { d, role, mesh, n } = c;
    const col = mesh.instanceColor!.array as Float32Array;
    const blink = t % 3.7 < 0.13 || (t % 9.1 > 4.2 && t % 9.1 < 4.32) ? 0.12 : 1;
    const pulse = 0.82 + 0.3 * Math.sin(t * 3.2);
    for (let i = 0; i < n; i++) {
      const o = i * STRIDE;
      const u = k <= 0 ? 0 : k >= 1 ? 1 : Math.min(1, Math.max(0, (k - d[o + 18]) / TRIP));
      const e = smooth(u);
      const arc = Math.sin(e * Math.PI);
      P.set(
        d[o] + (d[o + 3] - d[o]) * e + d[o + 19] * arc,
        d[o + 1] + (d[o + 4] - d[o + 1]) * e + d[o + 20] * arc,
        d[o + 2] + (d[o + 5] - d[o + 2]) * e + d[o + 21] * arc,
      );
      const shrink = 1 - 0.22 * arc;
      S.set(
        (d[o + 6] + (d[o + 9] - d[o + 6]) * e) * shrink,
        (d[o + 7] + (d[o + 10] - d[o + 7]) * e) * shrink,
        (d[o + 8] + (d[o + 11] - d[o + 8]) * e) * shrink,
      );
      if (u > 0 && u < 1) Q.setFromAxisAngle(AX.set(d[o + 22], d[o + 23], d[o + 24]), e * Math.PI * 2 * d[o + 25]);
      else Q.identity();

      // A ripple of brightness: up the robot, or down the ship from its nose.
      const along = P.y * (1 - k) - P.z * k;
      const wave = Math.max(0, Math.sin(along * 2.4 - t * 2.8));
      let f = 1 + (glowing ? 0.25 : 0.55) * wave * wave * wave * wave + arc * (glowing ? 0.3 : 0.9);
      const r = role[i];
      if (r === EYE) {
        S.y *= 1 + (blink - 1) * (1 - e);
        f = 1 + 0.08 * Math.sin(t * 2.1);
      } else if (r === CORE) {
        f = pulse;
        S.multiplyScalar(0.94 + 0.08 * Math.sin(t * 3.2));
      } else if (r === GLITCH) {
        // Loose blocks: they circle their spot, tumble, and flicker.
        const w = 1.3 + (i % 3) * 0.45;
        const ph = i * 2.4;
        const rad = 0.09 + k * 0.05;
        P.x += Math.cos(t * w + ph) * rad;
        P.y += Math.sin(t * w * 1.7 + ph) * rad * 0.8;
        P.z += Math.sin(t * w + ph) * rad;
        if (u <= 0 || u >= 1) Q.setFromAxisAngle(AX.set(d[o + 22], d[o + 23], d[o + 24]), t * w * 0.9 + ph);
        const fl = Math.sin(t * 17 + ph * 3) * Math.sin(t * 6.3 + ph);
        f = 0.75 + 0.5 * fl * fl + (fl > 0.82 ? 1.2 : 0);
        S.multiplyScalar(fl > 0.82 ? 1.25 : 1);
      }
      mesh.setMatrixAt(i, M.compose(P, Q, S));
      const j = i * 3;
      col[j] = (d[o + 12] + (d[o + 15] - d[o + 12]) * e) * f;
      col[j + 1] = (d[o + 13] + (d[o + 16] - d[o + 13]) * e) * f;
      col[j + 2] = (d[o + 14] + (d[o + 17] - d[o + 14]) * e) * f;
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.instanceColor!.needsUpdate = true;
  }

  /** The add-ons ride to their places on the ship. */
  function ride() {
    if (rig.children.length !== riderCount) {
      // Put the old ones back before looking again (the robot may have been fitted with more).
      riderCount = rig.children.length;
      if (riders) for (const r of riders) place(r, 0);
      riders = findRiders(rig);
    }
    // (Every frame: the robot puts a part back where it was whenever it is refitted.)
    const e = smooth(k);
    if (riders) for (const r of riders) place(r, e);
  }

  function place(r: Rider, e: number) {
    P.lerpVectors(r.a, r.b, e);
    // A part with a "rest" place is put there by the robot itself (and flown in from it).
    if (r.rest) (r.obj.userData.rest as THREE.Vector3 | undefined)?.copy(P);
    r.obj.position.copy(P);
    if (r.qa && r.qb) r.obj.quaternion.slerpQuaternions(r.qa, r.qb, e);
    if (r.sb) r.obj.scale.lerpVectors(ONE, r.sb, e);
  }

  root.morph = (v: number) => {
    k = v <= 0 ? 0 : v >= 1 ? 1 : v;
  };
  root.update = (_dt, t) => {
    bob.position.y = Math.sin(t * 1.9) * 0.045;
    bob.rotation.z = Math.sin(t * 1.3) * 0.012 * (1 - k);
    pose(solid, t, false);
    pose(lights, t, true);
    ride();
  };
  root.update(0, 0);
  return root;
}

export const PIXEL_SPEC: PropSpec = {
  make: () => pixel(),
  rig: (prop) => (prop.userData.rig as THREE.Object3D | undefined) ?? prop,
  hover: true,
  laser: 0xff3fc8,
  // (Built a little big, then scaled: its head must not hide the road ahead in a mission.)
  scale: 0.8, lift: 0.2, size: 2.7, aimY: 1.0,
  plates: {
    chest: [0, 4 * C, CHEST_Z, 0, 2.8 * C, 1.8 * C],
    armL: [ARM_X, 4 * C, 0, Math.PI / 2, 1.9 * C, 2.1 * C],
    armR: [-ARM_X, 4 * C, 0, -Math.PI / 2, 1.9 * C, 2.1 * C],
    legL: [LEG_X, 1 * C, 0, Math.PI / 2, 1.8 * C, 1.7 * C],
    legR: [-LEG_X, 1 * C, 0, -Math.PI / 2, 1.8 * C, 1.7 * C],
  },
  muzzle: MUZZLE, gun: 0.55,
  boost: BOOST, field: [0, 1.3, 0, 2.5, 3.2, 2.1], droneY: 3.1, shoulder: SHOULDER, back: BACK, gadget: 0.8,
};
