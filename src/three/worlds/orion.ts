import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { type City, type CityOptions, canvasTex, seeded } from '../city';
import { glow } from '../kit';

/**
 * The Orion Nebula: a real star nursery, 1,300 light-years away. He flies INSIDE it:
 * the sky is glowing clouds of pink, magenta, teal-green and gold, cut by dark dust lanes,
 * and great soft clouds drift past close to the path (cheap billboards, drawn in two meshes:
 * one glowing, one of dark dust). Nothing is below the path, and a tube round it is kept clear.
 *
 *   1031 (The Star Nursery): the way in. A wall of glowing cloud with a hole in it, like the
 *                        mouth of a cave; inside, sparkling newborn stars, and the aliens'
 *                        gas tankers beside the path with hoses sucking at the clouds.
 *   1033 (Clouds of Color): thick neon cloud banks close on both sides, pink on the left and
 *                        green on the right, wisps drifting across the path, lightning
 *                        flickering inside the clouds.
 *   1039 (The Four Bright Stars): the Trapezium. Four huge blue-white stars in a tight group
 *                        ahead on the right, with glare and rays, in a bright hollow they have
 *                        blown in the gas. Blue-white light on everything.
 *   1049 (Baby Suns): proplyds: dusty orange discs, each with a glowing baby star in the
 *                        middle and faint jets from its poles, at all distances; alien scoop
 *                        ships sucking at some of them.
 *   1051 (The Nebula Harvester): the aliens' Harvester round the place where the boss waits:
 *                        a dark machine with a ring mouth and a swirling vortex, green lights,
 *                        and long intake funnels drawing glowing streams of gas from all round.
 */

export const FOG = 0x1e0c2a;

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
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const sstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// ---- Noise (only used while painting the pictures) --------------------------------

/** Smooth 3D value noise and its fractal sum, both 0 to 1. */
function makeNoise(seed: number) {
  const rnd = seeded(seed);
  const p = new Uint8Array(512);
  const v = new Float32Array(256);
  for (let i = 0; i < 256; i++) {
    p[i] = i;
    v[i] = rnd();
  }
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const t = p[i];
    p[i] = p[j];
    p[j] = t;
  }
  for (let i = 0; i < 256; i++) p[i + 256] = p[i];
  const n3 = (x: number, y: number, z: number) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const zi = Math.floor(z);
    let u = x - xi;
    let w = y - yi;
    let t = z - zi;
    u = u * u * (3 - 2 * u);
    w = w * w * (3 - 2 * w);
    t = t * t * (3 - 2 * t);
    const X = xi & 255;
    const Y = yi & 255;
    const Z = zi & 255;
    const A = p[X] + Y;
    const B = p[X + 1] + Y;
    const AA = p[A] + Z;
    const AB = p[A + 1] + Z;
    const BA = p[B] + Z;
    const BB = p[B + 1] + Z;
    const a = v[p[AA]] + (v[p[BA]] - v[p[AA]]) * u;
    const b = v[p[AB]] + (v[p[BB]] - v[p[AB]]) * u;
    const c = v[p[AA + 1]] + (v[p[BA + 1]] - v[p[AA + 1]]) * u;
    const d = v[p[AB + 1]] + (v[p[BB + 1]] - v[p[AB + 1]]) * u;
    const e = a + (b - a) * w;
    return e + (c + (d - c) * w - e) * t;
  };
  const fbm = (x: number, y: number, z: number, oct: number) => {
    let s = 0;
    let a = 0.5;
    let n = 0;
    for (let i = 0; i < oct; i++) {
      s += a * n3(x, y, z);
      n += a;
      a *= 0.5;
      x = x * 2.03 + 17.1;
      y = y * 2.03 + 3.3;
      z = z * 2.03 + 9.7;
    }
    return s / n;
  };
  return { n3, fbm };
}

// ---- The sky ------------------------------------------------------------------------

/** A direction for a spot on the panorama (matches how the sky picture is wrapped). */
const skyDir = (lon: number, lat: number, out: THREE.Vector3) =>
  out.set(Math.cos(lon - Math.PI) * Math.cos(lat), Math.sin(lat), Math.sin(lon - Math.PI) * Math.cos(lat));
/** Where the nebula's bright heart is (the Trapezium's side of the sky): ahead, a little right and up. */
const CORE = v3(0.34, 0.12, -1).normalize();

/**
 * The panorama, all glowing gas: pink and magenta clouds with gold edges, teal-green
 * gas round the bright heart ahead, dark dust lanes winding through, and stars.
 */
export function sky(): THREE.Texture {
  return ct('sky', () => {
    const W = 2048;
    const H = 1024;
    const NW = 1024;
    const NH = 512;
    const N = makeNoise(1031);
    const small = document.createElement('canvas');
    small.width = NW;
    small.height = NH;
    const sg = small.getContext('2d')!;
    const img = sg.createImageData(NW, NH);
    const px = img.data;
    const d = new THREE.Vector3();
    for (let y = 0; y < NH; y++) {
      const lat = (0.5 - (y + 0.5) / NH) * Math.PI;
      for (let x = 0; x < NW; x++) {
        skyDir(((x + 0.5) / NW) * Math.PI * 2, lat, d);
        const k = 1.5;
        const ax = d.x * k;
        const ay = d.y * k;
        const az = d.z * k;
        // Warp space a little, so the clouds swirl and stretch.
        const wx = ax + (N.fbm(ax + 3.1, ay, az, 3) - 0.5) * 4.2;
        const wy = ay + (N.fbm(ax, ay + 7.7, az + 1.3, 3) - 0.5) * 4.2;
        const wz = az + (N.fbm(ax + 5.2, ay + 2.1, az + 8.4, 3) - 0.5) * 4.2;
        const g = N.fbm(wx, wy, wz, 5);
        const gas = clamp01((g - 0.4) * 3.4);
        const fil = 1 - Math.abs(2 * N.fbm(wx * 2.6 + 4, wy * 2.6, wz * 2.6, 4) - 1);
        const tl = clamp01((N.fbm(wx * 1.4 + 11, wy * 1.4, wz * 1.4, 4) - 0.47) * 4.5);
        const mag = clamp01((N.fbm(ax * 0.8 + 30, ay * 0.8, az * 0.8, 2) - 0.42) * 4);
        const rim = Math.exp(-(((g - 0.53) / 0.06) ** 2)) * fil * fil;
        const dustBig = clamp01((N.fbm(wx * 0.75 + 20, wy * 0.75, wz * 0.75, 4) - 0.5) * 6);
        const dr = 1 - Math.abs(2 * N.fbm(wx * 2.2 + 40, wy * 2.2, wz * 2.2, 3) - 1);
        const dust = dustBig * (0.5 + 0.5 * dr);
        const c = Math.max(0, d.dot(CORE));
        const heart = c ** 30 * 0.3 + c ** 6 * 0.1;
        const glowAmt = gas * gas * (0.4 + 0.7 * fil ** 3);
        // Pink (hydrogen) shading to magenta in places.
        let r = 0.035 + glowAmt * (0.95 - mag * 0.2);
        let gg = 0.015 + glowAmt * (0.2 - mag * 0.08);
        let b = 0.07 + glowAmt * (0.48 + mag * 0.4);
        // Teal-green (oxygen), strongest round the heart.
        const teal = tl * (0.22 + 0.5 * c ** 3) * (0.5 + 0.5 * gas + 0.3 * fil);
        r += teal * 0.12;
        gg += teal * 0.8;
        b += teal * 0.62;
        // Gold where the gas thins, and the white-teal heart.
        const gold = rim * 0.45;
        r += gold * 0.9 + heart * 0.75;
        gg += gold * 0.6 + heart * 0.95;
        b += gold * 0.22 + heart * 1.0;
        const shade = 1 - 0.9 * dust;
        const o = (y * NW + x) * 4;
        px[o] = Math.min(255, r * shade * 255);
        px[o + 1] = Math.min(255, gg * shade * 255);
        px[o + 2] = Math.min(255, b * shade * 255);
        px[o + 3] = 255;
      }
    }
    sg.putImageData(img, 0, 0);
    const rnd = seeded(1033);
    const t = canvasTex(W, H, (g) => {
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';
      g.drawImage(small, 0, 0, W, H);
      g.globalCompositeOperation = 'lighter';
      // Faint stars everywhere, and more of them round the heart.
      for (let i = 0; i < 9000; i++) {
        const b = 70 + rnd() * 150;
        const tint = rnd();
        g.fillStyle = tint < 0.3 ? `rgba(${b * 0.8},${b * 0.9},${b},0.55)` : `rgba(${b},${b},${b},${0.3 + rnd() * 0.4})`;
        g.fillRect(rnd() * W, rnd() * H, 1, 1);
      }
      const hx = W * 0.25 + (Math.atan2(CORE.x, -CORE.z) / (Math.PI * 2)) * W;
      const hy = H / 2 - (Math.asin(CORE.y) / Math.PI) * H;
      for (let i = 0; i < 900; i++) {
        const a = rnd() * Math.PI * 2;
        const rr = rnd() ** 1.6 * 260;
        const b = 140 + rnd() * 115;
        g.fillStyle = `rgba(${b * 0.85},${b * 0.95},${b},${0.4 + rnd() * 0.5})`;
        g.fillRect(hx + Math.cos(a) * rr, hy + Math.sin(a) * rr * 0.8, rnd() < 0.8 ? 1 : 2, 1);
      }
      // Bright young stars with soft halos.
      for (let i = 0; i < 70; i++) {
        const near = i < 26;
        const a = rnd() * Math.PI * 2;
        const rr = rnd() * 220;
        const x = near ? hx + Math.cos(a) * rr : rnd() * W;
        const y = near ? hy + Math.sin(a) * rr * 0.8 : H * 0.12 + rnd() * H * 0.76;
        const r = 4 + rnd() * 9;
        const grad = g.createRadialGradient(x, y, 0, x, y, r);
        grad.addColorStop(0, 'rgba(235,245,255,0.9)');
        grad.addColorStop(0.25, 'rgba(170,200,255,0.3)');
        grad.addColorStop(1, 'rgba(140,170,255,0)');
        g.fillStyle = grad;
        g.fillRect(x - r, y - r, r * 2, r * 2);
      }
    });
    t.mapping = THREE.EquirectangularReflectionMapping;
    t.anisotropy = 1;
    return t;
  });
}

// ---- Pictures -----------------------------------------------------------------------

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

/** A soft round glow (used for sprites: its brightness is in the colour). */
function softTexture() {
  return ct('soft', () => canvasTex(64, 64, (g) => {
    const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.25, 'rgba(255,255,255,0.45)');
    grad.addColorStop(0.6, 'rgba(255,255,255,0.1)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  }));
}

/**
 * Four kinds of cloud in one picture (2 x 2), as grey density: a puff, a long wisp,
 * a billow with holes, and a soft haze. Every cell fades to nothing at its edge.
 */
function cloudAtlas() {
  return ct('clouds', () => {
    const S = 256;
    const N = makeNoise(77);
    const t = canvasTex(S * 2, S * 2, (g) => {
      const img = g.createImageData(S * 2, S * 2);
      const px = img.data;
      for (let cell = 0; cell < 4; cell++) {
        const ox = (cell % 2) * S;
        // The texture is flipped: row 0 of the cells is the bottom half of the canvas.
        const oy = (1 - Math.floor(cell / 2)) * S;
        const z = cell * 13.7;
        for (let y = 0; y < S; y++) {
          for (let x = 0; x < S; x++) {
            const nx = (x - S / 2 + 0.5) / (S / 2);
            const ny = (y - S / 2 + 0.5) / (S / 2);
            let dens = 0;
            if (cell === 1) {
              // A wisp: long and thin, streaky along its length.
              const r = Math.sqrt(nx * nx + (ny * 2.8) ** 2);
              const n = N.fbm(nx * 1.3 + 5, ny * 5, z, 5);
              const e = r + (n - 0.5) * 1.3;
              dens = (1 - sstep(0.15, 0.85, e)) * (0.55 + 1.2 * (N.fbm(nx * 2 + 9, ny * 9, z + 3, 4) - 0.5));
            } else {
              const r = Math.sqrt(nx * nx + ny * ny);
              const wx = nx + (N.fbm(nx * 1.5, ny * 1.5, z + 1, 3) - 0.5) * 0.9;
              const wy = ny + (N.fbm(nx * 1.5 + 4, ny * 1.5, z + 2, 3) - 0.5) * 0.9;
              const n = N.fbm(wx * 2.1, wy * 2.1, z, 5);
              const e = r + (n - 0.5) * 1.3;
              if (cell === 3) {
                dens = (1 - sstep(0.0, 0.95, e)) ** 1.5 * (0.7 + 0.8 * (n - 0.5));
              } else {
                dens = (1 - sstep(0.2, 0.9, e)) * (0.5 + 1.4 * (N.fbm(wx * 4.5 + 7, wy * 4.5, z + 5, 4) - 0.5));
                if (cell === 2) dens *= 0.25 + 0.75 * sstep(0.4, 0.6, N.fbm(wx * 3 + 2, wy * 3, z + 8, 4));
              }
            }
            dens = clamp01(dens) * (1 - sstep(0.82, 0.99, Math.max(Math.abs(nx), Math.abs(ny))));
            const o = ((oy + y) * S * 2 + ox + x) * 4;
            const vv = Math.round(dens * 255);
            px[o] = px[o + 1] = px[o + 2] = vv;
            px[o + 3] = 255;
          }
        }
      }
      g.putImageData(img, 0, 0);
    });
    t.colorSpace = THREE.NoColorSpace;
    return t;
  });
}

/** Gas flowing down a stream: clumps and strands, wrapping both ways. */
function streamTexture() {
  return ct('stream', () => {
    const W = 256;
    const H = 64;
    const N = makeNoise(5);
    const t = canvasTex(W, H, (g) => {
      const img = g.createImageData(W, H);
      for (let y = 0; y < H; y++) {
        const b = (y / H) * Math.PI * 2;
        for (let x = 0; x < W; x++) {
          const a = (x / W) * Math.PI * 2;
          const n = N.fbm(Math.cos(a) * 2.2 + 5, Math.sin(a) * 2.2, Math.sin(b) * 0.9 + Math.cos(b) * 0.3, 4);
          const s = 0.5 + 0.5 * Math.sin(b * 3 + a * 2 + n * 6);
          const vv = clamp01((n - 0.32) * 2.6) * (0.45 + 0.55 * s);
          const o = (y * W + x) * 4;
          img.data[o] = img.data[o + 1] = img.data[o + 2] = Math.round(vv * 255);
          img.data[o + 3] = 255;
        }
      }
      g.putImageData(img, 0, 0);
    });
    t.colorSpace = THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  });
}

/** A star's rays: thin streaks out from the middle, fading. */
function raysTexture() {
  return ct('rays', () => canvasTex(256, 256, (g) => {
    const rnd = seeded(1039);
    g.fillStyle = '#000';
    g.fillRect(0, 0, 256, 256);
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 110; i++) {
      const a = rnd() * Math.PI * 2;
      const L = 40 + rnd() ** 2 * 88;
      const grad = g.createLinearGradient(128, 128, 128 + Math.cos(a) * L, 128 + Math.sin(a) * L);
      const al = 0.15 + rnd() * 0.4;
      grad.addColorStop(0, `rgba(255,255,255,${al})`);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.strokeStyle = grad;
      g.lineWidth = 0.6 + rnd() * 2.2;
      g.beginPath();
      g.moveTo(128, 128);
      g.lineTo(128 + Math.cos(a) * L, 128 + Math.sin(a) * L);
      g.stroke();
    }
    // Six long spikes, like a telescope's.
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + 0.26;
      const grad = g.createLinearGradient(128, 128, 128 + Math.cos(a) * 127, 128 + Math.sin(a) * 127);
      grad.addColorStop(0, 'rgba(255,255,255,0.95)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.strokeStyle = grad;
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(128, 128);
      g.lineTo(128 + Math.cos(a) * 127, 128 + Math.sin(a) * 127);
      g.stroke();
    }
  }));
}

/** A beam: bright at one end (the bottom of a cylinder), fading to nothing at the other. */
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

/** A forming solar system seen from above: a dusty orange disc in rings and clumps, lit bright near the middle. */
function discTexture() {
  return ct('disc', () => {
    const S = 256;
    const N = makeNoise(1049);
    return canvasTex(S, S, (g) => {
      const img = g.createImageData(S, S);
      for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
          const nx = (x - S / 2 + 0.5) / (S / 2);
          const ny = (y - S / 2 + 0.5) / (S / 2);
          const r = Math.sqrt(nx * nx + ny * ny);
          const a = Math.atan2(ny, nx);
          const n = N.fbm(Math.cos(a) * 2 + r * 3, Math.sin(a) * 2 + r * 3, r * 6, 4);
          const band = 0.75 + 0.25 * Math.sin(r * 46 + n * 5) + (r > 0.55 && r < 0.6 ? -0.45 : 0);
          const edge = 0.82 + (n - 0.5) * 0.4;
          const al = sstep(0.17, 0.27, r) * (1 - sstep(edge - 0.18, edge, r)) * clamp01(0.55 + (n - 0.4) * 1.4) * band;
          const lit = 1 - sstep(0.18, 0.62, r);
          const o = (y * S + x) * 4;
          img.data[o] = Math.min(255, 95 + 150 * lit + 50 * n);
          img.data[o + 1] = Math.min(255, 42 + 120 * lit * lit + 25 * n);
          img.data[o + 2] = Math.min(255, 22 + 60 * lit * lit * lit);
          img.data[o + 3] = Math.round(clamp01(al) * 235);
        }
      }
      g.putImageData(img, 0, 0);
    });
  });
}

/** The swirl in the Harvester's mouth: arms of gas spiralling into a dark middle. */
function swirlTexture() {
  return ct('swirl', () => {
    const S = 256;
    const N = makeNoise(1051);
    const t = canvasTex(S, S, (g) => {
      const img = g.createImageData(S, S);
      for (let y = 0; y < S; y++) {
        for (let x = 0; x < S; x++) {
          const nx = (x - S / 2 + 0.5) / (S / 2);
          const ny = (y - S / 2 + 0.5) / (S / 2);
          const r = Math.sqrt(nx * nx + ny * ny);
          const a = Math.atan2(ny, nx);
          const n = N.fbm(Math.cos(a) * 1.5 + r * 2, Math.sin(a) * 1.5, r * 3, 4);
          const arm = 0.5 + 0.5 * Math.sin(a * 4 + Math.log(r + 0.02) * 7 + n * 4);
          const vv = arm ** 1.5 * sstep(0.08, 0.35, r) * (1 - sstep(0.75, 1, r)) * (0.5 + n);
          const o = (y * S + x) * 4;
          img.data[o] = img.data[o + 1] = img.data[o + 2] = Math.round(clamp01(vv) * 255);
          img.data[o + 3] = 255;
        }
      }
      g.putImageData(img, 0, 0);
    });
    t.colorSpace = THREE.NoColorSpace;
    return t;
  });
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

/** A lumpy ball of dust, about unit radius (the dark globules drifting in the gas). */
function lumpGeo(variant: number) {
  return cg(`olump${variant}`, () => {
    const src = new THREE.IcosahedronGeometry(1, 2);
    src.deleteAttribute('normal');
    src.deleteAttribute('uv');
    const geo = mergeVertices(src);
    const pos = geo.attributes.position;
    const s = variant * 2.3 + 1.9;
    const stretch = v3(1 + variant * 0.18, 0.8 + (variant % 2) * 0.16, 1);
    const v = new THREE.Vector3();
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).normalize();
      const r = 1 + 0.2 * Math.sin(2.6 * v.x + s) * Math.sin(2.2 * v.y + 2 * s) * Math.sin(2.9 * v.z + 3 * s) + 0.07 * Math.sin(6 * v.x + 7 * v.z + s);
      v.multiplyScalar(r).multiply(stretch);
      pos.setXYZ(i, v.x, v.y, v.z);
      const shade = 0.75 + 0.25 * Math.sin(v.x * 3.1 + v.y * 2.3 + s * 3);
      col.set([shade, shade * 0.92, shade * 0.96], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    return geo;
  });
}

const boxG = () => cg('box1', () => new THREE.BoxGeometry(1, 1, 1));
const cylG = (rt: number, rb: number, seg = 16) => cg(`cyl${rt},${rb},${seg}`, () => new THREE.CylinderGeometry(rt, rb, 1, seg));
const openCylG = (rt: number, rb: number, seg = 16) => cg(`ocyl${rt},${rb},${seg}`, () => new THREE.CylinderGeometry(rt, rb, 1, seg, 1, true));
const sphG = (seg = 16) => cg(`sph${seg}`, () => new THREE.SphereGeometry(1, seg, Math.max(8, Math.floor(seg * 0.6))));
const domeG = (seg = 20) => cg(`dome${seg}`, () => new THREE.SphereGeometry(1, seg, 10, 0, Math.PI * 2, 0, Math.PI / 2));
const torG = (tube: number, seg = 48) => cg(`tor${tube},${seg}`, () => new THREE.TorusGeometry(1, tube, 8, seg));
/** Two faint jets out of a baby star's poles, along +Z and -Z, bright at the star. */
const jetsG = () => cg('jets', () => {
  const a = new THREE.CylinderGeometry(0.07, 0.02, 1, 10, 1, true).translate(0, 0.5, 0);
  const b = a.clone().rotateX(Math.PI);
  return mergeGeometries([a, b])!.rotateX(Math.PI / 2);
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

// ---- Shaders --------------------------------------------------------------------------

const FRAG_END = `
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/**
 * Cloud billboards: four corners per cloud, turned to face the camera here. Each fades out
 * as the camera comes close (so they never fill the screen) and far away; some flash.
 */
const CLOUD_VERT = `
  attribute vec2 corner;
  attribute vec4 params;
  attribute vec4 tint;
  attribute vec3 drift;
  uniform float time;
  uniform vec2 fade;
  varying vec2 vUv;
  varying vec3 vCol;
  varying float vA;
  void main() {
    float ph = params.y * 7.0;
    vec3 c = position + drift * sin(time * 0.09 + ph);
    vec4 mv = modelViewMatrix * vec4(c, 1.0);
    float d = -mv.z;
    float size = params.x;
    float a = smoothstep(size * 0.35, size * 1.1 + 6.0, d) * (1.0 - smoothstep(fade.x, fade.y, d));
    float fl = 0.0;
    if (tint.a > 0.0) {
      fl = pow(max(sin(time * (0.8 + fract(ph) * 1.3) + ph), 0.0), 50.0)
        + 0.7 * pow(max(sin(time * (2.1 + fract(ph * 3.0)) + ph * 2.0), 0.0), 80.0);
      fl *= tint.a * 14.0;
    }
    vCol = tint.rgb * (1.0 + fl);
    vA = a;
    float ang = params.y + time * params.z;
    float cs = cos(ang);
    float sn = sin(ang);
    mv.xy += vec2(corner.x * cs - corner.y * sn, corner.x * sn + corner.y * cs) * size;
    vUv = vec2(mod(params.w, 2.0), floor(params.w / 2.0)) * 0.5 + (corner + 0.5) * 0.5;
    gl_Position = a < 0.003 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * mv;
  }`;
const CLOUD_FRAG = `
  uniform sampler2D map;
  uniform float opacity;
  varying vec2 vUv;
  varying vec3 vCol;
  varying float vA;
  void main() {
    float t = texture2D(map, vUv).r;
    gl_FragColor = vec4(vCol, t * vA * opacity);` + FRAG_END;

/** Points that twinkle (stars) or blink (lamps), sized in world units. */
const SPARK_VERT = `
  attribute vec3 tint3;
  attribute vec3 tw;
  uniform float time;
  uniform float scale;
  varying vec3 vC;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float k;
    if (tw.z > 0.5) k = sin(time * 3.2 + tw.y * 6.283) > 0.0 ? 1.0 : 0.35;
    else k = 0.55 + 0.45 * sin(time * (1.1 + fract(tw.y * 13.0) * 2.6) + tw.y * 6.283);
    float d = max(-mv.z, 1.0);
    vC = tint3 * k * (1.0 - smoothstep(620.0, 880.0, d));
    gl_PointSize = clamp(tw.x * (0.65 + 0.35 * k) * scale / d, 0.0, 48.0);
    gl_Position = projectionMatrix * mv;
  }`;
const SPARK_FRAG = `
  uniform sampler2D map;
  varying vec3 vC;
  void main() {
    float t = texture2D(map, gl_PointCoord).a;
    gl_FragColor = vec4(vC * t, 1.0);` + FRAG_END;

/** Gas flowing along a tube or a cone (towards its start), fading at both ends. */
const FLOW_VERT = `
  varying vec2 vUv;
  varying float vFace;
  void main() {
    vUv = uv;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vFace = abs(dot(normalize(normalMatrix * normal), normalize(-mv.xyz)));
    gl_Position = projectionMatrix * mv;
  }`;
const FLOW_FRAG = `
  uniform sampler2D map;
  uniform float time;
  uniform vec3 color;
  uniform vec3 prm;
  varying vec2 vUv;
  varying float vFace;
  void main() {
    float along = mix(vUv.x, vUv.y, prm.z);
    float across = mix(vUv.y, vUv.x, prm.z);
    float s = texture2D(map, vec2(along * prm.x + time * prm.y, across * 2.0)).r;
    float ends = smoothstep(0.0, 0.06, along) * smoothstep(1.0, 0.4, along);
    float face = smoothstep(0.15, 0.85, vFace);
    gl_FragColor = vec4(color * (0.15 + s) * ends * face * face, 1.0);` + FRAG_END;

/** The vortex in the Harvester's mouth: two swirl layers turning at different speeds, pink outside and green within. */
const SWIRL_FRAG = `
  uniform sampler2D map;
  uniform float time;
  varying vec2 vUv;
  void main() {
    vec2 p = vUv - 0.5;
    float r = length(p) * 2.0;
    float a1 = time * 0.5;
    float a2 = time * 0.23 + 1.0;
    vec2 q1 = mat2(cos(a1), -sin(a1), sin(a1), cos(a1)) * p;
    vec2 q2 = mat2(cos(a2), -sin(a2), sin(a2), cos(a2)) * p * 0.8;
    float s = texture2D(map, q1 + 0.5).r * 0.8 + texture2D(map, q2 + 0.5).r * 0.6;
    vec3 c = mix(vec3(0.2, 1.4, 0.45), vec3(1.2, 0.25, 0.7), smoothstep(0.2, 0.75, r));
    float fade = smoothstep(1.0, 0.8, r);
    gl_FragColor = vec4(c * s * fade, 1.0);` + FRAG_END;

/** Lots of clouds collected, then built into one mesh. */
class CloudLayer {
  private c: number[] = [];
  private prm: number[] = [];
  private tnt: number[] = [];
  private drf: number[] = [];
  count = 0;
  constructor(private gain = 1) {}
  add(p: THREE.Vector3, size: number, col: THREE.Color, k: number, cell: number, rot: number, spin: number, flash: number, drift: THREE.Vector3) {
    for (let i = 0; i < 4; i++) {
      this.c.push(p.x, p.y, p.z);
      this.prm.push(size, rot, spin, cell);
      this.tnt.push(col.r * k * this.gain, col.g * k * this.gain, col.b * k * this.gain, flash);
      this.drf.push(drift.x, drift.y, drift.z);
    }
    this.count++;
  }
  build(mat: THREE.Material, order: number) {
    const n = this.count;
    const geo = new THREE.BufferGeometry();
    const corner = new Float32Array(n * 8);
    const idx: number[] = [];
    for (let i = 0; i < n; i++) {
      corner.set([-0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, 0.5], i * 8);
      const b = i * 4;
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.c, 3));
    geo.setAttribute('corner', new THREE.BufferAttribute(corner, 2));
    geo.setAttribute('params', new THREE.Float32BufferAttribute(this.prm, 4));
    geo.setAttribute('tint', new THREE.Float32BufferAttribute(this.tnt, 4));
    geo.setAttribute('drift', new THREE.Float32BufferAttribute(this.drf, 3));
    geo.setIndex(idx);
    const m = new THREE.Mesh(geo, mat);
    m.frustumCulled = false;
    m.renderOrder = order;
    return m;
  }
}

/** Twinkling stars and blinking lamps, collected, then built into one set of points. */
class SparkLayer {
  pos: number[] = [];
  col: number[] = [];
  tw: number[] = [];
  add(p: THREE.Vector3, col: THREE.Color, k: number, size: number, phase: number, blink = false) {
    this.pos.push(p.x, p.y, p.z);
    this.col.push(col.r * k, col.g * k, col.b * k);
    this.tw.push(size, phase, blink ? 1 : 0);
  }
}

interface Tumbler {
  mesh: THREE.InstancedMesh;
  items: { p: THREE.Vector3; q: THREE.Quaternion; s: number; axis: THREE.Vector3; spin: number; bob: THREE.Vector3; w: number; ph: number }[];
}

// ---- The scene ----------------------------------------------------------------------

type Kind = 'nursery' | 'colors' | 'trapezium' | 'babies' | 'harvester';
const KINDS: Record<number, Kind> = { 1031: 'nursery', 1033: 'colors', 1039: 'trapezium', 1049: 'babies', 1051: 'harvester' };

/** Cloud colours (as they are in the gas: hydrogen pink, magenta, oxygen teal, gold, violet). */
const PINK = 0xff4f9a;
const MAGENTA = 0xd24bff;
const ROSE = 0xff7a8a;
const TEAL = 0x3fe8c8;
const NEON_GREEN = 0x4dff8a;
const GOLD = 0xffb24a;
const VIOLET = 0x7a5cff;
const ICE = 0xcfe2ff;

export function build(path: THREE.Curve<THREE.Vector3>, opts: CityOptions): City {
  const rnd = seeded(opts.seed);
  const kind: Kind = KINDS[opts.seed] ?? 'nursery';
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
    const end0 = path.getPointAt(1).z;
    const f = z < end0 ? frame(1 + (end0 - z) / len) : frame(uAtZ(z));
    return f.p.addScaledVector(f.n, side).add(v3(0, dy, 0));
  };
  const start = frame(0).p;
  const end = frame(1).p;
  const BOSS = v3(end.x, end.y - 14, end.z - 65);

  const time = { value: 0 };
  const updaters: ((dt: number, t: number) => void)[] = [];
  const camPos = start.clone();
  const C = new THREE.Color();

  const am = {
    hull: disposable(new THREE.MeshStandardMaterial({ color: 0x8a80b0, map: hullTexture(), metalness: 0.7, roughness: 0.45, emissive: 0x1a1028 })),
    dark: disposable(new THREE.MeshStandardMaterial({ color: 0x2e2644, metalness: 0.75, roughness: 0.42, emissive: 0x0c0816 })),
    mid: disposable(new THREE.MeshStandardMaterial({ color: 0x4e456c, metalness: 0.65, roughness: 0.5, emissive: 0x100c1c, side: THREE.DoubleSide })),
    tank: disposable(new THREE.MeshStandardMaterial({ color: 0xa69cc8, map: hullTexture(), metalness: 0.55, roughness: 0.5, emissive: 0x161026 })),
    green: glow(GREEN, 2.6),
    greenDim: glow(0x3dff6a, 1.4),
    glass: disposable(new THREE.MeshStandardMaterial({ color: 0x1a6a3a, emissive: 0x2aff6a, emissiveIntensity: 0.6, metalness: 0.3, roughness: 0.15 })),
  };

  // ---- Clouds (two meshes: glowing gas, added on; dark dust, laid over) ----
  const glowClouds = new CloudLayer(0.65);
  const dustClouds = new CloudLayer();
  const cloudMat = (blending: THREE.Blending, fadeA: number, fadeB: number, opacity = 1) => disposable(new THREE.ShaderMaterial({
    uniforms: { map: { value: cloudAtlas() }, time, opacity: { value: opacity }, fade: { value: new THREE.Vector2(fadeA, fadeB) } },
    vertexShader: CLOUD_VERT,
    fragmentShader: CLOUD_FRAG,
    transparent: true,
    depthWrite: false,
    blending,
  }));
  const drift = (size: number) => v3((rnd() - 0.5) * size * 0.16, (rnd() - 0.5) * size * 0.1, (rnd() - 0.5) * size * 0.16);
  /** One glowing cloud. Cell: 0 puff, 1 wisp, 2 billow, 3 haze (-1: any but the wisp). */
  const puff = (p: THREE.Vector3, size: number, hex: number, k: number, cell = -1, flash = 0, layer = glowClouds) => {
    const cl = cell >= 0 ? cell : [0, 2, 3, 0, 2][Math.floor(rnd() * 5)];
    layer.add(p, size, C.setHex(hex), k, cl, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.025, flash, drift(size));
  };
  /** One cloud of dark dust. */
  const smudge = (p: THREE.Vector3, size: number) => {
    dustClouds.add(p, size, C.setHex(0x22091c), 1, rnd() < 0.5 ? 0 : 2, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.015, 0, drift(size));
  };
  /** Keep clouds off the boss and out of the last stretch of view to him. */
  const nearBoss = (p: THREE.Vector3, r: number) => p.distanceTo(BOSS) < r || (p.z < end.z && p.z > BOSS.z - 10 && Math.hypot(p.x - BOSS.x, p.y - BOSS.y - 7) < r * 0.6);
  /** Clouds scattered all along the path, between rMin and rMax from it. */
  const field = (n: number, rMin: number, rMax: number, sMin: number, sMax: number, pal: [number, number][], dark = false, u0 = -0.08, u1 = 1.3) => {
    let made = 0;
    let tries = 0;
    while (made < n && tries++ < n * 10) {
      const f = frame(u0 + rnd() * (u1 - u0));
      const a = rnd() * Math.PI * 2;
      const r = rMin + rnd() ** 1.2 * (rMax - rMin);
      const size = sMin + rnd() * (sMax - sMin) * (0.6 + 0.4 * (r - rMin) / (rMax - rMin + 1));
      const p = f.p.clone().addScaledVector(f.n, Math.cos(a) * r).addScaledVector(f.up, Math.sin(a) * r * 0.75).addScaledVector(f.t, (rnd() - 0.5) * 20);
      if (pathDist(p) < rMin * 0.8 || nearBoss(p, 45 + size * 0.3)) continue;
      if (dark) smudge(p, size);
      else {
        const [hex, k] = pal[Math.floor(rnd() * pal.length)];
        puff(p, size, hex, k * (0.7 + rnd() * 0.5));
      }
      made++;
    }
  };

  // ---- Twinkling stars and blinking lamps ----
  const sparks = new SparkLayer();
  /** A newborn star somewhere: a twinkle, white-blue or warm. */
  const babyStar = (p: THREE.Vector3, size: number, k = 1) => {
    const tint = rnd();
    C.setHex(tint < 0.6 ? 0xd8e8ff : tint < 0.85 ? 0xfff0d8 : 0xa8c8ff);
    sparks.add(p, C, 1.1 * k, size, rnd());
  };
  const lamps: THREE.Vector3[] = [];

  // ---- Far stars (the nebula hides most of them) ----
  const dirTmp = new THREE.Vector3();
  {
    const n = 700;
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const d = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      const a = rnd() * Math.PI * 2;
      const e = Math.asin(rnd() * 2 - 1);
      d.set(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e));
      pos.set([d.x * 700, d.y * 700, d.z * 700], i * 3);
      const b = 0.6 + rnd() * 0.6;
      const tint = rnd();
      col.set(tint < 0.4 ? [b * 0.8, b * 0.88, b] : tint < 0.55 ? [b, b * 0.85, b * 0.7] : [b, b, b], i * 3);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    sg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const stars = new THREE.Points(sg, disposable(new THREE.PointsMaterial({ size: 2, sizeAttenuation: false, vertexColors: true, fog: false, depthWrite: false, depthTest: false, toneMapped: false })));
    stars.renderOrder = -20;
    stars.frustumCulled = false;
    stars.onBeforeRender = (_r, _s, cam) => {
      stars.position.copy(root.worldToLocal(cam.getWorldPosition(dirTmp)));
      stars.updateMatrixWorld();
    };
    root.add(stars);
  }

  // ---- Shared sprite materials and helpers ----
  const spriteMat = (map: THREE.Texture, hex: number, k: number, fog = false) => disposable(new THREE.SpriteMaterial({
    map, color: new THREE.Color(hex).multiplyScalar(k), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, fog,
  }));
  const sprite = (mat: THREE.SpriteMaterial, p: THREE.Vector3, size: number, order = 3) => {
    const s = new THREE.Sprite(mat);
    s.position.copy(p);
    s.scale.setScalar(size);
    s.renderOrder = order;
    root.add(s);
    return s;
  };
  const flowMat = (hex: number, k: number, rep: number, speed: number, alongY: boolean) => disposable(new THREE.ShaderMaterial({
    uniforms: { map: { value: streamTexture() }, time, color: { value: new THREE.Color(hex).multiplyScalar(k) }, prm: { value: v3(rep, speed, alongY ? 1 : 0) } },
    vertexShader: FLOW_VERT,
    fragmentShader: FLOW_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  }));
  /** Glowing streams along curves, all in one mesh (gas flows towards each curve's start). */
  const flows: THREE.BufferGeometry[] = [];
  const pinkFlows: THREE.BufferGeometry[] = [];
  const flowTube = (pts: THREE.Vector3[], r: number, pink = false) => {
    (pink ? pinkFlows : flows).push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, r, 8, false));
  };
  /** A key light from one side (coloured), for the solid things. */
  const light = (hex: number, power: number, dir: THREE.Vector3) => {
    const l = new THREE.DirectionalLight(hex, power);
    l.position.copy(dir).normalize().multiplyScalar(100);
    root.add(l, l.target);
  };

  // ---- Alien ships (tankers and scoops), merged into the scenery ----
  const mg = new Merger();
  const pm = new THREE.Matrix4();
  const pq = new THREE.Quaternion();
  const mtmp = new THREE.Matrix4();
  const ALONG_Z = new THREE.Euler(Math.PI / 2, 0, 0);
  const FLAT = new THREE.Euler(Math.PI / 2, 0, 0);
  /** An alien ship at `at` heading along `fwd`, `s` times life size. Returns the mouth of its hose or scoop. */
  const alienShip = (at: THREE.Vector3, fwd: THREE.Vector3, s: number, side: number, type: 'tanker' | 'scoop') => {
    const M = new THREE.Matrix4().lookAt(at, at.clone().sub(fwd), UP);
    M.scale(v3(s, s, s));
    M.setPosition(at);
    const part = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rot: THREE.Euler | null, sx: number, sy: number, sz: number) => {
      if (rot) pq.setFromEuler(rot);
      else pq.identity();
      pm.compose(v3(x, y, z), pq, v3(sx, sy, sz));
      mg.addMatrix(geo, mat, mtmp.multiplyMatrices(M, pm));
    };
    const lamp = (x: number, y: number, z: number) => lamps.push(v3(x, y, z).applyMatrix4(M));
    if (type === 'tanker') {
      part(cylG(1, 1, 20), am.hull, 0, 0, 0, ALONG_Z, 4.2, 22, 4.2);
      part(sphG(20), am.hull, 0, 0, 11, null, 4.2, 4.2, 7);
      part(sphG(20), am.dark, 0, 0, -11, null, 4.2, 4.2, 4);
      part(cylG(0.7, 1, 16), am.dark, 0, 0, -14.5, ALONG_Z, 3.2, 4, 3.2);
      part(cylG(1, 1, 16), am.green, 0, 0, -16.6, ALONG_Z, 2.5, 0.3, 2.5);
      for (const z of [6, -1, -8]) {
        part(sphG(16), am.tank, 0, 5.4, z, null, 3.6, 3.6, 3.6);
        part(torG(0.06, 32), am.greenDim, 0, 5.4, z, FLAT, 3.65, 3.65, 3.65);
      }
      part(cylG(1, 1, 12), am.tank, 0, -4.6, 0, ALONG_Z, 2.6, 24, 2.6);
      part(domeG(16), am.glass, 0, 2.8, 10, null, 2.4, 1.8, 3.4);
      for (const sx of [-1, 1]) {
        part(boxG(), am.mid, sx * 7, 0, -9, null, 7, 0.6, 5);
        part(boxG(), am.green, sx * 4.15, 0.6, 0, null, 0.3, 0.5, 18);
        lamp(sx * 10.5, 0, -9);
      }
      part(boxG(), am.mid, 0, 7.5, -12, null, 0.6, 5, 4);
      lamp(0, 10.2, -12);
      lamp(0, 0, 18.5);
      // The hose coupling on the side, away from the path.
      part(cylG(1, 1, 12), am.dark, side * 5.2, 1, 3, new THREE.Euler(0, 0, Math.PI / 2), 1.7, 3, 1.7);
      part(torG(0.18, 16), am.green, side * 6.7, 1, 3, new THREE.Euler(0, Math.PI / 2, 0), 1.7, 1.7, 1.7);
      return v3(side * 6.8, 1, 3).applyMatrix4(M);
    }
    // A scoop: a saucer with a big funnel at the front.
    part(sphG(20), am.hull, 0, 0, 0, null, 7, 2.2, 7);
    part(domeG(16), am.glass, 0, 1.6, -1, null, 2.8, 2, 2.8);
    part(torG(0.06, 40), am.green, 0, 0, 0, FLAT, 7.05, 7.05, 7.05);
    part(cylG(1, 0.4, 16), am.mid, 0, -0.6, 8, ALONG_Z, 3.6, 6, 3.6);
    part(torG(0.12, 24), am.green, 0, -0.6, 11, null, 3.6, 3.6, 3.6);
    part(cylG(1, 1, 12), am.dark, 0, -0.6, -7.5, ALONG_Z, 2, 3, 2);
    lamp(7.4, 0, 0);
    lamp(-7.4, 0, 0);
    lamp(0, 0, -9.4);
    return v3(0, -0.6, 11.5).applyMatrix4(M);
  };
  /**
   * A tanker beside the path at z, its hose curving out (away from the path) to a cloud
   * it is sucking dry; the gas runs back along the hose.
   */
  const tanker = (z: number, side: number, dy: number, s: number) => {
    const at = beside(z, side * (40 + s * 6), dy);
    const f = frame(uAtZ(z));
    const fwd = f.t.clone().setY(0).normalize();
    const out = f.n.clone().multiplyScalar(side);
    const noz = alienShip(at, fwd, s, side, 'tanker');
    const target = noz.clone().addScaledVector(out, 46 + rnd() * 16).add(v3(0, 12 + rnd() * 12, (rnd() - 0.5) * 30));
    const pts = [noz, noz.clone().addScaledVector(out, 10).add(v3(0, -4, 0)), noz.clone().lerp(target, 0.6).add(v3(0, -6, 0)), target];
    const curve = new THREE.CatmullRomCurve3(pts);
    mg.addMatrix(new THREE.TubeGeometry(curve, 40, 0.85 * s, 8, false), am.mid, new THREE.Matrix4());
    flowTube(pts, 1.3 * s);
    // The intake at the hose's end, turned to the cloud.
    const dir = curve.getTangentAt(1);
    mg.add(openCylG(1, 0.35, 14), am.dark, target.clone().addScaledVector(dir, 1.5 * s), new THREE.Quaternion().setFromUnitVectors(UP, dir), v3(3.2 * s, 4 * s, 3.2 * s));
    mg.add(torG(0.12, 24), am.green, target.clone().addScaledVector(dir, 3.5 * s), new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), dir), 3.2 * s);
    // The cloud it is eating: bright, being pulled in.
    const cc = target.clone().addScaledVector(dir, 16);
    puff(cc, 34, PINK, 0.5, 0);
    puff(cc.clone().add(v3(8, 6, -6)), 44, MAGENTA, 0.3, 2);
    puff(target.clone().addScaledVector(dir, 6), 16, NEON_GREEN, 0.55, 3);
    puff(cc.clone().addScaledVector(out, 14), 58, ROSE, 0.22, 3);
    keepOut.push({ p: at, r: 30 * s }, { p: target, r: 18 });
  };

  // ---- Keep-out zones for the drifting dust balls (big things placed per mission) ----
  const keepOut: { p: THREE.Vector3; r: number }[] = [];
  const clearR = 26;

  // ---- Per-mission set pieces ----
  if (kind === 'nursery') nursery();
  if (kind === 'colors') colors();
  if (kind === 'trapezium') trapezium();
  if (kind === 'babies') babies();
  if (kind === 'harvester') harvester();

  // ---- Drifting dark globules, slowly tumbling ----
  const tumblers: Tumbler[] = [];
  {
    const density = { nursery: 0.4, colors: 0.25, trapezium: 0.35, babies: 0.3, harvester: 0.25 }[kind];
    const tints = kind === 'trapezium' ? [0x5a5e72, 0x464a5e, 0x6a7088] : [0x4a3a46, 0x3a2e3c, 0x54403e, 0x342a3a];
    const reject = (p: THREE.Vector3, r: number) => {
      if (pathDist(p) < clearR + r * 1.25) return true;
      if (p.distanceTo(BOSS) < 70 + r) return true;
      for (const k of keepOut) if (p.distanceTo(k.p) < k.r + r) return true;
      return false;
    };
    const mat = disposable(new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.9, metalness: 0, emissive: 0x0c0610 }));
    for (let v = 0; v < 3; v++) {
      const spots: { p: THREE.Vector3; s: number }[] = [];
      let tries = 0;
      const want = Math.round(40 * density);
      while (spots.length < want && tries++ < want * 25) {
        const f = frame(-40 / len + rnd() * (1 + 120 / len));
        const s = rnd() < 0.06 ? 3.5 + rnd() * 4 : 0.5 + rnd() ** 2.5 * 2.5;
        const a = rnd() * Math.PI * 2;
        const r = 4 + s * 1.3 + rnd() ** 1.5 * 150;
        const p = f.p.clone().addScaledVector(f.n, Math.cos(a) * r).addScaledVector(f.up, Math.sin(a) * r * 0.7);
        if (reject(p, s)) continue;
        spots.push({ p, s });
      }
      const im = new THREE.InstancedMesh(lumpGeo(v), mat, spots.length);
      im.castShadow = false;
      im.receiveShadow = false;
      const items = spots.map(({ p, s }, i) => {
        im.setColorAt(i, C.setHex(tints[Math.floor(rnd() * tints.length)]).multiplyScalar(0.85 + rnd() * 0.3));
        return {
          p, s,
          q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6)),
          axis: v3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(),
          spin: (0.05 + rnd() * 0.3) / Math.sqrt(1 + s * 0.4),
          bob: v3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(0.5 + rnd()),
          w: 0.1 + rnd() * 0.2,
          ph: rnd() * 6,
        };
      });
      tumblers.push({ mesh: im, items });
      root.add(im);
    }
  }

  // ---- Build what the set pieces collected ----
  mg.build(root);
  if (flows.length) {
    const fm = new THREE.Mesh(mergeGeometries(flows)!, flowMat(GREEN, 0.9, 5, 0.45, false));
    fm.renderOrder = 4;
    root.add(fm);
  }
  if (pinkFlows.length) {
    const fm = new THREE.Mesh(mergeGeometries(pinkFlows)!, flowMat(0xff6ab8, 0.9, 4, 0.5, false));
    fm.renderOrder = 4;
    root.add(fm);
  }
  for (const p of lamps) sparks.add(p, C.setHex(GREEN), 1.6, 3, rnd(), true);
  if (sparks.pos.length) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(sparks.pos, 3));
    geo.setAttribute('tint3', new THREE.Float32BufferAttribute(sparks.col, 3));
    geo.setAttribute('tw', new THREE.Float32BufferAttribute(sparks.tw, 3));
    const mat = disposable(new THREE.ShaderMaterial({
      uniforms: { map: { value: sparkleTexture() }, time, scale: { value: 400 } },
      vertexShader: SPARK_VERT,
      fragmentShader: SPARK_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    const pts = new THREE.Points(geo, mat);
    pts.frustumCulled = false;
    pts.renderOrder = 5;
    const sz = new THREE.Vector2();
    pts.onBeforeRender = (r, _s, cam) => {
      r.getDrawingBufferSize(sz);
      mat.uniforms.scale.value = (cam as THREE.PerspectiveCamera).projectionMatrix.elements[5] * sz.y * 0.5;
    };
    root.add(pts);
  }
  if (glowClouds.count) root.add(glowClouds.build(cloudMat(THREE.AdditiveBlending, 520, 860), 2));
  if (dustClouds.count) root.add(dustClouds.build(cloudMat(THREE.NormalBlending, 480, 860, 0.62), 3));

  // ---- Glowing dust streaking past (kept round the camera, flowing backwards) ----
  const dustTint: [number, number, number][] = kind === 'trapezium'
    ? [[0.8, 0.95, 1.4], [1.0, 1.05, 1.3]]
    : kind === 'colors' ? [[1.4, 0.5, 0.95], [0.5, 1.4, 0.8]] : [[1.4, 0.6, 1.0], [0.6, 1.25, 1.15]];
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
    const b = 0.35 + rnd() * 0.6;
    const tint = dustTint[rnd() < 0.4 ? 1 : 0];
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
  const MOTES = 200;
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
    map: sparkleTexture(), color: new THREE.Color().setRGB(dustTint[1][0], dustTint[1][1], dustTint[1][2]).multiplyScalar(0.45), size: 0.4, transparent: true, opacity: 0.8,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  })));
  motePoints.frustumCulled = false;
  root.add(motePoints);

  // ==== 1031: the star nursery =========================================================
  function nursery() {
    light(0xff7ab8, 1.3, v3(-0.6, 0.5, 0.3));
    // The cave mouth: a wall of cloud across the way in, with a hole round the path.
    const wallZ = -120;
    const f = frame(uAtZ(wallZ));
    for (let i = 0; i < 200; i++) {
      const a = rnd() * Math.PI * 2;
      const r = 44 + rnd() ** 1.5 * 240;
      const size = Math.min(26 + (r - 44) * 0.55 + rnd() * 18, 140);
      if (r - size * 0.42 < 30) continue;
      const p = f.p.clone().addScaledVector(f.n, Math.cos(a) * r).addScaledVector(f.up, Math.sin(a) * r * 0.85).addScaledVector(f.t, (rnd() - 0.5) * 30 - r * 0.2);
      const inner = r < 80;
      const hex = inner ? [GOLD, ROSE, 0xffd28a, PINK][Math.floor(rnd() * 4)] : [PINK, MAGENTA, PINK, VIOLET, ROSE][Math.floor(rnd() * 5)];
      puff(p, size, hex, inner ? 0.6 : 0.3 + rnd() * 0.2);
    }
    // Dark dust thick round the outside of the mouth, so the hole glows.
    for (let i = 0; i < 120; i++) {
      const a = rnd() * Math.PI * 2;
      const r = 95 + rnd() * 190;
      const p = f.p.clone().addScaledVector(f.n, Math.cos(a) * r).addScaledVector(f.up, Math.sin(a) * r * 0.85).addScaledVector(f.t, 20 + rnd() * 40 - r * 0.2);
      smudge(p, 60 + r * 0.35);
    }
    // A teal-white glow through the hole, from the stars inside.
    for (let i = 0; i < 10; i++) puff(beside(wallZ - 90 - rnd() * 140, (rnd() - 0.5) * 140, (rnd() - 0.5) * 80), 110 + rnd() * 80, i % 2 ? TEAL : ICE, 0.16, 3);
    // Inside: open gas and newborn stars everywhere.
    field(70, 40, 230, 45, 110, [[PINK, 0.3], [MAGENTA, 0.24], [TEAL, 0.24], [GOLD, 0.2], [ROSE, 0.26]], false, uAtZ(wallZ - 40), 1.3);
    field(40, 70, 260, 60, 120, [], true, uAtZ(wallZ - 40), 1.3);
    for (let i = 0; i < 260; i++) {
      const g = frame(uAtZ(wallZ - 20) + rnd() * 0.85);
      const a = rnd() * Math.PI * 2;
      const r = 22 + rnd() ** 1.3 * 260;
      babyStar(g.p.clone().addScaledVector(g.n, Math.cos(a) * r).addScaledVector(g.up, Math.sin(a) * r * 0.75), 0.8 + rnd() ** 3 * 3.5);
    }
    // A few brighter newborn stars with halos and spikes.
    const halo = spriteMat(softTexture(), 0xbfd8ff, 0.8);
    const spike = spriteMat(sparkleTexture(), 0xe0ecff, 1.6);
    const big: THREE.Sprite[] = [];
    for (let i = 0; i < 7; i++) {
      const p = beside(wallZ - 60 - i * 60 - rnd() * 30, (i % 2 ? 1 : -1) * (50 + rnd() * 90), (rnd() - 0.3) * 90);
      sprite(halo, p, 22 + rnd() * 16);
      big.push(sprite(spike, p, 14 + rnd() * 10));
      puff(p, 70, TEAL, 0.18, 3);
    }
    updaters.push((_dt, t) => {
      for (let i = 0; i < big.length; i++) big[i].material.rotation = Math.sin(t * 0.3 + i) * 0.2;
    });
    // Gas tankers along the way, sucking at the clouds.
    tanker(-215, -1, 4, 1);
    tanker(-320, 1, -6, 1.1);
    tanker(-430, -1, 12, 0.95);
    // Behind, at the start, the wall's near side glows too.
    field(26, 30, 160, 50, 100, [[PINK, 0.26], [MAGENTA, 0.22], [GOLD, 0.2]], false, -0.12, uAtZ(wallZ + 30));
  }

  // ==== 1033: clouds of colour =========================================================
  function colors() {
    light(0xff5ab0, 1.5, v3(-1, 0.4, 0.2));
    light(0x50ffa0, 1.3, v3(1, 0.2, -0.2));
    const pinks: [number, number][] = [[PINK, 0.36], [MAGENTA, 0.3], [ROSE, 0.3], [0xff3ad0, 0.32]];
    const greens: [number, number][] = [[NEON_GREEN, 0.32], [TEAL, 0.3], [0x6aff5a, 0.26], [0x2affd0, 0.28]];
    // Thick banks on both sides, all the way.
    for (let z = 40; z > -600; z -= 7) {
      for (const side of [-1, 1]) {
        const pal = side < 0 ? (rnd() < 0.85 ? pinks : greens) : (rnd() < 0.85 ? greens : pinks);
        const [hex, k] = pal[Math.floor(rnd() * pal.length)];
        const s = 26 + rnd() ** 1.5 * 70;
        const p = beside(z, side * s, (rnd() - 0.5) * 70);
        if (nearBoss(p, 50)) continue;
        const size = 40 + rnd() * 50;
        puff(p, size, hex, k * (0.75 + rnd() * 0.45), -1, rnd() < 0.3 ? 0.08 + rnd() * 0.08 : 0);
        // Lightning deep inside, now and then.
        if (rnd() < 0.18) puff(p.clone().add(v3(side * 10, (rnd() - 0.5) * 10, 0)), 22 + rnd() * 18, side < 0 ? 0xffc8f0 : 0xd0ffe8, 0.05, 3, 0.9 + rnd() * 0.1);
      }
    }
    // Further out: more banks, darker dust between them for depth.
    field(70, 80, 240, 70, 130, [...pinks, ...greens, [VIOLET, 0.3], [GOLD, 0.24]]);
    for (let z = 40; z > -600; z -= 24) {
      for (const side of [-1, 1]) smudge(beside(z, side * (100 + rnd() * 120), (rnd() - 0.5) * 90), 80 + rnd() * 60);
    }
    // Wisps drifting across the path, above and below it.
    for (let i = 0; i < 26; i++) {
      const z = 10 - i * 21 - rnd() * 10;
      const p = beside(z, (rnd() - 0.5) * 40, (rnd() < 0.5 ? 1 : -1) * (9 + rnd() * 16));
      if (nearBoss(p, 50)) continue;
      glowClouds.add(p, 40 + rnd() * 40, C.setHex(rnd() < 0.5 ? 0xff6ad0 : 0x6affb0), 0.28, 1, (rnd() - 0.5) * 0.5, (rnd() - 0.5) * 0.01, 0, v3(14, 2, 0));
    }
    // Sparkling stars caught in the clouds.
    for (let i = 0; i < 120; i++) {
      const g = frame(rnd() * 1.1);
      const side = rnd() < 0.5 ? -1 : 1;
      babyStar(g.p.clone().addScaledVector(g.n, side * (30 + rnd() * 150)).add(v3(0, (rnd() - 0.5) * 120, 0)), 0.8 + rnd() ** 3 * 3);
    }
  }

  // ==== 1039: the Trapezium ============================================================
  function trapezium() {
    const Cn = v3(120, 75, -700);
    const mid = frame(0.6).p;
    const toPath = mid.clone().sub(Cn).normalize();
    light(0xd4e6ff, 2.2, Cn.clone().sub(frame(0.5).p));
    // The four stars, in their lopsided square.
    const stars: [number, number, number, number][] = [[0, 0, 0, 16], [-50, 24, 14, 11], [28, 48, -18, 10], [-14, -40, 10, 10.5]];
    const glowIn = spriteMat(softTexture(), 0xf0f6ff, 2.2);
    const glowMid = spriteMat(softTexture(), 0xa8c8ff, 0.32);
    const glowOut = spriteMat(softTexture(), 0x7aa4ff, 0.12);
    const spikes = spriteMat(sparkleTexture(), 0xe8f0ff, 0.7);
    const rays: THREE.Sprite[] = [];
    stars.forEach(([x, y, z, R], i) => {
      const p = Cn.clone().add(v3(x, y, z));
      sprite(glowIn, p, R * 2.4, 6);
      sprite(glowMid, p, R * 3.6, 6);
      sprite(glowOut, p, R * 7.5, 6);
      sprite(spikes, p, R * 7, 6);
      const rm = spriteMat(raysTexture(), 0xd8e8ff, 0.4);
      rm.rotation = i * 0.9;
      rays.push(sprite(rm, p, R * 15, 6));
    });
    // The glare over the whole group.
    const glare = sprite(spriteMat(softTexture(), 0x9cc0ff, 0.07), Cn, 420, 6);
    updaters.push((dt, t) => {
      for (let i = 0; i < rays.length; i++) rays[i].material.rotation += (i % 2 ? 0.03 : -0.022) * dt;
      glare.scale.setScalar(420 + 25 * Math.sin(t * 0.7));
    });
    // The hollow they have blown in the gas: a bowl of cloud round them, open towards the path,
    // bright blue-white on the inside, pink further out.
    const shell = new CloudLayer(0.65);
    const d = new THREE.Vector3();
    for (let i = 0; i < 110; i++) {
      d.set(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1);
      if (d.lengthSq() > 1 || d.lengthSq() < 0.01) continue;
      d.normalize();
      const facing = d.dot(toPath);
      if (facing > 0.45 || facing < -0.55) continue;
      const rim = facing > 0.1;
      const outer = rnd() < 0.35;
      const r = (outer ? 200 : 130) + rnd() * 50;
      const p = Cn.clone().addScaledVector(d, r);
      if (pathDist(p) < 40) continue;
      const hex = outer ? [PINK, MAGENTA, ROSE][Math.floor(rnd() * 3)] : rim ? [ICE, TEAL, GOLD][Math.floor(rnd() * 3)] : [0x7fb8ff, 0x9fd8ff, TEAL][Math.floor(rnd() * 3)];
      shell.add(p, 90 + rnd() * 80, C.setHex(hex), outer ? 0.18 : rim ? 0.26 : 0.14, [0, 2, 3][Math.floor(rnd() * 3)], rnd() * 6.3, (rnd() - 0.5) * 0.01, 0, drift(100));
    }
    root.add(shell.build(cloudMat(THREE.AdditiveBlending, 760, 895), 2));
    // Gas all round the path, lit blue-white and teal, with some pink further off.
    field(80, 34, 220, 45, 110, [[ICE, 0.26], [TEAL, 0.26], [0x9fd8ff, 0.26], [PINK, 0.2], [MAGENTA, 0.16]]);
    field(30, 80, 240, 70, 120, [], true);
    for (let i = 0; i < 160; i++) {
      const g = frame(rnd() * 1.15);
      const a = rnd() * Math.PI * 2;
      const r = 24 + rnd() ** 1.3 * 240;
      babyStar(g.p.clone().addScaledVector(g.n, Math.cos(a) * r).addScaledVector(g.up, Math.sin(a) * r * 0.75), 0.8 + rnd() ** 3 * 3);
    }
    // More small young stars thick round the four.
    for (let i = 0; i < 70; i++) {
      d.set(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize();
      babyStar(Cn.clone().addScaledVector(d, 30 + rnd() * 110), 2 + rnd() * 4, 1.2);
    }
    keepOut.push({ p: Cn, r: 120 });
  }

  // ==== 1049: baby suns ================================================================
  function babies() {
    const toTrap = v3(0.6, 0.25, -0.75).normalize();
    light(0xcfe8ff, 1.8, toTrap);
    const discMat = disposable(new THREE.MeshBasicMaterial({ map: discTexture(), transparent: true, depthWrite: false, side: THREE.DoubleSide, color: new THREE.Color(1.5, 1.3, 1.2) }));
    const jetMat = disposable(new THREE.MeshBasicMaterial({ map: fadeTexture(), color: new THREE.Color(0x9fd0ff).multiplyScalar(0.22), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    const starCore = spriteMat(softTexture(), 0xfff4d8, 3, true);
    const starGlow = spriteMat(softTexture(), 0xffb060, 0.9, true);
    const starSpike = spriteMat(sparkleTexture(), 0xfff0d0, 1.8, true);
    const discs: { m: THREE.Mesh; w: number }[] = [];
    const list: [number, number, number, number][] = [[-60, -1, 52, 15], [-130, 1, 76, 24], [-200, -1, 120, 36], [-265, 1, 48, 16], [-330, -1, 74, 28], [-400, 1, 140, 46], [-470, -1, 58, 20], [-610, 1, 105, 50]];
    list.forEach(([z, side, dist, R], i) => {
      const p = beside(z, side * dist, (i % 3 - 1) * 22 + (rnd() - 0.5) * 20);
      if (pathDist(p) < R + 24) p.addScaledVector(v3(side, 0, 0), R + 24 - pathDist(p));
      const g = new THREE.Group();
      g.position.copy(p);
      // Tilted, so some are seen nearly face-on and some nearly edge-on.
      g.quaternion.setFromEuler(new THREE.Euler(-0.35 - rnd() * 0.75, (rnd() - 0.5) * 1.2, rnd() * 3));
      const disc = new THREE.Mesh(cg('ring', () => new THREE.RingGeometry(0.16, 1, 64, 1)), discMat);
      disc.scale.setScalar(R);
      disc.renderOrder = 4;
      g.add(disc);
      const jets = new THREE.Mesh(jetsG(), jetMat);
      jets.scale.set(R * 0.7, R * 0.7, R * 2.2);
      jets.renderOrder = 4;
      g.add(jets);
      root.add(g);
      const cs = sprite(starCore, p, R * 0.3, 5);
      sprite(starGlow, p, R * 0.9, 5);
      const sp = sprite(starSpike, p, R * 0.8, 5);
      puff(p.clone().addScaledVector(toTrap, R * 0.45), R * 3, 0xff6aa0, 0.28, 3);
      puff(p.clone().addScaledVector(toTrap, -R * 0.8), R * 4.5, [PINK, ROSE, MAGENTA][i % 3], 0.18, 3);
      discs.push({ m: disc, w: (0.08 + rnd() * 0.1) * (1 + 10 / R) });
      updaters.push((_dt, t) => {
        cs.scale.setScalar(R * (0.28 + 0.05 * Math.sin(t * 2.3 + i)));
        sp.material.rotation = Math.sin(t * 0.4 + i) * 0.1;
      });
      keepOut.push({ p, r: R * 1.3 + 8 });
      // Alien scoop ships at some of them.
      if (i % 3 === 1 && z > -520) {
        const edge = p.clone().add(v3(-side * R * 0.7, R * 0.2, 0));
        const at = edge.clone().add(v3(-side * 24, 12, 18));
        if (pathDist(at) < 24) at.add(v3(side * (24 - pathDist(at)), 0, 0));
        const fwd = edge.clone().sub(at).normalize();
        const mouth = alienShip(at, fwd, 1.4, 1, 'scoop');
        flowTube([edge, edge.clone().lerp(mouth, 0.5).add(v3(0, 2, 0)), mouth], 1.6);
        puff(edge, 22, GOLD, 0.35, 3);
        keepOut.push({ p: at, r: 14 });
      }
    });
    updaters.push((dt) => {
      for (const d of discs) d.m.rotation.z += d.w * dt;
    });
    field(85, 34, 230, 45, 110, [[PINK, 0.28], [MAGENTA, 0.22], [TEAL, 0.24], [GOLD, 0.2], [VIOLET, 0.2]]);
    field(35, 70, 240, 60, 120, [], true);
    for (let i = 0; i < 160; i++) {
      const g = frame(rnd() * 1.15);
      const a = rnd() * Math.PI * 2;
      const r = 26 + rnd() ** 1.3 * 240;
      babyStar(g.p.clone().addScaledVector(g.n, Math.cos(a) * r).addScaledVector(g.up, Math.sin(a) * r * 0.75), 0.8 + rnd() ** 3 * 3);
    }
  }

  // ==== 1051: the Nebula Harvester =====================================================
  function harvester() {
    light(0x7affa0, 1.2, v3(0.2, 0.5, -1));
    light(0xff6ab0, 1.0, v3(-1, 0.3, 0.4));
    // The ring mouth behind the boss, facing the path, so he is framed in it.
    const S = v3(BOSS.x, BOSS.y + 9, BOSS.z - 60);
    const R = 72;
    keepOut.push({ p: S, r: 260 });
    mg.add(torG(0.11, 96), am.dark, S, null, R);
    mg.add(torG(0.014, 96), am.green, S.clone().add(v3(0, 0, R * 0.1)), null, R * 0.97);
    mg.add(torG(0.02, 96), am.greenDim, S, null, R * 0.885);
    mg.add(torG(0.014, 96), am.greenDim, S.clone().add(v3(0, 0, R * 0.07)), null, R * 1.1);
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const dir = v3(Math.cos(a), Math.sin(a), 0);
      const rot = new THREE.Euler(0, 0, a - Math.PI / 2);
      mg.add(boxG(), k % 2 ? am.hull : am.mid, S.clone().addScaledVector(dir, R * 1.08), rot, v3(R * 0.2, R * 0.16, R * 0.3));
      mg.add(boxG(), am.green, S.clone().addScaledVector(dir, R * 1.08).add(v3(0, 0, R * 0.152)), rot, v3(R * 0.14, R * 0.025, R * 0.02));
      lamps.push(S.clone().addScaledVector(dir, R * 1.22).add(v3(0, 0, 4)));
    }
    // The vortex in the mouth, where the gas is drawn in.
    const swirl = new THREE.Mesh(cg('disc48', () => new THREE.CircleGeometry(1, 48)), disposable(new THREE.ShaderMaterial({
      uniforms: { map: { value: swirlTexture() }, time },
      vertexShader: FLOW_VERT,
      fragmentShader: SWIRL_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })));
    swirl.position.copy(S).add(v3(0, 0, -14));
    swirl.scale.setScalar(R * 0.92);
    swirl.renderOrder = 1;
    root.add(swirl);
    const heart = sprite(spriteMat(softTexture(), GREEN, 0.9), S.clone().add(v3(0, 0, -20)), 70, 1);
    // The machine behind it: a great dark hull tapering away, ringed with green lights.
    const back = new THREE.Euler(Math.PI / 2, 0, 0);
    const B0 = S.z - 20;
    mg.add(cylG(1, 0.9, 32), am.hull, v3(S.x, S.y, B0 - 30), back, v3(R * 0.95, 60, R * 0.95));
    mg.add(cylG(0.9, 0.55, 32), am.hull, v3(S.x, S.y, B0 - 95), back, v3(R * 0.95, 70, R * 0.95));
    mg.add(cylG(0.55, 0.2, 24), am.dark, v3(S.x, S.y, B0 - 160), back, v3(R * 0.95, 60, R * 0.95));
    for (let k = 0; k < 5; k++) {
      const z = B0 - 8 - k * 30;
      const rr = R * 0.95 * (k < 2 ? 1 - k * 0.05 : 0.9 - (k - 1) * 0.11);
      mg.add(torG(0.05, 64), am.dark, v3(S.x, S.y, z), null, rr * 1.02);
      mg.add(torG(0.012, 64), k % 2 ? am.greenDim : am.green, v3(S.x, S.y, z + 2.5), null, rr * 1.04);
    }
    // Spines and towers on top.
    for (let k = 0; k < 6; k++) {
      const a = Math.PI / 2 + (k - 2.5) * 0.32;
      const base = v3(S.x + Math.cos(a) * R * 0.85, S.y + Math.sin(a) * R * 0.85, B0 - 40 - k * 14);
      const tip = base.clone().add(v3(Math.cos(a) * 36, Math.sin(a) * 36, -10));
      mg.rod(am.dark, base, tip, 2.4);
      mg.add(sphG(10), am.green, tip, null, 2.6);
    }
    // Long intake arms reaching out all round, each ending in a funnel that pulls in a stream of gas.
    const gas = flowMat(0xff6ab8, 0.5, 2.5, 0.35, true);
    const gasGreen = flowMat(0x6affa0, 0.42, 2.5, 0.42, true);
    const streamGeo = cg('streamCone', () => new THREE.CylinderGeometry(1, 0.12, 1, 20, 1, true));
    const N = 7;
    for (let k = 0; k < N; k++) {
      const a = (k / N) * Math.PI * 2 + 0.25;
      const radial = v3(Math.cos(a), Math.sin(a) * 0.8, 0);
      const base = S.clone().addScaledVector(radial, R * 0.9).add(v3(0, 0, -40));
      const mouth = S.clone().addScaledVector(radial, 230 + (k % 3) * 40).add(v3(0, 0, 70 + (k % 2) * 40));
      if (pathDist(mouth) < 60) mouth.addScaledVector(radial, 60);
      const elbow = base.clone().lerp(mouth, 0.5).addScaledVector(radial, 20).add(v3(0, 0, -30));
      mg.rod(am.mid, base, elbow, 5, 10);
      mg.rod(am.mid, elbow, mouth, 4, 10);
      mg.add(sphG(14), am.dark, elbow, null, 7);
      mg.rod(am.green, base.clone().addScaledVector(radial, 5).add(v3(0, 0, 4)), elbow.clone().addScaledVector(radial, 5).add(v3(0, 0, 4)), 0.6);
      mg.rod(am.green, elbow.clone().addScaledVector(radial, 4.5).add(v3(0, 0, 4)), mouth.clone().addScaledVector(radial, 4.5).add(v3(0, 0, 4)), 0.5);
      lamps.push(elbow.clone().addScaledVector(radial, 9));
      // The funnel at its end, opening outwards (away from the machine).
      const out = mouth.clone().sub(elbow).normalize().lerp(radial, 0.5).normalize();
      const qOut = new THREE.Quaternion().setFromUnitVectors(UP, out);
      mg.add(openCylG(1, 0.25, 20), am.mid, mouth.clone().addScaledVector(out, 14), qOut, v3(24, 30, 24));
      mg.add(torG(0.08, 40), am.green, mouth.clone().addScaledVector(out, 29), new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), out), 24);
      mg.add(torG(0.12, 32), am.dark, mouth.clone().addScaledVector(out, 4), new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), out), 9);
      lamps.push(mouth.clone().addScaledVector(out, 30));
      // The stream of gas being pulled into it: wide far out, narrowing into the funnel.
      const sLen = 190;
      const st = new THREE.Mesh(streamGeo, k % 3 === 2 ? gasGreen : gas);
      st.position.copy(mouth).addScaledVector(out, 26 + sLen / 2);
      st.quaternion.copy(qOut);
      st.scale.set(48, sLen, 48);
      st.renderOrder = 4;
      root.add(st);
      // The clouds it is eating.
      const far = mouth.clone().addScaledVector(out, 26 + sLen);
      puff(far, 150, k % 3 === 2 ? TEAL : PINK, 0.3, 3);
      puff(far.clone().addScaledVector(out, -60), 90, k % 2 ? MAGENTA : ROSE, 0.3);
      puff(mouth.clone().addScaledVector(out, 40), 46, k % 3 === 2 ? NEON_GREEN : 0xff8ad0, 0.4, 3);
    }
    // Streams of glowing gas curling in from both sides, into the mouth.
    for (const [sx, sy] of [[-1, 0.5], [1, 0.3], [-1, -0.6], [1, -0.8]]) {
      const from = S.clone().add(v3(sx * 260, sy * 150, 120));
      flowTube([from, S.clone().add(v3(sx * 170, sy * 120, 30)), S.clone().add(v3(sx * R * 1.15, sy * R * 0.6, -6)), S.clone().add(v3(sx * R * 0.3, sy * R * 0.2, -14))], 5, true);
      puff(from, 140, sx < 0 ? PINK : TEAL, 0.28, 3);
      puff(from.clone().add(v3(sx * 40, 30, -40)), 110, MAGENTA, 0.24);
    }
    updaters.push((_dt, t) => {
      heart.scale.setScalar(64 + 14 * Math.sin(t * 2.6) ** 2);
    });
    // The nebula all round, thinner here (it is being eaten).
    field(70, 34, 240, 45, 110, [[PINK, 0.26], [MAGENTA, 0.22], [TEAL, 0.2], [GOLD, 0.18], [VIOLET, 0.2]], false, -0.08, 0.95);
    field(35, 70, 240, 60, 120, [], true, -0.08, 1.0);
    for (let i = 0; i < 140; i++) {
      const g = frame(rnd() * 1.0);
      const a = rnd() * Math.PI * 2;
      const r = 26 + rnd() ** 1.3 * 240;
      babyStar(g.p.clone().addScaledVector(g.n, Math.cos(a) * r).addScaledVector(g.up, Math.sin(a) * r * 0.75), 0.8 + rnd() ** 3 * 3);
    }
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
      time.value += dt;
      const t = time.value;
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
    },
  };
}
