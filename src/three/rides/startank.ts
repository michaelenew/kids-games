import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTex } from '../city';
import type { Dropship } from '../dropship';
import { coneGeo, cylGeo, glow, glowSprite, glowTexture, mesh, rboxGeo, sphereGeo, torusGeo } from '../kit';
import type { Turret } from '../moon';

/**
 * RHINO's star tank: a flying tank in RHINO's army-green camo, for the flight
 * between the Pillars of Creation. Heavy and armoured: a broad slab-sided
 * hull, the railed deck sunk between two armoured bulwarks, a rhino-horn ram
 * low on the prow. Each part he builds bolts on more:
 *
 *   1. Armored hull: thick sloped camo plates bolted round the hull, the bulwarks, the horn ram, hazard stripes.
 *   2. Grav tracks: two long anti-gravity track pods along the sides, bands of light running back along them, a hum glow underneath.
 *   3. Twin railguns: two long railguns on the forward corners, glowing blue rails, crackling tips.
 *   4. Missile racks: two box racks on the rear quarters, and two turrets on the tracks.
 *   5. Mega turret: a huge tank turret on the stern deck behind him, its long barrel reaching forward past his left side, and two more turrets on the prow.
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

/** A box whose UVs follow its size, so camo and stripes keep their scale on long plates. */
function pboxGeo(w: number, h: number, d: number) {
  return cg(`stPbox${w},${h},${d}`, () => {
    const g = new THREE.BoxGeometry(w, h, d);
    const uv = g.attributes.uv;
    // Faces: +x, -x, +y, -y, +z, -z; four vertices each.
    const dims: [number, number][] = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) {
      for (let i = 0; i < 4; i++) {
        const k = f * 4 + i;
        uv.setXY(k, uv.getX(k) * dims[f][0] * 0.3 + w * 0.07, uv.getY(k) * dims[f][1] * 0.3 + d * 0.05);
      }
    }
    return g;
  });
}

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
const NOSE_Z = 13.4;
const BULWARK_IN = 4.45;
const BULWARK_TOP = 1.0;
const TRACK_X = 7.65;
const TRACK_Y = -1.9;
const TRACK_Z0 = -14.2;
const TRACK_Z1 = 8.6;
const MEGA_Z = -13.9;
const CAMO = 0x5a9a2e;
const GUN = 0x3b414d;
const LIME = 0x9dff6a;
const ORANGE = 0xff8a1f;

// ---- Textures -----------------------------------------------------------------------

/**
 * The deck: gunmetal tread plate, an orange-and-dark hazard edge, a dark lane
 * with lime chevrons running to the bow, and RHINO's horn badge in an orange
 * ring under his feet. Canvas top is the back of the tank.
 */
function deckTexture() {
  return ct('startankDeck', () => canvasTex(DECK_HW * 2 * PX, (DECK_FRONT - DECK_BACK) * PX, (g) => {
    const W = DECK_HW * 2 * PX;
    const H = (DECK_FRONT - DECK_BACK) * PX;
    let seed = 17;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const P = PX * 2;
    for (let y = 0; y < H; y += P) {
      for (let x = -P / 2; x < W; x += P) {
        const v = 116 + Math.floor(rnd() * 18);
        g.fillStyle = `rgb(${v},${v + 6},${v - 4})`;
        g.fillRect(x, y, P, P);
        // Tread-plate bumps, alternating like diamond plate.
        g.fillStyle = 'rgba(255,255,255,0.16)';
        for (let by = 6; by < P - 4; by += 10) {
          for (let bx = 6; bx < P - 4; bx += 10) {
            g.save();
            g.translate(x + bx, y + by);
            g.rotate(((bx + by) / 10) % 2 ? 0.8 : -0.8);
            g.fillRect(-3.5, -1, 7, 2);
            g.restore();
          }
        }
        g.fillStyle = 'rgba(255,255,255,0.2)';
        g.fillRect(x + 3, y + 3, P - 6, 2);
        g.fillStyle = 'rgba(10,14,6,0.35)';
        g.fillRect(x + 3, y + P - 5, P - 6, 2);
        g.fillStyle = 'rgba(30,34,24,0.85)';
        for (const [bx, by] of [[7, 7], [P - 10, 7], [7, P - 10], [P - 10, P - 10]]) {
          g.beginPath();
          g.arc(x + bx + 1.5, y + by + 1.5, 2.6, 0, Math.PI * 2);
          g.fill();
        }
      }
    }
    g.fillStyle = '#2c3128';
    for (let x = P / 2; x < W; x += P) g.fillRect(x - 1.5, 0, 3, H);
    for (let y = 0; y <= H; y += P) g.fillRect(0, y - 1.5, W, 3);
    const cx = W / 2;
    const cy = -DECK_BACK * PX;
    // The dark lane to the bow, edged in orange, with lime chevrons pointing forward.
    g.fillStyle = '#262a24';
    g.fillRect(cx - PX * 1.1, cy + PX * 1.6, PX * 2.2, H - cy - PX * 1.6);
    g.fillStyle = '#ff8a1f';
    g.fillRect(cx - PX * 1.1 - 4, cy + PX * 1.6, 4, H - cy - PX * 1.6);
    g.fillRect(cx + PX * 1.1, cy + PX * 1.6, 4, H - cy - PX * 1.6);
    g.fillStyle = '#9dff6a';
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
    // The badge under his feet: an orange ring, dark inside, camo green, a lime rhino horn.
    g.fillStyle = '#ff8a1f';
    g.beginPath();
    g.arc(cx, cy, PX * 1.75, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#1d211a';
    g.beginPath();
    g.arc(cx, cy, PX * 1.45, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#3f6b22';
    g.beginPath();
    g.arc(cx, cy, PX * 1.2, 0, Math.PI * 2);
    g.fill();
    // Two horns, curving up towards the bow (canvas down).
    g.fillStyle = '#b8ff8a';
    const k = PX * 0.1;
    g.beginPath();
    g.moveTo(cx - 6 * k, cy - 6 * k);
    g.quadraticCurveTo(cx - 5 * k, cy + 6 * k, cx + 4 * k, cy + 10 * k);
    g.quadraticCurveTo(cx + 0 * k, cy + 3 * k, cx + 5 * k, cy - 6 * k);
    g.closePath();
    g.fill();
    g.beginPath();
    g.moveTo(cx + 1 * k, cy - 8 * k);
    g.quadraticCurveTo(cx + 2 * k, cy - 2 * k, cx + 6 * k, cy + 0 * k);
    g.quadraticCurveTo(cx + 5 * k, cy - 5 * k, cx + 7 * k, cy - 8 * k);
    g.closePath();
    g.fill();
    // An orange walkway line across, behind him.
    g.fillStyle = 'rgba(255,138,31,0.7)';
    g.fillRect(0, PX * 2.5, W, 6);
    // "RHINO" across the bow, upside down on the canvas so it reads right from behind him.
    g.save();
    g.translate(cx, H - PX * 1.25);
    g.rotate(Math.PI);
    g.font = `bold ${PX * 1.05}px sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#9dff6a';
    g.strokeStyle = '#151912';
    g.lineWidth = 5;
    g.strokeText('RHINO', 0, 0);
    g.fillText('RHINO', 0, 0);
    g.restore();
    // Hazard edge, orange and dark.
    g.save();
    g.beginPath();
    g.rect(0, 0, W, H);
    g.rect(10, 10, W - 20, H - 20);
    g.clip('evenodd');
    g.fillStyle = '#ff8a1f';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#1b1d18';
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

/** Camo blotches with plate seams and rivets, on white (multiplies the green paint). */
function camoTexture() {
  return ct('startankCamo', () => {
    const t = canvasTex(256, 256, (g) => {
      let seed = 29;
      const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, 256, 256);
      const shades = ['rgba(52,48,22,0.62)', 'rgba(16,36,12,0.6)', 'rgba(190,178,120,0.5)', 'rgba(70,95,30,0.5)'];
      for (let i = 0; i < 70; i++) {
        g.fillStyle = shades[i % 4];
        const x = rnd() * 256;
        const y = rnd() * 256;
        const rx = 10 + rnd() * 26;
        const ry = 6 + rnd() * 14;
        const a = rnd() * 3;
        // Draw wrapped so the pattern tiles.
        for (const ox of [-256, 0, 256]) {
          for (const oy of [-256, 0, 256]) {
            g.beginPath();
            g.ellipse(x + ox, y + oy, rx, ry, a, 0, Math.PI * 2);
            g.fill();
          }
        }
      }
      // Plate seams.
      g.fillStyle = 'rgba(18,22,10,0.55)';
      g.fillRect(0, 0, 256, 3);
      g.fillRect(0, 128, 256, 3);
      g.fillRect(0, 0, 3, 256);
      g.fillRect(150, 0, 3, 128);
      g.fillRect(84, 128, 3, 128);
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.fillRect(0, 3, 256, 2);
      g.fillRect(0, 131, 256, 2);
      g.fillStyle = 'rgba(18,22,10,0.6)';
      for (let x = 10; x < 256; x += 21) {
        g.beginPath();
        g.arc(x, 11, 2.5, 0, Math.PI * 2);
        g.arc(x, 139, 2.5, 0, Math.PI * 2);
        g.fill();
      }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  });
}

/** Orange and dark hazard stripes. */
function hazardTexture() {
  return ct('startankHazard', () => {
    const t = canvasTex(64, 64, (g) => {
      g.fillStyle = '#ff8a1f';
      g.fillRect(0, 0, 64, 64);
      g.fillStyle = '#1b1d18';
      for (let q = -64; q < 128; q += 32) {
        g.beginPath();
        g.moveTo(q, 0);
        g.lineTo(q + 16, 0);
        g.lineTo(q + 16 - 64, 64);
        g.lineTo(q - 64, 64);
        g.fill();
      }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  });
}

/** For the flames: bright at the bottom (the nozzle), fading to nothing at the top. */
function plumeTexture() {
  return ct('startankPlume', () => canvasTex(16, 128, (g) => {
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
    hull: d(new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, metalness: 0.6, roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.3, flatShading: true })),
    camo: d(new THREE.MeshPhysicalMaterial({ color: CAMO, map: camoTexture(), metalness: 0.3, roughness: 0.5, clearcoat: 0.5, clearcoatRoughness: 0.3 })),
    camoDark: d(new THREE.MeshPhysicalMaterial({ color: 0x40701f, map: camoTexture(), metalness: 0.3, roughness: 0.55, clearcoat: 0.4, clearcoatRoughness: 0.35 })),
    olive: d(new THREE.MeshStandardMaterial({ color: 0x2f3a22, metalness: 0.5, roughness: 0.5 })),
    gun: d(new THREE.MeshStandardMaterial({ color: GUN, metalness: 0.8, roughness: 0.38 })),
    dark: d(new THREE.MeshStandardMaterial({ color: 0x1a1d22, metalness: 0.6, roughness: 0.5 })),
    steel: d(new THREE.MeshStandardMaterial({ color: 0x9aa3ae, metalness: 0.85, roughness: 0.3 })),
    frame: d(new THREE.MeshStandardMaterial({ color: 0x6f7883, metalness: 0.8, roughness: 0.35 })),
    bolt: d(new THREE.MeshStandardMaterial({ color: 0x80888f, metalness: 0.9, roughness: 0.3 })),
    horn: d(new THREE.MeshPhysicalMaterial({ color: 0xd9dde2, metalness: 0.9, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.1 })),
    hazard: d(new THREE.MeshStandardMaterial({ map: hazardTexture(), metalness: 0.3, roughness: 0.5 })),
    orange: d(new THREE.MeshPhysicalMaterial({ color: ORANGE, metalness: 0.3, roughness: 0.4, clearcoat: 0.8 })),
    white: d(new THREE.MeshStandardMaterial({ color: 0xe8ebe2, metalness: 0.2, roughness: 0.4 })),
    deck: d(new THREE.MeshStandardMaterial({ map: deckTexture(), color: 0xdfe3da, metalness: 0.4, roughness: 0.6 })),
    deckSide: d(new THREE.MeshStandardMaterial({ color: 0x4a5048, metalness: 0.6, roughness: 0.45 })),
    lime: glow(LIME, 1.5),
    amber: glow(ORANGE, 1.7),
    red: glow(0xff4a3a, 2.6),
    rail: glow(0x3aa8ff, 1.7),
    railCore: glow(0xbfe8ff, 2.0),
    coil: glow(0x4cc9ff, 2.6),
    grav: glow(0x7dff9a, 2.4),
    gravDim: glow(0x2f9a4a, 1.6),
    hot: glow(0xffb054, 2.8),
    nozzle: glow(0x9fffc0, 1.8),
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
  /** Groups of evenly spaced tread bands, slid along Z by up to one spacing and wrapped. */
  treads: { o: THREE.Object3D; step: number; speed: number }[];
  hum: { mat: THREE.MeshBasicMaterial; base: number; phase: number }[];
  arcs: { line: THREE.Line; a: THREE.Vector3; b: THREE.Vector3; reach: number; next: number }[];
  sparks: { o: THREE.Object3D; base: number }[];
  traverse: { o: THREE.Object3D; base: number; amp: number; speed: number }[];
  elevate: { o: THREE.Object3D; base: number; amp: number; speed: number }[];
}
const newAnim = (): Anim => ({
  spin: [], blink: [], pulse: [], flames: [], chase: [], treads: [], hum: [], arcs: [], sparks: [], traverse: [], elevate: [],
});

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

/** A cross-section (x, y) extruded along +Z for `len`. */
function prism(key: string, pts: [number, number][], len: number, bevel = 0.05) {
  return cg(key, () => {
    const s = new THREE.Shape();
    pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y)));
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: len, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1 });
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.3, uv.getY(i) * 0.3);
    return geo;
  });
}

/** A chunky hex bolt head; its axis along local Y. */
const boltGeo = () => cylGeo(0.1, 0.11, 0.1, 6);

/**
 * An armour plate (w × h × d, thickness along local X) in a group at `p` turned by `r`,
 * with rows of chunky bolts on its outer (+X·side) face.
 */
function armorPlate(parent: THREE.Object3D, m: Mats, mat: THREE.Material, p: THREE.Vector3, r: THREE.Euler, h: number, d: number, side: number, t = 0.36, rows = 2) {
  const g = new THREE.Group();
  g.position.copy(p);
  g.rotation.copy(r);
  parent.add(g);
  mesh(g, pboxGeo(t, h, d), mat, 0, 0, 0);
  // A raised lip round the edge and bolts along the top and bottom.
  mesh(g, boxGeo(t + 0.04, 0.12, d - 0.1), m.olive, side * 0.02, h / 2 - 0.08, 0, { shadow: false });
  const n = Math.max(2, Math.round(d / 0.9));
  for (let r2 = 0; r2 < rows; r2++) {
    const y = rows === 1 ? 0 : (r2 === 0 ? h / 2 - 0.3 : -h / 2 + 0.25);
    for (let k = 0; k < n; k++) {
      const z = -d / 2 + 0.35 + (k * (d - 0.7)) / (n - 1);
      mesh(g, boltGeo(), m.bolt, side * (t / 2 + 0.04), y, z, { rz: Math.PI / 2, shadow: false });
    }
  }
  return g;
}

// ---- The hull -----------------------------------------------------------------------

/** One ring of the tank's cross-section: a flat top, a sloped upper flank, a slab side, the belly tucking in. */
function ringPts(hw: number, yt: number, yb: number): [number, number][] {
  const h = yt - yb;
  const half: [number, number][] = [[hw * 0.86, yt], [hw, yt - h * 0.3], [hw, yt - h * 0.66], [hw * 0.8, yb + h * 0.05], [hw * 0.42, yb]];
  return [...half, ...half.slice().reverse().map(([x, y]) => [-x, y] as [number, number])];
}

/** A long body lofted through cross-sections [z, half-width, top, bottom], flat-shaded, coloured per band. */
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
        if (back) tri(ctr, a, b, 0x23262d);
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
/** Bare steel: light on the flanks, gunmetal sides, a dark belly. */
const HULL_COLS = [0x7a838f, 0x5d6570, 0x3e434c, 0x262930, 0x1d1f24, 0x262930, 0x3e434c, 0x5d6570, 0x7a838f, 0x8a929d];
const HULL_SECS: [number, number, number, number][] = [
  [STERN, 5.2, -0.35, -2.5],
  [-15.2, 5.9, -0.1, -2.95],
  [-13, 6.0, -0.05, -3.1],
  [6.5, 6.0, -0.05, -3.1],
  [9, 5.8, -0.55, -3.05],
  [12, 5.3, -1.55, -2.95],
  [NOSE_Z, 4.7, -2.1, -2.85],
];
/** The hull's top surface height at z (on the glacis it slopes down to the nose). */
function topAt(z: number) {
  for (let i = 0; i + 1 < HULL_SECS.length; i++) {
    const [z0, , y0] = HULL_SECS[i];
    const [z1, , y1] = HULL_SECS[i + 1];
    if (z >= z0 && z <= z1) return y0 + ((y1 - y0) * (z - z0)) / (z1 - z0);
  }
  return -2.1;
}

/** Posts and two bars along a straight line: the deck rail. */
function rail(parent: THREE.Object3D, m: Mats, a: THREE.Vector3, b: THREE.Vector3, h = 1.0) {
  const len = a.distanceTo(b);
  const n = Math.max(1, Math.round(len / 2));
  for (let k = 0; k <= n; k++) {
    const p = a.clone().lerp(b, k / n);
    mesh(parent, boxGeo(0.24, h, 0.24), m.gun, p.x, p.y + h / 2, p.z);
    mesh(parent, boxGeo(0.36, 0.16, 0.36), m.dark, p.x, p.y + 0.08, p.z, { shadow: false });
    mesh(parent, boxGeo(0.32, 0.12, 0.32), m.lime, p.x, p.y + h + 0.04, p.z, { shadow: false });
  }
  bar(parent, m.amber, a.clone().setY(a.y + h * 0.45), b.clone().setY(b.y + h * 0.45), 0.07);
  bar(parent, m.steel, a.clone().setY(a.y + h), b.clone().setY(b.y + h), 0.14, 0.11);
}

/** The bare hull: the steel body with its frame ribs, the deck, the rails, the stern deck. */
function hull(root: THREE.Object3D, m: Mats, anim: Anim, armored: boolean) {
  mesh(root, loft('startankHull', HULL_SECS, HULL_COLS), m.hull, 0, 0, 0);
  // Frame ribs and stringers along the slab sides (armour covers them later).
  for (const s of [-1, 1]) {
    for (let z = -14.5; z <= 6.5; z += 2.5) mesh(root, boxGeo(0.16, 1.15, 0.3), m.frame, s * 6.04, -1.5, z, { shadow: false });
    bar(root, m.frame, v3(s * 6.06, -1.0, -15), v3(s * 6.06, -1.0, 6.5), 0.14, 0.16);
    bar(root, m.frame, v3(s * 6.06, -2.0, -15), v3(s * 6.06, -2.0, 6.5), 0.14, 0.16);
    for (let z = -13; z <= 5; z += 4.5) mesh(root, boxGeo(0.08, 0.5, 1.2), m.gravDim, s * 6.02, -1.5, z + 1.25, { shadow: false });
  }
  // The deck plate he stands on, with amber lights round its edge.
  const W = DECK_HW * 2;
  const D = DECK_FRONT - DECK_BACK;
  const zc = (DECK_BACK + DECK_FRONT) / 2;
  mesh(root, cg('startankDeckTop', () => new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2)), m.deck, 0, 0, zc, { shadow: false }).receiveShadow = true;
  mesh(root, boxGeo(W + 0.2, 0.3, D + 0.2), m.deckSide, 0, -0.16, zc, { shadow: false });
  for (let z = DECK_BACK + 1; z < DECK_FRONT; z += 2) {
    for (const x of [-DECK_HW - 0.1, DECK_HW + 0.1]) mesh(root, boxGeo(0.12, 0.12, 0.5), m.amber, x, -0.12, z, { shadow: false });
  }
  // The stern deck behind him: steel tread plate, a grille with a lime glow, a hatch.
  mesh(root, pboxGeo(10.2, 0.3, 3.7), m.frame, 0, -0.15, -13.95);
  mesh(root, rboxGeo(3.6, 0.2, 2.2, 0.06), m.dark, 0, 0.06, -14.0);
  for (let k = 0; k < 5; k++) mesh(root, boxGeo(3.2, 0.06, 0.16), k % 2 ? m.gun : m.gravDim, 0, 0.17, -14.9 + k * 0.45, { shadow: false });
  mesh(root, cylGeo(0.7, 0.75, 0.2, 14), m.gun, 3.2, 0.1, -13.4);
  mesh(root, cylGeo(0.5, 0.5, 0.06, 14), m.frame, 3.2, 0.22, -13.4, { shadow: false });
  // Rails: on the deck edge while the hull is bare, on top of the bulwarks once they're bolted on.
  for (const s of [-1, 1]) {
    if (armored) rail(root, m, v3(s * 4.72, BULWARK_TOP, DECK_BACK + 0.6), v3(s * 4.72, BULWARK_TOP, 6.6), 0.55);
    else rail(root, m, v3(s * (DECK_HW - 0.25), 0, DECK_BACK + 0.6), v3(s * (DECK_HW - 0.25), 0, DECK_FRONT - 0.3));
    rail(root, m, v3(s * (DECK_HW - 0.25), 0, DECK_FRONT - 0.3), v3(s * 1.6, 0, DECK_FRONT - 0.3), 0.55);
  }
  // Runway lights in the lane, running forward one after another.
  for (const s of [-1, 1]) {
    const row: THREE.Object3D[] = [];
    for (let z = 2.4; z < DECK_FRONT - 0.6; z += 1.25) row.push(dynamic(mesh(root, boxGeo(0.28, 0.06, 0.28), m.lime, s * 1.55, 0.03, z, { shadow: false })));
    anim.chase.push(row);
  }
  // Under the belly: a dark keel with lime lights.
  mesh(root, rboxGeo(4, 0.6, 22, 0.25), m.dark, 0, -3.25, -3);
  for (let i = 0; i < 6; i++) mesh(root, boxGeo(0.6, 0.15, 1.4), m.gravDim, 0, -3.58, -12 + i * 3.6, { shadow: false });
  // Nose lights low on the bow.
  for (const s of [-1, 1]) {
    const l = dynamic(mesh(root, sphereGeo(0.16, 8), m.red, s * 4.2, -2.4, NOSE_Z + 0.05, { shadow: false }));
    anim.blink.push({ m: l, phase: s * 1.5 });
  }
}

/** No armour yet: a plain steel stern plate, glowing a little. */
function plainStern(root: THREE.Object3D, m: Mats) {
  mesh(root, rboxGeo(9.6, 2.3, 0.45, 0.12), m.gun, 0, -1.45, STERN - 0.15);
  for (const s of [-1, 1]) mesh(root, cylGeo(0.7, 0.7, 0.1, 16), m.nozzle, s * 2.6, -1.5, STERN - 0.42, { rx: Math.PI / 2, shadow: false });
}

// ---- Part 1: armoured hull ------------------------------------------------------------

/** The rhino horn: a steel cone bent upwards, base at the origin, pointing +Z. */
function hornGeo(r: number, len: number, bend: number) {
  return cg(`startankHorn${r},${len},${bend}`, () => {
    const g = new THREE.ConeGeometry(r, len, 18, 10);
    g.rotateX(Math.PI / 2);
    g.translate(0, 0, len / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const z = p.getZ(i);
      p.setY(i, p.getY(i) + bend * (z / len) ** 2);
    }
    g.computeVertexNormals();
    return g;
  });
}

/** The ram: an armoured block low on the nose, a big bent horn and a small one behind it, a hazard collar. */
function hornRam(parent: THREE.Object3D, m: Mats, x: number, y: number, z: number) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  mesh(g, rboxGeo(3.6, 1.2, 1.8, 0.25), m.camoDark, 0, 0, -0.2);
  mesh(g, pboxGeo(3.7, 0.3, 1.6), m.hazard, 0, 0.5, -0.2, { shadow: false });
  for (const s of [-1, 1]) {
    mesh(g, rboxGeo(0.9, 0.9, 1.4, 0.15), m.gun, s * 1.55, -0.1, 0.5, { ry: s * 0.4 });
    for (const yy of [0.25, -0.25]) mesh(g, boltGeo(), m.bolt, s * 1.0, yy, 0.72, { rx: Math.PI / 2, shadow: false });
  }
  mesh(g, cylGeo(0.92, 0.98, 0.45, 18), m.hazard, 0, 0.0, 0.75, { rx: Math.PI / 2 });
  mesh(g, cylGeo(1.0, 1.0, 0.12, 18), m.gun, 0, 0.0, 1.0, { rx: Math.PI / 2, shadow: false });
  mesh(g, hornGeo(0.85, 4.2, 1.1), m.horn, 0, 0.0, 1.0);
  mesh(g, hornGeo(0.42, 1.7, 0.45), m.horn, 0, 0.75, -0.2, { rx: -0.35 });
  // A lime sight light either side.
  for (const s of [-1, 1]) mesh(g, boxGeo(0.4, 0.14, 0.06), m.lime, s * 1.1, 0.2, 0.71, { shadow: false });
  return g;
}

/** The bulwark on one side: a thick wall along the deck with a sloped outer face. */
function bulwark(parent: THREE.Object3D, m: Mats, anim: Anim, s: number) {
  const pts: [number, number][] = [[BULWARK_IN, -0.5], [BULWARK_IN, BULWARK_TOP], [5.05, BULWARK_TOP], [6.2, -0.2], [6.2, -0.5]].map(([x, y]) => [s * x, y] as [number, number]);
  const z0 = DECK_BACK - 0.4;
  const z1 = 7.0;
  mesh(parent, prism(`startankBulwark${s}`, pts, z1 - z0), m.camo, 0, 0, z0);
  // Gunmetal cap on top, bolts along the sloped face, an armoured end at the bow in hazard stripes.
  mesh(parent, boxGeo(0.66, 0.1, z1 - z0), m.gun, s * 4.76, BULWARK_TOP + 0.06, (z0 + z1) / 2, { shadow: false });
  const slope = Math.atan2(BULWARK_TOP + 0.2, 6.2 - 5.05);
  for (let z = z0 + 0.8; z < z1 - 0.3; z += 1.1) {
    mesh(parent, boltGeo(), m.bolt, s * 5.62, 0.45, z, { rz: -s * slope, shadow: false });
  }
  for (let z = z0 + 2.4; z < z1; z += 4.6) {
    mesh(parent, boxGeo(0.06, 0.32, 1.6), m.olive, s * 5.5, 0.55, z, { rz: s * (Math.PI / 2 - slope), shadow: false });
  }
  mesh(parent, pboxGeo(1.8, 1.35, 0.14), m.hazard, s * 5.3, 0.3, z1 + 0.1);
  mesh(parent, pboxGeo(1.8, 1.35, 0.14), m.hazard, s * 5.3, 0.3, z0 - 0.1);
  const l = dynamic(mesh(parent, sphereGeo(0.14, 8), m.amber, s * 4.75, BULWARK_TOP + 0.2, z1 + 0.15, { shadow: false }));
  anim.blink.push({ m: l, phase: 2 + s });
}

/** The glacis: a thick camo plate laid on the sloping nose, bolted along its edges, a hazard band across the front, headlamps. */
function glacis(root: THREE.Object3D, m: Mats) {
  const gl = new THREE.Group();
  gl.position.set(0, -0.12, 7.4);
  gl.rotation.x = Math.atan2(2.0, 6.0);
  root.add(gl);
  mesh(gl, slab('startankGlacis', [[-5.95, 0], [5.95, 0], [4.85, 6.1], [-4.85, 6.1]], 0.28, 0.06), m.camo, 0, 0.3, 0);
  mesh(gl, slab('startankGlacisIn', [[-3.4, 1.0], [3.4, 1.0], [2.8, 4.6], [-2.8, 4.6]], 0.1, 0.03), m.camoDark, 0, 0.38, 0);
  mesh(gl, pboxGeo(9.6, 0.3, 0.7), m.hazard, 0, 0.18, 5.75, { shadow: false });
  for (let k = 0; k < 9; k++) mesh(gl, boltGeo(), m.bolt, -4.8 + k * 1.2, 0.36, 0.35, { shadow: false });
  for (const s of [-1, 1]) {
    for (let k = 0; k < 4; k++) mesh(gl, boltGeo(), m.bolt, s * (5.55 - k * 0.27), 0.36, 0.9 + k * 1.4, { shadow: false });
    // Tow hooks and headlamps.
    mesh(gl, rboxGeo(0.9, 0.5, 0.6, 0.12), m.gun, s * 3.9, 0.5, 4.6);
    mesh(gl, cylGeo(0.2, 0.2, 0.08, 12), m.hot, s * 3.9, 0.55, 4.92, { rx: Math.PI / 2, shadow: false });
  }
}

/** Part 1: sloped armour plates bolted round the hull, the bulwarks, the glacis, the horn ram, hazard stripes. */
function armor(root: THREE.Object3D, m: Mats, anim: Anim) {
  const tilt = 0.22;
  for (const s of [-1, 1]) {
    bulwark(root, m, anim, s);
    // Five big skirt plates down each slab side, leaning in at the top.
    for (let k = 0; k < 5; k++) {
      const z = -13.4 + k * 3.95;
      armorPlate(root, m, k % 2 ? m.camoDark : m.camo, v3(s * 6.42, -1.4, z), new THREE.Euler(0, 0, s * tilt), 2.15, 3.85, s);
    }
    // Cheek plates angling in along the glacis.
    armorPlate(root, m, m.camo, v3(s * 5.95, -1.85, 9.8), new THREE.Euler(0, -s * 0.17, s * tilt, 'YXZ'), 1.5, 5.8, s, 0.34, 1);
    // A hazard band along the bottom of the skirts.
    bar(root, m.hazard, v3(s * 6.62, -2.45, -15.3), v3(s * 6.62, -2.45, 6.9), 0.12, 0.3);
    // Lime running lights along the top of the skirts.
    for (let z = -12; z <= 4; z += 4) mesh(root, boxGeo(0.08, 0.1, 0.8), m.lime, s * 6.36, -0.28, z, { shadow: false });
  }
  glacis(root, m);
  hornRam(root, m, 0, -2.35, NOSE_Z + 0.1);
  // The stern: a thick sloped plate, a hazard band, tail lights, exhaust grilles glowing lime.
  armorPlate(root, m, m.camo, v3(0, -1.45, STERN - 0.25), new THREE.Euler(0, Math.PI / 2, 0.2), 2.4, 10.6, 1, 0.45);
  mesh(root, pboxGeo(10.8, 0.35, 0.5), m.hazard, 0, -0.42, STERN - 0.3, { shadow: false });
  for (const s of [-1, 1]) {
    mesh(root, rboxGeo(2.4, 1.0, 0.3, 0.1), m.dark, s * 2.4, -1.6, STERN - 0.55);
    for (let k = 0; k < 3; k++) mesh(root, boxGeo(2.0, 0.08, 0.06), m.lime, s * 2.4, -1.9 + k * 0.3, STERN - 0.72, { shadow: false });
    const tl = dynamic(mesh(root, boxGeo(0.6, 0.25, 0.1), m.red, s * 4.7, -0.8, STERN - 0.5, { shadow: false }));
    anim.blink.push({ m: tl, phase: s });
  }
}

// ---- Part 2: grav tracks ------------------------------------------------------------

/** A flame: three nested cones, a glow at the nozzle. Points down -Z. */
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
  const cone = (rr: number, l: number) => cg(`startankFlame${rr},${l}`, () => new THREE.ConeGeometry(rr, l, 18, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -l / 2));
  const layers: [number, number, number, number, number][] = [
    [r * 1.05, len, 0x2fd66a, 1.0, 0.4],
    [r * 0.75, len * 0.7, 0x8fffb8, 1.1, 0.5],
    [r * 0.4, len * 0.42, 0xf0fff4, 1.3, 0.75],
  ];
  for (const [rr, l, c, b, o] of layers) {
    const f = new THREE.Mesh(cone(rr, l), pm(c, b, o));
    f.renderOrder = 2;
    plume.add(f);
  }
  const flare = glowSprite(0x8fffb0, r * 4, 0.9);
  flare.position.z = -0.3;
  plume.add(flare);
  anim.flames.push({ o: plume, phase: Math.random() * 6 });
  return plume;
}

/**
 * One grav track: a long armoured pod shaped like a tank track, its glowing
 * tread bands sliding back along the top and the outer face (and forward
 * underneath), a hum glow beneath it, emitters at the back. Centred on (x, y).
 */
function gravTrack(parent: THREE.Object3D, m: Mats, anim: Anim, x: number, y: number, struts = true) {
  const s = Math.sign(x) || 1;
  const g = new THREE.Group();
  g.position.set(x, y, 0);
  parent.add(g);
  const R = 0.95;
  const z0 = TRACK_Z0;
  const z1 = TRACK_Z1;
  const L = z1 - z0;
  const zc = (z0 + z1) / 2;
  // The casing: a long box with round ends, like a track run round two big wheels.
  mesh(g, rboxGeo(2.0, R * 2, L - R * 2, 0.12), m.gun, 0, 0, zc);
  for (const zz of [z0 + R, z1 - R]) {
    mesh(g, cylGeo(R, R, 2.0, 24), m.gun, 0, 0, zz, { rz: Math.PI / 2 });
    // Hub caps: a hazard ring and a glowing core.
    for (const side of [-1, 1]) {
      mesh(g, cylGeo(0.62, 0.62, 0.08, 20), m.hazard, side * 1.03, 0, zz, { rz: Math.PI / 2, shadow: false });
      mesh(g, cylGeo(0.34, 0.34, 0.1, 16), m.grav, side * 1.05, 0, zz, { rz: Math.PI / 2, shadow: false });
    }
  }
  // Dark channels the treads run in: along the top, the bottom and the outer face.
  mesh(g, boxGeo(1.7, 0.06, L - R * 2), m.dark, 0, R + 0.01, zc, { shadow: false });
  mesh(g, boxGeo(1.7, 0.06, L - R * 2), m.dark, 0, -R - 0.01, zc, { shadow: false });
  mesh(g, boxGeo(0.06, 0.9, L - R * 2), m.dark, s * 1.01, -0.3, zc, { shadow: false });
  mesh(g, boxGeo(0.04, 0.14, L - R * 2), m.gravDim, s * 1.04, -0.3, zc, { shadow: false });
  // An armour skirt over the upper outer face, and a camo fairing along the top inside edge.
  armorPlate(g, m, m.camo, v3(s * 1.15, 0.52, zc), new THREE.Euler(0, 0, 0), 0.75, L - 2.4, s, 0.22, 1);
  mesh(g, pboxGeo(0.7, 0.32, L - 2.4), m.camoDark, -s * 0.62, R + 0.12, zc);
  // The tread bands: groups of bars one step apart, slid back by up to a step each frame.
  const step = 0.9;
  const treadGroup = (yy: number, xx: number, geo: THREE.BufferGeometry, speed: number) => {
    const tg = new THREE.Group();
    g.add(tg);
    for (let zz = z0 + R + step; zz <= z1 - R; zz += step) mesh(tg, geo, m.grav, xx, yy, zz, { shadow: false });
    mergeStatic(tg);
    anim.treads.push({ o: dynamic(tg), step, speed });
  };
  treadGroup(R + 0.05, 0, boxGeo(1.5, 0.06, 0.28), -3.2);
  treadGroup(-R - 0.05, 0, boxGeo(1.5, 0.06, 0.28), 3.2);
  treadGroup(-0.3, s * 1.05, boxGeo(0.06, 0.62, 0.24), -3.2);
  // The bow: an orange running light and a lime emitter; the stern: two emitters with short flames.
  const head = dynamic(mesh(g, sphereGeo(0.16, 8), m.amber, s * 0.6, 0.5, z1 + 0.02, { shadow: false }));
  anim.blink.push({ m: head, phase: s * 0.7 });
  for (const yy of [0.35, -0.35]) {
    const e = new THREE.Group();
    e.position.set(0, yy, z0 + 0.15);
    g.add(e);
    mesh(e, cylGeo(0.36, 0.42, 0.5, 16), m.dark, 0, 0, 0, { rx: Math.PI / 2 });
    mesh(e, torusGeo(0.38, 0.06, 18), m.grav, 0, 0, -0.26, { shadow: false });
    mesh(e, cylGeo(0.28, 0.28, 0.05, 16), m.nozzle, 0, 0, -0.27, { rx: Math.PI / 2, shadow: false });
    flame(e, anim, 0.3, 4.2).position.z = -0.3;
  }
  // The hum underneath: a long soft glow lying flat under the pod, and glowing dots along it.
  const humMat = new THREE.MeshBasicMaterial({
    map: glowTexture(), color: new THREE.Color(0x6dff8e).multiplyScalar(1.6), transparent: true, opacity: 0.55,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });
  humMat.userData.disposable = true;
  const hum = new THREE.Mesh(cg('startankHum', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), humMat);
  hum.scale.set(4.2, 1, L + 4);
  hum.position.set(0, -R - 0.35, zc);
  hum.renderOrder = 2;
  g.add(dynamic(hum));
  anim.hum.push({ mat: humMat, base: 0.55, phase: s });
  for (let k = 0; k < 5; k++) {
    const sp = glowSprite(0x7dff9a, 2.2, 1.0);
    sp.position.set(0, -R - 0.5, z0 + 2 + k * (L - 4) / 4);
    g.add(sp);
    anim.pulse.push({ o: sp, base: 2.2, speed: 5, phase: k * 1.1 + s });
  }
  if (!struts) return g;
  // Struts to the hull.
  for (const zz of [-11, -3, 4]) {
    bar(parent, m.gun, v3(s * 6.2, -1.9, zz), v3(x - s * 0.9, y, zz), 0.9, 0.6, true);
    bar(parent, m.amber, v3(s * 6.3, -1.55, zz), v3(x - s * 1.0, y + 0.32, zz), 0.1, 0.06);
  }
  return g;
}

/** Part 2: a grav track along each side. */
function tracks(root: THREE.Object3D, m: Mats, anim: Anim) {
  for (const s of [-1, 1]) gravTrack(root, m, anim, s * TRACK_X, TRACK_Y);
}

// ---- Part 3: twin railguns ----------------------------------------------------------

/** A crackling arc between two points, bowing out by `reach`; re-drawn jaggedly every few frames. */
function arc(parent: THREE.Object3D, anim: Anim, a: THREE.Vector3, b: THREE.Vector3, reach: number) {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(10 * 3), 3));
  const mat = new THREE.LineBasicMaterial({ color: new THREE.Color(0xbfe8ff).multiplyScalar(2.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  mat.userData.disposable = true;
  const line = new THREE.Line(geo, mat);
  line.frustumCulled = false;
  line.renderOrder = 3;
  parent.add(dynamic(line));
  anim.arcs.push({ line, a, b, reach, next: 0 });
}

/** A railgun: a mount, a breech, two long rails with glowing blue inner faces, coils, and a crackling tip. Breech at z0, tips at z1. */
function railgun(parent: THREE.Object3D, m: Mats, anim: Anim, x: number, y: number, z0: number, z1: number) {
  const g = new THREE.Group();
  g.position.set(x, y, 0);
  parent.add(g);
  const L = z1 - z0;
  // The mount and breech.
  mesh(g, rboxGeo(1.5, 0.7, 2.6, 0.15), m.camo, 0, -0.1, z0 + 0.6);
  mesh(g, pboxGeo(1.56, 0.16, 0.5), m.hazard, 0, 0.3, z0 + 1.6, { shadow: false });
  mesh(g, rboxGeo(1.1, 1.1, 2.2, 0.2), m.gun, 0, 0.55, z0 + 0.4);
  mesh(g, cylGeo(0.36, 0.36, 2.4, 14), m.dark, 0, 0.55, z0 - 0.4, { rx: Math.PI / 2 });
  for (const s of [-1, 1]) mesh(g, boxGeo(0.06, 0.5, 1.6), m.rail, s * 0.56, 0.55, z0 + 0.4, { shadow: false });
  const ry = 0.55;
  // The two rails, one above the other, glowing on their inner faces, a plasma line between.
  const rl = L - 1.5;
  const rz = z0 + 1.5 + rl / 2;
  for (const sy of [-1, 1]) {
    mesh(g, boxGeo(0.56, 0.22, rl), m.gun, 0, ry + sy * 0.32, rz);
    mesh(g, boxGeo(0.62, 0.08, rl * 0.96), m.steel, 0, ry + sy * 0.45, rz, { shadow: false });
    mesh(g, boxGeo(0.36, 0.05, rl), m.rail, 0, ry + sy * 0.2, rz, { shadow: false });
    // Forked tips.
    mesh(g, boxGeo(0.56, 0.22, 0.7), m.steel, 0, ry + sy * 0.38, z1 - 0.1, { rx: -sy * 0.18 });
  }
  const core = dynamic(mesh(g, boxGeo(0.07, 0.07, rl), m.railCore, 0, ry, rz, { shadow: false }));
  anim.pulse.push({ o: core, base: 1, speed: 13, phase: x });
  // Clamps along the rails, with blue coils racing forward.
  const coils: THREE.Object3D[] = [];
  const n = Math.max(3, Math.round(rl / 1.6));
  for (let k = 0; k < n; k++) {
    const zz = z0 + 2.0 + (k * (rl - 1.4)) / (n - 1);
    mesh(g, rboxGeo(0.86, 1.08, 0.28, 0.06), m.gun, 0, ry, zz);
    if (k % 2 === 0) mesh(g, boxGeo(0.9, 0.12, 0.3), m.orange, 0, ry + 0.5, zz, { shadow: false });
    coils.push(dynamic(mesh(g, boxGeo(0.92, 0.1, 0.1), m.coil, 0, ry - 0.5, zz + 0.18, { shadow: false })));
  }
  anim.chase.push(coils);
  // A power cable along the side.
  bar(g, m.dark, v3(-Math.sign(x || 1) * 0.42, ry - 0.3, z0 + 0.8), v3(-Math.sign(x || 1) * 0.42, ry - 0.3, z1 - 1.2), 0.12, 0.12);
  // The crackling tip: arcs leaping out between the rails, and flickering sparks.
  const top = v3(0, ry + 0.22, z1 + 0.2);
  const bot = v3(0, ry - 0.22, z1 + 0.2);
  arc(g, anim, top, bot, 0.9);
  arc(g, anim, top, bot, 0.5);
  for (const yy of [ry + 0.2, ry - 0.2, ry]) {
    const sp = glowSprite(0x8fd8ff, 0.9, 1.8);
    sp.position.set(0, yy, z1 + (yy === ry ? 0.5 : 0.2));
    g.add(sp);
    anim.sparks.push({ o: sp, base: yy === ry ? 1.6 : 0.8 });
  }
  return g;
}

/** Part 3: a railgun on each forward corner, on the bulwarks. */
function railguns(root: THREE.Object3D, m: Mats, anim: Anim) {
  for (const s of [-1, 1]) {
    railgun(root, m, anim, s * 5.35, BULWARK_TOP + 0.3, 3.4, 16.6);
    // A bracket under the mount, and a strut down to the glacis.
    mesh(root, rboxGeo(1.2, 1.1, 2.0, 0.12), m.gun, s * 5.5, 0.45, 4.0);
    bar(root, m.gun, v3(s * 5.35, BULWARK_TOP + 0.4, 11.2), v3(s * 5.0, topAt(11.2) + 0.2, 11.2), 0.35, 0.3, true);
  }
}

// ---- Turrets ------------------------------------------------------------------------

/** A tank turret: a base, a head that turns (twin stubby cannons along +Z), muzzle at the barrel tips. */
function turret(parent: THREE.Object3D, m: Mats, x: number, y: number, z: number, s = 1): Turret {
  const root = new THREE.Group();
  root.position.set(x, y, z);
  root.scale.setScalar(s);
  parent.add(root);
  mesh(root, cylGeo(1.0, 1.2, 0.45, 16), m.gun, 0, 0.22, 0);
  mesh(root, cylGeo(1.05, 1.05, 0.14, 16), m.hazard, 0, 0.47, 0, { shadow: false });
  mesh(root, cylGeo(0.5, 0.64, 1.1, 12), m.camoDark, 0, 1.0, 0);
  mesh(root, cylGeo(0.72, 0.72, 0.16, 14), m.gun, 0, 1.55, 0, { shadow: false });
  const head = dynamic(new THREE.Group());
  head.position.y = 2.0;
  root.add(head);
  // A squat, sloped armoured head.
  mesh(head, rboxGeo(1.5, 0.75, 1.5, 0.14), m.camo, 0, 0, -0.1);
  mesh(head, rboxGeo(1.3, 0.5, 0.7, 0.1), m.camo, 0, -0.05, 0.75, { rx: 0.5 });
  mesh(head, rboxGeo(1.54, 0.14, 1.2, 0.05), m.gun, 0, 0.3, -0.2, { shadow: false });
  mesh(head, rboxGeo(0.62, 0.32, 0.6, 0.1), m.gun, -0.25, 0.5, -0.35);
  mesh(head, boxGeo(0.3, 0.12, 0.05), m.lime, -0.25, 0.55, -0.04, { shadow: false });
  mesh(head, boxGeo(1.56, 0.12, 0.3), m.orange, 0, -0.2, -0.75, { shadow: false });
  for (const sx of [-1, 1]) for (const zz of [-0.55, 0.25]) mesh(head, boltGeo(), m.bolt, sx * 0.77, 0.12, zz, { rz: Math.PI / 2, shadow: false });
  for (const bx of [-0.32, 0.32]) {
    mesh(head, cylGeo(0.13, 0.16, 1.9, 12), m.gun, bx, 0.05, 1.3, { rx: Math.PI / 2 });
    mesh(head, cylGeo(0.2, 0.2, 0.42, 12), m.camoDark, bx, 0.05, 0.75, { rx: Math.PI / 2, shadow: false });
    mesh(head, rboxGeo(0.34, 0.3, 0.42, 0.05), m.dark, bx, 0.05, 2.2);
    mesh(head, cylGeo(0.1, 0.1, 0.06, 10), m.hot, bx, 0.05, 2.42, { rx: Math.PI / 2, shadow: false });
  }
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.05, 2.5);
  head.add(muzzle);
  return { root, head, muzzle };
}

// ---- Part 4: missile racks ----------------------------------------------------------

/** A box missile rack on a pylon, tilted up: camo box, its front a grid of missile tubes with their noses showing. */
function missileRack(parent: THREE.Object3D, m: Mats, anim: Anim, x: number, y: number, z: number, tilt = 0.28) {
  const base = new THREE.Group();
  base.position.set(x, y, z);
  parent.add(base);
  // The pylon.
  mesh(base, rboxGeo(1.2, 0.7, 1.6, 0.12), m.gun, 0, 0.35, 0);
  mesh(base, cylGeo(0.3, 0.3, 0.5, 10), m.steel, 0, 0.8, 0.2);
  const g = new THREE.Group();
  g.position.set(0, 1.55, 0);
  g.rotation.x = -tilt;
  base.add(g);
  mesh(g, rboxGeo(2.3, 1.55, 3.4, 0.16), m.camo, 0, 0, 0);
  mesh(g, pboxGeo(2.36, 0.24, 2.6), m.hazard, 0, 0.72, -0.2, { shadow: false });
  mesh(g, rboxGeo(2.16, 1.36, 0.16, 0.05), m.dark, 0, 0, 1.68);
  for (const sx of [-1, 1]) {
    for (const zz of [-1.2, 0, 1.2]) mesh(g, boltGeo(), m.bolt, sx * 1.17, 0.45, zz, { rz: Math.PI / 2, shadow: false });
    mesh(g, boxGeo(0.06, 0.14, 2.4), m.lime, sx * 1.16, -0.35, 0, { shadow: false });
  }
  for (let c = 0; c < 3; c++) {
    for (let r = 0; r < 2; r++) {
      const mx = (c - 1) * 0.68;
      const my = -0.32 + r * 0.64;
      mesh(g, cylGeo(0.27, 0.27, 0.12, 12), m.gun, mx, my, 1.74, { rx: Math.PI / 2, shadow: false });
      mesh(g, cylGeo(0.2, 0.2, 0.3, 10), m.white, mx, my, 1.85, { rx: Math.PI / 2, shadow: false });
      mesh(g, coneGeo(0.2, 0.52, 10), m.orange, mx, my, 2.26, { rx: Math.PI / 2, shadow: false });
      mesh(g, cylGeo(0.21, 0.21, 0.06, 10), m.red, mx, my, 2.0, { rx: Math.PI / 2, shadow: false });
    }
  }
  // Exhaust vents at the back, and an armed light on top.
  mesh(g, rboxGeo(1.9, 1.1, 0.2, 0.05), m.dark, 0, 0, -1.75);
  for (let k = 0; k < 3; k++) mesh(g, boxGeo(1.6, 0.08, 0.06), m.amber, 0, -0.3 + k * 0.3, -1.87, { shadow: false });
  const armed = dynamic(mesh(g, sphereGeo(0.13, 8), m.red, 0.7, 0.9, 1.3, { shadow: false }));
  anim.blink.push({ m: armed, phase: x });
  return base;
}

/** Part 4: missile racks on the rear quarters, and a turret on each grav track. */
function missiles(root: THREE.Object3D, m: Mats, anim: Anim): Turret[] {
  for (const s of [-1, 1]) {
    mesh(root, rboxGeo(1.5, 1.3, 2.2, 0.12), m.camoDark, s * 5.45, 0.45, -9.6);
    missileRack(root, m, anim, s * 5.35, BULWARK_TOP, -9.6);
  }
  return [-1, 1].map((s) => {
    mesh(root, rboxGeo(1.9, 0.4, 2.2, 0.12), m.camoDark, s * TRACK_X, TRACK_Y + 1.25, 1.6);
    mesh(root, boxGeo(2.0, 0.1, 0.3), m.amber, s * TRACK_X, TRACK_Y + 1.35, 2.6, { shadow: false });
    return turret(root, m, s * TRACK_X, TRACK_Y + 1.4, 1.6, 0.85);
  });
}

// ---- Part 5: mega turret ------------------------------------------------------------

/**
 * The mega turret: a turret ring, a broad sloped camo turret that traverses
 * slowly, and a long thick gun mounted on its left cheek so the barrel runs
 * forward past his side, rising a little. Centre at (x, y, z).
 */
function megaTurret(parent: THREE.Object3D, m: Mats, anim: Anim, x: number, y: number, z: number, barrelLen = 11.8) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  // The ring.
  mesh(g, cylGeo(3.0, 3.25, 0.5, 28), m.gun, 0, 0.25, 0);
  mesh(g, cylGeo(3.06, 3.06, 0.16, 28), m.hazard, 0, 0.48, 0, { shadow: false });
  mesh(g, torusGeo(3.1, 0.06, 40), m.lime, 0, 0.32, 0, { rx: Math.PI / 2, shadow: false });
  const yaw = new THREE.Group();
  yaw.position.y = 0.56;
  g.add(yaw);
  // The turret body: a broad wedge-fronted slab, a raised roof, a bustle at the back.
  const outline: [number, number][] = [[-2.0, 2.9], [2.0, 2.9], [3.1, 1.2], [3.1, -2.4], [2.4, -3.0], [-2.4, -3.0], [-3.1, -2.4], [-3.1, 1.2]];
  mesh(yaw, slab('startankMegaBody', outline, 1.55, 0.12), m.camo, 0, 1.75, 0);
  const roof: [number, number][] = [[-1.6, 2.1], [1.6, 2.1], [2.5, 0.9], [2.5, -2.2], [-2.5, -2.2], [-2.5, 0.9]];
  mesh(yaw, slab('startankMegaRoof', roof, 0.3, 0.1), m.camoDark, 0, 2.05, 0);
  mesh(yaw, rboxGeo(5.4, 1.1, 1.5, 0.2), m.camo, 0, 1.2, -3.4);
  mesh(yaw, pboxGeo(5.5, 0.26, 1.2), m.hazard, 0, 1.6, -3.4, { shadow: false });
  // Storage boxes and bolts on the bustle, a hazard band round the front.
  for (const s of [-1, 1]) {
    mesh(yaw, rboxGeo(1.4, 0.7, 0.9, 0.1), m.olive, s * 1.6, 1.0, -4.4);
    for (const zz of [-2.0, -0.6, 0.6]) mesh(yaw, boltGeo(), m.bolt, s * 3.22, 1.2, zz, { rz: Math.PI / 2, shadow: false });
  }
  mesh(yaw, pboxGeo(3.6, 0.3, 0.2), m.hazard, 0, 0.6, 3.0, { shadow: false });
  // The commander's cupola with a lime periscope, a sensor box with a lime lens, an antenna.
  mesh(yaw, cylGeo(0.75, 0.85, 0.55, 16), m.gun, -1.2, 2.32, -1.0);
  mesh(yaw, cylGeo(0.6, 0.6, 0.12, 16), m.camoDark, -1.2, 2.65, -1.0, { shadow: false });
  mesh(yaw, rboxGeo(0.5, 0.3, 0.3, 0.06), m.dark, -1.2, 2.55, -0.3);
  mesh(yaw, boxGeo(0.4, 0.12, 0.05), m.lime, -1.2, 2.58, -0.14, { shadow: false });
  mesh(yaw, rboxGeo(1.0, 0.8, 1.1, 0.14), m.gun, -2.3, 1.2, 2.35);
  mesh(yaw, cylGeo(0.26, 0.26, 0.06, 14), m.lime, -2.3, 1.25, 2.92, { rx: Math.PI / 2, shadow: false });
  mesh(yaw, cylGeo(0.04, 0.05, 3.2, 6), m.steel, -2.3, 3.4, -2.8, { shadow: false });
  const tip = dynamic(mesh(yaw, sphereGeo(0.14, 8), m.red, -2.3, 5.05, -2.8, { shadow: false }));
  anim.blink.push({ m: tip, phase: 0.5 });
  // Smoke launchers on the front cheeks.
  for (const s of [-1, 1]) {
    for (let k = 0; k < 3; k++) mesh(yaw, cylGeo(0.14, 0.14, 0.5, 8), m.dark, s * (2.9 - k * 0.32), 1.95, 1.0 + k * 0.05, { rx: -0.9, shadow: false });
  }
  // The big gun: a mantlet on the left cheek, a barrel that elevates a little.
  const gx = 3.0;
  const gy = 1.2;
  // A gun cheek built out from the turret's side, and the mantlet on it.
  mesh(yaw, rboxGeo(1.6, 1.3, 3.6, 0.2), m.camoDark, gx - 0.2, gy - 0.05, 1.0);
  mesh(yaw, pboxGeo(1.64, 0.2, 3.0), m.hazard, gx - 0.2, gy + 0.55, 0.9, { shadow: false });
  mesh(yaw, rboxGeo(1.7, 1.5, 1.0, 0.2), m.gun, gx, gy, 2.85);
  const pitch = new THREE.Group();
  pitch.position.set(gx, gy, 3.2);
  yaw.add(pitch);
  const L = barrelLen;
  mesh(pitch, cylGeo(0.62, 0.66, 1.6, 20), m.camoDark, 0, 0, 0.6, { rx: Math.PI / 2 });
  mesh(pitch, cylGeo(0.44, 0.48, L, 20), m.gun, 0, 0, L / 2, { rx: Math.PI / 2 });
  // Thermal sleeves in camo, a fume extractor, orange bands.
  mesh(pitch, cylGeo(0.54, 0.54, L * 0.28, 20), m.camo, 0, 0, 1.4 + L * 0.14, { rx: Math.PI / 2 });
  mesh(pitch, cylGeo(0.66, 0.66, 1.2, 20), m.camo, 0, 0, L * 0.52, { rx: Math.PI / 2 });
  mesh(pitch, cylGeo(0.6, 0.66, 0.3, 20), m.gun, 0, 0, L * 0.52 + 0.75, { rx: Math.PI / 2, shadow: false });
  mesh(pitch, cylGeo(0.66, 0.6, 0.3, 20), m.gun, 0, 0, L * 0.52 - 0.75, { rx: Math.PI / 2, shadow: false });
  mesh(pitch, cylGeo(0.5, 0.5, L * 0.22, 20), m.camoDark, 0, 0, L * 0.75, { rx: Math.PI / 2 });
  for (const zz of [1.35, L * 0.86]) mesh(pitch, cylGeo(0.56, 0.56, 0.22, 20), m.orange, 0, 0, zz, { rx: Math.PI / 2, shadow: false });
  // Lime power lines running along the barrel, pulsing.
  for (const a of [Math.PI / 2 + 0.6, Math.PI / 2 - 0.6]) {
    const ln = dynamic(mesh(pitch, boxGeo(0.07, 0.07, L * 0.6), m.lime, Math.cos(a) * 0.47, Math.sin(a) * 0.47, L * 0.5, { shadow: false }));
    anim.pulse.push({ o: ln, base: 1, speed: 4, phase: a });
  }
  // The muzzle brake: a slotted block, the bore glowing hot.
  mesh(pitch, rboxGeo(1.25, 0.85, 1.3, 0.12), m.gun, 0, 0, L + 0.5);
  for (const s of [-1, 1]) for (const zz of [0.2, 0.75]) mesh(pitch, boxGeo(0.08, 0.5, 0.26), m.dark, s * 0.63, 0, L + zz, { shadow: false });
  mesh(pitch, cylGeo(0.32, 0.32, 0.06, 16), m.hot, 0, 0, L + 1.16, { rx: Math.PI / 2, shadow: false });
  const bore = glowSprite(0xffa040, 1.0, 1.4);
  bore.position.set(0, 0, L + 1.35);
  pitch.add(bore);
  anim.pulse.push({ o: bore, base: 1.0, speed: 3, phase: 0 });
  // A coaxial gun on the right cheek of the mantlet.
  mesh(yaw, cylGeo(0.1, 0.1, 1.6, 8), m.dark, gx - 1.0, gy + 0.3, 3.6, { rx: Math.PI / 2, shadow: false });
  mergeStatic(pitch);
  dynamic(pitch);
  mergeStatic(yaw);
  dynamic(yaw);
  // Traverse slowly, swinging outwards from straight ahead (never in across his view), and nod the barrel.
  anim.traverse.push({ o: yaw, base: 0.06, amp: 0.06, speed: 0.22 });
  anim.elevate.push({ o: pitch, base: -0.075, amp: 0.025, speed: 0.31 });
  return g;
}

/** Part 5: the mega turret on the stern deck, and two more turrets on the prow. */
function mega(root: THREE.Object3D, m: Mats, anim: Anim): Turret[] {
  megaTurret(root, m, anim, 0, 0, MEGA_Z);
  return [-1, 1].map((s) => {
    const z = 10.6;
    const y = topAt(z) + 0.32;
    mesh(root, rboxGeo(1.9, 0.6, 1.9, 0.15), m.gun, s * 3.7, y, z);
    mesh(root, boxGeo(2.0, 0.1, 0.3), m.amber, s * 3.7, y + 0.25, z + 0.9, { shadow: false });
    return turret(root, m, s * 3.7, y + 0.25, z, 0.72);
  });
}

// ---- The tank -----------------------------------------------------------------------

const arcPos = new THREE.Vector3();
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
  for (const tr of anim.treads) {
    const d = ((t * tr.speed) % tr.step + tr.step) % tr.step;
    tr.o.position.z = d - tr.step;
  }
  for (const h of anim.hum) h.mat.opacity = h.base * (0.8 + Math.sin(t * 3.4 + h.phase) * 0.15 + Math.sin(t * 11 + h.phase) * 0.05);
  for (const a of anim.arcs) {
    if (t < a.next) continue;
    a.next = t + 0.04 + Math.random() * 0.06;
    a.line.visible = Math.random() > 0.2;
    const pos = a.line.geometry.attributes.position as THREE.BufferAttribute;
    const n = pos.count;
    const reach = a.reach * (0.5 + Math.random() * 0.8);
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      arcPos.lerpVectors(a.a, a.b, u);
      const bow = Math.sin(u * Math.PI);
      arcPos.z += bow * reach;
      if (i > 0 && i < n - 1) {
        arcPos.x += (Math.random() - 0.5) * 0.35 * bow;
        arcPos.y += (Math.random() - 0.5) * 0.25 * bow;
        arcPos.z += (Math.random() - 0.5) * 0.2;
      }
      pos.setXYZ(i, arcPos.x, arcPos.y, arcPos.z);
    }
    pos.needsUpdate = true;
  }
  for (const s of anim.sparks) s.o.scale.setScalar(s.base * (0.4 + Math.random() * 0.9));
  for (const tr of anim.traverse) tr.o.rotation.y = tr.base + Math.sin(t * tr.speed) * tr.amp;
  for (const el of anim.elevate) el.o.rotation.x = el.base + Math.sin(t * el.speed) * el.amp;
  m.lime.color.setRGB(0.55, 1, 0.3).multiplyScalar(1.45 + Math.sin(t * 2.6) * 0.3);
  m.grav.color.setRGB(0.49, 1, 0.6).multiplyScalar(2.2 + Math.sin(t * 5) * 0.5);
  m.rail.color.setRGB(0.23, 0.66, 1).multiplyScalar(1.5 + Math.sin(t * 9) * 0.35);
  m.railCore.color.setRGB(0.75, 0.91, 1).multiplyScalar(1.8 + Math.random() * 0.7);
  m.coil.color.setRGB(0.3, 0.79, 1).multiplyScalar(2.0 + Math.sin(t * 7) * 0.7);
  m.hot.color.setRGB(1, 0.69, 0.33).multiplyScalar(2.5 + Math.sin(t * 3.1) * 0.5);
}

/** RHINO's star tank. `parts`: how many of its parts he has built (0 to 5). */
export function build(parts: number): Dropship & { turrets: Turret[] } {
  const n = Math.max(0, Math.min(5, Math.floor(parts)));
  const root = new THREE.Group();
  // Everything rocks gently inside the root (the engine moves the root itself): slow and heavy.
  const body = new THREE.Group();
  root.add(body);
  const m = makeMats();
  const anim = newAnim();
  const turrets: Turret[] = [];
  hull(body, m, anim, n >= 1);
  if (n >= 1) armor(body, m, anim);
  else plainStern(body, m);
  if (n >= 2) tracks(body, m, anim);
  if (n >= 3) railguns(body, m, anim);
  if (n >= 4) turrets.push(...missiles(body, m, anim));
  if (n >= 5) turrets.push(...mega(body, m, anim));
  mergeStatic(body);
  return {
    root,
    turrets,
    update(dt: number, t: number) {
      animate(anim, m, dt, t);
      body.rotation.z = Math.sin(t * 0.45) * 0.014 + Math.sin(t * 1.1) * 0.004;
      body.rotation.x = Math.sin(t * 0.37 + 1) * 0.005;
    },
  };
}

/** One part on its own, for the bay's turntable (0 armored hull … 4 mega turret), about 6 units across on y = 0. */
export function partModel(part: number): THREE.Group {
  const p = Math.max(0, Math.min(4, Math.floor(part)));
  const m = makeMats();
  const anim = newAnim();
  const inner = new THREE.Group();
  if (p === 0) {
    // The armoured prow: the nose of the hull, the glacis plate, cheek plates, the horn ram.
    mesh(inner, loft('startankProw', HULL_SECS.slice(3), HULL_COLS), m.hull, 0, 0, 0);
    glacis(inner, m);
    hornRam(inner, m, 0, -2.35, NOSE_Z + 0.1);
    for (const s of [-1, 1]) {
      armorPlate(inner, m, m.camo, v3(s * 5.95, -1.85, 9.8), new THREE.Euler(0, -s * 0.17, 0.22 * s, 'YXZ'), 1.5, 5.8, s, 0.34, 1);
      bar(inner, m.hazard, v3(s * 6.62, -2.45, 6.0), v3(s * 6.62, -2.45, 6.9), 0.12, 0.3);
    }
  } else if (p === 1) {
    gravTrack(inner, m, anim, 0, 0, false);
  } else if (p === 2) {
    railgun(inner, m, anim, -1.0, 0, -6.6, 6.6);
    railgun(inner, m, anim, 1.0, 0, -6.6, 6.6);
    mesh(inner, rboxGeo(4.4, 0.4, 3.4, 0.12), m.camoDark, 0, -0.6, -5.6);
  } else if (p === 3) {
    missileRack(inner, m, anim, -1.8, 0.4, 0);
    turret(inner, m, 2.0, 0.4, 0.2, 0.85);
    mesh(inner, pboxGeo(6.8, 0.4, 4.0), m.camo, 0.1, 0.2, 0.2);
    mesh(inner, pboxGeo(6.9, 0.12, 0.3), m.hazard, 0.1, 0.36, 2.1, { shadow: false });
  } else {
    megaTurret(inner, m, anim, 0, 0, 0, 7.5);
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
