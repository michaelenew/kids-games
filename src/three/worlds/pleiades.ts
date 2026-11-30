import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { type City, type CityOptions, canvasTex, seeded } from '../city';
import { glow, glowSprite, glowTexture } from '../kit';

/**
 * The Pleiades, the Seven Sisters: a cluster of about a thousand young stars, 440 light-years
 * away. Cold and sparkling: electric blue and white on deep indigo. The seven brightest stars
 * are hot and blue, close enough to see as little discs with big cross-shaped spikes and blue
 * halos, wrapped in streaky veils of dust that shine blue in their light. Nothing is below the
 * flight path, and a tube round the path is kept clear.
 *
 *   1061 (The Seven Sisters): arriving. The seven bright stars in the cluster's real little-dipper
 *                        shape ahead and above (Alcyone, Atlas, Pleione, Electra, Maia, Merope,
 *                        Taygeta), each with spikes and a streaky blue veil; hundreds of fainter
 *                        cluster stars; a few icy crystal asteroids.
 *   1063 (Blue Dust):    inside a reflection-nebula veil: long combed curtains of blue dust on both
 *                        sides and overhead, drifting, and glittering motes streaming past.
 *   1069 (A Thousand Stars): the thick of the cluster: stars at every distance with halos, pairs
 *                        of stars orbiting each other, and dark alien carriers with green lights
 *                        hanging among them.
 *   1087 (The Brightest Sister): Alcyone, huge beside the path: a brilliant blue-white star spinning
 *                        so fast it is squashed, with a glowing disc of gas round its middle.
 *                        Strong blue light on everything.
 *   1091 (The Star Crown): the aliens' crown round the place where the boss waits: a giant dark
 *                        ring with seven tall spikes, each tip a collector turned to one of the
 *                        seven sisters, with a thin beam of stolen blue light running to it.
 */

export const FOG = 0x070a28;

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
const GREEN = 0x5dff7a;
const UP = v3(0, 1, 0);

/**
 * The seven sisters, placed as they really are on the sky: x is arcminutes to the right
 * (west) of Alcyone, y arcminutes up (north), and their brightness (magnitude).
 */
const SISTERS: { name: string; x: number; y: number; mag: number }[] = [
  { name: 'Alcyone', x: 0, y: 0, mag: 2.87 },
  { name: 'Atlas', x: -23.0, y: -3.1, mag: 3.62 },
  { name: 'Pleione', x: -23.3, y: 1.9, mag: 5.05 },
  { name: 'Electra', x: 35.7, y: 0.5, mag: 3.7 },
  { name: 'Maia', x: 22.7, y: 15.8, mag: 3.86 },
  { name: 'Merope', x: 15.8, y: -9.4, mag: 4.17 },
  { name: 'Taygeta', x: 31.2, y: 21.7, mag: 4.29 },
];

// ---- The sky ------------------------------------------------------------------------

/** The panorama: deep indigo, combed blue veils of dust, and blue-white stars everywhere. */
export function sky(): THREE.Texture {
  return ct('sky', () => {
    const W = 2048;
    const H = 1024;
    const rnd = seeded(1061);
    const t = canvasTex(W, H, (g) => {
      const base = g.createLinearGradient(0, 0, 0, H);
      base.addColorStop(0, '#03041a');
      base.addColorStop(0.5, '#080c2c');
      base.addColorStop(1, '#03041a');
      g.fillStyle = base;
      g.fillRect(0, 0, W, H);
      const gauss = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;
      g.globalCompositeOperation = 'lighter';
      const soft = (x: number, y: number, r: number, col: string, a: number) => {
        const grad = g.createRadialGradient(x, y, 0, x, y, r);
        grad.addColorStop(0, `rgba(${col},${a})`);
        grad.addColorStop(0.5, `rgba(${col},${a * 0.4})`);
        grad.addColorStop(1, `rgba(${col},0)`);
        g.fillStyle = grad;
        for (const dx of [-W, 0, W]) g.fillRect(x - r + dx, y - r, r * 2, r * 2);
      };
      // Patches of reflection nebula: a soft blue glow, combed into long parallel streaks.
      const patch = (cx: number, cy: number, ang: number, len: number, wid: number, n: number, a: number) => {
        for (let i = 0; i < 14; i++) soft(cx + gauss() * len * 0.35, cy + gauss() * wid * 0.4, wid * (0.5 + rnd() * 0.6), rnd() < 0.7 ? '50,90,220' : '80,120,255', a * 0.6);
        const ca = Math.cos(ang);
        const sa = Math.sin(ang);
        g.lineCap = 'round';
        for (let i = 0; i < n; i++) {
          const off = gauss() * wid * 0.6;
          const along = gauss() * len * 0.3;
          const l = len * (0.25 + rnd() * 0.6);
          const x0 = cx + ca * (along - l / 2) - sa * off;
          const y0 = cy + sa * (along - l / 2) + ca * off;
          const bend = (rnd() - 0.5) * wid * 0.25;
          const mx = cx + ca * along - sa * (off + bend);
          const my = cy + sa * along + ca * (off + bend);
          const x1 = cx + ca * (along + l / 2) - sa * off;
          const y1 = cy + sa * (along + l / 2) + ca * off;
          const al = a * (0.3 + rnd() * 0.9);
          g.lineWidth = 0.8 + rnd() * rnd() * 5;
          g.strokeStyle = rnd() < 0.25 ? `rgba(150,190,255,${al})` : `rgba(70,120,255,${al})`;
          for (const dx of [-W, 0, W]) {
            if (Math.max(x0, x1) + dx < -40 || Math.min(x0, x1) + dx > W + 40) continue;
            g.beginPath();
            g.moveTo(x0 + dx, y0);
            g.quadraticCurveTo(mx + dx, my, x1 + dx, y1);
            g.stroke();
          }
        }
      };
      // A faint band of the Milky Way, far off.
      for (let i = 0; i < 160; i++) {
        const x = rnd() * W;
        const y = H * 0.62 + Math.sin((x / W) * Math.PI * 2 + 1) * H * 0.12 + gauss() * 50;
        soft(x, y, 40 + rnd() * 70, rnd() < 0.6 ? '90,100,190' : '120,110,190', 0.03);
      }
      // Big veils: one ahead (x = W/4 is straight ahead), others round the sides and up high.
      patch(W * 0.25, H * 0.36, -0.38, 520, 150, 260, 0.06);
      patch(W * 0.17, H * 0.47, -0.3, 360, 90, 140, 0.05);
      patch(W * 0.36, H * 0.3, -0.45, 420, 120, 180, 0.05);
      patch(W * 0.52, H * 0.42, -0.25, 600, 160, 220, 0.045);
      patch(W * 0.02, H * 0.4, -0.4, 500, 140, 200, 0.045);
      patch(W * 0.72, H * 0.3, -0.5, 480, 130, 180, 0.04);
      patch(W * 0.86, H * 0.55, -0.2, 400, 110, 140, 0.035);
      patch(W * 0.6, H * 0.15, -0.3, 700, 120, 140, 0.03);
      // Faint stars everywhere, mostly blue-white.
      for (let i = 0; i < 20000; i++) {
        const b = 70 + rnd() * 150;
        const tint = rnd();
        g.fillStyle = tint < 0.5 ? `rgba(${b * 0.78},${b * 0.88},${Math.min(255, b * 1.2)},${0.3 + rnd() * 0.5})` : tint < 0.6 ? `rgba(${b},${b * 0.9},${b * 0.8},0.5)` : `rgba(${b},${b},${b + 15},${0.3 + rnd() * 0.5})`;
        g.fillRect(rnd() * W, rnd() * H, 1, 1);
      }
      // Brighter blue stars, each with a little halo and cross.
      for (let i = 0; i < 260; i++) {
        const x = rnd() * W;
        const y = H * 0.08 + rnd() * H * 0.84;
        const s = 1 + rnd() ** 3 * 3;
        soft(x, y, s * 5, '120,160,255', 0.25);
        g.fillStyle = 'rgba(220,235,255,0.9)';
        g.fillRect(x - s * 0.5, y - s * 0.5, s, s);
        if (s > 2) {
          g.fillStyle = 'rgba(160,195,255,0.35)';
          g.fillRect(x - s * 4, y - 0.5, s * 8, 1);
          g.fillRect(x - 0.5, y - s * 4, 1, s * 8);
        }
      }
    });
    t.mapping = THREE.EquirectangularReflectionMapping;
    t.anisotropy = 1;
    return t;
  });
}

// ---- Pictures -----------------------------------------------------------------------

/** A big star's diffraction spikes: four long thin rays, four short faint ones, and a soft middle. */
function spikeTexture() {
  return ct('spikes', () => canvasTex(256, 256, (g) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, 256, 256);
    g.globalCompositeOperation = 'lighter';
    const ray = (ang: number, len: number, w: number, a: number) => {
      g.save();
      g.translate(128, 128);
      g.rotate(ang);
      const grad = g.createLinearGradient(0, 0, len, 0);
      grad.addColorStop(0, `rgba(255,255,255,${a})`);
      grad.addColorStop(0.2, `rgba(255,255,255,${a * 0.5})`);
      grad.addColorStop(0.6, `rgba(255,255,255,${a * 0.15})`);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(0, -w);
      g.lineTo(len, 0);
      g.lineTo(0, w);
      g.closePath();
      g.fill();
      g.restore();
    };
    for (let k = 0; k < 4; k++) {
      ray((k * Math.PI) / 2, 127, 2.6, 1);
      ray((k * Math.PI) / 2, 80, 8, 0.16);
      ray(Math.PI / 4 + (k * Math.PI) / 2, 34, 1.6, 0.22);
    }
    const grad = g.createRadialGradient(128, 128, 0, 128, 128, 44);
    grad.addColorStop(0, 'rgba(255,255,255,0.9)');
    grad.addColorStop(0.25, 'rgba(255,255,255,0.3)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
  }));
}

/**
 * Combed streaks of dust, running along the width and wrapping round it: fine strands in the
 * red channel, broad soft ones in green. Brightest along the middle, dark at the top and bottom.
 */
function streakTexture() {
  return ct('streaks', () => {
    const W = 512;
    const H = 256;
    const t = canvasTex(W, H, (g) => {
      const rnd = seeded(1063);
      g.fillStyle = '#000';
      g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'lighter';
      g.lineCap = 'round';
      const TAU = Math.PI * 2;
      const strand = (y0: number, width: number, a: number, col: string) => {
        // Waves with whole numbers of periods across the width, so it tiles.
        const k1 = 1 + Math.floor(rnd() * 2);
        const k2 = 2 + Math.floor(rnd() * 3);
        const k3 = 1 + Math.floor(rnd() * 3);
        const p1 = rnd() * TAU;
        const p2 = rnd() * TAU;
        const p3 = rnd() * TAU;
        const a1 = 4 + rnd() * 10;
        const a2 = 1 + rnd() * 3;
        const yAt = (x: number) => y0 + a1 * Math.sin((x / W) * TAU * k1 + p1) + a2 * Math.sin((x / W) * TAU * k2 + p2);
        g.lineWidth = width;
        const STEP = 16;
        for (let x = 0; x < W; x += STEP) {
          const m = Math.max(0, Math.sin((x / W) * TAU * k3 + p3)) ** 1.5;
          if (m < 0.03) continue;
          g.strokeStyle = `rgba(${col},${a * m})`;
          g.beginPath();
          g.moveTo(x, yAt(x));
          g.lineTo(x + STEP, yAt(x + STEP));
          g.stroke();
        }
      };
      const gauss = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;
      for (let i = 0; i < 380; i++) strand(H / 2 + gauss() * 90, 0.6 + rnd() * rnd() * 2.6, 0.12 + rnd() * 0.3, '255,0,0');
      for (let i = 0; i < 70; i++) strand(H / 2 + gauss() * 70, 6 + rnd() * 14, 0.05 + rnd() * 0.1, '0,255,0');
      // Fade out towards the top and bottom.
      g.globalCompositeOperation = 'multiply';
      const env = g.createLinearGradient(0, 0, 0, H);
      env.addColorStop(0, '#000');
      env.addColorStop(0.25, '#888');
      env.addColorStop(0.5, '#fff');
      env.addColorStop(0.75, '#888');
      env.addColorStop(1, '#000');
      g.fillStyle = env;
      g.fillRect(0, 0, W, H);
    });
    t.wrapS = THREE.RepeatWrapping;
    t.colorSpace = THREE.NoColorSpace;
    return t;
  });
}

/** Three sizes of blotches, one in each colour channel, wrapping all round (Alcyone's churning face). */
function churnTexture() {
  return ct('churn', () => {
    const W = 512;
    const H = 256;
    const t = canvasTex(W, H, (g) => {
      const rnd = seeded(1087);
      g.fillStyle = '#000';
      g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'lighter';
      const blob = (r: number, col: string, a: number) => {
        const x = rnd() * W;
        const y = rnd() * H;
        for (const dx of [-W, 0, W]) {
          for (const dy of [-H, 0, H]) {
            if (x + dx + r < 0 || x + dx - r > W || y + dy + r < 0 || y + dy - r > H) continue;
            const grad = g.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, r);
            grad.addColorStop(0, `rgba(${col},${a})`);
            grad.addColorStop(0.6, `rgba(${col},${a * 0.45})`);
            grad.addColorStop(1, `rgba(${col},0)`);
            g.fillStyle = grad;
            g.fillRect(x + dx - r, y + dy - r, r * 2, r * 2);
          }
        }
      };
      for (let i = 0; i < 900; i++) blob(5 + rnd() * 11, '255,0,0', 0.3 + rnd() * 0.5);
      for (let i = 0; i < 300; i++) blob(14 + rnd() * 24, '0,255,0', 0.25 + rnd() * 0.45);
      for (let i = 0; i < 44; i++) blob(34 + rnd() * 50, '0,0,255', 0.3 + rnd() * 0.5);
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.NoColorSpace;
    return t;
  });
}

/** Dark alien hull plates, with rows of panel lines. */
function hullTexture() {
  return ct('alienHull', () => {
    const t = canvasTex(256, 256, (g) => {
      const rnd = seeded(5);
      g.fillStyle = '#343a52';
      g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 60; i++) {
        const v = 38 + rnd() * 30;
        g.fillStyle = `rgba(${v * 0.9},${v},${v * 1.35},0.6)`;
        g.fillRect(Math.floor(rnd() * 8) * 32, Math.floor(rnd() * 16) * 16, 32 * (1 + Math.floor(rnd() * 3)), 16);
      }
      g.fillStyle = 'rgba(8,10,22,0.7)';
      for (let y = 0; y < 256; y += 16) g.fillRect(0, y, 256, 1.5);
      for (let x = 0; x < 256; x += 32) g.fillRect(x, 0, 1.5, 256);
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  });
}

// ---- Shapes -------------------------------------------------------------------------

/** A cluster of six-sided ice crystals with pointed tips, about unit radius, faceted. */
function crystalGeo(variant: number) {
  return cg(`crystal${variant}`, () => {
    const rnd = seeded(300 + variant * 17);
    const parts: THREE.BufferGeometry[] = [];
    const n = 4 + variant * 2;
    const q = new THREE.Quaternion();
    for (let i = 0; i < n; i++) {
      const big = i === 0;
      const r = big ? 0.3 : 0.12 + rnd() * 0.14;
      const h = big ? 1.3 : 0.45 + rnd() * 0.8;
      const prof = [new THREE.Vector2(0.001, -0.25), new THREE.Vector2(r, 0), new THREE.Vector2(r * 0.92, h), new THREE.Vector2(0.001, h + r * 1.8)];
      const lathe = new THREE.LatheGeometry(prof, 6, rnd() * 1.0);
      const geo = lathe.toNonIndexed();
      lathe.dispose();
      const dir = big ? v3(0.1, 1, 0.05) : v3(rnd() - 0.5, rnd() * 0.9 - 0.25, rnd() - 0.5);
      q.setFromUnitVectors(UP, dir.normalize());
      geo.translate(0, big ? -0.55 : -0.1, 0);
      geo.applyQuaternion(q);
      const pos = geo.attributes.position;
      const col = new Float32Array(pos.count * 3);
      const tint = rnd();
      for (let k = 0; k < pos.count; k++) {
        const s = 0.72 + 0.35 * (k % 6 < 3 ? 1 : 0.7) * (0.6 + 0.4 * tint);
        col.set([s * 0.82, s * 0.92, s * 1.05], k * 3);
      }
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.computeVertexNormals();
      parts.push(geo);
    }
    const out = mergeGeometries(parts)!;
    for (const p of parts) p.dispose();
    out.computeBoundingSphere();
    const s = 1.1 / out.boundingSphere!.radius;
    out.translate(-out.boundingSphere!.center.x, -out.boundingSphere!.center.y, -out.boundingSphere!.center.z);
    out.scale(s, s, s);
    out.computeBoundingSphere();
    return out;
  });
}

const boxG = () => cg('box1', () => new THREE.BoxGeometry(1, 1, 1));
const cylG = (rt: number, rb: number, seg = 16) => cg(`cyl${rt},${rb},${seg}`, () => new THREE.CylinderGeometry(rt, rb, 1, seg));
const torG = (tube: number, seg = 48) => cg(`tor${tube},${seg}`, () => new THREE.TorusGeometry(1, tube, 8, seg));
const octG = () => cg('oct', () => new THREE.OctahedronGeometry(1, 0));
/** A shallow bowl, unit radius, opening towards +Y (collector dishes). */
const bowlG = () => cg('bowl', () => {
  const prof: THREE.Vector2[] = [];
  for (let i = 0; i <= 8; i++) prof.push(new THREE.Vector2(Math.max(0.001, i / 8), 0.3 * (i / 8) ** 2));
  return new THREE.LatheGeometry(prof, 24);
});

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
      for (const g of geos) g.dispose();
      if (!merged) continue;
      const mm = new THREE.Mesh(merged, mat);
      mm.castShadow = false;
      mm.receiveShadow = false;
      parent.add(mm);
    }
    this.groups.clear();
  }
}

/**
 * Sheets of streaky dust, all in one mesh: each sheet is gently waved, bright in the middle
 * and fading out at its ends, with the streaks running along its length.
 */
class VeilBuilder {
  private pos: number[] = [];
  private uv: number[] = [];
  private tint: number[] = [];
  private idx: number[] = [];
  sheet(c: THREE.Vector3, along: THREE.Vector3, across: THREE.Vector3, len: number, wid: number, col: THREE.Color, uRep: number, u0: number, bend: number) {
    const NX = 12;
    const NY = 4;
    const nrm = new THREE.Vector3().crossVectors(along, across).normalize();
    const base = this.pos.length / 3;
    const p = new THREE.Vector3();
    const ph = u0 * 7;
    for (let j = 0; j <= NY; j++) {
      for (let i = 0; i <= NX; i++) {
        const a = i / NX;
        const b = j / NY;
        p.copy(c).addScaledVector(along, (a - 0.5) * len).addScaledVector(across, (b - 0.5) * wid)
          .addScaledVector(nrm, bend * Math.sin(a * Math.PI * 2 + ph) + bend * 0.5 * Math.sin(b * Math.PI + ph));
        this.pos.push(p.x, p.y, p.z);
        this.uv.push(u0 + a * uRep, b);
        const e = Math.sin(Math.PI * a) ** 1.3 * (0.4 + 0.6 * Math.sin(Math.PI * b));
        this.tint.push(col.r * e, col.g * e, col.b * e);
      }
    }
    for (let j = 0; j < NY; j++) {
      for (let i = 0; i < NX; i++) {
        const k = base + j * (NX + 1) + i;
        this.idx.push(k, k + 1, k + NX + 1, k + 1, k + NX + 2, k + NX + 1);
      }
    }
  }
  get empty() {
    return this.idx.length === 0;
  }
  build(mat: THREE.Material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('tint', new THREE.Float32BufferAttribute(this.tint, 3));
    g.setIndex(this.idx);
    const m = new THREE.Mesh(g, mat);
    m.frustumCulled = false;
    return m;
  }
}

interface Tumbler {
  mesh: THREE.InstancedMesh;
  items: { p: THREE.Vector3; q: THREE.Quaternion; s: number; axis: THREE.Vector3; spin: number; bob: THREE.Vector3; w: number; ph: number }[];
}

interface AlienMats {
  hull: THREE.Material;
  dark: THREE.Material;
  mid: THREE.Material;
  green: THREE.MeshBasicMaterial;
  greenDim: THREE.MeshBasicMaterial;
  blue: THREE.MeshBasicMaterial;
}

// ---- Shaders ------------------------------------------------------------------------

/**
 * Stars as points: a tiny hot core, a soft halo and four thin spikes that turn slowly,
 * each twinkling on its own. `size` is the star's whole width (spikes and all) in world units.
 */
const STAR_VERT = `
  attribute float size;
  attribute float phase;
  attribute vec3 tint;
  uniform float time;
  uniform float scale;
  uniform float fadeFar;
  varying vec3 vCol;
  varying float vRot;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float d = length(mv.xyz);
    float tw = 0.78 + 0.22 * sin(time * (1.5 + fract(phase * 7.13) * 3.0) + phase * 6.283) * sin(time * 0.63 + phase * 17.0);
    float px = size * scale / max(d, 0.5);
    gl_PointSize = clamp(px, 2.0, 280.0);
    float small = min(1.0, px / 2.0);
    vCol = tint * tw * small * smoothstep(1.0, 6.0, d) * (1.0 - 0.65 * smoothstep(fadeFar * 0.45, fadeFar, d));
    vRot = phase * 6.283 + time * 0.05 * (fract(phase * 3.7) - 0.5);
    gl_Position = projectionMatrix * mv;
  }`;
const STAR_FRAG = `
  varying vec3 vCol;
  varying float vRot;
  void main() {
    vec2 c = gl_PointCoord * 2.0 - 1.0;
    float s = sin(vRot);
    float k = cos(vRot);
    c = mat2(k, -s, s, k) * c;
    float d = length(c);
    float core = exp(-d * d * 160.0) * 2.2;
    float halo = exp(-d * 7.5) * 0.5;
    float sx = exp(-abs(c.y) * 70.0) * pow(max(0.0, 1.0 - abs(c.x)), 2.2);
    float sy = exp(-abs(c.x) * 70.0) * pow(max(0.0, 1.0 - abs(c.y)), 2.2);
    float a = (core + halo + (sx + sy) * 0.85) * (1.0 - smoothstep(0.85, 1.0, d));
    gl_FragColor = vec4(vCol * a, 1.0);
    #include <colorspace_fragment>
  }`;

/** The streaky dust: two layers of the streak picture sliding past each other, faded near and far. */
const VEIL_VERT = `
  attribute vec3 tint;
  uniform float fadeNear;
  uniform float fadeFar;
  varying vec2 vUv;
  varying vec3 vTint;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float d = length(mv.xyz);
    vUv = uv;
    vTint = tint * smoothstep(fadeNear * 0.2, fadeNear, d) * (1.0 - smoothstep(fadeFar * 0.6, fadeFar, d));
    gl_Position = projectionMatrix * mv;
  }`;
const VEIL_FRAG = `
  uniform sampler2D map;
  uniform float time;
  uniform float flow;
  varying vec2 vUv;
  varying vec3 vTint;
  void main() {
    float a = texture2D(map, vUv + vec2(time * flow, 0.0)).r;
    float b = texture2D(map, vec2(vUv.x * 0.6 - time * flow * 0.45 + 0.37, vUv.y * 0.9 + 0.05)).g;
    float c = texture2D(map, vec2(vUv.x * 1.7 + time * flow * 0.3 + 0.61, vUv.y)).r;
    float s = a * 1.0 + b * 0.5 + c * 0.5;
    gl_FragColor = vec4(vTint * s, 1.0);
    #include <colorspace_fragment>
  }`;

/** Alcyone: blue-white and churning, brighter at its poles (it spins so fast its middle is cooler), dark at the edge. */
const ALC_VERT = `
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vNo;
  void main() {
    vUv = uv;
    vNo = normal;
    vN = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vV = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }`;
const ALC_FRAG = `
  uniform sampler2D map;
  uniform float time;
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vV;
  varying vec3 vNo;
  void main() {
    float n1 = texture2D(map, vUv * vec2(6.0, 3.0) + vec2(time * 0.01, 0.0)).r;
    float n2 = texture2D(map, vUv * vec2(3.0, 1.5) - vec2(time * 0.006, 0.0)).g;
    float n = n1 * 0.55 + n2 * 0.5;
    float mu = max(dot(normalize(vN), normalize(vV)), 0.0);
    float lat = abs(vNo.y);
    vec3 c = mix(vec3(0.2, 0.38, 1.05), vec3(0.72, 0.88, 1.35), smoothstep(0.2, 0.9, n));
    c *= 0.72 + 0.55 * lat;
    c *= 0.3 + 0.7 * pow(mu, 0.6);
    c += vec3(0.25, 0.5, 1.2) * pow(1.0 - mu, 2.5) * 0.7;
    gl_FragColor = vec4(c * 0.8, 1.0);
    #include <colorspace_fragment>
  }`;

/** Alcyone's disc of gas: rings and streaks, the inside turning faster than the outside. */
const DISC_VERT = `
  varying vec3 vP;
  void main() {
    vP = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
const DISC_FRAG = `
  uniform sampler2D map;
  uniform float time;
  uniform float inner;
  uniform float outer;
  uniform float gain;
  varying vec3 vP;
  void main() {
    float r = length(vP.xz);
    float ang = atan(vP.z, vP.x) / 6.28318;
    float x = clamp((r - inner) / (outer - inner), 0.0, 1.0);
    float spin = time * 0.04 / (0.25 + x);
    float s1 = texture2D(map, vec2(ang * 3.0 + spin, x * 0.8)).r;
    float s2 = texture2D(map, vec2(ang * 7.0 + spin * 1.6, x * 1.9 + 0.3)).g;
    float bands = 0.55 + 0.45 * sin(x * 42.0 + s2 * 3.0);
    float prof = smoothstep(0.0, 0.1, x) * pow(1.0 - x, 1.7);
    vec3 col = mix(vec3(1.0, 1.1, 1.4), vec3(0.22, 0.42, 1.2), smoothstep(0.0, 0.55, x));
    gl_FragColor = vec4(col * prof * bands * (0.4 + 0.8 * s1 * s2 + 0.35 * s1) * gain, 1.0);
    #include <colorspace_fragment>
  }`;

/** Beams of stolen light: brighter towards the top (where the light goes), with pulses running up them. */
const BEAM_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;
const BEAM_FRAG = `
  uniform float time;
  uniform vec3 color;
  varying vec2 vUv;
  void main() {
    float v = vUv.y;
    float pulse = pow(0.5 + 0.5 * sin(v * 70.0 - time * 7.0), 6.0);
    float fade = 0.2 + 0.8 * v * v;
    gl_FragColor = vec4(color * fade * (0.55 + 1.6 * pulse), 1.0);
    #include <colorspace_fragment>
  }`;

// ---- The scene ----------------------------------------------------------------------

type Kind = 'sisters' | 'dust' | 'swarm' | 'alcyone' | 'crown';
const KINDS: Record<number, Kind> = { 1061: 'sisters', 1063: 'dust', 1069: 'swarm', 1087: 'alcyone', 1091: 'crown' };

export function build(path: THREE.Curve<THREE.Vector3>, opts: CityOptions): City {
  const rnd = seeded(opts.seed);
  const kind: Kind = KINDS[opts.seed] ?? 'sisters';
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
  for (let i = 0; i <= 200; i++) clearPts.push(frame(-60 / len + (i / 200) * (1 + 160 / len)).p);
  const pathDist = (p: THREE.Vector3) => {
    let best = Infinity;
    for (const c of clearPts) best = Math.min(best, c.distanceToSquared(p));
    return Math.sqrt(best);
  };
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
  /** A spot beside the path where it reaches z: `side` to the right (negative: left), `dy` up. */
  const beside = (z: number, side: number, dy: number) => {
    const f = frame(uAtZ(z));
    return f.p.addScaledVector(f.n, side).add(v3(0, dy, 0));
  };
  const start = frame(0).p;
  const end = frame(1).p;
  const BOSS = v3(end.x, end.y - 14, end.z - 65);

  const time = { t: 0 };
  const updaters: ((dt: number, t: number) => void)[] = [];
  const camPos = start.clone();

  const am: AlienMats = {
    hull: disposable(new THREE.MeshStandardMaterial({ color: 0x7a84a8, map: hullTexture(), metalness: 0.75, roughness: 0.42, emissive: 0x080c1a })),
    dark: disposable(new THREE.MeshStandardMaterial({ color: 0x1e2236, metalness: 0.8, roughness: 0.4, emissive: 0x05060e })),
    mid: disposable(new THREE.MeshStandardMaterial({ color: 0x3e4664, metalness: 0.7, roughness: 0.45, emissive: 0x080a16, side: THREE.DoubleSide })),
    green: glow(GREEN, 2.6),
    greenDim: glow(0x3dff6a, 1.4),
    blue: glow(0x8fc4ff, 2.4),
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
    const col = new Float32Array(n * 3);
    const d = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2;
      const e = Math.asin(rnd() * 2 - 1);
      d.set(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e));
      pos.set([d.x * 700, d.y * 700, d.z * 700], i * 3);
      const b = bright * (0.55 + rnd() * 0.45);
      const tint = rnd();
      col.set(tint < 0.55 ? [b * 0.72, b * 0.84, b * 1.1] : tint < 0.62 ? [b, b * 0.88, b * 0.72] : [b, b, b], i * 3);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    sg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const stars = new THREE.Points(sg, disposable(new THREE.PointsMaterial({ size, sizeAttenuation: false, vertexColors: true, fog: false, depthWrite: false, depthTest: false, toneMapped: false })));
    stars.renderOrder = -20;
    follow(stars);
    root.add(stars);
  };
  const many = kind === 'swarm' ? 1.5 : kind === 'dust' ? 0.7 : 1;
  starPoints(Math.round(2000 * many), 1.5, 1);
  starPoints(Math.round(400 * many), 2.4, 1.25);
  starPoints(Math.round(70 * many), 3.4, 1.6);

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
  const backMat = <M extends THREE.Material>(m: M) => {
    m.depthTest = false;
    m.depthWrite = false;
    // Additive things stay in the first (solid) drawing pass so the scenery is drawn over them.
    m.transparent = false;
    (m as THREE.Material & { fog?: boolean }).fog = false;
    return disposable(m);
  };
  const backGlow = (color: number, size: number, boost: number, order: number) => {
    const s = glowSprite(color, size, boost);
    backMat(s.material);
    s.renderOrder = order;
    return s;
  };
  const spikeSprite = (color: number, boost: number, size: number, order: number) => {
    const s = new THREE.Sprite(backMat(new THREE.SpriteMaterial({
      map: spikeTexture(), color: new THREE.Color(color).multiplyScalar(boost), blending: THREE.AdditiveBlending, toneMapped: false,
    })));
    s.scale.setScalar(size);
    s.renderOrder = order;
    return s;
  };

  // ---- Materials shared by this build ----
  const veilMat = (near: number, far: number, flow: number, back: boolean) => {
    const m = new THREE.ShaderMaterial({
      uniforms: { map: { value: streakTexture() }, time: { value: 0 }, flow: { value: flow }, fadeNear: { value: near }, fadeFar: { value: far } },
      vertexShader: VEIL_VERT,
      fragmentShader: VEIL_FRAG,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    updaters.push((_dt, t) => {
      m.uniforms.time.value = t;
    });
    return back ? backMat(m) : disposable(m);
  };
  const starMat = disposable(new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, scale: { value: 600 }, fadeFar: { value: 900 } },
    vertexShader: STAR_VERT,
    fragmentShader: STAR_FRAG,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  }));
  const bufSize = new THREE.Vector2();
  const starScale = (r: THREE.WebGLRenderer, cam: THREE.Camera) => {
    r.getDrawingBufferSize(bufSize);
    const fov = (cam as THREE.PerspectiveCamera).fov ?? 60;
    starMat.uniforms.scale.value = bufSize.y / (2 * Math.tan(THREE.MathUtils.degToRad(fov / 2)));
  };
  /** A set of star points (positions may be updated each frame for moving stars). */
  const starSet = (n: number) => {
    const pos = new Float32Array(n * 3);
    const size = new Float32Array(n);
    const phase = new Float32Array(n);
    const tint = new Float32Array(n * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
    geo.setAttribute('phase', new THREE.BufferAttribute(phase, 1));
    geo.setAttribute('tint', new THREE.BufferAttribute(tint, 3));
    const pts = new THREE.Points(geo, starMat);
    pts.frustumCulled = false;
    pts.onBeforeRender = (r, _s, cam) => starScale(r, cam);
    root.add(pts);
    return { pos, size, phase, tint, geo };
  };
  /** Star colours: mostly hot blue-white, some white, a few pale gold. */
  const starTint = (b: number, out: Float32Array, i: number) => {
    const k = rnd();
    if (k < 0.6) out.set([0.62 * b, 0.8 * b, 1.45 * b], i * 3);
    else if (k < 0.88) out.set([0.95 * b, 1.0 * b, 1.2 * b], i * 3);
    else out.set([1.25 * b, 1.0 * b, 0.72 * b], i * 3);
  };
  const halo: { p: THREE.Vector3; s: number; b: number }[] = [];

  /** The cluster's blue light on the scenery. */
  const blueLight = (dir: THREE.Vector3, power: number, color = 0x8ab4ff) => {
    const l = new THREE.DirectionalLight(color, power);
    l.position.copy(dir).normalize().multiplyScalar(100);
    root.add(l, l.target);
    return l;
  };

  /**
   * The seven sisters in their real pattern, centred in direction `dir`, `spanDeg` wide,
   * each with a halo, spikes and a streaky veil. Returns where each really is (by name).
   */
  const sisterAt = new Map<string, THREE.Vector3>();
  const sisterLocalX = new Map<string, number>();
  function sisters(dir: THREE.Vector3, spanDeg: number, glowK: number, veilK: number, skip: string | null) {
    const DIST = 2600;
    const C = start.clone().addScaledVector(dir.clone().normalize(), DIST);
    const fwd = C.clone().sub(start).normalize();
    const right = new THREE.Vector3().crossVectors(fwd, UP).normalize();
    const up = new THREE.Vector3().crossVectors(right, fwd);
    const sys = new THREE.Group();
    sys.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, fwd.clone().negate()));
    const K = (2 * DIST * Math.tan(THREE.MathUtils.degToRad(spanDeg / 2))) / 59;
    const cx = 6;
    const cy = 6;
    const vb = new VeilBuilder();
    // The streaks run the same way all through the cluster (as in the photos), a little wavy.
    const streak = (ang: number) => v3(Math.cos(ang), Math.sin(ang), 0);
    const STREAK = 0.5;
    const col = new THREE.Color();
    const twinklers: { core: THREE.Sprite; spikes: THREE.Sprite; halo: THREE.Sprite; c: number; s: number; h: number; ph: number; dir: number }[] = [];
    // A big faint veil over the whole cluster.
    for (let i = 0; i < 5; i++) {
      const a = STREAK + (rnd() - 0.5) * 0.25;
      const along = streak(a);
      const across = new THREE.Vector3().crossVectors(v3(0, 0, 1), along);
      vb.sheet(v3((rnd() - 0.3) * 30 * K, (rnd() - 0.5) * 20 * K, -K * (10 + i * 3)), along, across, (60 + rnd() * 30) * K, (14 + rnd() * 10) * K,
        col.setRGB(0.045, 0.09, 0.27).multiplyScalar(veilK), 2 + rnd() * 2, rnd(), K * 2);
    }
    for (const s of SISTERS) {
      if (s.name === skip) continue;
      const rel = 10 ** (-0.2 * (s.mag - 2.87));
      const sz = rel ** 0.7;
      const local = v3((s.x - cx) * K, (s.y - cy) * K, (rnd() - 0.5) * K * 6);
      sisterAt.set(s.name, local.clone().applyQuaternion(sys.quaternion).add(C));
      sisterLocalX.set(s.name, s.x);
      const outer = backGlow(0x3060ff, K * 16 * sz, 0.3 * glowK, -13);
      const h = backGlow(0x6a9cff, K * 6.5 * sz, 0.9 * glowK, -12);
      const spikes = spikeSprite(0x9cc0ff, 1.7 * glowK, K * 26 * sz, -11);
      const core = backGlow(0xffffff, K * 1.4 * sz, 3, -10);
      for (const o of [outer, h, spikes, core]) {
        o.position.copy(local);
        sys.add(o);
      }
      twinklers.push({ core, spikes, halo: h, c: core.scale.x, s: spikes.scale.x, h: h.scale.x, ph: rnd() * 6, dir: rnd() < 0.5 ? -1 : 1 });
      // Its veil: streaky sheets crossing it (Merope's is the famous bright one).
      const nSheets = s.name === 'Merope' ? 6 : 4;
      const bright = (s.name === 'Merope' ? 1.5 : 1) * veilK * (0.5 + 0.5 * rel);
      for (let i = 0; i < nSheets; i++) {
        const a = STREAK + (rnd() - 0.5) * 0.35;
        const along = streak(a);
        const across = new THREE.Vector3().crossVectors(v3(0, 0, 1), along);
        const c = local.clone().addScaledVector(along, (rnd() - 0.35) * 8 * K * sz).addScaledVector(across, (rnd() - 0.5) * 5 * K * sz).add(v3(0, 0, -K * (2 + i)));
        vb.sheet(c, along, across, (22 + rnd() * 16) * K * sz, (6 + rnd() * 6) * K * sz, col.setRGB(0.09, 0.2, 0.62).multiplyScalar(bright), 1 + rnd() * 1.5, rnd(), K * sz);
      }
    }
    const veil = vb.build(veilMat(0, 1e9, 0.004, true));
    veil.renderOrder = -14;
    sys.add(veil);
    backdrop(sys, C, 700);
    updaters.push((_dt, t) => {
      for (const w of twinklers) {
        const k = 1 + 0.07 * Math.sin(t * 2.3 + w.ph) * Math.sin(t * 1.1 + w.ph * 2);
        w.core.scale.setScalar(w.c * k);
        w.halo.scale.setScalar(w.h * (0.97 + 0.05 * Math.sin(t * 0.8 + w.ph)));
        w.spikes.scale.setScalar(w.s * (0.95 + 0.08 * Math.sin(t * 1.7 + w.ph)));
        w.spikes.material.rotation = 0.12 * w.dir + Math.sin(t * 0.05 + w.ph) * 0.35;
      }
    });
    return fwd;
  }

  /** Cluster stars scattered round the path (outside the clear tube), `upBias` lifting them above it. */
  const scatter = (count: number, u0: number, u1: number, rMin: number, rMax: number, upBias: number, sMin: number, sMax: number, bMin = 0.7, bMax = 1.5) => {
    let tries = 0;
    let made = 0;
    while (made < count && tries++ < count * 10) {
      const f = frame(u0 + rnd() * (u1 - u0));
      const a = upBias > 0 ? Math.PI * (0.5 + (rnd() - 0.5) * (1 - upBias) * 2) : rnd() * Math.PI * 2;
      const r = rMin + rnd() ** 0.8 * (rMax - rMin);
      const p = f.p.addScaledVector(f.n, Math.cos(a) * r).addScaledVector(f.up, Math.sin(a) * r * 0.8).addScaledVector(f.t, (rnd() - 0.5) * 30);
      if (pathDist(p) < 32 || p.distanceTo(BOSS) < 60) continue;
      halo.push({ p, s: sMin + rnd() ** 2.5 * (sMax - sMin), b: bMin + rnd() * (bMax - bMin) });
      made++;
    }
  };

  // ---- Keep-out zones for the drifting crystals (big things placed per mission) ----
  const keepOut: { p: THREE.Vector3; r: number }[] = [];
  const clearR = 30;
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
      const r = near + s * 1.3 + rnd() ** 1.5 * spread * (s > 8 ? 1.6 : 1);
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
    spin: (0.06 + rnd() * 0.35) / Math.sqrt(1 + s * 0.4),
    bob: v3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(0.5 + rnd()),
    w: 0.1 + rnd() * 0.2,
    ph: rnd() * 6,
  });

  // ---- Per-mission set pieces ----
  if (kind === 'sisters') sevenSisters();
  if (kind === 'dust') blueDust();
  if (kind === 'swarm') thousandStars();
  if (kind === 'alcyone') brightestSister();
  if (kind === 'crown') starCrown();

  // ---- The cluster's stars round the path (one draw call, twinkling) ----
  {
    const set = starSet(halo.length);
    halo.forEach((h, i) => {
      set.pos.set([h.p.x, h.p.y, h.p.z], i * 3);
      set.size[i] = h.s;
      set.phase[i] = rnd();
      starTint(h.b, set.tint, i);
    });
  }

  // ---- Icy crystals drifting and tumbling ----
  const density = { sisters: 0.4, dust: 0.16, swarm: 0.2, alcyone: 0.4, crown: 0.24 }[kind];
  const crystalMat = disposable(new THREE.MeshStandardMaterial({
    color: 0xffffff, vertexColors: true, roughness: 0.16, metalness: 0.2, emissive: 0x10265a, emissiveIntensity: 0.8, flatShading: true,
  }));
  {
    const tints = [0xdfeeff, 0xc4dcff, 0xa8c8ff, 0xf2f8ff, 0xb8f0ff];
    const sizeOf = () => (rnd() < 0.07 ? 5 + rnd() * 7 : 0.6 + rnd() ** 2.4 * 3.6);
    const c = new THREE.Color();
    for (let v = 0; v < 3; v++) {
      const spots = place(Math.round(64 * density), 4, 170, sizeOf);
      if (v === 2) spots.push(...place(Math.round(10 * density), 80, 220, () => 9 + rnd() * 10));
      const im = new THREE.InstancedMesh(crystalGeo(v), crystalMat, Math.max(1, spots.length));
      im.count = spots.length;
      im.castShadow = false;
      im.receiveShadow = false;
      const items = spots.map(({ p, s }, i) => {
        im.setColorAt(i, c.setHex(tints[Math.floor(rnd() * tints.length)]).multiplyScalar(0.85 + rnd() * 0.3));
        return tumbleItem(p, s);
      });
      tumblers.push({ mesh: im, items });
      root.add(im);
    }
  }

  // ---- Dust streaking past (kept round the camera, flowing backwards) ----
  const DUST = kind === 'dust' ? 380 : 260;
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
    const b = 0.35 + rnd() * 0.7;
    dustCol.set(rnd() < 0.3 ? [b, b, b * 1.2] : [b * 0.6, b * 0.85, b * 1.5], i * 6);
    dustCol.set([0, 0, 0], i * 6 + 3);
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  dustGeo.setAttribute('color', new THREE.BufferAttribute(dustCol, 3));
  const dustLines = new THREE.LineSegments(dustGeo, disposable(new THREE.LineBasicMaterial({
    vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  })));
  dustLines.frustumCulled = false;
  dustLines.onBeforeRender = (_r, _s, cam) => {
    cam.getWorldPosition(camPos);
    root.worldToLocal(camPos);
  };
  root.add(dustLines);
  // Glittering motes: tiny twinkling stars of their own, drifting past.
  const MOTES = kind === 'dust' ? 520 : 200;
  const motes: Mote[] = [];
  const moteSet = starSet(MOTES);
  for (let i = 0; i < MOTES; i++) {
    const d = { x: 0, y: 0, z: 0, len: 0, v: 4 + rnd() * 9 };
    respawn(d, false);
    motes.push(d);
    moteSet.size[i] = 0.35 + rnd() ** 3 * (kind === 'dust' ? 1.4 : 0.8);
    moteSet.phase[i] = rnd();
    starTint(0.9 + rnd() * 0.6, moteSet.tint, i);
  }

  // ==== 1061: the Seven Sisters ========================================================
  function sevenSisters() {
    const fwd = sisters(v3(0.04, 0.19, -1), 50, 1.1, 0.65, null);
    blueLight(fwd, 1.3);
    // Hundreds of fainter cluster stars, mostly ahead and above.
    scatter(260, 0.1, 1.6, 90, 620, 0.55, 3, 16, 0.6, 1.4);
    scatter(120, -0.1, 1.3, 50, 300, 0, 2, 9, 0.5, 1.1);
    // A few soft veils far off round the sides.
    const vb = new VeilBuilder();
    const col = new THREE.Color();
    for (let i = 0; i < 7; i++) {
      const f = frame(rnd() * 1.2 - 0.1);
      const side = i % 2 ? 1 : -1;
      const c = f.p.clone().addScaledVector(f.n, side * (160 + rnd() * 160)).add(v3(0, 40 + rnd() * 120, 0));
      const along = f.t.clone().applyAxisAngle(f.n, 0.3 + rnd() * 0.3).normalize();
      vb.sheet(c, along, UP.clone().applyAxisAngle(f.t, side * 0.4), 260 + rnd() * 160, 90 + rnd() * 60, col.setRGB(0.04, 0.08, 0.26), 2, rnd(), 12);
    }
    root.add(vb.build(veilMat(60, 850, 0.006, false)));
  }

  // ==== 1063: blue dust ================================================================
  function blueDust() {
    const fwd = sisters(v3(-0.45, 0.32, -1), 30, 0.65, 0.5, null);
    blueLight(fwd, 1.1);
    const vb = new VeilBuilder();
    const col = new THREE.Color();
    for (let z = start.z + 60; z > end.z - 240; z -= 48) {
      const f = frame(uAtZ(Math.max(end.z + 1, Math.min(start.z - 1, z))));
      const p0 = f.p.clone().addScaledVector(f.t, z < end.z ? end.z - z : z > start.z ? start.z - z : 0);
      // Curtains on both sides: hanging sheets running along the path, combed lengthwise.
      for (const side of [-1, 1]) {
        for (let layer = 0; layer < 2; layer++) {
          if (layer === 1 && rnd() < 0.45) continue;
          const off = layer === 0 ? 28 + rnd() * 30 : 80 + rnd() * 120;
          const c = p0.clone().addScaledVector(f.n, side * off).add(v3(0, -10 + rnd() * 40, 0)).addScaledVector(f.t, (rnd() - 0.5) * 20);
          const tilt = (rnd() - 0.5) * 0.35;
          const along = f.t.clone().applyAxisAngle(f.n, tilt + 0.12 * side).normalize();
          const across = UP.clone().applyAxisAngle(f.t, side * (0.2 + rnd() * 0.35));
          const b = layer === 0 ? 0.3 + rnd() * 0.3 : 0.42 + rnd() * 0.35;
          vb.sheet(c, along, across, 120 + rnd() * 120, 50 + rnd() * 70 + layer * 50, col.setRGB(0.08 * b, 0.21 * b, 0.72 * b), 1.5 + rnd(), rnd(), 6 + rnd() * 8);
        }
      }
      // Overhead: a ceiling of streaks, and far above it another.
      for (let layer = 0; layer < 2; layer++) {
        if (rnd() < (layer === 0 ? 0.3 : 0.6)) continue;
        const c = p0.clone().addScaledVector(f.n, (rnd() - 0.5) * 70).add(v3(0, layer === 0 ? 34 + rnd() * 25 : 100 + rnd() * 80, 0));
        const along = f.t.clone().applyAxisAngle(UP, (rnd() - 0.5) * 0.5).normalize();
        const across = f.n.clone().applyAxisAngle(f.t, (rnd() - 0.5) * 0.4);
        const b = 0.28 + rnd() * 0.3;
        vb.sheet(c, along, across, 140 + rnd() * 120, 70 + rnd() * 80, col.setRGB(0.08 * b, 0.2 * b, 0.7 * b), 1.5 + rnd(), rnd(), 8);
      }
    }
    const veils = vb.build(veilMat(40, 700, 0.012, false));
    veils.renderOrder = 1;
    root.add(veils);
    // A few cluster stars glowing through the dust.
    scatter(110, -0.1, 1.4, 60, 520, 0.3, 4, 18, 0.6, 1.5);
  }

  // ==== 1069: a thousand stars =========================================================
  function thousandStars() {
    const fwd = sisters(v3(0.55, 0.34, -1), 32, 0.75, 0.55, null);
    blueLight(fwd, 1.2);
    // Stars at every distance: near ones big, with halos and spikes.
    scatter(160, -0.15, 1.5, 40, 180, 0, 5, 30, 0.8, 1.6);
    scatter(380, -0.2, 1.7, 150, 650, 0, 4, 24, 0.6, 1.5);
    scatter(200, 0.1, 1.7, 300, 800, 0.5, 6, 30, 0.6, 1.4);

    // Pairs of stars orbiting each other, with a faint ring for each orbit.
    const pairs: { c: THREE.Vector3; e1: THREE.Vector3; e2: THREE.Vector3; r1: number; r2: number; w: number; ph: number }[] = [];
    let tries = 0;
    while (pairs.length < 12 && tries++ < 200) {
      const f = frame(rnd() * 1.15 - 0.05);
      const a = rnd() * Math.PI * 2;
      const r = 55 + rnd() * 140;
      const c = f.p.clone().addScaledVector(f.n, Math.cos(a) * r).addScaledVector(f.up, Math.sin(a) * r * 0.75);
      if (pathDist(c) < 45 || c.distanceTo(BOSS) < 70) continue;
      const axis = v3(rnd() - 0.5, 0.6 + rnd(), rnd() - 0.5).normalize();
      const e1 = new THREE.Vector3().crossVectors(axis, v3(0.3, 0.1, 1).normalize()).normalize();
      const e2 = new THREE.Vector3().crossVectors(axis, e1).normalize();
      const sep = 7 + rnd() * 10;
      const m = 0.3 + rnd() * 0.25;
      pairs.push({ c, e1, e2, r1: sep * m, r2: sep * (1 - m), w: (0.5 + rnd() * 0.7) * (rnd() < 0.5 ? -1 : 1), ph: rnd() * 6 });
      keepOut.push({ p: c, r: sep + 10 });
    }
    const set = starSet(pairs.length * 2);
    pairs.forEach((_p, i) => {
      set.size[i * 2] = 26 + rnd() * 14;
      set.size[i * 2 + 1] = 14 + rnd() * 10;
      set.phase[i * 2] = rnd();
      set.phase[i * 2 + 1] = rnd();
      set.tint.set([0.75, 0.95, 1.9], i * 6);
      set.tint.set(rnd() < 0.5 ? [1.6, 1.25, 0.85] : [1.1, 1.2, 1.6], i * 6 + 3);
    });
    const ring: number[] = [];
    const tmp = new THREE.Vector3();
    for (const p of pairs) {
      for (const r of [p.r1, p.r2]) {
        for (let k = 0; k < 40; k++) {
          for (const kk of [k, k + 1]) {
            const a = (kk / 40) * Math.PI * 2;
            tmp.copy(p.c).addScaledVector(p.e1, Math.cos(a) * r).addScaledVector(p.e2, Math.sin(a) * r);
            ring.push(tmp.x, tmp.y, tmp.z);
          }
        }
      }
    }
    const rg = new THREE.BufferGeometry();
    rg.setAttribute('position', new THREE.Float32BufferAttribute(ring, 3));
    root.add(new THREE.LineSegments(rg, disposable(new THREE.LineBasicMaterial({
      color: new THREE.Color(0x4a78ff).multiplyScalar(0.35), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }))));
    const orbit = (_dt: number, t: number) => {
      for (let i = 0; i < pairs.length; i++) {
        const p = pairs[i];
        const a = t * p.w + p.ph;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const o = i * 6;
        set.pos[o] = p.c.x + (p.e1.x * ca + p.e2.x * sa) * p.r1;
        set.pos[o + 1] = p.c.y + (p.e1.y * ca + p.e2.y * sa) * p.r1;
        set.pos[o + 2] = p.c.z + (p.e1.z * ca + p.e2.z * sa) * p.r1;
        set.pos[o + 3] = p.c.x - (p.e1.x * ca + p.e2.x * sa) * p.r2;
        set.pos[o + 4] = p.c.y - (p.e1.y * ca + p.e2.y * sa) * p.r2;
        set.pos[o + 5] = p.c.z - (p.e1.z * ca + p.e2.z * sa) * p.r2;
      }
      set.geo.attributes.position.needsUpdate = true;
    };
    orbit(0, 0);
    updaters.push(orbit);

    // Alien carriers hanging among the stars: long dark hulls, flight decks, green lights.
    const mg = new Merger();
    const lamps: THREE.Vector3[] = [];
    const engines: THREE.Vector3[] = [];
    const spots: [number, number, number, number][] = [[-120, -95, 22, 1.25], [-260, 105, -6, 1.5], [-380, -120, 40, 1.7], [-470, 90, 55, 1.2], [-60, 160, 70, 1.4]];
    for (const [z, side, dy, s] of spots) {
      const at = beside(z, side, dy);
      keepOut.push({ p: at, r: 70 * s });
      carrier(mg, at, s, (side > 0 ? -0.25 : 0.25) + (rnd() - 0.5) * 0.2, lamps, engines);
    }
    mg.build(root);
    const lampGeo = new THREE.BufferGeometry().setFromPoints(lamps);
    const lampMat = disposable(new THREE.PointsMaterial({
      map: glowTexture(), color: new THREE.Color(GREEN).multiplyScalar(1.8), size: 5, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }));
    root.add(new THREE.Points(lampGeo, lampMat));
    const engineSprites = engines.map((p) => {
      const g = glowSprite(GREEN, 9, 1.2);
      g.position.copy(p);
      root.add(g);
      return g;
    });
    const lampCol = new THREE.Color(GREEN);
    updaters.push((_dt, t) => {
      lampMat.color.copy(lampCol).multiplyScalar(Math.sin(t * 2.6) > -0.2 ? 1.9 : 0.5);
      for (let i = 0; i < engineSprites.length; i++) engineSprites[i].scale.setScalar(8 + 2.5 * Math.sin(t * 7 + i * 1.3) ** 2);
    });
  }

  /** One alien carrier (nose along -Z before turning), built into the merger. */
  function carrier(mg: Merger, at: THREE.Vector3, s: number, yaw: number, lamps: THREE.Vector3[], engines: THREE.Vector3[]) {
    const base = new THREE.Matrix4().compose(at, new THREE.Quaternion().setFromAxisAngle(UP, yaw), v3(s, s, s));
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    const part = (geo: THREE.BufferGeometry, mat: THREE.Material, p: THREE.Vector3, scl: THREE.Vector3, rx = 0, ry = 0, rz = 0) => {
      q.setFromEuler(e.set(rx, ry, rz));
      m.compose(p, q, scl).premultiply(base);
      mg.addMatrix(geo, mat, m);
    };
    const world = (x: number, y: number, z: number) => v3(x, y, z).applyMatrix4(base);
    const nose = -Math.PI / 2;
    part(boxG(), am.hull, v3(0, 0, 0), v3(16, 9, 66));
    part(cylG(0.25, 1, 6), am.hull, v3(0, 0, -45), v3(9.5, 24, 5.6), nose, 0, 0);
    part(boxG(), am.dark, v3(0, -6, 2), v3(7, 4, 54));
    part(boxG(), am.mid, v3(0, 5.2, 4), v3(26, 1.4, 58));
    for (const sx of [-1, 1]) {
      part(boxG(), am.dark, v3(sx * 12.5, -1.5, 8), v3(6, 6.5, 44));
      part(cylG(0.4, 1, 6), am.dark, v3(sx * 12.5, -1.5, -19), v3(3.4, 10, 3.6), nose, 0, 0);
      for (let i = 0; i < 9; i++) part(boxG(), am.green, v3(sx * 8.15, 1.2, -27 + i * 6.5), v3(0.3, 0.7, 2.6));
      part(boxG(), am.greenDim, v3(sx * 15.6, -1.5, 8), v3(0.3, 0.6, 38));
      lamps.push(world(sx * 13, 6.2, -24), world(sx * 13, 6.2, 32));
    }
    // The bridge tower, with a strip of green windows.
    part(boxG(), am.hull, v3(9, 11, 20), v3(5, 11, 13));
    part(boxG(), am.green, v3(9, 14.5, 13.4), v3(5.2, 1, 0.3));
    part(boxG(), am.dark, v3(9, 17, 21), v3(3, 1.5, 8));
    lamps.push(world(9, 22, 22));
    // The hangar mouth at the front, glowing.
    part(boxG(), am.green, v3(0, 0.2, -33.2), v3(11, 3, 0.4));
    part(boxG(), am.dark, v3(0, 2.8, -33.4), v3(13, 1.2, 1));
    // Engines at the back.
    for (const sx of [-6, 0, 6]) {
      part(cylG(1, 1.15, 12), am.dark, v3(sx, -0.5, 35), v3(3.4, 6, 3.4), Math.PI / 2, 0, 0);
      part(cylG(1, 1, 12), am.greenDim, v3(sx, -0.5, 38.1), v3(2.6, 0.3, 2.6), Math.PI / 2, 0, 0);
      engines.push(world(sx, -0.5, 39));
    }
    // Antennas.
    mg.rod(am.mid, world(9, 18, 23), world(9, 28, 24), 0.4 * s);
    mg.rod(am.mid, world(-4, 5.8, 26), world(-4, 13, 27), 0.3 * s);
  }

  // ==== 1087: Alcyone, the brightest sister ============================================
  function brightestSister() {
    const C = v3(-210, 120, -800);
    const R = 150;
    const fwdOthers = sisters(v3(0.6, 0.32, -1), 30, 0.7, 0.6, 'Alcyone');
    blueLight(fwdOthers, 0.6);
    const toStar = C.clone().sub(frame(0.5).p).normalize();
    blueLight(toStar, 4.2, 0x9cc4ff);
    const sys = new THREE.Group();
    // Blue glow and veils behind it.
    sys.add(backGlow(0x2a58ff, R * 6, 0.13, -16), backGlow(0x5a90ff, R * 3, 0.26, -15));
    const vb = new VeilBuilder();
    const col = new THREE.Color();
    for (let i = 0; i < 9; i++) {
      const a = 0.45 + (rnd() - 0.5) * 0.4;
      const along = v3(Math.cos(a), Math.sin(a), (rnd() - 0.5) * 0.6).normalize();
      const across = new THREE.Vector3().crossVectors(toStar, along).normalize();
      const c = along.clone().multiplyScalar((rnd() - 0.4) * R * 3).addScaledVector(across, (rnd() - 0.5) * R * 3);
      vb.sheet(c, along, across, R * (6 + rnd() * 4), R * (2 + rnd() * 2), col.setRGB(0.05, 0.1, 0.32).multiplyScalar(0.6 + rnd() * 0.5), 1.5, rnd(), R * 0.3);
    }
    const veil = vb.build(veilMat(0, 1e9, 0.005, true));
    veil.renderOrder = -14;
    sys.add(veil);
    // The star, squashed by its spin, tipped so its disc is seen at an angle.
    const body = new THREE.Group();
    body.rotation.set(0.62, 0, -0.3);
    sys.add(body);
    const mat = backMat(new THREE.ShaderMaterial({
      uniforms: { map: { value: churnTexture() }, time: { value: 0 } },
      vertexShader: ALC_VERT,
      fragmentShader: ALC_FRAG,
      toneMapped: false,
    }));
    const ball = new THREE.Mesh(cg('ball64', () => new THREE.SphereGeometry(1, 64, 40)), mat);
    ball.scale.set(R, R * 0.76, R);
    ball.renderOrder = -10;
    body.add(ball);
    // The disc round its equator, in two halves: the far half behind the star, the near half in front.
    body.updateMatrixWorld();
    const camLocal = frame(0.45).p.sub(C).applyQuaternion(body.quaternion.clone().invert());
    const th0 = Math.atan2(-camLocal.z, camLocal.x);
    const discMat = backMat(new THREE.ShaderMaterial({
      uniforms: { map: { value: churnTexture() }, time: { value: 0 }, inner: { value: R * 1.12 }, outer: { value: R * 2.9 }, gain: { value: 1.35 } },
      vertexShader: DISC_VERT,
      fragmentShader: DISC_FRAG,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      toneMapped: false,
    }));
    for (const [startA, order] of [[th0 + Math.PI / 2, -11], [th0 - Math.PI / 2, -8]] as [number, number][]) {
      const g = new THREE.RingGeometry(R * 1.12, R * 2.9, 72, 6, startA, Math.PI).rotateX(-Math.PI / 2);
      const half = new THREE.Mesh(g, discMat);
      half.renderOrder = order;
      body.add(half);
    }
    // Its glare: a hot white core glow and huge slow-turning spikes.
    const glare = backGlow(0x8fb4ff, R * 2.2, 0.16, -7);
    const spikes = spikeSprite(0xc4dcff, 1.6, R * 9, -7);
    sys.add(glare, spikes);
    backdrop(sys, C, 640);
    updaters.push((dt, t) => {
      mat.uniforms.time.value = t;
      discMat.uniforms.time.value = t;
      ball.rotateY(dt * 0.18);
      spikes.material.rotation = 0.1 + t * 0.012;
      spikes.scale.setScalar(R * (8.6 + 0.5 * Math.sin(t * 1.3)));
      glare.scale.setScalar(R * (2.15 + 0.12 * Math.sin(t * 2.1)));
    });
    // Cluster stars glittering round.
    scatter(220, -0.1, 1.5, 60, 600, 0, 3, 18, 0.6, 1.4);
    keepOut.push({ p: C, r: 400 });
  }

  // ==== 1091: the Star Crown ===========================================================
  function starCrown() {
    const fwd = sisters(v3(0, 0.42, -1), 46, 1, 0.9, null);
    blueLight(fwd, 1.4);
    const Cc = v3(BOSS.x, BOSS.y - 10, BOSS.z - 15);
    const R = 92;
    keepOut.push({ p: Cc, r: 210 });
    const mg = new Merger();
    const flat = new THREE.Euler(Math.PI / 2, 0, 0);
    // The ring, lying flat round the place where the boss waits.
    mg.add(torG(0.07, 128), am.dark, Cc, flat, R);
    mg.add(torG(0.012, 128), am.green, Cc.clone().add(v3(0, 4.2, 0)), flat, R * 0.995);
    mg.add(torG(0.018, 128), am.greenDim, Cc, flat, R * 0.925);
    mg.add(torG(0.012, 128), am.greenDim, Cc.clone().add(v3(0, -2, 0)), flat, R * 1.075);
    // Armour plates round it, except at the front where the path comes in.
    for (let k = 0; k < 28; k++) {
      const phi = (k / 28) * Math.PI * 2;
      if (Math.abs(Math.atan2(Math.sin(phi), Math.cos(phi))) < 0.3 * Math.PI) continue;
      const out = v3(Math.sin(phi), 0, Math.cos(phi));
      const rot = new THREE.Euler(0, phi, 0);
      mg.add(boxG(), am.hull, Cc.clone().addScaledVector(out, R * 1.04).add(v3(0, 1, 0)), rot, v3(16, 9, 13));
      mg.add(boxG(), am.green, Cc.clone().addScaledVector(out, R * 1.04 + 6.6).add(v3(0, 1, 0)), rot, v3(9, 1.2, 0.4));
    }
    // Seven spikes, flaring outward, spread round the back so they frame the boss.
    const spikes: { base: THREE.Vector3; tip: THREE.Vector3; dir: THREE.Vector3 }[] = [];
    for (let k = 0; k < 7; k++) {
      const phi = Math.PI * (0.32 + (1.36 * k) / 6);
      const out = v3(Math.sin(phi), 0, Math.cos(phi));
      const base = Cc.clone().addScaledVector(out, R * 1.02);
      const H = 105 + (1 - Math.abs(k - 3) / 3) * 30;
      const dir = out.clone().multiplyScalar(0.33).add(UP).normalize();
      const tip = base.clone().addScaledVector(dir, H);
      spikes.push({ base, tip, dir });
      const q = new THREE.Quaternion().setFromUnitVectors(UP, dir);
      mg.add(cylG(0.08, 1, 4), am.hull, base.clone().addScaledVector(dir, H / 2), q, v3(18, H, 18));
      mg.add(cylG(1, 1, 4), am.dark, base.clone().addScaledVector(dir, H * 0.28), q, v3(14, 7, 14));
      mg.add(boxG(), am.green, base.clone().addScaledVector(dir, H * 0.28 + 3.7), q, v3(19.5, 0.8, 19.5));
      mg.add(cylG(1, 1.3, 6), am.dark, base, null, v3(14, 14, 14));
      // A thin green line up its inner face.
      const inward = out.clone().negate();
      mg.beam(am.greenDim, base.clone().addScaledVector(inward, 6.5).add(v3(0, 8, 0)), tip.clone().addScaledVector(inward, 1.2).addScaledVector(dir, -8), 0.6);
    }
    // Each spike's tip turned to one of the sisters (matched left to right).
    const order = spikes.map((s, i) => ({ i, x: s.tip.x })).sort((a, b) => a.x - b.x).map((a) => a.i);
    const names = SISTERS.map((s) => s.name).sort((a, b) => (sisterLocalX.get(a) ?? 0) - (sisterLocalX.get(b) ?? 0));
    // The jewel the stolen light is gathered into, high over the back of the ring.
    const J = Cc.clone().add(v3(0, 92, -40));
    const beamPos: THREE.BufferGeometry[] = [];
    const beamGeo = cg('beamCyl', () => new THREE.CylinderGeometry(1, 1, 1, 8, 1, true));
    const bm = new THREE.Matrix4();
    const addBeam = (a: THREE.Vector3, b: THREE.Vector3, r: number) => {
      const dir = b.clone().sub(a);
      bm.compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().normalize()), v3(r, dir.length(), r));
      beamPos.push(beamGeo.clone().applyMatrix4(bm));
    };
    const tipGlows: THREE.Vector3[] = [];
    order.forEach((si, k) => {
      const s = spikes[si];
      const star = sisterAt.get(names[k])!;
      const toStar = star.clone().sub(s.tip).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(UP, toStar);
      const focus = s.tip.clone().addScaledVector(toStar, 7);
      mg.add(cylG(1, 1, 8), am.dark, s.tip, q, v3(3, 4, 3));
      mg.add(bowlG(), am.mid, s.tip.clone().addScaledVector(toStar, 1.5), q, 11);
      mg.add(torG(0.04, 32), am.green, s.tip.clone().addScaledVector(toStar, 4.8), new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), toStar), 11);
      for (let a = 0; a < 3; a++) {
        const ang = (a / 3) * Math.PI * 2;
        const side = new THREE.Vector3().crossVectors(toStar, a === 0 ? UP : v3(1, 0, 0)).normalize().applyAxisAngle(toStar, ang);
        mg.rod(am.mid, s.tip.clone().addScaledVector(toStar, 4.5).addScaledVector(side, 10), focus, 0.25);
      }
      mg.add(octG(), am.blue, focus, q, v3(1.6, 2.6, 1.6));
      tipGlows.push(focus);
      // Starlight pouring down from the sister into the collector, and on to the jewel.
      addBeam(focus.clone().addScaledVector(toStar, 650), focus, 1.1);
      addBeam(focus, J, 0.7);
    });
    // The jewel: a big blue crystal in a green cradle.
    mg.add(torG(0.06, 48), am.dark, J, flat, 15);
    mg.add(torG(0.02, 48), am.green, J.clone().add(v3(0, 1, 0)), flat, 15.2);
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2;
      mg.rod(am.mid, J.clone().add(v3(Math.cos(a) * 15, 0, Math.sin(a) * 15)), Cc.clone().add(v3(Math.cos(a) * R * 0.5, 2, Math.sin(a) * R * 0.5 - 20)), 1.2);
    }
    mg.build(root);
    const jewel = new THREE.Mesh(octG(), glow(0x9cc8ff, 2.2));
    jewel.position.copy(J);
    jewel.scale.set(11, 19, 11);
    root.add(jewel);
    const jewelGlow = glowSprite(0x6aa0ff, 90, 1.2);
    jewelGlow.position.copy(J);
    root.add(jewelGlow);
    const tips = tipGlows.map((p) => {
      const g = glowSprite(0x8ab8ff, 24, 1.8);
      g.position.copy(p);
      root.add(g);
      return g;
    });
    const beamMat = disposable(new THREE.ShaderMaterial({
      uniforms: { time: { value: 0 }, color: { value: new THREE.Color(0x6aa4ff).multiplyScalar(1.3) } },
      vertexShader: BEAM_VERT,
      fragmentShader: BEAM_FRAG,
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    }));
    const beams = new THREE.Mesh(mergeGeometries(beamPos)!, beamMat);
    for (const b of beamPos) b.dispose();
    beams.renderOrder = 2;
    beams.frustumCulled = false;
    root.add(beams);
    updaters.push((dt, t) => {
      beamMat.uniforms.time.value = t;
      jewel.rotation.y += dt * 0.6;
      jewelGlow.scale.setScalar(80 + 18 * Math.sin(t * 2.4));
      for (let i = 0; i < tips.length; i++) tips[i].scale.setScalar(20 + 10 * Math.sin(t * 3 - i * 0.9) ** 2);
    });
    // Cluster stars round the approach.
    scatter(160, -0.1, 1.5, 60, 600, 0.3, 3, 16, 0.6, 1.4);
  }

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const sc = new THREE.Vector3();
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
  return {
    group: root,
    smokeSpots: [],
    update(dt: number) {
      time.t += dt;
      const t = time.t;
      starMat.uniforms.time.value = t;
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
      const mp = moteSet.pos;
      for (let i = 0; i < MOTES; i++) {
        const d = motes[i];
        d.z += d.v * dt;
        d.x += Math.sin(t * 0.4 + i) * dt * 0.6;
        if (d.z > camPos.z + 12 || d.z < camPos.z - 200 || Math.abs(d.x - camPos.x) > 60 || Math.abs(d.y - camPos.y) > 50) respawn(d, d.z > camPos.z - 100);
        mp[i * 3] = d.x;
        mp[i * 3 + 1] = d.y;
        mp[i * 3 + 2] = d.z;
      }
      moteSet.geo.attributes.position.needsUpdate = true;
      for (const u of updaters) u(dt, t);
    },
  };
}
