import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { type City, type CityOptions, canvasTex, seeded } from '../city';
import { glow } from '../kit';

/**
 * The Pillars of Creation, in the Eagle Nebula: colossal towers of brown-gold gas and dust
 * rising out of a glowing teal and amber cavity, lit from above and ahead by a cluster of
 * young stars, so their tops and edges glow. The pillars are real lumpy 3D columns, many
 * hundreds of units tall, that fade into the glow of the nebula above and below the path.
 * Nothing solid comes within a tube round the path.
 *
 *  1123 (The Eagle Nebula): the approach. The three famous pillars far ahead in their real
 *                    arrangement (tall on the left, middle, shorter on the right), growing as
 *                    he flies at them; wispy outer clouds of dark dust and glowing gas pass by.
 *  1129 (The Pillars of Creation): among them. The tallest pillar runs alongside on the left,
 *                    the middle one ahead on the right, the shortest one's head below at the
 *                    end; they tower above and below out of sight, and streamers of gas boil off
 *                    their sunlit edges.
 *  1151 (Stars Being Born): up at the finger-like tips. Red-orange newborn stars half buried in
 *                    the tips, lighting the dust round them, with pulsing jets and bow-shock arcs;
 *                    alien snatcher ships with claws and green beams hang over some of them.
 *  1153 (Inside a Pillar): a winding cave of dark brown dust round the path, floating murk,
 *                    dim red glows of hidden stars in the walls, gaps in the roof with shafts of
 *                    teal light breaking in, and a soft light round the ship.
 *  1163 (The Pillar Titan): the summit of the tallest pillar spreads into a rough platform of
 *                    cloud beyond the end of the path, where the boss waits; dark alien pylons
 *                    with green lights ring it, and the bright cavity glows behind.
 */

export const FOG = 0x0f2c3a;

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
/** Where the young stars' light comes from: ahead, up and a little to the right. */
const SUN = v3(0.32, 0.62, -0.72).normalize();

// ---- Noise ----------------------------------------------------------------------------

/** Smooth 3D value noise summed over octaves (about -0.6..0.6). */
function makeNoise(seed: number) {
  const hash = (x: number, y: number, z: number) => {
    let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177) ^ Math.imul(seed, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return ((h & 0xffff) / 0xffff) * 2 - 1;
  };
  const sm = (t: number) => t * t * (3 - 2 * t);
  const noise = (x: number, y: number, z: number) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const zi = Math.floor(z);
    const u = sm(x - xi);
    const v = sm(y - yi);
    const w = sm(z - zi);
    const l = (a: number, b: number, t: number) => a + (b - a) * t;
    return l(
      l(l(hash(xi, yi, zi), hash(xi + 1, yi, zi), u), l(hash(xi, yi + 1, zi), hash(xi + 1, yi + 1, zi), u), v),
      l(l(hash(xi, yi, zi + 1), hash(xi + 1, yi, zi + 1), u), l(hash(xi, yi + 1, zi + 1), hash(xi + 1, yi + 1, zi + 1), u), v),
      w,
    );
  };
  return (x: number, y: number, z: number, oct = 4) => {
    let a = 0.5;
    let f = 1;
    let sum = 0;
    let norm = 0;
    for (let i = 0; i < oct; i++) {
      sum += a * noise(x * f + i * 17.3, y * f, z * f - i * 9.1);
      norm += a;
      a *= 0.5;
      f *= 2.03;
    }
    return sum / norm;
  };
}

// ---- The sky ------------------------------------------------------------------------

/** Where a direction lands on the panorama (matches three's equirectangular wrap). */
function skyXY(d: THREE.Vector3, W: number, H: number): [number, number] {
  const u = Math.atan2(d.z, d.x) / (Math.PI * 2) + 0.5;
  const v = Math.asin(Math.max(-1, Math.min(1, d.y))) / Math.PI + 0.5;
  return [u * W, (1 - v) * H];
}

/** The panorama: the nebula's glowing teal cavity ahead and up, amber haze, deep blue behind, and stars. */
export function sky(): THREE.Texture {
  return ct('sky', () => {
    const W = 2048;
    const H = 1024;
    const rnd = seeded(1123);
    const t = canvasTex(W, H, (g) => {
      const base = g.createLinearGradient(0, 0, 0, H);
      base.addColorStop(0, '#07183a');
      base.addColorStop(0.3, '#0c2f4c');
      base.addColorStop(0.5, '#123f52');
      base.addColorStop(0.62, '#0d2c44');
      base.addColorStop(1, '#030918');
      g.fillStyle = base;
      g.fillRect(0, 0, W, H);
      const gauss = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;
      const blob = (x: number, y: number, r: number, col: string, a: number) => {
        for (const dx of [-W, 0, W]) {
          if (x + dx + r < 0 || x + dx - r > W) continue;
          const grad = g.createRadialGradient(x + dx, y, 0, x + dx, y, r);
          grad.addColorStop(0, `rgba(${col},${a})`);
          grad.addColorStop(0.45, `rgba(${col},${a * 0.45})`);
          grad.addColorStop(1, `rgba(${col},0)`);
          g.fillStyle = grad;
          g.fillRect(x + dx - r, y - r, r * 2, r * 2);
        }
      };
      const [sx, sy] = skyXY(SUN, W, H);
      g.globalCompositeOperation = 'lighter';
      // The cavity: a broad teal glow all round the way ahead, brightest towards the young stars.
      blob(W * 0.27, H * 0.42, 620, '35,105,120', 0.28);
      blob(sx, sy, 520, '50,150,155', 0.22);
      blob(sx, sy, 260, '90,190,185', 0.16);
      blob(sx + 20, sy - 30, 110, '190,240,230', 0.14);
      for (let i = 0; i < 220; i++) {
        const x = W * 0.29 + gauss() * 420;
        const y = H * 0.4 + gauss() * 190;
        const tint = rnd();
        const col = tint < 0.55 ? '50,160,165' : tint < 0.8 ? '70,130,190' : '150,220,200';
        blob(x, y, 40 + rnd() * 120, col, 0.03 + rnd() * 0.045);
      }
      // Fainter blue-green glow everywhere else.
      for (let i = 0; i < 160; i++) {
        blob(rnd() * W, H * 0.2 + rnd() * H * 0.55, 80 + rnd() * 160, rnd() < 0.5 ? '30,80,120' : '30,100,110', 0.035 + rnd() * 0.04);
      }
      // Amber haze, mostly low and to the left of the cavity.
      for (let i = 0; i < 120; i++) {
        const x = W * 0.2 + gauss() * 520;
        const y = H * 0.56 + gauss() * 160;
        blob(x, y, 50 + rnd() * 140, rnd() < 0.6 ? '200,115,45' : '230,160,80', 0.035 + rnd() * 0.05);
      }
      for (let i = 0; i < 50; i++) blob(rnd() * W, H * 0.45 + rnd() * H * 0.25, 60 + rnd() * 120, '170,90,50', 0.03 + rnd() * 0.03);
      // Wisps: chains of little glows drifting up and across.
      for (let k = 0; k < 46; k++) {
        let x = W * 0.05 + rnd() * W * 0.6;
        let y = H * 0.25 + rnd() * H * 0.45;
        const dir = -Math.PI / 2 + (rnd() - 0.5) * 2.2;
        const col = rnd() < 0.5 ? '120,210,200' : '230,170,110';
        for (let i = 0; i < 26; i++) {
          x += Math.cos(dir + Math.sin(i * 0.4 + k) * 0.6) * 9;
          y += Math.sin(dir + Math.sin(i * 0.4 + k) * 0.6) * 9;
          blob(x, y, 8 + rnd() * 14, col, 0.05);
        }
      }
      // Dark dust lanes, low down.
      g.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 260; i++) {
        const x = rnd() * W;
        const y = H * 0.55 + gauss() * 120;
        const r = 30 + rnd() * 90;
        const grad = g.createRadialGradient(x, y, 0, x, y, r);
        grad.addColorStop(0, 'rgba(14,10,14,0.22)');
        grad.addColorStop(1, 'rgba(14,10,14,0)');
        g.fillStyle = grad;
        g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      // Stars: faint ones everywhere, some brighter, a few big ones with six spikes.
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 15000; i++) {
        const b = 70 + rnd() * 150;
        const tint = rnd();
        g.fillStyle = tint < 0.2 ? `rgba(${b},${b * 0.85},${b * 0.65},0.6)` : tint < 0.6 ? `rgba(${b * 0.8},${b * 0.9},${b},0.6)` : `rgba(${b},${b},${b},${0.3 + rnd() * 0.5})`;
        g.fillRect(rnd() * W, rnd() * H, 1, 1);
      }
      for (let i = 0; i < 700; i++) {
        const x = rnd() * W;
        const y = rnd() * H;
        const r = 1.5 + rnd() * 1.6;
        const grad = g.createRadialGradient(x, y, 0, x, y, r * 2);
        const col = rnd() < 0.7 ? '210,230,255' : '255,220,180';
        grad.addColorStop(0, `rgba(${col},0.95)`);
        grad.addColorStop(1, `rgba(${col},0)`);
        g.fillStyle = grad;
        g.fillRect(x - r * 2, y - r * 2, r * 4, r * 4);
      }
      for (let i = 0; i < 46; i++) {
        const near = i < 18;
        const x = near ? sx + gauss() * 160 : rnd() * W;
        const y = near ? sy + gauss() * 90 : H * 0.1 + rnd() * H * 0.8;
        const L = 6 + rnd() * 12;
        g.strokeStyle = 'rgba(220,235,255,0.5)';
        g.lineWidth = 1;
        for (let k = 0; k < 3; k++) {
          const a = (k / 3) * Math.PI + Math.PI / 2;
          g.beginPath();
          g.moveTo(x - Math.cos(a) * L, y - Math.sin(a) * L);
          g.lineTo(x + Math.cos(a) * L, y + Math.sin(a) * L);
          g.stroke();
        }
        const grad = g.createRadialGradient(x, y, 0, x, y, 5);
        grad.addColorStop(0, 'rgba(255,255,255,1)');
        grad.addColorStop(1, 'rgba(180,210,255,0)');
        g.fillStyle = grad;
        g.fillRect(x - 5, y - 5, 10, 10);
      }
    });
    t.mapping = THREE.EquirectangularReflectionMapping;
    t.anisotropy = 1;
    return t;
  });
}

// ---- Pictures -----------------------------------------------------------------------

/** Soft dust for the pillars: blotches, streaks running up towards the light, fine grain. Tiles both ways. */
function dustTexture() {
  return ct('dust', () => {
    const S = 512;
    const t = canvasTex(S, S, (g) => {
      const rnd = seeded(77);
      g.fillStyle = '#7a7a7a';
      g.fillRect(0, 0, S, S);
      const wrapEll = (x: number, y: number, rx: number, ry: number, col: string, a: number) => {
        for (const dx of [-S, 0, S]) {
          for (const dy of [-S, 0, S]) {
            const cx = x + dx;
            const cy = y + dy;
            if (cx + rx < 0 || cx - rx > S || cy + ry < 0 || cy - ry > S) continue;
            g.save();
            g.translate(cx, cy);
            g.scale(1, ry / rx);
            const grad = g.createRadialGradient(0, 0, 0, 0, 0, rx);
            grad.addColorStop(0, `rgba(${col},${a})`);
            grad.addColorStop(1, `rgba(${col},0)`);
            g.fillStyle = grad;
            g.fillRect(-rx, -rx, rx * 2, rx * 2);
            g.restore();
          }
        }
      };
      for (let i = 0; i < 260; i++) wrapEll(rnd() * S, rnd() * S, 20 + rnd() * 70, 20 + rnd() * 70, rnd() < 0.5 ? '20,20,20' : '230,230,230', 0.12 + rnd() * 0.12);
      // Streaks along the height (v runs along the canvas's y).
      for (let i = 0; i < 300; i++) wrapEll(rnd() * S, rnd() * S, 3 + rnd() * 8, 30 + rnd() * 90, rnd() < 0.5 ? '15,15,15' : '255,255,255', 0.1 + rnd() * 0.12);
      for (let i = 0; i < 9000; i++) {
        const b = rnd() < 0.5 ? 0 : 255;
        g.fillStyle = `rgba(${b},${b},${b},${0.04 + rnd() * 0.07})`;
        g.fillRect(rnd() * S, rnd() * S, 2, 2);
      }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.NoColorSpace;
    return t;
  });
}

/** Four soft cloudy puffs in a 2x2 sheet, white on black (read from the red channel). */
function puffTexture() {
  return ct('puff', () => {
    const t = canvasTex(256, 256, (g) => {
    const rnd = seeded(5);
    g.fillStyle = '#000';
    g.fillRect(0, 0, 256, 256);
    for (let cell = 0; cell < 4; cell++) {
      const ox = (cell % 2) * 128 + 64;
      const oy = Math.floor(cell / 2) * 128 + 64;
      g.save();
      g.beginPath();
      g.rect(ox - 64, oy - 64, 128, 128);
      g.clip();
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 26; i++) {
        const a = rnd() * Math.PI * 2;
        const d = rnd() ** 0.8 * 30;
        const x = ox + Math.cos(a) * d;
        const y = oy + Math.sin(a) * d * (0.7 + cell * 0.1);
        const r = 10 + rnd() * 22;
        const grad = g.createRadialGradient(x, y, 0, x, y, r);
        grad.addColorStop(0, `rgba(255,255,255,${0.14 + rnd() * 0.16})`);
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = grad;
        g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      // Fade out well inside the cell.
      g.globalCompositeOperation = 'source-over';
      const mask = g.createRadialGradient(ox, oy, 30, ox, oy, 63);
      mask.addColorStop(0, 'rgba(0,0,0,0)');
      mask.addColorStop(1, 'rgba(0,0,0,1)');
      g.fillStyle = mask;
      g.fillRect(ox - 64, oy - 64, 128, 128);
      g.restore();
    }
    });
    t.colorSpace = THREE.NoColorSpace;
    return t;
  });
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
    g.lineTo(34.5, 29.5);
    g.lineTo(64, 32);
    g.lineTo(34.5, 34.5);
    g.lineTo(32, 64);
    g.lineTo(29.5, 34.5);
    g.lineTo(0, 32);
    g.lineTo(29.5, 29.5);
    g.closePath();
    g.fill();
  }));
}

/** A beam: bright at one end, fading to nothing at the other. */
function fadeTexture() {
  return ct('fade', () => canvasTex(4, 128, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.7, 'rgba(255,255,255,0.5)');
    grad.addColorStop(1, 'rgba(255,255,255,1)');
    g.fillStyle = '#000';
    g.fillRect(0, 0, 4, 128);
    g.fillStyle = grad;
    g.fillRect(0, 0, 4, 128);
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

/** One ring of a lofted shape: its centre, two axes across it and its two radii. */
interface Ring {
  c: THREE.Vector3;
  e1: THREE.Vector3;
  e2: THREE.Vector3;
  r1: number;
  r2: number;
  /** How far along the shape it is (for the texture). */
  v: number;
  /** Extra push along the shape's own axis (lumpy heads). */
  lift?: THREE.Vector3;
}

interface LoftOpts {
  seed: number;
  rad: number;
  /** Strength of the lumps, as a fraction of the radius. */
  lump: number;
  /** Size of the big lumps, in world units. */
  feature: number;
  /** Moves a vertex that came too close to the path (given the ring centre). */
  keep?: (p: THREE.Vector3, c: THREE.Vector3) => void;
  /** Leave out this quad (ring i, around k): holes in a cave's roof. */
  hole?: (i: number, k: number) => boolean;
}

/**
 * Lofts rings into a lumpy tube: noisy displacement (stretched along the height so the dust
 * makes ridges), darker crevices in `aShade`, and normals smoothed across the seam.
 */
function loft(rings: Ring[], o: LoftOpts) {
  const fbm = makeNoise(o.seed);
  const rad = o.rad;
  const nV = rings.length * (rad + 1);
  const pos = new Float32Array(nV * 3);
  const uv = new Float32Array(nV * 2);
  const shade = new Float32Array(nV * 3);
  const P = new THREE.Vector3();
  const off = new THREE.Vector3();
  const f = o.feature;
  const avgR = (rings[0].r1 + rings[Math.floor(rings.length / 2)].r1) / 2;
  const uRep = Math.max(1, Math.round((Math.PI * 2 * avgR) / 70));
  rings.forEach((r, i) => {
    for (let k = 0; k <= rad; k++) {
      const a = (k / rad) * Math.PI * 2;
      off.copy(r.e1).multiplyScalar(Math.cos(a) * r.r1).addScaledVector(r.e2, Math.sin(a) * r.r2);
      P.copy(r.c).add(off);
      const n1 = fbm(P.x / f, P.y / (f * 2.4), P.z / f, 4);
      const n2 = fbm(P.x / (f * 0.3) + 31, P.y / (f * 0.45), P.z / (f * 0.3), 3);
      const disp = o.lump * (1.7 * n1 + 0.55 * n2);
      P.copy(r.c).addScaledVector(off, 1 + disp);
      if (r.lift) P.addScaledVector(r.lift, disp);
      o.keep?.(P, r.c);
      const j = i * (rad + 1) + k;
      pos[j * 3] = P.x;
      pos[j * 3 + 1] = P.y;
      pos[j * 3 + 2] = P.z;
      uv[j * 2] = (k / rad) * uRep;
      uv[j * 2 + 1] = r.v / 70;
      const ao = Math.min(1.15, Math.max(0.3, 0.72 + (disp / Math.max(0.05, o.lump)) * 0.32));
      shade[j * 3] = ao;
      shade[j * 3 + 1] = i / (rings.length - 1);
    }
  });
  const idx: number[] = [];
  for (let i = 0; i + 1 < rings.length; i++) {
    for (let k = 0; k < rad; k++) {
      if (o.hole?.(i, k)) continue;
      const a = i * (rad + 1) + k;
      const b = a + 1;
      const d = a + rad + 1;
      const c = d + 1;
      idx.push(a, b, d, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('aShade', new THREE.BufferAttribute(shade, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  // Smooth the seam where the first and last columns meet.
  const nrm = geo.attributes.normal as THREE.BufferAttribute;
  const n = new THREE.Vector3();
  for (let i = 0; i < rings.length; i++) {
    const a = i * (rad + 1);
    const b = a + rad;
    n.set(nrm.getX(a) + nrm.getX(b), nrm.getY(a) + nrm.getY(b), nrm.getZ(a) + nrm.getZ(b)).normalize();
    nrm.setXYZ(a, n.x, n.y, n.z);
    nrm.setXYZ(b, n.x, n.y, n.z);
  }
  return geo;
}

/** A pillar or finger of dust: a leaning, bending column ending in a rounded, lumpy head. */
interface Column {
  base: THREE.Vector3;
  axis: THREE.Vector3;
  len: number;
  r0: number;
  r1: number;
  /** Across-ratio of the oval section, and how it's turned. */
  sq?: number;
  yaw?: number;
  /** Head radius as a multiple of r1, and how tall the head is (1 = round). */
  head?: number;
  headSq?: number;
  bend?: THREE.Vector3;
  lump?: number;
  knots?: number;
  rad?: number;
  seed: number;
}

/** The axis direction at the top, the head's centre and radius, and the very tip. */
function columnTop(c: Column) {
  const bend = c.bend ?? v3(0, 0, 0);
  const T = c.axis.clone().multiplyScalar(c.len).addScaledVector(bend, 2).normalize();
  const top = c.base.clone().addScaledVector(c.axis, c.len).add(bend);
  const Rh = c.r1 * (c.head ?? 1.15);
  const tip = top.clone().addScaledVector(T, Rh * (c.headSq ?? 1));
  return { T, top, Rh, tip };
}

function columnRings(c: Column): Ring[] {
  const bend = c.bend ?? v3(0, 0, 0);
  const sq = c.sq ?? 1;
  const yaw = c.yaw ?? 0;
  const knots = c.knots ?? 3;
  const { T: T1, top, Rh } = columnTop(c);
  const rad = c.rad ?? 40;
  const step = ((Math.PI * 2 * (c.r0 + c.r1)) / 2 / rad) * 1.2;
  const n = Math.max(6, Math.min(130, Math.round(c.len / step)));
  const ref = Math.abs(c.axis.y) < 0.9 ? UP : v3(1, 0, 0);
  const e1b = new THREE.Vector3().crossVectors(c.axis, ref).normalize();
  const e2b = new THREE.Vector3().crossVectors(c.axis, e1b);
  const e1y = e1b.clone().multiplyScalar(Math.cos(yaw)).addScaledVector(e2b, Math.sin(yaw));
  const rings: Ring[] = [];
  const frameAt = (T: THREE.Vector3) => {
    const e1 = e1y.clone().addScaledVector(T, -e1y.dot(T)).normalize();
    const e2 = new THREE.Vector3().crossVectors(T, e1);
    return { e1, e2 };
  };
  const ph = c.seed * 0.37;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const T = c.axis.clone().multiplyScalar(c.len).addScaledVector(bend, 2 * t).normalize();
    const ctr = c.base.clone().addScaledVector(c.axis, c.len * t).addScaledVector(bend, t * t);
    let r = (c.r0 + (c.r1 - c.r0) * t) * (1 + 0.1 * Math.sin(t * knots * Math.PI * 2 + ph) + 0.05 * Math.sin(t * knots * 5.3 + ph * 2));
    const hb = Math.max(0, (t - 0.82) / 0.18);
    r += (Rh - r) * hb * hb * (3 - 2 * hb);
    const { e1, e2 } = frameAt(T);
    rings.push({ c: ctr, e1, e2, r1: r, r2: r * sq, v: c.len * t });
  }
  const { e1, e2 } = frameAt(T1);
  const H = 9;
  const hs = c.headSq ?? 1;
  for (let j = 1; j <= H; j++) {
    const th = (j / H) * (Math.PI / 2);
    const r = Rh * Math.max(0.03, Math.cos(th));
    rings.push({
      c: top.clone().addScaledVector(T1, Rh * hs * Math.sin(th)),
      e1, e2, r1: r, r2: r * sq,
      v: c.len + Rh * th,
      lift: T1.clone().multiplyScalar(Rh * hs * 0.55 * Math.sin(th)),
    });
  }
  return rings;
}

function columnGeo(c: Column, keep?: LoftOpts['keep']) {
  return loft(columnRings(c), { seed: c.seed, rad: c.rad ?? 40, lump: c.lump ?? 0.2, feature: Math.max(5, Math.min(c.r0, c.r1 * 1.4) * 0.6), keep });
}

/** A lumpy ball of dust, about unit radius (drifting globules and rocks on the summit). */
function lumpGeo(variant: number) {
  return cg(`lump${variant}`, () => {
    const src = new THREE.IcosahedronGeometry(1, 3);
    src.deleteAttribute('normal');
    src.deleteAttribute('uv');
    const geo = mergeVertices(src);
    const pos = geo.attributes.position;
    const fbm = makeNoise(variant * 13 + 3);
    const v = new THREE.Vector3();
    const shade = new Float32Array(pos.count * 3);
    const uv = new Float32Array(pos.count * 2);
    const stretch = v3(1, 1.25 + variant * 0.2, 1);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).normalize();
      const d = fbm(v.x * 1.6, v.y * 1.6, v.z * 1.6, 4) * 0.7;
      v.multiplyScalar(1 + d).multiply(stretch);
      pos.setXYZ(i, v.x, v.y, v.z);
      shade[i * 3] = Math.min(1.15, Math.max(0.35, 0.75 + d * 1.2));
      uv[i * 2] = (v.x + v.z) * 0.4;
      uv[i * 2 + 1] = v.y * 0.4;
    }
    geo.setAttribute('aShade', new THREE.BufferAttribute(shade, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.computeVertexNormals();
    return geo;
  });
}

const boxG = () => cg('box1', () => new THREE.BoxGeometry(1, 1, 1));
const cylG = (rt: number, rb: number, seg = 16) => cg(`cyl${rt},${rb},${seg}`, () => new THREE.CylinderGeometry(rt, rb, 1, seg));
const sphG = (seg = 16) => cg(`sph${seg}`, () => new THREE.SphereGeometry(1, seg, Math.max(8, Math.floor(seg * 0.6))));
const domeG = (seg = 20) => cg(`dome${seg}`, () => new THREE.SphereGeometry(1, seg, 10, 0, Math.PI * 2, 0, Math.PI / 2));
const torG = (tube: number, seg = 48) => cg(`tor${tube},${seg}`, () => new THREE.TorusGeometry(1, tube, 8, seg));
const coneG = (seg = 8) => cg(`cone${seg}`, () => new THREE.ConeGeometry(1, 1, seg));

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
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    g.morphAttributes = {};
    g.clearGroups();
    g.applyMatrix4(this.m4);
    let list = this.groups.get(mat);
    if (!list) {
      list = [];
      this.groups.set(mat, list);
    }
    list.push(g);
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
      mm.castShadow = false;
      mm.receiveShadow = false;
      parent.add(mm);
    }
    this.groups.clear();
  }
}

// ---- Shaders ------------------------------------------------------------------------

/** The dust of the pillars. */
const PILLAR_VERT = `
  attribute vec3 aShade;
  varying vec3 vW;
  varying vec3 vN;
  varying vec3 vShade;
  varying vec2 vUv;
  varying float vLy;
  void main() {
    vec4 lp = vec4(position, 1.0);
    vec3 n = normal;
    #ifdef USE_INSTANCING
      lp = instanceMatrix * lp;
      n = mat3(instanceMatrix) * n;
    #endif
    vLy = lp.y;
    vec4 w = modelMatrix * lp;
    vW = w.xyz;
    vN = normalize(mat3(modelMatrix) * n);
    vShade = aShade;
    vUv = uv;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

/**
 * Dusty brown-gold, lit from the young stars (wrapped soft light), glowing rims on the sunlit
 * edges, a cool teal edge on the shadowed side, the glow of nearby stars, a soft light round
 * the camera, and haze that fades into the sky itself (so far parts melt into the nebula).
 */
const PILLAR_FRAG = `
  uniform sampler2D map;
  uniform sampler2D skyMap;
  uniform vec3 sunDir;
  uniform vec3 cShadow;
  uniform vec3 cMid;
  uniform vec3 cLit;
  uniform vec3 cRim;
  uniform vec3 cBack;
  uniform vec3 hazeColor;
  uniform float hazeSolid;
  uniform float hazeNear;
  uniform float hazeFar;
  uniform float hazeMax;
  uniform float distScale;
  uniform float floorY;
  uniform float floorFade;
  uniform vec4 glowPos[8];
  uniform vec3 glowCol[8];
  uniform vec3 lampCol;
  uniform float lampR;
  varying vec3 vW;
  varying vec3 vN;
  varying vec3 vShade;
  varying vec2 vUv;
  varying float vLy;
  void main() {
    vec3 N = normalize(vN);
    if (!gl_FrontFacing) N = -N;
    vec3 toCam = cameraPosition - vW;
    float dist = length(toCam);
    vec3 V = toCam / dist;
    // Faces looking straight up or down take the dust from above (no pinched seams on the heads).
    vec2 uvp = vW.xz / 70.0;
    float topK = smoothstep(0.6, 0.85, abs(N.y));
    float t1 = mix(texture2D(map, vUv).r, texture2D(map, uvp).r, topK);
    float t2 = texture2D(map, vUv * 0.31 + vec2(0.37, 0.11)).r;
    float t3 = mix(texture2D(map, vUv * 3.7 + vec2(0.71, 0.29)).r, texture2D(map, uvp * 3.7).r, topK);
    float tex = t1 * 0.5 + t2 * 0.35 + t3 * 0.3 - 0.08;
    float d = dot(N, sunDir);
    float ao = vShade.r;
    float lit = smoothstep(-0.2, 0.9, d);
    vec3 c = mix(cShadow, cMid, smoothstep(-0.7, 0.35, d) * ao);
    c = mix(c, cLit, lit * lit * ao);
    c *= 0.25 + 1.5 * tex * tex + 0.3 * tex;
    float fres = pow(1.0 - max(dot(N, V), 0.0), 2.4);
    c += cRim * fres * smoothstep(-0.1, 0.6, d) * (0.3 + tex * 1.2) * ao;
    // A silver lining where he looks towards the young stars past an edge.
    c += cRim * pow(max(dot(-V, sunDir), 0.0), 4.0) * pow(fres, 1.3) * smoothstep(-0.5, 0.2, d) * (0.4 + tex) * 1.2;
    c += cBack * fres * (1.0 - lit) * (0.6 + tex * 0.6);
    // Soft teal fill from the glowing nebula all round, so shadowed sides aren't flat black.
    c += cBack * (0.1 + 0.08 * N.y) * (1.0 - lit) * (0.4 + tex) * ao;
    for (int i = 0; i < 8; i++) {
      vec3 dv = glowPos[i].xyz - vW;
      float k = glowPos[i].w;
      float dd = dot(dv, dv) + 0.001;
      float g = k * k / (dd + k * k * 0.3);
      c += glowCol[i] * (g * g * 0.25) * (0.3 + 0.7 * max(dot(N, dv * inversesqrt(dd)), 0.0)) * (0.4 + tex);
    }
    c += cMid * lampCol * (0.35 + 0.65 * max(dot(N, V), 0.0)) * (0.5 + tex) / (1.0 + dist * dist / (lampR * lampR));
    gl_FragColor = vec4(c, 1.0);
    #include <tonemapping_fragment>
    float h = smoothstep(hazeNear, hazeFar, dist * distScale);
    h = h * h * (2.0 - h) * hazeMax;
    h = max(h, smoothstep(floorY + floorFade, floorY, vLy));
    vec3 dir = -V;
    vec2 suv = vec2(atan(dir.z, dir.x) * 0.1591549 + 0.5, asin(clamp(dir.y, -1.0, 1.0)) * 0.3183099 + 0.5);
    vec3 skyC = textureLod(skyMap, suv, 3.0).rgb;
    gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(skyC, hazeColor, hazeSolid), h);
    #include <colorspace_fragment>
  }`;

/**
 * Camera-facing puffs of gas, one draw for many. Each one either bobs gently, flows along
 * a path and fades (gas boiling off), or twinkles (star glows). Fades close to the camera and far away.
 */
const PUFF_VERT = `
  attribute vec4 aPos;
  attribute vec4 aCol;
  attribute vec4 aMove;
  attribute float aPhase;
  uniform float time;
  uniform vec4 fade;
  varying vec2 vUv;
  varying vec4 vCol;
  void main() {
    vec3 c = aPos.xyz;
    float s = aPos.w * length(modelMatrix[0].xyz);
    float a = aCol.a;
    if (aMove.w > 0.0) {
      float f = fract(time * aMove.w + aPhase);
      c += aMove.xyz * f;
      s *= 0.55 + f * 0.9;
      a *= sin(3.14159 * f);
    } else if (aMove.w < 0.0) {
      float tw = 0.5 + 0.5 * sin(time * -aMove.w + aPhase * 6.2832);
      float tw2 = 0.5 + 0.5 * sin(time * -aMove.w * 2.7 + aPhase * 17.0);
      s *= 0.82 + 0.3 * tw;
      a *= 0.55 + 0.3 * tw + 0.15 * tw2;
    } else {
      c += aMove.xyz * sin(time * 0.22 + aPhase * 6.2832);
    }
    vec4 mv = modelViewMatrix * vec4(c, 1.0);
    float d = -mv.z;
    a *= smoothstep(fade.x, fade.y, d) * (1.0 - smoothstep(fade.z, fade.w, d));
    float ang = aPhase * 6.2832 + time * 0.04 * (fract(aPhase * 7.0) - 0.5);
    vec2 q0 = vec2(position.x * (1.0 + fract(aPhase * 5.0) * 0.9), position.y);
    vec2 p = vec2(cos(ang) * q0.x - sin(ang) * q0.y, sin(ang) * q0.x + cos(ang) * q0.y);
    mv.xy += p * s;
    float cell = floor(fract(aPhase * 13.0) * 4.0);
    vUv = (uv + vec2(mod(cell, 2.0), floor(cell / 2.0))) * 0.5;
    vCol = vec4(aCol.rgb, a);
    gl_Position = projectionMatrix * mv;
  }`;
const PUFF_FRAG = `
  uniform sampler2D map;
  varying vec2 vUv;
  varying vec4 vCol;
  void main() {
    float t = texture2D(map, vUv).r;
    gl_FragColor = vec4(vCol.rgb, vCol.a * t);
    #include <colorspace_fragment>
  }`;
/** The same, for single soft round glows (stars): a smooth dot instead of a cloud. */
const GLOW_FRAG = `
  varying vec2 vUv;
  varying vec4 vCol;
  void main() {
    vec2 q = fract(vUv * 2.0) - 0.5;
    float r = length(q) * 2.0;
    float t = exp(-r * r * 5.0) * (1.0 - smoothstep(0.8, 1.0, r)) + 0.6 * exp(-r * r * 60.0);
    gl_FragColor = vec4(vCol.rgb, vCol.a * t);
    #include <colorspace_fragment>
  }`;

/** Jets and shafts of light: soft-edged beams with bright knots running outwards. */
const JET_VERT = `
  attribute float aPhase;
  varying float vV;
  varying float vPh;
  varying vec3 vN;
  varying vec3 vView;
  void main() {
    vV = uv.y;
    vPh = aPhase;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vN = normalize(mat3(modelMatrix) * normal);
    vView = cameraPosition - w.xyz;
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;
const JET_FRAG = `
  uniform float time;
  uniform vec3 color;
  uniform float knot;
  varying float vV;
  varying float vPh;
  varying vec3 vN;
  varying vec3 vView;
  void main() {
    float core = pow(abs(dot(normalize(vN), normalize(vView))), 2.0);
    float knots = mix(1.0, 0.35 + 0.65 * pow(0.5 + 0.5 * sin(vV * 22.0 - time * 5.0 + vPh * 6.2832), 3.0), knot);
    float pulse = 0.75 + 0.25 * sin(time * 1.7 + vPh * 12.0);
    float a = smoothstep(0.0, 0.08, vV) * pow(1.0 - vV, 1.3);
    gl_FragColor = vec4(color * core * knots * pulse * a, 1.0);
    #include <colorspace_fragment>
  }`;

/** Puffs, collected and then built into one mesh. */
class Puffs {
  private p: number[] = [];
  private c: number[] = [];
  private m: number[] = [];
  private ph: number[] = [];
  get count() {
    return this.ph.length;
  }
  /** `speed` > 0: flows along `move` and fades; < 0: twinkles; 0: bobs along `move`. */
  add(at: THREE.Vector3, size: number, color: THREE.Color, alpha: number, phase: number, move: THREE.Vector3 | null = null, speed = 0) {
    this.p.push(at.x, at.y, at.z, size);
    this.c.push(color.r, color.g, color.b, alpha);
    this.m.push(move?.x ?? 0, move?.y ?? 0, move?.z ?? 0, speed);
    this.ph.push(phase);
  }
  build(parent: THREE.Object3D, mat: THREE.Material, order: number) {
    if (!this.count) return null;
    const base = cg('quad', () => new THREE.PlaneGeometry(1, 1));
    const g = new THREE.InstancedBufferGeometry();
    g.index = base.index;
    g.setAttribute('position', base.attributes.position);
    g.setAttribute('uv', base.attributes.uv);
    g.setAttribute('aPos', new THREE.InstancedBufferAttribute(new Float32Array(this.p), 4));
    g.setAttribute('aCol', new THREE.InstancedBufferAttribute(new Float32Array(this.c), 4));
    g.setAttribute('aMove', new THREE.InstancedBufferAttribute(new Float32Array(this.m), 4));
    g.setAttribute('aPhase', new THREE.InstancedBufferAttribute(new Float32Array(this.ph), 1));
    g.instanceCount = this.count;
    const mesh = new THREE.Mesh(g, mat);
    mesh.frustumCulled = false;
    mesh.renderOrder = order;
    parent.add(mesh);
    return mesh;
  }
}

interface Look {
  shadow: number;
  mid: number;
  lit: number;
  rim: number;
  rimK: number;
  back: number;
  backK: number;
  haze?: number;
  hazeSolid?: number;
  hazeNear: number;
  hazeFar: number;
  hazeMax?: number;
  floorY?: number;
  floorFade?: number;
  lamp?: number;
  lampK?: number;
  lampR?: number;
}

interface AlienMats {
  hull: THREE.Material;
  dark: THREE.Material;
  mid: THREE.Material;
  green: THREE.MeshBasicMaterial;
  greenDim: THREE.MeshBasicMaterial;
  glass: THREE.Material;
}

// ---- The scene ----------------------------------------------------------------------

type Kind = 'eagle' | 'towers' | 'tips' | 'inside' | 'top';
const KINDS: Record<number, Kind> = { 1123: 'eagle', 1129: 'towers', 1151: 'tips', 1153: 'inside', 1163: 'top' };

export function build(path: THREE.Curve<THREE.Vector3>, opts: CityOptions): City {
  const rnd = seeded(opts.seed);
  const kind: Kind = KINDS[opts.seed] ?? 'eagle';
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
  for (let i = 0; i <= 240; i++) clearPts.push(frame(-70 / len + (i / 240) * (1 + 80 / len)).p);
  let minY = Infinity;
  let maxY = -Infinity;
  for (const c of clearPts) {
    minY = Math.min(minY, c.y);
    maxY = Math.max(maxY, c.y);
  }
  const nearest = (p: THREE.Vector3) => {
    let best = Infinity;
    let bi = 0;
    for (let i = 0; i < clearPts.length; i++) {
      const d = clearPts[i].distanceToSquared(p);
      if (d < best) {
        best = d;
        bi = i;
      }
    }
    return { d: Math.sqrt(best), p: clearPts[bi] };
  };
  const pathDist = (p: THREE.Vector3) => (p.y < minY - 200 || p.y > maxY + 200 ? 200 : nearest(p).d);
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

  /** Solid dust keeps this far from the path. */
  const CLEAR = 26;
  const tmpA = new THREE.Vector3();
  const keep = (p: THREE.Vector3, c: THREE.Vector3) => {
    if (kind === 'top') {
      const r = Math.hypot(p.x - BOSS.x, p.z - BOSS.z);
      if (r < 60) p.y = Math.min(p.y, BOSS.y - 1.5 + Math.max(0, r - 22) * 0.5);
    }
    if (p.y < minY - CLEAR || p.y > maxY + CLEAR) return;
    const n0 = nearest(p);
    if (n0.d >= CLEAR) return;
    const below = n0.p.y - p.y;
    if (below > 0.6 * n0.d) {
      // Under the path (a summit or a head): sink it straight down into a smooth trough.
      const h2 = (p.x - n0.p.x) ** 2 + (p.z - n0.p.z) ** 2;
      p.y = n0.p.y - Math.sqrt(Math.max(0, CLEAR * CLEAR - h2));
    } else if (nearest(c).d > CLEAR + 2) {
      // Pull it back towards the middle of its ring until it's clear.
      let lo = 0;
      let hi = 1;
      for (let i = 0; i < 8; i++) {
        const mid = (lo + hi) / 2;
        tmpA.copy(c).lerp(p, mid);
        if (nearest(tmpA).d >= CLEAR) lo = mid;
        else hi = mid;
      }
      p.copy(c).lerp(p, lo);
    } else {
      p.sub(n0.p).setLength(CLEAR).add(n0.p);
    }
  };

  const TIME = { value: 0 };
  const updaters: ((dt: number, t: number) => void)[] = [];
  const camPos = start.clone();

  // ---- Materials ----
  const pillarMat = (look: Look, instanced = false) => {
    const m = disposable(new THREE.ShaderMaterial({
      uniforms: {
        map: { value: dustTexture() },
        skyMap: { value: sky() },
        sunDir: { value: SUN },
        cShadow: { value: new THREE.Color(look.shadow) },
        cMid: { value: new THREE.Color(look.mid) },
        cLit: { value: new THREE.Color(look.lit) },
        cRim: { value: new THREE.Color(look.rim).multiplyScalar(look.rimK) },
        cBack: { value: new THREE.Color(look.back).multiplyScalar(look.backK) },
        hazeColor: { value: new THREE.Color(look.haze ?? 0) },
        hazeSolid: { value: look.hazeSolid ?? 0 },
        hazeNear: { value: look.hazeNear },
        hazeFar: { value: look.hazeFar },
        hazeMax: { value: look.hazeMax ?? 1 },
        distScale: { value: 1 },
        floorY: { value: look.floorY ?? -1e5 },
        floorFade: { value: look.floorFade ?? 1 },
        glowPos: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, -1e5, 0, 0)) },
        glowCol: { value: Array.from({ length: 8 }, () => new THREE.Color(0)) },
        lampCol: { value: new THREE.Color(look.lamp ?? 0).multiplyScalar(look.lampK ?? 1) },
        lampR: { value: look.lampR ?? 60 },
      },
      vertexShader: PILLAR_VERT,
      fragmentShader: PILLAR_FRAG,
    }));
    m.userData.instanced = instanced;
    return m;
  };
  const OUTSIDE: Look = {
    shadow: 0x170a06, mid: 0x4a2816, lit: 0xc4844a, rim: 0xffd49a, rimK: 2.2, back: 0x2a8a96, backK: 0.6,
    hazeNear: 160, hazeFar: 840,
  };
  const look: Look = kind === 'inside'
    ? { shadow: 0x0c0604, mid: 0x3c2416, lit: 0x6a4428, rim: 0xff9a5a, rimK: 0.25, back: 0x5a2a18, backK: 0.25, haze: 0x0d0705, hazeSolid: 1, hazeNear: 50, hazeFar: 520, hazeMax: 1, lamp: 0xffa060, lampK: 2.2, lampR: 75 }
    : OUTSIDE;
  const pMat = pillarMat(look);
  const lumpMat = pillarMat(look, true);

  const puffMat = (frag: string, additive: boolean, fade: [number, number, number, number]) => disposable(new THREE.ShaderMaterial({
    uniforms: { time: TIME, map: { value: puffTexture() }, fade: { value: new THREE.Vector4(...fade) } },
    vertexShader: PUFF_VERT,
    fragmentShader: frag,
    transparent: true,
    depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    toneMapped: false,
  }));
  /** Glowing gas (added light), dark dust (laid over), and star glows. */
  const glowP = new Puffs();
  const darkP = new Puffs();
  const starP = new Puffs();
  const col = (hex: number, k = 1) => new THREE.Color(hex).multiplyScalar(k);

  const am: AlienMats = {
    hull: disposable(new THREE.MeshStandardMaterial({ color: 0x8a80b0, map: hullTexture(), metalness: 0.75, roughness: 0.42, emissive: 0x0e0a1a })),
    dark: disposable(new THREE.MeshStandardMaterial({ color: 0x2a2440, metalness: 0.8, roughness: 0.4, emissive: 0x07050e })),
    mid: disposable(new THREE.MeshStandardMaterial({ color: 0x4a4268, metalness: 0.7, roughness: 0.45, emissive: 0x0a0814 })),
    green: glow(GREEN, 2.6),
    greenDim: glow(0x3dff6a, 1.5),
    glass: disposable(new THREE.MeshStandardMaterial({ color: 0x1a6a3a, emissive: 0x2aff6a, emissiveIntensity: 0.55, metalness: 0.3, roughness: 0.15 })),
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
  const starPoints = (n: number, size: number, bright: number, around: THREE.Vector3 | null, spread: number, sparkle: boolean) => {
    const pos = new Float32Array(n * 3);
    const cl = new Float32Array(n * 3);
    const d = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      if (around) {
        d.copy(around).add(v3((rnd() + rnd() - 1) * spread, (rnd() + rnd() - 1) * spread * 0.7, (rnd() + rnd() - 1) * spread)).normalize();
      } else {
        const a = rnd() * Math.PI * 2;
        const e = Math.asin(rnd() * 2 - 1);
        d.set(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e));
      }
      pos.set([d.x * 700, d.y * 700, d.z * 700], i * 3);
      const b = bright * (0.55 + rnd() * 0.45);
      const tint = rnd();
      cl.set(tint < 0.15 ? [b, b * 0.82, b * 0.62] : tint < 0.6 ? [b * 0.78, b * 0.88, b] : [b, b, b], i * 3);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    sg.setAttribute('color', new THREE.BufferAttribute(cl, 3));
    const stars = new THREE.Points(sg, disposable(new THREE.PointsMaterial({
      size, sizeAttenuation: false, vertexColors: true, fog: false, depthWrite: false, depthTest: false, toneMapped: false,
      map: sparkle ? sparkleTexture() : null, blending: sparkle ? THREE.AdditiveBlending : THREE.NormalBlending,
    })));
    stars.renderOrder = -20;
    follow(stars);
    root.add(stars);
  };
  if (kind !== 'inside') {
    starPoints(900, 1.5, 1, null, 0, false);
    starPoints(140, 2.6, 1.3, null, 0, false);
    // The young stars that light it all (in the real nebula: the cluster NGC 6611).
    starPoints(28, 13, 1.6, SUN, 0.16, true);
    starPoints(8, 24, 1.8, SUN, 0.1, true);
  }

  /** Keep a far group at its true direction from the camera, but never further than `max` (shrunk to match). */
  const backdrop = (sys: THREE.Object3D, C: THREE.Vector3, max: number, mats: THREE.ShaderMaterial[]) => {
    const rel = new THREE.Vector3();
    const place = () => {
      rel.copy(C).sub(camPos);
      const d = rel.length();
      const k = d > max ? max / d : 1;
      sys.position.copy(camPos).addScaledVector(rel, k);
      sys.scale.setScalar(k);
      for (const m of mats) if (m.uniforms.distScale) m.uniforms.distScale.value = 1 / k;
    };
    place();
    updaters.push(place);
    root.add(sys);
  };

  // ---- The pillars' shapes (columns are collected, then merged into one mesh) ----
  const cols: Column[] = [];
  let colSeed = opts.seed * 10;
  /** With `pin`, `base` gives where the column stands at the path's height (its lean is taken from below that). */
  const column = (c: Omit<Column, 'seed'> & { pin?: boolean }) => {
    const full: Column = { ...c, seed: colSeed++ };
    if (c.pin) {
      const k = (maxY - c.base.y) / c.axis.y;
      full.base = c.base.clone().set(c.base.x - c.axis.x * k, c.base.y, c.base.z - c.axis.z * k);
    }
    cols.push(full);
    return columnTop(full);
  };
  /** A finger from a head: starts inside it and leans out along `dir`. */
  const finger = (from: { top: THREE.Vector3; Rh: number; T: THREE.Vector3 }, dir: THREE.Vector3, length: number, r: number, head = 1.2) => {
    const axis = dir.clone().normalize();
    return column({ base: from.top.clone().addScaledVector(axis, from.Rh * 0.25), axis, len: length, r0: r * 1.25, r1: r, head, lump: 0.2, rad: 22, knots: 1.5 });
  };
  const glowAt: { p: THREE.Vector3; r: number; col: THREE.Color }[] = [];
  /** Spots on the sunlit edges of the pillars, for gas boiling off (taken from the built mesh). */
  const sunlitSpots = (geo: THREE.BufferGeometry, n: number, minD: number, maxD: number) => {
    const pos = geo.attributes.position;
    const nrm = geo.attributes.normal;
    const out: { p: THREE.Vector3; n: THREE.Vector3 }[] = [];
    const N = new THREE.Vector3();
    let tries = 0;
    while (out.length < n && tries++ < n * 60) {
      const i = Math.floor(rnd() * pos.count);
      N.fromBufferAttribute(nrm, i);
      if (N.dot(SUN) < 0.15) continue;
      const p = v3(pos.getX(i), pos.getY(i), pos.getZ(i));
      const d = p.distanceTo(start.clone().lerp(end, 0.5));
      if (d > maxD) continue;
      if (pathDist(p) < minD) continue;
      out.push({ p, n: N.clone() });
    }
    return out;
  };
  /** Soft dusty puffs stuck on the pillars' surfaces, so their edges look like cloud, not rock. */
  const fuzzP = new Puffs();
  const fuzz = (geo: THREE.BufferGeometry, n: number, maxD: number, size: number) => {
    const pos = geo.attributes.position;
    const nrm = geo.attributes.normal;
    const N = new THREE.Vector3();
    const p = new THREE.Vector3();
    const dark = col(0x1c0f08);
    const lit = col(0x8a5630);
    let got = 0;
    let tries = 0;
    while (got < n && tries++ < n * 30) {
      const i = Math.floor(rnd() * pos.count);
      p.fromBufferAttribute(pos, i);
      const d = nearest(p).d;
      if (d < 30 || d > maxD) continue;
      N.fromBufferAttribute(nrm, i);
      // Only on the sides (the tops' vertices crowd together and would pile up).
      if (Math.abs(N.y) > 0.7) continue;
      const k = Math.max(0, Math.min(1, (N.dot(SUN) + 0.3) / 1.2));
      const s0 = size * (0.6 + rnd() * 0.8) * Math.min(1.6, 0.6 + d / 200);
      fuzzP.add(p.clone().addScaledVector(N, s0 * 0.12), s0, dark.clone().lerp(lit, k * k).multiplyScalar(0.8 + rnd() * 0.4), 0.6, rnd(), N.clone().multiplyScalar(s0 * 0.06));
      got++;
    }
  };
  const streamers = (geo: THREE.BufferGeometry, n: number, minD: number, maxD: number, size: number) => {
    for (const s of sunlitSpots(geo, n, minD, maxD)) {
      const dir = s.n.clone().multiplyScalar(0.8).addScaledVector(SUN, 1).normalize();
      const reach = size * (1.6 + rnd() * 1.6);
      const at = s.p.clone().addScaledVector(s.n, size * 0.15);
      const warm = rnd();
      glowP.add(at, size * (0.6 + rnd() * 0.7), col(warm < 0.6 ? 0xffa868 : warm < 0.85 ? 0xff8a70 : 0x9ff0e0, 0.5), 0.55, rnd(), dir.multiplyScalar(reach), 0.03 + rnd() * 0.05);
    }
  };

  // ---- Drifting lumps of dust (globules) ----
  const lumps: { p: THREE.Vector3; s: number; spin: number; axis: THREE.Vector3; q: THREE.Quaternion; bob: THREE.Vector3; w: number; ph: number }[][] = [[], [], []];
  const addLump = (p: THREE.Vector3, s: number, still = false) => {
    lumps[Math.floor(rnd() * 3)].push({
      p, s,
      q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6)),
      axis: v3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(),
      spin: still ? 0 : (0.03 + rnd() * 0.12) / Math.sqrt(1 + s * 0.3),
      bob: still ? v3(0, 0, 0) : v3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(0.6 + rnd()),
      w: 0.1 + rnd() * 0.2,
      ph: rnd() * 6,
    });
  };
  /** Random spots round the path, clear of it by `near` plus their size. */
  const around = (count: number, near: number, spread: number, sizeOf: () => number, flat = 0.7) => {
    const out: { p: THREE.Vector3; s: number }[] = [];
    let tries = 0;
    while (out.length < count && tries++ < count * 25) {
      const u = -40 / len + rnd() * (1 + 100 / len);
      const f = frame(u);
      const s = sizeOf();
      const a = rnd() * Math.PI * 2;
      const r = near + s + rnd() ** 1.3 * spread;
      const p = f.p.clone().addScaledVector(f.n, Math.cos(a) * r).addScaledVector(f.up, Math.sin(a) * r * flat).addScaledVector(f.t, (rnd() - 0.5) * 10);
      if (pathDist(p) < near + s * 0.8) continue;
      if (kind === 'top' && p.distanceTo(BOSS) < 60 + s) continue;
      out.push({ p, s });
    }
    return out;
  };

  // ---- Newborn stars: glow, jets, bow shocks, light on the dust ----
  const jetGeos: THREE.BufferGeometry[] = [];
  const arcGeos: THREE.BufferGeometry[] = [];
  const jetMat = (color: THREE.Color, knot: number) => disposable(new THREE.ShaderMaterial({
    uniforms: { time: TIME, color: { value: color }, knot: { value: knot } },
    vertexShader: JET_VERT,
    fragmentShader: JET_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    toneMapped: false,
  }));
  const beamGeo = (a: THREE.Vector3, dir: THREE.Vector3, length: number, r0: number, r1: number, phase: number) => {
    const g = new THREE.CylinderGeometry(r1, r0, 1, 12, 8, true);
    const m = new THREE.Matrix4().compose(
      a.clone().addScaledVector(dir, length / 2),
      new THREE.Quaternion().setFromUnitVectors(UP, dir),
      v3(1, length, 1),
    );
    g.applyMatrix4(m);
    g.setAttribute('aPhase', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(phase), 1));
    return g;
  };
  const babies: { p: THREE.Vector3; ph: number }[] = [];
  const newborn = (p: THREE.Vector3, size: number, out: THREE.Vector3) => {
    const ph = rnd();
    babies.push({ p, ph });
    starP.add(p, size * 12, col(0xff3010, 1.0), 0.8, ph, null, -(1.2 + rnd()));
    starP.add(p, size * 5, col(0xff6a20, 1.8), 1, ph, null, -(2 + rnd()));
    starP.add(p, size * 2, col(0xfff0d0, 3), 1, ph, null, -(3 + rnd()));
    glowAt.push({ p, r: size * 7, col: col(0xff5a20, 1.0) });
    // Two jets, opposite ways, roughly across the finger; a bow-shock arc at each end.
    const side = new THREE.Vector3().crossVectors(out, v3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5)).normalize();
    const jd = side.multiplyScalar(0.85).addScaledVector(out, 0.5).normalize();
    for (const s of [1, -1]) {
      const d = jd.clone().multiplyScalar(s);
      const L = size * (9 + rnd() * 6);
      jetGeos.push(beamGeo(p, d, L, size * 0.12, size * 0.5, rnd()));
      const tip = p.clone().addScaledVector(d, L);
      const arc = new THREE.TorusGeometry(size * 1.5, size * 0.12, 6, 18, Math.PI * 1.1);
      // The arc's opening faces back down the jet.
      const q = new THREE.Quaternion().setFromUnitVectors(v3(0, 1, 0), d);
      arc.rotateZ(-Math.PI * 0.05);
      arc.applyMatrix4(new THREE.Matrix4().compose(tip, q, v3(1, 1, 1)));
      arcGeos.push(arc);
      glowP.add(tip, size * 4, col(0xff8a50, 0.8), 0.5, rnd(), null, -(1 + rnd()));
    }
  };

  // ---- Per-mission set pieces ----
  let farCols: Column[] = [];
  if (kind === 'eagle') eagle();
  if (kind === 'towers') towers();
  if (kind === 'tips') tips();
  if (kind === 'inside') inside();
  if (kind === 'top') summit();

  // Build the near pillars: one mesh, cached by mission (the path is the same each time).
  if (cols.length) {
    const geo = cg(`pillars${opts.seed}`, () => mergeGeometries(cols.map((c) => columnGeo(c, keep)))!);
    const mesh = new THREE.Mesh(geo, pMat);
    mesh.frustumCulled = false;
    root.add(mesh);
    if (kind === 'towers') streamers(geo, 260, 34, 700, 26);
    if (kind === 'tips') streamers(geo, 120, 30, 500, 14);
    if (kind === 'top') streamers(geo, 120, 30, 600, 20);
    if (kind === 'eagle') streamers(geo, 40, 30, 500, 14);
    if (kind !== 'inside') fuzz(geo, kind === 'eagle' ? 120 : 340, 360, kind === 'tips' ? 18 : 30);
  }
  // Light from the newborn (or hidden) stars on the dust: the eight nearest the camera.
  const gp = pMat.uniforms.glowPos.value as THREE.Vector4[];
  const gc = pMat.uniforms.glowCol.value as THREE.Color[];
  lumpMat.uniforms.glowPos.value = gp;
  lumpMat.uniforms.glowCol.value = gc;
  const glowSel = new Int32Array(8).fill(-1);
  const glowUsed = new Uint8Array(glowAt.length);
  const pickGlows = () => {
    glowUsed.fill(0);
    for (let s = 0; s < 8; s++) {
      let best = -1;
      let bd = Infinity;
      for (let i = 0; i < glowAt.length; i++) {
        if (glowUsed[i]) continue;
        const d = glowAt[i].p.distanceToSquared(camPos);
        if (d < bd) {
          bd = d;
          best = i;
        }
      }
      glowSel[s] = best;
      if (best >= 0) {
        glowUsed[best] = 1;
        const g = glowAt[best];
        gp[s].set(g.p.x, g.p.y, g.p.z, g.r);
      } else {
        gp[s].set(0, -1e5, 0, 0);
        gc[s].setRGB(0, 0, 0);
      }
    }
  };
  pickGlows();
  let pickIn = 0;

  if (jetGeos.length) {
    const jets = new THREE.Mesh(cg(`jets${opts.seed}`, () => mergeGeometries(jetGeos)!), jetMat(col(0xffb080, 1.6), 1));
    jets.renderOrder = 4;
    jets.frustumCulled = false;
    root.add(jets);
    const arcMat = disposable(new THREE.MeshBasicMaterial({ color: col(0xff9a60, 1.2), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, opacity: 0.8 }));
    const arcs = new THREE.Mesh(cg(`arcs${opts.seed}`, () => mergeGeometries(arcGeos)!), arcMat);
    arcs.renderOrder = 4;
    root.add(arcs);
    const arcCol = col(0xff9a60);
    updaters.push((_dt, t) => {
      arcMat.color.copy(arcCol).multiplyScalar(0.9 + 0.45 * Math.sin(t * 1.3));
    });
  }

  // ---- Drifting lumps, built ----
  const lumpMeshes: { im: THREE.InstancedMesh; items: (typeof lumps)[number] }[] = [];
  lumps.forEach((items, v) => {
    if (!items.length) return;
    const im = new THREE.InstancedMesh(lumpGeo(v), lumpMat, items.length);
    im.castShadow = false;
    im.receiveShadow = false;
    im.frustumCulled = false;
    root.add(im);
    lumpMeshes.push({ im, items });
  });

  // ---- Gas and dust round the path ----
  if (kind !== 'inside') {
    for (const { p, s } of around(kind === 'eagle' ? 70 : 40, 18, 160, () => 14 + rnd() * 30)) {
      const tint = rnd();
      glowP.add(p, s * 2.6, col(tint < 0.5 ? 0x3ab0b0 : tint < 0.8 ? 0xd08a48 : 0x6a8ad0, 0.35), 0.16, rnd(), v3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(6));
    }
    for (const { p, s } of around(kind === 'eagle' ? 70 : 36, 34, 220, () => 20 + rnd() * 40)) {
      darkP.add(p, s * 2.6, col(rnd() < 0.5 ? 0x1a100c : 0x2a1a12), 0.3, rnd(), v3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(5));
    }
  }

  darkP.build(root, puffMat(PUFF_FRAG, false, [10, 40, 620, 860]), 2);
  fuzzP.build(root, puffMat(PUFF_FRAG, false, [12, 40, 260, 520]), 1);
  glowP.build(root, puffMat(PUFF_FRAG, true, [8, 30, 640, 880]), 3);
  starP.build(root, puffMat(GLOW_FRAG, true, [2, 8, 700, 890]), 5);

  // ---- Dust streaking past (kept round the camera, flowing backwards) ----
  const dustTint: [number, number, number][] = kind === 'inside' ? [[0.9, 0.45, 0.25], [0.7, 0.4, 0.3]] : [[1.2, 0.85, 0.55], [0.6, 1.1, 1.1]];
  const DUST = kind === 'inside' ? 380 : 260;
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
    const d = { x: 0, y: 0, z: 0, len: 1.5 + rnd() * 4, v: 18 + rnd() * 22 };
    respawn(d, false);
    dust.push(d);
    const b = 0.3 + rnd() * 0.6;
    const tint = dustTint[rnd() < 0.3 ? 1 : 0];
    dustCol.set([b * tint[0], b * tint[1], b * tint[2]], i * 6);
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
  const MOTES = kind === 'inside' ? 320 : 180;
  const motePos = new Float32Array(MOTES * 3);
  const motes: Mote[] = [];
  for (let i = 0; i < MOTES; i++) {
    const d = { x: 0, y: 0, z: 0, len: 0, v: 4 + rnd() * 8 };
    respawn(d, false);
    motes.push(d);
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  const motePoints = new THREE.Points(moteGeo, disposable(new THREE.PointsMaterial({
    map: sparkleTexture(), color: new THREE.Color().setRGB(dustTint[1][0], dustTint[1][1], dustTint[1][2]).multiplyScalar(1.1), size: 0.3, transparent: true, opacity: 0.6,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  })));
  motePoints.frustumCulled = false;
  root.add(motePoints);

  // ==== 1123: the approach =============================================================
  function eagle() {
    // The three pillars, far ahead: built round C, and kept within the camera's reach.
    const C = v3(0, 0, -1050);
    const g = new THREE.Group();
    const local = (x: number, y: number, z: number) => v3(x, y, z);
    // Left: the tallest, leaning a little right, its head bulging with fingers up and right.
    const L1 = column({ base: local(-360, -500, 20), axis: v3(0.07, 1, 0.02).normalize(), len: 900, r0: 135, r1: 72, sq: 0.8, head: 1.35, bend: v3(40, 0, 0), lump: 0.22, rad: 44, knots: 2.5 });
    finger(L1, v3(0.55, 1, 0.1), 95, 26);
    finger(L1, v3(-0.3, 1, 0.2), 55, 20);
    finger(L1, v3(0.9, 0.5, 0.3), 70, 17);
    // Middle: shorter and thinner.
    const L2 = column({ base: local(30, -500, -60), axis: v3(0.04, 1, -0.02).normalize(), len: 640, r0: 105, r1: 52, sq: 0.85, head: 1.3, bend: v3(-25, 0, 0), lump: 0.24, rad: 40, knots: 2 });
    finger(L2, v3(0.2, 1, 0), 50, 18);
    finger(L2, v3(-0.7, 0.8, 0.2), 45, 14);
    // Right: the shortest and stoutest, its top bending to the left.
    const L3 = column({ base: local(340, -500, 10), axis: v3(-0.06, 1, 0).normalize(), len: 440, r0: 120, r1: 70, sq: 0.85, head: 1.4, bend: v3(-60, 0, 0), lump: 0.25, rad: 40, knots: 1.6 });
    finger(L3, v3(-1, 0.6, 0.1), 80, 24);
    finger(L3, v3(0.3, 1, 0), 40, 18);
    // Smaller knots and spires round their feet.
    column({ base: local(-150, -500, 80), axis: v3(0.2, 1, 0).normalize(), len: 260, r0: 60, r1: 30, head: 1.3, lump: 0.25, rad: 28 });
    column({ base: local(560, -500, -120), axis: v3(-0.15, 1, 0).normalize(), len: 260, r0: 70, r1: 34, head: 1.3, lump: 0.25, rad: 28 });
    column({ base: local(-620, -500, -80), axis: v3(0.1, 1, 0).normalize(), len: 380, r0: 70, r1: 38, head: 1.25, lump: 0.25, rad: 28 });
    farCols = cols.splice(0);
    const farMat = pillarMat({ ...OUTSIDE, hazeNear: 400, hazeFar: 3600, hazeMax: 0.6, floorY: -420, floorFade: 320, rimK: 3, backK: 0.9, lit: 0xe0a060, mid: 0x6a3a1c, shadow: 0x24120a });
    const mesh = new THREE.Mesh(cg('eagleFar', () => mergeGeometries(farCols.map((c) => columnGeo(c)))!), farMat);
    mesh.frustumCulled = false;
    g.add(mesh);
    // Glowing gas round and behind them, dark dust at their feet.
    const fp = new Puffs();
    const fd = new Puffs();
    for (let i = 0; i < 70; i++) {
      const p = local((rnd() - 0.5) * 1500, -100 + rnd() * 900, -220 - rnd() * 300);
      const tint = rnd();
      fp.add(p, 250 + rnd() * 350, col(tint < 0.55 ? 0x2aa0a8 : tint < 0.8 ? 0x58c8c0 : 0xd08040, 0.4), 0.25, rnd());
    }
    for (let i = 0; i < 40; i++) {
      // Gas boiling off the heads, lit gold.
      const h = [L1, L2, L3][i % 3];
      const p = h.tip.clone().add(v3((rnd() - 0.5) * h.Rh * 2.4, (rnd() - 0.6) * h.Rh * 2, (rnd() - 0.5) * h.Rh));
      fp.add(p, 60 + rnd() * 90, col(0xffb070, 0.5), 0.3, rnd(), SUN.clone().multiplyScalar(80), 0.03 + rnd() * 0.03);
    }
    for (let i = 0; i < 46; i++) {
      fd.add(local((rnd() - 0.5) * 1500, -330 + rnd() * 200, 120 - rnd() * 260), 200 + rnd() * 260, col(0x120a08), 0.65, rnd());
    }
    fp.build(g, puffMat(PUFF_FRAG, true, [0, 1, 4000, 5000]), -3);
    fd.build(g, puffMat(PUFF_FRAG, false, [0, 1, 4000, 5000]), -2);
    backdrop(g, C, 470, [farMat]);

    // Near: big lumpy dark clouds off to the sides, the outer edge of the nebula.
    const sides: [number, number, number, number][] = [[-60, -140, -110, 50], [-230, 150, -120, 45], [-400, -160, -100, 55]];
    for (const [z, side, dy, r] of sides) {
      const b = beside(z, side, dy - 300);
      column({ pin: true, base: b, axis: v3((rnd() - 0.5) * 0.3, 1, (rnd() - 0.5) * 0.3).normalize(), len: 300, r0: r * 1.2, r1: r, head: 1.25, lump: 0.28, rad: 30 });
    }
  }

  // ==== 1129: among the pillars =========================================================
  function towers() {
    // The tallest, on the left all along the first half: an oval tower, rising and falling out of sight.
    column({ pin: true, base: v3(-160, -900, -60), axis: v3(0.04, 1, 0).normalize(), len: 1650, r0: 120, r1: 95, sq: 2.1, yaw: Math.PI / 2, head: 1.2, lump: 0.2, rad: 56, knots: 3.5 });
    // The middle one, ahead on the right.
    const P2 = column({ pin: true, base: v3(150, -900, -360), axis: v3(-0.05, 1, 0.02).normalize(), len: 1250, r0: 110, r1: 80, sq: 1.5, yaw: Math.PI / 2, head: 1.3, lump: 0.22, rad: 48, knots: 3 });
    finger(P2, v3(-0.4, 1, 0.1), 90, 28);
    // The shortest: its head just below the end of the path, on the left.
    const P3 = column({ pin: true, base: v3(-80, -900, -640), axis: v3(0.08, 1, 0).normalize(), len: 760, r0: 120, r1: 80, sq: 1.2, head: 1.35, bend: v3(30, 0, 0), lump: 0.22, rad: 48, knots: 2.5 });
    finger(P3, v3(0.6, 1, 0.3), 70, 24);
    finger(P3, v3(-0.4, 1, -0.2), 55, 20);
    // A wall on the right at the start, and more towers further out for the canyon.
    column({ pin: true, base: v3(188, -900, 90), axis: v3(-0.03, 1, 0).normalize(), len: 1250, r0: 100, r1: 75, sq: 1.6, yaw: Math.PI / 2, head: 1.25, lump: 0.22, rad: 44, knots: 3 });
    column({ pin: true, base: v3(-380, -900, -420), axis: v3(0.05, 1, 0).normalize(), len: 1500, r0: 130, r1: 90, sq: 1.2, head: 1.3, lump: 0.22, rad: 40, knots: 2.5 });
    column({ pin: true, base: v3(420, -900, -120), axis: v3(-0.05, 1, 0).normalize(), len: 1300, r0: 130, r1: 90, head: 1.25, lump: 0.22, rad: 40, knots: 2 });
    column({ pin: true, base: v3(330, -900, -720), axis: v3(-0.1, 1, 0).normalize(), len: 1000, r0: 120, r1: 80, head: 1.3, lump: 0.22, rad: 40, knots: 2 });
    column({ pin: true, base: v3(-330, -900, 200), axis: v3(0.08, 1, 0).normalize(), len: 1300, r0: 120, r1: 85, head: 1.3, lump: 0.22, rad: 40, knots: 2 });
    // Globules: little knots of dust that broke off, drifting.
    // Glowing gas between the towers, and dark dust low down.
    for (let i = 0; i < 70; i++) {
      const p = beside(60 - rnd() * 640, (rnd() - 0.5) * 500, -260 + rnd() * 600);
      if (pathDist(p) < 50) continue;
      glowP.add(p, 70 + rnd() * 90, col(rnd() < 0.6 ? 0x2a9aa0 : 0xc07a40, 0.4), 0.22, rnd(), v3(rnd() - 0.5, 0.5, rnd() - 0.5).multiplyScalar(10));
    }
    for (let i = 0; i < 50; i++) {
      const p = beside(60 - rnd() * 640, (rnd() - 0.5) * 420, -120 - rnd() * 260);
      darkP.add(p, 80 + rnd() * 120, col(0x140c09), 0.55, rnd(), v3(rnd() - 0.5, 0, rnd() - 0.5).multiplyScalar(8));
    }
  }

  // ==== 1151: the tips, where stars are born =============================================
  function tips() {
    const spots: [number, number, number, number][] = [
      [-20, -82, 0, 34], [-85, 90, 62, 40], [-150, -88, 80, 38], [-200, 80, -22, 30], [-262, -80, 38, 32],
      [-318, 92, 24, 36], [-372, -84, -14, 30], [-430, 86, 78, 40], [-488, -92, 52, 36], [-575, 26, -40, 36],
    ];
    const heads: { tip: THREE.Vector3; T: THREE.Vector3; Rh: number; out: number }[] = [];
    spots.forEach(([z, side, y, r]) => {
      const b = beside(z, side, 0);
      b.y = -900;
      const axis = v3(-Math.sign(side) * 0.04 + (rnd() - 0.5) * 0.06, 1, (rnd() - 0.5) * 0.06).normalize();
      const h = column({ pin: true, base: b, axis, len: y + 900 - r * 1.2, r0: r * 2.2, r1: r, sq: 0.8 + rnd() * 0.4, yaw: rnd() * 3, head: 1.08, lump: 0.22, rad: 36, knots: 4 });
      // One to three fingers, leaning away from the path.
      const nf = 1 + Math.floor(rnd() * 3);
      for (let k = 0; k < nf; k++) {
        const d = v3(Math.sign(side) * (0.2 + rnd() * 0.6), 1, (rnd() - 0.5) * 0.9);
        const f = finger(h, d, r * (1.4 + rnd() * 1.2), r * (0.26 + rnd() * 0.1));
        heads.push({ ...f, out: Math.sign(side) });
      }
      heads.push({ ...h, out: Math.sign(side) });
    });
    // Newborn stars, half buried in the tips (the eight nearest the middle of the path light the dust).
    const order = heads.map((h, i) => ({ h, i, k: rnd() })).sort((a, b) => a.k - b.k);
    const chosen = order.slice(0, 12).map((o) => o.h);
    chosen.sort((a, b) => b.tip.z - a.tip.z);
    for (const h of chosen) {
      const p = h.tip.clone().addScaledVector(h.T, h.Rh * 0.22);
      newborn(p, Math.max(2.2, h.Rh * 0.13), h.T);
    }
    // Background: giant pillars further out, heads high.
    for (const [z, side, y] of [[-150, -320, 260], [-380, 340, 180], [-640, -260, 320], [-60, 360, 120]] as [number, number, number][]) {
      const b = beside(z, side, 0);
      b.y = -900;
      const h = column({ pin: true, base: b, axis: v3((rnd() - 0.5) * 0.1, 1, 0).normalize(), len: y + 900, r0: 150, r1: 80, head: 1.3, lump: 0.22, rad: 40, knots: 2 });
      finger(h, v3((rnd() - 0.5) * 1.2, 1, 0), 90, 26);
    }
    // Alien snatchers over three of the stars, claws reaching down.
    const near = babies.filter((b) => pathDist(b.p) > 40 && pathDist(b.p) < 110).slice(0, 3);
    for (const b of near) {
      const f = nearest(b.p);
      const away = b.p.clone().sub(f.p).setY(0).normalize();
      const at = b.p.clone().addScaledVector(away, 14).add(v3(0, 26, 0));
      if (pathDist(at) < 32) at.addScaledVector(away, 32 - pathDist(at));
      snatcher(at, b.p);
    }
    // Glowing gas round the tips.
    for (const h of heads) {
      for (let k = 0; k < 2; k++) {
        const p = h.tip.clone().add(v3((rnd() - 0.5) * 50, (rnd() - 0.3) * 40, (rnd() - 0.5) * 50));
        if (pathDist(p) < 30) continue;
        glowP.add(p, 30 + rnd() * 40, col(rnd() < 0.5 ? 0xff9060 : 0x40b0b0, 0.45), 0.3, rnd(), v3(0, 4, 0));
      }
    }
  }

  /** An alien snatcher ship: a dark saucer with claws reaching for a newborn star, and a green beam. */
  function snatcher(at: THREE.Vector3, target: THREE.Vector3) {
    const ship = new THREE.Group();
    ship.position.copy(at);
    const down = target.clone().sub(at);
    const dist = down.length();
    down.normalize();
    ship.quaternion.setFromUnitVectors(v3(0, -1, 0), down);
    ship.scale.setScalar(1.5);
    root.add(ship);
    const mg = new Merger();
    const O = v3(0, 0, 0);
    mg.add(sphG(24), am.hull, O, null, v3(6, 1.8, 6));
    mg.add(torG(0.12, 40), am.dark, O, new THREE.Euler(Math.PI / 2, 0, 0), 6);
    mg.add(torG(0.04, 40), am.green, v3(0, 0.25, 0), new THREE.Euler(Math.PI / 2, 0, 0), 5.6);
    mg.add(domeG(20), am.glass, v3(0, 1.2, 0), null, v3(2.4, 1.8, 2.4));
    mg.add(cylG(0.8, 1, 16), am.dark, v3(0, -1.8, 0), null, v3(2.4, 1.6, 2.4));
    mg.add(torG(0.1, 24), am.greenDim, v3(0, -2.5, 0), new THREE.Euler(Math.PI / 2, 0, 0), 1.9);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      mg.add(sphG(8), am.green, v3(Math.cos(a) * 5.2, 0.4, Math.sin(a) * 5.2), null, 0.4);
    }
    mg.build(ship);
    const claws = new THREE.Group();
    claws.position.set(0, -2.4, 0);
    ship.add(claws);
    const cm = new Merger();
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const p0 = v3(c * 2, 0, s * 2);
      const p1 = v3(c * 5, -4, s * 5);
      const p2 = v3(c * 3.6, -8.5, s * 3.6);
      const p3 = v3(c * 1.2, -10.5, s * 1.2);
      cm.rod(am.dark, p0, p1, 0.55);
      cm.rod(am.dark, p1, p2, 0.45);
      cm.rod(am.mid, p2, p3, 0.3);
      cm.add(sphG(10), am.mid, p1, null, 0.8);
      cm.add(sphG(10), am.green, p2, null, 0.55);
    }
    cm.build(claws);
    // The tractor beam down to the star.
    const beam = new THREE.Mesh(cylG(1, 0.15, 16), disposable(new THREE.MeshBasicMaterial({
      color: col(GREEN, 0.6), map: fadeTexture(), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    })));
    const bl = dist / 1.5 - 3;
    beam.position.set(0, -2.5 - bl / 2, 0);
    beam.scale.set(4, bl, 4);
    beam.renderOrder = 4;
    ship.add(beam);
    const bm = beam.material as THREE.MeshBasicMaterial;
    const base = at.clone();
    const ph = rnd() * 6;
    const gcol = col(GREEN);
    updaters.push((_dt, t) => {
      ship.position.copy(base).addScaledVector(UP, Math.sin(t * 0.7 + ph) * 1.2);
      claws.rotation.y = t * 0.3;
      const open = 1 + 0.18 * Math.sin(t * 1.4 + ph);
      claws.scale.set(open, 1, open);
      bm.color.copy(gcol).multiplyScalar(0.45 + 0.25 * Math.sin(t * 4 + ph) ** 2);
    });
  }

  // ==== 1153: inside a pillar ===========================================================
  function inside() {
    const RAD = 40;
    const N = 240;
    const u0 = -90 / len;
    const u1 = 1 + 640 / len;
    // Gaps in the roof: patches of rings and angles left out.
    const gaps: { i: number; k: number; ri: number; rk: number }[] = [];
    for (const f of [0.07, 0.2, 0.33, 0.47, 0.6, 0.74, 0.88]) {
      gaps.push({ i: Math.round(((f - u0) / (u1 - u0)) * N), k: Math.round(RAD * (0.2 + rnd() * 0.1)), ri: 2 + rnd() * 2.5, rk: 2 + rnd() * 2 });
    }
    const hn = makeNoise(opts.seed + 5);
    const hole = (i: number, k: number) => {
      for (const g of gaps) {
        const di = (i - g.i) / g.ri;
        const dk = (k - g.k) / g.rk;
        if (di * di + dk * dk < 1 + hn(i * 0.5, k * 0.5, 3) * 1.2) return true;
      }
      return false;
    };
    const fbm = makeNoise(opts.seed + 9);
    const rings: Ring[] = [];
    for (let i = 0; i <= N; i++) {
      const u = u0 + (i / N) * (u1 - u0);
      const f = frame(u);
      const w = fbm(u * 6, 0, 1, 2);
      // e1 = right, e2 = up: wound so the faces look inwards.
      rings.push({ c: f.p, e1: f.n, e2: f.up, r1: 66 + w * 30, r2: 50 + w * 22, v: u * len });
    }
    const minR = 40;
    const tunnel = cg(`tunnel${opts.seed}`, () => loft(rings, {
      seed: opts.seed, rad: RAD, lump: 0.3, feature: 26, hole,
      keep: (p, c) => {
        const d = p.distanceTo(c);
        if (d < minR) p.sub(c).setLength(minR).add(c);
      },
    }));
    const mesh = new THREE.Mesh(tunnel, pMat);
    mesh.frustumCulled = false;
    root.add(mesh);
    // Both ends are closed off in murk (the bright nebula would show through the open ends).
    const capMat = disposable(new THREE.MeshBasicMaterial({ color: new THREE.Color(look.haze ?? 0), fog: false, toneMapped: false }));
    const caps = [u0 + 6 / len, 1].map((u) => {
      const f = frame(u);
      const cap = new THREE.Mesh(cg('cap', () => new THREE.CircleGeometry(1, 24)), capMat);
      cap.position.copy(f.p);
      cap.lookAt(f.p.clone().addScaledVector(f.t, u < 0.5 ? 1 : -1));
      cap.scale.setScalar(170);
      root.add(cap);
      return cap;
    });
    // The far one stays well ahead (deep in the murk) but never past what the camera can see.
    const endT = frame(1).t;
    updaters.push(() => {
      const along = tmpA.copy(camPos).sub(end).dot(endT);
      caps[1].position.copy(end).addScaledVector(endT, Math.min(600, 800 + along));
    });
    // Light breaking in through the gaps: teal shafts slanting down across the path.
    const shafts: THREE.BufferGeometry[] = [];
    for (const g of gaps) {
      const r = rings[Math.min(N, Math.max(0, g.i))];
      const a = (g.k / RAD) * Math.PI * 2;
      const p = r.c.clone().addScaledVector(r.e1, Math.cos(a) * r.r1).addScaledVector(r.e2, Math.sin(a) * r.r2);
      const dir = SUN.clone().multiplyScalar(-1);
      shafts.push(beamGeo(p.clone().addScaledVector(dir, -20), dir, 190, 9, 30, rnd()));
      glowP.add(p, 80, col(0x60d0d0, 0.35), 0.25, rnd(), null, -0.8);
      glowP.add(p.clone().addScaledVector(dir, 50), 90, col(0x3a9aa0, 0.3), 0.2, rnd());
    }
    const sh = new THREE.Mesh(cg(`shafts${opts.seed}`, () => mergeGeometries(shafts)!), jetMat(col(0x7ad8d0, 0.32), 0));
    sh.renderOrder = 4;
    sh.frustumCulled = false;
    root.add(sh);
    // Hidden stars: dim red glows in the walls.
    for (let j = 0; j < 8; j++) {
      const i = Math.round(((0.03 + j * 0.13 + rnd() * 0.05 - u0) / (u1 - u0)) * N);
      const r = rings[Math.min(N, i)];
      const a = Math.PI * (1.15 + rnd() * 0.7) + (j % 2 ? Math.PI * 0.75 : 0);
      const p = r.c.clone().addScaledVector(r.e1, Math.cos(a) * r.r1 * 1.05).addScaledVector(r.e2, Math.sin(a) * r.r2 * 1.05);
      glowAt.push({ p, r: 28, col: col(0xff3010, 1.4) });
      starP.add(p, 70, col(0xff2a0a, 0.7), 0.7, rnd(), null, -(0.8 + rnd()));
      starP.add(p, 22, col(0xff6a30, 1.2), 0.8, rnd(), null, -(1.5 + rnd()));
    }
    // Floating murk and clumps.
    for (const { p, s } of around(170, 14, 40, () => 10 + rnd() * 18, 0.8)) {
      darkP.add(p, s * 2, col(rnd() < 0.5 ? 0x1c110b : 0x2a1a10), 0.28, rnd(), v3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(5));
    }
    for (const { p, s } of around(50, 16, 30, () => 10 + rnd() * 14, 0.8)) {
      glowP.add(p, s * 2, col(rnd() < 0.7 ? 0x8a4020 : 0x2a6a70, 0.35), 0.3, rnd(), v3(0, 3, 0));
    }
    for (const { p, s } of around(20, 24, 22, () => 1.5 + rnd() ** 2 * 5, 0.8)) addLump(p, s);
  }

  // ==== 1163: the summit ================================================================
  function summit() {
    // The tallest pillar's summit: a wide rough dome with the boss standing on its middle.
    const top = BOSS.clone();
    const Rh = 150;
    const domeH = 78;
    column({ base: v3(top.x, -1100, top.z - 22), axis: UP.clone(), len: 1100 + top.y - 2 - domeH, r0: 190, r1: 150, head: 1, headSq: domeH / Rh, lump: 0.16, rad: 64, knots: 2 });
    // The crown: lumps and fingers round the far edge (none in front, low straight behind).
    for (let k = 0; k < 9; k++) {
      const a = Math.PI * (0.38 + (k / 8) * 1.24) + (rnd() - 0.5) * 0.15;
      const behind = Math.abs(Math.cos(a) + 1) < 0.25;
      const d = v3(Math.sin(a), 0, Math.cos(a));
      const b = top.clone().addScaledVector(d, Rh * (0.78 + rnd() * 0.12)).add(v3(0, -40, 0));
      const h = column({ base: b, axis: d.clone().multiplyScalar(0.25).add(UP).normalize(), len: behind ? 30 : 60 + rnd() * 90, r0: 30 + rnd() * 10, r1: 14 + rnd() * 8, head: 1.3, lump: 0.22, rad: 24, knots: 1.5 });
      if (!behind && rnd() < 0.6) finger(h, d.clone().add(v3(0, 1.5, 0)), 25 + rnd() * 25, 8);
    }
    // Rocks of dust scattered on the platform.
    for (let i = 0; i < 26; i++) {
      const a = Math.PI * (0.3 + rnd() * 1.4);
      const r = 45 + rnd() * 90;
      const p = top.clone().add(v3(Math.sin(a) * r, 0, Math.cos(a) * r));
      const rr = r / Rh;
      p.y = top.y - 2 - domeH + domeH * Math.sqrt(Math.max(0, 1 - rr * rr)) - 3;
      if (pathDist(p) < 30) continue;
      addLump(p, 4 + rnd() * 7, true);
    }
    // Other pillars' heads round the way up: some below the path, some rising beside it.
    const spots: [number, number, number, number][] = [[-30, -80, -40, 40], [-110, 90, 40, 45], [-190, -95, 70, 42], [-260, 85, -50, 36], [-340, -90, 10, 40], [-60, 220, 160, 70], [-300, -240, 200, 80], [-520, 300, 120, 80], [-560, -300, 90, 80]];
    for (const [z, side, y, r] of spots) {
      const b = beside(z, side, 0);
      b.y = -900;
      const h = column({ pin: true, base: b, axis: v3((rnd() - 0.5) * 0.08, 1, (rnd() - 0.5) * 0.08).normalize(), len: y + 900 - r * 1.2, r0: r * 2.4, r1: r, head: 1.3, lump: 0.22, rad: 36, knots: 3 });
      finger(h, v3(Math.sign(side) * 0.5, 1, rnd() - 0.5), r * 1.2, r * 0.38);
      if (rnd() < 0.6) newborn(h.tip.clone().addScaledVector(h.T, h.Rh * 0.22), Math.max(2.4, h.Rh * 0.1), h.T);
    }
    // The pylons, ringed round the boss (none in front of him).
    const mg = new Merger();
    const lamps: THREE.Vector3[] = [];
    const R = 82;
    const tops: THREE.Vector3[] = [];
    for (let k = 0; k < 7; k++) {
      const a = Math.PI * (0.36 + (k / 6) * 1.28);
      const d = v3(Math.sin(a), 0, Math.cos(a));
      const b = top.clone().addScaledVector(d, R);
      const rr = R / Rh;
      b.y = top.y - 2 - domeH + domeH * Math.sqrt(1 - rr * rr) - 8;
      const H = 52 + (k % 2) * 14;
      const q = new THREE.Quaternion().setFromUnitVectors(UP, d.clone().multiplyScalar(-0.06).add(UP).normalize());
      const axis = v3(0, 1, 0).applyQuaternion(q);
      const at = (h: number) => b.clone().addScaledVector(axis, h);
      mg.add(cylG(0.45, 1, 8), am.hull, at(H / 2), q, v3(4.2, H, 4.2));
      mg.add(cylG(1, 1, 8), am.dark, at(6), q, v3(6, 12, 6));
      for (let f = 0; f < 3; f++) {
        const fq = q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(UP, (f / 3) * Math.PI * 2 + a));
        mg.add(boxG(), am.dark, at(14).add(v3(1, 0, 0).applyQuaternion(fq).multiplyScalar(4.5)), fq, v3(5, 22, 0.8));
      }
      for (const h of [H * 0.35, H * 0.6, H * 0.82]) mg.add(torG(0.12, 24), am.green, at(h), q.clone().multiply(new THREE.Quaternion().setFromAxisAngle(v3(1, 0, 0), Math.PI / 2)), 3.6 - h / H * 1.8);
      mg.add(coneG(8), am.dark, at(H + 4), q, v3(1.6, 8, 1.6));
      mg.add(sphG(12), am.green, at(H + 1), null, 1.5);
      lamps.push(at(H + 1));
      tops.push(at(H * 0.82));
    }
    mg.build(root);
    for (const p of lamps) {
      starP.add(p, 16, col(GREEN, 1.4), 0.9, rnd(), null, -2.5);
      starP.add(p, 5, col(0xd8ffe0, 2), 1, rnd(), null, -3);
    }
    // A fence of green energy between the pylons.
    const fence: THREE.BufferGeometry[] = [];
    for (let k = 0; k + 1 < tops.length; k++) {
      const a = tops[k];
      const b = tops[k + 1];
      const d = b.clone().sub(a);
      fence.push(beamGeo(a, d.clone().normalize(), d.length(), 0.6, 0.6, rnd()));
    }
    const fm = jetMat(col(GREEN, 0.8), 1);
    const fenceMesh = new THREE.Mesh(cg(`fence${opts.seed}`, () => mergeGeometries(fence)!), fm);
    fenceMesh.renderOrder = 4;
    root.add(fenceMesh);
    // Behind him: the bright heart of the cavity.
    const back = top.clone().add(v3(0, 120, -420));
    for (let i = 0; i < 26; i++) {
      const p = back.clone().add(v3((rnd() - 0.5) * 600, (rnd() - 0.4) * 300, -rnd() * 150));
      glowP.add(p, 160 + rnd() * 200, col(rnd() < 0.7 ? 0x3ab8b8 : 0xd09050, 0.4), 0.3, rnd());
    }
  }

  // ---- Animation ----
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const sc = new THREE.Vector3();
  const at = new THREE.Vector3();
  const tumble = (t: number) => {
    for (const lm of lumpMeshes) {
      const items = lm.items;
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        q.setFromAxisAngle(it.axis, t * it.spin).multiply(it.q);
        at.copy(it.p).addScaledVector(it.bob, Math.sin(t * it.w + it.ph));
        m4.compose(at, q, sc.setScalar(it.s));
        lm.im.setMatrixAt(i, m4);
      }
      lm.im.instanceMatrix.needsUpdate = true;
    }
  };
  tumble(0);
  return {
    group: root,
    smokeSpots: [],
    update(dt: number) {
      TIME.value += dt;
      const t = TIME.value;
      tumble(t);
      // The newborn stars flicker their light on the dust.
      if ((pickIn -= dt) < 0) {
        pickIn = 0.3;
        pickGlows();
      }
      for (let i = 0; i < 8; i++) {
        const k = glowSel[i];
        if (k >= 0) gc[i].copy(glowAt[k].col).multiplyScalar(0.85 + 0.15 * Math.sin(t * (1.7 + k * 0.31) + k));
      }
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
    },
  };
}
