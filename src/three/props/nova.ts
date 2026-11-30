import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { cylGeo, glow, glowSprite, group, rboxGeo, sphereGeo, torusGeo } from '../kit';
import type { PropSpec } from '../nasa';
import type { Prop } from '../perseverance';

/**
 * NOVA, the last robot to join: born among newborn stars, with a little STAR
 * for a heart. A tall, slim hero of dark graphite armor whose edges are
 * molten orange-gold (cooled star-stuff, still glowing in the cracks): a
 * smooth helmet with one bright visor band, broad shoulders with fin flares,
 * a slim waist, long legs with glowing shin vents, and in the open cage of
 * its chest a blazing star with sparks circling it. A short cape of flame
 * fins flickers down its back.
 *
 * Its transform (`morph(1)`) folds it into a COMET: the body tips forward
 * into a dart, the head leads as the nose, the arms sweep back as fins, the
 * legs close together into a tail, the star flares and a long tail of fire
 * streams out behind as it rises off the ground.
 *
 * Every part hangs from a pivot (core > waist > chest > head / arms, core >
 * legs), so the morph is just those pivots turning. Each limb's static
 * pieces are merged into one mesh per material (and the merged geometry is
 * shared by every NOVA), and nothing is allocated per frame.
 *
 * The add-ons Sprocket bolts on (see NasaBot in nasa.ts) hang on
 * `userData.rig`. They are found by the names NasaBot gives them and ride on
 * the limb they belong to (the armor follows the shoulders and thighs, the
 * boosters the back), so they fold along with the comet.
 *
 * Model space: +Z forward, +X its left, the feet on y = 0.
 */

const PI = Math.PI;

// ---- Colours -------------------------------------------------------------------------------

const GRAPHITE = 0x3a3f4b;
const DARK = 0x16181e;
const EDGE = 0xd9862e;
const EDGE_HOT = 0xff5a12;
const G_CRACK = 0xff8a32;
const G_VENT = 0xff7a2e;
const G_VISOR = 0xfff0c8;
const G_STAR = 0xfff3d2;

// ---- The skeleton --------------------------------------------------------------------------

/** The pelvis's height when standing. */
const CORE_Y = 1.5;

interface Arm { sh: THREE.Group; el: THREE.Group; hand: THREE.Group }
interface Leg { hip: THREE.Group; knee: THREE.Group; ankle: THREE.Group }
interface Skel {
  /** Everything (the riders compute their places relative to this). */
  top: THREE.Group;
  core: THREE.Group;
  waist: THREE.Group;
  chest: THREE.Group;
  head: THREE.Group;
  star: THREE.Group;
  /** The comet's head: just ahead of the crown once it has folded up. */
  nose: THREE.Group;
  cape: THREE.Group;
  /** [left (+X), right (-X)]. */
  arms: [Arm, Arm];
  legs: [Leg, Leg];
}

const SIDES = [1, -1] as const;

function skeleton(): Skel {
  const top = new THREE.Group();
  const core = group(top, 0, CORE_Y, 0, 'nova:core');
  const waist = group(core, 0, 0.06, 0);
  const chest = group(waist, 0, 0.36, 0, 'nova:chest');
  const head = group(chest, 0, 0.58, -0.01);
  const star = group(chest, 0, 0.22, 0.12);
  const nose = group(chest, 0, 1.0, -0.06);
  const cape = group(chest, 0, 0.44, -0.21);
  const arms = SIDES.map((s) => {
    const sh = group(chest, s * 0.46, 0.44, -0.01);
    const el = group(sh, s * 0.02, -0.46, 0);
    const hand = group(el, 0, -0.4, 0);
    return { sh, el, hand };
  }) as [Arm, Arm];
  const legs = SIDES.map((s) => {
    const hip = group(core, s * 0.19, -0.04, 0);
    const knee = group(hip, 0, -0.64, 0);
    const ankle = group(knee, 0, -0.68, 0);
    return { hip, knee, ankle };
  }) as [Leg, Leg];
  return { top, core, waist, chest, head, star, nose, cape, arms, legs };
}

const clamp01 = (v: number) => (v <= 0 ? 0 : v >= 1 ? 1 : v);
const smooth = (t: number) => t * t * (3 - 2 * t);
const ease = (k: number, from: number, len: number) => smooth(clamp01((k - from) / len));
const mix = (a: number, b: number, e: number) => a + (b - a) * e;

/** How far the comet rises off the ground. */
const HOVER = 0.28;

/**
 * Put the skeleton in its shape: k 0 standing, 1 the comet; `idle` 0 for the
 * still pose the add-ons' places are measured in, 1 while it is alive.
 */
function poseSkel(S: Skel, k: number, t: number, idle: number) {
  const eB = ease(k, 0, 0.8);
  const eA = ease(k, 0.05, 0.75);
  const eL = ease(k, 0.12, 0.8);
  const eH = ease(k, 0.2, 0.8);
  const live = idle * (1 - eB);
  const breath = Math.sin(t * 1.7) * live;

  S.core.position.y = mix(CORE_Y, 1.12, eB);
  S.core.rotation.set(mix(0, PI / 2 - 0.1, eB), 0, Math.sin(t * 1.3) * 0.05 * eB * idle);
  S.waist.rotation.set(0.012 * breath, Math.sin(t * 0.6) * 0.03 * live, 0);
  S.chest.position.y = 0.36 + 0.008 * breath;
  S.chest.rotation.x = mix(-0.03, 0.04, eB) - 0.015 * breath;
  S.head.position.set(0, mix(0.58, 0.62, eH), mix(-0.01, 0.03, eH));
  S.head.rotation.set(mix(0.04, 0.3, eH) + 0.02 * breath, Math.sin(t * 0.45) * 0.18 * live, 0);
  S.cape.rotation.x = mix(0.22, 0.06, eB);

  for (let i = 0; i < 2; i++) {
    const s = SIDES[i];
    const a = S.arms[i];
    const right = s < 0;
    const sway = Math.sin(t * 1.7 + 0.6) * live;
    a.sh.position.y = 0.44 + 0.006 * breath;
    a.sh.rotation.set(mix(right ? 0.1 : -0.05, 0, eA) + (right ? 0 : 0.03 * sway), 0, s * mix(right ? 0.2 : 0.15, 0.34, eA) + s * 0.015 * sway);
    a.el.rotation.set(mix(right ? -1.25 : -0.32, -0.04, eA), 0, mix(right ? -0.15 : 0, 0, eA));
    a.hand.rotation.set(mix(right ? 0.08 : -0.1, 0, eA), 0, 0);

    const l = S.legs[i];
    const hx = mix(i === 0 ? -0.05 : 0.04, 0, eL);
    const kx = mix(0.07, 0, eL);
    const hz = s * mix(0.05, -0.105, eL);
    l.hip.rotation.set(hx, mix(s * 0.04, 0, eL), hz);
    l.knee.rotation.set(kx, 0, 0);
    l.ankle.rotation.set(mix(-(hx + kx), PI / 2 * 0.92, eL), 0, -hz * (1 - eL));
  }
}

/** `host`'s place relative to `top`, from the pivots' own transforms (no world matrices needed). */
function relMatrix(host: THREE.Object3D, top: THREE.Object3D, out: THREE.Matrix4): THREE.Matrix4 {
  host.updateMatrix();
  out.copy(host.matrix);
  for (let p = host.parent; p && p !== top; p = p.parent) {
    p.updateMatrix();
    out.premultiply(p.matrix);
  }
  return out;
}

// ---- Where the add-ons go (measured on the standing skeleton) --------------------------------

type V3 = [number, number, number];
type Host = 'chest' | 'armL' | 'armR' | 'legL' | 'legR' | 'gunR';

function hostOf(S: Skel, h: Host): THREE.Object3D {
  switch (h) {
    case 'chest': return S.chest;
    case 'armL': return S.arms[0].sh;
    case 'armR': return S.arms[1].sh;
    case 'legL': return S.legs[0].hip;
    case 'legR': return S.legs[1].hip;
    case 'gunR': return S.arms[1].el;
  }
}

/** Each spot: its host and its place in the host's own frame. */
const SPOT = {
  chest: { host: 'chest' as Host, p: [0, 0.425, 0.205] as V3 },
  armL: { host: 'armL' as Host, p: [0.225, -0.01, 0] as V3 },
  armR: { host: 'armR' as Host, p: [-0.225, -0.01, 0] as V3 },
  legL: { host: 'legL' as Host, p: [0.13, -0.3, 0.02] as V3 },
  legR: { host: 'legR' as Host, p: [-0.13, -0.3, 0.02] as V3 },
  muzzle: { host: 'gunR' as Host, p: [-0.04, -0.53, 0.1] as V3 },
  /** Where the laser goes in the comet: just ahead of its crown. */
  nose: { host: 'chest' as Host, p: [0, 1.12, 0.02] as V3 },
  boost: { host: 'chest' as Host, p: [0, 0.22, -0.27] as V3 },
  back: { host: 'chest' as Host, p: [0, 0.26, -0.3] as V3 },
  shoulder: { host: 'chest' as Host, p: [-0.4, 0.68, -0.1] as V3 },
};

function restSpots() {
  const S = skeleton();
  poseSkel(S, 0, 0, 0);
  const m = new THREE.Matrix4();
  const at = (k: keyof typeof SPOT): V3 => {
    const sp = SPOT[k];
    const v = new THREE.Vector3(...sp.p).applyMatrix4(relMatrix(hostOf(S, sp.host), S.top, m));
    const r = (x: number) => Math.round(x * 1000) / 1000;
    return [r(v.x), r(v.y), r(v.z)];
  };
  return {
    chest: at('chest'), armL: at('armL'), armR: at('armR'), legL: at('legL'), legR: at('legR'),
    muzzle: at('muzzle'), boost: at('boost'), back: at('back'), shoulder: at('shoulder'),
  };
}
const REST = restSpots();

/** The shield's bubble around the comet, as a stretch of the robot's, and how far it moves. */
const COMET_FIELD: V3 = [1.0, 0.42, 1.8];
const COMET_FIELD_D: V3 = [0, -0.1, -0.15];
const COMET_DRONE_DY = -0.95;

// ---- Building the pieces: merged per limb and material ----------------------------------------

type MatKey = 'gr' | 'dk' | 'edge' | 'crack' | 'vent' | 'visor';
interface Piece { g: THREE.BufferGeometry; m: THREE.Matrix4; mat: MatKey }

const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

class Pieces {
  list: Piece[] = [];
  frame: THREE.Matrix4 | null = null;
  add(mat: MatKey, g: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    const m = new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz));
    if (this.frame) m.premultiply(this.frame);
    this.list.push({ g, m, mat });
    return this;
  }
  /** Pieces added inside `fn` are placed in a sub-frame (a plate's own surface, say). */
  in(x: number, y: number, z: number, rx: number, ry: number, rz: number, fn: () => void) {
    const prev = this.frame;
    const f = new THREE.Matrix4().compose(_p.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(1, 1, 1));
    this.frame = prev ? f.premultiply(prev) : f;
    fn();
    this.frame = prev;
  }
}

const bakeCache = new Map<string, THREE.BufferGeometry>();

function bake(key: string, parent: THREE.Object3D, pcs: Pieces, mats: Record<MatKey, THREE.Material>) {
  const by = new Map<MatKey, Piece[]>();
  for (const p of pcs.list) {
    const l = by.get(p.mat) ?? [];
    l.push(p);
    by.set(p.mat, l);
  }
  for (const [mk, list] of by) {
    const ck = `${key}:${mk}`;
    let geo = bakeCache.get(ck);
    if (!geo) {
      const parts = list.map(({ g, m }) => {
        const c = g.index ? g.toNonIndexed() : g.clone();
        for (const name of Object.keys(c.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') c.deleteAttribute(name);
        c.applyMatrix4(m);
        return c;
      });
      geo = mergeGeometries(parts) ?? new THREE.BufferGeometry();
      for (const c of parts) c.dispose();
      bakeCache.set(ck, geo);
    }
    const ms = new THREE.Mesh(geo, mats[mk]);
    const lit = mk === 'gr' || mk === 'dk' || mk === 'edge';
    ms.castShadow = lit;
    parent.add(ms);
  }
}

/** A flattened four-sided spike (a fin or a flame), its base at y = 0, its tip at y = h. */
function bladeGeo(r: number, h: number, flat: number) {
  const ck = `blade${r},${h},${flat}`;
  let g = bakeCache.get(ck);
  if (!g) {
    g = new THREE.ConeGeometry(r, h, 4, 1).translate(0, h / 2, 0).scale(1, 1, flat);
    bakeCache.set(ck, g);
  }
  return g;
}

/** The comet's tail: an open cone pointing back, bright at its tip (the star) fading out at the far end. */
function tailGeo(r: number, len: number) {
  const ck = `tail${r},${len}`;
  let g = bakeCache.get(ck);
  if (!g) {
    g = new THREE.ConeGeometry(r, len, 16, 8, true).rotateX(PI / 2).translate(0, 0, -len / 2);
    const pos = g.attributes.position;
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const u = clamp01(-pos.getZ(i) / len);
      const f = Math.pow(1 - u, 2.1) * (0.35 + 0.65 * Math.min(1, u * 6 + 0.3));
      col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = f;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    bakeCache.set(ck, g);
  }
  return g;
}

const box = (w: number, h: number, d: number, r = 0.03) => rboxGeo(w, h, d, r);
const thin = (w: number, h: number, d: number) => {
  const ck = `bx${w},${h},${d}`;
  let g = bakeCache.get(ck);
  if (!g) {
    g = new THREE.BoxGeometry(w, h, d);
    bakeCache.set(ck, g);
  }
  return g;
};

function buildCore(P: Pieces) {
  // Pelvis, belt and hip balls.
  P.add('gr', box(0.42, 0.18, 0.26, 0.06), 0, -0.03, 0);
  P.add('edge', box(0.45, 0.045, 0.28, 0.02), 0, 0.055, 0);
  P.add('edge', box(0.13, 0.14, 0.06, 0.025), 0, -0.06, 0.125, -0.12);
  P.add('crack', thin(0.1, 0.012, 0.01), 0, 0.055, 0.142);
  for (const s of SIDES) P.add('dk', sphereGeo(0.09, 14), s * 0.19, -0.04, 0);
}

function buildWaist(P: Pieces) {
  P.add('dk', cylGeo(0.13, 0.11, 0.3, 16), 0, 0.16, 0);
  P.add('crack', cylGeo(0.137, 0.137, 0.022, 18), 0, 0.12, 0);
  P.add('gr', cylGeo(0.12, 0.125, 0.05, 16), 0, 0.24, 0);
}

function buildChest(P: Pieces) {
  // Back, abdomen, the shoulder yoke and the collar.
  P.add('gr', box(0.5, 0.46, 0.24, 0.07), 0, 0.3, -0.08);
  P.add('gr', box(0.3, 0.17, 0.2, 0.06), 0, 0.05, -0.02);
  P.add('gr', box(0.92, 0.11, 0.22, 0.05), 0, 0.44, -0.03);
  P.add('gr', box(0.56, 0.08, 0.26, 0.035), 0, 0.53, -0.05);
  P.add('edge', box(0.46, 0.022, 0.03, 0.01), 0, 0.535, 0.085);
  P.add('dk', cylGeo(0.07, 0.08, 0.1, 12), 0, 0.6, -0.01);
  // Two pectoral plates, angled out, with the star's open cage between them.
  for (const s of SIDES) {
    P.in(s * 0.235, 0.3, 0.05, 0, s * 0.32, 0, () => {
      P.add('gr', box(0.3, 0.36, 0.16, 0.05));
      P.add('edge', box(0.31, 0.03, 0.17, 0.012), 0, 0.18, 0);
      P.add('edge', box(0.03, 0.37, 0.17, 0.012), s * 0.152, 0, 0);
      P.add('edge', box(0.024, 0.3, 0.05, 0.01), -s * 0.15, 0, 0.06);
      // Glowing cracks in the cooled star-stuff.
      P.add('crack', thin(0.11, 0.009, 0.01), s * 0.02, 0.06, 0.082, 0, 0, s * 0.5);
      P.add('crack', thin(0.07, 0.009, 0.01), s * 0.08, 0.03, 0.082, 0, 0, -s * 0.4);
      P.add('crack', thin(0.06, 0.009, 0.01), -s * 0.03, -0.08, 0.082, 0, 0, s * 1.1);
    });
    // Lower ribs.
    P.add('gr', box(0.17, 0.13, 0.15, 0.04), s * 0.15, 0.07, 0.03, 0, s * 0.45, 0);
    P.add('edge', box(0.18, 0.02, 0.16, 0.008), s * 0.15, 0.0, 0.03, 0, s * 0.45, 0);
  }
  // The cage around the star: a dark socket, a ring and two bars.
  P.add('dk', sphereGeo(0.1, 16), 0, 0.22, 0.03);
  P.add('edge', torusGeo(0.118, 0.012, 24), 0, 0.22, 0.12);
  P.add('edge', box(0.22, 0.022, 0.03, 0.008), 0, 0.085, 0.13);
  P.add('edge', box(0.22, 0.022, 0.03, 0.008), 0, 0.355, 0.13);
  // The spine and the cape's mount.
  P.add('dk', box(0.18, 0.4, 0.06, 0.02), 0, 0.27, -0.21);
  for (const s of SIDES) P.add('vent', thin(0.03, 0.22, 0.01), s * 0.05, 0.27, -0.243);
  P.add('edge', box(0.48, 0.05, 0.05, 0.02), 0, 0.45, -0.2);
}

function buildHead(P: Pieces) {
  // A smooth helmet with a crest, swept ear fins and a jaw guard.
  P.add('gr', sphereGeo(0.19, 24), 0, 0.2, 0, 0, 0, 0, 0.95, 1.12, 1.06);
  P.add('dk', box(0.24, 0.11, 0.16, 0.05), 0, 0.09, 0.06);
  P.add('edge', box(0.2, 0.05, 0.07, 0.02), 0, 0.075, 0.15, 0.25);
  P.add('edge', box(0.03, 0.09, 0.34, 0.012), 0, 0.395, -0.01);
  P.add('edge', bladeGeo(0.03, 0.18, 0.4), 0, 0.37, 0.14, 0.95);
  for (const s of SIDES) {
    P.add('edge', bladeGeo(0.045, 0.2, 0.25), s * 0.17, 0.2, -0.04, -0.95, 0, -s * 0.5);
    P.add('dk', cylGeo(0.05, 0.05, 0.04, 12), s * 0.172, 0.18, 0, 0, 0, PI / 2);
  }
  // The visor: one bright band across the face.
  const band = (() => {
    const ck = 'visor';
    let g = bakeCache.get(ck);
    if (!g) {
      g = new THREE.CylinderGeometry(1, 1, 0.052, 24, 1, true, -1.15, 2.3);
      bakeCache.set(ck, g);
    }
    return g;
  })();
  P.add('visor', band, 0, 0.215, 0, -0.06, 0, 0, 0.186, 1, 0.207);
}

function buildUpperArm(P: Pieces, s: number) {
  // The shoulder: a big pauldron with two fin flares.
  P.add('gr', box(0.26, 0.2, 0.3, 0.07), s * 0.08, 0, 0);
  P.add('edge', box(0.27, 0.03, 0.31, 0.012), s * 0.08, -0.09, 0);
  P.add('crack', thin(0.008, 0.12, 0.012), s * 0.212, 0.0, 0.07, 0, 0, s * 0.3);
  P.add('edge', bladeGeo(0.07, 0.36, 0.22), s * 0.15, 0.08, -0.03, -0.38, 0, -s * 0.55);
  P.add('edge', bladeGeo(0.05, 0.24, 0.22), s * 0.06, 0.08, -0.09, -0.6, 0, -s * 0.3);
  P.add('dk', sphereGeo(0.08, 12), s * 0.02, -0.08, 0);
  // Upper arm and elbow.
  P.add('gr', box(0.15, 0.3, 0.16, 0.05), s * 0.02, -0.25, 0);
  P.add('edge', box(0.025, 0.24, 0.12, 0.01), s * 0.098, -0.25, 0);
  P.add('dk', sphereGeo(0.065, 12), s * 0.02, -0.45, 0);
}

function buildForearm(P: Pieces, s: number) {
  P.add('gr', box(0.14, 0.34, 0.15, 0.05), 0, -0.2, 0);
  P.add('edge', box(0.165, 0.11, 0.17, 0.03), 0, -0.32, 0);
  P.add('crack', thin(0.008, 0.14, 0.01), s * 0.072, -0.17, 0.02, 0, 0, s * 0.25);
  if (s < 0) {
    // The right forearm carries the cannon along its top.
    P.add('gr', box(0.1, 0.26, 0.09, 0.03), s * 0.04, -0.18, 0.095);
    P.add('dk', cylGeo(0.042, 0.05, 0.34, 14), s * 0.04, -0.35, 0.1);
    P.add('edge', cylGeo(0.056, 0.056, 0.05, 14), s * 0.04, -0.49, 0.1);
    P.add('vent', thin(0.012, 0.16, 0.012), s * 0.04, -0.17, 0.142);
  }
}

function buildHand(P: Pieces) {
  P.add('dk', box(0.11, 0.12, 0.09, 0.03), 0, -0.06, 0);
  P.add('dk', box(0.1, 0.07, 0.085, 0.025), 0, -0.145, 0.01);
}

function buildThigh(P: Pieces, s: number) {
  P.add('gr', cylGeo(0.115, 0.09, 0.56, 14), 0, -0.32, 0);
  P.add('gr', box(0.2, 0.42, 0.1, 0.04), 0, -0.28, 0.07);
  P.add('edge', box(0.025, 0.42, 0.11, 0.01), s * 0.1, -0.28, 0.07);
  P.add('edge', box(0.2, 0.025, 0.11, 0.01), 0, -0.49, 0.07);
  P.add('crack', thin(0.008, 0.16, 0.01), -s * 0.03, -0.25, 0.122, 0, 0, s * 0.35);
  P.add('dk', sphereGeo(0.085, 12), 0, -0.64, 0);
  P.add('edge', box(0.13, 0.12, 0.08, 0.03), 0, -0.64, 0.075);
}

function buildShin(P: Pieces, s: number) {
  P.add('gr', cylGeo(0.1, 0.075, 0.6, 14), 0, -0.34, -0.01);
  P.add('gr', box(0.17, 0.52, 0.09, 0.035), 0, -0.3, 0.07);
  P.add('gr', box(0.12, 0.3, 0.12, 0.04), 0, -0.24, -0.08);
  P.add('edge', box(0.024, 0.5, 0.1, 0.01), s * 0.085, -0.3, 0.07);
  P.add('edge', box(0.024, 0.5, 0.1, 0.01), -s * 0.085, -0.3, 0.07);
  // The glowing shin vents.
  for (let i = 0; i < 3; i++) P.add('vent', thin(0.1, 0.022, 0.02), 0, -0.18 - i * 0.075, 0.118);
  P.add('dk', sphereGeo(0.06, 12), 0, -0.68, 0);
}

function buildFoot(P: Pieces) {
  P.add('gr', box(0.18, 0.11, 0.34, 0.04), 0, -0.085, 0.05);
  P.add('edge', box(0.17, 0.075, 0.08, 0.03), 0, -0.1, 0.2);
  P.add('dk', box(0.16, 0.03, 0.3, 0.01), 0, -0.125, 0.04);
}

// ---- Riders: the add-ons, on the limbs they belong to ----------------------------------------

interface Rider {
  obj: THREE.Object3D;
  /** Follow a host: its place (and turn, if `turn`) in the host's rest frame. */
  host?: THREE.Object3D;
  off?: THREE.Matrix4;
  turn: boolean;
  /** The laser blends from the cannon to the nose. */
  host2?: THREE.Object3D;
  off2?: THREE.Vector3;
  /** Shield and drones just shift (and stretch). */
  a: THREE.Vector3;
  d?: THREE.Vector3;
  sb?: THREE.Vector3;
  rest: boolean;
}

const M1 = new THREE.Matrix4();
const M2 = new THREE.Matrix4();
const V1 = new THREE.Vector3();
const V2 = new THREE.Vector3();
const Q1 = new THREE.Quaternion();
const S1 = new THREE.Vector3();
const ONE = new THREE.Vector3(1, 1, 1);

// ---- The model ---------------------------------------------------------------------------------

export function nova(): Prop & { morph(k: number): void } {
  const root = new THREE.Group() as Prop & { morph(k: number): void };
  const bob = new THREE.Group();
  root.add(bob);
  const S = skeleton();
  bob.add(S.top);
  const rig = new THREE.Group();
  rig.name = 'rig';
  bob.add(rig);
  root.userData.rig = rig;

  const own = <T extends THREE.Material>(m: T) => {
    m.userData.disposable = true;
    return m;
  };
  const edgeMat = own(new THREE.MeshStandardMaterial({ color: EDGE, metalness: 0.9, roughness: 0.3, emissive: EDGE_HOT, emissiveIntensity: 0.4 }));
  const ventMat = glow(G_VENT, 2.4);
  const crackMat = glow(G_CRACK, 2);
  const mats: Record<MatKey, THREE.Material> = {
    gr: own(new THREE.MeshStandardMaterial({ color: GRAPHITE, metalness: 0.62, roughness: 0.38 })),
    dk: own(new THREE.MeshStandardMaterial({ color: DARK, metalness: 0.6, roughness: 0.5 })),
    edge: edgeMat,
    crack: crackMat,
    vent: ventMat,
    visor: glow(G_VISOR, 2.8),
  };
  const part = (key: string, parent: THREE.Object3D, fn: (P: Pieces) => void) => {
    const P = new Pieces();
    fn(P);
    bake(key, parent, P, mats);
  };
  part('core', S.core, buildCore);
  part('waist', S.waist, buildWaist);
  part('chest', S.chest, buildChest);
  part('head', S.head, buildHead);
  SIDES.forEach((s, i) => {
    const a = S.arms[i];
    part(`ua${s}`, a.sh, (P) => buildUpperArm(P, s));
    part(`fa${s}`, a.el, (P) => buildForearm(P, s));
    part('hand', a.hand, buildHand);
    const l = S.legs[i];
    part(`th${s}`, l.hip, (P) => buildThigh(P, s));
    part(`sh${s}`, l.knee, (P) => buildShin(P, s));
    part('foot', l.ankle, buildFoot);
  });

  // ---- The star in its chest -----------------------------------------------------------------
  const starMat = glow(G_STAR, 3.2);
  const starBall = new THREE.Mesh(sphereGeo(0.075, 18), starMat);
  S.star.add(starBall);
  const corona = glowSprite(0xffc46a, 0.42, 2.4);
  S.star.add(corona);
  const flare = glowSprite(0xffd890, 1, 2.2);
  flare.visible = false;
  S.nose.add(flare);
  (flare.material as THREE.SpriteMaterial).depthTest = false;
  const sparks: THREE.Sprite[] = [];
  for (let i = 0; i < 4; i++) {
    const sp = glowSprite(i % 2 ? 0xffd27a : 0xfff4dc, 0.07, 3);
    S.star.add(sp);
    sparks.push(sp);
  }

  // ---- The visor's glint ---------------------------------------------------------------------
  const glint = glowSprite(0xffffff, 0.1, 3);
  S.head.add(glint);

  // ---- The flame cape ------------------------------------------------------------------------
  const flameMat = own(new THREE.MeshBasicMaterial({
    color: new THREE.Color(0xff6a1e).multiplyScalar(1.3), transparent: true, opacity: 0.8,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  }));
  const flameCoreMat = own(new THREE.MeshBasicMaterial({
    color: new THREE.Color(0xffb84a).multiplyScalar(1.3), transparent: true, opacity: 0.85,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  }));
  const CAPE = [0.5, 0.68, 0.8, 0.68, 0.5];
  const fins = CAPE.map((len, i) => {
    const f = group(S.cape, (i - 2) * 0.1, 0, (Math.abs(i - 2) * 0.015));
    f.rotation.z = (i - 2) * 0.17;
    const outer = new THREE.Mesh(bladeGeo(0.075, len, 0.28), flameMat);
    outer.rotation.x = PI;
    const inner = new THREE.Mesh(bladeGeo(0.038, len * 0.72, 0.3), flameCoreMat);
    inner.rotation.x = PI;
    inner.position.z = -0.004;
    f.add(outer, inner);
    return f;
  });

  // ---- The comet's tail ----------------------------------------------------------------------
  const tail = group(bob);
  tail.visible = false;
  const tailMat = (c: number) => own(new THREE.MeshBasicMaterial({
    color: c, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending,
    depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  }));
  const TAIL: { r: number; len: number; c: THREE.Color }[] = [
    { r: 0.5, len: 4.0, c: new THREE.Color(0xff5a14).multiplyScalar(2.0) },
    { r: 0.3, len: 3.0, c: new THREE.Color(0xffb02e).multiplyScalar(2.2) },
    { r: 0.13, len: 1.8, c: new THREE.Color(0xfff2d0).multiplyScalar(2.6) },
  ];
  const cones = TAIL.map((d) => {
    const m = new THREE.Mesh(tailGeo(d.r, d.len), tailMat(0xffffff));
    m.frustumCulled = false;
    tail.add(m);
    return m;
  });
  const STREAM = 8;
  const STREAM_COL = [0xfff4dc, 0xffc04a, 0xff7a2e, 0xffd27a];
  const streams = Array.from({ length: STREAM }, (_, i) => {
    const sp = glowSprite(STREAM_COL[i % 4], 0.4, 2.2);
    tail.add(sp);
    return sp;
  });
  const streamCol = streams.map((s) => (s.material as THREE.SpriteMaterial).color.clone());

  // ---- Rest frames of every host (for the add-ons) -------------------------------------------
  poseSkel(S, 0, 0, 0);
  const hosts: THREE.Object3D[] = [S.chest, S.arms[0].sh, S.arms[1].sh, S.legs[0].hip, S.legs[1].hip, S.arms[1].el];
  const hostRest = new Map<THREE.Object3D, THREE.Matrix4>();
  for (const h of hosts) hostRest.set(h, relMatrix(h, S.top, new THREE.Matrix4()));
  const hostNow = new Map<THREE.Object3D, THREE.Matrix4>();
  for (const h of hosts) hostNow.set(h, new THREE.Matrix4());
  const H = (h: Host) => hostOf(S, h);

  let riders: Rider[] | null = null;
  let riderCount = -1;

  function makeRider(o: THREE.Object3D, host: THREE.Object3D, turn: boolean, rest: boolean): Rider {
    const a = (o.userData.novaRest as THREE.Vector3 | undefined) ?? o.position.clone();
    const qa = (o.userData.novaRestQ as THREE.Quaternion | undefined) ?? o.quaternion.clone();
    o.userData.novaRest = a;
    o.userData.novaRestQ = qa;
    const off = new THREE.Matrix4().compose(a, qa, ONE).premultiply(M1.copy(hostRest.get(host)!).invert());
    return { obj: o, host, off, turn, a, rest };
  }

  function findRiders(): Rider[] {
    const out: Rider[] = [];
    for (const o of rig.children) {
      const first = o.children.find((c) => c.name.startsWith('plate:') || c.name === 'blaster0');
      if (first?.name === 'blaster0') {
        const r = makeRider(o, H('gunR'), false, false);
        r.host2 = H('chest');
        r.off2 = new THREE.Vector3(...SPOT.nose.p);
        out.push(r);
      } else if (first) {
        const region = first.name.split(':')[1] as keyof typeof SPOT;
        const host = region in SPOT ? H(SPOT[region].host) : null;
        if (host) out.push(makeRider(o, host, true, false));
      } else if (o.name.startsWith('boots') || o.name === 'gadget:mega') {
        out.push(makeRider(o, H('chest'), false, true));
      } else if (o.name === 'gadget:hyper') {
        out.push(makeRider(o, H('chest'), true, true));
      } else if (o.name === 'gadget:shield') {
        const a = (o.userData.novaRest as THREE.Vector3 | undefined) ?? o.position.clone();
        o.userData.novaRest = a;
        out.push({ obj: o, a, d: new THREE.Vector3(...COMET_FIELD_D), sb: new THREE.Vector3(...COMET_FIELD), turn: false, rest: true });
      } else if (o.name === 'gadget:drones') {
        const a = (o.userData.novaRest as THREE.Vector3 | undefined) ?? o.position.clone();
        o.userData.novaRest = a;
        out.push({ obj: o, a, d: new THREE.Vector3(0, COMET_DRONE_DY, 0), turn: false, rest: true });
      }
    }
    return out;
  }

  function ride(e: number) {
    if (rig.children.length !== riderCount) {
      riderCount = rig.children.length;
      riders = findRiders();
    }
    if (!riders) return;
    for (const h of hosts) relMatrix(h, S.top, hostNow.get(h)!);
    for (const r of riders) {
      const o = r.obj;
      if (r.host && r.off) {
        M2.multiplyMatrices(hostNow.get(r.host)!, r.off);
        M2.decompose(V1, Q1, S1);
        if (r.host2 && r.off2) {
          V2.copy(r.off2).applyMatrix4(hostNow.get(r.host2)!);
          V1.lerp(V2, e);
        }
        o.position.copy(V1);
        if (r.turn) o.quaternion.copy(Q1);
      } else if (r.d) {
        o.position.copy(r.a).addScaledVector(r.d, e);
        if (r.sb) o.scale.lerpVectors(ONE, r.sb, e);
      }
      if (r.rest) (o.userData.rest as THREE.Vector3 | undefined)?.copy(o.position);
    }
  }

  // ---- Per frame -----------------------------------------------------------------------------
  let k = 0;
  const starM = new THREE.Matrix4();
  const STAR_BASE = new THREE.Color(G_STAR).multiplyScalar(3.2);
  const VENT_BASE = new THREE.Color(G_VENT).multiplyScalar(2.4);
  const CRACK_BASE = new THREE.Color(G_CRACK).multiplyScalar(2);
  const coronaMat = corona.material as THREE.SpriteMaterial;
  const flareMat = flare.material as THREE.SpriteMaterial;

  root.morph = (v: number) => {
    k = clamp01(v);
  };
  root.update = (_dt, t) => {
    poseSkel(S, k, t, 1);
    const eH = smooth(k);
    const eT = ease(k, 0.35, 0.65);
    bob.position.y = HOVER * eH + Math.sin(t * 2.2) * 0.05 * eH;

    // The star: a pulse, a corona, sparks circling; in the comet it flares.
    const beat = Math.sin(t * 4.2);
    const throb = 0.5 + 0.5 * Math.sin(t * 4.2 + 0.8);
    starBall.scale.setScalar((1 + 0.12 * beat) * (1 + 0.5 * eH));
    starMat.color.copy(STAR_BASE).multiplyScalar(1 + 0.15 * beat + 0.6 * eH);
    corona.scale.setScalar((0.38 + 0.1 * throb) * (1 + 0.7 * eH));
    coronaMat.color.setRGB(1, 0.77, 0.42).multiplyScalar(2.2 + 0.6 * throb + 0.6 * eH);
    flare.visible = eH > 0.01;
    if (flare.visible) {
      // The comet's blazing head, just ahead of its crown.
      flare.scale.setScalar((0.95 + 0.1 * Math.sin(t * 9) + 0.05 * Math.sin(t * 23)) * eH);
      flareMat.color.setRGB(1, 0.82, 0.55).multiplyScalar(1.5 * eH);
    }
    for (let i = 0; i < sparks.length; i++) {
      const w = 2.2 + i * 0.55;
      const a = t * w * (i % 2 ? -1 : 1) + i * 1.7;
      const r = (0.15 + 0.02 * Math.sin(t * 3 + i)) * (1 + 0.6 * eH);
      const tilt = 0.5 + i * 0.7;
      sparks[i].position.set(Math.cos(a) * r, Math.sin(a) * r * Math.cos(tilt), 0.03 + Math.sin(a) * r * Math.sin(tilt) * 0.5);
      sparks[i].scale.setScalar(0.06 + 0.025 * Math.sin(t * 11 + i * 2));
    }

    // Molten edges and vents breathe.
    edgeMat.emissiveIntensity = 0.38 + 0.12 * Math.sin(t * 2.3) + 0.45 * eH;
    ventMat.color.copy(VENT_BASE).multiplyScalar(0.75 + 0.35 * throb + 0.6 * eH);
    crackMat.color.copy(CRACK_BASE).multiplyScalar(0.85 + 0.25 * Math.sin(t * 1.6 + 1) + 0.5 * eH);

    // The visor's glint sweeps across now and then.
    const gp = (t % 3.4) / 0.75;
    glint.visible = gp < 1;
    if (glint.visible) {
      const th = -1.1 + 2.2 * gp;
      glint.position.set(Math.sin(th) * 0.19, 0.215 - 0.012 * Math.sin(th), Math.cos(th) * 0.21);
      glint.scale.setScalar(0.11 * Math.sin(gp * PI));
    }

    // The cape flickers like flame (faster in the comet).
    for (let i = 0; i < fins.length; i++) {
      const f = fins[i];
      const sp = 1 + eH;
      f.scale.set(1, 1 + 0.12 * Math.sin(t * 9 * sp + i * 1.7) + 0.07 * Math.sin(t * 23 + i * 2.9), 1);
      f.rotation.x = 0.08 * Math.sin(t * 3.1 + i * 1.3) + 0.05 * Math.sin(t * 7.7 + i);
    }

    // The comet's tail grows out behind the star.
    tail.visible = eT > 0.005;
    if (tail.visible) {
      relMatrix(S.nose, S.top, starM);
      tail.position.setFromMatrixPosition(starM);
      for (let i = 0; i < cones.length; i++) {
        const c = cones[i];
        const fl = 1 + 0.08 * Math.sin(t * 13 + i * 2.1) + 0.05 * Math.sin(t * 29 + i);
        c.scale.set(fl * (0.4 + 0.6 * eT), fl * (0.4 + 0.6 * eT), eT * (1 + 0.06 * Math.sin(t * 17 + i * 3)));
        c.rotation.z = t * (0.6 + i * 0.4);
        (c.material as THREE.MeshBasicMaterial).color.copy(TAIL[i].c).multiplyScalar(eT * (0.9 + 0.15 * Math.sin(t * 21 + i * 1.3)));
      }
      for (let i = 0; i < STREAM; i++) {
        const ph = (t * 0.9 + i / STREAM) % 1;
        const s = streams[i];
        s.position.set(Math.sin(t * 5 + i * 2.3) * 0.12 * ph, Math.cos(t * 4.3 + i * 1.7) * 0.1 * ph, -ph * 3.6 * eT);
        s.scale.setScalar((0.35 + 0.9 * ph) * eT);
        (s.material as THREE.SpriteMaterial).color.copy(streamCol[i]).multiplyScalar((1 - ph) * eT);
      }
    }

    ride(eH);
  };
  root.update(0, 0);
  return root;
}

export const NOVA_SPEC: PropSpec = {
  make: () => nova(),
  rig: (prop) => (prop.userData.rig as THREE.Object3D | undefined) ?? prop,
  laser: 0xffb347,
  scale: 1, lift: 0, size: 3.35, aimY: REST.muzzle[1],
  plates: {
    chest: [...REST.chest, 0, 0.5, 0.15],
    armL: [...REST.armL, PI / 2, 0.27, 0.17],
    armR: [...REST.armR, -PI / 2, 0.27, 0.17],
    legL: [...REST.legL, PI / 2, 0.22, 0.36],
    legR: [...REST.legR, -PI / 2, 0.22, 0.36],
  },
  muzzle: REST.muzzle, gun: 0.45,
  boost: REST.boost,
  field: [0, 1.5, 0, 1.15, 1.7, 0.95], droneY: 3.45, shoulder: REST.shoulder, back: REST.back, gadget: 0.7,
};
