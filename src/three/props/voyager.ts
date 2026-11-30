import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTex } from '../city';
import { glowSprite } from '../kit';
import type { PropSpec } from '../nasa';
import type { Prop } from '../perseverance';

/**
 * VOYAGER: NASA's Voyager 1, the probe that left the solar system. Toy-like and
 * low-poly, but true to the real thing (a kid will hold it up to NASA's photos):
 *
 *   - the big white high-gain dish (3.7 m across on the real one), pointing
 *     straight up here so the robot can still face forward: the game's camera
 *     looks down into the bowl from behind, the garage sees the bus under it;
 *   - the ten-sided bus under the dish, in black thermal blankets with gold
 *     foil, the round fuel tank showing underneath;
 *   - the GOLDEN RECORD, bright gold, on the front-right side of the bus;
 *   - the science boom out to its right with the scan platform (the cameras)
 *     at the end, slowly looking about;
 *   - the RTG power boom out to its left: three finned cylinders in a row;
 *   - the long thin magnetometer truss trailing out behind (much shortened:
 *     the real one is 13 m), and two whip antennas in a V underneath.
 *
 * Model space: +Z forward, +X its left. The bus sits just above y = 0 (the
 * spec's `lift` floats it at waist height). The dish is 2.2 units across, so
 * about 0.6 units a metre.
 */

// ---- Textures and materials (shared, never freed) ------------------------------------

type MatKey = 'dish' | 'white' | 'blanket' | 'gold' | 'silver' | 'grey' | 'dark' | 'rtg' | 'lens' | 'brass' | 'record';

let mats: Record<MatKey, THREE.Material> | null = null;

/** The dish: white, with faint panel seams (rings and spokes). The lathe's u runs round it, v from the middle out. */
function dishTexture() {
  return canvasTex(256, 64, (g) => {
    g.fillStyle = '#f6f5f1';
    g.fillRect(0, 0, 256, 64);
    g.fillStyle = 'rgba(120,125,135,0.3)';
    for (let k = 0; k < 12; k++) g.fillRect(Math.round((k / 12) * 256), 0, 1, 64);
    for (const v of [0.3, 0.62]) g.fillRect(0, Math.round(v * 64), 256, 1);
    g.fillStyle = 'rgba(120,125,135,0.5)';
    g.fillRect(0, 61, 256, 3);
  });
}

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

/** The Golden Record's cover: grooves round the edge, and a hint of its engraved diagrams. */
function recordTexture() {
  return canvasTex(128, 128, (g) => {
    g.fillStyle = '#f2b824';
    g.fillRect(0, 0, 128, 128);
    const shine = g.createLinearGradient(0, 0, 128, 128);
    shine.addColorStop(0, 'rgba(255,246,190,0.75)');
    shine.addColorStop(0.45, 'rgba(255,225,110,0)');
    shine.addColorStop(1, 'rgba(150,90,0,0.35)');
    g.fillStyle = shine;
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(110,65,0,0.8)';
    // The grooves.
    g.lineWidth = 2;
    for (const r of [61, 55, 49]) {
      g.beginPath();
      g.arc(64, 64, r, 0, Math.PI * 2);
      g.stroke();
    }
    g.lineWidth = 1.6;
    // Top left: the record seen from above (circles); below it, the pulsar map (a starburst).
    for (const r of [13, 8, 3]) {
      g.beginPath();
      g.arc(44, 44, r, 0, Math.PI * 2);
      g.stroke();
    }
    for (let k = 0; k < 14; k++) {
      const a = k * 0.449 + 0.3;
      const len = 9 + ((k * 7) % 5) * 3;
      g.beginPath();
      g.moveTo(46, 84);
      g.lineTo(46 + Math.cos(a) * len, 84 + Math.sin(a) * len);
      g.stroke();
    }
    // Right: the picture frame, the waves, and the two hydrogen atoms.
    g.strokeRect(70, 32, 26, 18);
    g.beginPath();
    g.arc(83, 41, 6, 0, Math.PI * 2);
    g.stroke();
    g.strokeRect(70, 58, 26, 12);
    for (const x of [76, 92]) {
      g.beginPath();
      g.arc(x, 88, 5, 0, Math.PI * 2);
      g.stroke();
    }
    g.beginPath();
    g.moveTo(81, 88);
    g.lineTo(87, 88);
    g.stroke();
  });
}

function mat(k: MatKey): THREE.Material {
  if (!mats) {
    const std = (color: number, metalness: number, roughness: number, extra: THREE.MeshStandardMaterialParameters = {}) =>
      new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
    const rec = recordTexture();
    mats = {
      dish: std(0xd2d2ce, 0.05, 0.62, { map: dishTexture(), side: THREE.DoubleSide }),
      white: std(0xdcdcd8, 0.1, 0.6),
      blanket: std(0xffffff, 0.35, 0.6, { map: foilTexture('#1b1c21', '70,72,84', '0,0,0') }),
      gold: std(0xffffff, 0.75, 0.38, { map: foilTexture('#c9952f', '255,226,140', '110,70,20') }),
      silver: std(0xd4d8de, 0.65, 0.35),
      grey: std(0x8c9097, 0.45, 0.55),
      dark: std(0x33363c, 0.5, 0.5),
      rtg: std(0x26272c, 0.55, 0.5),
      lens: new THREE.MeshPhysicalMaterial({ color: 0x1c2c52, metalness: 0.6, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.05, emissive: 0x0a1630 }),
      brass: std(0xd9b25a, 0.8, 0.35),
      // It glows a little of its own gold, so it reads as THE golden thing even in shade.
      record: std(0xffffff, 0.85, 0.3, { map: rec, emissive: 0xffc23a, emissiveMap: rec, emissiveIntensity: 0.45 }),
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
  /** With `flat`, each face is shaded flat (for the ten-sided bus). */
  add(k: MatKey, geo: THREE.BufferGeometry, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, flat = false) {
    _e.set(rx, ry, rz);
    _q.setFromEuler(_e);
    _m.compose(_p.set(x, y, z), _q, _s.set(1, 1, 1));
    return this.addM(k, geo, _m, flat);
  }
  addM(k: MatKey, geo: THREE.BufferGeometry, m: THREE.Matrix4, flat = false) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(m);
    if (flat) g.computeVertexNormals();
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

// ---- The spacecraft -------------------------------------------------------------------

/** The bus: ten flat sides, one facing straight forward. */
const BUS_R = 0.7;
const BUS_AP = BUS_R * Math.cos(Math.PI / 10);
const BUS_Y0 = 0.05;
const BUS_Y1 = 0.51;
const BUS_Y = (BUS_Y0 + BUS_Y1) / 2;
const BUS_H = BUS_Y1 - BUS_Y0;
const FACE_W = 2 * BUS_R * Math.sin(Math.PI / 10);
/** The dish: a shallow bowl, its lowest point at DISH_Y, its rim DISH_D higher. */
const DISH_R = 1.1;
const DISH_Y = 0.68;
const DISH_D = 0.36;
const dishY = (r: number) => DISH_Y + DISH_D * (r / DISH_R) ** 2;
/** The little reflector held over the dish on three legs. */
const SUB_Y = 1.4;
/** Where the booms leave the bus (the side faces just behind the middle). */
const BOOM_X = BUS_AP * Math.sin(0.6 * Math.PI);
const BOOM_Z = BUS_AP * Math.cos(0.6 * Math.PI);
/** The scan platform's pivot, at the end of the science boom. */
const SCAN = V(-1.5, BUS_Y, BOOM_Z);
/** The magnetometer boom: from beside the RTG boom's root, out behind. */
const MAG_A = V(0.5, 0.56, -0.5);
const MAG_DIR = V(0.4, 0.1, -0.91).normalize();
const MAG_LEN = 2.25;
const MAG_B = MAG_A.clone().addScaledVector(MAG_DIR, MAG_LEN);

/** The Golden Record's side of the bus. */
const RECORD_DEG = -36;

/** A point on the bus's side: `deg` round from the front towards its left. */
function side(deg: number, y: number, out = 0): THREE.Vector3 {
  const a = (deg * Math.PI) / 180;
  return V(Math.sin(a) * (BUS_AP + out), y, Math.cos(a) * (BUS_AP + out));
}

/** Everything that doesn't move. */
function craftPart() {
  return part('voyagerCraft', (p) => {
    // ---- The bus: black blankets, gold foil bands top and bottom, the fuel tank below.
    p.add('blanket', new THREE.CylinderGeometry(BUS_R, BUS_R, BUS_H, 10), 0, BUS_Y, 0, 0, Math.PI / 10, 0, true);
    for (const y of [BUS_Y0 + 0.03, BUS_Y1 - 0.03]) {
      p.add('gold', new THREE.CylinderGeometry(BUS_R + 0.022, BUS_R + 0.022, 0.07, 10), 0, y, 0, 0, Math.PI / 10, 0, true);
    }
    p.add('gold', new THREE.SphereGeometry(0.36, 18, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), 0, BUS_Y0 + 0.14, 0);
    p.cyl('dark', 0.5, 0.03, 0, BUS_Y1 + 0.01, 0, 'y', 10);
    // Each side has its own kit: gold foil where the armor goes, louvres between.
    for (const deg of [0, 72, -72, 144, -144]) {
      const c = side(deg, BUS_Y, 0.004);
      p.add('gold', new THREE.BoxGeometry(FACE_W * 0.8, BUS_H * 0.56, 0.01), c.x, c.y, c.z, 0, (deg * Math.PI) / 180, 0);
    }
    for (const deg of [36, 108, -108, 180]) {
      const a = (deg * Math.PI) / 180;
      const c = side(deg, BUS_Y, 0.006);
      p.add('silver', new THREE.BoxGeometry(FACE_W * 0.66, BUS_H * 0.5, 0.012), c.x, c.y, c.z, 0, a, 0);
      for (let k = -2; k <= 2; k++) {
        const s = side(deg, BUS_Y + k * 0.042, 0.014);
        p.add('grey', new THREE.BoxGeometry(FACE_W * 0.6, 0.012, 0.012), s.x, s.y, s.z, 0, a, 0);
      }
    }
    // ---- The Golden Record, on the front-right side (the one the garage looks at): its mount, then the disc itself.
    {
      const a = (RECORD_DEG * Math.PI) / 180;
      const c = side(RECORD_DEG, BUS_Y, 0.012);
      p.add('silver', new THREE.BoxGeometry(FACE_W * 0.98, BUS_H * 0.9, 0.024), c.x, c.y, c.z, 0, a, 0);
      const d = side(RECORD_DEG, BUS_Y, 0.04);
      p.add('brass', new THREE.CylinderGeometry(0.2, 0.2, 0.03, 32, 1, true), d.x - Math.sin(a) * 0.015, d.y, d.z - Math.cos(a) * 0.015, Math.PI / 2, 0, -a);
      p.add('record', new THREE.CircleGeometry(0.2, 32), d.x, d.y, d.z, 0, a, 0);
    }

    // ---- The dish, on a ring of struts above the bus.
    const prof: THREE.Vector2[] = [];
    for (let i = 0; i <= 10; i++) {
      const r = 0.02 + (DISH_R - 0.02) * (i / 10);
      prof.push(new THREE.Vector2(r, dishY(r)));
    }
    p.add('dish', new THREE.LatheGeometry(prof, 40), 0, 0, 0);
    p.add('white', new THREE.TorusGeometry(DISH_R, 0.016, 5, 40), 0, dishY(DISH_R), 0, Math.PI / 2, 0, 0);
    p.cyl('white', 0.22, DISH_Y - BUS_Y1 + 0.02, 0, (DISH_Y + BUS_Y1) / 2, 0, 'y', 12, 0.3);
    for (let k = 0; k < 10; k++) {
      const a0 = ((k * 36 + 18) * Math.PI) / 180;
      const a1 = a0 + ((k % 2 ? -1 : 1) * 18 * Math.PI) / 180;
      const r1 = 0.78;
      p.tube('silver', V(Math.sin(a0) * BUS_R * 0.92, BUS_Y1, Math.cos(a0) * BUS_R * 0.92), V(Math.sin(a1) * r1, dishY(r1) - 0.01, Math.cos(a1) * r1), 0.014);
    }
    // The feed horn in the middle, the little reflector over it on three legs, the low-gain antenna on top.
    p.cyl('grey', 0.085, 0.24, 0, DISH_Y + 0.12, 0, 'y', 12, 0.05);
    p.cyl('dark', 0.09, 0.02, 0, DISH_Y + 0.245, 0, 'y', 12);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2 + Math.PI;
      p.tube('silver', V(Math.sin(a) * 0.74, dishY(0.74), Math.cos(a) * 0.74), V(Math.sin(a) * 0.15, SUB_Y, Math.cos(a) * 0.15), 0.013);
    }
    p.add('white', new THREE.SphereGeometry(0.26, 16, 6, 0, Math.PI * 2, Math.PI - 0.72, 0.72), 0, SUB_Y + 0.2, 0);
    p.cyl('white', 0.172, 0.03, 0, SUB_Y + 0.012, 0, 'y', 16);
    p.cyl('grey', 0.06, 0.07, 0, SUB_Y + 0.06, 0, 'y', 10);

    // ---- The science boom (its right): a truss, instruments along it, the scan platform's yoke at the end.
    {
      const x0 = -BOOM_X + 0.03;
      const x1 = SCAN.x + 0.1;
      const h = 0.05;
      for (const sy of [-1, 1]) for (const sz of [-1, 1]) p.tube('silver', V(x0, BUS_Y + sy * h * 1.6, BOOM_Z + sz * h * 1.6), V(x1, BUS_Y + sy * h, BOOM_Z + sz * h), 0.012);
      const n = 6;
      for (let i = 0; i < n; i++) {
        const xa = x0 + ((x1 - x0) * i) / n;
        const xb = x0 + ((x1 - x0) * (i + 1)) / n;
        const s = i % 2 ? 1 : -1;
        const ha = h * (1.6 - (0.6 * i) / n);
        const hb = h * (1.6 - (0.6 * (i + 1)) / n);
        p.tube('silver', V(xa, BUS_Y + s * ha, BOOM_Z + ha), V(xb, BUS_Y - s * hb, BOOM_Z + hb), 0.008, 4);
        p.tube('silver', V(xa, BUS_Y + ha, BOOM_Z + s * ha), V(xb, BUS_Y + hb, BOOM_Z - s * hb), 0.008, 4);
        p.tube('silver', V(xa, BUS_Y - s * ha, BOOM_Z - ha), V(xb, BUS_Y + s * hb, BOOM_Z - hb), 0.008, 4);
      }
      // Cosmic ray and particle instruments: boxes on the boom, one with a little drum.
      p.box('gold', 0.16, 0.14, 0.16, -0.92, BUS_Y + 0.13, BOOM_Z);
      p.cyl('silver', 0.05, 0.1, -0.92, BUS_Y + 0.24, BOOM_Z, 'y', 10);
      p.box('white', 0.14, 0.12, 0.14, -1.14, BUS_Y - 0.12, BOOM_Z + 0.02);
      p.cyl('dark', 0.035, 0.1, -1.14, BUS_Y - 0.12, BOOM_Z + 0.12, 'z', 8);
      p.box('dark', 0.1, 0.1, 0.1, -1.27, BUS_Y + 0.1, BOOM_Z - 0.02);
      p.cyl('grey', 0.05, 0.2, SCAN.x, SCAN.y - 0.02, SCAN.z, 'y', 10);
    }

    // ---- The RTG boom (its left): a frame out to three finned cylinders in a row.
    {
      const x0 = BOOM_X - 0.03;
      const x1 = 0.92;
      const RTG_X = x1 + 0.15;
      for (const [dy, dz] of [[0.14, 0], [-0.1, 0.12], [-0.1, -0.12]]) {
        p.tube('silver', V(x0, BUS_Y + dy, BOOM_Z + dz), V(x1, BUS_Y + dy * 0.6, BOOM_Z + dz * 0.6), 0.014);
      }
      p.tube('silver', V(x0, BUS_Y + 0.14, BOOM_Z), V(x1, BUS_Y - 0.06, BOOM_Z + 0.07), 0.009, 4);
      p.tube('silver', V(x0, BUS_Y - 0.1, BOOM_Z - 0.12), V(x1, BUS_Y + 0.084, BOOM_Z), 0.009, 4);
      p.cyl('grey', 0.11, 0.03, x1, BUS_Y, BOOM_Z, 'x', 12);
      for (let i = 0; i < 3; i++) {
        const x = RTG_X + i * 0.29;
        p.cyl('rtg', 0.1, 0.25, x, BUS_Y, BOOM_Z, 'x', 14);
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2 + 0.3;
          p.box('rtg', 0.22, 0.085, 0.014, x, BUS_Y + Math.sin(a) * 0.135, BOOM_Z + Math.cos(a) * 0.135, -a, 0, 0);
        }
        p.cyl('grey', 0.115, 0.035, x + 0.145, BUS_Y, BOOM_Z, 'x', 14);
      }
      p.cyl('dark', 0.06, 0.04, RTG_X + 2 * 0.29 + 0.17, BUS_Y, BOOM_Z, 'x', 10);
    }

    // ---- The magnetometer boom: a long, thin three-sided lattice from its canister, two sensors on it.
    {
      const side1 = V(MAG_DIR.z, 0, -MAG_DIR.x).normalize();
      const side2 = MAG_DIR.clone().cross(side1).normalize();
      const w = 0.045;
      const corner = (k: number, t: number) => {
        const a = (k / 3) * Math.PI * 2 + Math.PI / 2;
        return MAG_A.clone().addScaledVector(MAG_DIR, t).addScaledVector(side1, Math.cos(a) * w).addScaledVector(side2, Math.sin(a) * w);
      };
      _q.setFromUnitVectors(UP, MAG_DIR);
      _m.compose(MAG_A.clone().addScaledVector(MAG_DIR, -0.06), _q, _s.set(1, 1, 1));
      p.addM('gold', new THREE.CylinderGeometry(0.085, 0.085, 0.3, 12), _m);
      p.tube('silver', V(0.42, BUS_Y1, -0.42), MAG_A, 0.02);
      for (let k = 0; k < 3; k++) p.tube('brass', corner(k, 0.05), corner(k, MAG_LEN), 0.009, 4);
      const bays = 14;
      for (let i = 0; i < bays; i++) {
        const t0 = 0.05 + ((MAG_LEN - 0.05) * i) / bays;
        const t1 = 0.05 + ((MAG_LEN - 0.05) * (i + 1)) / bays;
        for (let k = 0; k < 3; k++) {
          p.tube('brass', corner(k, t0), corner((k + 1) % 3, t1), 0.006, 3);
          p.tube('brass', corner(k, t1), corner((k + 1) % 3, t1), 0.006, 3);
        }
      }
      for (const t of [MAG_LEN * 0.52, MAG_LEN]) {
        _m.compose(MAG_A.clone().addScaledVector(MAG_DIR, t), _q, _s.set(1, 1, 1));
        p.addM('gold', new THREE.CylinderGeometry(0.075, 0.075, 0.1, 10), _m);
      }
    }

    // ---- Two whip antennas, in a V under the back of the bus.
    for (const s of [-1, 1]) {
      const a = V(s * 0.22, BUS_Y0 + 0.02, -0.5);
      const b = a.clone().addScaledVector(V(s * 0.75, -0.4, -0.52).normalize(), 1.45);
      p.box('dark', 0.08, 0.07, 0.08, a.x, a.y, a.z);
      p.tube('brass', a, b, 0.011, 4);
    }
    // Thruster clusters and the star tracker: small dark kit round the bottom edge.
    for (const deg of [54, -54, 126, -126]) {
      const c = side(deg, BUS_Y0 + 0.02, 0.05);
      p.box('dark', 0.07, 0.06, 0.07, c.x, c.y, c.z, 0, (deg * Math.PI) / 180, 0);
      p.cyl('grey', 0.012, 0.05, c.x, c.y - 0.045, c.z, 'y', 6, 0.024);
    }
    p.box('white', 0.12, 0.1, 0.16, side(36, BUS_Y1 + 0.06, -0.08).x, BUS_Y1 + 0.06, side(36, 0, -0.08).z, 0, (36 * Math.PI) / 180, 0);
  });
}

/** The scan platform (pivot at its middle, the cameras looking along +Z). */
function scanPart() {
  return part('voyagerScan', (p) => {
    p.box('white', 0.2, 0.2, 0.2, 0, 0.02, 0);
    p.box('gold', 0.21, 0.07, 0.21, 0, -0.09, 0);
    // Narrow-angle camera (the long one) and the wide-angle camera beside it.
    p.cyl('white', 0.062, 0.34, 0.11, 0.1, 0.1, 'z', 12);
    p.cyl('dark', 0.068, 0.04, 0.11, 0.1, 0.28, 'z', 12);
    p.cyl('lens', 0.05, 0.02, 0.11, 0.1, 0.295, 'z', 12);
    p.cyl('white', 0.048, 0.16, -0.02, 0.17, 0.12, 'z', 10);
    p.cyl('lens', 0.038, 0.02, -0.02, 0.17, 0.205, 'z', 10);
    // The infrared instrument's little gold telescope dish.
    p.add('gold', new THREE.CylinderGeometry(0.15, 0.06, 0.09, 16), -0.19, 0.0, 0.09, Math.PI / 2, 0, 0);
    p.cyl('dark', 0.14, 0.012, -0.19, 0.0, 0.137, 'z', 16);
    p.cyl('silver', 0.02, 0.1, -0.19, 0.0, 0.18, 'z', 6);
    // Ultraviolet spectrometer and the photopolarimeter.
    p.box('dark', 0.1, 0.1, 0.26, 0.1, -0.1, 0.06);
    p.box('silver', 0.08, 0.08, 0.14, -0.04, -0.15, 0.08);
  });
}

export function voyager(): Prop {
  const root = new THREE.Group() as Prop;
  root.name = 'voyager';
  // Everything rides in `craft`, which drifts a little (the add-ons ride on it too: see the spec's `rig`).
  const craft = new THREE.Group();
  root.add(craft);
  attach(craft, craftPart());
  const scan = new THREE.Group();
  scan.position.copy(SCAN);
  attach(scan, scanPart());
  craft.add(scan);
  // A beacon at the end of the magnetometer boom.
  const light = glowSprite(0xff5a4a, 0.3, 2.4);
  light.position.copy(MAG_B).addScaledVector(MAG_DIR, 0.07);
  craft.add(light);
  root.update = (_dt, t) => {
    scan.rotation.y = Math.sin(t * 0.4) * 0.7;
    scan.rotation.x = Math.sin(t * 0.27 + 1) * 0.18;
    craft.position.y = Math.sin(t * 1.1) * 0.05;
    craft.rotation.z = Math.sin(t * 0.7) * 0.02;
    craft.rotation.x = Math.sin(t * 0.55 + 1) * 0.02;
    // Two quick blinks, then a pause.
    const ph = t % 1.8;
    light.scale.setScalar(ph < 0.12 || (ph > 0.28 && ph < 0.4) ? 0.34 : 0.07);
  };
  root.update(0, 0);
  return root;
}

const PLATE_W = FACE_W * 0.9;
const PLATE_H = BUS_H * 0.84;
/** An armor panel flat on the bus's side, `deg` round from the front. */
function plate(deg: number): number[] {
  const c = side(deg, BUS_Y, 0.012);
  return [c.x, c.y, c.z, (deg * Math.PI) / 180, PLATE_W, PLATE_H];
}

export const VOYAGER_SPEC: PropSpec = {
  make: () => voyager(),
  // The spacecraft drifts inside its prop; the add-ons ride along with it.
  rig: (prop) => prop.children[0],
  hover: true,
  scale: 0.88, lift: 0.95, size: 2.5, aimY: 2.3,
  // Five of the bus's ten sides (the Golden Record keeps its own, between the front and the right).
  plates: {
    chest: plate(0),
    armL: plate(72),
    armR: plate(-72),
    legL: plate(144),
    legR: plate(-144),
  },
  // The laser sits on top of the little reflector over the dish, where the real low-gain antenna is.
  muzzle: [0, SUB_Y + 0.13, 0.02], gun: 0.5,
  boost: [0, BUS_Y, -BUS_AP - 0.04],
  field: [0, 0.75, 0, 1.45, 1.05, 1.45], droneY: 2.1, shoulder: [-0.62, 1.12, 0.1], back: [0, BUS_Y + 0.05, -BUS_AP - 0.1], gadget: 0.7,
  laser: 0xffd166,
};
