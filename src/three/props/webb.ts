import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTex } from '../city';
import { glowSprite } from '../kit';
import type { PropSpec } from '../nasa';
import type { Prop } from '../perseverance';

/**
 * WEBB: the James Webb Space Telescope. Toy-like and low-poly, but true to the
 * real thing (a kid will hold it up to NASA's pictures):
 *
 *   - the primary mirror: 18 gold hexagons in their honeycomb (columns of
 *     3, 4, 4, 4, 3 round the missing middle one), a shallow bowl, looking
 *     FORWARD and leaning back a little, a slow shimmer running across it;
 *   - its black backplane and truss behind, with the instrument module (black
 *     blankets, gold foil) on the back: what the game's camera looks at;
 *   - the little secondary mirror held out in front on three thin struts (the
 *     laser sits on it), and the black cone of the aft optics in the middle;
 *   - the five-layer kite-shaped SUNSHIELD underneath, silver and lilac, each
 *     layer a little smaller and higher at the rim than the one below, the two
 *     tips turned up like a boat;
 *   - under the sunshield, the spacecraft bus with its solar panel trailing
 *     behind and the small dish antenna looking about under its front.
 *
 * Model space: +Z forward, +X its left. The solar panel's end is just above
 * y = 0 (the spec's `lift` floats it at waist height). The sunshield is 3 units long, so
 * about 0.14 units a metre (the mirror is half as big again as it should be).
 */

// ---- Textures and materials (shared, never freed) ------------------------------------

type MatKey = 'mirror' | 'gold' | 'foil' | 'blanket' | 'dark' | 'strut' | 'silver' | 'grey' | 'white' | 'shieldA' | 'shieldB' | 'shieldUnder' | 'solar' | 'lens';

const HEXES = 18;
let mats: Record<MatKey, THREE.Material> | null = null;
/** One texel a hexagon: how much each glows (the shimmer). */
let glowTex: THREE.DataTexture | null = null;

/** Crinkled foil: gold, or the black blankets (the same crinkles, dark). */
function foilTexture(base: string, light: string, shade: string) {
  return canvasTex(64, 64, (g) => {
    g.fillStyle = base;
    g.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 70; i++) {
      g.fillStyle = Math.random() < 0.5 ? `rgba(${light},${0.2 + Math.random() * 0.4})` : `rgba(${shade},${0.2 + Math.random() * 0.3})`;
      g.beginPath();
      const x = Math.random() * 64;
      const y = Math.random() * 64;
      g.moveTo(x, y);
      for (let k = 0; k < 3; k++) g.lineTo(x + (Math.random() - 0.5) * 18, y + (Math.random() - 0.5) * 18);
      g.fill();
    }
  });
}

/** Solar cells: dark blue, a grid of silver lines. */
function solarTexture() {
  return canvasTex(64, 64, (g) => {
    g.fillStyle = '#15275c';
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = 'rgba(70,110,210,0.5)';
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) if ((i + j) % 2) g.fillRect(i * 16, j * 16, 16, 16);
    g.fillStyle = 'rgba(200,215,240,0.75)';
    for (let i = 0; i <= 4; i++) {
      g.fillRect(i * 16 - 1, 0, 2, 64);
      g.fillRect(0, i * 16 - 1, 64, 2);
    }
  });
}

function mat(k: MatKey): THREE.Material {
  if (!mats) {
    const std = (color: number, metalness: number, roughness: number, extra: THREE.MeshStandardMaterialParameters = {}) =>
      new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
    glowTex = new THREE.DataTexture(new Uint8Array(HEXES * 4).fill(255), HEXES, 1, THREE.RGBAFormat);
    glowTex.magFilter = glowTex.minFilter = THREE.NearestFilter;
    glowTex.needsUpdate = true;
    mats = {
      // The mirrors glow a little of their own gold, so they read as THE golden thing even in shade.
      mirror: std(0xffc640, 1, 0.16, { emissive: 0xffa51e, emissiveMap: glowTex, emissiveIntensity: 1, flatShading: true }),
      gold: std(0xffc640, 1, 0.2, { emissive: 0xffa51e, emissiveIntensity: 0.25 }),
      foil: std(0xffffff, 0.75, 0.38, { map: foilTexture('#c9952f', '255,226,140', '110,70,20') }),
      blanket: std(0xffffff, 0.35, 0.6, { map: foilTexture('#1b1c21', '70,72,84', '0,0,0') }),
      dark: std(0x23252b, 0.5, 0.5),
      strut: std(0x3a3d46, 0.6, 0.4),
      silver: std(0xd4d8de, 0.65, 0.35),
      grey: std(0x8c9097, 0.45, 0.55),
      white: std(0xdcdcd8, 0.1, 0.6),
      // The sunshield's membranes: shiny, crinkly (each facet flat), silver and lilac in turn; pink underneath.
      shieldA: std(0xe9e6f4, 0.9, 0.3, { flatShading: true, emissive: 0x6a5c8a, emissiveIntensity: 0.22 }),
      shieldB: std(0xc9a4ea, 0.85, 0.32, { flatShading: true, emissive: 0x7a3fa0, emissiveIntensity: 0.3 }),
      shieldUnder: std(0xf0a8d2, 0.85, 0.34, { flatShading: true, emissive: 0x9a3a78, emissiveIntensity: 0.3 }),
      solar: std(0xffffff, 0.5, 0.35, { map: solarTexture() }),
      lens: new THREE.MeshPhysicalMaterial({ color: 0x1c2c52, metalness: 0.6, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.05, emissive: 0x0a1630 }),
    };
  }
  return mats[k];
}

// ---- Building: parts merged into one mesh per material -------------------------------

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

class Parts {
  geos = new Map<MatKey, THREE.BufferGeometry[]>();
  /** With `flat`, each face is shaded flat. */
  add(k: MatKey, geo: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, flat = false) {
    _e.set(rx, ry, rz);
    _q.setFromEuler(_e);
    _m.compose(_p.set(x, y, z), _q, _s.set(1, 1, 1));
    return this.addM(k, geo, _m, flat);
  }
  addM(k: MatKey, geo: THREE.BufferGeometry, m: THREE.Matrix4, flat = false) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(m);
    if (flat || !g.attributes.normal) g.computeVertexNormals();
    const clean = new THREE.BufferGeometry();
    clean.setAttribute('position', g.attributes.position);
    clean.setAttribute('normal', g.attributes.normal);
    clean.setAttribute('uv', g.attributes.uv ?? new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    let list = this.geos.get(k);
    if (!list) this.geos.set(k, (list = []));
    list.push(clean);
    return this;
  }
  /** A round rod between two points. */
  tube(k: MatKey, a: THREE.Vector3, b: THREE.Vector3, r: number, seg = 5) {
    const d = b.clone().sub(a);
    _q.setFromUnitVectors(UP, d.clone().normalize());
    _m.compose(a.clone().add(b).multiplyScalar(0.5), _q, _s.set(1, 1, 1));
    return this.addM(k, new THREE.CylinderGeometry(r, r, d.length(), seg, 1, true), _m);
  }
  box(k: MatKey, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    return this.add(k, new THREE.BoxGeometry(w, h, d), x, y, z, rx, ry, rz);
  }
  /** A cylinder whose axis runs along X, Y or Z (`r` is the +axis end, `r2` the other). */
  cyl(k: MatKey, r: number, h: number, x: number, y: number, z: number, ax: 'x' | 'y' | 'z' = 'y', seg = 14, r2 = r) {
    return this.add(k, new THREE.CylinderGeometry(r, r2, h, seg), x, y, z, ax === 'z' ? Math.PI / 2 : 0, 0, ax === 'x' ? -Math.PI / 2 : 0);
  }
  done(): [MatKey, THREE.BufferGeometry][] {
    return [...this.geos.entries()].map(([k, list]) => [k, mergeGeometries(list)!]);
  }
}

const partCache = new Map<string, [MatKey, THREE.BufferGeometry][]>();
function part(key: string, make: (p: Parts) => void) {
  let v = partCache.get(key);
  if (!v) {
    const p = new Parts();
    make(p);
    v = p.done();
    partCache.set(key, v);
  }
  return v;
}
function attach(parent: THREE.Object3D, list: [MatKey, THREE.BufferGeometry][]) {
  for (const [k, g] of list) {
    const m = new THREE.Mesh(g, mat(k));
    m.castShadow = true;
    m.receiveShadow = false;
    parent.add(m);
  }
}

// ---- The measurements -----------------------------------------------------------------

/** The bus, under the middle of the sunshield. */
const BUS_W = 0.56;
const BUS_D = 0.54;
const BUS_Y0 = 0.14;
const BUS_Y1 = 0.47;
const BUS_Y = (BUS_Y0 + BUS_Y1) / 2;

/** The sunshield: five layers, the lowest (the biggest) at SH_Y in the middle. */
const SH_Y = 0.48;
const SH_LAYERS = 5;
const SH_LEN = 1.5;
/** The lowest layer's outline (x, z), round from the front-left: two blunt tips and the two side corners. */
const SH_OUT: [number, number][] = [[0.16, SH_LEN], [1.15, 0.1], [0.2, -SH_LEN], [-0.2, -SH_LEN], [-1.15, 0.1], [-0.16, SH_LEN]];
const shScale = (i: number) => 1 - 0.05 * i;
/** How high layer `i` is at (x, z), `f` of the way from the middle to its rim: layers part towards the rim, and the tips turn up. */
const shY = (i: number, z: number, f: number) => SH_Y + 0.016 * i + 0.042 * i * f * f + 0.14 * (z / SH_LEN) ** 2;

/** The primary mirror: flat-topped hexagons, `HEX_R` from middle to corner, in a bowl `BOWL` deep per unit radius squared. */
const HEX_R = 0.18;
const BOWL = 0.13;
/** The mirror's middle, and how far it leans back. */
const SCOPE = V(0, 1.47, -0.2);
const TILT = 0.2;
/** How far in front of the mirror the secondary sits (along the mirror's own axis). */
const SEC = 1.12;
/** A point given in the mirror's own space (x across, y up the mirror, z out of it), in the model's. */
function scopeAt(x: number, y: number, z: number): THREE.Vector3 {
  return V(x, y, z).applyAxisAngle(V(1, 0, 0), -TILT).add(SCOPE);
}

/** The 18 hexagons: where each is on the mirror (its own space). */
const HEX_AT: THREE.Vector3[] = [];
for (let q = -2; q <= 2; q++) {
  for (let r = -2; r <= 2; r++) {
    const d = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
    if (d < 1 || d > 2) continue;
    const x = 1.5 * HEX_R * q;
    const y = -Math.sqrt(3) * HEX_R * (r + q / 2);
    HEX_AT.push(V(x, y, BOWL * (x * x + y * y)));
  }
}

// ---- The sunshield ----------------------------------------------------------------------

/** One layer's rim: each side of the outline cut in `n`. */
function shRim(i: number, n = 4): [number, number][] {
  const s = shScale(i);
  const out: [number, number][] = [];
  for (let k = 0; k < SH_OUT.length; k++) {
    const a = SH_OUT[k];
    const b = SH_OUT[(k + 1) % SH_OUT.length];
    for (let j = 0; j < n; j++) out.push([(a[0] + ((b[0] - a[0]) * j) / n) * s, (a[1] + ((b[1] - a[1]) * j) / n) * s]);
  }
  return out;
}

/** One layer as triangles (facing up, or with `under` facing down). */
function shLayer(i: number, under: boolean): THREE.BufferGeometry {
  const rim = shRim(i);
  const pos: number[] = [];
  const at = (k: number, f: number) => {
    const [x, z] = rim[k % rim.length];
    return V(x * f, shY(i, z * f, f), z * f);
  };
  const tri = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3) => {
    const up = b.clone().sub(a).cross(c.clone().sub(a)).y > 0;
    const l = up !== under ? [a, b, c] : [a, c, b];
    for (const v of l) pos.push(v.x, v.y, v.z);
  };
  const mid = V(0, shY(i, 0, 0), 0);
  const F = [0.3, 0.65, 1];
  for (let k = 0; k < rim.length; k++) {
    tri(mid, at(k, F[0]), at(k + 1, F[0]));
    for (let j = 0; j < F.length - 1; j++) {
      // The diagonal turns the other way each time: more crinkle.
      if ((k + j) % 2) {
        tri(at(k, F[j]), at(k, F[j + 1]), at(k + 1, F[j + 1]));
        tri(at(k, F[j]), at(k + 1, F[j + 1]), at(k + 1, F[j]));
      } else {
        tri(at(k, F[j]), at(k, F[j + 1]), at(k + 1, F[j]));
        tri(at(k, F[j + 1]), at(k + 1, F[j + 1]), at(k + 1, F[j]));
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
  g.computeVertexNormals();
  return g;
}

/** A corner of the outline (0 front-left tip, 1 left corner, 2 back-left tip, then the right side), on layer `i`. */
function shCorner(k: number, i: number): THREE.Vector3 {
  const s = shScale(i);
  const [x, z] = SH_OUT[k];
  return V(x * s, shY(i, z * s, 1), z * s);
}

// ---- The parts --------------------------------------------------------------------------

const ID = new THREE.Matrix4();

/** Everything that doesn't lean with the mirror: the bus, the sunshield, the tower. */
function craftPart() {
  return part('webbCraft', (p) => {
    // ---- The sunshield: five membranes, silver and lilac in turn from the top down, pink underneath.
    for (let i = 0; i < SH_LAYERS; i++) {
      p.addM((SH_LAYERS - 1 - i) % 2 ? 'shieldB' : 'shieldA', shLayer(i, false), ID);
      p.addM('shieldUnder', shLayer(i, true), ID);
      // A bright hem round each layer, so the five show one above the other at the rim.
      const rim = shRim(i, 1);
      for (let k = 0; k < rim.length; k++) {
        const a = rim[k];
        const b = rim[(k + 1) % rim.length];
        p.tube('silver', V(a[0], shY(i, a[1], 1), a[1]), V(b[0], shY(i, b[1], 1), b[1]), 0.009, 4);
      }
    }
    // The spreader bars that hold the layers apart at the six corners, and the booms out to them.
    for (let k = 0; k < SH_OUT.length; k++) {
      const a = shCorner(k, 0);
      const b = shCorner(k, SH_LAYERS - 1);
      p.tube('dark', a.clone().setY(a.y - 0.03), b.clone().setY(b.y + 0.03), 0.014, 5);
      p.tube('dark', V(Math.sign(a.x) * 0.2, SH_Y - 0.03, a.z * 0.15), a.clone().setY(a.y - 0.025), 0.02, 5);
    }
    // The two pallets the sunshield unfolded from, under it fore and aft.
    for (const s of [-1, 1]) {
      p.box('dark', 0.34, 0.04, 0.7, 0, SH_Y - 0.035, s * 0.55);
      p.box('foil', 0.26, 0.012, 0.5, 0, SH_Y - 0.06, s * 0.55);
    }
    // The little flap at the back tip (the real one trims the push of sunlight).
    p.box('silver', 0.34, 0.012, 0.2, 0, shY(0, -SH_LEN, 1) + 0.035, -SH_LEN - 0.08, 0.5, 0, 0);

    // ---- The bus: black blankets with gold foil sides, star trackers, thrusters at the corners.
    p.box('blanket', BUS_W, BUS_Y1 - BUS_Y0, BUS_D, 0, BUS_Y, 0);
    p.box('foil', BUS_W * 0.8, 0.2, 0.012, 0, BUS_Y, BUS_D / 2 + 0.004);
    for (const s of [-1, 1]) {
      p.box('foil', 0.012, 0.2, BUS_D * 0.8, s * (BUS_W / 2 + 0.004), BUS_Y, 0);
      p.box('silver', 0.012, 0.12, 0.2, s * (BUS_W / 2 + 0.012), BUS_Y, -0.08);
      for (const sz of [-1, 1]) {
        p.box('dark', 0.06, 0.06, 0.06, s * (BUS_W / 2), BUS_Y0 + 0.02, sz * (BUS_D / 2));
        p.cyl('grey', 0.012, 0.05, s * (BUS_W / 2), BUS_Y0 - 0.03, sz * (BUS_D / 2), 'y', 6, 0.024);
      }
    }
    p.box('white', 0.1, 0.08, 0.12, 0.17, BUS_Y0 - 0.03, 0.14);
    p.cyl('lens', 0.03, 0.02, 0.17, BUS_Y0 - 0.03, 0.205, 'z', 8);
    // The dish antenna's mount, under the front pallet.
    p.cyl('grey', 0.03, SH_Y - 0.05 - DISH.y, DISH.x, (DISH.y + SH_Y - 0.05) / 2, DISH.z, 'y', 8);

    // ---- The solar panel: five panels in a row, trailing back and down from the bus.
    {
      const a = V(0, BUS_Y0 + 0.04, -BUS_D / 2);
      const dir = V(0, -0.2, -1).normalize();
      const pitch = Math.atan2(-dir.y, -dir.z);
      p.tube('grey', a, a.clone().addScaledVector(dir, 0.12), 0.02);
      for (let k = 0; k < 4; k++) {
        const c = a.clone().addScaledVector(dir, 0.21 + k * 0.165);
        p.box('solar', 0.5, 0.012, 0.155, c.x, c.y, c.z, -pitch, 0, 0);
        p.box('silver', 0.52, 0.006, 0.165, c.x, c.y - 0.008, c.z, -pitch, 0, 0);
      }
    }

    // ---- The tower that holds the telescope up off the sunshield, and the booster rack behind it.
    p.box('blanket', 0.3, 0.52, 0.26, 0, 0.74, -0.33);
    p.box('foil', 0.32, 0.07, 0.28, 0, 0.6, -0.33);
    p.box('dark', 0.5, 0.05, 0.16, 0, 0.74, -0.5);
    for (const s of [-1, 1]) {
      p.tube('strut', V(s * 0.13, 0.95, -0.3), V(s * 0.4, 0.58, -0.1), 0.014);
      p.tube('strut', V(s * 0.13, 0.95, -0.36), V(s * 0.3, 0.58, -0.62), 0.014);
    }
  });
}

/** The telescope, in the mirror's own space: x across, y up the mirror, z out of it (it leans back as one). */
function scopePart() {
  return part('webbScope', (p) => {
    // ---- The 18 gold hexagons, each tipped to face the focus, thin gaps between; a black back on each, its gold edge showing round it.
    const hex = new THREE.CylinderGeometry(HEX_R * 0.9, HEX_R * 0.95, 0.03, 6).rotateY(Math.PI / 6);
    const back = new THREE.CylinderGeometry(HEX_R * 0.8, HEX_R * 0.8, 0.035, 6).rotateY(Math.PI / 6);
    HEX_AT.forEach((c, i) => {
      const n = V(-2 * BOWL * c.x, -2 * BOWL * c.y, 1).normalize();
      _q.setFromUnitVectors(UP, n);
      const g = hex.clone();
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let k = 0; k < uv.count; k++) uv.setXY(k, (i + 0.5) / HEXES, 0.5);
      _m.compose(c, _q, _s.set(1, 1, 1));
      p.addM('mirror', g, _m, true);
      _m.compose(c.clone().addScaledVector(n, -0.03), _q, _s.set(1, 1, 1));
      p.addM('dark', back, _m, true);
    });
    p.add('dark', back, 0, 0, -0.03, Math.PI / 2, 0, 0, true);

    // ---- The aft optics: the black cone in the middle that the light goes down.
    p.cyl('dark', 0.05, 0.3, 0, 0, 0.14, 'z', 12, 0.13);
    p.cyl('lens', 0.042, 0.012, 0, 0, 0.292, 'z', 12);

    // ---- The secondary mirror, out in front on three thin struts: one from the top, two from the bottom corners.
    p.tube('strut', V(0, 0.8, 0.06), V(0, 0.1, SEC + 0.02), 0.016);
    p.tube('strut', V(0, 0.8, 0.06), V(0, 0.3, 0.42), 0.022);
    for (const s of [-1, 1]) p.tube('strut', V(s * 0.46, -0.6, 0.05), V(s * 0.09, -0.06, SEC + 0.02), 0.016);
    p.cyl('dark', 0.125, 0.09, 0, 0, SEC + 0.05, 'z', 16);
    p.cyl('strut', 0.14, 0.02, 0, 0, SEC + 0.012, 'z', 16);
    p.add('gold', new THREE.SphereGeometry(0.2, 16, 6, 0, Math.PI * 2, 0, 0.6), 0, 0, SEC + 0.17, -Math.PI / 2, 0, 0);

    // ---- Behind: the backplane truss. Ribs across the back of the mirror, then a deeper frame.
    const Z0 = -0.07;
    const Z1 = -0.24;
    const half = (y: number) => (Math.abs(y) < 0.32 ? 0.7 : 0.7 - (Math.abs(y) - 0.32) * 0.75);
    for (const y of [-0.62, -0.31, 0, 0.31, 0.62]) p.tube('strut', V(-half(y), y, Z0), V(half(y), y, Z0), 0.02);
    for (const x of [-0.54, -0.27, 0, 0.27, 0.54]) {
      const h = Math.abs(x) > 0.4 ? 0.44 : 0.72;
      p.tube('strut', V(x, -h, Z0), V(x, h, Z0), 0.02);
    }
    // The frame standing off the back: a hexagon of tubes, tied to the ribs with diagonals, a gold glint at each joint.
    const ring: THREE.Vector3[] = [];
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      ring.push(V(Math.sin(a) * 0.5, Math.cos(a) * 0.56, Z1));
    }
    ring.forEach((a, k) => {
      const b = ring[(k + 1) % 6];
      p.tube('strut', a, b, 0.022);
      p.tube('strut', a, V(a.x * 1.35, a.y * 1.3, Z0), 0.016);
      p.tube('strut', a, V(b.x * 1.35, b.y * 1.3, Z0), 0.012, 4);
      p.tube('strut', a, V(a.x * 0.5, a.y * 0.5, Z0), 0.012, 4);
      p.add('foil', new THREE.SphereGeometry(0.04, 8, 6), a.x, a.y, a.z);
    });
    p.tube('gold', V(-half(0.62), 0.62, Z0 - 0.005), V(half(0.62), 0.62, Z0 - 0.005), 0.024);
    // The instrument module on the back: black blankets, a gold foil band, silver radiators.
    p.box('blanket', 0.56, 0.6, 0.26, 0, -0.14, -0.25);
    p.box('foil', 0.58, 0.1, 0.28, 0, 0.02, -0.25);
    p.box('silver', 0.4, 0.3, 0.012, 0, -0.24, -0.385);
    for (let k = -2; k <= 2; k++) p.box('grey', 0.36, 0.012, 0.014, 0, -0.24 + k * 0.055, -0.392);
    for (const s of [-1, 1]) {
      p.box('silver', 0.012, 0.34, 0.18, s * 0.288, -0.2, -0.25);
      p.box('foil', 0.1, 0.1, 0.08, s * 0.36, 0.3, Z1 + 0.04);
    }
    p.box('dark', 0.2, 0.14, 0.1, 0, 0.26, -0.3);
    // The mast for the beacon, on top.
    p.tube('strut', V(0, 0.76, -0.08), V(0, 0.92, -0.08), 0.012, 4);
  });
}

/** The dish antenna (pivot at its joint, looking along +Z). */
const DISH = V(0, 0.23, 0.44);
function dishPart() {
  return part('webbDish', (p) => {
    const prof: THREE.Vector2[] = [];
    for (let i = 0; i <= 6; i++) {
      const r = 0.012 + 0.18 * (i / 6);
      prof.push(new THREE.Vector2(r, 0.04 + 1.6 * r * r));
    }
    p.add('white', new THREE.LatheGeometry(prof, 20), 0, 0, 0, Math.PI / 2, 0, 0);
    p.add('foil', new THREE.LatheGeometry(prof, 20), 0, 0, -0.008, Math.PI / 2, 0, 0);
    p.add('grey', new THREE.SphereGeometry(0.04, 8, 6), 0, 0, 0);
    p.cyl('grey', 0.012, 0.13, 0, 0, 0.1, 'z', 6);
    p.cyl('silver', 0.03, 0.02, 0, 0, 0.17, 'z', 8);
  });
}

export function webb(): Prop {
  const root = new THREE.Group() as Prop;
  root.name = 'webb';
  // Everything rides in `craft`, which drifts a little (the add-ons ride on it too: see the spec's `rig`).
  const craft = new THREE.Group();
  root.add(craft);
  attach(craft, craftPart());
  const scope = new THREE.Group();
  scope.position.copy(SCOPE);
  scope.rotation.x = -TILT;
  attach(scope, scopePart());
  craft.add(scope);
  for (const m of scope.children) if ((m as THREE.Mesh).material === mat('mirror')) m.castShadow = false;
  const dish = new THREE.Group();
  dish.position.copy(DISH);
  attach(dish, dishPart());
  craft.add(dish);
  // A beacon on the mast on top of the mirror.
  const light = glowSprite(0xff5a4a, 0.3, 2.4);
  light.position.set(0, 0.94, -0.08);
  scope.add(light);

  // The shimmer: a band of light crossing the mirror, corner to corner, hexagon by hexagon.
  const along = HEX_AT.map((c) => (c.x * 0.8 + c.y * 0.6) / 0.8);
  root.update = (_dt, t) => {
    craft.position.y = Math.sin(t * 0.9) * 0.05;
    craft.rotation.z = Math.sin(t * 0.6) * 0.02;
    craft.rotation.x = Math.sin(t * 0.47 + 1) * 0.02;
    dish.rotation.x = 0.3 + Math.sin(t * 0.31 + 2) * 0.18;
    dish.rotation.y = Math.sin(t * 0.4) * 0.5;
    if (glowTex) {
      const d = glowTex.image.data as Uint8Array;
      const w = ((t * 0.3) % 1) * 3.4 - 1.7;
      for (let i = 0; i < HEXES; i++) {
        const k = (along[i] - w) / 0.3;
        const v = Math.round(255 * Math.min(1, 0.16 + 0.75 * Math.exp(-k * k) + 0.04 * Math.sin(t * 1.7 + i * 2.4)));
        d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v;
      }
      glowTex.needsUpdate = true;
    }
    // Two quick blinks, then a pause.
    const ph = t % 1.8;
    light.scale.setScalar(ph < 0.12 || (ph > 0.28 && ph < 0.4) ? 0.34 : 0.07);
  };
  root.update(0, 0);
  return root;
}

// ---- The spec ---------------------------------------------------------------------------

/** An armor panel standing along the sunshield's rim, between two corners of its outline: like the side of a boat. */
function rimPlate(k0: number, k1: number, w: number, h = 0.22): number[] {
  const a = SH_OUT[k0];
  const b = SH_OUT[k1];
  const x = (a[0] + b[0]) / 2;
  const z = (a[1] + b[1]) / 2;
  // Out from the middle, square to the rim.
  let nx = b[1] - a[1];
  let nz = -(b[0] - a[0]);
  if (nx * x + nz * z < 0) {
    nx = -nx;
    nz = -nz;
  }
  const l = Math.hypot(nx, nz);
  return [x + (nx / l) * 0.02, shY(0, z, 1) - 0.03, z + (nz / l) * 0.02, Math.atan2(nx, nz), w, h];
}

const MUZZLE = scopeAt(0, 0, SEC + 0.1);

export const WEBB_SPEC: PropSpec = {
  make: () => webb(),
  // The telescope drifts inside its prop; the add-ons ride along with it.
  rig: (prop) => prop.children[0],
  hover: true,
  scale: 0.92, lift: 0.7, size: 2.75, aimY: MUZZLE.y * 0.92 + 0.7,
  // Round the sunshield's rim like the sides of a boat: the prow, then the front and back of each side.
  plates: {
    chest: rimPlate(5, 0, 0.4, 0.2),
    armL: rimPlate(0, 1, 0.8),
    armR: rimPlate(4, 5, 0.8),
    legL: rimPlate(1, 2, 0.8),
    legR: rimPlate(3, 4, 0.8),
  },
  // The laser sits on the secondary mirror, out in front of everything.
  muzzle: [MUZZLE.x, MUZZLE.y, MUZZLE.z], gun: 0.42,
  // The boosters are on the rack behind the tower, over the back of the sunshield.
  boost: [0, 0.74, -0.56],
  field: [0, 1.15, 0, 1.4, 1.3, 1.8], droneY: 2.55, shoulder: [-0.95, 0.88, -0.05], back: [0, 1.22, -0.62], gadget: 0.7,
  laser: 0xffd166,
};
