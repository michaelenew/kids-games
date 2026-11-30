import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { type City, type CityOptions, canvasTex, seeded } from '../city';
import { glow } from '../kit';

/**
 * The Crab Nebula: what is left of a star that blew up (people on Earth saw it in the
 * year 1054). A tangled web of glowing orange-red and yellow-green threads of gas round a
 * soft electric-blue glow, with a pulsar at its heart: a tiny crushed star spinning thirty
 * times a second, sweeping two lighthouse beams. Nothing is below the flight path, and a
 * tube round the path is kept clear. Alien things are dark hulls with sharp green lights.
 *
 *   1093 (The Exploded Star): flying in from outside. The whole nebula ahead, a big oval
 *                        tangle of threads round a blue glow (it grows as he gets closer),
 *                        and glowing chunks of the star tumbling outward past the ship.
 *   1097 (Glowing Threads): inside the web. Long branching orange and green filaments
 *                        criss-cross all round like a forest of glowing vines, some close by,
 *                        with soft haze between them and knots of light running along them.
 *   1103 (The Lighthouse Star): the pulsar ahead on the left, a blinding blue-white point
 *                        whose two long beams sweep round like a lighthouse (the light
 *                        brightens as a beam passes him), ripple rings spreading in its glow.
 *   1109 (Thirty Times a Second): right beside the pulsar. It flickers very fast, rings of
 *                        light pulse outward along its equator, a jet shoots from each pole,
 *                        and its blue light strobes (quick but gentle).
 *   1117 (The Pulsar Engine): the aliens' engine. A huge dark cage of arcs clamps the pulsar
 *                        beyond the end of the path, with green coils on its poles and three
 *                        spinning flywheel rings framing the place where the boss waits; the
 *                        pulsar glows through the cage behind him. Dark pylons line the way in.
 */

export const FOG = 0x060718;

// ---- Caches (shared, never freed) ---------------------------------------------------

const texCache = new Map<string, THREE.Texture>();
function ct(key: string, make: () => THREE.Texture) {
  let t = texCache.get(key);
  if (!t) {
    t = make();
    texCache.set(key, t);
  }
  return t;
}
const geoCache = new Map<string, THREE.BufferGeometry>();
function cg(key: string, make: () => THREE.BufferGeometry) {
  let g = geoCache.get(key);
  if (!g) {
    g = make();
    geoCache.set(key, g);
  }
  return g;
}

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const col = (r: number, g: number, b: number) => new THREE.Color().setRGB(r, g, b);
const GREEN = 0x5dff7a;
const UP = v3(0, 1, 0);
const ZAX = v3(0, 0, 1);
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// ---- The sky ------------------------------------------------------------------------

/**
 * The panorama: deep indigo, stars, and (ahead) the nebula's faint blue haze laced with
 * wisps of orange and green; fainter wisps all round.
 */
export function sky(): THREE.Texture {
  return ct('sky', () => {
    const W = 2048;
    const H = 1024;
    const rnd = seeded(1054);
    const t = canvasTex(W, H, (g) => {
      const base = g.createLinearGradient(0, 0, 0, H);
      base.addColorStop(0, '#03030b');
      base.addColorStop(0.5, '#070819');
      base.addColorStop(1, '#03030b');
      g.fillStyle = base;
      g.fillRect(0, 0, W, H);
      const gauss = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;
      g.globalCompositeOperation = 'lighter';
      const blob = (x: number, y: number, r: number, c: string, a: number) => {
        for (const dx of [-W, 0, W]) {
          if (x + dx + r < 0 || x + dx - r > W) continue;
          const grad = g.createRadialGradient(x + dx, y, 0, x + dx, y, r);
          grad.addColorStop(0, `rgba(${c},${a})`);
          grad.addColorStop(0.5, `rgba(${c},${a * 0.4})`);
          grad.addColorStop(1, `rgba(${c},0)`);
          g.fillStyle = grad;
          g.fillRect(x + dx - r, y - r, r * 2, r * 2);
        }
      };
      // Ahead (the -z direction is a quarter of the way across): the nebula's blue glow.
      const CX = W * 0.25;
      const CY = H * 0.46;
      for (let i = 0; i < 150; i++) {
        const v = rnd();
        blob(CX + gauss() * W * 0.09, CY + gauss() * H * 0.11, 40 + rnd() * 120, v < 0.5 ? '60,95,210' : v < 0.8 ? '100,130,240' : '50,60,150', 0.01 + rnd() * 0.014);
      }
      // A faint haze everywhere.
      for (let i = 0; i < 140; i++) {
        const v = rnd();
        blob(rnd() * W, H * 0.5 + gauss() * H * 0.3, 60 + rnd() * 140, v < 0.5 ? '40,45,120' : v < 0.75 ? '110,40,40' : '50,90,50', 0.012 + rnd() * 0.012);
      }
      // Wisps of glowing thread.
      const wisps = (n: number, cx: number, cy: number, sx: number, sy: number, a: number) => {
        for (let i = 0; i < n; i++) {
          let x = cx + gauss() * sx;
          let y = cy + gauss() * sy;
          let ang = rnd() * Math.PI * 2;
          const steps = 5 + Math.floor(rnd() * 10);
          const st = 8 + rnd() * 16;
          const pts: [number, number][] = [[x, y]];
          for (let s = 0; s < steps; s++) {
            ang += (rnd() - 0.5) * 0.9;
            x += Math.cos(ang) * st;
            y += Math.sin(ang) * st * 0.8;
            pts.push([x, y]);
          }
          const dc = Math.hypot((x - cx) / (sx * 1.2), (y - cy) / (sy * 1.2));
          const v = rnd();
          const c = dc < 1 && v < 0.55 ? '170,235,90' : v < 0.75 ? '255,120,50' : '255,70,55';
          for (const dx of [-W, 0, W]) {
            if (x + dx < -300 || x + dx > W + 300) continue;
            for (const [lw, k] of [[8, 0.12], [3.5, 0.35], [1.2, 1]] as [number, number][]) {
              g.strokeStyle = `rgba(${c},${a * k})`;
              g.lineWidth = lw;
              g.beginPath();
              g.moveTo(pts[0][0] + dx, pts[0][1]);
              for (let k2 = 1; k2 < pts.length - 1; k2++) {
                const mx = (pts[k2][0] + pts[k2 + 1][0]) / 2;
                const my = (pts[k2][1] + pts[k2 + 1][1]) / 2;
                g.quadraticCurveTo(pts[k2][0] + dx, pts[k2][1], mx + dx, my);
              }
              g.stroke();
            }
          }
        }
      };
      wisps(70, CX, CY, W * 0.1, H * 0.12, 0.09);
      wisps(120, W * 0.5, H * 0.5, W * 0.5, H * 0.22, 0.06);
      // Stars.
      for (let i = 0; i < 12000; i++) {
        const b = 70 + rnd() * 150;
        const tint = rnd();
        g.fillStyle = tint < 0.2 ? `rgba(${b},${b * 0.85},${b * 0.7},0.6)` : tint < 0.5 ? `rgba(${b * 0.8},${b * 0.85},${b},0.6)` : `rgba(${b},${b},${b + 15},${0.3 + rnd() * 0.5})`;
        g.fillRect(rnd() * W, rnd() * H, 1, 1);
      }
    });
    t.mapping = THREE.EquirectangularReflectionMapping;
    t.anisotropy = 1;
    return t;
  });
}

// ---- Pictures -----------------------------------------------------------------------

/** A soft round glow (in the alpha channel). */
function softTexture() {
  return ct('soft', () => canvasTex(64, 64, (g) => {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.2, 'rgba(255,255,255,0.6)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.22)');
    grad.addColorStop(0.75, 'rgba(255,255,255,0.05)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  }));
}

/** A twinkle: a soft dot with four spikes. */
function sparkleTexture() {
  return ct('sparkle', () => canvasTex(64, 64, (g) => {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.2, 'rgba(255,255,255,0.5)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.beginPath();
    g.moveTo(32, 0);
    g.lineTo(34, 30);
    g.lineTo(64, 32);
    g.lineTo(34, 34);
    g.lineTo(32, 64);
    g.lineTo(30, 34);
    g.lineTo(0, 32);
    g.lineTo(30, 30);
    g.closePath();
    g.fill();
  }));
}

/** A wispy ring of light: broken arcs round a soft band (the Crab's ripples round the pulsar). */
function ringTexture() {
  return ct('ring', () => canvasTex(256, 256, (g) => {
    const rnd = seeded(1054);
    const grad = g.createRadialGradient(128, 128, 78, 128, 128, 124);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.7, 'rgba(255,255,255,0.25)');
    grad.addColorStop(0.85, 'rgba(255,255,255,0.12)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    g.lineCap = 'round';
    for (let i = 0; i < 200; i++) {
      const a0 = rnd() * Math.PI * 2;
      const r = 106 + (rnd() - 0.5) * 16;
      g.strokeStyle = `rgba(255,255,255,${0.06 + rnd() * 0.12})`;
      g.lineWidth = 1.5 + rnd() * 6;
      g.beginPath();
      g.arc(128, 128, r, a0, a0 + 0.2 + rnd() * 0.9);
      g.stroke();
    }
  }));
}

/** Dark alien hull plates, with rows of panel lines. */
function hullTexture() {
  return ct('alienHull', () => {
    const t = canvasTex(256, 256, (g) => {
      const rnd = seeded(5);
      g.fillStyle = '#3a3452';
      g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 60; i++) {
        const v = 40 + rnd() * 30;
        g.fillStyle = `rgba(${v},${v * 0.9},${v * 1.3},0.6)`;
        g.fillRect(Math.floor(rnd() * 8) * 32, Math.floor(rnd() * 16) * 16, 32 * (1 + Math.floor(rnd() * 3)), 16);
      }
      g.fillStyle = 'rgba(10,8,20,0.7)';
      for (let y = 0; y < 256; y += 16) g.fillRect(0, y, 256, 1.5);
      for (let x = 0; x < 256; x += 32) g.fillRect(x, 0, 1.5, 256);
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  });
}

// ---- Shapes -------------------------------------------------------------------------

/** A jagged chunk of the dead star, about unit radius, darker in its pits. */
function lumpGeo(variant: number) {
  return cg(`crabLump${variant}`, () => {
    const src = new THREE.IcosahedronGeometry(1, 1);
    src.deleteAttribute('normal');
    src.deleteAttribute('uv');
    const geo = mergeVertices(src);
    const pos = geo.attributes.position;
    const s = variant * 2.9 + 1.3;
    const stretch = v3(1 + variant * 0.22, 0.75 + (variant % 2) * 0.2, 0.9);
    const v = new THREE.Vector3();
    const cols = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).normalize();
      const n = Math.sin(3.1 * v.x + s) * Math.sin(2.7 * v.y + 2 * s) * Math.sin(3.3 * v.z + 3 * s);
      const r = 1 + 0.26 * n + 0.08 * Math.sin(7 * v.x + 5 * v.z + s);
      v.multiplyScalar(r).multiply(stretch);
      pos.setXYZ(i, v.x, v.y, v.z);
      const shade = 0.7 + 0.3 * (0.5 + 0.5 * n);
      cols.set([shade, shade * 0.95, shade * 0.95], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    const flat = geo.toNonIndexed();
    flat.computeVertexNormals();
    return flat;
  });
}

const boxG = () => cg('box1', () => new THREE.BoxGeometry(1, 1, 1));
const cylG = (rt: number, rb: number, seg = 16) => cg(`cyl${rt},${rb},${seg}`, () => new THREE.CylinderGeometry(rt, rb, 1, seg));
const sphG = (seg = 16) => cg(`sph${seg}`, () => new THREE.SphereGeometry(1, seg, Math.max(8, Math.floor(seg * 0.6))));
const torG = (tube: number, seg = 48, arc = Math.PI * 2) => cg(`tor${tube},${seg},${arc}`, () => new THREE.TorusGeometry(1, tube, 6, seg, arc));
const quadG = () => cg('quad2', () => new THREE.PlaneGeometry(2, 2));
/** A pair of opposite cones of light along ±Y from the origin (unit long, unit wide at the far end): a wide soft layer and a narrow bright one. */
const beamG = () => cg('crabBeam', () => {
  const parts: THREE.BufferGeometry[] = [];
  for (const [r, b] of [[1, 0.35], [0.28, 1]] as [number, number][]) {
    for (const flip of [false, true]) {
      const g = new THREE.CylinderGeometry(r, r * 0.03, 1, 20, 6, true).translate(0, 0.5, 0);
      if (flip) g.rotateX(Math.PI);
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(b), 3));
      parts.push(g);
    }
  }
  return mergeGeometries(parts)!;
});

/** A coil of wire round the Y axis. */
class Helix extends THREE.Curve<THREE.Vector3> {
  r: number;
  h: number;
  turns: number;
  constructor(r: number, h: number, turns: number) {
    super();
    this.r = r;
    this.h = h;
    this.turns = turns;
  }
  override getPoint(t: number, target = new THREE.Vector3()) {
    const a = t * this.turns * Math.PI * 2;
    return target.set(Math.cos(a) * this.r, (t - 0.5) * this.h, Math.sin(a) * this.r);
  }
}

/** Collects static geometry by material and builds one mesh per material. */
class Merger {
  private groups = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private m4 = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  add(geo: THREE.BufferGeometry, mat: THREE.Material, at: THREE.Vector3, rot: THREE.Euler | THREE.Quaternion | null = null, scale: THREE.Vector3 | number = 1) {
    if (rot instanceof THREE.Euler) this.q.setFromEuler(rot);
    else if (rot) this.q.copy(rot);
    else this.q.identity();
    const s = typeof scale === 'number' ? v3(scale, scale, scale) : scale;
    this.m4.compose(at, this.q, s);
    this.addMatrix(geo, mat, this.m4);
  }
  addMatrix(geo: THREE.BufferGeometry, mat: THREE.Material, m: THREE.Matrix4) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (!g.attributes.normal) g.computeVertexNormals();
    g.morphAttributes = {};
    g.clearGroups();
    g.applyMatrix4(m);
    let list = this.groups.get(mat);
    if (!list) {
      list = [];
      this.groups.set(mat, list);
    }
    list.push(g);
  }
  /** A box from a to b (its long axis), w wide and h high. */
  beam(mat: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, w: number, h = w) {
    const len = a.distanceTo(b);
    const m = new THREE.Matrix4().lookAt(b, a, Math.abs(b.y - a.y) > len * 0.99 ? v3(1, 0, 0) : UP);
    m.scale(v3(w, h, len));
    m.setPosition(a.clone().add(b).multiplyScalar(0.5));
    this.addMatrix(boxG(), mat, m);
  }
  /** A round rod from a to b. */
  rod(mat: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, r: number, seg = 8) {
    const dir = b.clone().sub(a);
    const len = dir.length();
    this.add(cylG(1, 1, seg), mat, a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, dir.normalize()), v3(r, len, r));
  }
  build(parent: THREE.Object3D) {
    for (const [mat, geos] of this.groups) {
      const merged = mergeGeometries(geos);
      if (!merged) continue;
      const mm = new THREE.Mesh(merged, mat);
      parent.add(mm);
    }
    this.groups.clear();
  }
}

interface Tumbler {
  mesh: THREE.InstancedMesh;
  items: { p: THREE.Vector3; q: THREE.Quaternion; s: number; axis: THREE.Vector3; spin: number; bob: THREE.Vector3; w: number; ph: number }[];
}

/** A thread of glowing gas: a wandering line of points, its thickness and its colour from end to end. */
interface Strand { pts: THREE.Vector3[]; r: number; c0: THREE.Color; c1: THREE.Color }

// ---- Shaders ------------------------------------------------------------------------

const FRAG_END = `
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** Glowing tubes (the filaments and the pulsar's beams): bright where they face the eye, soft at the edges. */
const TUBE_VERT = `
  varying vec3 vC;
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    vC = color;
    vUv = uv;
    vN = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vV = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }`;

/** A filament: knots of light drift along it (uv.x runs along it in steps of ~24 units, uv.y is its own phase). */
const FIL_FRAG = `
  uniform float time;
  uniform float flash;
  uniform float gain;
  uniform float sharp;
  uniform float fadeNear;
  uniform float fadeFar;
  varying vec3 vC;
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    float d = length(vV);
    float mu = abs(dot(normalize(vN), vV / d));
    float body = pow(mu, sharp);
    float k1 = sin(vUv.x * 6.2832 - time * 0.8 + vUv.y * 17.0);
    float k2 = sin(vUv.x * 2.7 + time * 0.31 + vUv.y * 5.0);
    float knot = 0.8 + 0.4 * k1 * k2 + 0.22 * k1;
    float f = (1.0 - smoothstep(fadeNear, fadeFar, d)) * (0.35 + 0.65 * smoothstep(12.0, 50.0, d));
    gl_FragColor = vec4(vC * body * gain * knot * f * (1.0 + flash), 1.0);`;

/** A beam or jet of light: fading from the star outward, with ripples running along it. */
const BEAM_FRAG = `
  uniform float time;
  uniform float gain;
  uniform float flow;
  uniform vec3 tint;
  varying vec3 vC;
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    float mu = abs(dot(normalize(vN), normalize(vV)));
    float along = vUv.y;
    float fade = pow(1.0 - along, 1.5);
    float ripple = 0.72 + 0.28 * sin(along * 28.0 - time * flow);
    gl_FragColor = vec4(tint * vC * gain * fade * ripple * pow(mu, 1.3), 1.0);`;

/**
 * Soft glows drawn as camera-facing squares, many in one draw: each instance's size is its
 * scale, its colour its brightness. They fade out far off, and when he flies right into one.
 */
const PUFF_VERT = `
  uniform float time;
  uniform float blink;
  varying vec2 vUv;
  varying vec3 vC;
  varying float vD;
  varying float vNear;
  void main() {
    vUv = uv;
    float s = length(instanceMatrix[0].xyz) * length(modelMatrix[0].xyz);
    vec4 c = modelViewMatrix * (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0));
    c.xy += position.xy * s;
    vec3 w = instanceMatrix[3].xyz;
    float ph = dot(w, vec3(0.11, 0.07, 0.05));
    vC = instanceColor * (1.0 - blink * (0.5 + 0.5 * sin(time * 3.0 + ph)));
    vD = -c.z;
    vNear = smoothstep(s * 0.3, s * 1.2, vD);
    gl_Position = projectionMatrix * c;
  }`;
const PUFF_FRAG = `
  uniform sampler2D map;
  uniform float gain;
  uniform float flash;
  uniform float fadeNear;
  uniform float fadeFar;
  varying vec2 vUv;
  varying vec3 vC;
  varying float vD;
  varying float vNear;
  void main() {
    float a = texture2D(map, vUv).a;
    float f = 1.0 - smoothstep(fadeNear, fadeFar, vD);
    gl_FragColor = vec4(vC * a * gain * f * vNear * (1.0 + flash), 1.0);`;

// ---- The scene ----------------------------------------------------------------------

type Kind = 'cloud' | 'threads' | 'beam' | 'pulse' | 'heart';
const KINDS: Record<number, Kind> = { 1093: 'cloud', 1097: 'threads', 1103: 'beam', 1109: 'pulse', 1117: 'heart' };

/** Thread colours (linear, before the glow is added): start and end of a strand. */
const PAL: Record<'orange' | 'red' | 'green' | 'mix' | 'blue', [THREE.Color, THREE.Color]> = {
  orange: [col(1.0, 0.3, 0.06), col(1.0, 0.48, 0.1)],
  red: [col(1.0, 0.12, 0.06), col(1.0, 0.26, 0.09)],
  green: [col(0.42, 0.85, 0.1), col(0.72, 0.9, 0.16)],
  mix: [col(1.0, 0.38, 0.07), col(0.5, 0.88, 0.12)],
  blue: [col(0.35, 0.55, 1.0), col(0.62, 0.78, 1.0)],
};

export function build(path: THREE.Curve<THREE.Vector3>, opts: CityOptions): City {
  const rnd = seeded(opts.seed);
  const kind: Kind = KINDS[opts.seed] ?? 'cloud';
  const root = new THREE.Group();
  const len = path.getLength();
  const disposable = <M extends THREE.Material>(m: M) => {
    m.userData.disposable = true;
    return m;
  };
  /** A point along the path; past either end it carries on straight. */
  const frame = (u: number) => {
    const c = Math.min(1, Math.max(0, u));
    const t = path.getTangentAt(c);
    const p = path.getPointAt(c).addScaledVector(t, (u - c) * len);
    const n = new THREE.Vector3().crossVectors(t, UP).normalize();
    const up = new THREE.Vector3().crossVectors(n, t).normalize();
    return { p, t, n, up };
  };
  const clearPts: THREE.Vector3[] = [];
  for (let i = 0; i <= 240; i++) clearPts.push(frame(-60 / len + (i / 240) * (1 + 160 / len)).p);
  const nearest = (p: THREE.Vector3) => {
    let best = Infinity;
    let at = clearPts[0];
    for (const c of clearPts) {
      const d = c.distanceToSquared(p);
      if (d < best) {
        best = d;
        at = c;
      }
    }
    return at;
  };
  const pathDist = (p: THREE.Vector3) => nearest(p).distanceTo(p);
  /** Where along the path (0..1) it reaches this z. */
  const uAtZ = (z: number) => {
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      if (path.getPointAt(mid).z > z) lo = mid;
      else hi = mid;
    }
    return (lo + hi) / 2;
  };
  const start = frame(0).p;
  const end = frame(1).p;
  const t0 = path.getTangentAt(0);
  const t1 = path.getTangentAt(1);
  const BOSS = v3(end.x, end.y - 14, end.z - 65);
  // The path's middle at any z (a table, so moving things can follow it cheaply every frame).
  const ZT0 = 300;
  const ZSTEP = 4;
  const NZ = 401;
  const tabX = new Float32Array(NZ);
  const tabY = new Float32Array(NZ);
  for (let i = 0; i < NZ; i++) {
    const z = ZT0 - i * ZSTEP;
    let p: THREE.Vector3;
    if (z > start.z) p = start.clone().addScaledVector(t0, (z - start.z) / t0.z);
    else if (z < end.z) p = end.clone().addScaledVector(t1, (z - end.z) / t1.z);
    else p = path.getPointAt(uAtZ(z));
    tabX[i] = p.x;
    tabY[i] = p.y;
  }
  const centerAt = (z: number, out: THREE.Vector3) => {
    const f = Math.min(NZ - 1.001, Math.max(0, (ZT0 - z) / ZSTEP));
    const i = Math.floor(f);
    const k = f - i;
    return out.set(tabX[i] + (tabX[i + 1] - tabX[i]) * k, tabY[i] + (tabY[i + 1] - tabY[i]) * k, z);
  };
  /** A spot beside the path where it reaches z: `side` to the right (negative: left), `dy` up. */
  const beside = (z: number, side: number, dy: number) => centerAt(z, new THREE.Vector3()).add(v3(side, dy, 0));

  const time = { t: 0 };
  const updaters: ((dt: number, t: number) => void)[] = [];
  const camPos = start.clone();
  /** Shared by every glowing thing: the clock, and how much the pulsar's beam is lighting him right now. */
  const U = { time: { value: 0 }, flash: { value: 0 } };
  const beamFlash = { k: 0, gain: 1 };

  const am = {
    hull: disposable(new THREE.MeshStandardMaterial({ color: 0x5e5878, map: hullTexture(), metalness: 0.8, roughness: 0.4, emissive: 0x08060f })),
    dark: disposable(new THREE.MeshStandardMaterial({ color: 0x1c1828, metalness: 0.85, roughness: 0.38, emissive: 0x040308 })),
    mid: disposable(new THREE.MeshStandardMaterial({ color: 0x38324e, metalness: 0.75, roughness: 0.42, emissive: 0x07050c })),
    green: glow(GREEN, 2.6),
    greenDim: glow(0x3dff6a, 1.4),
  };

  // ---- Material makers ----
  const backMat = <M extends THREE.Material>(m: M) => {
    m.depthTest = false;
    m.depthWrite = false;
    // Additive things stay in the first (solid) drawing pass so the scenery is drawn over them.
    m.transparent = false;
    (m as THREE.Material & { fog?: boolean }).fog = false;
    return disposable(m);
  };
  const glowMat = <M extends THREE.Material>(m: M, back: boolean) => {
    if (back) return backMat(m);
    m.depthWrite = false;
    m.transparent = true;
    (m as THREE.Material & { fog?: boolean }).fog = false;
    return disposable(m);
  };
  const filMat = (gain: number, sharp: number, back: boolean) => glowMat(new THREE.ShaderMaterial({
    uniforms: { time: U.time, flash: U.flash, gain: { value: gain }, sharp: { value: sharp }, fadeNear: { value: back ? 1e5 : 230 }, fadeFar: { value: back ? 2e5 : 760 } },
    vertexShader: TUBE_VERT,
    fragmentShader: FIL_FRAG + FRAG_END,
    vertexColors: true,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  }), back);
  const puffMat = (gain: number, back: boolean, blink = 0) => glowMat(new THREE.ShaderMaterial({
    uniforms: { map: { value: softTexture() }, time: U.time, flash: U.flash, gain: { value: gain }, blink: { value: blink }, fadeNear: { value: back ? 1e5 : 260 }, fadeFar: { value: back ? 2e5 : 780 } },
    vertexShader: PUFF_VERT,
    fragmentShader: PUFF_FRAG + FRAG_END,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  }), back);
  const beamMat = (tint: THREE.Color, gain: number, flow: number, back: boolean) => glowMat(new THREE.ShaderMaterial({
    uniforms: { time: U.time, gain: { value: gain }, flow: { value: flow }, tint: { value: tint } },
    vertexShader: TUBE_VERT,
    fragmentShader: BEAM_FRAG + FRAG_END,
    vertexColors: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
  }), back);
  const ringMat = (back: boolean) => glowMat(new THREE.MeshBasicMaterial({
    map: ringTexture(), color: 0x000000, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
  }), back);

  type Puff = { p: THREE.Vector3; s: number; c: THREE.Color };
  const m4 = new THREE.Matrix4();
  const qI = new THREE.Quaternion();
  const sc = new THREE.Vector3();
  /** Many soft glows in one draw. */
  const puffs = (list: Puff[], mat: THREE.Material, order: number) => {
    const im = new THREE.InstancedMesh(quadG(), mat, Math.max(1, list.length));
    if (!list.length) {
      im.setMatrixAt(0, m4.makeScale(0, 0, 0));
      im.setColorAt(0, new THREE.Color(0));
    }
    list.forEach((it, i) => {
      im.setMatrixAt(i, m4.compose(it.p, qI, sc.setScalar(it.s)));
      im.setColorAt(i, it.c);
    });
    im.frustumCulled = false;
    im.renderOrder = order;
    return im;
  };

  /** Glowing tubes for a set of strands (a thin bright core and a wide soft halo), each one mesh. */
  const strandMeshes = (list: Strand[], back: boolean, coreGain: number, haloGain: number, haloK: number) => {
    const cores: THREE.BufferGeometry[] = [];
    const halos: THREE.BufferGeometry[] = [];
    const P = new THREE.Vector3();
    const v = new THREE.Vector3();
    const c = new THREE.Color();
    for (const s of list) {
      if (s.pts.length < 2) continue;
      const curve = new THREE.CatmullRomCurve3(s.pts, false, 'centripetal');
      const L = curve.getLength();
      const segs = Math.max(6, Math.min(70, Math.round(L / 5)));
      const ph = rnd();
      const wob = 3 + rnd() * 9;
      for (const [out, r, radial] of [[cores, s.r, 5], [halos, s.r * haloK, 6]] as [THREE.BufferGeometry[], number, number][]) {
        const g = new THREE.TubeGeometry(curve, segs, r, radial, false);
        const pos = g.attributes.position;
        const uv = g.attributes.uv;
        const cols = new Float32Array(pos.count * 3);
        for (let i = 0; i <= segs; i++) {
          const u = i / segs;
          curve.getPointAt(u, P);
          const end2 = Math.sin(Math.PI * u);
          const taper = 0.2 + 0.8 * Math.pow(end2, 0.6) * (0.75 + 0.25 * Math.sin(u * wob + ph * 9));
          c.copy(s.c0).lerp(s.c1, u).multiplyScalar(Math.min(1, end2 * 2.5));
          for (let j = 0; j <= radial; j++) {
            const k = i * (radial + 1) + j;
            v.fromBufferAttribute(pos, k).sub(P).multiplyScalar(taper).add(P);
            pos.setXYZ(k, v.x, v.y, v.z);
            cols[k * 3] = c.r;
            cols[k * 3 + 1] = c.g;
            cols[k * 3 + 2] = c.b;
            uv.setXY(k, (u * L) / 24, ph);
          }
        }
        g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
        out.push(g);
      }
    }
    const out: THREE.Mesh[] = [];
    if (!cores.length) return out;
    const halo = new THREE.Mesh(mergeGeometries(halos)!, filMat(haloGain, 1.6, back));
    const core = new THREE.Mesh(mergeGeometries(cores)!, filMat(coreGain, 0.5, back));
    for (const g of [...cores, ...halos]) g.dispose();
    halo.renderOrder = back ? -14 : 1;
    core.renderOrder = back ? -13 : 1;
    halo.frustumCulled = core.frustumCulled = !back;
    out.push(halo, core);
    return out;
  };

  /** A wandering line of points: from p0 heading along d0, n steps; `fix` may bend each step. */
  const rv = new THREE.Vector3();
  const walk = (p0: THREE.Vector3, d0: THREE.Vector3, n: number, step: number, wander: number, fix?: (p: THREE.Vector3, d: THREE.Vector3) => void) => {
    const pts = [p0.clone()];
    const p = p0.clone();
    const d = d0.clone().normalize();
    if (fix) fix(p, d);
    pts[0].copy(p);
    for (let i = 0; i < n; i++) {
      d.addScaledVector(rv.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5), wander).normalize();
      p.addScaledVector(d, step);
      if (fix) fix(p, d);
      pts.push(p.clone());
    }
    return pts;
  };
  const randDir = () => {
    const a = rnd() * Math.PI * 2;
    const e = Math.asin(rnd() * 2 - 1);
    return v3(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e));
  };
  const pickPal = (inner: number): [THREE.Color, THREE.Color] => {
    const v = rnd();
    const pal = v < inner * 0.55 ? PAL.green : v < inner * 0.55 + 0.2 ? PAL.mix : v < 0.82 ? PAL.orange : PAL.red;
    return rnd() < 0.5 ? pal : [pal[1], pal[0]];
  };

  // ---- Keep-out zones (big things placed per mission) ----
  const keepOut: { p: THREE.Vector3; r: number }[] = [];
  /** Push a point out of the clear tube round the path (and away from the boss's spot). */
  const pushOut = (p: THREE.Vector3, minR: number) => {
    const c = nearest(p);
    const d = c.distanceTo(p);
    if (d < minR) {
      if (d < 0.01) p.y += minR;
      else p.sub(c).multiplyScalar(minR / d).add(c);
    }
    const b = p.distanceTo(BOSS);
    if (b < 48) p.sub(BOSS).multiplyScalar(48 / Math.max(0.01, b)).add(BOSS);
  };

  // ---- Far away: stars ----
  const dirTmp = new THREE.Vector3();
  const follow = (o: THREE.Object3D) => {
    o.frustumCulled = false;
    o.onBeforeRender = (_r, _s, cam) => {
      o.position.copy(root.worldToLocal(cam.getWorldPosition(dirTmp)));
      o.updateMatrixWorld();
    };
  };
  const starPoints = (n: number, size: number, bright: number) => {
    const pos = new Float32Array(n * 3);
    const cl = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const d = randDir();
      pos.set([d.x * 700, d.y * 700, d.z * 700], i * 3);
      const b = bright * (0.55 + rnd() * 0.45);
      const tint = rnd();
      cl.set(tint < 0.2 ? [b, b * 0.8, b * 0.6] : tint < 0.5 ? [b * 0.78, b * 0.84, b] : [b, b, b], i * 3);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    sg.setAttribute('color', new THREE.BufferAttribute(cl, 3));
    const stars = new THREE.Points(sg, disposable(new THREE.PointsMaterial({ size, sizeAttenuation: false, vertexColors: true, fog: false, depthWrite: false, depthTest: false, toneMapped: false })));
    stars.renderOrder = -20;
    follow(stars);
    root.add(stars);
  };
  const many = kind === 'cloud' ? 1 : 0.55;
  starPoints(Math.round(1800 * many), 1.5, 1);
  starPoints(Math.round(360 * many), 2.4, 1.2);
  starPoints(Math.round(50 * many), 3.4, 1.5);

  /**
   * A huge far thing: drawn before everything else and never hiding anything, kept within
   * the camera's reach (shrunk towards him while it is far).
   */
  const backdrop = (sys: THREE.Object3D, C: THREE.Vector3, max: number) => {
    const rel = new THREE.Vector3();
    const place = () => {
      rel.copy(C).sub(camPos);
      const d = rel.length();
      const k = d > max ? max / d : 1;
      sys.position.copy(camPos).addScaledVector(rel, k);
      sys.scale.setScalar(k);
    };
    place();
    updaters.push(place);
    root.add(sys);
  };

  /** The web all round, far beyond the fog: strands and haze on a ball that moves with him. */
  const farWeb = (n: number, toward: THREE.Vector3, blueHaze: number) => {
    const R = 620;
    const list: Strand[] = [];
    const tw = toward.clone().normalize();
    for (let i = 0; i < n; i++) {
      const d0 = randDir();
      const inner = Math.max(0, d0.dot(tw));
      const rr = R * (0.9 + rnd() * 0.1);
      const tang = new THREE.Vector3().crossVectors(d0, randDir()).normalize();
      const pal = pickPal(inner);
      list.push({
        pts: walk(d0.clone().multiplyScalar(rr), tang, 5 + Math.floor(rnd() * 8), 26 + rnd() * 18, 0.7, (p, d) => {
          p.setLength(rr);
          const pn = p.clone().normalize();
          d.addScaledVector(pn, -d.dot(pn)).normalize();
        }),
        r: 1.4 + rnd() * 2.2,
        c0: pal[0],
        c1: pal[1],
      });
    }
    const web = new THREE.Group();
    for (const m of strandMeshes(list, true, 0.5, 0.07, 4)) web.add(m);
    const haze: Puff[] = [];
    for (let i = 0; i < blueHaze; i++) {
      const d = tw.clone().addScaledVector(randDir(), 0.55 * rnd()).normalize();
      const b = 0.01 + rnd() * 0.016;
      haze.push({ p: d.multiplyScalar(R * 0.95), s: 120 + rnd() * 200, c: col(b * 0.45, b * 0.7, b * 1.6) });
    }
    for (let i = 0; i < 26; i++) {
      const d = randDir();
      const b = 0.008 + rnd() * 0.01;
      haze.push({ p: d.multiplyScalar(R * 0.95), s: 140 + rnd() * 200, c: rnd() < 0.6 ? col(b * 1.4, b * 0.4, b * 0.15) : col(b * 0.6, b * 1.1, b * 0.2) });
    }
    web.add(puffs(haze, puffMat(1, true), -16));
    // The whole ball rides with the camera.
    web.children.forEach((c) => {
      c.frustumCulled = false;
    });
    const first = web.children[0];
    first.onBeforeRender = (_r, _s, cam) => {
      web.position.copy(root.worldToLocal(cam.getWorldPosition(dirTmp)));
      web.updateMatrixWorld();
    };
    // The haze is drawn first (lowest order); make sure the follow runs before it.
    const hz = web.children[web.children.length - 1];
    hz.onBeforeRender = first.onBeforeRender;
    root.add(web);
  };

  /** Threads near the path: some arching round the clear tube, none inside it. */
  const nearStrands = (n: number, zFrom: number, zTo: number, rMin: number, rMax: number, inner: number, coreGain: number) => {
    const list: Strand[] = [];
    const c = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const z = zFrom + (zTo - zFrom) * rnd();
      centerAt(z, c);
      const a = rnd() * Math.PI * 2;
      const r = rMin + rnd() ** 1.3 * (rMax - rMin);
      const p0 = c.clone().add(v3(Math.cos(a) * r, Math.sin(a) * r * 0.8, 0));
      const d0 = v3(rnd() - 0.5, (rnd() - 0.5) * 1.2, (rnd() - 0.5) * 0.7).normalize();
      const nn = 8 + Math.floor(rnd() * 14);
      const step = 8 + rnd() * 4;
      const sr = 0.3 + rnd() ** 2 * 1.5;
      const pts = walk(p0.clone().addScaledVector(d0, (-nn * step) / 2), d0, nn, step, 0.35, (p) => pushOut(p, 17 + sr * 4));
      const pal = pickPal(inner);
      list.push({ pts, r: sr, c0: pal[0], c1: pal[1] });
      // Branches.
      const nb = Math.floor(rnd() * 3);
      for (let b = 0; b < nb; b++) {
        const from = pts[1 + Math.floor(rnd() * (pts.length - 2))];
        const bd = d0.clone().add(v3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(2)).normalize();
        const bp = pickPal(inner);
        list.push({ pts: walk(from, bd, 3 + Math.floor(rnd() * 6), step * 0.8, 0.5, (p) => pushOut(p, 17 + sr * 3)), r: sr * 0.6, c0: bp[0], c1: bp[1] });
      }
    }
    for (const m of strandMeshes(list, false, coreGain, 0.09, 3.5)) root.add(m);
    return list;
  };

  /** Soft haze among the threads near the path. */
  const nearHaze = (n: number, zFrom: number, zTo: number, tints: THREE.Color[], gain: number) => {
    const list: Puff[] = [];
    const c = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const z = zFrom + (zTo - zFrom) * rnd();
      centerAt(z, c);
      const a = rnd() * Math.PI * 2;
      const r = 30 + rnd() * 160;
      const b = 0.25 + rnd() * 0.35;
      list.push({ p: c.clone().add(v3(Math.cos(a) * r, Math.sin(a) * r * 0.7, (rnd() - 0.5) * 20)), s: 30 + rnd() * 60, c: tints[Math.floor(rnd() * tints.length)].clone().multiplyScalar(b) });
    }
    root.add(puffs(list, puffMat(gain, false), 0));
  };

  /** The pulsar's own light on the scenery: steady, strobing a little, and brighter as a beam passes. */
  const pulsarLight = (C: THREE.Vector3, point: boolean, power: number, strobe: number, strobeHz: number) => {
    const l = point ? new THREE.PointLight(0x9cc4ff, power, 0, 0) : new THREE.DirectionalLight(0x9cc4ff, power);
    if (point) l.position.copy(C);
    else {
      l.position.copy(C).sub(frame(0.5).p).normalize().multiplyScalar(100);
      root.add((l as THREE.DirectionalLight).target);
    }
    root.add(l);
    updaters.push((_dt, t) => {
      l.intensity = power * (1 + strobe * Math.sin(t * Math.PI * 2 * strobeHz)) + beamFlash.k * beamFlash.gain * 2.6;
    });
  };

  interface PulsarSpec {
    C: THREE.Vector3;
    back: boolean;
    /** Size of the glow. */
    size: number;
    /** The spin axis, and the beam's tilt from it (radians). */
    axis: THREE.Vector3;
    tilt: number;
    period: number;
    beamLen: number;
    beamGain: number;
    /** Slow ripples spreading in the glow (how many, how far). */
    ripples: number;
    rippleR: number;
    /** Fast rings of light along the equator. */
    pulses: number;
    pulseR: number;
    jets: number;
    flicker: number;
    flickerHz: number;
    /** How much a passing beam lights the scene (1: fully). */
    flash: number;
  }
  /** The pulsar: a tiny blinding point in a blue glow, its two sweeping beams, and its rings. */
  const pulsar = (o: PulsarSpec) => {
    const sys = new THREE.Group();
    beamFlash.gain = o.flash;
    const S = o.size;
    const A = o.axis.clone().normalize();
    const e1 = new THREE.Vector3().crossVectors(A, Math.abs(A.y) < 0.9 ? UP : v3(1, 0, 0)).normalize();
    const e2 = new THREE.Vector3().crossVectors(A, e1);
    const order = (k: number) => (o.back ? -12 + k : 2 + k);
    // The glow: deep blue haze, flattened along the equator, round a blue-white heart.
    const haze: Puff[] = [
      { p: v3(0, 0, 0), s: S * 34, c: col(0.06, 0.12, 0.42) },
      { p: v3(0, 0, 0), s: S * 13, c: col(0.18, 0.34, 1.0) },
      { p: v3(0, 0, 0), s: S * 3.2, c: col(0.45, 0.66, 1.5) },
    ];
    for (let i = 0; i < 16; i++) {
      const a = rnd() * Math.PI * 2;
      const r = S * (4 + rnd() * 16);
      const b = 0.05 + rnd() * 0.08;
      haze.push({ p: e1.clone().multiplyScalar(Math.cos(a) * r).addScaledVector(e2, Math.sin(a) * r).addScaledVector(A, (rnd() - 0.5) * r * 0.5), s: S * (6 + rnd() * 10), c: col(b * 0.5, b * 0.8, b * 2) });
    }
    sys.add(puffs(haze, puffMat(1, o.back), order(0)));
    const core = puffs([{ p: v3(0, 0, 0), s: 1, c: col(2.2, 2.4, 2.8) }], puffMat(1, o.back), order(4));
    core.scale.setScalar(S * 1.4);
    const spikes = new THREE.Sprite(glowMat(new THREE.SpriteMaterial({
      map: sparkleTexture(), color: col(1.4, 1.7, 2.4), blending: THREE.AdditiveBlending, toneMapped: false,
    }), o.back));
    spikes.renderOrder = order(4);
    spikes.scale.setScalar(S * 7);
    sys.add(core, spikes);
    // The equator: slow ripples and fast rings of light.
    const eq = new THREE.Group();
    eq.quaternion.setFromUnitVectors(ZAX, A);
    sys.add(eq);
    const rings: { m: THREE.Mesh; mat: THREE.MeshBasicMaterial; T: number; ph: number; r0: number; r1: number; b: number }[] = [];
    const ringOf = (n: number, T: number, r0: number, r1: number, b: number) => {
      for (let i = 0; i < n; i++) {
        const mat = ringMat(o.back);
        const m = new THREE.Mesh(quadG(), mat);
        m.renderOrder = order(1);
        m.rotation.z = rnd() * 6;
        eq.add(m);
        rings.push({ m, mat, T, ph: i / n, r0, r1, b });
      }
    };
    if (o.ripples) ringOf(o.ripples, 9, S * 3, o.rippleR, 0.5);
    if (o.pulses) ringOf(o.pulses, 1.5, S * 1.5, o.pulseR, 0.9);
    const ringCol = new THREE.Color(0x8fb8ff);
    // The beams, and the jets out of the poles.
    const beam = new THREE.Mesh(beamG(), beamMat(col(0.55, 0.75, 1.0), o.beamGain, 9, o.back));
    beam.scale.set(o.beamLen * 0.09, o.beamLen, o.beamLen * 0.09);
    beam.renderOrder = order(2);
    sys.add(beam);
    if (o.jets) {
      const jet = new THREE.Mesh(beamG(), beamMat(col(0.45, 0.5, 1.0), 0.9, 22, o.back));
      jet.quaternion.setFromUnitVectors(UP, A);
      jet.scale.set(o.jets * 0.035, o.jets, o.jets * 0.035);
      jet.renderOrder = order(2);
      sys.add(jet);
    }
    if (o.back) backdrop(sys, o.C, 650);
    else {
      sys.position.copy(o.C);
      root.add(sys);
    }
    const dir = new THREE.Vector3();
    const toCam = new THREE.Vector3();
    let phi = rnd() * 6;
    updaters.push((dt, t) => {
      phi += (dt * Math.PI * 2) / o.period;
      const ca = Math.cos(o.tilt);
      const sa = Math.sin(o.tilt);
      dir.copy(A).multiplyScalar(ca).addScaledVector(e1, Math.cos(phi) * sa).addScaledVector(e2, Math.sin(phi) * sa);
      beam.quaternion.setFromUnitVectors(UP, dir);
      toCam.copy(camPos).sub(o.C).normalize();
      const near = smooth(0.9, 0.995, Math.abs(dir.dot(toCam)));
      beamFlash.k = Math.max(near, beamFlash.k - dt * 2.5);
      const fl = 1 + o.flicker * (0.5 + 0.5 * Math.sin(t * Math.PI * 2 * o.flickerHz)) * (0.7 + 0.3 * Math.sin(t * 2.3));
      core.scale.setScalar(S * 1.4 * fl * (1 + beamFlash.k * 0.8));
      spikes.scale.setScalar(S * 7 * (0.85 + 0.15 * fl) * (1 + beamFlash.k));
      for (const r of rings) {
        const p = (t / r.T + r.ph) % 1;
        const rad = r.r0 + (r.r1 - r.r0) * p;
        r.m.scale.setScalar(rad);
        r.mat.color.copy(ringCol).multiplyScalar(r.b * Math.sin(Math.PI * p) ** 1.5 * (1 - p * 0.5));
      }
    });
    return { sys, A };
  };

  // ---- Lumps of star debris (tumbling, kept out of the way) ----
  const clearR = 26;
  const tumblers: Tumbler[] = [];
  const reject = (p: THREE.Vector3, r: number) => {
    if (pathDist(p) < clearR + r * 1.25) return true;
    if (p.distanceTo(BOSS) < 70 + r) return true;
    for (const k of keepOut) if (p.distanceTo(k.p) < k.r + r) return true;
    return false;
  };
  const place = (count: number, near: number, spread: number, sizeOf: () => number) => {
    const out: { p: THREE.Vector3; s: number }[] = [];
    let tries = 0;
    while (out.length < count && tries++ < count * 25) {
      const u = -40 / len + rnd() * (1 + 140 / len);
      const f = frame(u);
      const s = sizeOf();
      const a = rnd() * Math.PI * 2;
      const r = near + s * 1.3 + rnd() ** 1.5 * spread;
      const p = f.p.clone().addScaledVector(f.n, Math.cos(a) * r).addScaledVector(f.up, Math.sin(a) * r * 0.7).addScaledVector(f.t, (rnd() - 0.5) * 10);
      if (reject(p, s)) continue;
      out.push({ p, s });
    }
    return out;
  };
  const tumbleItem = (p: THREE.Vector3, s: number): Tumbler['items'][number] => ({
    p, s,
    q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6)),
    axis: v3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(),
    spin: (0.08 + rnd() * 0.4) / Math.sqrt(1 + s * 0.4),
    bob: v3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(0.5 + rnd()),
    w: 0.1 + rnd() * 0.2,
    ph: rnd() * 6,
  });
  const rockMat = disposable(new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.85, metalness: 0.15, emissive: 0x1a0604, flatShading: true }));

  const tints = [0x6a5552, 0x4e4044, 0x7a6460, 0x3e3640, 0x8a6a5a];

  // ---- Per-mission set pieces ----
  if (kind === 'cloud') exploded();
  if (kind === 'threads') threads();
  if (kind === 'beam') lighthouse();
  if (kind === 'pulse') thirty();
  if (kind === 'heart') engine();

  // ---- Drifting lumps, slowly tumbling ----
  const density = { cloud: 0.35, threads: 0.2, beam: 0.3, pulse: 0.25, heart: 0.22 }[kind];
  {
    const sizeOf = () => (rnd() < 0.06 ? 5 + rnd() * 7 : 0.6 + rnd() ** 2.6 * 4);
    const c = new THREE.Color();
    for (let v = 0; v < 3; v++) {
      const spots = place(Math.round(60 * density), 4, 170, sizeOf);
      if (!spots.length) continue;
      const im = new THREE.InstancedMesh(lumpGeo(v), rockMat, spots.length);
      const items = spots.map(({ p, s }, i) => {
        im.setColorAt(i, c.setHex(tints[Math.floor(rnd() * tints.length)]).multiplyScalar(0.85 + rnd() * 0.3));
        return tumbleItem(p, s);
      });
      tumblers.push({ mesh: im, items });
      root.add(im);
    }
  }

  // ---- Dust streaking past (kept round the camera, flowing backwards) ----
  const dustTint: [number, number, number][] = kind === 'cloud' ? [[1.4, 0.6, 0.35], [0.8, 0.95, 1.4]] : [[0.75, 0.9, 1.5], [1.4, 0.65, 0.35]];
  const DUST = 300;
  const dustPos = new Float32Array(DUST * 6);
  const dustCol = new Float32Array(DUST * 6);
  type Mote = { x: number; y: number; z: number; len: number; v: number };
  const dust: Mote[] = [];
  const respawn = (d: Mote, ahead: boolean) => {
    const a = rnd() * Math.PI * 2;
    const r = 3 + rnd() ** 0.8 * 40;
    d.x = camPos.x + Math.cos(a) * r;
    d.y = camPos.y + Math.sin(a) * r * 0.7;
    d.z = camPos.z - (ahead ? 120 + rnd() * 60 : rnd() * 180) + 10;
  };
  for (let i = 0; i < DUST; i++) {
    const d = { x: 0, y: 0, z: 0, len: 1.5 + rnd() * 4, v: 22 + rnd() * 25 };
    respawn(d, false);
    dust.push(d);
    const b = 0.4 + rnd() * 0.75;
    const tint = dustTint[rnd() < 0.3 ? 1 : 0];
    dustCol.set([b * tint[0], b * tint[1], b * tint[2]], i * 6);
    dustCol.set([0, 0, 0], i * 6 + 3);
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setAttribute('color', new THREE.BufferAttribute(dustCol, 3));
  const dustLines = new THREE.LineSegments(dustGeo, disposable(new THREE.LineBasicMaterial({
    vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false,
  })));
  dustLines.frustumCulled = false;
  dustLines.onBeforeRender = (_r, _s, cam) => {
    cam.getWorldPosition(camPos);
    root.worldToLocal(camPos);
  };
  root.add(dustLines);
  const MOTES = 180;
  const motePos = new Float32Array(MOTES * 3);
  const motes: Mote[] = [];
  for (let i = 0; i < MOTES; i++) {
    const d = { x: 0, y: 0, z: 0, len: 0, v: 5 + rnd() * 9 };
    respawn(d, false);
    motes.push(d);
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const motePoints = new THREE.Points(moteGeo, disposable(new THREE.PointsMaterial({
    map: sparkleTexture(), color: new THREE.Color().setRGB(dustTint[1][0], dustTint[1][1], dustTint[1][2]).multiplyScalar(1.1), size: 0.5, transparent: true, opacity: 0.8,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false,
  })));
  motePoints.frustumCulled = false;
  root.add(motePoints);

  // ==== 1093: the exploded star, from outside ===========================================
  function exploded() {
    // The whole nebula ahead: an oval tangle of threads round a blue glow, with the pulsar a speck in the middle.
    const C = v3(20, 75, -1100);
    const E = v3(290, 190, 220);
    const sys = new THREE.Group();
    sys.rotation.set(0.15, 0.3, 0.22);
    const list: Strand[] = [];
    const tmp = new THREE.Vector3();
    for (let i = 0; i < 100; i++) {
      const d0 = randDir();
      const rr = 0.25 + rnd() ** 0.7 * 0.8;
      const p0 = d0.clone().multiply(E).multiplyScalar(rr);
      const tang = new THREE.Vector3().crossVectors(d0, randDir()).normalize();
      const pal = pickPal(Math.max(0, 1.1 - rr) * 1.6);
      list.push({
        pts: walk(p0, tang, 5 + Math.floor(rnd() * 9), 13 + rnd() * 12, 0.6, (p) => {
          tmp.copy(p).divide(E);
          p.multiplyScalar(rr / Math.max(0.01, tmp.length()));
        }),
        r: 1.1 + rnd() * 1.9,
        c0: pal[0],
        c1: pal[1],
      });
    }
    // The outer "fingers": threads reaching out from the edge.
    for (let i = 0; i < 40; i++) {
      const d0 = randDir();
      const a = d0.clone().multiply(E).multiplyScalar(0.75 + rnd() * 0.15);
      const pal = rnd() < 0.6 ? PAL.red : PAL.orange;
      list.push({ pts: walk(a, d0, 3 + Math.floor(rnd() * 4), 15 + rnd() * 10, 0.3), r: 1 + rnd() * 1.5, c0: pal[0], c1: pal[1] });
    }
    for (const m of strandMeshes(list, true, 0.85, 0.12, 3.6)) sys.add(m);
    const haze: Puff[] = [];
    // The blue glow inside (the light of electrons spiralling round the pulsar's magnetism).
    for (let i = 0; i < 22; i++) {
      const p = randDir().multiply(E).multiplyScalar(rnd() * 0.55);
      const b = 0.03 + rnd() * 0.03;
      haze.push({ p, s: 80 + rnd() * 110, c: col(b * 0.45, b * 0.75, b * 1.9) });
    }
    haze.push({ p: v3(0, 0, 0), s: 170, c: col(0.1, 0.17, 0.44) });
    haze.push({ p: v3(0, 0, 0), s: 45, c: col(0.18, 0.28, 0.62) });
    // Orange haze round the edge, yellow-green within.
    for (let i = 0; i < 60; i++) {
      const outer = i < 40;
      const p = randDir().multiply(E).multiplyScalar(outer ? 0.75 + rnd() * 0.3 : 0.4 + rnd() * 0.35);
      const b = 0.025 + rnd() * 0.03;
      haze.push({ p, s: 55 + rnd() * 80, c: outer ? col(b * 1.6, b * 0.4, b * 0.12) : col(b * 0.7, b * 1.2, b * 0.25) });
    }
    sys.add(puffs(haze, puffMat(1, true), -15));
    // The pulsar: a twinkling speck.
    const speck = puffs([{ p: v3(0, 0, 0), s: 1, c: col(2, 2.3, 2.8) }], puffMat(1, true), -9);
    speck.scale.setScalar(4);
    const spikes = new THREE.Sprite(backMat(new THREE.SpriteMaterial({ map: sparkleTexture(), color: col(1.3, 1.6, 2.4), blending: THREE.AdditiveBlending, toneMapped: false })));
    spikes.scale.setScalar(22);
    spikes.renderOrder = -9;
    sys.add(speck, spikes);
    backdrop(sys, C, 700);
    updaters.push((_dt, t) => {
      const tw = 0.75 + 0.25 * Math.sin(t * 9) * Math.sin(t * 5.3);
      speck.scale.setScalar(4 * tw);
      spikes.scale.setScalar(22 * (0.8 + 0.2 * tw));
    });
    const blue = new THREE.DirectionalLight(0x8fb0ff, 1.1);
    blue.position.copy(C).sub(start).normalize().multiplyScalar(100);
    root.add(blue, blue.target);
    // A few outer threads drift past on the way in.
    nearStrands(7, 20, -560, 70, 220, 0, 0.9);

    // Chunks of the star flying outward past him, glowing hot, with trails.
    const N = 70;
    const items: { ox: number; oy: number; z: number; v: number; s: number; q: THREE.Quaternion; axis: THREE.Vector3; spin: number; im: number; idx: number }[] = [];
    const counts = [0, 0, 0];
    for (let i = 0; i < N; i++) {
      const s = rnd() < 0.12 ? 3.5 + rnd() * 4 : 0.8 + rnd() ** 2 * 2.6;
      const a = rnd() * Math.PI * 2;
      const r = 24 + s * 1.5 + rnd() ** 1.4 * 140;
      const im = i % 3;
      items.push({
        ox: Math.cos(a) * r, oy: Math.sin(a) * r * 0.75, z: start.z + 50 - rnd() * 660, v: 10 + rnd() * 22, s,
        q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6)),
        axis: randDir(), spin: 0.5 + rnd() * 1.6, im, idx: counts[im]++,
      });
    }
    const meshes = [0, 1, 2].map((v) => {
      const m = new THREE.InstancedMesh(lumpGeo(v), rockMat, counts[v]);
      m.frustumCulled = false;
      const c = new THREE.Color();
      for (let i = 0; i < counts[v]; i++) m.setColorAt(i, c.setHex(tints[Math.floor(rnd() * tints.length)]));
      root.add(m);
      return m;
    });
    const hot = puffs(items.map((it) => ({ p: v3(0, 0, 0), s: it.s * 2.6, c: col(0.55, 0.16, 0.04) })), puffMat(1, false), 1);
    root.add(hot);
    const trailPos = new Float32Array(N * 6);
    const trailCol = new Float32Array(N * 6);
    for (let i = 0; i < N; i++) trailCol.set([0.9, 0.35, 0.1], i * 6);
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
    trailGeo.setAttribute('color', new THREE.BufferAttribute(trailCol, 3));
    const trails = new THREE.LineSegments(trailGeo, disposable(new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false })));
    trails.frustumCulled = false;
    root.add(trails);
    const at = new THREE.Vector3();
    const q = new THREE.Quaternion();
    updaters.push((dt, t) => {
      for (let i = 0; i < N; i++) {
        const it = items[i];
        it.z += it.v * dt;
        if (it.z > camPos.z + 50) it.z -= 660;
        if (it.z < camPos.z - 620) it.z += 660;
        centerAt(it.z, at);
        at.x += it.ox;
        at.y += it.oy;
        q.setFromAxisAngle(it.axis, t * it.spin).multiply(it.q);
        meshes[it.im].setMatrixAt(it.idx, m4.compose(at, q, sc.setScalar(it.s)));
        hot.setMatrixAt(i, m4.compose(at, qI, sc.setScalar(it.s * 2.6)));
        trailPos[i * 6] = at.x;
        trailPos[i * 6 + 1] = at.y;
        trailPos[i * 6 + 2] = at.z;
        trailPos[i * 6 + 3] = at.x;
        trailPos[i * 6 + 4] = at.y;
        trailPos[i * 6 + 5] = at.z - it.v * 1.4 - it.s * 3;
      }
      for (const m of meshes) m.instanceMatrix.needsUpdate = true;
      hot.instanceMatrix.needsUpdate = true;
      trailGeo.attributes.position.needsUpdate = true;
    });
  }

  // ==== 1097: the glowing threads =======================================================
  function threads() {
    farWeb(90, v3(-0.3, 0.2, -1), 22);
    // The forest of vines: criss-crossing threads all round, some close.
    nearStrands(85, 60, -620, 18, 140, 0.8, 1.15);
    // Long vines running beside the path the whole way.
    const list: Strand[] = [];
    const c = new THREE.Vector3();
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + rnd() * 0.4;
      const r = 30 + rnd() * 60;
      centerAt(80, c);
      const p0 = c.clone().add(v3(Math.cos(a) * r, Math.sin(a) * r * 0.7, 0));
      const sr = 0.6 + rnd() * 1.2;
      const pal = pickPal(0.8);
      list.push({ pts: walk(p0, v3(0, 0, -1), 40, 16, 0.18, (p) => pushOut(p, 20 + sr * 4)), r: sr, c0: pal[0], c1: pal[1] });
    }
    for (const m of strandMeshes(list, false, 1.0, 0.08, 3.5)) root.add(m);
    nearHaze(90, 60, -620, [col(0.09, 0.03, 0.01), col(0.05, 0.08, 0.015), col(0.03, 0.05, 0.11)], 1);
    const blue = new THREE.DirectionalLight(0x8fb0ff, 0.9);
    blue.position.set(-30, 20, -100);
    root.add(blue, blue.target);
  }

  // ==== 1103: the lighthouse star ======================================================
  function lighthouse() {
    const C = v3(-380, 110, -820);
    const mid = frame(0.55).p;
    const toCam = mid.clone().sub(C).normalize();
    const w = new THREE.Vector3().crossVectors(toCam, UP).normalize();
    const tilt = 1.2;
    // The spin axis is set so one beam sweeps just past him each turn.
    const axis = toCam.clone().applyAxisAngle(w, tilt + 0.06);
    pulsar({ C, back: true, size: 6, axis, tilt, period: 3.4, beamLen: 440, beamGain: 1.2, ripples: 7, rippleR: 230, pulses: 0, pulseR: 0, jets: 160, flicker: 0.25, flickerHz: 3, flash: 1 });
    pulsarLight(C, false, 1.0, 0.03, 3);
    farWeb(60, C.clone().sub(mid), 26);
    nearStrands(32, 40, -600, 30, 160, 0.6, 1.4);
    nearHaze(40, 60, -620, [col(0.03, 0.05, 0.12), col(0.08, 0.03, 0.01)], 1);
  }

  // ==== 1109: thirty times a second ====================================================
  function thirty() {
    const C = beside(-270, -90, 12);
    keepOut.push({ p: C, r: 40 });
    pulsar({
      C, back: false, size: 4, axis: v3(0.3, 0.8, 0.5), tilt: 1.0, period: 0.9, beamLen: 75, beamGain: 0.9,
      ripples: 3, rippleR: 90, pulses: 6, pulseR: 74, jets: 280, flicker: 0.5, flickerHz: 9, flash: 0.25,
    });
    // The equatorial disc's soft glow.
    const disc = new THREE.Mesh(quadG(), glowMat(new THREE.MeshBasicMaterial({ map: softTexture(), color: col(0.12, 0.2, 0.55), blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }), false));
    disc.position.copy(C);
    disc.quaternion.setFromUnitVectors(ZAX, v3(0.3, 0.8, 0.5).normalize());
    disc.scale.setScalar(95);
    disc.renderOrder = 2;
    root.add(disc);
    pulsarLight(C, true, 1.4, 0.1, 9);
    farWeb(55, C.clone().sub(start), 34);
    nearStrands(26, 40, -600, 30, 150, 0.5, 1.4);
    nearHaze(60, 60, -620, [col(0.03, 0.06, 0.15), col(0.05, 0.07, 0.16), col(0.07, 0.03, 0.01)], 1);
  }

  // ==== 1117: the pulsar engine ========================================================
  function engine() {
    const P = v3(BOSS.x, BOSS.y + 14, BOSS.z - 165);
    keepOut.push({ p: P, r: 230 });
    const RC = 78;
    pulsar({ C: P, back: false, size: 4, axis: UP, tilt: 1.25, period: 1.4, beamLen: 62, beamGain: 1.2, ripples: 3, rippleR: 70, pulses: 0, pulseR: 0, jets: RC, flicker: 0.35, flickerHz: 6, flash: 0.45 });
    pulsarLight(P, true, 2.4, 0.06, 6);
    farWeb(50, P.clone().sub(start), 24);
    nearStrands(26, 40, -470, 30, 150, 0.6, 1.3);
    nearHaze(30, 60, -480, [col(0.03, 0.05, 0.12), col(0.08, 0.03, 0.01)], 1);
    const coil = glow(GREEN, 1.2);
    const mg = new Merger();
    const lamps: THREE.Vector3[] = [];
    // The cage: eight dark ribs from pole to pole, each with a green line down its back.
    const rib = torG(0.03, 40, Math.PI);
    const ribLine = torG(0.0028, 40, Math.PI);
    const qz = new THREE.Quaternion().setFromAxisAngle(ZAX, -Math.PI / 2);
    for (let k = 0; k < 8; k++) {
      const th = Math.PI / 8 + (k * Math.PI) / 4;
      const q = new THREE.Quaternion().setFromAxisAngle(UP, th).multiply(qz);
      mg.add(rib, am.hull, P, q, RC);
      if (k % 2 === 0) mg.add(ribLine, am.greenDim, P, q, RC * 1.031);
    }
    // The equator band.
    const flat = new THREE.Euler(Math.PI / 2, 0, 0);
    mg.add(torG(0.055, 64), am.hull, P, flat, RC);
    for (const dy of [-2.6, 2.6]) mg.add(torG(0.0025, 64), am.greenDim, P.clone().add(v3(0, dy, 0)), flat, RC * 1.054);
    // The clamps on the poles, with their posts and green coils.
    for (const s of [1, -1]) {
      const b = P.clone().add(v3(0, s * RC, 0));
      mg.add(cylG(1, 1, 20), am.hull, b.clone().add(v3(0, s * 4, 0)), null, v3(17, 14, 17));
      mg.add(torG(0.1, 32), am.dark, b.clone().add(v3(0, s * 11, 0)), flat, 16);
      mg.add(torG(0.02, 32), am.green, b.clone().add(v3(0, s * 6, 0)), flat, 17.4);
      mg.add(cylG(1, 1, 12), am.mid, b.clone().add(v3(0, s * 45, 0)), null, v3(4.5, 68, 4.5));
      mg.add(new THREE.TubeGeometry(new Helix(9, 54, 9), 216, 0.6, 6), coil, b.clone().add(v3(0, s * 45, 0)));
      for (const e of [17, 73]) mg.add(torG(0.12, 32), am.dark, b.clone().add(v3(0, s * e, 0)), flat, 10.5);
      mg.add(boxG(), am.hull, b.clone().add(v3(0, s * 82, 0)), null, v3(20, 8, 20));
      mg.add(boxG(), am.green, b.clone().add(v3(0, s * 82, 10.1)), null, v3(14, 1.2, 0.4));
      lamps.push(b.clone().add(v3(0, s * 89, 0)));
    }
    // Four claws in an X, gripping the pulsar from the cage.
    for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      const d = v3(sx, sy, 0).normalize();
      const perp = v3(-d.y, d.x, 0);
      const a = P.clone().addScaledVector(d, RC * 0.97);
      const k = P.clone().addScaledVector(d, 44);
      const tip = P.clone().addScaledVector(d, 17);
      mg.beam(am.hull, a, k, 7, 6);
      mg.beam(am.mid, k, tip, 5, 4.5);
      mg.add(sphG(14), am.dark, k, null, 6);
      mg.beam(am.greenDim, a.clone().add(v3(0, 0, 3.6)), k.clone().add(v3(0, 0, 3.6)), 0.5, 0.3);
      for (const f of [-1, 1]) {
        const fEnd = P.clone().addScaledVector(d, 9).addScaledVector(perp, f * 7);
        mg.beam(am.dark, tip.clone().addScaledVector(perp, f * 2.5), fEnd, 2.2);
        mg.add(boxG(), am.green, fEnd, null, 1.4);
      }
      lamps.push(k.clone().add(v3(0, 0, 7)));
    }
    // Struts out to the big front flywheel.
    for (const sx of [-1, 1]) mg.beam(am.mid, P.clone().add(v3(sx * RC * 1.02, 0, 0)), P.clone().add(v3(sx * 122, 0, 0)), 5, 5);
    // The way in: dark pylons on both sides with green lights.
    for (let i = 0; i < 5; i++) {
      const z = -380 - i * 45;
      for (const side of [-1, 1]) {
        const b = beside(z, side * 40, -8);
        keepOut.push({ p: b, r: 22 });
        mg.add(cylG(0.25, 1, 8), am.hull, b, null, v3(3.2, 40, 3.2));
        mg.add(cylG(1, 1, 8), am.dark, b.clone().add(v3(0, -20, 0)), null, v3(5, 4, 5));
        for (const h of [-8, 2, 11]) mg.add(torG(0.05, 16), am.greenDim, b.clone().add(v3(0, h, 0)), flat, 2.6 - h * 0.08);
        lamps.push(b.clone().add(v3(0, 21.5, 0)));
      }
    }
    mg.build(root);
    // The flywheels: dark rings with blocks and green lights, spun by the pulsar.
    const spinners: { o: THREE.Object3D; speed: number }[] = [];
    const flywheel = (R: number, tilt: THREE.Euler, speed: number, n: number) => {
      const g = new THREE.Group();
      g.position.copy(P);
      g.rotation.copy(tilt);
      const spin = new THREE.Group();
      g.add(spin);
      const fm = new Merger();
      const O = v3(0, 0, 0);
      fm.add(torG(3.2 / R, 128), am.hull, O, null, R);
      fm.add(torG(0.18 / R, 128), am.greenDim, O, null, R - 3.3);
      const wl: Puff[] = [];
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2;
        const d = v3(Math.cos(a), Math.sin(a), 0);
        const rot = new THREE.Euler(0, 0, a);
        fm.add(boxG(), am.mid, d.clone().multiplyScalar(R + 1), rot, v3(9, 11, 9.5));
        fm.add(boxG(), am.green, d.clone().multiplyScalar(R + 5.6), rot, v3(0.4, 2.2, 2.2));
        if (k % 2 === 0) wl.push({ p: d.clone().multiplyScalar(R + 7), s: 4, c: col(0.36, 1.0, 0.48) });
      }
      fm.build(spin);
      spin.add(puffs(wl, puffMat(1.2, false), 3));
      root.add(g);
      spinners.push({ o: spin, speed });
    };
    flywheel(128, new THREE.Euler(0, 0, 0), 0.3, 20);
    flywheel(104, new THREE.Euler(Math.PI / 2 - 0.35, 0, 0), -0.45, 16);
    flywheel(170, new THREE.Euler(0.5, 0.6, 0), 0.18, 26);
    root.add(puffs(lamps.map((p) => ({ p, s: 5, c: col(0.36, 1.0, 0.48) })), puffMat(1.2, false, 0.7), 3));
    const cc = new THREE.Color(GREEN);
    updaters.push((dt, t) => {
      for (const s of spinners) s.o.rotation.z += s.speed * dt;
      coil.color.copy(cc).multiplyScalar(1.0 + 0.5 * Math.sin(t * Math.PI * 2 / 1.4) ** 2);
    });
  }

  const q = new THREE.Quaternion();
  const at = new THREE.Vector3();
  const tumble = (t: number) => {
    for (const tb of tumblers) {
      const items = tb.items;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        q.setFromAxisAngle(it.axis, t * it.spin).multiply(it.q);
        at.copy(it.p).addScaledVector(it.bob, Math.sin(t * it.w + it.ph));
        m4.compose(at, q, sc.setScalar(it.s));
        tb.mesh.setMatrixAt(i, m4);
      }
      tb.mesh.instanceMatrix.needsUpdate = true;
    }
  };
  tumble(0);
  for (const u of updaters) u(0, 0);
  return {
    group: root,
    smokeSpots: [],
    update(dt: number) {
      time.t += dt;
      const t = time.t;
      U.time.value = t;
      tumble(t);
      for (let i = 0; i < DUST; i++) {
        const d = dust[i];
        d.z += d.v * dt;
        if (d.z > camPos.z + 12 || d.z < camPos.z - 200 || Math.abs(d.x - camPos.x) > 60 || Math.abs(d.y - camPos.y) > 50) respawn(d, d.z > camPos.z - 100);
        dustPos[i * 6] = d.x;
        dustPos[i * 6 + 1] = d.y;
        dustPos[i * 6 + 2] = d.z;
        dustPos[i * 6 + 3] = d.x;
        dustPos[i * 6 + 4] = d.y;
        dustPos[i * 6 + 5] = d.z - d.len;
      }
      dustGeo.attributes.position.needsUpdate = true;
      for (let i = 0; i < MOTES; i++) {
        const d = motes[i];
        d.z += d.v * dt;
        if (d.z > camPos.z + 12 || d.z < camPos.z - 200 || Math.abs(d.x - camPos.x) > 60 || Math.abs(d.y - camPos.y) > 50) respawn(d, d.z > camPos.z - 100);
        motePos[i * 3] = d.x;
        motePos[i * 3 + 1] = d.y;
        motePos[i * 3 + 2] = d.z;
      }
      moteGeo.attributes.position.needsUpdate = true;
      for (const u of updaters) u(dt, t);
      U.flash.value = beamFlash.k * beamFlash.gain * 0.35;
    },
  };
}
