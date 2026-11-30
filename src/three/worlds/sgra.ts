import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { type City, type CityOptions, canvasTex, seeded } from '../city';
import { glow, glowSprite, glowTexture } from '../kit';

/**
 * The centre of the Milky Way, 26,000 light-years from home, and its supermassive black hole,
 * Sagittarius A* (four million Suns heavy; first photographed in 2022 as a glowing orange ring
 * round a dark middle). The sky is crowded with warm golden stars and glowing dust. The black
 * hole is a perfectly black ball (its shadow), a thin bright photon ring hugging it, a wide
 * swirling disc of orange-gold-white gas (whiter and hotter towards the middle, brighter on the
 * side coming towards us), and the far side of the disc bent up over the top and under the
 * bottom by its gravity. Stars near it are smeared into arcs. Nothing is below the flight path,
 * and a tube round the path is kept clear.
 *
 *  1171 (The Crowded Core): the black hole is a small bright ring far ahead. The sky is packed with
 *                        gold stars; huge red giant stars glow near the path, glowing dust drifts
 *                        about, and streamers of gas all flow towards the centre.
 *  1181 (The Racing Stars): closer: a handful of bright stars whip round the black hole on tight
 *                        tilted ellipses, speeding up hugely at the near end (like the real star S2),
 *                        leaving glowing trails.
 *  1187 (The Ring of Fire): the black hole is big, off to the left, its disc swirling; the path runs
 *                        alongside the outer disc with clumps of hot gas streaming past below.
 *                        Everything is lit orange.
 *  1193 (The Edge of the Dark): very close: the black shadow looms huge ahead and above, the bent arcs
 *                        are clear, starlight is smeared into rings round it, rocks and bits of wreck
 *                        spiral in and stretch, and a line of green alien warning buoys marks the edge.
 *  1201 (The Dark Engine): the aliens' machine: a colossal dark ring with spokes and green coils
 *                        hanging over the black hole's pole round the place where the boss waits,
 *                        with glowing streams of energy pulled up out of the disc into it.
 */

export const FOG = 0x0e0805;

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
const XAX = v3(1, 0, 0);
const ZAX = v3(0, 0, 1);

// ---- The sky ------------------------------------------------------------------------

/** The galaxy's flat disc across the panorama: nearly level, with a slight tilt. */
const bandLat = (lon: number) => 0.09 * Math.sin(lon - 0.4);
/** The middle of the galaxy is straight ahead (-Z), a touch to the right. */
const CORE_LON = Math.PI / 2 + 0.05;
/** A direction for a spot on the panorama (matches how the sky picture is wrapped). */
const skyDir = (lon: number, lat: number, out: THREE.Vector3) =>
  out.set(Math.cos(lon - Math.PI) * Math.cos(lat), Math.sin(lat), Math.sin(lon - Math.PI) * Math.cos(lat));
/** How close (0..1) a longitude is to the core, wrapping round. */
const nearCore = (lon: number) => 0.5 + 0.5 * Math.cos(lon - CORE_LON);

/** The panorama: the galactic core, a blaze of golden stars and glowing dust, dark lanes across it. */
export function sky(): THREE.Texture {
  return ct('sky', () => {
    const W = 2048;
    const H = 1024;
    const rnd = seeded(1171);
    const t = canvasTex(W, H, (g) => {
      const base = g.createLinearGradient(0, 0, 0, H);
      base.addColorStop(0, '#060302');
      base.addColorStop(0.5, '#140b06');
      base.addColorStop(1, '#060302');
      g.fillStyle = base;
      g.fillRect(0, 0, W, H);
      const toX = (lon: number) => ((lon / (Math.PI * 2)) % 1 + 1) % 1 * W;
      const toY = (lat: number) => H / 2 - (lat / Math.PI) * H;
      const gauss = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;
      const blob = (x: number, y: number, r: number, col: string, a: number) => {
        const grad = g.createRadialGradient(x, y, 0, x, y, r);
        grad.addColorStop(0, `rgba(${col},${a})`);
        grad.addColorStop(0.5, `rgba(${col},${a * 0.4})`);
        grad.addColorStop(1, `rgba(${col},0)`);
        g.fillStyle = grad;
        for (const dx of [-W, 0, W]) if (x + dx + r > 0 && x + dx - r < W) g.fillRect(x - r + dx, y - r, r * 2, r * 2);
      };
      g.globalCompositeOperation = 'lighter';
      // The bulge: a huge warm glow round the core, and the band of the disc all round.
      const cx = toX(CORE_LON);
      const cy = toY(bandLat(CORE_LON));
      blob(cx, cy, 520, '255,150,80', 0.09);
      blob(cx, cy, 240, '255,190,120', 0.1);
      blob(cx, cy, 80, '255,225,180', 0.14);
      const warm = ['255,190,120', '255,160,90', '255,215,160', '240,140,90'];
      for (let i = 0; i < 420; i++) {
        const core = rnd() < 0.55;
        const lon = core ? CORE_LON + gauss() * 1.3 : rnd() * Math.PI * 2;
        const k = nearCore(lon);
        const lat = bandLat(lon) + gauss() * (0.05 + 0.22 * k ** 2);
        const r = 30 + rnd() * (60 + 110 * k);
        blob(toX(lon), toY(lat), r, warm[Math.floor(rnd() * warm.length)], 0.008 + 0.022 * k);
      }
      // Stars: a blizzard of tiny gold ones, thickest along the band and in the bulge.
      const cols = ['255,226,170', '255,206,140', '255,240,210', '255,182,110', '230,235,255', '255,160,100'];
      const styles: string[] = [];
      for (const c of cols) for (const a of [0.22, 0.36, 0.55, 0.8]) styles.push(`rgba(${c},${a})`);
      const pick = (bias: number) => styles[Math.floor(rnd() * cols.length) * 4 + Math.min(3, Math.floor(rnd() * 3 + bias))];
      for (let i = 0; i < 70000; i++) {
        const v = rnd();
        let lon: number;
        let lat: number;
        if (v < 0.4) {
          lon = CORE_LON + gauss() * 1.1;
          lat = bandLat(lon) + gauss() * 0.3 * (0.4 + nearCore(lon));
        } else if (v < 0.75) {
          lon = rnd() * Math.PI * 2;
          lat = bandLat(lon) + gauss() * (0.06 + 0.12 * nearCore(lon));
        } else {
          lon = rnd() * Math.PI * 2;
          lat = Math.asin(rnd() * 2 - 1);
        }
        g.fillStyle = pick(nearCore(lon) * 0.8);
        g.fillRect(toX(lon), toY(lat), rnd() < 0.9 ? 1 : 2, 1);
      }
      // Dark lanes of dust across the bulge, ragged and branching.
      g.globalCompositeOperation = 'source-over';
      for (let lane = 0; lane < 3; lane++) {
        const off = (lane - 1) * 0.05 + gauss() * 0.02;
        for (let i = 0; i < 260; i++) {
          const lon = CORE_LON + gauss() * 2.2;
          const lat = bandLat(lon) + off + 0.03 * Math.sin(lon * 7 + lane * 2) + gauss() * 0.02;
          const x = toX(lon);
          const y = toY(lat);
          const r = 8 + rnd() * 26 * (0.4 + nearCore(lon));
          const grad = g.createRadialGradient(x, y, 0, x, y, r);
          grad.addColorStop(0, 'rgba(8,4,2,0.3)');
          grad.addColorStop(1, 'rgba(8,4,2,0)');
          g.fillStyle = grad;
          for (const dx of [-W, 0, W]) g.fillRect(x - r + dx, y - r, r * 2, r * 2);
        }
      }
      // Glowing dust: orange and rose clouds along the edges of the lanes.
      g.globalCompositeOperation = 'lighter';
      const dusty = ['255,120,60', '255,90,70', '255,150,80', '220,90,110'];
      for (let i = 0; i < 160; i++) {
        const lon = CORE_LON + gauss() * 1.8;
        const lat = bandLat(lon) + (rnd() < 0.5 ? -1 : 1) * (0.06 + rnd() * 0.12);
        blob(toX(lon), toY(lat), 20 + rnd() * 60, dusty[Math.floor(rnd() * dusty.length)], 0.025 + rnd() * 0.03);
      }
      // Brighter stars with a little glow.
      for (let i = 0; i < 700; i++) {
        const lon = rnd() < 0.6 ? CORE_LON + gauss() * 1.4 : rnd() * Math.PI * 2;
        const lat = rnd() < 0.7 ? bandLat(lon) + gauss() * 0.3 : Math.asin(rnd() * 2 - 1);
        blob(toX(lon), toY(lat), 1.2 + rnd() * 1.6, cols[Math.floor(rnd() * cols.length)], 0.5 + rnd() * 0.4);
      }
      // Dimmed overall, so the glow of the scenery stands out against it.
      g.globalCompositeOperation = 'multiply';
      g.fillStyle = '#a0a0a0';
      g.fillRect(0, 0, W, H);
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

/**
 * Streaks of gas for the disc, wrapping all round, one pattern per colour channel:
 * thin long filaments (red), wider bands (green) and big clumps (blue).
 */
function swirlTexture() {
  return ct('swirl', () => {
    const W = 512;
    const H = 256;
    const t = canvasTex(W, H, (g) => {
      const rnd = seeded(1187);
      g.fillStyle = '#000';
      g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'lighter';
      const streak = (rx: number, ry: number, col: string, a: number) => {
        const x = rnd() * W;
        const y = rnd() * H;
        for (const dx of [-W, 0, W]) {
          for (const dy of [-H, 0, H]) {
            if (x + dx + rx < 0 || x + dx - rx > W || y + dy + ry < 0 || y + dy - ry > H) continue;
            g.save();
            g.translate(x + dx, y + dy);
            g.scale(rx, ry);
            const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1);
            grad.addColorStop(0, `rgba(${col},${a})`);
            grad.addColorStop(0.5, `rgba(${col},${a * 0.45})`);
            grad.addColorStop(1, `rgba(${col},0)`);
            g.fillStyle = grad;
            g.fillRect(-1, -1, 2, 2);
            g.restore();
          }
        }
      };
      for (let i = 0; i < 700; i++) streak(30 + rnd() * 110, 1.2 + rnd() * 3, '255,0,0', 0.3 + rnd() * 0.5);
      for (let i = 0; i < 260; i++) streak(50 + rnd() * 160, 4 + rnd() * 10, '0,255,0', 0.25 + rnd() * 0.45);
      for (let i = 0; i < 90; i++) streak(20 + rnd() * 50, 8 + rnd() * 18, '0,0,255', 0.3 + rnd() * 0.5);
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.NoColorSpace;
    return t;
  });
}

/** Blotches in three sizes, one per colour channel, wrapping: a red giant's churning surface. */
function churnTexture() {
  return ct('churn', () => {
    const W = 512;
    const H = 256;
    const t = canvasTex(W, H, (g) => {
      const rnd = seeded(1172);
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
      for (let i = 0; i < 800; i++) blob(6 + rnd() * 12, '255,0,0', 0.3 + rnd() * 0.5);
      for (let i = 0; i < 220; i++) blob(18 + rnd() * 30, '0,255,0', 0.25 + rnd() * 0.45);
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  });
}

/** Flowing gas for streamers and energy streams: clumpy along its length, soft across. Wraps along U. */
function flowTexture() {
  return ct('flow', () => {
    const t = canvasTex(256, 64, (g) => {
      const rnd = seeded(77);
      g.fillStyle = '#000';
      g.fillRect(0, 0, 256, 64);
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 140; i++) {
        const x = rnd() * 256;
        const y = 32 + (rnd() - 0.5) * 22;
        const rx = 8 + rnd() * 40;
        const ry = 3 + rnd() * 9;
        for (const dx of [-256, 0, 256]) {
          g.save();
          g.translate(x + dx, y);
          g.scale(rx, ry);
          const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1);
          const a = 0.12 + rnd() * 0.3;
          grad.addColorStop(0, `rgba(255,255,255,${a})`);
          grad.addColorStop(1, 'rgba(255,255,255,0)');
          g.fillStyle = grad;
          g.fillRect(-1, -1, 2, 2);
          g.restore();
        }
      }
      // A soft core along the middle, and fading to nothing at the edges.
      const core = g.createLinearGradient(0, 0, 0, 64);
      core.addColorStop(0, 'rgba(255,255,255,0)');
      core.addColorStop(0.5, 'rgba(255,255,255,0.25)');
      core.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = core;
      g.fillRect(0, 0, 256, 64);
      g.globalCompositeOperation = 'multiply';
      const fade = g.createLinearGradient(0, 0, 0, 64);
      fade.addColorStop(0, '#000');
      fade.addColorStop(0.3, '#fff');
      fade.addColorStop(0.7, '#fff');
      fade.addColorStop(1, '#000');
      g.fillStyle = fade;
      g.fillRect(0, 0, 256, 64);
    });
    t.wrapS = THREE.RepeatWrapping;
    return t;
  });
}

/** A soft puff of glowing dust. */
function cloudTexture() {
  return ct('cloud', () => canvasTex(128, 128, (g) => {
    const rnd = seeded(31);
    g.fillStyle = '#000';
    g.fillRect(0, 0, 128, 128);
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 70; i++) {
      const a = rnd() * Math.PI * 2;
      const d = rnd() ** 0.7 * 34;
      const x = 64 + Math.cos(a) * d * 1.2;
      const y = 64 + Math.sin(a) * d * 0.8;
      const r = 10 + rnd() * 24;
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, `rgba(255,255,255,${0.08 + rnd() * 0.1})`);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
    g.globalCompositeOperation = 'multiply';
    const fade = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    fade.addColorStop(0, '#fff');
    fade.addColorStop(0.6, '#999');
    fade.addColorStop(1, '#000');
    g.fillStyle = fade;
    g.fillRect(0, 0, 128, 128);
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

/** A lumpy rock, about unit radius, with lighter and darker patches. */
function lumpGeo(variant: number) {
  return cg(`lump${variant}`, () => {
    const src = new THREE.IcosahedronGeometry(1, 2);
    src.deleteAttribute('normal');
    src.deleteAttribute('uv');
    const geo = mergeVertices(src);
    const pos = geo.attributes.position;
    const s = variant * 2.3 + 1.9;
    const stretch = v3(1 + variant * 0.14, 0.82 + (variant % 2) * 0.14, 1);
    const pits = Array.from({ length: 4 }, (_, i) => v3(Math.sin(i * 2.4 + s), Math.cos(i * 1.7 + s * 2), Math.sin(i * 3.1 + s * 0.5)).normalize());
    const v = new THREE.Vector3();
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).normalize();
      let r = 1 + 0.16 * Math.sin(2.6 * v.x + s) * Math.sin(2.2 * v.y + 2 * s) * Math.sin(2.9 * v.z + 3 * s) + 0.05 * Math.sin(6 * v.x + 7 * v.z + s);
      let pit = 0;
      for (const c of pits) {
        const d = v.distanceTo(c);
        if (d < 0.5) {
          r -= 0.09 * (1 - d / 0.5);
          pit = Math.max(pit, 1 - d / 0.5);
        }
      }
      v.multiplyScalar(r).multiply(stretch);
      pos.setXYZ(i, v.x, v.y, v.z);
      const patch = 0.5 + 0.5 * Math.sin(v.x * 3.1 + v.y * 2.3 + s * 3);
      const shade = 0.76 + patch * 0.26 - pit * 0.16;
      col.set([shade, shade * 0.97, shade * 0.95], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    return geo;
  });
}

/** A torn piece of a ship: a bent plate with a strut and a stub of pipe, about unit size, long along X. */
const wreckGeo = () => cg('wreck', () => {
  const plate = new THREE.BoxGeometry(1.6, 0.08, 0.9).rotateZ(0.12);
  const plate2 = new THREE.BoxGeometry(0.8, 0.08, 0.7).rotateZ(-0.5).translate(0.95, 0.2, 0.1);
  const strut = new THREE.BoxGeometry(1.7, 0.14, 0.14).translate(0, -0.12, 0.35);
  const pipe = new THREE.CylinderGeometry(0.12, 0.12, 0.9, 8).rotateZ(Math.PI / 2).translate(-0.4, 0.14, -0.3);
  const parts = [plate, plate2, strut, pipe].map((g) => (g.index ? g.toNonIndexed() : g));
  for (const p of parts) p.deleteAttribute('uv');
  const m = mergeGeometries(parts)!;
  m.computeVertexNormals();
  return m;
});

const boxG = () => cg('box1', () => new THREE.BoxGeometry(1, 1, 1));
const cylG = (rt: number, rb: number, seg = 16) => cg(`cyl${rt},${rb},${seg}`, () => new THREE.CylinderGeometry(rt, rb, 1, seg));
const sphG = (seg = 16) => cg(`sph${seg}`, () => new THREE.SphereGeometry(1, seg, Math.max(8, Math.floor(seg * 0.6))));
const torG = (tube: number, seg = 48, rad = 8) => cg(`tor${tube},${seg},${rad}`, () => new THREE.TorusGeometry(1, tube, rad, seg));

/** A flat ring in the XZ plane; uv.x runs round it (in the direction of spin), uv.y outwards. */
const discGeo = (rin: number, rout: number) => cg(`disc${rin},${rout}`, () => {
  const SA = 192;
  const SR = 12;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= SR; j++) {
    const f = j / SR;
    const r = rin + (rout - rin) * f;
    for (let i = 0; i <= SA; i++) {
      const a = (i / SA) * Math.PI * 2;
      pos.push(Math.cos(a) * r, 0, Math.sin(a) * r);
      uv.push(i / SA, f);
    }
  }
  for (let j = 0; j < SR; j++) {
    for (let i = 0; i < SA; i++) {
      const a = j * (SA + 1) + i;
      const b = a + SA + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), rout);
  return g;
});

/** A flat ring in the XY plane (facing +Z), radius 1 to 2.4; uv.x round from +X (right), uv.y outwards. */
const lensGeo = () => cg('lens', () => {
  const SA = 160;
  const SR = 24;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= SR; j++) {
    const f = j / SR;
    const r = 1 + 1.4 * f;
    for (let i = 0; i <= SA; i++) {
      const a = (i / SA) * Math.PI * 2;
      pos.push(Math.cos(a) * r, Math.sin(a) * r, 0);
      uv.push(i / SA, f);
    }
  }
  for (let j = 0; j < SR; j++) {
    for (let i = 0; i < SA; i++) {
      const a = j * (SA + 1) + i;
      const b = a + SA + 1;
      idx.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
});

/** Starlight bent round the hole into thin arcs (and some whole rings), in the XY plane, in units of its radius. */
function arcsGeo(seed: number, n: number, rings: number) {
  return cg(`arcs${seed}`, () => {
    const rnd = seeded(seed * 7 + 3);
    const pos: number[] = [];
    const col: number[] = [];
    const tints: [number, number, number][] = [[1, 0.9, 0.74], [0.82, 0.88, 1], [1, 0.74, 0.45], [1, 0.95, 0.88]];
    const arc = (rad: number, a0: number, span: number, w: number, b: number, tint: [number, number, number], whole: boolean) => {
      const S = Math.max(8, Math.ceil(span * 14));
      const at = (i: number, r: number) => {
        const a = a0 + (i / S) * span;
        return [Math.cos(a) * r, Math.sin(a) * r, 0];
      };
      const lum = (i: number) => (whole ? b * (0.75 + 0.25 * Math.sin(i * 0.9)) : b * Math.max(0, Math.sin((Math.PI * i) / S)) ** 0.9);
      for (let i = 0; i < S; i++) {
        const quad = [[i, rad - w / 2], [i, rad + w / 2], [i + 1, rad + w / 2], [i, rad - w / 2], [i + 1, rad + w / 2], [i + 1, rad - w / 2]];
        for (const [k, r] of quad) {
          pos.push(...at(k, r));
          const l = lum(k);
          col.push(tint[0] * l, tint[1] * l, tint[2] * l);
        }
      }
    };
    for (let i = 0; i < n; i++) {
      const rad = 1.4 + rnd() ** 1.3 * 3.3;
      const span = Math.min(5.6, (0.12 + 0.75 / (rad - 1.15) ** 1.4) * (0.5 + rnd() * 0.9));
      arc(rad, rnd() * Math.PI * 2, span, 0.008 + rnd() * 0.018 * (rad / 2), 0.5 + rnd() * 1.3, tints[Math.floor(rnd() * tints.length)], false);
    }
    for (let i = 0; i < rings; i++) arc(2.5 + i * 0.42 + rnd() * 0.2, 0, Math.PI * 2, 0.01 + rnd() * 0.008, 0.14 + rnd() * 0.1, tints[i % 2 ? 0 : 3], true);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return g;
  });
}

/** A ribbon from 0 to 1 along X (two crossed sheets), with brightness fading in at both ends and narrowing towards +X. */
const streamerGeo = () => cg('streamer', () => {
  const a = new THREE.PlaneGeometry(1, 1, 24, 1).translate(0.5, 0, 0);
  const pos = a.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    pos.setY(i, pos.getY(i) * (1 - 0.65 * x));
    const l = Math.max(0, Math.sin(Math.PI * x)) ** 0.8 * (0.6 + 0.4 * x);
    col.set([l, l, l], i * 3);
  }
  a.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const b = a.clone().rotateX(Math.PI / 2);
  return mergeGeometries([a, b])!;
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
    const out: THREE.Mesh[] = [];
    for (const [mat, geos] of this.groups) {
      const merged = mergeGeometries(geos);
      if (!merged) continue;
      const mm = new THREE.Mesh(merged, mat);
      mm.castShadow = false;
      mm.receiveShadow = false;
      parent.add(mm);
      out.push(mm);
    }
    this.groups.clear();
    return out;
  }
}

interface Tumbler {
  mesh: THREE.InstancedMesh;
  items: { p: THREE.Vector3; q: THREE.Quaternion; s: number; axis: THREE.Vector3; spin: number; bob: THREE.Vector3; w: number; ph: number }[];
}

// ---- Shaders ------------------------------------------------------------------------

/** Colour of hot gas: deep red when cool, through orange and gold, to white-hot. */
const HEAT_GLSL = `
  vec3 heatColour(float h) {
    vec3 c = mix(vec3(0.42, 0.06, 0.012), vec3(1.0, 0.4, 0.06), smoothstep(0.0, 0.35, h));
    c = mix(c, vec3(1.0, 0.76, 0.38), smoothstep(0.3, 0.68, h));
    return mix(c, vec3(1.0, 0.96, 0.88), smoothstep(0.68, 1.0, h));
  }`;

const DISC_VERT = `
  varying vec2 vUv;
  varying vec3 vW;
  varying vec3 vTan;
  void main() {
    vUv = uv;
    vec4 w = modelMatrix * vec4(position, 1.0);
    vW = w.xyz;
    vTan = mat3(modelMatrix) * vec3(-position.z, 0.0, position.x);
    gl_Position = projectionMatrix * viewMatrix * w;
  }`;

/**
 * The accretion disc: streaks of gas spinning round (the inside faster than the outside),
 * white-hot inside and deep red outside, and brighter on the side that is coming towards us.
 */
const DISC_FRAG = `
  uniform sampler2D map;
  uniform float time;
  uniform float rin;
  uniform float rout;
  uniform float power;
  uniform float doppler;
  varying vec2 vUv;
  varying vec3 vW;
  varying vec3 vTan;
  ${HEAT_GLSL}
  void main() {
    float f = clamp(vUv.y, 0.0, 1.0);
    float rr = mix(rin, rout, f);
    float spin = time * 0.11 * pow(rin / rr, 1.5);
    float n1 = texture2D(map, vec2(vUv.x * 3.0 - spin * 3.0, rr * 0.42)).r;
    float n2 = texture2D(map, vec2(vUv.x * 5.0 - spin * 5.0 + rr * 0.12, rr * 0.8 + 0.3)).g;
    float n3 = texture2D(map, vec2(vUv.x * 2.0 - spin * 2.0, rr * 0.25 + 0.6)).b;
    float n = n1 * 0.6 + n2 * 0.45 + n3 * 0.3;
    float heat = (1.0 - f) * (1.0 - f);
    float edge = smoothstep(0.0, 0.025, f) * (1.0 - smoothstep(0.4, 1.0, f));
    float b = (0.22 + 1.15 * n) * edge * (0.3 + 2.0 * heat);
    vec3 toCam = normalize(cameraPosition - vW);
    float dop = max(0.2, 1.0 + doppler * dot(normalize(vTan), toCam));
    gl_FragColor = vec4(heatColour(heat * 0.85 + n * 0.15) * b * dop * power, 1.0);
  }`;

const LENS_VERT = `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }`;

/**
 * Seen from beside, the hole bends the far side of its disc up over the top and under the
 * bottom; seen from above, that light makes a ring all round. Plus the thin bright photon ring.
 * `asym` is 1 seen edge-on, 0 face-on. `side` brightens the side where the disc comes towards us.
 */
const LENS_FRAG = `
  uniform sampler2D map;
  uniform float time;
  uniform float asym;
  uniform float side;
  uniform float power;
  varying vec2 vUv;
  ${HEAT_GLSL}
  void main() {
    float a = vUv.x * 6.2831853;
    float rr = 1.0 + 1.4 * vUv.y;
    float s = sin(a);
    float top = pow(max(s, 0.0), 0.7);
    float bot = pow(max(-s, 0.0), 0.7);
    float pd = (rr - 1.045) / 0.03;
    float pr = exp(-pd * pd);
    float inner = 1.09;
    float outer = 1.2 + asym * (0.95 * top + 0.2 * bot) + (1.0 - asym) * 0.4;
    float k = clamp((rr - inner) / (outer - inner), 0.0, 1.0);
    float band = smoothstep(inner, inner + 0.03, rr) * (1.0 - smoothstep(0.45, 1.0, k));
    float dir = s > 0.0 ? 1.0 : -1.0;
    float spin = time * 0.05 * dir;
    float n = texture2D(map, vec2(vUv.x * 3.0 - spin * 3.0, k * 1.2)).r * 0.6
            + texture2D(map, vec2(vUv.x * 5.0 - spin * 5.0, k * 2.0 + 0.4)).g * 0.45;
    float heat = pow(1.0 - k, 1.6);
    float dop = max(0.25, 1.0 + side * cos(a));
    float arcs = mix(1.0, 0.45 + 0.55 * max(top, bot * 0.85), asym);
    float b = band * (0.25 + 1.1 * n) * (0.35 + 1.7 * heat) * dop * arcs;
    vec3 c = heatColour(heat * 0.8 + n * 0.2) * b + vec3(1.0, 0.84, 0.6) * pr * (1.3 + 0.3 * dop);
    float halo = (1.0 - smoothstep(1.0, 2.4, rr)) * 0.06;
    gl_FragColor = vec4((c + vec3(1.0, 0.45, 0.12) * halo) * power, 1.0);
  }`;

const BALL_VERT = `
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    vUv = uv;
    vN = normalize(normalMatrix * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vV = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }`;

/** A red giant star: churning blotches of red and orange, darker towards its edge. */
const GIANT_FRAG = `
  uniform sampler2D map;
  uniform float time;
  uniform vec3 hot;
  uniform vec3 cool;
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    float n1 = texture2D(map, vUv * vec2(3.0, 1.5) + vec2(time * 0.008, time * 0.003)).r;
    float n2 = texture2D(map, vUv * vec2(2.0, 1.0) - vec2(time * 0.005, -time * 0.004)).g;
    float n3 = texture2D(map, vUv * vec2(6.0, 3.0) + vec2(-time * 0.012, time * 0.006)).r;
    float n = n1 * 0.45 + n2 * 0.5 + n3 * 0.25;
    float mu = clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0);
    vec3 c = mix(cool, hot, smoothstep(0.05, 1.1, n));
    c *= 0.35 + 0.9 * pow(mu, 0.5);
    c += hot * pow(1.0 - mu, 2.5) * 0.6;
    gl_FragColor = vec4(c, 1.0);
  }`;

// ---- The scene ----------------------------------------------------------------------

type Kind = 'crowd' | 'racers' | 'disc' | 'edge' | 'engine';
const KINDS: Record<number, Kind> = { 1171: 'crowd', 1181: 'racers', 1187: 'disc', 1193: 'edge', 1201: 'engine' };

interface Hole {
  /** Real units round the hole's middle (kept within the camera's reach, shrunk towards him while far). */
  sys: THREE.Group;
  R: number;
  normal: THREE.Vector3;
  /** Two directions across the disc. */
  du: THREE.Vector3;
  dw: THREE.Vector3;
  discMat: THREE.ShaderMaterial;
}

export function build(path: THREE.Curve<THREE.Vector3>, opts: CityOptions): City {
  const rnd = seeded(opts.seed);
  const kind: Kind = KINDS[opts.seed] ?? 'crowd';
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

  // ---- Far away: crowds of golden stars ----
  const dirTmp = new THREE.Vector3();
  const follow = (o: THREE.Object3D) => {
    o.frustumCulled = false;
    o.onBeforeRender = (_r, _s, cam) => {
      o.position.copy(root.worldToLocal(cam.getWorldPosition(dirTmp)));
      o.updateMatrixWorld();
    };
  };
  const starPoints = (n: number, size: number, bright: number, onBand: number) => {
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const d = new THREE.Vector3();
    const gauss = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;
    for (let i = 0; i < n; i++) {
      if (rnd() < onBand) {
        const lon = rnd() < 0.5 ? CORE_LON + gauss() * 1.2 : rnd() * Math.PI * 2;
        skyDir(lon, bandLat(lon) + gauss() * (0.05 + 0.25 * nearCore(lon) ** 2), d);
      } else {
        const a = rnd() * Math.PI * 2;
        const e = Math.asin(rnd() * 2 - 1);
        d.set(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e));
      }
      pos.set([d.x * 700, d.y * 700, d.z * 700], i * 3);
      const b = bright * (0.55 + rnd() * 0.45);
      const tint = rnd();
      col.set(tint < 0.45 ? [b, b * 0.8, b * 0.52] : tint < 0.72 ? [b, b * 0.93, b * 0.8] : tint < 0.86 ? [b, b * 0.6, b * 0.34] : [b * 0.8, b * 0.88, b], i * 3);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    sg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const stars = new THREE.Points(sg, disposable(new THREE.PointsMaterial({ size, sizeAttenuation: false, vertexColors: true, fog: false, depthWrite: false, depthTest: false, toneMapped: false })));
    stars.renderOrder = -20;
    follow(stars);
    root.add(stars);
  };
  const many = kind === 'crowd' ? 1.4 : kind === 'edge' ? 0.8 : 1;
  starPoints(Math.round(3600 * many), 1.5, 1, 0.6);
  starPoints(Math.round(700 * many), 2.4, 1.2, 0.5);
  starPoints(Math.round(110 * many), 3.6, 1.6, 0.4);

  // ---- The black hole ----
  /** Something drawn as part of the hole: in the first (solid) pass, never fogged, added on as light. */
  const holeMat = <M extends THREE.Material>(m: M, depthTest: boolean) => {
    m.depthTest = depthTest;
    m.depthWrite = false;
    m.transparent = false;
    m.blending = THREE.AdditiveBlending;
    (m as THREE.Material & { fog?: boolean }).fog = false;
    m.toneMapped = false;
    return disposable(m);
  };
  const glowK = { k: 1 };
  /**
   * Sagittarius A* at C with shadow radius R: the black ball, the photon ring and the bent light
   * (turned to face the camera every frame), the swirling disc (its spin axis `normal`) and its glow.
   * The whole system is kept within `max` of the camera, shrunk towards him while further.
   */
  function blackHole(C: THREE.Vector3, R: number, o: { normal: THREE.Vector3; rout: number; max: number; arcs: number; rings?: number; arcK?: number; glow?: number; power?: number; doppler?: number }): Hole {
    const sys = new THREE.Group();
    const hole = new THREE.Group();
    hole.scale.setScalar(R);
    sys.add(hole);
    const gk = o.glow ?? 1;
    const halo = glowSprite(0xff6a1e, 10, 0.3 * gk);
    const halo2 = glowSprite(0xffb060, 4.4, 0.3 * gk);
    for (const h of [halo, halo2]) {
      holeMat(h.material, false);
      h.renderOrder = -16;
      hole.add(h);
    }
    const shadow = new THREE.Mesh(cg('ball48', () => new THREE.SphereGeometry(1, 48, 28)), disposable(new THREE.MeshBasicMaterial({ color: 0x000000, fog: false })));
    shadow.renderOrder = -15;
    hole.add(shadow);
    const normal = o.normal.clone().normalize();
    const tilt = new THREE.Quaternion().setFromUnitVectors(UP, normal);
    const RIN = 1.5;
    const discMat = holeMat(new THREE.ShaderMaterial({
      uniforms: { map: { value: swirlTexture() }, time: { value: 0 }, rin: { value: RIN }, rout: { value: o.rout }, power: { value: o.power ?? 1 }, doppler: { value: o.doppler ?? 0.6 } },
      vertexShader: DISC_VERT,
      fragmentShader: DISC_FRAG,
      side: THREE.DoubleSide,
    }), true);
    const disc = new THREE.Mesh(discGeo(RIN, o.rout), discMat);
    disc.quaternion.copy(tilt);
    disc.renderOrder = -14;
    hole.add(disc);
    const lens = new THREE.Group();
    hole.add(lens);
    const lensMat = holeMat(new THREE.ShaderMaterial({
      uniforms: { map: { value: swirlTexture() }, time: { value: 0 }, asym: { value: 1 }, side: { value: 0 }, power: { value: o.power ?? 1 } },
      vertexShader: LENS_VERT,
      fragmentShader: LENS_FRAG,
      side: THREE.DoubleSide,
    }), false);
    const ring = new THREE.Mesh(lensGeo(), lensMat);
    ring.renderOrder = -13;
    ring.frustumCulled = false;
    lens.add(ring);
    if (o.arcs || o.rings) {
      const arcs = new THREE.Mesh(arcsGeo(opts.seed, o.arcs, o.rings ?? 0), holeMat(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, color: new THREE.Color().setScalar(o.arcK ?? 0.5) }), false));
      arcs.renderOrder = -13;
      arcs.frustumCulled = false;
      lens.add(arcs);
    }
    const du = new THREE.Vector3(1, 0, 0).applyQuaternion(tilt);
    const dw = new THREE.Vector3().crossVectors(du, normal);
    // Every frame: keep it within reach, turn the bent light to face the camera.
    const rel = new THREE.Vector3();
    const toCam = new THREE.Vector3();
    const up = new THREE.Vector3();
    const right = new THREE.Vector3();
    const vel = new THREE.Vector3();
    const basis = new THREE.Matrix4();
    const dopK = o.doppler ?? 0.6;
    const place = (_dt: number, t: number) => {
      rel.copy(C).sub(camPos);
      const d = rel.length();
      const k = d > o.max ? o.max / d : 1;
      sys.position.copy(camPos).addScaledVector(rel, k);
      sys.scale.setScalar(k);
      toCam.copy(rel).multiplyScalar(-1 / d);
      const nd = normal.dot(toCam);
      up.copy(normal).addScaledVector(toCam, -nd);
      if (up.lengthSq() < 1e-3) up.set(0, 1, 0).addScaledVector(toCam, -toCam.y);
      if (nd < 0) up.negate();
      up.normalize();
      right.crossVectors(up, toCam).normalize();
      up.crossVectors(toCam, right);
      basis.makeBasis(right, up, toCam);
      lens.quaternion.setFromRotationMatrix(basis);
      lensMat.uniforms.asym.value = Math.sqrt(Math.max(0, 1 - nd * nd));
      vel.crossVectors(right, normal);
      lensMat.uniforms.side.value = vel.dot(toCam) * dopK * 0.8;
      discMat.uniforms.time.value = t;
      lensMat.uniforms.time.value = t;
      const pulse = 0.5 + 0.5 * Math.sin(t * 0.9);
      halo.scale.setScalar(10 * (0.94 + 0.1 * pulse) * glowK.k);
      halo2.scale.setScalar(4.4 * (0.96 + 0.08 * Math.sin(t * 1.7 + 1)));
    };
    place(0, 0);
    updaters.push(place);
    root.add(sys);
    return { sys, R, normal, du, dw, discMat };
  }

  /** Light from the hole's disc on the scenery. */
  const holeLight = (C: THREE.Vector3, color: number, power: number) => {
    const l = new THREE.DirectionalLight(color, power);
    l.position.copy(C).sub(frame(0.6).p).normalize().multiplyScalar(100);
    root.add(l, l.target);
    return l;
  };

  // ---- Keep-out zones for the drifting rocks (big things placed per mission) ----
  const keepOut: { p: THREE.Vector3; r: number }[] = [];
  const clearR = 24;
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
    spin: (0.06 + rnd() * 0.4) / Math.sqrt(1 + s * 0.4),
    bob: v3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(0.5 + rnd()),
    w: 0.1 + rnd() * 0.2,
    ph: rnd() * 6,
  });

  const rockMat = disposable(new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.85, metalness: 0.08, emissive: 0x140804 }));
  const am = {
    hull: disposable(new THREE.MeshStandardMaterial({ color: 0x7a7096, map: hullTexture(), metalness: 0.75, roughness: 0.42, emissive: 0x0c0814 })),
    dark: disposable(new THREE.MeshStandardMaterial({ color: 0x241f36, metalness: 0.8, roughness: 0.4, emissive: 0x06040c })),
    mid: disposable(new THREE.MeshStandardMaterial({ color: 0x433b5e, metalness: 0.7, roughness: 0.45, emissive: 0x0a0814 })),
    green: glow(GREEN, 2.6),
    greenDim: glow(0x3dff6a, 1.4),
  };

  const tints = [0x8a6a5a, 0x5e4a40, 0x9c8070, 0x4a3a34, 0x7a6a64];
  /** A glowing sprite that is never fogged. */
  const bright = (color: number, size: number, boost: number, map?: THREE.Texture) => {
    const s = glowSprite(color, size, boost);
    s.material.fog = false;
    if (map) s.material.map = map;
    disposable(s.material);
    return s;
  };

  // ---- Per-mission set pieces (they keep the drifting rocks out of their way) ----
  if (kind === 'crowd') crowdedCore();
  if (kind === 'racers') racingStars();
  if (kind === 'disc') ringOfFire();
  if (kind === 'edge') edgeOfDark();
  if (kind === 'engine') darkEngine();

  // ---- Drifting rocks, slowly tumbling ----
  const density = { crowd: 0.35, racers: 0.35, disc: 0.4, edge: 0.3, engine: 0.22 }[kind];
  {
    const sizeOf = () => (rnd() < 0.06 ? 6 + rnd() * 8 : 0.5 + rnd() ** 2.6 * 4.5);
    const c = new THREE.Color();
    for (let v = 0; v < 3; v++) {
      const spots = place(Math.round(64 * density), 4, 175, sizeOf);
      const im = new THREE.InstancedMesh(lumpGeo(v), rockMat, Math.max(1, spots.length));
      im.count = spots.length;
      im.castShadow = false;
      im.receiveShadow = false;
      const items = spots.map(({ p, s }, i) => {
        im.setColorAt(i, c.setHex(tints[Math.floor(rnd() * tints.length)]).multiplyScalar(0.85 + rnd() * 0.25));
        return tumbleItem(p, s);
      });
      tumblers.push({ mesh: im, items });
      root.add(im);
    }
  }

  // ---- Golden dust streaking past (kept round the camera, flowing backwards) ----
  const dustTint: [number, number, number][] = kind === 'engine' ? [[1.4, 0.9, 0.5], [0.6, 1.4, 0.7]] : [[1.5, 1.05, 0.55], [1.4, 0.7, 0.4]];
  const DUST = kind === 'crowd' ? 380 : 320;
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
    vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  })));
  dustLines.frustumCulled = false;
  dustLines.onBeforeRender = (_r, _s, cam) => {
    cam.getWorldPosition(camPos);
    root.worldToLocal(camPos);
  };
  root.add(dustLines);
  const MOTES = 220;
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
    map: sparkleTexture(), color: new THREE.Color().setRGB(dustTint[0][0], dustTint[0][1], dustTint[0][2]).multiplyScalar(0.9), size: 0.5, transparent: true, opacity: 0.8,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  })));
  motePoints.frustumCulled = false;
  root.add(motePoints);

  // ---- Shared bits for the set pieces ----

  /** Clumps of hot gas going round the hole's middle in a sector of the disc, fading in and out at its ends. */
  function gasStream(H: Hole, C: THREE.Vector3, n: number, size: number, rMin: number, rMax: number, a0: number, span: number, thick: number, speed: number, color: number, real: boolean) {
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const items = Array.from({ length: n }, () => ({ r: rMin + rnd() * (rMax - rMin), a: rnd(), h: (rnd() - 0.5) * 2 * thick * (0.3 + rnd() * 0.7), b: 0.4 + rnd() * 0.8 }));
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const tint = new THREE.Color(color);
    const pts = new THREE.Points(g, disposable(new THREE.PointsMaterial({
      map: glowTexture(), size, sizeAttenuation: true, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false,
    })));
    pts.frustumCulled = false;
    pts.renderOrder = 1;
    (real ? root : H.sys).add(pts);
    const O = real ? C : v3(0, 0, 0);
    const step = (dt: number) => {
      for (let i = 0; i < n; i++) {
        const it = items[i];
        it.a += (dt * speed * (rMin / it.r) ** 1.5) / span;
        if (it.a > 1) it.a -= 1;
        const ang = a0 + it.a * span;
        const c = Math.cos(ang) * it.r;
        const s = Math.sin(ang) * it.r;
        pos[i * 3] = O.x + H.du.x * c + H.dw.x * s + H.normal.x * it.h;
        pos[i * 3 + 1] = O.y + H.du.y * c + H.dw.y * s + H.normal.y * it.h;
        pos[i * 3 + 2] = O.z + H.du.z * c + H.dw.z * s + H.normal.z * it.h;
        const f = Math.sin(Math.PI * it.a) * it.b;
        col[i * 3] = tint.r * f;
        col[i * 3 + 1] = tint.g * f;
        col[i * 3 + 2] = tint.b * f;
      }
      g.attributes.position.needsUpdate = true;
      g.attributes.color.needsUpdate = true;
    };
    step(0);
    updaters.push(step);
  }

  // ==== 1171: the crowded core =========================================================
  function crowdedCore() {
    const C = v3(70, 120, -2300);
    blackHole(C, 46, { normal: v3(0, 1, 0.24), rout: 5, max: 760, arcs: 24, glow: 1.8, power: 1.0, arcK: 0.7 });
    holeLight(C, 0xffb070, 0.8);

    // Red giants beside the path: huge, glowing, churning discs.
    const giants: [number, number, number, number, number, number][] = [
      [-150, -150, 55, 44, 0xff6a2a, 0x8a1806],
      [-310, 215, -15, 60, 0xff8a3a, 0x962208],
      [-470, -235, 95, 38, 0xff5a24, 0x801406],
    ];
    const ballGeo = cg('ball48', () => new THREE.SphereGeometry(1, 48, 28));
    for (const [z, side, dy, R, hot, cool] of giants) {
      const p = beside(z, side, dy);
      keepOut.push({ p, r: R * 1.5 });
      const mat = disposable(new THREE.ShaderMaterial({
        uniforms: { map: { value: churnTexture() }, time: { value: 0 }, hot: { value: new THREE.Color(hot).multiplyScalar(1.25) }, cool: { value: new THREE.Color(cool) } },
        vertexShader: BALL_VERT,
        fragmentShader: GIANT_FRAG,
      }));
      const ball = new THREE.Mesh(ballGeo, mat);
      ball.position.copy(p);
      ball.scale.setScalar(R);
      ball.rotation.set(rnd(), rnd() * 6, rnd());
      // The glow is drawn first, then the star over it (a glow cut by the star's edge flickers).
      const g1 = bright(hot, R * 4.2, 0.4);
      const g2 = bright(0xffa060, R * 2.5, 0.35);
      for (const gs of [g1, g2]) {
        holeMat(gs.material, true);
        gs.renderOrder = -6;
        gs.position.copy(p);
      }
      ball.renderOrder = -5;
      root.add(ball, g1, g2);
      const ph = rnd() * 6;
      updaters.push((dt, t) => {
        mat.uniforms.time.value = t;
        ball.rotateY(dt * 0.01);
        g1.scale.setScalar(R * (4.1 + 0.3 * Math.sin(t * 0.7 + ph)));
      });
    }

    // Streamers of gas, all flowing towards the centre.
    const flowTints = [0xff8a4a, 0xffb070, 0xff6a6a, 0xffc890];
    const flowMats = flowTints.map((c) => {
      const map = flowTexture().clone();
      map.repeat.set(3, 1);
      return disposable(new THREE.MeshBasicMaterial({
        map, color: new THREE.Color(c).multiplyScalar(0.42), vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false,
      }));
    });
    const tmp = new THREE.Vector3();
    let made = 0;
    for (let tries = 0; tries < 300 && made < 20; tries++) {
      const f = frame(-0.05 + rnd() * 1.1);
      const a = rnd() * Math.PI * 2;
      const r = 70 + rnd() * 220;
      const p = f.p.clone().addScaledVector(f.n, Math.cos(a) * r).addScaledVector(f.up, Math.sin(a) * r * 0.8).addScaledVector(f.t, (rnd() - 0.5) * 60);
      const dir = C.clone().sub(p).normalize();
      const L = 140 + rnd() * 220;
      let ok = true;
      for (let k = 0; k <= 10 && ok; k++) {
        tmp.copy(p).addScaledVector(dir, (L * k) / 10);
        if (pathDist(tmp) < 55 || tmp.distanceTo(BOSS) < 60) ok = false;
        for (const ko of keepOut) if (tmp.distanceTo(ko.p) < ko.r) ok = false;
      }
      if (!ok) continue;
      made++;
      const m = new THREE.Mesh(streamerGeo(), flowMats[made % flowMats.length]);
      m.position.copy(p);
      m.quaternion.setFromUnitVectors(XAX, dir).multiply(new THREE.Quaternion().setFromAxisAngle(XAX, rnd() * Math.PI));
      const w = 8 + rnd() * 16;
      m.scale.set(L, w, w);
      m.renderOrder = 1;
      root.add(m);
    }
    updaters.push((dt) => {
      for (const m of flowMats) m.map!.offset.x -= dt * 0.12;
    });

    // Glowing dust drifting about, far and near.
    const cloudTints = [0xff9a50, 0xffc070, 0xff6a50, 0xd07060];
    const cloudMats = cloudTints.map((c) => disposable(new THREE.SpriteMaterial({
      map: cloudTexture(), color: new THREE.Color(c).multiplyScalar(0.16), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, fog: false,
    })));
    for (let i = 0; i < 22; i++) {
      const f = frame(-0.1 + rnd() * 1.3);
      const a = rnd() * Math.PI * 2;
      const r = 150 + rnd() * 380;
      const s = new THREE.Sprite(cloudMats[i % cloudMats.length]);
      s.position.copy(f.p).addScaledVector(f.n, Math.cos(a) * r).addScaledVector(f.up, Math.sin(a) * r * 0.5);
      s.scale.setScalar(110 + rnd() * 200);
      s.material.rotation = rnd() * 6;
      s.renderOrder = -2;
      root.add(s);
    }
  }

  // ==== 1181: the racing stars =========================================================
  function racingStars() {
    const C = v3(0, 105, -880);
    const H = blackHole(C, 18, { normal: v3(0.15, 1, 0.4), rout: 4, max: 640, arcs: 44, glow: 1.5, power: 0.95, arcK: 0.6 });
    holeLight(C, 0xffc890, 0.6);
    keepOut.push({ p: C, r: 260 });
    // The stars on their orbits (in the hole's own space: real units round its middle).
    type Orbit = { a: number; b: number; e: number; T: number; ph: number; q: THREE.Quaternion; core: THREE.Sprite; halo: THREE.Sprite; spark: THREE.Sprite };
    const orbits: Orbit[] = [];
    const starTints = [0xbfd8ff, 0xfff0d0, 0xa8c8ff, 0xffe0a0, 0xd8e4ff, 0xffd0b0];
    const tmp = new THREE.Vector3();
    const kepler = (o: { a: number; b: number; e: number; T: number; ph: number; q: THREE.Quaternion }, t: number, out: THREE.Vector3) => {
      const M = ((t / o.T + o.ph) % 1) * Math.PI * 2;
      let E = M + o.e * Math.sin(M);
      for (let k = 0; k < 6; k++) E -= (E - o.e * Math.sin(E) - M) / (1 - o.e * Math.cos(E));
      return out.set(o.a * (Math.cos(E) - o.e), o.b * Math.sin(E), 0).applyQuaternion(o.q);
    };
    for (let i = 0; i < 6; i++) {
      for (let tries = 0; tries < 60; tries++) {
        const a = 85 + rnd() * 50 - tries * 0.5;
        const e = 0.55 + rnd() * 0.17;
        const o = {
          a, e, b: a * Math.sqrt(1 - e * e), T: 10 + rnd() * 9, ph: rnd(),
          q: new THREE.Quaternion().setFromEuler(new THREE.Euler((rnd() - 0.5) * 2.4, rnd() * 6.3, (rnd() - 0.5) * 2.4)),
        };
        let ok = true;
        for (let k = 0; k < 32 && ok; k++) {
          kepler(o, (k / 32) * o.T, tmp).add(C);
          if (pathDist(tmp) < 45 || tmp.distanceTo(BOSS) < 50) ok = false;
        }
        if (!ok && tries < 59) continue;
        const tint = starTints[i];
        const core = bright(0xffffff, 7, 2.2);
        const halo = bright(tint, 26, 0.8);
        const spark = bright(tint, 22, 1.4, sparkleTexture());
        H.sys.add(halo, spark, core);
        orbits.push({ ...o, core, halo, spark });
        break;
      }
    }
    // Their glowing trails: ribbons over the last part of each orbit, turned to face the camera.
    const S = 56;
    const N = orbits.length;
    const tpos = new Float32Array(N * S * 2 * 3);
    const tcol = new Float32Array(N * S * 2 * 3);
    const idx: number[] = [];
    orbits.forEach((_o, i) => {
      const c = new THREE.Color(starTints[i]);
      for (let j = 0; j < S; j++) {
        const f = (1 - j / (S - 1)) ** 1.6 * 1.1;
        for (let s = 0; s < 2; s++) tcol.set([c.r * f, c.g * f, c.b * f], ((i * S + j) * 2 + s) * 3);
        if (j < S - 1) {
          const a = (i * S + j) * 2;
          idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
      }
    });
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.BufferAttribute(tpos, 3));
    tg.setAttribute('color', new THREE.BufferAttribute(tcol, 3));
    tg.setIndex(idx);
    const trails = new THREE.Mesh(tg, disposable(new THREE.MeshBasicMaterial({
      vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false,
    })));
    trails.frustumCulled = false;
    trails.renderOrder = 1;
    H.sys.add(trails);
    const pts = Array.from({ length: S }, () => new THREE.Vector3());
    const camL = new THREE.Vector3();
    const tan = new THREE.Vector3();
    const side = new THREE.Vector3();
    const toCam = new THREE.Vector3();
    updaters.push((_dt, t) => {
      camL.copy(camPos).sub(H.sys.position).divideScalar(H.sys.scale.x);
      for (let i = 0; i < N; i++) {
        const o = orbits[i];
        const span = o.T * 0.0042;
        for (let j = 0; j < S; j++) kepler(o, t - j * span, pts[j]);
        o.core.position.copy(pts[0]);
        o.halo.position.copy(pts[0]);
        o.spark.position.copy(pts[0]);
        o.spark.material.rotation = t * 0.3 + i;
        for (let j = 0; j < S; j++) {
          tan.copy(pts[Math.max(0, j - 1)]).sub(pts[Math.min(S - 1, j + 1)]);
          toCam.copy(camL).sub(pts[j]);
          side.crossVectors(tan, toCam);
          const l = side.length();
          if (l > 1e-6) side.multiplyScalar((2.6 * (1 - j / S) + 0.3) / l);
          const a = ((i * S + j) * 2) * 3;
          tpos[a] = pts[j].x + side.x;
          tpos[a + 1] = pts[j].y + side.y;
          tpos[a + 2] = pts[j].z + side.z;
          tpos[a + 3] = pts[j].x - side.x;
          tpos[a + 4] = pts[j].y - side.y;
          tpos[a + 5] = pts[j].z - side.z;
        }
      }
      tg.attributes.position.needsUpdate = true;
    });
    // A thin haze of gas round the middle.
    gasStream(H, C, 120, 9, 80, 160, 0, Math.PI * 2, 14, 0.25, 0xff9a50, false);
  }

  // ==== 1187: the ring of fire =========================================================
  function ringOfFire() {
    const C = v3(-215, -45, -900);
    const R = 90;
    // The disc's spin axis leans a little towards the path, so he sees its top.
    const toPath = frame(0.7).p.sub(C).setY(0).normalize();
    const H = blackHole(C, R, { normal: v3(0, 1, 0).addScaledVector(toPath, 0.2), rout: 4.6, max: 470, arcs: 60, glow: 1.2, power: 0.8, arcK: 0.35 });
    holeLight(C, 0xff7a30, 3.2);
    keepOut.push({ p: C, r: 480 });
    // Hot gas clumps streaming round the outer disc, passing under the path.
    const a0 = Math.atan2(toPath.dot(H.dw), toPath.dot(H.du));
    gasStream(H, C, 260, 9, 330, 520, a0 - 1.0, 2.0, 16, 0.05, 0xffa050, true);
    gasStream(H, C, 70, 30, 340, 500, a0 - 1.0, 2.0, 10, 0.045, 0xff6a24, true);
    gasStream(H, C, 120, 14, 200, 330, 0, Math.PI * 2, 10, 0.1, 0xffc070, false);
    // A few big glowing knots of gas above the disc's edge, far off.
    for (let i = 0; i < 8; i++) {
      const a = a0 + (rnd() - 0.5) * 2.4;
      const r = 250 + rnd() * 160;
      const p = v3(0, 0, 0).addScaledVector(H.du, Math.cos(a) * r).addScaledVector(H.dw, Math.sin(a) * r).addScaledVector(H.normal, (rnd() - 0.3) * 30);
      const s = bright(i % 2 ? 0xff8a3a : 0xffc070, 40 + rnd() * 50, 0.5);
      s.position.copy(p);
      H.sys.add(s);
    }
  }

  // ==== 1193: the edge of the dark =====================================================
  function edgeOfDark() {
    const C = v3(0, 115, -900);
    const R = 112;
    const H = blackHole(C, R, { normal: v3(0.05, 1, 0.12), rout: 3, max: 520, arcs: 100, rings: 3, glow: 1.0, power: 0.75, arcK: 0.3 });
    holeLight(C, 0xffa060, 1.6);
    keepOut.push({ p: C, r: 420 });

    // Rocks and bits of wreck spiralling in, stretching as they near the edge (in the hole's space).
    const wreckMat = disposable(new THREE.MeshStandardMaterial({ color: 0x7a7088, metalness: 0.7, roughness: 0.45, emissive: 0x2a1004 }));
    type Faller = { r: number; a: number; h: number; s: number; spin: number; ph: number; q: THREE.Quaternion };
    const spirals: { mesh: THREE.InstancedMesh; items: Faller[] }[] = [];
    const fallerAt = (r0: number): Faller => ({
      r: r0, a: rnd() * Math.PI * 2, h: (rnd() - 0.5) * 40, s: 4 + rnd() * 8, spin: 0.2 + rnd() * 0.6, ph: rnd() * 6,
      q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6)),
    });
    for (const [geo, mat, n] of [[lumpGeo(0), rockMat, 34], [lumpGeo(2), rockMat, 30], [wreckGeo(), wreckMat, 30]] as [THREE.BufferGeometry, THREE.Material, number][]) {
      const im = new THREE.InstancedMesh(geo, mat, n);
      im.frustumCulled = false;
      const c = new THREE.Color();
      const items = Array.from({ length: n }, (_, i) => {
        if (mat === rockMat) im.setColorAt(i, c.setHex(tints[i % tints.length]));
        return fallerAt(R * (1.15 + rnd() * 1.6));
      });
      H.sys.add(im);
      spirals.push({ mesh: im, items });
    }
    const m4 = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const qs = new THREE.Quaternion();
    const pos = new THREE.Vector3();
    const vel = new THREE.Vector3();
    const scl = new THREE.Vector3();
    updaters.push((dt, t) => {
      for (const sp of spirals) {
        for (let i = 0; i < sp.items.length; i++) {
          const it = sp.items[i];
          const x = R / it.r;
          it.a += dt * 0.32 * x ** 1.5;
          it.r -= dt * (2.5 + 30 * x ** 3);
          it.h *= 1 - dt * 0.15 * x;
          if (it.r < R * 1.02) Object.assign(it, fallerAt(R * (2.5 + rnd() * 0.3)));
          const ca = Math.cos(it.a);
          const sa = Math.sin(it.a);
          pos.copy(H.du).multiplyScalar(ca * it.r).addScaledVector(H.dw, sa * it.r).addScaledVector(H.normal, it.h);
          vel.copy(H.du).multiplyScalar(-sa).addScaledVector(H.dw, ca).normalize();
          const str = Math.min(3.6, 1 + 5 * Math.max(0, 2 * x - 0.9) ** 2);
          const fade = Math.min(1, (it.r - R) / (R * 0.4), (R * 2.85 - it.r) / (R * 0.3));
          const sz = it.s * Math.max(0.02, fade);
          q.setFromUnitVectors(XAX, vel);
          qs.setFromAxisAngle(XAX, t * it.spin + it.ph);
          q.multiply(qs);
          m4.compose(pos, q, scl.set(sz * str, sz / Math.sqrt(str), sz / Math.sqrt(str)));
          sp.mesh.setMatrixAt(i, m4);
        }
        sp.mesh.instanceMatrix.needsUpdate = true;
      }
    });

    // Stray rocks near the path, drifting slowly towards the hole, stretching as they go.
    type Stray = { p0: THREE.Vector3; dir: THREE.Vector3; D: number; v: number; s: number; sNow: number; q: THREE.Quaternion; axis: THREE.Vector3; spin: number };
    const strays: Stray[] = [];
    const tmp = new THREE.Vector3();
    for (let tries = 0; tries < 400 && strays.length < 30; tries++) {
      const f = frame(-0.05 + rnd() * 1.05);
      const a = rnd() * Math.PI * 2;
      const r = 40 + rnd() * 110;
      const p0 = f.p.clone().addScaledVector(f.n, Math.cos(a) * r).addScaledVector(f.up, Math.sin(a) * r * 0.8);
      const dir = C.clone().sub(p0).normalize();
      const s = 1 + rnd() ** 2 * 5;
      const D = 90 + rnd() * 60;
      let ok = true;
      for (let k = 0; k <= 8 && ok; k++) {
        tmp.copy(p0).addScaledVector(dir, (D * k) / 8);
        if (pathDist(tmp) < 22 + s * 2.5) ok = false;
      }
      if (!ok) continue;
      strays.push({ p0, dir, D, v: 4 + rnd() * 6, s, sNow: rnd() * D, q: new THREE.Quaternion().setFromUnitVectors(XAX, dir), axis: XAX, spin: 0.2 + rnd() * 0.5 });
    }
    const strayMesh = new THREE.InstancedMesh(lumpGeo(1), rockMat, Math.max(1, strays.length));
    strayMesh.count = strays.length;
    strayMesh.frustumCulled = false;
    {
      const c = new THREE.Color();
      strays.forEach((_s, i) => strayMesh.setColorAt(i, c.setHex(tints[i % tints.length])));
    }
    root.add(strayMesh);
    updaters.push((dt, t) => {
      for (let i = 0; i < strays.length; i++) {
        const st = strays[i];
        st.sNow += st.v * dt;
        if (st.sNow > st.D) st.sNow -= st.D;
        const f = st.sNow / st.D;
        pos.copy(st.p0).addScaledVector(st.dir, st.sNow);
        const str = 1 + f * f * 1.6;
        const sz = st.s * Math.min(1, f * 6, (1 - f) * 6);
        q.copy(st.q).multiply(qs.setFromAxisAngle(XAX, t * st.spin + i));
        m4.compose(pos, q, scl.set(sz * str, sz / Math.sqrt(str), sz / Math.sqrt(str)));
        strayMesh.setMatrixAt(i, m4);
      }
      strayMesh.instanceMatrix.needsUpdate = true;
    });

    // The aliens' warning buoys: a line across the way ahead, marking the edge (in the hole's space).
    const mg = new Merger();
    const lamps: THREE.Sprite[] = [];
    const ring = v3(0, -72, 0);
    const RB = 322;
    const NB = 15;
    for (let i = 0; i < NB; i++) {
      const ang = (i / (NB - 1) - 0.5) * 2.3;
      const p = ring.clone().add(v3(Math.sin(ang) * RB, 8 * Math.sin(i * 1.7), Math.cos(ang) * RB));
      const S = 1.8;
      mg.add(cylG(0, 1, 12), am.hull, p.clone().add(v3(0, 4.5 * S, 0)), null, v3(2.6 * S, 5 * S, 2.6 * S));
      mg.add(cylG(1, 0, 12), am.hull, p.clone().add(v3(0, -4.5 * S, 0)), null, v3(2.6 * S, 5 * S, 2.6 * S));
      mg.add(torG(0.08, 24), am.green, p, new THREE.Euler(Math.PI / 2, 0, 0), 2.9 * S);
      mg.add(torG(0.05, 24), am.dark, p.clone().add(v3(0, 1.8 * S, 0)), new THREE.Euler(Math.PI / 2, 0, 0), 2.1 * S);
      mg.rod(am.dark, p.clone().add(v3(0, 6.5 * S, 0)), p.clone().add(v3(0, 11 * S, 0)), 0.25 * S);
      mg.add(sphG(10), am.green, p.clone().add(v3(0, 11.4 * S, 0)), null, 0.7 * S);
      mg.add(boxG(), am.mid, p.clone().add(v3(0, -1.5 * S, 0)), new THREE.Euler(0, ang, 0), v3(7 * S, 0.5 * S, 1.2 * S));
      const l = bright(GREEN, 14, 1.5);
      l.position.copy(p).add(v3(0, 11.4 * S, 0));
      lamps.push(l);
      // A faint fence of green light between neighbours.
      H.sys.add(l);
    }
    mg.build(H.sys);
    const fence = new THREE.BufferGeometry();
    const fp: number[] = [];
    for (let i = 0; i + 1 < lamps.length; i++) fp.push(...lamps[i].position.toArray(), ...lamps[i + 1].position.toArray());
    fence.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3));
    const fenceMat = disposable(new THREE.LineBasicMaterial({ color: new THREE.Color(GREEN).multiplyScalar(0.7), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, fog: false }));
    H.sys.add(new THREE.LineSegments(fence, fenceMat));
    updaters.push((_dt, t) => {
      for (let i = 0; i < lamps.length; i++) {
        const on = Math.sin(t * 3 - i * 0.55);
        lamps[i].scale.setScalar(on > 0.3 ? 30 : 10);
      }
      fenceMat.color.setHex(GREEN).multiplyScalar(0.45 + 0.3 * Math.sin(t * 2));
    });
    gasStream(H, C, 160, 10, R * 1.6, R * 3, 0, Math.PI * 2, 12, 0.2, 0xffb060, false);
  }

  // ==== 1201: the dark engine ==========================================================
  function darkEngine() {
    // The engine's ring is just behind the boss; its axis is the hole's pole, tilted towards the path.
    const n = v3(0, 1, 0.55).normalize();
    const EW = v3(0, BOSS.y - 6, BOSS.z - 195);
    const C = EW.clone().addScaledVector(n, -230);
    const R = 80;
    const H = blackHole(C, R, { normal: n, rout: 4, max: 560, arcs: 70, glow: 1.3, power: 0.8, arcK: 0.45 });
    holeLight(C, 0xff8a40, 2.2);
    const gl = new THREE.DirectionalLight(0x6aff8a, 0.9);
    gl.position.set(0, -40, -100);
    root.add(gl, gl.target);
    keepOut.push({ p: C, r: 360 });
    // The engine: in the hole's space, its ring round the pole axis, facing back along it.
    const E = EW.clone().sub(C);
    const eng = new THREE.Group();
    eng.position.copy(E);
    eng.quaternion.setFromUnitVectors(ZAX, n);
    H.sys.add(eng);
    keepOut.push({ p: C.clone().add(E), r: 200 });
    const RR = 125;
    const mg = new Merger();
    const O = v3(0, 0, 0);
    const lamps: THREE.Vector3[] = [];
    mg.add(cg('engRing', () => new THREE.TorusGeometry(1, 0.085, 14, 160)), am.hull, O, null, RR);
    mg.add(torG(0.05, 128), am.dark, v3(0, 0, -26), null, RR * 1.14);
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      mg.beam(am.dark, v3(Math.cos(a) * RR * 1.04, Math.sin(a) * RR * 1.04, -6), v3(Math.cos(a) * RR * 1.14, Math.sin(a) * RR * 1.14, -26), 3, 3);
    }
    mg.add(torG(0.012, 128), am.green, v3(0, 0, 10.5), null, RR * 0.985);
    mg.add(torG(0.012, 128), am.greenDim, v3(0, 0, -10.5), null, RR * 1.01);
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2 + Math.PI / 12;
      const dir = v3(Math.cos(a), Math.sin(a), 0);
      const rot = new THREE.Euler(0, 0, a - Math.PI / 2);
      // Pods round the outside, with green slits.
      mg.add(boxG(), am.hull, dir.clone().multiplyScalar(RR + 11), rot, v3(20, 14, 26));
      mg.add(boxG(), am.green, dir.clone().multiplyScalar(RR + 11).add(v3(0, 0, 13.2)), rot, v3(14, 1.4, 0.6));
      lamps.push(dir.clone().multiplyScalar(RR + 19));
      if (k % 2 === 0) {
        // Claws reaching back down towards the disc.
        const c0 = dir.clone().multiplyScalar(RR + 14).add(v3(0, 0, -8));
        const c1 = dir.clone().multiplyScalar(RR + 52).add(v3(0, 0, -60));
        const c2 = dir.clone().multiplyScalar(RR + 38).add(v3(0, 0, -118));
        mg.beam(am.mid, c0, c1, 7, 5);
        mg.beam(am.mid, c1, c2, 5, 4);
        mg.beam(am.greenDim, c0.clone().add(v3(0, 0, 3)), c1.clone().add(v3(0, 0, 3)), 1.2);
        mg.add(sphG(12), am.dark, c1, null, 5);
        mg.add(sphG(12), am.green, c2, null, 3.2);
        lamps.push(c2);
      }
    }
    mg.build(eng);
    // The inner ring and spokes turn slowly.
    const spinner = new THREE.Group();
    eng.add(spinner);
    const sm = new Merger();
    const RI = 46;
    sm.add(torG(0.09, 64), am.hull, O, null, RI);
    sm.add(torG(0.03, 64), am.green, v3(0, 0, 3), null, RI * 0.9);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      const dir = v3(Math.cos(a), Math.sin(a), 0);
      sm.beam(am.dark, dir.clone().multiplyScalar(RI + 3), dir.clone().multiplyScalar(RR - 8), 6, 4);
      sm.beam(am.green, dir.clone().multiplyScalar(RI + 4).add(v3(0, 0, 2.4)), dir.clone().multiplyScalar(RR - 10).add(v3(0, 0, 2.4)), 1);
      sm.add(boxG(), am.mid, dir.clone().multiplyScalar((RI + RR) / 2), new THREE.Euler(0, 0, a), v3(12, 9, 8));
    }
    sm.build(spinner);
    // Green coils wound round the big ring (lit in a chasing pulse).
    const NC = 40;
    const coils = new THREE.InstancedMesh(cg('coil', () => new THREE.TorusGeometry(1, 0.14, 6, 24)), disposable(new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false })), NC);
    {
      const m4 = new THREE.Matrix4();
      const q = new THREE.Quaternion();
      for (let i = 0; i < NC; i++) {
        const a = (i / NC) * Math.PI * 2;
        q.setFromUnitVectors(ZAX, v3(-Math.sin(a), Math.cos(a), 0));
        m4.compose(v3(Math.cos(a) * RR, Math.sin(a) * RR, 0), q, v3(12, 12, 12));
        coils.setMatrixAt(i, m4);
        coils.setColorAt(i, new THREE.Color(GREEN));
      }
    }
    eng.add(coils);
    const lampSprites = lamps.map((p) => {
      const s = bright(GREEN, 12, 1.4);
      s.position.copy(p);
      eng.add(s);
      return s;
    });

    // Streams of energy pulled up out of the disc into the coils.
    const curves: THREE.Curve<THREE.Vector3>[] = [];
    const toSys = (p: THREE.Vector3) => p.applyQuaternion(eng.quaternion).add(E);
    const NS = 8;
    for (let i = 0; i < NS; i++) {
      const a = (i / NS) * Math.PI * 2 + 0.2;
      const r = R * (2.1 + rnd() * 1.2);
      const out = v3(0, 0, 0).addScaledVector(H.du, Math.cos(a)).addScaledVector(H.dw, Math.sin(a));
      // The engine's local X/Y are not the disc's du/dw, so aim at the coil nearest this direction.
      const local = out.clone().applyQuaternion(eng.quaternion.clone().invert());
      const b = Math.atan2(local.y, local.x) + 0.25;
      const P0 = out.clone().multiplyScalar(r);
      const P3 = toSys(v3(Math.cos(b) * RR, Math.sin(b) * RR, -10));
      const P1 = P0.clone().addScaledVector(n, 90).addScaledVector(out, 20);
      const P2 = P3.clone().addScaledVector(n, -80).addScaledVector(out, 50);
      curves.push(new THREE.CubicBezierCurve3(P0, P1, P2, P3));
    }
    const tubes: THREE.BufferGeometry[] = [];
    const cOrange = new THREE.Color(0xffa040);
    const cGreen = new THREE.Color(GREEN);
    const ctmp = new THREE.Color();
    for (const c of curves) {
      for (const [rad, k] of [[2.6, 3.2], [7, 1.1]] as [number, number][]) {
        const tg = new THREE.TubeGeometry(c, 64, rad, 8, false);
        const uv = tg.attributes.uv;
        const col = new Float32Array(uv.count * 3);
        for (let i = 0; i < uv.count; i++) {
          const u = uv.getX(i);
          ctmp.copy(cOrange).lerp(cGreen, THREE.MathUtils.smoothstep(u, 0.35, 0.9)).multiplyScalar(k * Math.min(1, u * 8));
          col.set([ctmp.r, ctmp.g, ctmp.b], i * 3);
        }
        tg.setAttribute('color', new THREE.BufferAttribute(col, 3));
        tg.deleteAttribute('normal');
        tubes.push(tg);
      }
    }
    const streamMap = flowTexture().clone();
    streamMap.repeat.set(5, 1);
    const streamMat = disposable(new THREE.MeshBasicMaterial({
      map: streamMap, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false,
    }));
    const streams = new THREE.Mesh(mergeGeometries(tubes)!, streamMat);
    streams.frustumCulled = false;
    streams.renderOrder = 1;
    H.sys.add(streams);
    // Where each stream leaves the disc, a bright boiling spot.
    const roots = curves.map((c) => {
      const s = bright(0xffb050, 40, 0.8);
      s.position.copy(c.getPoint(0));
      H.sys.add(s);
      return s;
    });
    gasStream(H, C, 160, 10, R * 1.6, R * 3.6, 0, Math.PI * 2, 10, 0.2, 0xffb060, false);
    const cc = new THREE.Color();
    updaters.push((dt, t) => {
      spinner.rotation.z += dt * 0.08;
      streamMap.offset.x -= dt * 0.55;
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.6);
      streamMat.color.setScalar(0.8 + 0.4 * pulse);
      for (let i = 0; i < NC; i++) {
        const w = 0.5 + 0.5 * Math.sin(t * 4 - (i / NC) * Math.PI * 6);
        coils.setColorAt(i, cc.setHex(GREEN).multiplyScalar(0.5 + 2.2 * w ** 3));
      }
      coils.instanceColor!.needsUpdate = true;
      for (let i = 0; i < lampSprites.length; i++) lampSprites[i].scale.setScalar(Math.sin(t * 3 - i * 0.7) > 0 ? 14 : 6);
      for (let i = 0; i < roots.length; i++) roots[i].scale.setScalar(36 + 14 * Math.sin(t * 3.3 + i * 1.3));
      glowK.k = 1 + 0.08 * pulse;
    });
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
