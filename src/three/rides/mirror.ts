import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTex } from '../city';
import type { Dropship } from '../dropship';
import { cylGeo, glow, glowSprite, mesh, rboxGeo, sphereGeo, torusGeo } from '../kit';
import type { Turret } from '../moon';

/**
 * WEBB's mirror ship: a space telescope you can ride, for the flight through
 * the stars. A wide flat kite: the hull IS the sunshield, five thin silvery
 * layers stacked with gaps at the rim, a black truss frame holding them, the
 * railed deck on top. Each part he builds bolts on more:
 *
 *   1. Sun shield: the five-layer kite spreading out under and behind the deck, shimmering silver and pink.
 *   2. Gold mirrors: two honeycombs of gold hexagons standing out at the sides like wings, a shimmer running hex to hex.
 *   3. Pulse engines: three engines at the stern beating in a steady rhythm, rings of blue-white light leaving them.
 *   4. Star tracker: a little telescope sweeping on a mast behind him, a thin targeting beam, a ring of reference stars; two turrets.
 *   5. Light cannon: a long cannon on the bow fed by gold beams from the mirrors to its glowing core; two more turrets.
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
/** The back face of the instrument module behind the deck. */
const STERN = -15.6;
const GOLD = 0xffc640;
const LILAC = 0xc89bff;
/** How often the pulse engines beat (seconds). */
const BEAT = 0.62;

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

// ---- The sunshield's shape ----------------------------------------------------------

const SH_LAYERS = 5;
/** The lowest (biggest) layer's outline (x, z), round from the front-left: blunt tips fore and aft, a corner each side. */
const SH_OUT: [number, number][] = [[1.3, 17.5], [14.5, 0.5], [1.8, -20.5], [-1.8, -20.5], [-14.5, 0.5], [-1.3, 17.5]];
/** Layer 0 is the top one, the smallest; layer 4 the bottom, the biggest. */
const shScale = (i: number) => 0.74 + 0.065 * i;
/** The tips turn up like a boat, the front one more. */
const tipLift = (z: number) => (z > 0 ? 1.05 * (z / 17.5) ** 2 : 0.35 * (z / 20.5) ** 2);
/** How high layer `i` is at z, `f` of the way out from the middle to its rim: the layers part towards the rim. */
const shY = (i: number, z: number, f: number) => -0.62 - 0.16 * i - 0.27 * i * f * f + f * f * tipLift(z);

/** One layer's rim: each side of the outline cut in `n`. */
function shRim(i: number, n = 5): [number, number][] {
  const s = shScale(i);
  const out: [number, number][] = [];
  for (let k = 0; k < SH_OUT.length; k++) {
    const a = SH_OUT[k];
    const b = SH_OUT[(k + 1) % SH_OUT.length];
    for (let j = 0; j < n; j++) out.push([(a[0] + ((b[0] - a[0]) * j) / n) * s, (a[1] + ((b[1] - a[1]) * j) / n) * s]);
  }
  return out;
}

/** A point on layer `i`'s rim (`f` = 1) or inside it. */
const shAt = (i: number, x: number, z: number, f = 1) => v3(x, shY(i, z, f), z);

/** One layer as crinkled triangles (facing up, or with `under` facing down). */
function shLayer(i: number, under: boolean) {
  return cg(`mirrorShield${i},${under}`, () => {
    const rim = shRim(i);
    const pos: number[] = [];
    const uv: number[] = [];
    const at = (k: number, f: number) => {
      const [x, z] = rim[k % rim.length];
      return shAt(i, x * f, z * f, f);
    };
    const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
      const up = b.clone().sub(a).cross(c.clone().sub(a)).y > 0;
      const l = up !== under ? [a, b, c] : [a, c, b];
      for (const v of l) {
        pos.push(v.x, v.y, v.z);
        uv.push(v.x * 0.045 + i * 0.13, v.z * 0.045);
      }
    };
    const mid = shAt(i, 0, 0, 0);
    const F = [0.22, 0.48, 0.74, 1];
    for (let k = 0; k < rim.length; k++) {
      tri(mid, at(k, F[0]), at(k + 1, F[0]));
      for (let j = 0; j < F.length - 1; j++) {
        // The diagonal turns the other way each time: more crinkle.
        if ((k + j + i) % 2) {
          tri(at(k, F[j]), at(k, F[j + 1]), at(k + 1, F[j + 1]));
          tri(at(k, F[j]), at(k + 1, F[j + 1]), at(k + 1, F[j]));
        } else {
          tri(at(k, F[j]), at(k, F[j + 1]), at(k + 1, F[j]));
          tri(at(k, F[j + 1]), at(k + 1, F[j + 1]), at(k + 1, F[j]));
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    return g;
  });
}

/** Corner `k` of the outline (0 front-left tip, 1 left corner, 2 back-left tip, then the right side) on layer `i`. */
function shCorner(k: number, i: number) {
  const s = shScale(i);
  const [x, z] = SH_OUT[k];
  return shAt(i, x * s, z * s);
}

// ---- The mirrors' shape -------------------------------------------------------------

/** Flat-topped hexagons, `HEX_R` middle to corner, in a shallow bowl. */
const HEX_R = 0.9;
const BOWL = 0.03;
/** How far in front of the honeycomb its little secondary mirror sits. */
const SEC = 3.0;
/** 18 hexagons round the missing middle one, as on the real telescope: columns of 3, 4, 4, 4, 3. */
const HEX_AT: [number, number][] = [];
for (let q = -2; q <= 2; q++) {
  for (let r = -2; r <= 2; r++) {
    const d = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
    if (d < 1 || d > 2) continue;
    HEX_AT.push([1.5 * HEX_R * q, -Math.sqrt(3) * HEX_R * (r + q / 2)]);
  }
}
/** Two arrays of 18: one texel each in the shimmer texture. */
const HEXES = HEX_AT.length * 2;

/** The two mirror wings out at the sides: where each honeycomb's middle is, and which way it looks (in over the deck, up and back: the wings lean outwards). */
const mirPos = (s: number) => v3(s * 10.2, 2.1, 2.5);
const mirNormal = (s: number) => v3(-s * 0.72, 0.5, -0.48).normalize();

// ---- Textures -----------------------------------------------------------------------

/** A flat-topped hexagon path. */
function hexPath(g: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  g.beginPath();
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  g.closePath();
}

/**
 * The deck: pale lilac-grey honeycomb plates, a dark lane with gold hexagons
 * running to the bow, WEBB's mirror badge (18 gold hexagons) under his feet,
 * a lilac-and-dark edge. Canvas top is the back of the ship.
 */
function deckTexture() {
  return ct('mirrorDeck', () => canvasTex(DECK_HW * 2 * PX, (DECK_FRONT - DECK_BACK) * PX, (g) => {
    const W = DECK_HW * 2 * PX;
    const H = (DECK_FRONT - DECK_BACK) * PX;
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    g.fillStyle = '#4a4b5c';
    g.fillRect(0, 0, W, H);
    // Honeycomb plates.
    const R = PX * 0.9;
    for (let i = 0, x = 0; x < W + R; i++, x += R * 1.5) {
      for (let y = i % 2 ? (Math.sqrt(3) * R) / 2 : 0; y < H + R; y += Math.sqrt(3) * R) {
        const v = 150 + Math.floor(rnd() * 22);
        hexPath(g, x, y, R * 0.93);
        g.fillStyle = `rgb(${v},${v - 2},${v + 16})`;
        g.fill();
        g.strokeStyle = 'rgba(255,255,255,0.22)';
        g.lineWidth = 2;
        g.stroke();
        g.fillStyle = 'rgba(40,36,60,0.45)';
        g.fillRect(x - 2, y - 2, 4, 4);
      }
    }
    const cx = W / 2;
    const cy = -DECK_BACK * PX;
    // The dark lane to the bow, gold-edged, gold hexagons along it.
    g.fillStyle = '#23242e';
    g.fillRect(cx - PX * 1.1, cy + PX * 1.7, PX * 2.2, H - cy - PX * 1.7);
    g.fillStyle = '#ffc640';
    g.fillRect(cx - PX * 1.1 - 4, cy + PX * 1.7, 4, H - cy - PX * 1.7);
    g.fillRect(cx + PX * 1.1, cy + PX * 1.7, 4, H - cy - PX * 1.7);
    for (let y = cy + PX * 2.6; y < H - PX * 2.2; y += PX * 1.25) {
      hexPath(g, cx, y, PX * 0.4);
      g.fill();
    }
    // The badge under his feet: a gold hexagon ring, dark inside, the 18-hexagon mirror.
    hexPath(g, cx, cy, PX * 2.0);
    g.fillStyle = '#ffc640';
    g.fill();
    hexPath(g, cx, cy, PX * 1.75);
    g.fillStyle = '#1d1e26';
    g.fill();
    const r = PX * 0.3;
    for (const [hx, hy] of HEX_AT) {
      hexPath(g, cx + hx * r, cy + hy * r, r * 0.9);
      g.fillStyle = '#ffd25c';
      g.fill();
    }
    // A lilac walkway line across, behind him.
    g.fillStyle = 'rgba(200,155,255,0.75)';
    g.fillRect(0, PX * 2.5, W, 6);
    // "WEBB" across the bow, upside down on the canvas so it reads right from behind him.
    g.save();
    g.translate(cx, H - PX * 1.2);
    g.rotate(Math.PI);
    g.font = `bold ${PX * 1.0}px sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#ffc640';
    g.strokeStyle = '#1b1c24';
    g.lineWidth = 6;
    g.strokeText('WEBB', 0, 0);
    g.fillText('WEBB', 0, 0);
    g.restore();
    // The edge: lilac and dark stripes.
    g.save();
    g.beginPath();
    g.rect(0, 0, W, H);
    g.rect(9, 9, W - 18, H - 18);
    g.clip('evenodd');
    g.fillStyle = '#c89bff';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#1d1e26';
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

/** Crinkled foil: gold, or the black blankets (the same crinkles, dark). */
function foilTexture(key: string, base: string, light: string, shade: string) {
  return ct(key, () => {
    let seed = 3;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const t = canvasTex(64, 64, (g) => {
      g.fillStyle = base;
      g.fillRect(0, 0, 64, 64);
      for (let i = 0; i < 70; i++) {
        g.fillStyle = rnd() < 0.5 ? `rgba(${light},${0.2 + rnd() * 0.4})` : `rgba(${shade},${0.2 + rnd() * 0.3})`;
        g.beginPath();
        const x = rnd() * 64;
        const y = rnd() * 64;
        g.moveTo(x, y);
        for (let k = 0; k < 3; k++) g.lineTo(x + (rnd() - 0.5) * 18, y + (rnd() - 0.5) * 18);
        g.fill();
      }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  });
}

/** The sunshield's shimmer: soft bright bands across a dim ground, drifting (it lights the emissive). */
function sheenTexture() {
  return ct('mirrorSheen', () => {
    const t = canvasTex(128, 128, (g) => {
      g.fillStyle = 'rgb(70,70,70)';
      g.fillRect(0, 0, 128, 128);
      for (const [x0, w, a] of [[10, 22, 0.75], [52, 10, 0.5], [84, 28, 0.9], [118, 8, 0.4]]) {
        const grad = g.createLinearGradient(x0 - w, 0, x0 + w, 0);
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(0.5, `rgba(255,255,255,${a})`);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = grad;
        g.save();
        g.translate(64, 64);
        g.rotate(0.5);
        g.translate(-64, -64);
        g.fillRect(x0 - w - 64, -64, w * 2, 256);
        g.fillRect(x0 - w + 64, -64, w * 2, 256);
        g.fillRect(x0 - w, -64, w * 2, 256);
        g.restore();
      }
    });
    t.colorSpace = THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  });
}

/** For flames and beams: bright at the bottom, fading to nothing at the top. */
function fadeTexture() {
  return ct('mirrorFade', () => canvasTex(16, 128, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.35)');
    grad.addColorStop(1, 'rgba(255,255,255,1)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 16, 128);
  }));
}

/** Light running along a beam: soft dashes, repeating. */
function flowTexture() {
  return ct('mirrorFlow', () => {
    const t = canvasTex(8, 64, (g) => {
      g.fillStyle = 'rgba(255,255,255,0.45)';
      g.fillRect(0, 0, 8, 64);
      const grad = g.createLinearGradient(0, 0, 0, 64);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.45, 'rgba(255,255,255,1)');
      grad.addColorStop(0.55, 'rgba(255,255,255,1)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.fillRect(0, 16, 8, 32);
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  });
}

// ---- Materials ----------------------------------------------------------------------

function makeMats() {
  const d = <M extends THREE.Material>(m: M) => {
    m.userData.disposable = true;
    return m;
  };
  // One texel a hexagon: how much each glows (the shimmer).
  const hexData = new Uint8Array(HEXES * 4).fill(90);
  const hexTex = new THREE.DataTexture(hexData, HEXES, 1, THREE.RGBAFormat);
  hexTex.magFilter = hexTex.minFilter = THREE.NearestFilter;
  hexTex.needsUpdate = true;
  const shield = (color: number, emissive: number, ei: number) => d(new THREE.MeshStandardMaterial({
    color, metalness: 0.9, roughness: 0.38, flatShading: true, emissive, emissiveMap: sheenTexture(), emissiveIntensity: ei,
  }));
  return {
    hexData,
    hexTex,
    mirror: d(new THREE.MeshStandardMaterial({ color: 0xffc640, metalness: 0.6, roughness: 0.38, emissive: 0xffa51e, emissiveMap: hexTex, emissiveIntensity: 0.55, flatShading: true })),
    gold: d(new THREE.MeshStandardMaterial({ color: GOLD, metalness: 1, roughness: 0.22, emissive: 0xffa51e, emissiveIntensity: 0.25 })),
    foil: d(new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.75, roughness: 0.38, map: foilTexture('mirrorFoil', '#c9952f', '255,226,140', '110,70,20') })),
    blanket: d(new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.35, roughness: 0.6, map: foilTexture('mirrorBlanket', '#26272e', '80,82,96', '0,0,0') })),
    shieldA: shield(0xb4aed0, 0x5a4a86, 0.55),
    shieldB: shield(0xb084dc, 0x6a2a9a, 0.55),
    shieldUnder: shield(0xe58cc4, 0x8a2a6a, 0.55),
    truss: d(new THREE.MeshStandardMaterial({ color: 0x24262e, metalness: 0.6, roughness: 0.42 })),
    dark: d(new THREE.MeshStandardMaterial({ color: 0x17181d, metalness: 0.55, roughness: 0.5 })),
    silver: d(new THREE.MeshStandardMaterial({ color: 0xd8dae6, metalness: 0.72, roughness: 0.28 })),
    lilacMetal: d(new THREE.MeshPhysicalMaterial({ color: 0xd9c6f2, metalness: 0.55, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.15 })),
    white: d(new THREE.MeshStandardMaterial({ color: 0xeef0f6, metalness: 0.2, roughness: 0.38 })),
    steel: d(new THREE.MeshStandardMaterial({ color: 0xaeb6c2, metalness: 0.8, roughness: 0.3 })),
    deck: d(new THREE.MeshStandardMaterial({ map: deckTexture(), color: 0xe4e2ee, metalness: 0.3, roughness: 0.6 })),
    deckSide: d(new THREE.MeshStandardMaterial({ color: 0x3a3b48, metalness: 0.6, roughness: 0.4 })),
    edge: glow(GOLD, 2.4),
    lilac: glow(LILAC, 2.3),
    pink: glow(0xff8ad8, 2.2),
    core: glow(0xfff1b8, 2.8),
    red: glow(0xff4a3a, 2.6),
    green: glow(0x5dff9a, 2.4),
    nozzle: glow(0xbfe6ff, 2.0),
    blue: glow(0x6fb4ff, 2.2),
    coil: glow(0x9fdcff, 2.6),
    star: glow(0xffffff, 2.6),
  };
}
type Mats = ReturnType<typeof makeMats>;

/** Things that move, collected while building. */
interface Anim {
  spin: { o: THREE.Object3D; speed: number; axis: 'x' | 'y' | 'z' }[];
  blink: { m: THREE.Object3D; phase: number }[];
  pulse: { o: THREE.Object3D; base: number; speed: number; phase: number }[];
  chase: THREE.Object3D[][];
  /** The engines' rings of light: ring `k` of `n` is `k` beats old. */
  rings: { o: THREE.Object3D; mat: THREE.MeshBasicMaterial; k: number; n: number; z0: number; len: number }[];
  /** Flashes on each beat. */
  beats: { o: THREE.Object3D; base: number }[];
  sweep: { o: THREE.Object3D; amp: number; speed: number; phase: number }[];
  /** Sparks of light running along the gold beams. */
  sparks: { o: THREE.Object3D; a: THREE.Vector3; b: THREE.Vector3; speed: number; phase: number }[];
  /** Each mirror hexagon's place in the shimmer wave (texel index → phase). */
  hexes: { i: number; phase: number }[];
}
const newAnim = (): Anim => ({ spin: [], blink: [], pulse: [], chase: [], rings: [], beats: [], sweep: [], sparks: [], hexes: [] });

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
    big.castShadow = gr.mat.type !== 'MeshBasicMaterial';
    big.receiveShadow = false;
    root.add(big);
  }
}

// ---- Helpers ------------------------------------------------------------------------

/** A box stretched between two points. */
function bar(parent: THREE.Object3D, mat: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, w: number, h = w, shadow = false) {
  const len = a.distanceTo(b);
  const m = mesh(parent, boxGeo(w, h, 1), mat, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, { shadow });
  m.scale.z = len;
  m.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(b, a, new THREE.Vector3(0, 1, Math.abs(b.y - a.y) > len * 0.99 ? 0.01 : 0)));
  return m;
}

/**
 * A black lattice girder from a to b: two chords `h` apart (the second
 * dropped along `down`), zig-zag diagonals between them.
 */
function truss(parent: THREE.Object3D, mat: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, h = 0.45, down = v3(0, -1, 0), t = 0.11) {
  const off = down.clone().normalize().multiplyScalar(h);
  const a2 = a.clone().add(off);
  const b2 = b.clone().add(off);
  bar(parent, mat, a, b, t * 1.4, t * 1.4, true);
  bar(parent, mat, a2, b2, t * 1.4, t * 1.4, true);
  const n = Math.max(1, Math.round(a.distanceTo(b) / (h * 2.2)));
  for (let k = 0; k < n; k++) {
    const p = a.clone().lerp(b, k / n);
    const q = a2.clone().lerp(b2, (k + 0.5) / n);
    const r = a.clone().lerp(b, (k + 1) / n);
    bar(parent, mat, p, q, t);
    bar(parent, mat, q, r, t);
  }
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
  return cg(`mirrorStar${n},${r},${inner},${depth}`, () => {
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

/** A flat-topped hexagonal plate (x, y in its plane), its face at z = 0, `depth` thick behind. `texel` pins its uv to one shimmer texel. */
function hexGeo(r: number, depth: number, texel = -1) {
  return cg(`mirrorHex${r},${depth},${texel}`, () => {
    const s = new THREE.Shape();
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      if (k) s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    s.closePath();
    const bev = Math.min(0.05, depth * 0.3);
    const g = new THREE.ExtrudeGeometry(s, { depth: depth - bev, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 1 });
    g.translate(0, 0, -depth + bev);
    if (texel >= 0) {
      const uv = g.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, (texel + 0.5) / HEXES, 0.5);
    }
    return g;
  });
}

/** An additive glowing material for light that is not solid. */
function lightMat(color: number, boost: number, opacity: number, map?: THREE.Texture) {
  const mat = new THREE.MeshBasicMaterial({
    ...(map ? { map } : {}), color: new THREE.Color(color).multiplyScalar(boost), transparent: true, opacity,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });
  mat.userData.disposable = true;
  return mat;
}

// ---- The hull: deck, bus and the bare truss frame -----------------------------------

/** Posts and two bars along a straight line: the deck rail. */
function rail(parent: THREE.Object3D, m: Mats, a: THREE.Vector3, b: THREE.Vector3, h = 1.0) {
  const len = a.distanceTo(b);
  const n = Math.max(1, Math.round(len / 2));
  for (let k = 0; k <= n; k++) {
    const p = a.clone().lerp(b, k / n);
    mesh(parent, boxGeo(0.2, h, 0.2), m.silver, p.x, p.y + h / 2, p.z);
    mesh(parent, boxGeo(0.34, 0.16, 0.34), m.dark, p.x, p.y + 0.08, p.z, { shadow: false });
    mesh(parent, boxGeo(0.3, 0.12, 0.3), m.edge, p.x, p.y + h + 0.04, p.z, { shadow: false });
  }
  bar(parent, m.lilac, a.clone().setY(a.y + h * 0.42), b.clone().setY(b.y + h * 0.42), 0.07);
  bar(parent, m.gold, a.clone().setY(a.y + h), b.clone().setY(b.y + h), 0.12, 0.1);
}

/** The frame's corner points: just under the lowest layer's six corners. */
const frameCorner = (k: number) => shCorner(k, SH_LAYERS - 1).add(v3(0, -0.12, 0));

function hull(root: THREE.Object3D, m: Mats, anim: Anim) {
  // The deck plate he stands on, with gold lights round its edge.
  const W = DECK_HW * 2;
  const D = DECK_FRONT - DECK_BACK;
  const zc = (DECK_BACK + DECK_FRONT) / 2;
  mesh(root, cg('mirrorDeckTop', () => new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2)), m.deck, 0, 0, zc, { shadow: false }).receiveShadow = true;
  mesh(root, boxGeo(W + 0.2, 0.3, D + 0.2), m.deckSide, 0, -0.16, zc, { shadow: false });
  for (let z = DECK_BACK + 1; z < DECK_FRONT; z += 2) {
    for (const x of [-DECK_HW - 0.1, DECK_HW + 0.1]) mesh(root, boxGeo(0.12, 0.12, 0.5), m.edge, x, -0.12, z, { shadow: false });
  }
  // The bus under the deck: black blankets, gold foil down its flanks, a row of lilac lights.
  mesh(root, rboxGeo(6.6, 1.6, 19.4, 0.3), m.blanket, 0, -1.1, -2.3);
  for (const s of [-1, 1]) {
    mesh(root, boxGeo(0.06, 0.8, 15), m.foil, s * 3.31, -1.0, -2.6, { shadow: false });
    for (let k = 0; k < 6; k++) mesh(root, boxGeo(0.08, 0.14, 0.7), m.lilac, s * 3.33, -0.5, -10 + k * 3, { shadow: false });
  }
  // The prow: a low black wedge running on ahead of the deck, a gold edge and lights.
  const prow: [number, number][] = [[-3.3, 7.4], [3.3, 7.4], [1.3, 13.2], [-1.3, 13.2]];
  mesh(root, slab('mirrorProw', prow, 0.9, 0.12), m.blanket, 0, -0.32, 0);
  mesh(root, slab('mirrorProwTop', [[-2.6, 8.4], [2.6, 8.4], [1.0, 12.6], [-1.0, 12.6]], 0.06, 0.02), m.foil, 0, -0.18, 0);
  for (const s of [-1, 1]) bar(root, m.edge, v3(s * 3.4, -0.33, 7.45), v3(s * 1.4, -0.33, 13.25), 0.12, 0.12);
  mesh(root, boxGeo(2.4, 0.12, 0.12), m.edge, 0, -0.33, 13.3, { shadow: false });
  // The instrument module behind the deck: black blankets, a gold foil top, silver radiators.
  mesh(root, rboxGeo(5.8, 2.9, 3.8, 0.3), m.blanket, 0, -0.4, STERN + 1.9);
  mesh(root, boxGeo(5.0, 0.06, 3.0), m.foil, 0, 1.08, STERN + 1.9, { shadow: false });
  mesh(root, boxGeo(5.9, 0.12, 0.12), m.edge, 0, 0.9, DECK_BACK - 0.05, { shadow: false });
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) mesh(root, boxGeo(0.6, 2.2, 0.12), m.silver, s * 3.2, -0.4, STERN + 0.8 + k * 1.1);
    mesh(root, boxGeo(0.1, 0.6, 1.6), m.lilac, s * 2.92, 0.3, STERN + 1.9, { shadow: false });
  }
  // A dark keel under the bus with blue lights.
  mesh(root, rboxGeo(2.6, 0.5, 22, 0.2), m.dark, 0, -2.05, -3);
  for (let i = 0; i < 6; i++) mesh(root, boxGeo(0.5, 0.15, 1.4), m.blue, 0, -2.33, -12 + i * 3.6, { shadow: false });

  // The bare frame: black girders out from the bus to the six corners, and round the kite's rim.
  const root6 = [v3(1.0, -1.4, 13), v3(3.3, -1.3, -1.5), v3(1.2, -1.4, STERN + 0.4)];
  for (let k = 0; k < SH_OUT.length; k++) {
    const c = frameCorner(k);
    const from = root6[k < 3 ? k : 5 - k].clone();
    from.x *= Math.sign(c.x);
    truss(root, m.truss, from, c, 0.4);
    const n = frameCorner((k + 1) % SH_OUT.length);
    // Round the rim in short girders, following the turned-up tips.
    const steps = 3;
    for (let j = 0; j < steps; j++) {
      const p = c.clone().lerp(n, j / steps);
      const q = c.clone().lerp(n, (j + 1) / steps);
      const fy = (z: number) => shY(SH_LAYERS - 1, z, 1) - 0.12;
      p.y = fy(p.z);
      q.y = fy(q.z);
      if (Math.abs(p.x) < 2 && Math.abs(q.x) < 2) bar(root, m.truss, p, q, 0.16, 0.16, true);
      else truss(root, m.truss, p, q, 0.32);
    }
    mesh(root, sphereGeo(0.24, 10), m.steel, c.x, c.y, c.z, { shadow: false });
  }
  // Navigation lights on the frame's side corners and tips.
  for (const [k, mat, ph] of [[1, m.red, 0], [4, m.green, 0], [0, m.star, 2], [5, m.star, 2]] as [number, THREE.Material, number][]) {
    const c = frameCorner(k);
    const l = dynamic(mesh(root, sphereGeo(0.2, 8), mat, c.x, c.y - 0.2, c.z, { shadow: false }));
    anim.blink.push({ m: l, phase: ph });
  }
  // Rails down both sides, and short ones across the bow (a gap to shoot through).
  for (const s of [-1, 1]) {
    rail(root, m, v3(s * (DECK_HW - 0.25), 0, DECK_BACK + 0.6), v3(s * (DECK_HW - 0.25), 0, DECK_FRONT - 0.3));
    rail(root, m, v3(s * (DECK_HW - 0.25), 0, DECK_FRONT - 0.3), v3(s * 1.6, 0, DECK_FRONT - 0.3), 0.55);
  }
  // Runway lights in the lane, running forward one after another.
  for (const s of [-1, 1]) {
    const row: THREE.Object3D[] = [];
    for (let z = 2.6; z < DECK_FRONT - 0.6; z += 1.25) row.push(dynamic(mesh(root, boxGeo(0.26, 0.06, 0.26), m.edge, s * 1.5, 0.03, z, { shadow: false })));
    anim.chase.push(row);
  }
}

// ---- Part 1: the sunshield ----------------------------------------------------------

/** The five layers, silver and lilac in turn, pink underneath, a bright hem round each; spreaders at the corners. */
function sunshield(root: THREE.Object3D, m: Mats, anim: Anim) {
  for (let i = 0; i < SH_LAYERS; i++) {
    mesh(root, shLayer(i, false), i % 2 ? m.shieldB : m.shieldA, 0, 0, 0, { shadow: i === 0 });
    mesh(root, shLayer(i, true), m.shieldUnder, 0, 0, 0, { shadow: false });
    // The hem, so the five show one above the other at the rim.
    const rim = shRim(i);
    for (let k = 0; k < rim.length; k++) {
      const a = rim[k];
      const b = rim[(k + 1) % rim.length];
      bar(root, i % 2 ? m.pink : m.lilac, shAt(i, a[0], a[1]), shAt(i, b[0], b[1]), 0.07, 0.05);
    }
  }
  // The spreader bars holding the layers apart at the six corners, with a light on top.
  for (let k = 0; k < SH_OUT.length; k++) {
    const a = shCorner(k, SH_LAYERS - 1);
    const b = shCorner(k, 0);
    bar(root, m.truss, a.clone().setY(a.y - 0.1), b.clone().setY(b.y + 0.12), 0.16, 0.16, true);
    for (let i = 1; i < SH_LAYERS - 1; i++) {
      const c = a.clone().lerp(b, i / (SH_LAYERS - 1));
      mesh(root, boxGeo(0.32, 0.08, 0.32), m.dark, c.x, shY(i, c.z, 1) + 0.04, c.z, { shadow: false });
    }
    const tip = dynamic(mesh(root, sphereGeo(0.15, 8), m.pink, b.x, b.y + 0.24, b.z, { shadow: false }));
    anim.blink.push({ m: tip, phase: k * 1.1 });
  }
  // The trim flap at the back tip, and gold foil pallets fore and aft where it unfolded from.
  const back = shCorner(2, 0);
  mesh(root, boxGeo(2.4, 0.08, 1.2), m.silver, 0, back.y + 0.15, back.z - 0.2, { rx: 0.4 });
}

// ---- Part 2: the gold mirrors -------------------------------------------------------

/**
 * One honeycomb of 18 gold hexagons on its black backplane, the little
 * secondary mirror held out in front on three struts, the black truss behind,
 * braced down to `anchors`. Returns where its light leaves (the aft optics, parent space).
 */
function mirrorArray(parent: THREE.Object3D, m: Mats, anim: Anim, pos: THREE.Vector3, normal: THREE.Vector3, texel0: number, footY: number) {
  const g = new THREE.Group();
  g.position.copy(pos);
  // Its own z looks along `normal`, its y runs up the honeycomb, so the columns stand upright.
  const zz = normal.clone().normalize();
  const yy = v3(0, 1, 0).addScaledVector(zz, -zz.y).normalize();
  const xx = yy.clone().cross(zz);
  g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xx, yy, zz));
  parent.add(g);
  g.updateMatrix();
  const toParent = (p: THREE.Vector3) => p.clone().applyMatrix4(g.matrix);
  const bowl = (x: number, y: number) => BOWL * (x * x + y * y);
  HEX_AT.forEach(([x, y], i) => {
    const z = bowl(x, y);
    // Each hexagon tilts in a little towards the middle: a shallow bowl.
    mesh(g, hexGeo(HEX_R * 0.94, 0.16, texel0 + i), m.mirror, x, y, z, { rx: y * BOWL * 2, ry: -x * BOWL * 2 });
    mesh(g, hexGeo(HEX_R * 1.0, 0.22), m.dark, x, y, z - 0.14, { rx: y * BOWL * 2, ry: -x * BOWL * 2, shadow: false });
    anim.hexes.push({ i: texel0 + i, phase: x * 0.55 * Math.sign(normal.x || 1) - y * 0.25 });
  });
  // The middle: the black backplane showing, and the aft optics poking out.
  mesh(g, hexGeo(HEX_R, 0.3), m.dark, 0, 0, -0.1);
  mesh(g, cylGeo(0.3, 0.46, 0.9, 12), m.dark, 0, 0, 0.3, { rx: Math.PI / 2 });
  mesh(g, cylGeo(0.2, 0.2, 0.05, 12), m.blue, 0, 0, 0.77, { rx: Math.PI / 2, shadow: false });
  // The secondary mirror on its three struts.
  const sec = v3(0, 0, SEC);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + Math.PI / 2;
    const foot = v3(Math.cos(a) * 2.9, Math.sin(a) * 2.9, bowl(2.9, 0) + 0.05);
    bar(g, m.truss, foot, sec, 0.09, 0.09, true);
  }
  mesh(g, cylGeo(0.42, 0.42, 0.16, 6), m.dark, 0, 0, SEC + 0.05, { rx: Math.PI / 2 });
  mesh(g, cylGeo(0.36, 0.36, 0.06, 6), m.gold, 0, 0, SEC - 0.05, { rx: Math.PI / 2, shadow: false });
  const secGlow = glowSprite(0xffd27a, 0.9, 1.1);
  secGlow.position.copy(sec);
  g.add(secGlow);
  anim.pulse.push({ o: secGlow, base: 0.9, speed: 2.2, phase: texel0 });
  // The truss behind: a frame across the back and braces down to the ship.
  const back = (x: number, y: number) => v3(x, y, -0.45);
  for (const [a, b] of [[back(-3.0, 0), back(3.0, 0)], [back(0, -3.0), back(0, 3.0)], [back(-2.3, -2.0), back(2.3, 2.0)], [back(-2.3, 2.0), back(2.3, -2.0)]]) {
    bar(g, m.truss, a, b, 0.2, 0.2, true);
  }
  for (const f of [back(-2.1, -2.2), back(2.1, -2.2), back(0, -0.4)]) {
    const from = toParent(f);
    const an = v3(from.x * 0.85, footY, from.z);
    bar(parent, m.truss, from, an, 0.22, 0.22, true);
    bar(parent, m.steel, from.clone().lerp(an, 0.2), from.clone().lerp(an, 0.8), 0.28, 0.28);
    mesh(parent, rboxGeo(0.7, 0.24, 0.7, 0.08), m.dark, an.x, an.y, an.z, { shadow: false });
  }
  return toParent(v3(0, -1.3, 0.3));
}

/** Part 2: a honeycomb wing each side, behind him, leaning out. */
function mirrors(root: THREE.Object3D, m: Mats, anim: Anim) {
  return [-1, 1].map((s, k) =>
    mirrorArray(root, m, anim, mirPos(s), mirNormal(s), k * HEX_AT.length, shY(0, 3, 0.9) + 0.1));
}

// ---- Part 3: the pulse engines ------------------------------------------------------

/** One pulse engine: a housing, a silver bell with a glowing throat, rings of light leaving on every beat. Nozzle pointing -Z. */
function pulseEngine(parent: THREE.Object3D, m: Mats, anim: Anim, x: number, y: number, z: number, r: number, len: number) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  mesh(g, cylGeo(r * 1.05, r * 0.95, len, 6), m.dark, 0, 0, len / 2, { rx: Math.PI / 2, ry: Math.PI / 6 });
  mesh(g, cylGeo(r * 1.12, r * 1.12, 0.26, 6), m.gold, 0, 0, len * 0.3, { rx: Math.PI / 2, ry: Math.PI / 6, shadow: false });
  mesh(g, cylGeo(r * 1.12, r * 1.12, 0.12, 6), m.lilac, 0, 0, len * 0.62, { rx: Math.PI / 2, ry: Math.PI / 6, shadow: false });
  const prof = (k: number) => r * (0.66 + 0.42 * (k / 8) ** 2);
  mesh(g, cg(`mirrorBell${r}`, () => new THREE.LatheGeometry(
    Array.from({ length: 9 }, (_, k) => new THREE.Vector2(prof(k), (k / 8) * r * 1.2)), 24).rotateX(-Math.PI / 2)), m.silver, 0, 0, 0);
  mesh(g, cg(`mirrorBellIn${r}`, () => new THREE.LatheGeometry(
    Array.from({ length: 9 }, (_, k) => new THREE.Vector2(prof(k) - 0.05, (k / 8) * r * 1.2)), 24).rotateX(-Math.PI / 2).scale(-1, 1, 1)), m.nozzle, 0, 0, 0, { shadow: false });
  mesh(g, torusGeo(r * 1.08, 0.07, 24), m.gold, 0, 0, -r * 1.2, { shadow: false });
  mesh(g, cylGeo(r * 0.62, r * 0.62, 0.06, 20), m.core, 0, 0, -0.1, { rx: Math.PI / 2, shadow: false });
  // A short steady glow between the beats.
  const cone = new THREE.Mesh(cg(`mirrorGlowCone${r}`, () => new THREE.ConeGeometry(r * 0.8, r * 3.2, 20, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -r * 1.6)), lightMat(0x8fc8ff, 1.2, 0.5, fadeTexture()));
  cone.position.z = -r * 1.0;
  cone.renderOrder = 2;
  g.add(dynamic(cone));
  // The flash on each beat.
  const flash = glowSprite(0xbfe2ff, r * 4, 1.2);
  flash.position.z = -r * 1.3;
  g.add(flash);
  anim.beats.push({ o: flash, base: r * 4 });
  // The rings: one leaves every beat and sails away, growing and fading.
  const N = 5;
  const ringGeo = cg(`mirrorPulseRing${r}`, () => new THREE.TorusGeometry(r, r * 0.12, 8, 32));
  for (let k = 0; k < N; k++) {
    const mat = lightMat(0xcfe8ff, 1.8, 0.9);
    const ring = new THREE.Mesh(ringGeo, mat);
    ring.renderOrder = 2;
    g.add(dynamic(ring));
    anim.rings.push({ o: ring, mat, k, n: N, z0: -r * 1.2, len: 9 });
  }
  return g;
}

/** Part 3: three pulse engines on a thrust frame at the stern. */
function engines(root: THREE.Object3D, m: Mats, anim: Anim) {
  mesh(root, rboxGeo(7.4, 1.8, 0.7, 0.25), m.dark, 0, -0.6, STERN - 0.3);
  mesh(root, boxGeo(7.5, 0.12, 0.74), m.edge, 0, 0.3, STERN - 0.3, { shadow: false });
  pulseEngine(root, m, anim, 0, -0.15, STERN - 1.8, 1.05, 1.6);
  for (const s of [-1, 1]) {
    pulseEngine(root, m, anim, s * 2.8, -0.9, STERN - 1.5, 0.78, 1.3);
    bar(root, m.truss, v3(s * 3.6, -0.6, STERN - 0.3), v3(s * 3.4, -0.9, STERN - 1.4), 0.3, 0.3, true);
  }
}

// ---- Part 4: the star tracker -------------------------------------------------------

/** The star tracker: a mast, a little telescope sweeping to and fro with a thin targeting beam, a ring of reference stars. */
function tracker(parent: THREE.Object3D, m: Mats, anim: Anim, x: number, y: number, z: number, beamLen = 24) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  mesh(g, cylGeo(0.95, 1.15, 0.4, 6), m.dark, 0, 0.2, 0);
  mesh(g, cylGeo(1.0, 1.0, 0.08, 6), m.edge, 0, 0.43, 0, { shadow: false });
  mesh(g, cylGeo(0.22, 0.32, 1.5, 10), m.silver, 0, 1.2, 0);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + 0.5;
    bar(g, m.truss, v3(Math.cos(a) * 0.85, 0.4, Math.sin(a) * 0.85), v3(Math.cos(a) * 0.22, 1.5, Math.sin(a) * 0.22), 0.09);
  }
  mesh(g, cylGeo(0.42, 0.42, 0.12, 6), m.gold, 0, 1.95, 0, { shadow: false });
  // Everything above the mast sweeps.
  const turn = dynamic(new THREE.Group());
  turn.position.y = 2.0;
  g.add(turn);
  anim.sweep.push({ o: turn, amp: 0.75, speed: 0.42, phase: 0 });
  mesh(turn, rboxGeo(0.8, 0.35, 0.8, 0.1), m.dark, 0, 0.17, 0);
  for (const s of [-1, 1]) mesh(turn, rboxGeo(0.12, 0.8, 0.45, 0.04), m.gold, s * 0.46, 0.6, 0);
  const scope = new THREE.Group();
  scope.position.y = 0.75;
  scope.rotation.x = -0.5;
  turn.add(scope);
  mesh(scope, cylGeo(0.34, 0.34, 1.8, 16), m.white, 0, 0, 0.05, { rx: Math.PI / 2 });
  mesh(scope, cylGeo(0.42, 0.38, 0.6, 16), m.dark, 0, 0, 1.15, { rx: Math.PI / 2 });
  mesh(scope, cylGeo(0.36, 0.36, 0.3, 16), m.dark, 0, 0, -0.95, { rx: Math.PI / 2 });
  mesh(scope, cylGeo(0.3, 0.3, 0.04, 16), m.core, 0, 0, 1.43, { rx: Math.PI / 2, shadow: false });
  mesh(scope, cylGeo(0.36, 0.36, 0.1, 16), m.lilac, 0, 0, 0.45, { rx: Math.PI / 2, shadow: false });
  mesh(scope, hexGeo(0.22, 0.05), m.gold, 0, 0.35, -0.2, { rx: -Math.PI / 2, shadow: false });
  for (const s of [-1, 1]) mesh(scope, boxGeo(0.05, 0.36, 0.7), m.silver, s * 0.38, 0, -0.5);
  // The targeting beam: thin, gold-white, fading far ahead.
  const beam = new THREE.Mesh(cg(`mirrorTrackBeam${beamLen}`, () => new THREE.CylinderGeometry(0.03, 0.05, beamLen, 6, 1, true).rotateX(Math.PI / 2).translate(0, 0, beamLen / 2)), lightMat(0xffe7a8, 1.6, 0.55, fadeTexture()));
  beam.position.z = 1.45;
  beam.renderOrder = 2;
  scope.add(dynamic(beam));
  const eye = glowSprite(0xffe7a8, 0.9, 1.8);
  eye.position.z = 1.5;
  scope.add(eye);
  anim.pulse.push({ o: eye, base: 0.9, speed: 5, phase: 0 });
  // The ring of reference stars round the top, turning slowly, each twinkling.
  const ring = dynamic(new THREE.Group());
  ring.position.y = 2.8;
  g.add(ring);
  anim.spin.push({ o: ring, speed: 0.35, axis: 'y' });
  mesh(ring, cg('mirrorStarRing', () => new THREE.TorusGeometry(1.7, 0.025, 6, 48).rotateX(Math.PI / 2)), m.lilac, 0, 0, 0, { shadow: false });
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const st = mesh(ring, starGeo(4, k % 2 ? 0.18 : 0.26, 0.3, 0.04), k % 3 ? m.star : m.edge, Math.cos(a) * 1.7, 0, Math.sin(a) * 1.7, { ry: -a + Math.PI / 2, shadow: false });
    anim.pulse.push({ o: st, base: 1, speed: 3 + (k % 3), phase: k * 1.7 });
    const sp = glowSprite(k % 3 ? 0xdde8ff : 0xffd27a, 0.55, 1.5);
    sp.position.copy(st.position);
    ring.add(sp);
  }
  return g;
}

// ---- Turrets ------------------------------------------------------------------------

/** A turret: a hexagonal base, a head that turns (lilac-silver, gold hexagon cheeks, twin barrels along +Z), muzzle at the barrel tips. */
function turret(parent: THREE.Object3D, m: Mats, x: number, y: number, z: number, s = 1): Turret {
  const root = new THREE.Group();
  root.position.set(x, y, z);
  root.scale.setScalar(s);
  parent.add(root);
  mesh(root, cylGeo(0.95, 1.15, 0.45, 6), m.dark, 0, 0.22, 0);
  mesh(root, cylGeo(1.0, 1.0, 0.1, 6), m.edge, 0, 0.47, 0, { shadow: false });
  mesh(root, cylGeo(0.42, 0.56, 1.2, 12), m.silver, 0, 1.05, 0);
  mesh(root, cylGeo(0.64, 0.64, 0.16, 6), m.gold, 0, 1.6, 0, { shadow: false });
  const head = dynamic(new THREE.Group());
  head.position.y = 2.05;
  root.add(head);
  mesh(head, rboxGeo(1.35, 0.8, 1.5, 0.3), m.lilacMetal, 0, 0, 0);
  mesh(head, rboxGeo(1.4, 0.16, 1.1, 0.06), m.dark, 0, 0.2, -0.1, { shadow: false });
  for (const sx of [-1, 1]) mesh(head, hexGeo(0.36, 0.08), m.mirror, sx * 0.7, 0, -0.1, { ry: sx * Math.PI / 2, shadow: false });
  mesh(head, rboxGeo(0.66, 0.3, 0.6, 0.1), m.dark, 0, 0.5, -0.3);
  mesh(head, sphereGeo(0.13, 8), m.lilac, 0, 0.68, -0.3, { shadow: false });
  for (const bx of [-0.3, 0.3]) {
    mesh(head, cylGeo(0.09, 0.13, 2.0, 10), m.steel, bx, 0.05, 1.25, { rx: Math.PI / 2 });
    mesh(head, cylGeo(0.18, 0.18, 0.5, 6), m.dark, bx, 0.05, 0.8, { rx: Math.PI / 2, shadow: false });
    for (const zz of [1.3, 1.6, 1.9]) mesh(head, cylGeo(0.15, 0.15, 0.08, 10), m.coil, bx, 0.05, zz, { rx: Math.PI / 2, shadow: false });
    mesh(head, sphereGeo(0.15, 10), m.coil, bx, 0.05, 2.26, { shadow: false });
  }
  mesh(head, boxGeo(0.4, 0.14, 0.05), m.edge, 0, 0.18, 0.76, { shadow: false });
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.05, 2.4);
  head.add(muzzle);
  return { root, head, muzzle };
}

/** A black pylon up from the sunshield and a pad for a turret. */
function pylon(root: THREE.Object3D, m: Mats, x: number, top: number, z: number, foot: number) {
  mesh(root, rboxGeo(2.0, 0.4, 2.0, 0.12), m.dark, x, top - 0.2, z);
  mesh(root, boxGeo(2.06, 0.08, 0.3), m.edge, x, top - 0.08, z + 0.9, { shadow: false });
  for (const [dx, dz] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) {
    bar(root, m.truss, v3(x + dx, top - 0.4, z + dz), v3(x + dx * 0.4, foot, z + dz * 0.4), 0.12, 0.12, true);
  }
}

/** Part 4: the star tracker behind him, and a turret each side out on the sunshield. */
function starTracker(root: THREE.Object3D, m: Mats, anim: Anim): Turret[] {
  tracker(root, m, anim, 0, 1.08, STERN + 1.9);
  return [-1, 1].map((s) => {
    const x = s * 6.0;
    const z = 10.4;
    pylon(root, m, x, -0.3, z, shY(SH_LAYERS - 1, z, 0.85));
    return turret(root, m, x, -0.3, z, 0.85);
  });
}

// ---- Part 5: the light cannon -------------------------------------------------------

/**
 * The light cannon along the bow: the core (a glowing ball in a cup of gold
 * hexagons) at z0, a long silver-lilac barrel with gold bands and pulsing
 * coils, a hexagonal muzzle at z1. Returns the core's position.
 */
function lightCannon(parent: THREE.Object3D, m: Mats, anim: Anim, z0: number, z1: number, y: number) {
  const core = v3(0, y + 0.55, z0);
  // The cup: a dark hexagonal base, six gold hexagon petals leaning out.
  mesh(parent, cylGeo(1.0, 1.2, 0.45, 6), m.dark, 0, y - 0.05, z0);
  mesh(parent, cylGeo(1.05, 1.05, 0.08, 6), m.edge, 0, y + 0.2, z0, { shadow: false });
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    const p = new THREE.Group();
    p.position.set(Math.cos(a) * 0.85, core.y - 0.05, z0 + Math.sin(a) * 0.85);
    p.quaternion.setFromUnitVectors(v3(0, 0, 1), v3(-Math.cos(a) * 0.8, 0.75, -Math.sin(a) * 0.8).normalize());
    parent.add(p);
    mesh(p, hexGeo(0.34, 0.08), m.mirror, 0, 0, 0, { shadow: false });
    mesh(p, hexGeo(0.38, 0.06), m.dark, 0, 0, -0.07, { shadow: false });
  }
  mesh(parent, sphereGeo(0.36, 16), m.core, core.x, core.y, core.z, { shadow: false });
  const spinRing = dynamic(mesh(parent, torusGeo(0.6, 0.04, 28), m.edge, core.x, core.y, core.z, { rx: Math.PI / 2, shadow: false }));
  anim.spin.push({ o: spinRing, speed: 2.4, axis: 'x' });
  const glowCore = glowSprite(0xffd890, 3.0, 1.6);
  glowCore.position.copy(core);
  parent.add(glowCore);
  anim.pulse.push({ o: glowCore, base: 3.0, speed: 3.5, phase: 0 });
  // The breech behind the cup.
  mesh(parent, rboxGeo(1.4, 0.5, 2.0, 0.18), m.lilacMetal, 0, y - 0.2, z0 - 1.3);
  for (const s of [-1, 1]) mesh(parent, boxGeo(0.08, 0.2, 1.6), m.lilac, s * 0.72, y - 0.2, z0 - 1.3, { shadow: false });
  // The barrel.
  const b0 = z0 + 0.9;
  const L = z1 - b0;
  mesh(parent, cylGeo(0.34, 0.34, L, 18), m.silver, 0, y, b0 + L / 2, { rx: Math.PI / 2 });
  mesh(parent, cylGeo(0.48, 0.48, L * 0.35, 6), m.lilacMetal, 0, y, b0 + L * 0.2, { rx: Math.PI / 2, ry: Math.PI / 6 });
  mesh(parent, rboxGeo(0.4, 0.2, L * 0.3, 0.08), m.dark, 0, y + 0.47, b0 + L * 0.2);
  for (let k = 0; k < 5; k++) {
    const zz = b0 + L * 0.42 + (k * L * 0.48) / 4;
    mesh(parent, cylGeo(0.48, 0.48, 0.3, 6), m.gold, 0, y, zz, { rx: Math.PI / 2, ry: Math.PI / 6, shadow: false });
    if (k === 4) break;
    const coil = dynamic(mesh(parent, torusGeo(0.42, 0.07, 20), m.coil, 0, y, zz + L * 0.06, { shadow: false }));
    anim.pulse.push({ o: coil, base: 1, speed: 6, phase: -k * 0.9 });
  }
  // A thin gold light line running down the barrel.
  bar(parent, m.edge, v3(0, y + 0.35, b0 + 0.2), v3(0, y + 0.35, z1 - 1.6), 0.07, 0.05);
  // The muzzle: a hexagonal collar, a gold lens, four prongs, a pulsing glow.
  mesh(parent, cylGeo(0.85, 0.5, 1.3, 6), m.lilacMetal, 0, y, z1 - 0.65, { rx: Math.PI / 2, ry: Math.PI / 6 });
  mesh(parent, cylGeo(0.9, 0.9, 0.16, 6), m.dark, 0, y, z1 + 0.02, { rx: Math.PI / 2, ry: Math.PI / 6, shadow: false });
  mesh(parent, cylGeo(0.62, 0.62, 0.06, 6), m.core, 0, y, z1 + 0.12, { rx: Math.PI / 2, ry: Math.PI / 6, shadow: false });
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    const cx = Math.cos(a);
    const cy = Math.sin(a);
    bar(parent, m.gold, v3(cx * 0.75, y + cy * 0.75, z1), v3(cx * 0.45, y + cy * 0.45, z1 + 1.0), 0.16, 0.14, true);
  }
  const muzzleGlow = glowSprite(0xffe08a, 2.6, 1.5);
  muzzleGlow.position.set(0, y, z1 + 0.5);
  parent.add(muzzleGlow);
  anim.pulse.push({ o: muzzleGlow, base: 2.6, speed: 4, phase: 1 });
  return core;
}

/** Thin gold beams from each mirror's secondary to the core, sparks of light running along them. */
function lightBeams(parent: THREE.Object3D, anim: Anim, from: THREE.Vector3[], to: THREE.Vector3) {
  for (const a of from) {
    const len = a.distanceTo(to);
    const geo = new THREE.CylinderGeometry(0.045, 0.045, len, 6, 1, true);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * len * 0.12);
    const mat = lightMat(0xffcf6a, 1.8, 0.85, flowTexture());
    const beam = new THREE.Mesh(geo, mat);
    beam.position.copy(a).lerp(to, 0.5);
    // Cylinder +Y runs from the core back to the mirror, so the flow (scrolling down) runs to the core.
    beam.quaternion.setFromUnitVectors(v3(0, 1, 0), a.clone().sub(to).normalize());
    beam.renderOrder = 2;
    parent.add(dynamic(beam));
    const halo = new THREE.Mesh(cg('mirrorBeamHalo', () => new THREE.CylinderGeometry(0.12, 0.12, 1, 6, 1, true)), lightMat(0xffb84a, 1.0, 0.1));
    halo.scale.y = len;
    halo.position.copy(beam.position);
    halo.quaternion.copy(beam.quaternion);
    halo.renderOrder = 2;
    parent.add(dynamic(halo));
    for (let k = 0; k < 3; k++) {
      const sp = glowSprite(0xffe6a0, 0.7, 2);
      parent.add(sp);
      anim.sparks.push({ o: sp, a: a.clone(), b: to.clone(), speed: 0.55, phase: k / 3 });
    }
  }
}

/** Part 5: the light cannon on the prow, fed by the mirrors, and two more turrets beside it. */
function cannon(root: THREE.Object3D, m: Mats, anim: Anim, foci: THREE.Vector3[]): Turret[] {
  const core = lightCannon(root, m, anim, 9.4, 25, 0.05);
  lightBeams(root, anim, foci, core);
  return [-1, 1].map((s) => {
    const x = s * 3.1;
    const z = 14.0;
    pylon(root, m, x, -0.3, z, shY(SH_LAYERS - 1, z, 0.7));
    return turret(root, m, x, -0.3, z, 0.72);
  });
}

// ---- The ship -----------------------------------------------------------------------

function animate(anim: Anim, m: Mats, dt: number, t: number) {
  for (const s of anim.spin) s.o.rotation[s.axis] += s.speed * dt;
  for (const b of anim.blink) b.m.visible = Math.sin(t * 3 + b.phase) > -0.2;
  for (const p of anim.pulse) p.o.scale.setScalar(p.base * (1 + Math.sin(t * p.speed + p.phase) * 0.15));
  for (const row of anim.chase) {
    const n = row.length;
    const head = (t * 6) % (n + 2);
    row.forEach((l, i) => (l.visible = head - i >= 0 && head - i < 2));
  }
  // The engines beat: a flash, and a new ring leaves each nozzle.
  const u = (t / BEAT) % 1;
  const env = Math.exp(-u * 6);
  for (const r of anim.rings) {
    const a = (r.k + u) / r.n;
    r.o.position.z = r.z0 - a * r.len;
    r.o.scale.setScalar(0.9 + a * 1.4);
    r.mat.opacity = Math.min(1, a * r.n * 6) * (1 - a) ** 1.5;
  }
  for (const b of anim.beats) b.o.scale.setScalar(b.base * (0.45 + env * 0.9));
  m.nozzle.color.setRGB(0.75, 0.9, 1).multiplyScalar(1.2 + env * 2.0);
  for (const s of anim.sweep) s.o.rotation.y = Math.sin(t * s.speed + s.phase) * s.amp;
  for (const s of anim.sparks) s.o.position.lerpVectors(s.a, s.b, (t * s.speed + s.phase) % 1);
  // The shimmer running hex to hex across the mirrors.
  if (anim.hexes.length) {
    const d = m.hexData;
    for (const h of anim.hexes) {
      const w = Math.max(0, Math.sin(t * 1.6 - h.phase));
      const v = Math.min(255, Math.round(255 * (0.2 + 0.8 * w ** 6)));
      d[h.i * 4] = d[h.i * 4 + 1] = d[h.i * 4 + 2] = v;
    }
    m.hexTex.needsUpdate = true;
  }
  sheenTexture().offset.set(t * 0.035, t * 0.012);
  flowTexture().offset.y = t * 1.6;
  m.edge.color.setRGB(1, 0.78, 0.25).multiplyScalar(2.1 + Math.sin(t * 2.6) * 0.4);
  m.core.color.setRGB(1, 0.95, 0.72).multiplyScalar(2.5 + Math.sin(t * 3.1) * 0.5);
  m.coil.color.setRGB(0.62, 0.86, 1).multiplyScalar(2.0 + Math.sin(t * 7) * 0.8);
  m.lilac.color.setRGB(0.78, 0.61, 1).multiplyScalar(2.0 + Math.sin(t * 1.9) * 0.4);
}

/** WEBB's mirror ship. `parts`: how many of its parts he has built (0 to 5). */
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
  if (n >= 1) sunshield(body, m, anim);
  let foci: THREE.Vector3[] = [];
  if (n >= 2) foci = mirrors(body, m, anim);
  if (n >= 3) engines(body, m, anim);
  else {
    // No engines yet: a plain stern plate glowing a little.
    mesh(body, rboxGeo(5.2, 1.9, 0.5, 0.15), m.dark, 0, -0.5, STERN - 0.2);
    mesh(body, cylGeo(0.8, 0.8, 0.1, 6), m.nozzle, 0, -0.5, STERN - 0.5, { rx: Math.PI / 2, ry: Math.PI / 6, shadow: false });
  }
  if (n >= 4) turrets.push(...starTracker(body, m, anim));
  if (n >= 5) turrets.push(...cannon(body, m, anim, foci));
  mergeStatic(body);
  return {
    root,
    turrets,
    update(dt: number, t: number) {
      animate(anim, m, dt, t);
      body.rotation.z = Math.sin(t * 0.5) * 0.02 + Math.sin(t * 1.3) * 0.005;
      body.rotation.x = Math.sin(t * 0.4 + 1) * 0.006;
    },
  };
}

/** One part on its own, for the bay's turntable (0 sun shield … 4 light cannon), about 6 units across on y = 0. */
export function partModel(part: number): THREE.Group {
  const p = Math.max(0, Math.min(4, Math.floor(part)));
  const m = makeMats();
  const anim = newAnim();
  const inner = new THREE.Group();
  if (p === 0) {
    // Stretched up a little, so the five layers show apart on the stand.
    const sh = new THREE.Group();
    sh.scale.y = 2.5;
    inner.add(sh);
    sunshield(sh, m, anim);
  } else if (p === 1) {
    // One honeycomb standing up on its truss, looking forward and up like the telescope.
    mirrorArray(inner, m, anim, v3(0, 4.6, 0), v3(0, 0.4, 1), 0, 0.4);
    mesh(inner, cylGeo(2.6, 3.0, 0.4, 6), m.dark, 0, 0.2, -2.4);
    mesh(inner, cylGeo(2.65, 2.65, 0.08, 6), m.gold, 0, 0.43, -2.4, { shadow: false });
  } else if (p === 2) {
    pulseEngine(inner, m, anim, 0, 1.2, 0, 1.05, 2.4);
    mesh(inner, rboxGeo(3.0, 2.6, 0.5, 0.15), m.dark, 0, 1.2, 2.6);
    mesh(inner, boxGeo(3.1, 0.1, 0.54), m.edge, 0, 2.5, 2.6, { shadow: false });
  } else if (p === 3) {
    tracker(inner, m, anim, -1.6, 0.4, 0, 6);
    turret(inner, m, 2.2, 0.4, 0.4, 0.85);
    mesh(inner, rboxGeo(7.4, 0.4, 3.6, 0.12), m.lilacMetal, 0.3, 0.2, 0.2);
    mesh(inner, boxGeo(7.5, 0.1, 0.3), m.edge, 0.3, 0.35, 2.0, { shadow: false });
  } else {
    lightCannon(inner, m, anim, -6, 8, 1.1);
    turret(inner, m, 2.4, 0, -5.4, 0.72);
    mesh(inner, boxGeo(2.6, 0.5, 6), m.dark, 0, 0.25, -6);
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
