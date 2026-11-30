import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { type City, type CityOptions, canvasTex, seeded } from '../city';
import { glow, glowSprite, glowTexture, mesh } from '../kit';

/**
 * TRAPPIST-1: a tiny, cool red dwarf star 40 light-years away with SEVEN
 * Earth-sized planets, packed so close together that the others hang in the
 * sky as big as our Moon. Every planet has the star low in its sky, larger
 * than our Sun looks and a deep red-orange, its warm light on everything, and
 * two or more sister planets in the sky as discs and crescents (real spheres
 * lit by the star, drifting slowly). The ground is at y = 0 (the path is
 * flattened onto it; the hopper rides 3 above). One planet per mission:
 *
 *   1001 (Seven Planets): a water world. A shallow teal sea with rolling waves
 *        and sun glitter, rocky islands with dark purple plants, sea stacks; the
 *        aliens' pump rigs stand in the water at the plazas, sucking it up.
 *   1009 (The Frozen Planet): the farthest one. Ice plains, pressure ridges,
 *        blue-white ice spires, drifting snow, a dark starry sky with the star
 *        small and low; alien heat-drills melting steaming holes.
 *   1013 (The Hot Planet): the closest one. Black rock, glowing lava rivers and
 *        pools either side, smoking vents, embers, and the star HUGE overhead.
 *   1019 (Planets in the Sky): a wide red-rock valley of strange purple-black
 *        plants (plants round a red star may be dark) and glowing spores; five
 *        sister planets in a row across the sky, crescents to half-lit; alien
 *        landing ships parked on the valley floor.
 *   1021 (The Seven-Star Walker, the boss): red cliffs close in to an arena past
 *        the end of the path, the star setting right behind it, and seven green
 *        alien beacon pylons in an arc behind the walker.
 */

type Kind = 'sea' | 'ice' | 'lava' | 'valley' | 'walker';
const KINDS: Record<number, Kind> = { 1001: 'sea', 1009: 'ice', 1013: 'lava', 1019: 'valley', 1021: 'walker' };
const ALIEN_GREEN = 0x5dff7a;

type PlanetType = 'rock' | 'ocean' | 'ice' | 'cloudy' | 'lava';
interface Look {
  fog: number;
  near: number;
  far: number;
  light: number;
  intensity: number;
  /** Sky colours from the top down to the horizon (the fog colour is the horizon). */
  sky: string[];
  stars: number;
  /** The star: direction (degrees right of ahead, degrees up) and angular radius (degrees). */
  sun: [number, number, number];
  /** How bright the star's disc is (keeps a huge one from blinding). */
  sunPower: number;
  /** `lit`: how far round towards us the light reaches (0: true crescents; more: fatter). */
  planets: { type: PlanetType; az: number; el: number; r: number; lit?: number }[];
  /** Warm fill light: sky colour, ground colour, intensity. */
  fill: [number, number, number];
}

const LOOKS: Record<Kind, Look> = {
  sea: {
    fog: 0xb4644c, near: 70, far: 520, light: 0xffc4a4, intensity: 2.4,
    sky: ['#1c0a1c', '#3a1228', '#6e2430', '#a8463c', '#d47a56'], stars: 120,
    sun: [-22, 8, 4.2], sunPower: 0.85,
    planets: [{ type: 'rock', az: 17, el: 15, r: 4.2 }, { type: 'ice', az: 31, el: 8, r: 2.1 }, { type: 'cloudy', az: -40, el: 17, r: 2.8 }],
    fill: [0xff9070, 0x24323a, 0.75],
  },
  ice: {
    fog: 0x4e2c3a, near: 55, far: 470, light: 0xffc8bc, intensity: 2.1,
    sky: ['#030209', '#07040f', '#140a1c', '#2e1626', '#4a2a36'], stars: 900,
    sun: [24, 4, 1.6], sunPower: 1.2,
    planets: [{ type: 'ocean', az: -14, el: 14, r: 3.8 }, { type: 'rock', az: -33, el: 8, r: 2.4 }, { type: 'cloudy', az: 6, el: 19, r: 1.8 }],
    fill: [0xb89ac8, 0x3a3048, 0.8],
  },
  lava: {
    fog: 0x5a1c0e, near: 40, far: 430, light: 0xff9a64, intensity: 1.9,
    sky: ['#120403', '#260805', '#401008', '#5a180a', '#6a2410'], stars: 0,
    sun: [10, 17, 16], sunPower: 0.5,
    planets: [{ type: 'rock', az: -23, el: 9, r: 2.8, lit: 0.6 }, { type: 'ocean', az: -34, el: 15, r: 1.7, lit: 0.9 }],
    fill: [0xff6a3a, 0x200804, 0.45],
  },
  valley: {
    fog: 0x9c4a34, near: 80, far: 580, light: 0xffbe98, intensity: 2.4,
    sky: ['#0a0410', '#1a0a1c', '#3a1426', '#6a2830', '#9c4a34'], stars: 400,
    sun: [37, 4, 2.8], sunPower: 1.15,
    planets: [
      { type: 'ice', az: 29, el: 10, r: 2.2, lit: 0.2 },
      { type: 'ocean', az: 15, el: 15, r: 4.4, lit: 0.5 },
      { type: 'rock', az: -2, el: 17, r: 6.2, lit: 0.9 },
      { type: 'cloudy', az: -18, el: 13, r: 3.4, lit: 1.4 },
      { type: 'lava', az: -31, el: 8, r: 2.4, lit: 2.2 },
    ],
    fill: [0xff8a6a, 0x2a1420, 0.75],
  },
  walker: {
    fog: 0xa4442a, near: 70, far: 520, light: 0xffb088, intensity: 2.5,
    sky: ['#14060c', '#2e0c16', '#561a1e', '#86301f', '#a4442a'], stars: 250,
    sun: [3, 7, 5.5], sunPower: 1.1,
    planets: [{ type: 'rock', az: -23, el: 15, r: 3.4 }, { type: 'ocean', az: 22, el: 17, r: 2.8 }, { type: 'ice', az: 35, el: 9, r: 1.7 }, { type: 'cloudy', az: -37, el: 8, r: 1.6 }],
    fill: [0xff8060, 0x2a1010, 0.75],
  },
};

export const FOG = LOOKS.sea.fog;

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

/** Cheap smooth noise from sines, about −1 … 1. */
function noise(x: number, z: number, s: number) {
  return Math.sin(x * 0.031 + 1.7 + s) * Math.cos(z * 0.027 + 0.3 + s * 0.7) * 0.6
    + Math.sin(x * 0.083 - z * 0.061 + 2.1 + s * 1.3) * 0.3
    + Math.sin(x * 0.17 + z * 0.21 + s * 2.1) * 0.1;
}
const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;

// ---- Sky ----------------------------------------------------------------------------

/** One panorama per planet: dark overhead down to the warm haze at the horizon, stars where it's dark. */
function skyFor(kind: Kind): THREE.Texture {
  return ct(`sky-${kind}`, () => {
    const L = LOOKS[kind];
    const W = 1024;
    const H = 512;
    const rnd = seeded(kind.length * 977 + 13);
    const t = canvasTex(W, H, (g) => {
      const grad = g.createLinearGradient(0, 0, 0, H);
      const at = [0, 0.16, 0.3, 0.41, 0.47];
      L.sky.forEach((c, i) => grad.addColorStop(at[i], c));
      grad.addColorStop(0.5, hex(L.fog));
      grad.addColorStop(0.56, hex(new THREE.Color(L.fog).multiplyScalar(0.8).getHex()));
      grad.addColorStop(1, hex(new THREE.Color(L.fog).multiplyScalar(0.45).getHex()));
      g.fillStyle = grad;
      g.fillRect(0, 0, W, H);
      // Stars, fading out into the haze.
      for (let i = 0; i < L.stars; i++) {
        const y = rnd() ** 1.6 * H * 0.42;
        const a = (0.25 + rnd() * 0.75) * (1 - y / (H * 0.44));
        const r = rnd() < 0.08 ? 1.3 : 0.6 + rnd() * 0.5;
        g.fillStyle = `rgba(${rnd() < 0.3 ? '255,215,190' : '235,235,255'},${a})`;
        g.beginPath();
        g.arc(rnd() * W, y, r, 0, Math.PI * 2);
        g.fill();
      }
      // A soft brighter band of haze just above the horizon, and thin high wisps.
      const band = g.createLinearGradient(0, H * 0.38, 0, H * 0.5);
      band.addColorStop(0, 'rgba(255,170,130,0)');
      band.addColorStop(1, `rgba(255,170,130,${kind === 'ice' ? 0.12 : 0.22})`);
      g.fillStyle = band;
      g.fillRect(0, H * 0.38, W, H * 0.12);
      for (let i = 0; i < (kind === 'lava' ? 50 : 22); i++) {
        const x = rnd() * W;
        const y = H * (0.25 + rnd() * 0.22);
        const len = 80 + rnd() * 220;
        const gr = g.createLinearGradient(x - len / 2, 0, x + len / 2, 0);
        const c = kind === 'lava' ? '60,14,8' : '255,190,160';
        const a = kind === 'lava' ? 0.18 + rnd() * 0.2 : 0.04 + rnd() * 0.06;
        gr.addColorStop(0, `rgba(${c},0)`);
        gr.addColorStop(0.5, `rgba(${c},${a})`);
        gr.addColorStop(1, `rgba(${c},0)`);
        g.fillStyle = gr;
        g.beginPath();
        g.ellipse(x, y, len / 2, 2 + rnd() * 6, 0, 0, Math.PI * 2);
        g.fill();
      }
    });
    t.mapping = THREE.EquirectangularReflectionMapping;
    t.anisotropy = 1;
    return t;
  });
}

export function sky(): THREE.Texture {
  return skyFor('sea');
}

// ---- Textures -----------------------------------------------------------------------

/** Pale grit: blotches, specks and (optionally) cracks, grey to be tinted by vertex colours. Tiles. */
function gritTexture(cracks: boolean) {
  return ct(`grit${cracks}`, () => {
    const rnd = seeded(cracks ? 71 : 37);
    const S = 256;
    const t = canvasTex(S, S, (g) => {
      g.fillStyle = '#d4d0cc';
      g.fillRect(0, 0, S, S);
      const blot = (n: number, rmin: number, rmax: number, cols: string[]) => {
        for (let i = 0; i < n; i++) {
          const x = rnd() * S;
          const y = rnd() * S;
          const r = rmin + rnd() * (rmax - rmin);
          g.fillStyle = cols[Math.floor(rnd() * cols.length)];
          for (const dx of [-S, 0, S]) {
            for (const dy of [-S, 0, S]) {
              g.beginPath();
              g.ellipse(x + dx, y + dy, r, r * (0.5 + rnd() * 0.5), rnd() * 3, 0, Math.PI * 2);
              g.fill();
            }
          }
        }
      };
      blot(70, 10, 34, ['rgba(90,80,80,0.12)', 'rgba(255,250,245,0.14)', 'rgba(60,55,55,0.1)']);
      blot(800, 0.6, 1.8, ['rgba(50,45,45,0.45)', 'rgba(90,80,78,0.4)', 'rgba(255,250,245,0.35)']);
      blot(100, 1.5, 3.5, ['rgba(40,36,36,0.5)', 'rgba(70,64,62,0.5)']);
      if (cracks) {
        g.strokeStyle = 'rgba(20,16,16,0.6)';
        g.lineCap = 'round';
        for (let i = 0; i < 26; i++) {
          let x = rnd() * S;
          let y = rnd() * S;
          let a = rnd() * 6.3;
          g.lineWidth = 0.8 + rnd() * 1.6;
          g.beginPath();
          g.moveTo(x, y);
          for (let k = 0; k < 9; k++) {
            a += (rnd() - 0.5) * 1.2;
            x += Math.cos(a) * 9;
            y += Math.sin(a) * 9;
            g.lineTo(x, y);
          }
          g.stroke();
        }
      }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  });
}

/** Ice and snow: white with blue hollows, wind streaks (sastrugi) and fine cracks. Tiles. */
function iceTexture() {
  return ct('trapIce', () => {
    const rnd = seeded(53);
    const S = 256;
    const t = canvasTex(S, S, (g) => {
      g.fillStyle = '#eef3fa';
      g.fillRect(0, 0, S, S);
      for (let i = 0; i < 90; i++) {
        const x = rnd() * S;
        const y = rnd() * S;
        const r = 8 + rnd() * 34;
        const grad = g.createRadialGradient(x, y, 0, x, y, r);
        const c = rnd() < 0.55 ? '150,190,235' : '255,255,255';
        grad.addColorStop(0, `rgba(${c},0.28)`);
        grad.addColorStop(1, `rgba(${c},0)`);
        g.fillStyle = grad;
        for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) g.fillRect(x - r + dx, y - r + dy, r * 2, r * 2);
      }
      // Wind streaks.
      for (let i = 0; i < 60; i++) {
        const x = rnd() * S;
        const y = rnd() * S;
        const l = 20 + rnd() * 50;
        g.strokeStyle = `rgba(${rnd() < 0.5 ? '170,200,235' : '255,255,255'},0.35)`;
        g.lineWidth = 1 + rnd() * 2;
        for (const dx of [-S, 0, S]) {
          g.beginPath();
          g.moveTo(x + dx, y);
          g.quadraticCurveTo(x + dx + l / 2, y + (rnd() - 0.5) * 6, x + dx + l, y + (rnd() - 0.5) * 4);
          g.stroke();
        }
      }
      g.strokeStyle = 'rgba(110,150,205,0.22)';
      for (let i = 0; i < 14; i++) {
        let x = rnd() * S;
        let y = rnd() * S;
        let a = rnd() * 6.3;
        g.lineWidth = 0.6 + rnd();
        g.beginPath();
        g.moveTo(x, y);
        for (let k = 0; k < 8; k++) {
          a += (rnd() - 0.5) * 1.4;
          x += Math.cos(a) * 10;
          y += Math.sin(a) * 10;
          g.lineTo(x, y);
        }
        g.stroke();
      }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  });
}

/** Cloudy noise for lava, the star's surface and the planets: soft blobs at several sizes, grey. Tiles. */
function cloudTexture(seed: number, S = 256) {
  return ct(`cloud${seed},${S}`, () => {
    const rnd = seeded(seed);
    const t = canvasTex(S, S, (g) => {
      g.fillStyle = '#808080';
      g.fillRect(0, 0, S, S);
      for (const [n, rmin, rmax, a] of [[40, S * 0.12, S * 0.3, 0.25], [160, S * 0.04, S * 0.1, 0.3], [600, S * 0.01, S * 0.03, 0.35]] as [number, number, number, number][]) {
        for (let i = 0; i < n; i++) {
          const x = rnd() * S;
          const y = rnd() * S;
          const r = rmin + rnd() * (rmax - rmin);
          const v = rnd() < 0.5 ? 255 : 0;
          const grad = g.createRadialGradient(x, y, 0, x, y, r);
          grad.addColorStop(0, `rgba(${v},${v},${v},${a})`);
          grad.addColorStop(1, `rgba(${v},${v},${v},0)`);
          g.fillStyle = grad;
          for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) g.fillRect(x - r + dx, y - r + dy, r * 2, r * 2);
        }
      }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.NoColorSpace;
    return t;
  });
}

/** The lava: a crust of dark plates with bright cracks between them (R = heat). Tiles. */
function lavaTexture() {
  return ct('trapLava', () => {
    const rnd = seeded(91);
    const S = 256;
    const t = canvasTex(S, S, (g) => {
      g.fillStyle = '#d8d8d8';
      g.fillRect(0, 0, S, S);
      // Dark crust plates: blobs, with the hot lava showing between.
      for (let i = 0; i < 70; i++) {
        const x = rnd() * S;
        const y = rnd() * S;
        const r = 8 + rnd() * 22;
        const grad = g.createRadialGradient(x, y, r * 0.3, x, y, r);
        grad.addColorStop(0, 'rgba(20,20,20,0.85)');
        grad.addColorStop(0.75, 'rgba(40,40,40,0.55)');
        grad.addColorStop(1, 'rgba(60,60,60,0)');
        g.fillStyle = grad;
        for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) {
          g.beginPath();
          g.ellipse(x + dx, y + dy, r, r * (0.6 + rnd() * 0.4), rnd() * 3, 0, Math.PI * 2);
          g.fill();
        }
      }
      for (let i = 0; i < 400; i++) {
        g.fillStyle = `rgba(255,255,255,${0.2 + rnd() * 0.4})`;
        g.fillRect(rnd() * S, rnd() * S, 1 + rnd() * 2, 1 + rnd() * 2);
      }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.NoColorSpace;
    return t;
  });
}

/** A planet's map (equirectangular), by type. */
function planetTexture(type: PlanetType) {
  return ct(`planet-${type}`, () => {
    const rnd = seeded(type.length * 131 + type.charCodeAt(0));
    const W = 256;
    const H = 128;
    return canvasTex(W, H, (g) => {
      const base: Record<PlanetType, string> = { rock: '#9a7466', ocean: '#2a6a7e', ice: '#dfe8f0', cloudy: '#d8b490', lava: '#2a1a16' };
      g.fillStyle = base[type];
      g.fillRect(0, 0, W, H);
      const blob = (n: number, rmin: number, rmax: number, cols: string[], squash = 0.6) => {
        for (let i = 0; i < n; i++) {
          const x = rnd() * W;
          const y = H * 0.08 + rnd() * H * 0.84;
          const r = rmin + rnd() * (rmax - rmin);
          g.fillStyle = cols[Math.floor(rnd() * cols.length)];
          for (const dx of [-W, 0, W]) {
            g.beginPath();
            g.ellipse(x + dx, y, r, r * squash, rnd() * 0.6 - 0.3, 0, Math.PI * 2);
            g.fill();
          }
        }
      };
      if (type === 'rock') {
        blob(30, 8, 26, ['rgba(70,44,40,0.45)', 'rgba(190,150,130,0.35)', 'rgba(110,70,60,0.4)']);
        // Craters.
        for (let i = 0; i < 40; i++) {
          const x = rnd() * W;
          const y = 10 + rnd() * (H - 20);
          const r = 1.5 + rnd() ** 2 * 7;
          g.strokeStyle = 'rgba(230,200,180,0.35)';
          g.fillStyle = 'rgba(60,40,36,0.35)';
          g.lineWidth = 1;
          g.beginPath();
          g.arc(x, y, r, 0, Math.PI * 2);
          g.fill();
          g.stroke();
        }
      } else if (type === 'ocean') {
        blob(14, 6, 20, ['rgba(120,100,80,0.9)', 'rgba(90,80,60,0.9)'], 0.7);
        g.fillStyle = 'rgba(240,248,255,0.9)';
        g.fillRect(0, 0, W, 9);
        g.fillRect(0, H - 9, W, 9);
        // Swirling clouds.
        g.strokeStyle = 'rgba(255,255,255,0.55)';
        g.lineCap = 'round';
        for (let i = 0; i < 46; i++) {
          const x = rnd() * W;
          const y = 12 + rnd() * (H - 24);
          const l = 14 + rnd() * 40;
          g.lineWidth = 1.5 + rnd() * 3.5;
          g.beginPath();
          g.moveTo(x, y);
          g.bezierCurveTo(x + l * 0.3, y - 5 * rnd(), x + l * 0.7, y + 5 * rnd(), x + l, y + (rnd() - 0.5) * 6);
          g.stroke();
        }
      } else if (type === 'ice') {
        blob(30, 4, 18, ['rgba(160,195,230,0.4)', 'rgba(255,255,255,0.6)', 'rgba(200,170,160,0.25)']);
        g.strokeStyle = 'rgba(120,90,90,0.45)';
        for (let i = 0; i < 26; i++) {
          let x = rnd() * W;
          let y = rnd() * H;
          let a = rnd() * 6.3;
          g.lineWidth = 0.7 + rnd();
          g.beginPath();
          g.moveTo(x, y);
          for (let k = 0; k < 7; k++) {
            a += (rnd() - 0.5) * 0.8;
            x += Math.cos(a) * 9;
            y += Math.sin(a) * 4;
            g.lineTo(x, y);
          }
          g.stroke();
        }
      } else if (type === 'cloudy') {
        // Thick bands of cloud.
        for (let y = 0; y < H; y += 3) {
          const v = Math.sin(y * 0.21) * 0.5 + Math.sin(y * 0.07 + 1) * 0.5;
          g.fillStyle = v > 0 ? `rgba(255,235,205,${v * 0.35})` : `rgba(150,100,70,${-v * 0.35})`;
          g.fillRect(0, y, W, 3);
        }
        blob(40, 6, 22, ['rgba(255,240,220,0.25)', 'rgba(170,120,90,0.2)'], 0.3);
      } else {
        // Lava world: dark crust with bright cracks.
        g.strokeStyle = 'rgba(255,120,40,0.9)';
        g.lineCap = 'round';
        for (let i = 0; i < 40; i++) {
          let x = rnd() * W;
          let y = 8 + rnd() * (H - 16);
          let a = rnd() * 6.3;
          g.lineWidth = 0.8 + rnd() * 1.8;
          g.beginPath();
          g.moveTo(x, y);
          for (let k = 0; k < 6; k++) {
            a += (rnd() - 0.5) * 1.4;
            x += Math.cos(a) * 8;
            y += Math.sin(a) * 6;
            g.lineTo(x, y);
          }
          g.stroke();
        }
        blob(10, 3, 8, ['rgba(255,150,60,0.8)']);
      }
    });
  });
}

/** A soft ring of foam (white on clear), for round the sea stacks. */
function foamTexture() {
  return ct('trapFoam', () => canvasTex(64, 64, (g) => {
    const rnd = seeded(17);
    const grad = g.createRadialGradient(32, 32, 10, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.75)');
    grad.addColorStop(0.7, 'rgba(255,255,255,0.25)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 40; i++) {
      g.fillStyle = `rgba(0,0,0,${0.3 + rnd() * 0.5})`;
      g.beginPath();
      g.arc(rnd() * 64, rnd() * 64, 1 + rnd() * 3, 0, Math.PI * 2);
      g.fill();
    }
  }));
}

/** A swirl (white on clear) for the water rushing into the pump intakes. */
function swirlTexture() {
  return ct('trapSwirl', () => canvasTex(128, 128, (g) => {
    g.translate(64, 64);
    g.lineCap = 'round';
    for (let k = 0; k < 5; k++) {
      g.rotate((Math.PI * 2) / 5);
      g.strokeStyle = 'rgba(255,255,255,0.7)';
      g.lineWidth = 3;
      g.beginPath();
      for (let i = 0; i <= 30; i++) {
        const a = i * 0.12;
        const r = 10 + i * 1.7;
        g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      }
      g.stroke();
    }
  }));
}

// ---- Geometry -----------------------------------------------------------------------

/** A lumpy rock, about unit radius, flatter than tall. */
function rockGeo(variant: number, detail = 1) {
  return cg(`trapRock${variant},${detail}`, () => {
    const geo = new THREE.IcosahedronGeometry(1, detail);
    const pos = geo.attributes.position;
    const s = variant * 1.9 + 0.4;
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).normalize();
      const r = 1 + 0.22 * Math.sin(3.1 * v.x + s) * Math.sin(2.7 * v.y + 2 * s) * Math.sin(3.3 * v.z + 3 * s) + 0.1 * Math.sin(6 * v.x + 7 * v.z + s);
      v.multiplyScalar(r);
      v.y *= 0.62 + (variant % 2) * 0.15;
      v.x *= 1 + variant * 0.12;
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    geo.computeVertexNormals();
    return geo;
  });
}

/**
 * A sea stack / hoodoo: a craggy column of layered rock, unit height, wider at
 * the foot, vertex coloured in grey bands (tinted per instance) with a pale cap.
 */
function stackGeo(variant: number) {
  return cg(`trapStack${variant}`, () => {
    const s = variant * 2.1 + 0.5;
    const prof: THREE.Vector2[] = [];
    for (let k = 0; k <= 14; k++) {
      const y = k / 14;
      // Steep sides with a few ledges where softer layers wore away.
      const ledge = (Math.sin(y * 17 + s) > 0.55 ? -0.035 : 0) + (Math.sin(y * 7 + s * 2) > 0.7 ? 0.03 : 0);
      const r = 0.3 * (1 - y) ** 3 + 0.17 + ledge + (k === 14 ? -0.04 : 0);
      prof.push(new THREE.Vector2(r, y));
    }
    prof.push(new THREE.Vector2(0.06, 1.0), new THREE.Vector2(0.0, 1.02));
    const geo = new THREE.LatheGeometry(prof, 9).toNonIndexed();
    const pos = geo.attributes.position;
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const a = Math.atan2(z, x);
      const k = 1 + 0.18 * Math.sin(a * 3 + s + y * 4) + 0.12 * Math.sin(a * 7 + y * 9 + s) + 0.06 * Math.sin(a * 13 + y * 23);
      pos.setXYZ(i, x * k, y, z * k);
      const band = 0.62 + 0.22 * Math.sin(y * 37 + s) + 0.1 * Math.sin(y * 91);
      const cap = y > 0.97 ? 1 : 0;
      col.set(cap ? [0.95, 0.85, 0.8] : [band, band * 0.96, band * 0.94], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    return geo;
  });
}

/** A cluster of ice crystals (unit height for the tallest), tilted a little apart. */
function spireGeo(variant: number) {
  return cg(`trapSpire${variant}`, () => {
    const rnd = seeded(variant * 17 + 3);
    const parts: THREE.BufferGeometry[] = [];
    const n = 3 + variant;
    for (let k = 0; k < n; k++) {
      const h = k === 0 ? 1 : 0.35 + rnd() * 0.45;
      const r = h * (0.09 + rnd() * 0.04);
      const c = new THREE.CylinderGeometry(0, r, h, 5, 1).translate(0, h / 2, 0);
      const base = new THREE.CylinderGeometry(r, r * 1.15, h * 0.12, 5, 1).translate(0, -h * 0.05, 0);
      const both = mergeGeometries([c.toNonIndexed(), base.toNonIndexed()])!;
      both.rotateZ(k === 0 ? 0 : (rnd() - 0.5) * 0.7);
      both.rotateX(k === 0 ? 0 : (rnd() - 0.5) * 0.7);
      both.translate(k === 0 ? 0 : (rnd() - 0.5) * 0.25, 0, k === 0 ? 0 : (rnd() - 0.5) * 0.25);
      parts.push(both);
    }
    const g = mergeGeometries(parts)!;
    g.deleteAttribute('uv');
    g.computeVertexNormals();
    return g;
  });
}

/** A cluster of basalt columns (hexagonal), unit height for the tallest. */
function basaltGeo(variant: number) {
  return cg(`trapBasalt${variant}`, () => {
    const rnd = seeded(variant * 29 + 7);
    const parts: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 7; k++) {
      const h = k === 0 ? 1 : 0.3 + rnd() * 0.6;
      const a = (k / 6) * Math.PI * 2;
      const d = k === 0 ? 0 : 0.17;
      parts.push(new THREE.CylinderGeometry(0.1, 0.1, h, 6, 1).toNonIndexed().translate(Math.cos(a) * d, h / 2, Math.sin(a) * d));
    }
    const g = mergeGeometries(parts)!;
    g.deleteAttribute('uv');
    g.computeVertexNormals();
    return g;
  });
}

/** An alien plant: a tall stalk ending in a bulb (unit height), dark purple-black, lighter towards the tip. */
function stalkGeo() {
  return cg('trapStalk', () => {
    const prof: [number, number][] = [[0.07, 0], [0.05, 0.2], [0.035, 0.55], [0.03, 0.78], [0.08, 0.84], [0.11, 0.9], [0.09, 0.96], [0.03, 1.0], [0, 1.01]];
    const geo = new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 7);
    // Bend it over a little.
    const pos = geo.attributes.position;
    const col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      pos.setX(i, pos.getX(i) + y * y * 0.12);
      const tip = THREE.MathUtils.smoothstep(y, 0.75, 0.95);
      col.set([0.16 + tip * 0.5, 0.08 + tip * 0.08, 0.2 + tip * 0.45], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    return geo;
  });
}

/** An alien plant: a fan of long curling blades from the ground (unit height), near-black purple with redder edges. */
function frondGeo() {
  return cg('trapFrond', () => {
    const parts: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 7; k++) {
      const L = 0.75 + (k % 3) * 0.12;
      const p = new THREE.PlaneGeometry(0.16, L, 1, 6).toNonIndexed();
      const pos = p.attributes.position;
      const col = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i++) {
        const y = pos.getY(i) + L / 2;
        const f = y / L;
        // Taper to a point, curl outwards.
        pos.setX(i, pos.getX(i) * (1 - f * 0.85));
        pos.setY(i, y);
        pos.setZ(i, f * f * 0.45);
        const edge = Math.abs(pos.getX(i)) > 0.03 ? 0.08 : 0;
        col.set([0.12 + f * 0.18 + edge, 0.04 + f * 0.03, 0.12 + f * 0.12], i * 3);
      }
      p.setAttribute('color', new THREE.BufferAttribute(col, 3));
      p.rotateX(-0.15);
      p.rotateY((k / 7) * Math.PI * 2 + k * 0.3);
      parts.push(p);
    }
    const g = mergeGeometries(parts)!;
    g.computeVertexNormals();
    return g;
  });
}

// ---- Merging ------------------------------------------------------------------------

/** Merge every static, opaque mesh under `root` into one mesh per material. */
function mergeStatic(root: THREE.Object3D) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert();
  const groups = new Map<string, { mat: THREE.Material; geos: THREE.BufferGeometry[]; meshes: THREE.Mesh[]; shadow: boolean }>();
  const m4 = new THREE.Matrix4();
  const walk = (o: THREE.Object3D) => {
    if (o.userData.dynamic) return;
    for (const c of o.children) walk(c);
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || Array.isArray(m.material)) return;
    const mat = m.material as THREE.Material;
    if (mat.transparent || m.renderOrder !== 0) return;
    const src = m.geometry;
    if (!src.attributes.position || !src.attributes.normal || !src.attributes.uv) return;
    m4.multiplyMatrices(inv, m.matrixWorld);
    if (m4.determinant() < 0) return;
    let gr = groups.get(mat.uuid);
    if (!gr) {
      gr = { mat, geos: [], meshes: [], shadow: false };
      groups.set(mat.uuid, gr);
    }
    const g = src.index ? src.toNonIndexed() : src.clone();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    g.morphAttributes = {};
    g.clearGroups();
    g.applyMatrix4(m4);
    gr.geos.push(g);
    gr.meshes.push(m);
    gr.shadow ||= m.castShadow;
  };
  walk(root);
  for (const gr of groups.values()) {
    if (gr.meshes.length < 2) continue;
    const merged = mergeGeometries(gr.geos);
    if (!merged) continue;
    for (const m of gr.meshes) m.removeFromParent();
    const big = new THREE.Mesh(merged, gr.mat);
    big.castShadow = gr.shadow;
    root.add(big);
  }
}

// ---- Shaders ------------------------------------------------------------------------

const BALL_VERT = `
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vNw;
  varying vec3 vV;
  varying float vUp;
  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vNw = normalize(mat3(modelMatrix) * normal);
    vec4 mv = viewMatrix * wp;
    vN = normalize(normalMatrix * normal);
    vV = -mv.xyz;
    vUp = normalize(wp.xyz - cameraPosition).y;
    gl_Position = projectionMatrix * mv;
  }`;

/** The red dwarf: limb-darkened, boiling slowly, a few dark spots. */
const SUN_FRAG = `
  uniform sampler2D map;
  uniform float time;
  uniform float power;
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    float mu = max(dot(normalize(vN), normalize(vV)), 0.0);
    float a = texture2D(map, vUv * vec2(3.0, 1.5) + vec2(time * 0.006, 0.0)).r;
    float b = texture2D(map, vUv * vec2(5.0, 2.5) - vec2(time * 0.004, time * 0.002)).r;
    float n = a * 0.6 + b * 0.4;
    vec3 c = mix(vec3(0.55, 0.06, 0.015), vec3(1.2, 0.3, 0.07), pow(mu, 0.55));
    c *= 0.78 + 0.45 * n;
    c *= 1.0 - smoothstep(0.27, 0.2, b) * 0.35 * step(0.3, mu);
    gl_FragColor = vec4(c * power, 1.0);
  }`;

/** A planet lit by the red star: a crescent or half, a thin glowing rim of air, a hint of haze low down. */
const PLANET_FRAG = `
  uniform sampler2D map;
  uniform vec3 lightDir;
  uniform vec3 haze;
  uniform vec3 air;
  uniform float emit;
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vNw;
  varying vec3 vV;
  varying float vUp;
  void main() {
    vec3 tex = texture2D(map, vUv).rgb;
    float d = dot(normalize(vNw), lightDir);
    float day = smoothstep(-0.08, 0.3, d);
    float mu = max(dot(normalize(vN), normalize(vV)), 0.0);
    float fres = pow(1.0 - mu, 3.0);
    vec3 c = tex * vec3(1.35, 0.72, 0.55) * day * 1.15;
    c += tex * vec3(0.07, 0.05, 0.075) + haze * 0.06;
    c += air * fres * smoothstep(-0.25, 0.4, d) * 0.9;
    c += tex * vec3(1.6, 0.45, 0.12) * emit * (1.0 - day) * smoothstep(0.35, 0.8, tex.r);
    float h = 1.0 - smoothstep(0.0, 0.3, vUp);
    c = mix(c, haze, h * 0.55);
    gl_FragColor = vec4(c, 1.0);
  }`;

/** The sea: rolling waves, sky reflected at a glance, the star's glitter, foam at the shores. */
const WATER_VERT = `
  attribute float depth;
  uniform float time;
  varying vec3 vW;
  varying float vDepth;
  #include <fog_pars_vertex>
  void main() {
    vec3 p = position;
    p.y += sin(p.x * 0.11 + time * 1.1) * 0.16 + sin(p.z * 0.09 - time * 0.9 + p.x * 0.03) * 0.2 + sin((p.x + p.z) * 0.23 + time * 1.7) * 0.07;
    vec4 wp = modelMatrix * vec4(p, 1.0);
    vW = wp.xyz;
    vDepth = depth;
    vec4 mvPosition = viewMatrix * wp;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const WATER_FRAG = `
  uniform float time;
  uniform vec3 deep;
  uniform vec3 shallow;
  uniform vec3 skyCol;
  uniform vec3 sunCol;
  uniform vec3 sunDir;
  varying vec3 vW;
  varying float vDepth;
  #include <fog_pars_fragment>
  vec2 wave(vec2 q, vec2 dir, float k, float w, float a) {
    float ph = dot(q, dir) * k + time * w;
    return dir * (a * k * cos(ph));
  }
  void main() {
    vec2 q = vW.xz;
    vec2 g = wave(q, vec2(0.8, 0.6), 0.31, 1.6, 0.16) + wave(q, vec2(-0.4, 0.92), 0.47, 2.1, 0.1)
      + wave(q, vec2(0.97, -0.24), 0.83, 2.9, 0.05) + wave(q, vec2(-0.7, -0.7), 1.37, 3.7, 0.028)
      + wave(q, vec2(0.2, 0.98), 2.3, 4.6, 0.014);
    vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
    vec3 v = normalize(cameraPosition - vW);
    float fres = pow(1.0 - max(dot(n, v), 0.0), 3.0);
    float dep = clamp(vDepth / 3.5, 0.0, 1.0);
    vec3 c = mix(shallow, deep, dep);
    c = mix(c, skyCol, 0.04 + fres * 0.4);
    vec3 h = normalize(sunDir + v);
    float spec = pow(max(dot(n, h), 0.0), 220.0);
    c += sunCol * (spec * 3.0 + pow(max(dot(n, h), 0.0), 24.0) * 0.08);
    float foam = (1.0 - smoothstep(0.0, 0.9, vDepth)) * (0.55 + 0.45 * sin(vW.x * 0.7 + vW.z * 0.5 + time * 2.0));
    c = mix(c, vec3(1.0, 0.92, 0.88), foam * 0.75);
    gl_FragColor = vec4(c, mix(0.6, 0.94, dep) + foam * 0.3);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    #include <fog_fragment>
  }`;

/** Lava: the crust drifting along, bright where it cracks, pulsing. */
const LAVA_VERT = `
  varying vec2 vXZ;
  #include <fog_pars_vertex>
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vXZ = wp.xz;
    vec4 mvPosition = viewMatrix * wp;
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }`;
const LAVA_FRAG = `
  uniform sampler2D map;
  uniform sampler2D churn;
  uniform float time;
  uniform float pulse;
  varying vec2 vXZ;
  #include <fog_pars_fragment>
  void main() {
    float a = texture2D(map, vXZ / 26.0 + vec2(0.0, time * 0.035)).r;
    float b = texture2D(map, vXZ / 41.0 + vec2(0.31, time * 0.021)).r;
    float w = texture2D(churn, vXZ / 60.0 + vec2(time * 0.01, time * 0.012)).r;
    float heat = a * 0.55 + b * 0.45 + (w - 0.5) * 0.5;
    vec3 c = mix(vec3(0.35, 0.04, 0.0), vec3(1.35, 0.32, 0.04), smoothstep(0.25, 0.55, heat));
    c = mix(c, vec3(2.0, 1.05, 0.38), smoothstep(0.6, 0.8, heat));
    c *= pulse;
    gl_FragColor = vec4(c, 1.0);
    #include <fog_fragment>
  }`;

// ---- The scene ----------------------------------------------------------------------

export function build(path: THREE.Curve<THREE.Vector3>, opts: CityOptions): City {
  const kind: Kind = KINDS[opts.seed] ?? 'sea';
  const L = LOOKS[kind];
  const sea = kind === 'sea';
  const ice = kind === 'ice';
  const lava = kind === 'lava';
  const valley = kind === 'valley';
  const walker = kind === 'walker';
  const rocky = valley || walker;
  const rnd = seeded(opts.seed);
  const ns = (opts.seed % 97) * 0.37;
  const root = new THREE.Group();
  const curve = new THREE.CatmullRomCurve3(path.getSpacedPoints(80).map((v) => new THREE.Vector3(v.x, 0, v.z)), false, 'catmullrom', 0.35);
  const len = curve.getLength();
  const disposable = <M extends THREE.Material>(m: M) => {
    m.userData.disposable = true;
    return m;
  };
  const UP = new THREE.Vector3(0, 1, 0);
  /** A point along the path on the ground; past either end it carries on straight. */
  const frame = (u: number) => {
    const c = Math.min(1, Math.max(0, u));
    const t = curve.getTangentAt(c);
    const p = curve.getPointAt(c).addScaledVector(t, (u - c) * len);
    const n = new THREE.Vector3().crossVectors(t, UP).normalize();
    return { p, t, n };
  };
  const smoothstep = (a: number, b: number, x: number) => {
    const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return k * k * (3 - 2 * k);
  };
  const plazas = opts.plazas ?? [];
  const inPlaza = (u: number) => plazas.some(([a, b]) => u >= a && u <= b);
  /** 1 inside a plaza, 0 well outside, soft in between. */
  const plazaK = (u: number) => {
    let k = 0;
    for (const [a, b] of plazas) k = Math.max(k, smoothstep(a - 0.04, a, u) * smoothstep(b + 0.04, b, u));
    return k;
  };

  // The boss's arena (1021): past the end of the path, ringed by cliffs.
  const pathEnd = path.getPointAt(1);
  const BOSS = new THREE.Vector3(pathEnd.x, 0, pathEnd.z - 65);
  const ARENA = new THREE.Vector3(BOSS.x, 0, BOSS.z - 6);
  const ARENA_RX = 64;
  const ARENA_RZ = 60;

  // The line kept clear, run on past both ends.
  const U0 = -90 / len;
  const U1 = 1 + (walker ? 15 : 170) / len;
  const NC = 260;
  const cP: THREE.Vector3[] = [];
  const cN: THREE.Vector3[] = [];
  const cU: number[] = [];
  for (let i = 0; i <= NC; i++) {
    const u = U0 + (i / NC) * (U1 - U0);
    const f = frame(u);
    cP.push(f.p);
    cN.push(f.n);
    cU.push(u);
  }
  let nearU = 0;
  let nearSide = 1;
  /** Distance to the clear line (and sets `nearU`, `nearSide`). */
  const pathDist = (x: number, z: number) => {
    let best = Infinity;
    let bi = 0;
    for (let i = 0; i <= NC; i++) {
      const c = cP[i];
      const dx = c.x - x;
      const dz = c.z - z;
      const d = dx * dx + dz * dz;
      if (d < best) {
        best = d;
        bi = i;
      }
    }
    nearU = cU[bi];
    nearSide = (x - cP[bi].x) * cN[bi].x + (z - cP[bi].z) * cN[bi].z < 0 ? -1 : 1;
    return Math.sqrt(best);
  };

  // ---- The ground's shape, per planet ----
  const LAVA_Y = -0.3;
  let lavaK = 0;
  let glowK = 0;
  /** Where the lava river runs, out from the path on this side, at this distance along. */
  const riverOff = (along: number, side: number, u: number) => 26 + 6 * Math.sin(along * 0.017 + side * 1.7) + 3 * Math.sin(along * 0.043 + side) + plazaK(u) * 9;
  const walkerOpen = (x: number, z: number, d: number, u: number) => {
    const dIn = 56 - 26 * smoothstep(0.42, 0.97, u);
    const e = Math.hypot((x - ARENA.x) / ARENA_RX, (z - ARENA.z) / ARENA_RZ) + noise(x * 2.5, z * 2.5, ns) * 0.05;
    return Math.min(d / dIn + noise(x * 3, z * 3, ns + 4) * 0.05, e);
  };
  /** Terraced cliffs: steps of rock with steep faces, `hw` high in all. */
  const terrace = (hw: number, step: number) => {
    const k = hw / step;
    const i = Math.floor(k);
    return (i + smoothstep(0.55, 0.95, k - i)) * step;
  };
  const groundH = (x: number, z: number, d: number, u: number, side: number) => {
    const n = noise(x, z, ns);
    const n2 = noise(z * 1.7, x * 1.7, ns + 3);
    const pk = plazaK(Math.min(1, Math.max(0, u)));
    lavaK = 0;
    glowK = 0;
    if (sea) {
      const ramp = smoothstep(17 + pk * 12, 36 + pk * 12, d);
      const far = smoothstep(90, 300, d);
      const b = noise(x * 1.6, z * 1.6, ns) * 0.75 + noise(z * 3.1, x * 3.1, ns + 2) * 0.45 + far * 0.45;
      const land = Math.max(0, b - 0.18);
      return -3.2 + n2 * 0.6 + land ** 1.25 * (26 + far * 40) * ramp;
    }
    if (ice) {
      const ramp = smoothstep(11 + pk * 10, 24 + pk * 10, d);
      const r1 = (1 - Math.abs(noise(x * 1.15, z * 0.55, ns + 1))) ** 4;
      const r2 = (1 - Math.abs(noise(z * 0.9, x * 1.4, ns + 6))) ** 5;
      const ridges = (r1 * (4.5 + 3 * n2) + r2 * (3.5 + 2 * n)) * (0.5 + 0.7 * smoothstep(20, 60, d));
      const far = smoothstep(90, 270, d) * (26 + 22 * n2) * (0.7 + 0.5 * Math.abs(n));
      return n * 0.15 + ramp * (ridges + 0.5 * n) + far;
    }
    if (lava) {
      const along = u * len;
      let h = smoothstep(11, 22, d) * (1.2 + 1.5 * n + 0.8 * Math.abs(n2)) + smoothstep(70, 240, d) * (22 + 18 * n2);
      const off = riverOff(along, side, u);
      const w = 8 + 2.5 * Math.sin(along * 0.03 + side * 3);
      const dr = Math.abs(d - off);
      let k = smoothstep(w, w * 0.55, dr);
      let gk = smoothstep(w + 4, w * 0.7, dr);
      // Pools of lava further out.
      if (d > 42 && d < 150) {
        const p = noise(x * 2.2, z * 2.2, ns + 8) + 0.25 * n;
        k = Math.max(k, smoothstep(0.42, 0.55, p));
        gk = Math.max(gk, smoothstep(0.25, 0.5, p));
      }
      lavaK = k;
      glowK = gk;
      h = h * (1 - k) + -1.1 * k;
      return h;
    }
    if (valley) {
      const mounds = smoothstep(14 + pk * 10, 30 + pk * 10, d) * (0.8 + 1.4 * n);
      const wallStart = 62 + 18 * n2;
      const hw = smoothstep(wallStart, wallStart + 70, d) * (60 + 28 * n);
      return n2 * 0.12 + mounds + terrace(hw, 9 + 2 * n2);
    }
    // The walker's canyon and arena.
    const o = walkerOpen(x, z, d, u);
    const mounds = smoothstep(0.45, 0.85, o) * (0.7 + 1.2 * n);
    // Behind the arena the rim drops low, so the setting star shows over it.
    const behind = smoothstep(ARENA.z - 25, ARENA.z - 75, z) * smoothstep(90, 30, Math.abs(x - ARENA.x));
    const hw = (smoothstep(0.93, 1.06, o) * (34 + 10 * n2) + smoothstep(1.1, 2.4, o) * (55 + 25 * n)) * (1 - 0.8 * behind);
    return n2 * 0.12 + mounds + terrace(hw, 8 + 2 * n);
  };

  // ---- The ground grid ----
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const c of cP) {
    minX = Math.min(minX, c.x);
    maxX = Math.max(maxX, c.x);
    minZ = Math.min(minZ, c.z);
    maxZ = Math.max(maxZ, c.z);
  }
  if (walker) minZ = Math.min(minZ, ARENA.z - ARENA_RZ - 40);
  minX -= 260;
  maxX += 260;
  minZ -= 150;
  maxZ += 110;
  const CELL = 5;
  const nx = Math.ceil((maxX - minX) / CELL);
  const nz = Math.ceil((maxZ - minZ) / CELL);
  const W = nx * CELL;
  const D = nz * CELL;
  const R = nx + 1;
  const distGrid = new Float32Array(R * (nz + 1));
  const hGrid = new Float32Array(R * (nz + 1));
  const lavaGrid = lava ? new Float32Array(R * (nz + 1)) : null;
  const glowGrid = lava ? new Float32Array(R * (nz + 1)) : null;
  for (let j = 0; j <= nz; j++) {
    for (let i = 0; i <= nx; i++) {
      const x = minX + i * CELL;
      const z = minZ + j * CELL;
      const d = pathDist(x, z);
      const k = j * R + i;
      distGrid[k] = d;
      hGrid[k] = groundH(x, z, d, nearU, nearSide);
      if (lavaGrid && glowGrid) {
        lavaGrid[k] = lavaK;
        glowGrid[k] = glowK;
      }
    }
  }
  const bilerp = (grid: Float32Array, x: number, z: number, outside: number) => {
    const fx = (x - minX) / CELL;
    const fz = (z - minZ) / CELL;
    if (fx < 0 || fz < 0 || fx >= nx || fz >= nz) return outside;
    const i = Math.floor(fx);
    const j = Math.floor(fz);
    const a = fx - i;
    const b = fz - j;
    return (grid[j * R + i] * (1 - a) + grid[j * R + i + 1] * a) * (1 - b) + (grid[(j + 1) * R + i] * (1 - a) + grid[(j + 1) * R + i + 1] * a) * b;
  };
  const distAt = (x: number, z: number) => bilerp(distGrid, x, z, 999);
  const floorAt = (x: number, z: number) => bilerp(hGrid, x, z, 30);
  const lavaAt = (x: number, z: number) => (lavaGrid ? bilerp(lavaGrid, x, z, 0) : 0);

  // Strata for the red rock, bottom to top, cycling.
  const STRATA = [0x8a3020, 0xa8452a, 0xc0603a, 0x7a2a1c, 0xd07a4a, 0x6a2418, 0xb05232, 0xc86c44];
  const sA = new THREE.Color();
  const sB = new THREE.Color();
  const strata = (y: number, out: THREE.Color, wobble: number) => {
    const k = (y + wobble) / 4.5;
    const i = Math.floor(k);
    sA.setHex(STRATA[((i % 8) + 8) % 8]);
    sB.setHex(STRATA[(((i + 1) % 8) + 8) % 8]);
    return out.copy(sA).lerp(sB, smoothstep(0.75, 1, k - i));
  };

  const fogTune = (scene: THREE.Scene) => {
    scene.background = skyFor(kind);
    if (scene.fog instanceof THREE.Fog) {
      scene.fog.color.setHex(L.fog);
      scene.fog.near = L.near;
      scene.fog.far = L.far;
    }
    for (const c of scene.children) {
      const l = c as THREE.DirectionalLight;
      if (l.isDirectionalLight && !root.children.includes(l)) {
        l.color.setHex(L.light);
        l.intensity = L.intensity;
      }
    }
  };

  // Warm (or for the ice, dusky violet) fill light from the sky.
  root.add(new THREE.HemisphereLight(L.fill[0], L.fill[1], L.fill[2]));

  // ---- The floor mesh ----
  const glowPulse = { value: 1 };
  {
    const geo = new THREE.PlaneGeometry(W, D, nx, nz);
    geo.rotateX(-Math.PI / 2);
    geo.translate(minX + W / 2, 0, minZ + D / 2);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    const col = new Float32Array(pos.count * 3);
    const glowA = lava ? new Float32Array(pos.count) : null;
    const c = new THREE.Color();
    const t1 = new THREE.Color();
    for (let k = 0; k < pos.count; k++) {
      const x = pos.getX(k);
      const z = pos.getZ(k);
      const i = Math.round((x - minX) / CELL);
      const j = Math.round((z - minZ) / CELL);
      const gi = j * R + i;
      const h = hGrid[gi];
      const d = distGrid[gi];
      pos.setY(k, h);
      uv.setXY(k, x / 20, z / 20);
      const n = noise(x * 2.3, z * 2.3, ns + 5);
      const n3 = noise(x * 5.1, z * 4.7, ns + 9);
      if (sea) {
        if (h < -1.0) c.setRGB(0.5, 0.56, 0.52);
        else if (h < 1.2) c.setRGB(0.7, 0.58, 0.5).lerp(t1.setRGB(0.5, 0.56, 0.52), smoothstep(-0.2, -1, h));
        else {
          c.setRGB(0.34 + n * 0.05, 0.27 + n * 0.04, 0.27 + n * 0.03);
          // Dark purple growth on the tops and gentle slopes.
          c.lerp(t1.setRGB(0.2, 0.1, 0.22), smoothstep(2, 6, h) * smoothstep(-0.3, 0.3, n3) * 0.85);
        }
      } else if (ice) {
        const hollow = smoothstep(0.1, 0.6, n);
        c.setRGB(0.92, 0.95, 1.0).lerp(t1.setRGB(0.62, 0.76, 0.96), hollow * 0.7);
        if (h > 2) c.lerp(t1.setRGB(0.98, 0.98, 1.0), smoothstep(2, 6, h) * 0.6);
        // A scuffed, bluer band where the hoppers skim along.
        c.lerp(t1.setRGB(0.7, 0.8, 0.95), smoothstep(9, 4, d) * 0.3);
      } else if (lava && glowA && lavaGrid && glowGrid) {
        c.setRGB(0.1, 0.085, 0.08).lerp(t1.setRGB(0.22, 0.2, 0.19), smoothstep(0.1, 0.6, n) * 0.8);
        c.lerp(t1.setRGB(0.3, 0.08, 0.04), lavaGrid[gi]);
        // Scorched reddish near the lava.
        c.lerp(t1.setRGB(0.25, 0.08, 0.05), glowGrid[gi] * 0.5);
        glowA[k] = glowGrid[gi] * (1 - lavaGrid[gi] * 0.5);
      } else {
        // Red rock: sandy floor, banded cliffs, dark purple growth in patches.
        const sand = walker ? t1.setRGB(0.66, 0.3, 0.19) : t1.setRGB(0.72, 0.38, 0.25);
        c.copy(sand).multiplyScalar(0.9 + n * 0.1);
        if (h > 1.5) {
          const s = strata(h, sA.clone(), Math.sin(x * 0.05 + z * 0.03) * 1.5);
          c.lerp(s, smoothstep(1.5, 5, h));
        }
        c.lerp(sB.setRGB(0.22, 0.1, 0.2), smoothstep(0.2, 0.6, n3) * smoothstep(5, 1, h) * smoothstep(10, 18, d) * (valley ? 0.75 : 0.4));
      }
      col.set([c.r, c.g, c.b], k * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    if (glowA) geo.setAttribute('glow', new THREE.BufferAttribute(glowA, 1));
    geo.computeVertexNormals();
    const map = ice ? iceTexture() : gritTexture(lava);
    const mat = disposable(new THREE.MeshLambertMaterial({ map, color: 0xffffff, vertexColors: true, flatShading: !ice }));
    if (lava) {
      const glowCol = { value: new THREE.Color(0xff4a10).multiplyScalar(0.7) };
      mat.onBeforeCompile = (sh) => {
        sh.uniforms.glowCol = glowCol;
        sh.uniforms.glowPulse = glowPulse;
        sh.vertexShader = 'attribute float glow;\nvarying float vGlow;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = glow;');
        sh.fragmentShader = 'uniform vec3 glowCol;\nuniform float glowPulse;\nvarying float vGlow;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += glowCol * vGlow * vGlow * glowPulse;');
      };
      mat.customProgramCacheKey = () => 'trapLavaGlow';
    }
    const floor = new THREE.Mesh(geo, mat);
    floor.receiveShadow = true;
    root.add(floor);
    let tuned = false;
    floor.onBeforeRender = (_r, scene) => {
      if (tuned) return;
      tuned = true;
      fogTune(scene);
    };
  }

  /** A grid mesh over just the cells where `want(corner heights)` holds, at height `y` (for the sea and the lava). */
  const surface = (y: number, want: (gi: number) => boolean, attr?: (gi: number) => number) => {
    const pos: number[] = [];
    const extra: number[] = [];
    const idx: number[] = [];
    const vid = new Int32Array(R * (nz + 1)).fill(-1);
    const vert = (i: number, j: number) => {
      const gi = j * R + i;
      if (vid[gi] < 0) {
        vid[gi] = pos.length / 3;
        pos.push(minX + i * CELL, y, minZ + j * CELL);
        if (attr) extra.push(attr(gi));
      }
      return vid[gi];
    };
    for (let j = 0; j < nz; j++) {
      for (let i = 0; i < nx; i++) {
        const a = j * R + i;
        if (!(want(a) || want(a + 1) || want(a + R) || want(a + R + 1))) continue;
        const v0 = vert(i, j);
        const v1 = vert(i + 1, j);
        const v2 = vert(i, j + 1);
        const v3 = vert(i + 1, j + 1);
        idx.push(v0, v2, v1, v1, v2, v3);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    if (attr) g.setAttribute('depth', new THREE.Float32BufferAttribute(extra, 1));
    g.setIndex(idx);
    return g;
  };

  // ---- The sky: the red star and the sister planets (they follow the camera, so they look infinitely far) ----
  const camPos = new THREE.Vector3(frame(0).p.x, 6, frame(0).p.z);
  const skyGroup = new THREE.Group();
  root.add(skyGroup);
  const SKY_D = 300;
  const dirOf = (az: number, el: number) => {
    const a = THREE.MathUtils.degToRad(az);
    const e = THREE.MathUtils.degToRad(el);
    return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
  };
  const backMat = <M extends THREE.Material>(m: M) => {
    m.depthTest = false;
    m.depthWrite = false;
    // Additive things stay in the solid pass so the scenery is drawn over them.
    m.transparent = false;
    (m as THREE.Material & { fog?: boolean }).fog = false;
    return disposable(m);
  };
  const sunDir = dirOf(L.sun[0], L.sun[1]);
  const sunUniforms = { map: { value: cloudTexture(5, 128) }, time: { value: 0 }, power: { value: L.sunPower } };
  {
    const R0 = SKY_D * Math.tan(THREE.MathUtils.degToRad(L.sun[2]));
    const at = sunDir.clone().multiplyScalar(SKY_D * 1.05);
    const halo = (color: number, size: number, boost: number, order: number) => {
      const s = glowSprite(color, size, boost);
      backMat(s.material);
      s.renderOrder = order;
      s.position.copy(at);
      s.frustumCulled = false;
      skyGroup.add(s);
      return s;
    };
    const big = R0 > 50;
    halo(0xff3a14, R0 * (big ? 3.2 : 7), big ? 0.32 : 0.5, -22);
    halo(0xff6a2a, R0 * (big ? 2.3 : 3.6), big ? 0.4 : 0.7, -21);
    const ball = new THREE.Mesh(cg('trapBall', () => new THREE.SphereGeometry(1, 40, 24)), backMat(new THREE.ShaderMaterial({ uniforms: sunUniforms, vertexShader: BALL_VERT, fragmentShader: SUN_FRAG })));
    ball.scale.setScalar(R0);
    ball.position.copy(at);
    ball.renderOrder = -20;
    ball.frustumCulled = false;
    skyGroup.add(ball);
  }
  const planets: { m: THREE.Mesh; base: THREE.Vector3; ph: number; spin: number }[] = [];
  {
    const haze = new THREE.Color(L.fog);
    const airs: Record<PlanetType, number> = { rock: 0xff9a70, ocean: 0x7ad8ff, ice: 0xc8e4ff, cloudy: 0xffc890, lava: 0xff7a40 };
    for (const p of L.planets) {
      const dir = dirOf(p.az, p.el);
      const r = SKY_D * Math.tan(THREE.MathUtils.degToRad(p.r));
      const mat = backMat(new THREE.ShaderMaterial({
        uniforms: {
          map: { value: planetTexture(p.type) }, lightDir: { value: sunDir.clone().addScaledVector(dir, -(p.lit ?? 1)).normalize() }, haze: { value: haze }, air: { value: new THREE.Color(airs[p.type]) },
          emit: { value: p.type === 'lava' ? 1 : 0 },
        },
        vertexShader: BALL_VERT,
        fragmentShader: PLANET_FRAG,
      }));
      const m = new THREE.Mesh(cg('trapBall', () => new THREE.SphereGeometry(1, 40, 24)), mat);
      m.scale.setScalar(r);
      m.position.copy(dir).multiplyScalar(SKY_D);
      m.rotation.set(0.35 * (rnd() - 0.5), rnd() * 6, 0.4 * (rnd() - 0.5));
      m.renderOrder = -15;
      m.frustumCulled = false;
      skyGroup.add(m);
      planets.push({ m, base: m.position.clone(), ph: rnd() * 6, spin: 0.01 + rnd() * 0.015 });
    }
  }

  // ---- Shared bits ----
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v3 = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const col = new THREE.Color();
  const statics = new THREE.Group();
  root.add(statics);
  const smokeSpots: THREE.Vector3[] = [];
  const greenGlow: number[] = [];
  const spinners: { o: THREE.Object3D; speed: number }[] = [];
  const pulses: { s: THREE.Sprite; base: number; ph: number; speed: number; amt: number }[] = [];

  /** A random spot beside the path: `dMin`…`dMax` from it, on the ground (not in the lava, kept back in the plazas). */
  const spot = (dMin: number, dMax: number, u0 = U0, u1 = U1, tries = 30) => {
    for (let k = 0; k < tries; k++) {
      const u = u0 + rnd() * (u1 - u0);
      const f = frame(u);
      const side = rnd() < 0.5 ? -1 : 1;
      const want = dMin + rnd() ** 1.3 * (dMax - dMin);
      const x = f.p.x + f.n.x * side * want + f.t.x * (rnd() - 0.5) * 6;
      const z = f.p.z + f.n.z * side * want + f.t.z * (rnd() - 0.5) * 6;
      const d = distAt(x, z);
      if (d < dMin || d > dMax + 20) continue;
      if (lava && lavaAt(x, z) > 0.05) continue;
      if (walker && Math.hypot(x - BOSS.x, z - BOSS.z) < 30) continue;
      const pu = Math.min(1, Math.max(0, u));
      if (inPlaza(pu) && d < dMin + 12) continue;
      return { x, z, d, y: floorAt(x, z), u, side };
    }
    return null;
  };

  // ---- Rocks and boulders ----
  {
    const tints: Record<Kind, number[]> = {
      sea: [0x4a3c3c, 0x3a3034, 0x5a4642, 0x2e2628],
      ice: [0xcfe0f4, 0xb8d0ec, 0xe8f0fa, 0x9ab8dc],
      lava: [0x241e1c, 0x302826, 0x1a1616, 0x3a3230],
      valley: [0x7a3220, 0x5e2a1e, 0x8c4a2e, 0x4e2420],
      walker: [0x6a2a1c, 0x56241a, 0x7c3a24, 0x3e1c16],
    };
    const rockMat = disposable(ice
      ? new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.25, metalness: 0.05, emissive: 0x1a2a44, flatShading: true })
      : new THREE.MeshLambertMaterial({ color: 0xffffff, flatShading: true }));
    const scatter = (geo: THREE.BufferGeometry, count: number, dMin: number, dMax: number, size: () => number, shadow: boolean) => {
      const im = new THREE.InstancedMesh(geo, rockMat, count);
      let n = 0;
      for (let i = 0; i < count * 2 && n < count; i++) {
        const s = spot(dMin, dMax);
        if (!s) continue;
        const k = size();
        m4.compose(v3.set(s.x, s.y + (sea ? -0.2 : -k * 0.25), s.z), q.setFromEuler(e.set((rnd() - 0.5) * 0.4, rnd() * 6.3, (rnd() - 0.5) * 0.4)), sc.set(k * (0.8 + rnd() * 0.5), k * (0.7 + rnd() * 0.6), k * (0.8 + rnd() * 0.5)));
        im.setMatrixAt(n, m4);
        im.setColorAt(n++, col.setHex(tints[kind][Math.floor(rnd() * 4)]).multiplyScalar(0.85 + rnd() * 0.3));
      }
      im.count = n;
      im.castShadow = shadow;
      root.add(im);
    };
    scatter(rockGeo(0, 0), sea ? 120 : 380, 9, 45, () => 0.15 + rnd() ** 2 * 0.45, false);
    scatter(rockGeo(1, 1), 130, 11, 100, () => 0.6 + rnd() ** 2 * 2, true);
    scatter(rockGeo(2, 1), 90, 16, 180, () => 1 + rnd() ** 3 * 4.5, true);
  }

  // ---- Tall things off the path: sea stacks, ice spires, basalt columns, hoodoos ----
  const stackFeet: { x: number; z: number; r: number }[] = [];
  {
    const tallMat = disposable(ice
      ? new THREE.MeshStandardMaterial({ color: 0xcfe6ff, emissive: 0x3a7cc0, emissiveIntensity: 0.75, roughness: 0.15, metalness: 0.1, flatShading: true })
      : new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: !lava, flatShading: true }));
    const geos = ice ? [spireGeo(0), spireGeo(1), spireGeo(2)] : lava ? [basaltGeo(0), basaltGeo(1)] : [stackGeo(0), stackGeo(1), stackGeo(2)];
    const N = sea ? 46 : ice ? 70 : lava ? 40 : valley ? 26 : 22;
    const ims = geos.map((g) => new THREE.InstancedMesh(g, tallMat, N));
    const counts = geos.map(() => 0);
    const tint = sea ? [0x7a6464, 0x5a4a4c, 0x6a5654] : lava ? [0x2a2422, 0x1e1a1a, 0x342c2a] : walker ? [0xc06040, 0xa8503a, 0xd47a52] : [0xd07850, 0xb86040, 0xe08c60];
    for (let i = 0; i < N * 3 && counts.reduce((a, b) => a + b, 0) < N; i++) {
      const s = spot(17, sea ? 120 : ice ? 150 : lava ? 110 : 90);
      if (!s) continue;
      if (walker && s.u > 0.55) continue;
      const v = Math.floor(rnd() * geos.length);
      const near = s.d < 30;
      const H = ice ? (near ? 7 + rnd() * 10 : 12 + rnd() * 22) : lava ? 4 + rnd() * 9 : sea ? (near ? 9 + rnd() * 10 : 12 + rnd() * 20) : 10 + rnd() * 16;
      const wide = ice ? 1 : lava ? 1.1 + rnd() * 0.6 : 0.65 + rnd() * 0.45;
      const y = sea ? Math.min(s.y, -0.5) - 0.5 : s.y - 0.6;
      m4.compose(v3.set(s.x, y, s.z), q.setFromEuler(e.set((rnd() - 0.5) * 0.08, rnd() * 6.3, (rnd() - 0.5) * 0.08)), sc.set(H * wide * (lava ? 0.55 : 1), H + (sea ? 0.5 - Math.min(s.y, -0.5) : 0), H * wide * (lava ? 0.55 : 1)));
      ims[v].setMatrixAt(counts[v], m4);
      ims[v].setColorAt(counts[v]++, col.setHex(tint[Math.floor(rnd() * tint.length)]).multiplyScalar(0.85 + rnd() * 0.3));
      if (sea) stackFeet.push({ x: s.x, z: s.z, r: H * wide * 0.36 });
    }
    ims.forEach((im, i) => {
      im.count = counts[i];
      im.castShadow = true;
      if (counts[i]) root.add(im);
    });
  }

  // Foam round the stacks' feet.
  if (stackFeet.length) {
    const fm = disposable(new THREE.MeshBasicMaterial({ map: foamTexture(), color: 0xffe8e0, transparent: true, opacity: 0.8, depthWrite: false }));
    const im = new THREE.InstancedMesh(cg('trapFoamQuad', () => new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)), fm, stackFeet.length);
    stackFeet.forEach((f, i) => {
      m4.compose(v3.set(f.x, 0.28, f.z), q.setFromEuler(e.set(0, rnd() * 6.3, 0)), sc.setScalar(f.r * 1.9));
      im.setMatrixAt(i, m4);
    });
    im.renderOrder = 1;
    root.add(im);
  }

  // ---- The sea ----
  const waterUniforms = sea
    ? THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      time: { value: 0 }, deep: { value: new THREE.Color(0x0a5a66) }, shallow: { value: new THREE.Color(0x2cc2b0) },
      skyCol: { value: new THREE.Color(0xc07058) }, sunCol: { value: new THREE.Color(0xff9a60) }, sunDir: { value: sunDir },
    }])
    : null;
  if (waterUniforms) {
    const geo = surface(0, (gi) => hGrid[gi] < 0.4, (gi) => Math.max(0, -hGrid[gi]));
    const mat = disposable(new THREE.ShaderMaterial({ uniforms: waterUniforms, vertexShader: WATER_VERT, fragmentShader: WATER_FRAG, transparent: true, fog: true }));
    const water = new THREE.Mesh(geo, mat);
    water.receiveShadow = false;
    root.add(water);
  }

  // ---- The lava ----
  const lavaUniforms = lava
    ? THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null }, churn: { value: null }, time: { value: 0 }, pulse: { value: 1 } }])
    : null;
  if (lavaUniforms && lavaGrid) {
    lavaUniforms.map.value = lavaTexture();
    lavaUniforms.churn.value = cloudTexture(19);
    const geo = surface(LAVA_Y, (gi) => lavaGrid[gi] > 0.02);
    const mat = disposable(new THREE.ShaderMaterial({ uniforms: lavaUniforms, vertexShader: LAVA_VERT, fragmentShader: LAVA_FRAG, fog: true }));
    root.add(new THREE.Mesh(geo, mat));
    // Smoking vents: dark cones with a glowing throat, puffing smoke.
    const ventMat = disposable(new THREE.MeshLambertMaterial({ color: 0x2a2220, flatShading: true }));
    const N = 16;
    const vents = new THREE.InstancedMesh(cg('trapVent', () => new THREE.CylinderGeometry(0.35, 1, 1, 9, 2, true).translate(0, 0.5, 0)), ventMat, N);
    const throats: number[] = [];
    let vi = 0;
    for (let i = 0; i < N * 3 && vi < N; i++) {
      const s = spot(16, 70);
      if (!s) continue;
      const h = 2.5 + rnd() * 4;
      const r = h * (0.8 + rnd() * 0.4);
      m4.compose(v3.set(s.x, s.y - 0.3, s.z), q.setFromEuler(e.set((rnd() - 0.5) * 0.15, rnd() * 6, (rnd() - 0.5) * 0.15)), sc.set(r, h, r));
      vents.setMatrixAt(vi++, m4);
      throats.push(s.x, s.y + h - 0.1, s.z);
      if (vi % 2 === 0) smokeSpots.push(new THREE.Vector3(s.x, s.y + h + 0.6, s.z));
    }
    vents.count = vi;
    vents.castShadow = true;
    root.add(vents);
    const tg = new THREE.BufferGeometry();
    tg.setAttribute('position', new THREE.Float32BufferAttribute(throats, 3));
    root.add(new THREE.Points(tg, disposable(new THREE.PointsMaterial({
      map: glowTexture(), color: new THREE.Color(0xff6a20).multiplyScalar(1.4), size: 6, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    }))));
  }

  // ---- Alien plants: dark purple-black stalks and fronds (the valley, the walker's canyon, the sea's islands) ----
  const sporeTips: number[] = [];
  if (sea || rocky) {
    const plantMat = disposable(new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: true, side: THREE.DoubleSide }));
    const NS = valley ? 260 : walker ? 70 : 90;
    const NF = valley ? 360 : walker ? 90 : 160;
    const stalks = new THREE.InstancedMesh(stalkGeo(), plantMat, NS);
    const fronds = new THREE.InstancedMesh(frondGeo(), plantMat, NF);
    let si = 0;
    let fi = 0;
    const ok = (s: { y: number } | null) => !!s && (!sea || s.y > 1.4);
    for (let i = 0; i < (NS + NF) * 4 && (si < NS || fi < NF); i++) {
      const s = spot(sea ? 20 : 10, sea ? 140 : valley ? 80 : 60);
      if (!s || !ok(s)) continue;
      if (walker && s.u > 0.85) continue;
      // A clump of a few.
      const nC = 1 + Math.floor(rnd() * 4);
      for (let c = 0; c < nC; c++) {
        const x = s.x + (rnd() - 0.5) * 5;
        const z = s.z + (rnd() - 0.5) * 5;
        const d = distAt(x, z);
        if (d < 9.5) continue;
        const y = floorAt(x, z);
        if (sea && y < 1.2) continue;
        const tall = d > 16;
        if (rnd() < 0.42 && si < NS) {
          const h = tall ? 3 + rnd() * 7 : 1.6 + rnd() * 2;
          m4.compose(v3.set(x, y - 0.1, z), q.setFromEuler(e.set((rnd() - 0.5) * 0.25, rnd() * 6.3, (rnd() - 0.5) * 0.25)), sc.set(h * 0.8, h, h * 0.8));
          stalks.setMatrixAt(si, m4);
          stalks.setColorAt(si++, col.setHSL(0.82 + rnd() * 0.1, 0.4, 0.5 + rnd() * 0.3));
          // The bulb's tip glows faintly.
          v3.set(0, 0.92, 0).applyMatrix4(m4);
          sporeTips.push(v3.x, v3.y, v3.z);
        } else if (fi < NF) {
          const h = tall ? 1.8 + rnd() * 3.5 : 1 + rnd() * 1.4;
          m4.compose(v3.set(x, y - 0.05, z), q.setFromEuler(e.set(0, rnd() * 6.3, 0)), sc.set(h * (1 + rnd() * 0.5), h, h * (1 + rnd() * 0.5)));
          fronds.setMatrixAt(fi, m4);
          fronds.setColorAt(fi++, col.setHSL(0.86 + rnd() * 0.12, 0.35, 0.45 + rnd() * 0.4));
        }
      }
    }
    stalks.count = si;
    fronds.count = fi;
    stalks.castShadow = fronds.castShadow = true;
    root.add(stalks, fronds);
    if (sporeTips.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(sporeTips, 3));
      root.add(new THREE.Points(g, disposable(new THREE.PointsMaterial({
        map: glowTexture(), color: new THREE.Color(0xff5ad8).multiplyScalar(1.1), size: 1.6, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
      }))));
    }
  }

  // ---- The aliens' machines ----
  const hull = disposable(new THREE.MeshStandardMaterial({ color: 0x2a2236, metalness: 0.8, roughness: 0.38, emissive: 0x0c0a14 }));
  const hullDark = disposable(new THREE.MeshStandardMaterial({ color: 0x18141f, metalness: 0.7, roughness: 0.5 }));
  const green = glow(ALIEN_GREEN, 2.4);
  const hot = glow(0xff7a2a, 2.6);
  const glowAt: { x: number; y: number; z: number; color: number; size: number }[] = [];
  /** A spot `along` the path (fraction), `side` (−1 left, 1 right) `off` out, with the way to face the path. */
  const placeAt = (u: number, side: number, off: number) => {
    const f = frame(u);
    const p = f.p.clone().addScaledVector(f.n, side * off);
    p.y = floorAt(p.x, p.z);
    return { p, yaw: Math.atan2(-f.n.x * side, -f.n.z * side) };
  };
  /** A leg (a cylinder) from a to b, in group g. */
  const strut = (g: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material) => {
    const d = b.clone().sub(a);
    const m = new THREE.Mesh(cg(`trapStrut${r}`, () => new THREE.CylinderGeometry(r * 0.75, r, 1, 8)), mat);
    m.position.copy(a).addScaledVector(d, 0.5);
    m.quaternion.setFromUnitVectors(UP, d.clone().normalize());
    m.scale.set(1, d.length(), 1);
    m.castShadow = true;
    g.add(m);
    return m;
  };
  const toWorld = (g: THREE.Object3D, x: number, y: number, z: number) => {
    g.updateMatrixWorld(true);
    return new THREE.Vector3(x, y, z).applyMatrix4(g.matrixWorld);
  };

  /** A pump rig standing in the sea: four legs, a deck, a tank, and a fat pipe sucking up the water (local +X is away from the path). */
  const pumpRig = (u: number, side: number, off: number, s: number) => {
    const { p, yaw } = placeAt(u, side, off);
    const g = new THREE.Group();
    g.position.set(p.x, 0, p.z);
    g.rotation.y = yaw + Math.PI / 2;
    g.scale.setScalar(s);
    statics.add(g);
    for (const [x, z] of [[-4, -3.2], [4, -3.2], [-4, 3.2], [4, 3.2]]) {
      strut(g, new THREE.Vector3(x * 1.15, -3, z * 1.15), new THREE.Vector3(x, 8.5, z), 0.55, hullDark);
      mesh(g, cg('trapRingS', () => new THREE.TorusGeometry(0.75, 0.13, 6, 16)), green, x * 1.06, 1.6, z * 1.06, { rx: Math.PI / 2, shadow: false });
    }
    mesh(g, cg('trapDeck', () => new THREE.BoxGeometry(10.5, 1.1, 8.2)), hull, 0, 9, 0);
    mesh(g, cg('trapDeckEdge', () => new THREE.BoxGeometry(10.7, 0.22, 0.2)), green, 0, 8.6, 4.15, { shadow: false });
    mesh(g, cg('trapDeckEdge', () => new THREE.BoxGeometry(10.7, 0.22, 0.2)), green, 0, 8.6, -4.15, { shadow: false });
    mesh(g, cg('trapTank', () => new THREE.CylinderGeometry(2.4, 2.6, 6, 16)), hull, -1.8, 12.5, 0);
    mesh(g, cg('trapTankTop', () => new THREE.SphereGeometry(2.4, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2)), hull, -1.8, 15.5, 0);
    for (const y of [11, 13.8]) mesh(g, cg('trapTankBand', () => new THREE.TorusGeometry(2.55, 0.14, 6, 24)), green, -1.8, y, 0, { rx: Math.PI / 2, shadow: false });
    mesh(g, cg('trapPump', () => new THREE.BoxGeometry(3, 2.6, 3.4)), hullDark, 2.6, 10.8, 0);
    // The intake pipe: out over the side and down into the sea; two thinner hoses beside it.
    const pipe = (pts: number[][], r: number) => {
      const c = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
      mesh(g, new THREE.TubeGeometry(c, 20, r, 8), hullDark, 0, 0, 0);
    };
    pipe([[2.6, 11.5, 0], [5.5, 12.2, 0], [8.4, 9.5, 0], [9.2, 4, 0], [9.2, -2, 0]], 0.75);
    pipe([[2, 9.2, 2.6], [5, 9, 3.4], [6.6, 4, 4.4], [6.8, -2, 4.6]], 0.32);
    pipe([[2, 9.2, -2.6], [5, 9, -3.6], [6.4, 4, -4.8], [6.6, -2, -5]], 0.32);
    mesh(g, cg('trapRingS', () => new THREE.TorusGeometry(0.75, 0.13, 6, 16)), green, 9.2, 6, 0, { rx: Math.PI / 2, shadow: false }).scale.setScalar(1.35);
    // A mast with a beacon.
    mesh(g, cg('trapMast', () => new THREE.CylinderGeometry(0.15, 0.25, 6, 6)), hullDark, -3.8, 12.5, 2.8);
    mesh(g, cg('trapBeacon', () => new THREE.SphereGeometry(0.5, 10, 8)), green, -3.8, 15.6, 2.8, { shadow: false });
    // The whirlpool where it sucks the sea in.
    const swirl = new THREE.Mesh(cg('trapSwirlQuad', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), swirlMat());
    swirl.position.set(9.2, 0.3, 0);
    swirl.scale.setScalar(6);
    swirl.renderOrder = 2;
    swirl.userData.dynamic = true;
    g.add(swirl);
    spinners.push({ o: swirl, speed: -2.2 });
    const beacon = toWorld(g, -3.8, 15.6, 2.8);
    glowAt.push({ x: beacon.x, y: beacon.y, z: beacon.z, color: ALIEN_GREEN, size: 6 });
    const mouth = toWorld(g, 9.2, 0.6, 0);
    glowAt.push({ x: mouth.x, y: mouth.y, z: mouth.z, color: 0x5dffb0, size: 9 });
  };
  let swirlM: THREE.MeshBasicMaterial | null = null;
  const swirlMat = () => (swirlM ??= disposable(new THREE.MeshBasicMaterial({
    map: swirlTexture(), color: new THREE.Color(0x8affc8).multiplyScalar(1.1), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  })));

  /** A heat-drill: a tripod tower with a spinning drill bored into the ground, the hole glowing hot (steam on the ice). */
  const drill = (u: number, side: number, off: number, s: number) => {
    const { p } = placeAt(u, side, off);
    const g = new THREE.Group();
    g.position.copy(p);
    g.rotation.y = rnd() * 6;
    g.scale.setScalar(s);
    statics.add(g);
    const apex = new THREE.Vector3(0, 21, 0);
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI * 2;
      const foot = new THREE.Vector3(Math.cos(a) * 6.5, -0.3, Math.sin(a) * 6.5);
      strut(g, foot, apex, 0.5, hull);
      mesh(g, cg('trapPad', () => new THREE.CylinderGeometry(1.1, 1.3, 0.6, 10)), hullDark, foot.x, 0, foot.z);
      // Green lights up each leg.
      for (const f of [0.3, 0.6]) {
        const at = foot.clone().lerp(apex, f);
        mesh(g, cg('trapLamp', () => new THREE.SphereGeometry(0.32, 8, 6)), green, at.x, at.y, at.z, { shadow: false });
      }
    }
    mesh(g, cg('trapHead', () => new THREE.CylinderGeometry(1.6, 2.2, 3, 8)), hull, 0, 20, 0);
    mesh(g, cg('trapHeadRing', () => new THREE.TorusGeometry(2.1, 0.16, 6, 24)), green, 0, 19, 0, { rx: Math.PI / 2, shadow: false });
    mesh(g, cg('trapBeacon', () => new THREE.SphereGeometry(0.5, 10, 8)), green, 0, 22, 0, { shadow: false });
    // The drill: a shaft with a spiral of fins, turning.
    const bit = new THREE.Group();
    bit.userData.dynamic = true;
    g.add(bit);
    mesh(bit, cg('trapShaft', () => new THREE.CylinderGeometry(0.45, 0.45, 18.5, 8)), hullDark, 0, 9.5, 0);
    for (let k = 0; k < 10; k++) mesh(bit, cg('trapFlight', () => new THREE.BoxGeometry(2.2, 0.18, 0.5)), hull, 0, 1.5 + k * 1.4, 0, { ry: k * 0.7, shadow: false });
    spinners.push({ o: bit, speed: 3 });
    // The hot hole.
    mesh(g, cg('trapHole', () => new THREE.CylinderGeometry(2.2, 1.8, 0.3, 18)), hot, 0, 0.02, 0, { shadow: false });
    const top = toWorld(g, 0, 22, 0);
    glowAt.push({ x: top.x, y: top.y, z: top.z, color: ALIEN_GREEN, size: 7 });
    const hole = toWorld(g, 0, 1, 0);
    const sp = glowSprite(0xff7a2a, 11 * s, 1.1);
    sp.position.copy(hole);
    root.add(sp);
    pulses.push({ s: sp, base: 11 * s, ph: rnd() * 6, speed: 3.1, amt: 0.15 });
    smokeSpots.push(hole.clone().setY(hole.y + 0.5));
  };

  /** A landing ship parked on the ground: a big saucer on four legs, its ramp down, lights on. */
  const lander = (u: number, side: number, off: number, s: number) => {
    const { p, yaw } = placeAt(u, side, off);
    const g = new THREE.Group();
    g.position.copy(p);
    g.rotation.y = yaw;
    g.scale.setScalar(s);
    statics.add(g);
    const prof = [[0, -1.6], [5, -1.4], [8.6, -0.4], [9.6, 0.2], [8.4, 1.2], [5, 2.2], [0, 2.6]].map(([x, y]) => new THREE.Vector2(x, y));
    mesh(g, cg('trapSaucer', () => new THREE.LatheGeometry(prof, 36)), hull, 0, 5.2, 0);
    mesh(g, cg('trapCupola', () => new THREE.SphereGeometry(3.6, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2)), hullDark, 0, 7.6, 0);
    mesh(g, cg('trapRim', () => new THREE.TorusGeometry(9.3, 0.18, 6, 48)), green, 0, 5.3, 0, { rx: Math.PI / 2, shadow: false });
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
      strut(g, new THREE.Vector3(Math.cos(a) * 4.5, 4.4, Math.sin(a) * 4.5), new THREE.Vector3(Math.cos(a) * 7.5, 0.2, Math.sin(a) * 7.5), 0.38, hullDark);
      mesh(g, cg('trapPad', () => new THREE.CylinderGeometry(1.1, 1.3, 0.6, 10)), hullDark, Math.cos(a) * 7.5, 0.1, Math.sin(a) * 7.5);
    }
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      mesh(g, cg('trapLamp', () => new THREE.SphereGeometry(0.32, 8, 6)), green, Math.cos(a) * 7, 4.15, Math.sin(a) * 7, { shadow: false });
    }
    // The ramp down to the ground, towards the path, a glowing doorway above it.
    const ramp = mesh(g, cg('trapRamp', () => new THREE.BoxGeometry(3.2, 0.25, 7)), hullDark, 0, 2, 5.2);
    ramp.rotation.x = 0.62;
    mesh(g, cg('trapDoor', () => new THREE.BoxGeometry(2.8, 0.1, 2)), green, 0, 3.82, 1.6, { shadow: false });
    const belly = toWorld(g, 0, 3.4, 0);
    glowAt.push({ x: belly.x, y: belly.y, z: belly.z, color: ALIEN_GREEN, size: 16 });
    const door = toWorld(g, 0, 3, 2.5);
    glowAt.push({ x: door.x, y: door.y, z: door.z, color: ALIEN_GREEN, size: 6 });
  };

  /** A beacon pylon: a tall dark obelisk ringed in green, a crystal at the top. */
  const pylon = (x: number, z: number, h: number) => {
    const y = floorAt(x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.rotation.y = rnd() * 6;
    statics.add(g);
    mesh(g, cg('trapPylonBase', () => new THREE.CylinderGeometry(3, 3.8, 2, 6)), hullDark, 0, 0.6, 0);
    const body = mesh(g, cg('trapPylon', () => new THREE.CylinderGeometry(0.55, 1.6, 1, 4)), hull, 0, h / 2 + 1, 0);
    body.scale.set(1, h, 1);
    for (const f of [0.25, 0.5, 0.75]) {
      const r = 1.6 - (1.6 - 0.55) * f + 0.15;
      const ring = mesh(g, cg('trapPylonRing', () => new THREE.TorusGeometry(1, 0.1, 4, 4)), green, 0, 1 + h * f, 0, { rx: Math.PI / 2, shadow: false });
      ring.scale.setScalar(r * 1.42);
      ring.rotation.z = Math.PI / 4;
    }
    const crystal = mesh(g, cg('trapCrystal', () => new THREE.OctahedronGeometry(1, 0)), green, 0, h + 3, 0, { shadow: false });
    crystal.scale.set(1.2, 2.2, 1.2);
    const sp = glowSprite(ALIEN_GREEN, 9, 1.4);
    sp.position.set(x, y + h + 3, z);
    root.add(sp);
    return sp;
  };

  // Place them: at the plazas, each planet its own machines.
  const plazaMid = plazas.map(([a, b]) => (a + Math.min(b, 0.97)) / 2);
  if (sea) {
    plazaMid.forEach((u, i) => {
      const side = i % 2 ? 1 : -1;
      pumpRig(u, side, 26, 1);
      if (i === 1 || i === 2) pumpRig(u + 0.035, -side, 31, 0.85);
    });
  } else if (ice || lava) {
    plazaMid.forEach((u, i) => {
      const side = i % 2 ? -1 : 1;
      if (lava) {
        // Over a lava river, tapping it.
        drill(u, side, riverOff(u * len, side, u) + 7, 0.9);
      } else {
        drill(u, side, 27, 1);
        if (i !== 0) drill(u + 0.04, -side, 34, 0.8);
      }
    });
  } else if (valley) {
    plazaMid.forEach((u, i) => {
      const side = i % 2 ? 1 : -1;
      lander(u, side, 31, 1);
      if (i === 1) lander(u + 0.05, -side, 38, 0.85);
    });
  }
  const beacons: THREE.Sprite[] = [];
  if (walker) {
    // Seven beacon pylons in an arc behind the walker, one for each planet.
    for (let k = 0; k < 7; k++) {
      const a = -1.12 + (k / 6) * 2.24;
      const x = BOSS.x + Math.sin(a) * 44;
      const z = BOSS.z - Math.cos(a) * 44;
      beacons.push(pylon(x, z, 22 + (3 - Math.abs(k - 3)) * 2.5));
    }
    // A ring of green lights on the ground round the walker's spot.
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      const x = BOSS.x + Math.cos(a) * 24;
      const z = BOSS.z + Math.sin(a) * 24;
      const y = floorAt(x, z);
      mesh(statics, cg('trapLamp', () => new THREE.SphereGeometry(0.32, 8, 6)), green, x, y + 0.2, z, { shadow: false }).scale.setScalar(1.6);
      greenGlow.push(x, y + 0.5, z);
    }
    // A couple of their drills along the canyon.
    drill(plazaMid[0] ?? 0.3, -1, 30, 0.8);
    drill(plazaMid[1] ?? 0.6, 1, 30, 0.8);
  }
  mergeStatic(statics);
  for (const gl of glowAt) {
    const s = glowSprite(gl.color, gl.size, 1.2);
    s.position.set(gl.x, gl.y, gl.z);
    root.add(s);
    pulses.push({ s, base: gl.size, ph: rnd() * 6, speed: 2.2, amt: 0.2 });
  }
  if (greenGlow.length) {
    const gg = new THREE.BufferGeometry();
    gg.setAttribute('position', new THREE.Float32BufferAttribute(greenGlow, 3));
    root.add(new THREE.Points(gg, disposable(new THREE.PointsMaterial({
      map: glowTexture(), color: new THREE.Color(ALIEN_GREEN).multiplyScalar(0.9), size: 4, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    }))));
  }

  // ---- Things drifting in the air round the camera: snow, embers, spores, dust, spray ----
  const BOX = new THREE.Vector3(90, 30, 110);
  const wrap = (v: number, size: number) => ((v % size) + size) % size - size / 2;
  const specks = (n: number, mat: THREE.PointsMaterial, vel: THREE.Vector3, wobble: number, floorY: number) => {
    const base = new Float32Array(n * 3);
    const pos = new Float32Array(n * 3);
    const speed = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      base.set([rnd() * BOX.x, rnd() * BOX.y, rnd() * BOX.z], i * 3);
      speed[i] = 0.5 + rnd();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, disposable(mat));
    pts.frustumCulled = false;
    pts.renderOrder = 2;
    pts.onBeforeRender = (_r, _s, cam) => {
      cam.getWorldPosition(camPos);
      root.worldToLocal(camPos);
    };
    root.add(pts);
    return (t: number) => {
      for (let i = 0; i < n; i++) {
        const k = i * 3;
        const s = speed[i];
        pos[k] = camPos.x + wrap(base[k] + vel.x * s * t + Math.sin(t * 0.7 + i) * wobble - camPos.x, BOX.x);
        pos[k + 1] = floorY + BOX.y / 2 + wrap(base[k + 1] + vel.y * s * t + Math.sin(t * 0.9 + i * 1.3) * wobble * 0.5, BOX.y);
        pos[k + 2] = camPos.z + wrap(base[k + 2] + vel.z * s * t - camPos.z, BOX.z);
      }
      geo.attributes.position.needsUpdate = true;
    };
  };
  const drifts: ((t: number) => void)[] = [];
  if (ice) {
    drifts.push(specks(1100, new THREE.PointsMaterial({ map: glowTexture(), color: 0xf4f6ff, size: 0.32, transparent: true, opacity: 0.9, depthWrite: false }), new THREE.Vector3(7, -2.2, 2), 0.6, -2));
    drifts.push(specks(260, new THREE.PointsMaterial({ map: glowTexture(), color: 0xe8eeff, size: 0.7, transparent: true, opacity: 0.35, depthWrite: false }), new THREE.Vector3(14, -0.4, 3), 0.3, -12));
  } else if (lava) {
    drifts.push(specks(420, new THREE.PointsMaterial({ map: glowTexture(), color: new THREE.Color(0xff8a3a).multiplyScalar(2), size: 0.32, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), new THREE.Vector3(1, 1.6, 0.5), 0.8, -1));
    drifts.push(specks(300, new THREE.PointsMaterial({ map: glowTexture(), color: 0x3a302c, size: 0.35, transparent: true, opacity: 0.7, depthWrite: false }), new THREE.Vector3(2, -0.6, 1), 0.5, -1));
  } else if (valley) {
    drifts.push(specks(320, new THREE.PointsMaterial({ map: glowTexture(), color: new THREE.Color(0xff6ad8).multiplyScalar(1.3), size: 0.4, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }), new THREE.Vector3(0.6, 0.25, 0.3), 1.2, -2));
  } else if (walker) {
    drifts.push(specks(500, new THREE.PointsMaterial({ map: glowTexture(), color: 0xd07a52, size: 0.4, transparent: true, opacity: 0.55, depthWrite: false }), new THREE.Vector3(5, 0.1, 1.5), 0.5, -2));
  } else {
    drifts.push(specks(260, new THREE.PointsMaterial({ map: glowTexture(), color: 0xffe4d8, size: 0.25, transparent: true, opacity: 0.55, depthWrite: false }), new THREE.Vector3(2.5, 0.15, 0.8), 0.4, -6));
  }

  let time = 0;
  return {
    group: root,
    smokeSpots,
    update(dt: number) {
      time += dt;
      // The sky stays with the camera; the planets drift slowly and turn.
      skyGroup.position.copy(camPos);
      sunUniforms.time.value = time;
      for (const p of planets) {
        const a = Math.sin(time * 0.02 + p.ph) * 0.04;
        const c = Math.cos(a);
        const s = Math.sin(a);
        p.m.position.set(p.base.x * c - p.base.z * s, p.base.y + Math.sin(time * 0.015 + p.ph) * 3, p.base.x * s + p.base.z * c);
        p.m.rotation.y += p.spin * dt;
      }
      if (waterUniforms) waterUniforms.time.value = time;
      if (lavaUniforms) {
        lavaUniforms.time.value = time;
        lavaUniforms.pulse.value = 0.9 + Math.sin(time * 1.7) * 0.08 + Math.sin(time * 4.3) * 0.04;
      }
      glowPulse.value = 0.85 + Math.sin(time * 1.7) * 0.15 + Math.sin(time * 4.3) * 0.05;
      for (const s of spinners) s.o.rotation.y += s.speed * dt;
      for (const p of pulses) p.s.scale.setScalar(p.base * (1 + Math.sin(time * p.speed + p.ph) * p.amt));
      // The seven beacons light up one after another, then all together.
      for (let i = 0; i < beacons.length; i++) {
        const k = (time * 0.9 - i * 0.35) % 4;
        const on = k < 0 ? 0 : Math.max(0, 1 - Math.abs(k - 0.4) * 2.2);
        beacons[i].scale.setScalar(9 * (0.8 + on * 0.9));
      }
      for (const d of drifts) d(time);
    },
  };
}
