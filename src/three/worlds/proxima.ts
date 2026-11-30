import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { type City, type CityOptions, canvasTex, seeded } from '../city';
import { glow, glowSprite } from '../kit';

/**
 * Out of the solar system: interstellar space, all the way to Proxima Centauri,
 * the nearest star to our Sun. Black sky thick with stars and a faint Milky Way.
 * Nothing is below the flight path, and a tube round the path is kept clear.
 *
 *   901 (Voyager's Sky): just past the edge of the solar system. The Sun is one bright star
 *                        behind. NASA's Voyager 1 drifts beside the path: white dish, ten-sided
 *                        body, three booms and the Golden Record. A few icy comets.
 *   907 (Between the Stars): the long dark. Extra stars along the Milky Way, glowing comets with
 *                        long tails crossing over and under the path, and a dark rogue planet
 *                        with no star of its own.
 *   911 (The Red Star): Proxima Centauri, a huge red dwarf off to one side, its surface churning,
 *                        with flare loops that swell and fade. Red light on everything.
 *   919 (Proxima b): the real planet found in 2016, big and rocky, half lit red by the star and
 *                        half dark with the green lights of the aliens; their orbital fuel base
 *                        (tanks, pipes, green lights) beside the path.
 *   929 (The Flare Station): the aliens' station at the star: a dark ring with green lights round
 *                        the place where the boss waits, collector petals turned to the star,
 *                        and glowing beams of energy.
 */

export const FOG = 0x030208;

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

// ---- The sky ------------------------------------------------------------------------

/** The Milky Way's line across the panorama (also used to put real star points on it). */
const bandLat = (lon: number) => Math.atan(Math.tan(0.6) * Math.sin(lon - 1.19));
const BULGE = 2.3;
/** A direction for a spot on the panorama (matches how the sky picture is wrapped). */
const skyDir = (lon: number, lat: number, out: THREE.Vector3) =>
  out.set(Math.cos(lon - Math.PI) * Math.cos(lat), Math.sin(lat), Math.sin(lon - Math.PI) * Math.cos(lat));

/** The panorama: black, a faint Milky Way of tiny stars with a dark lane, and stars everywhere. */
export function sky(): THREE.Texture {
  return ct('sky', () => {
    const W = 2048;
    const H = 1024;
    const rnd = seeded(907);
    const t = canvasTex(W, H, (g) => {
      const base = g.createLinearGradient(0, 0, 0, H);
      base.addColorStop(0, '#020106');
      base.addColorStop(0.5, '#04030b');
      base.addColorStop(1, '#020106');
      g.fillStyle = base;
      g.fillRect(0, 0, W, H);
      const toX = (lon: number) => ((lon / (Math.PI * 2)) % 1 + 1) % 1 * W;
      const toY = (lat: number) => H / 2 - (lat / Math.PI) * H;
      const gauss = () => (rnd() + rnd() + rnd() - 1.5) / 1.5;
      g.globalCompositeOperation = 'lighter';
      // The Milky Way's glow.
      for (let i = 0; i < 260; i++) {
        const lon = rnd() * Math.PI * 2;
        const lat = bandLat(lon) + gauss() * 0.1;
        const x = toX(lon);
        const y = toY(lat);
        const bulge = 0.5 + 0.5 * Math.max(0, Math.cos(lon - BULGE));
        const r = 40 + rnd() * 70 * (0.6 + bulge);
        const grad = g.createRadialGradient(x, y, 0, x, y, r);
        const tint = rnd();
        const col = tint < 0.45 ? '130,140,215' : tint < 0.8 ? '185,165,215' : '225,200,180';
        grad.addColorStop(0, `rgba(${col},${0.035 + bulge * 0.05})`);
        grad.addColorStop(1, `rgba(${col},0)`);
        g.fillStyle = grad;
        for (const dx of [-W, 0, W]) g.fillRect(x - r + dx, y - r, r * 2, r * 2);
      }
      // Its tiny stars.
      for (let i = 0; i < 14000; i++) {
        const lon = rnd() * Math.PI * 2;
        const spread = 0.05 + 0.08 * Math.max(0, Math.cos(lon - BULGE));
        const lat = bandLat(lon) + gauss() * spread * 1.6;
        const b = 120 + rnd() * 135;
        g.fillStyle = `rgba(${b},${b},${Math.min(255, b + 25)},${0.15 + rnd() * 0.3})`;
        g.fillRect(toX(lon), toY(lat), rnd() < 0.85 ? 1 : 2, 1);
      }
      // The dark lane.
      g.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 220; i++) {
        const lon = rnd() * Math.PI * 2;
        const lat = bandLat(lon) + gauss() * 0.025;
        const x = toX(lon);
        const y = toY(lat);
        const r = 10 + rnd() * 26;
        const grad = g.createRadialGradient(x, y, 0, x, y, r);
        grad.addColorStop(0, 'rgba(2,1,6,0.18)');
        grad.addColorStop(1, 'rgba(2,1,6,0)');
        g.fillStyle = grad;
        g.fillRect(x - r, y - r, r * 2, r * 2);
      }
      // Faint stars everywhere.
      for (let i = 0; i < 16000; i++) {
        const b = 80 + rnd() * 150;
        const tint = rnd();
        g.fillStyle = tint < 0.2 ? `rgba(${b},${b * 0.85},${b * 0.7},0.6)` : tint < 0.45 ? `rgba(${b * 0.8},${b * 0.85},${b},0.6)` : `rgba(${b},${b},${b + 15},${0.3 + rnd() * 0.5})`;
        g.fillRect(rnd() * W, rnd() * H, 1, 1);
      }
      // Two faint far-off clouds of gas.
      g.globalCompositeOperation = 'lighter';
      const cloud = (cx: number, cy: number, spread: number, n: number, cols: string[], a: number) => {
        for (let i = 0; i < n; i++) {
          const x = cx + gauss() * spread * 1.8;
          const y = cy + gauss() * spread * 0.6;
          const r = spread * (0.25 + rnd() * 0.55);
          const col = cols[Math.floor(rnd() * cols.length)];
          const grad = g.createRadialGradient(x, y, 0, x, y, r);
          grad.addColorStop(0, `rgba(${col},${a})`);
          grad.addColorStop(0.5, `rgba(${col},${a * 0.4})`);
          grad.addColorStop(1, `rgba(${col},0)`);
          g.fillStyle = grad;
          for (const dx of [-W, 0, W]) g.fillRect(x - r + dx, y - r, r * 2, r * 2);
        }
      };
      cloud(W * 0.62, H * 0.3, 90, 34, ['60,70,170', '40,50,150', '90,60,160'], 0.03);
      cloud(W * 0.1, H * 0.62, 80, 26, ['150,50,70', '110,40,90'], 0.025);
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
 * Three sizes of blotches, one in each colour channel, wrapping all round:
 * the red star's churning surface is made by sliding these over each other.
 */
function churnTexture() {
  return ct('churn', () => {
    const W = 512;
    const H = 256;
    const t = canvasTex(W, H, (g) => {
      const rnd = seeded(911);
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
    return t;
  });
}

/** Proxima b's face: rock in greys and tans, dark plains, craters, canyons, frost at the poles. */
function planetTexture() {
  return ct('proxb', () => canvasTex(1024, 512, (g) => {
    const rnd = seeded(919);
    const W = 1024;
    const H = 512;
    g.fillStyle = '#8f7f72';
    g.fillRect(0, 0, W, H);
    const blot = (x: number, y: number, rx: number, ry: number, col: string) => {
      for (const dx of [-W, 0, W]) {
        g.fillStyle = col;
        g.beginPath();
        g.ellipse(x + dx, y, rx, ry, rnd() * 3, 0, Math.PI * 2);
        g.fill();
      }
    };
    // Highlands and lowlands.
    for (let i = 0; i < 420; i++) {
      const v = rnd();
      const col = v < 0.4 ? `rgba(70,55,50,${0.05 + rnd() * 0.09})` : v < 0.75 ? `rgba(190,165,140,${0.05 + rnd() * 0.08})` : `rgba(120,80,60,${0.06 + rnd() * 0.08})`;
      blot(rnd() * W, rnd() * H, 20 + rnd() * 90, 12 + rnd() * 50, col);
    }
    // Dark plains, in clumps.
    for (let k = 0; k < 13; k++) {
      const cx = rnd() * W;
      const cy = 80 + rnd() * 350;
      for (let i = 0; i < 26; i++) blot(cx + (rnd() - 0.5) * 170, cy + (rnd() - 0.5) * 90, 14 + rnd() * 50, 10 + rnd() * 30, `rgba(48,38,40,${0.14 + rnd() * 0.16})`);
    }
    // Canyons.
    g.lineCap = 'round';
    for (let k = 0; k < 12; k++) {
      let x = rnd() * W;
      let y = 60 + rnd() * 390;
      const dir = rnd() * 6;
      g.strokeStyle = `rgba(30,22,24,${0.35 + rnd() * 0.25})`;
      g.lineWidth = 1 + rnd() * 2.5;
      g.beginPath();
      g.moveTo(x, y);
      for (let i = 0; i < 14; i++) {
        x += Math.cos(dir + (rnd() - 0.5) * 1.2) * 14;
        y += Math.sin(dir + (rnd() - 0.5) * 1.2) * 7;
        g.lineTo(x, y);
      }
      g.stroke();
    }
    // Craters: a dark bowl with a bright rim.
    for (let i = 0; i < 260; i++) {
      const x = rnd() * W;
      const y = 20 + rnd() * 470;
      const r = 2 + rnd() ** 3 * 24;
      g.fillStyle = `rgba(52,42,42,${0.2 + rnd() * 0.22})`;
      g.beginPath();
      g.ellipse(x, y, r, r * 0.85, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = 'rgba(225,205,185,0.5)';
      g.lineWidth = Math.max(1, r * 0.18);
      g.beginPath();
      g.arc(x, y, r, Math.PI * 1.1, Math.PI * 2.1);
      g.stroke();
    }
    // Frost at the poles.
    for (let i = 0; i < 160; i++) {
      const top = rnd() < 0.5;
      blot(rnd() * W, top ? rnd() ** 2 * 60 : H - rnd() ** 2 * 60, 20 + rnd() * 60, 5 + rnd() * 14, `rgba(235,225,220,${0.1 + rnd() * 0.14})`);
    }
  }));
}

/** The lights on Proxima b's dark side: clusters of green dots, and lines of pipe between them. */
function nightLightsTexture() {
  return ct('proxbLights', () => canvasTex(1024, 512, (g) => {
    const rnd = seeded(920);
    g.fillStyle = '#000';
    g.fillRect(0, 0, 1024, 512);
    g.globalCompositeOperation = 'lighter';
    const hubs: [number, number][] = [];
    for (let k = 0; k < 22; k++) hubs.push([rnd() * 1024, 110 + rnd() * 290]);
    g.lineWidth = 1;
    hubs.forEach(([x, y], k) => {
      const [nx, ny] = hubs[(k + 1) % hubs.length];
      if (Math.abs(nx - x) < 260) {
        g.strokeStyle = 'rgba(70,230,110,0.35)';
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(nx, ny);
        g.stroke();
      }
      const grad = g.createRadialGradient(x, y, 0, x, y, 26);
      grad.addColorStop(0, 'rgba(60,255,110,0.55)');
      grad.addColorStop(1, 'rgba(60,255,110,0)');
      g.fillStyle = grad;
      g.fillRect(x - 26, y - 26, 52, 52);
      for (let i = 0; i < 46; i++) {
        const a = rnd() * 6.3;
        const r = rnd() ** 1.6 * 24;
        g.fillStyle = rnd() < 0.2 ? 'rgba(210,255,220,0.95)' : `rgba(93,255,122,${0.5 + rnd() * 0.5})`;
        g.fillRect(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.7, rnd() < 0.3 ? 3 : 2, 2);
      }
    });
  }));
}

/** The rogue planet's bands and storms (it is shown very dark). */
function rogueTexture() {
  return ct('rogue', () => canvasTex(512, 256, (g) => {
    const rnd = seeded(907);
    g.fillStyle = '#5a6a90';
    g.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 46; i++) {
      const y = rnd() * 256;
      const h = 3 + rnd() * 22;
      g.fillStyle = rnd() < 0.5 ? `rgba(20,26,50,${0.15 + rnd() * 0.3})` : `rgba(150,170,220,${0.08 + rnd() * 0.18})`;
      g.beginPath();
      g.moveTo(0, y);
      for (let x = 0; x <= 512; x += 32) g.lineTo(x, y + Math.sin(x * 0.03 + i) * 3);
      for (let x = 512; x >= 0; x -= 32) g.lineTo(x, y + h + Math.sin(x * 0.04 + i * 2) * 3);
      g.fill();
    }
    for (let i = 0; i < 9; i++) {
      g.fillStyle = `rgba(200,215,255,${0.15 + rnd() * 0.2})`;
      g.beginPath();
      g.ellipse(rnd() * 512, 40 + rnd() * 176, 8 + rnd() * 22, 4 + rnd() * 8, 0, 0, Math.PI * 2);
      g.fill();
    }
  }));
}

/** A comet's tail: bright at the head, widening and fading along its length. */
function tailTexture() {
  return ct('tail', () => canvasTex(256, 64, (g) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, 256, 64);
    for (let x = 0; x < 256; x++) {
      const u = x / 255;
      const a = (1 - u) ** 1.6 * Math.min(1, u * 14 + 0.25);
      const w = 4 + u * 26;
      const grad = g.createLinearGradient(0, 32 - w, 0, 32 + w);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.5, `rgba(255,255,255,${a})`);
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.fillRect(x, 32 - w, 1, w * 2);
    }
  }));
}

/** A beam of energy: bright at one end, fading to nothing at the other. */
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

/** Voyager's Golden Record: a gold disc with fine grooves and a label in the middle. */
function recordTexture() {
  return ct('record', () => canvasTex(128, 128, (g) => {
    g.fillStyle = '#ffcc45';
    g.fillRect(0, 0, 128, 128);
    for (let r = 62; r > 22; r -= 3) {
      g.strokeStyle = r % 2 ? 'rgba(150,95,10,0.75)' : 'rgba(255,240,170,0.7)';
      g.lineWidth = 1.2;
      g.beginPath();
      g.arc(64, 64, r, 0, Math.PI * 2);
      g.stroke();
    }
    // A glint across the grooves.
    const grad = g.createLinearGradient(20, 20, 108, 108);
    grad.addColorStop(0.3, 'rgba(255,255,255,0)');
    grad.addColorStop(0.5, 'rgba(255,255,230,0.55)');
    grad.addColorStop(0.7, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = '#ffe58a';
    g.beginPath();
    g.arc(64, 64, 20, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#7a5208';
    g.beginPath();
    g.arc(64, 64, 4, 0, Math.PI * 2);
    g.fill();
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

/** A lumpy ball of ice and rock, about unit radius, with frosty and dusty patches. */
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
      const frost = 0.5 + 0.5 * Math.sin(v.x * 3.1 + v.y * 2.3 + s * 3);
      const shade = 0.76 + frost * 0.26 - pit * 0.16;
      col.set([shade, shade * 0.98, shade * 1.02], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    return geo;
  });
}

const boxG = () => cg('box1', () => new THREE.BoxGeometry(1, 1, 1));
const cylG = (rt: number, rb: number, seg = 16) => cg(`cyl${rt},${rb},${seg}`, () => new THREE.CylinderGeometry(rt, rb, 1, seg));
const sphG = (seg = 16) => cg(`sph${seg}`, () => new THREE.SphereGeometry(1, seg, Math.max(8, Math.floor(seg * 0.6))));
const domeG = (seg = 20) => cg(`dome${seg}`, () => new THREE.SphereGeometry(1, seg, 10, 0, Math.PI * 2, 0, Math.PI / 2));
const torG = (tube: number, seg = 48) => cg(`tor${tube},${seg}`, () => new THREE.TorusGeometry(1, tube, 8, seg));
/** A shallow bowl, unit radius, opening towards +Y (dishes and antennas). */
const bowlG = () => cg('bowl', () => {
  const prof: THREE.Vector2[] = [];
  for (let i = 0; i <= 8; i++) prof.push(new THREE.Vector2(Math.max(0.001, i / 8), 0.26 * (i / 8) ** 2));
  return new THREE.LatheGeometry(prof, 32);
});
/** A comet's tail: two crossed sheets running from 0 to 1 along +X. */
const tailG = () => cg('tailG', () => {
  const a = new THREE.PlaneGeometry(1, 1).translate(0.5, 0, 0);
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

interface AlienMats {
  hull: THREE.Material;
  dark: THREE.Material;
  mid: THREE.Material;
  tank: THREE.Material;
  green: THREE.MeshBasicMaterial;
  greenDim: THREE.MeshBasicMaterial;
  glass: THREE.Material;
}

// ---- Shaders for the far, huge things (drawn first, behind everything) ----------------

const BALL_VERT = `
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vNw;
  varying vec3 vV;
  void main() {
    vUv = uv;
    vN = normalize(normalMatrix * normal);
    vNw = normalize(mat3(modelMatrix) * normal);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vV = -mv.xyz;
    gl_Position = projectionMatrix * mv;
  }`;
const FRAG_END = `
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

/** The red dwarf: mottled deep red and orange that slowly churns, dark star-spots, a darker edge. */
const STAR_FRAG = `
  uniform sampler2D map;
  uniform float time;
  uniform float power;
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vV;
  void main() {
    float n1 = texture2D(map, vUv * vec2(4.0, 2.0) + vec2(time * 0.006, time * 0.002)).r;
    float n2 = texture2D(map, vUv * vec2(3.0, 1.5) - vec2(time * 0.004, -time * 0.003)).g;
    float n3 = texture2D(map, vUv * vec2(8.0, 4.0) + vec2(-time * 0.011, time * 0.005)).r;
    float n = n1 * 0.45 + n2 * 0.4 + n3 * 0.25;
    float spot = smoothstep(0.42, 0.75, texture2D(map, vUv * vec2(2.0, 1.0) + vec2(time * 0.0015, 0.0)).b);
    float mu = max(dot(normalize(vN), normalize(vV)), 0.0);
    vec3 c = mix(vec3(0.16, 0.004, 0.002), vec3(0.62, 0.05, 0.012), smoothstep(0.08, 0.6, n));
    c = mix(c, vec3(1.05, 0.24, 0.04), smoothstep(0.62, 1.1, n));
    c *= 1.0 - spot * 0.8;
    c *= (0.3 + 0.7 * pow(mu, 0.55)) * power;
    gl_FragColor = vec4(c, 1.0);`;

/** A rocky planet lit from one side by a red star, with lights on its dark side and a thin glow of air. */
const PLANET_FRAG = `
  uniform sampler2D map;
  uniform sampler2D lights;
  uniform vec3 sunDir;
  uniform float time;
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vNw;
  varying vec3 vV;
  void main() {
    vec3 tex = texture2D(map, vUv).rgb;
    float d = dot(normalize(vNw), sunDir);
    float day = smoothstep(-0.22, 0.32, d);
    float fres = pow(1.0 - max(dot(normalize(vN), normalize(vV)), 0.0), 3.0);
    vec3 c = tex * vec3(1.9, 0.62, 0.36) * day * 1.25;
    c += tex * vec3(0.012, 0.014, 0.026);
    c += vec3(1.0, 0.25, 0.1) * fres * day * 0.9 + vec3(0.03, 0.05, 0.10) * fres;
    vec3 l = texture2D(lights, vUv).rgb;
    float tw = 0.75 + 0.25 * sin(time * 2.0 + vUv.x * 300.0 + vUv.y * 170.0);
    c += l * (1.0 - smoothstep(-0.36, -0.12, d)) * 3.0 * tw;
    gl_FragColor = vec4(c, 1.0);`;

/** A planet with no star: almost black, a faint blue edge of air, and dim green-blue aurora rings at its poles. */
const ROGUE_FRAG = `
  uniform sampler2D map;
  uniform float time;
  varying vec2 vUv;
  varying vec3 vN;
  varying vec3 vNw;
  varying vec3 vV;
  void main() {
    vec3 tex = texture2D(map, vUv).rgb;
    float mu = max(dot(normalize(vN), normalize(vV)), 0.0);
    float fres = pow(1.0 - mu, 2.6);
    float star = 0.35 + 0.65 * max(dot(normalize(vNw), normalize(vec3(0.5, 0.5, 0.7))), 0.0);
    vec3 c = tex * vec3(0.05, 0.06, 0.10) * star;
    c += vec3(0.10, 0.17, 0.36) * fres * 0.9;
    float wob = 0.012 * sin(vUv.x * 40.0 + time * 0.5) + 0.008 * sin(vUv.x * 91.0 - time * 0.8);
    float lat = abs(vUv.y - 0.5) + wob;
    float ring = smoothstep(0.37, 0.395, lat) * (1.0 - smoothstep(0.405, 0.44, lat));
    float curtain = 0.55 + 0.45 * sin(vUv.x * 120.0 + time * 1.3);
    c += vec3(0.10, 0.85, 0.55) * ring * curtain * 0.5;
    gl_FragColor = vec4(c, 1.0);`;

// ---- The scene ----------------------------------------------------------------------

type Kind = 'voyager' | 'dark' | 'star' | 'planet' | 'station';
const KINDS: Record<number, Kind> = { 901: 'voyager', 907: 'dark', 911: 'star', 919: 'planet', 929: 'station' };

export function build(path: THREE.Curve<THREE.Vector3>, opts: CityOptions): City {
  const rnd = seeded(opts.seed);
  const kind: Kind = KINDS[opts.seed] ?? 'voyager';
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
    hull: disposable(new THREE.MeshStandardMaterial({ color: 0x8a80b0, map: hullTexture(), metalness: 0.75, roughness: 0.42, emissive: 0x0e0a1a })),
    dark: disposable(new THREE.MeshStandardMaterial({ color: 0x2a2440, metalness: 0.8, roughness: 0.4, emissive: 0x07050e })),
    mid: disposable(new THREE.MeshStandardMaterial({ color: 0x4a4268, metalness: 0.7, roughness: 0.45, emissive: 0x0a0814, side: THREE.DoubleSide })),
    tank: disposable(new THREE.MeshStandardMaterial({ color: 0xa69cc8, map: hullTexture(), metalness: 0.6, roughness: 0.5, emissive: 0x120e20 })),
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
  const starPoints = (n: number, size: number, bright: number, onBand = false) => {
    const pos = new Float32Array(n * 3);
    const col = new Float32Array(n * 3);
    const d = new THREE.Vector3();
    for (let i = 0; i < n; i++) {
      if (onBand) {
        const lon = rnd() * Math.PI * 2;
        const spread = 0.07 + 0.09 * Math.max(0, Math.cos(lon - BULGE));
        skyDir(lon, bandLat(lon) + ((rnd() + rnd() + rnd() - 1.5) / 1.5) * spread * 1.5, d);
      } else {
        const a = rnd() * Math.PI * 2;
        const e = Math.asin(rnd() * 2 - 1);
        d.set(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e));
      }
      pos.set([d.x * 700, d.y * 700, d.z * 700], i * 3);
      const b = bright * (0.55 + rnd() * 0.45);
      const tint = rnd();
      col.set(tint < 0.18 ? [b, b * 0.8, b * 0.6] : tint < 0.45 ? [b * 0.78, b * 0.84, b] : tint < 0.52 ? [b, b * 0.6, b * 0.5] : [b, b, b], i * 3);
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    sg.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const stars = new THREE.Points(sg, disposable(new THREE.PointsMaterial({ size, sizeAttenuation: false, vertexColors: true, fog: false, depthWrite: false, depthTest: false, toneMapped: false })));
    stars.renderOrder = -20;
    follow(stars);
    root.add(stars);
  };
  const many = kind === 'dark' ? 1.5 : kind === 'voyager' ? 1 : 0.75;
  starPoints(Math.round(2200 * many), 1.5, 1);
  starPoints(Math.round(420 * many), 2.4, 1.25);
  starPoints(Math.round(60 * many), 3.4, 1.6);
  if (kind === 'dark') {
    starPoints(2600, 1.4, 0.9, true);
    starPoints(260, 2.2, 1.2, true);
  }

  /** Keep a far object at its true direction from the camera, but never further than `max` (scaled to match). */
  const far = (o: THREE.Object3D, at: THREE.Vector3, size: number, max: number) => {
    o.frustumCulled = false;
    const c = new THREE.Vector3();
    const rel = new THREE.Vector3();
    o.onBeforeRender = (_r, _s, cam) => {
      cam.getWorldPosition(c);
      rel.copy(at).sub(c);
      const d = rel.length();
      const k = d > max ? max / d : 1;
      c.addScaledVector(rel, k);
      o.position.copy(o.parent ? o.parent.worldToLocal(c) : c);
      o.scale.setScalar(size * k);
      o.updateMatrixWorld();
    };
    root.add(o);
  };
  /** A bright star with spikes, far off in direction `dir`. */
  const brightStar = (dir: THREE.Vector3, color: number, size: number) => {
    const at = start.clone().addScaledVector(dir.normalize(), 5000);
    const k = 5000 / 760;
    for (const [c, s, boost] of [[0xffffff, 0.1, 3], [color, 0.32, 1.0], [color, 1, 0.22]] as [number, number, number][]) {
      const sp = glowSprite(c, 1, boost);
      sp.material.fog = false;
      sp.renderOrder = -1;
      far(sp, at, size * s * k, 760);
    }
    const spikes = new THREE.Sprite(disposable(new THREE.SpriteMaterial({
      map: sparkleTexture(), color: new THREE.Color(color).multiplyScalar(2), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, fog: false,
    })));
    spikes.renderOrder = -1;
    far(spikes, at, size * 0.66 * k, 760);
  };
  if (kind === 'voyager' || kind === 'dark') {
    // The Sun: just a bright star now, far behind and a little up.
    brightStar(v3(0.35, 0.28, 1), 0xfff0d0, kind === 'voyager' ? 70 : 40);
    // Ahead: Alpha Centauri's two bright suns close together, and little red Proxima beside them.
    brightStar(v3(0.2, 0.2, -1), 0xfff2c8, kind === 'voyager' ? 24 : 34);
    brightStar(v3(0.212, 0.196, -1), 0xffc890, kind === 'voyager' ? 15 : 22);
    brightStar(v3(0.16, 0.235, -1), 0xff4a2a, kind === 'voyager' ? 8 : 13);
  }

  /**
   * A huge far thing (a star, a planet): drawn before everything else and never hiding
   * anything, kept within the camera's reach (shrunk towards him while it is far).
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

  /** How hard the red star is flaring right now (0 to 1): its light on the scenery follows this. */
  const flare = { k: 0 };

  /** Proxima Centauri: the red dwarf, with its glow, flare loops that swell and fade, and bright flares. */
  function redStar(C: THREE.Vector3, R: number, loops: number) {
    const sys = new THREE.Group();
    const mat = backMat(new THREE.ShaderMaterial({
      uniforms: { map: { value: churnTexture() }, time: { value: 0 }, power: { value: 1 } },
      vertexShader: BALL_VERT,
      fragmentShader: STAR_FRAG + FRAG_END,
    }));
    sys.add(backGlow(0xff2408, R * 5.2, 0.5, -12), backGlow(0xff4a14, R * 3.1, 0.55, -11));
    const ball = new THREE.Mesh(cg('ball48', () => new THREE.SphereGeometry(1, 48, 28)), mat);
    ball.scale.setScalar(R);
    ball.rotation.set(0.3, 0, 0.25);
    ball.renderOrder = -10;
    sys.add(ball);
    // Loops of glowing gas standing on its edge, as seen from the path.
    const toCam = frame(0.6).p.sub(C).normalize();
    const ex = new THREE.Vector3().crossVectors(toCam, UP).normalize();
    const ey = new THREE.Vector3().crossVectors(ex, toCam);
    const loopGeo = cg('loop', () => new THREE.TorusGeometry(1, 0.05, 6, 28, Math.PI));
    const items: { o: THREE.Mesh; m: THREE.MeshBasicMaterial; s: number; h: number; T: number; ph: number }[] = [];
    const basis = new THREE.Matrix4();
    for (let i = 0; i < loops; i++) {
      const a = (i / loops) * Math.PI * 2 + rnd() * 0.6;
      const d = ex.clone().multiplyScalar(Math.cos(a)).addScaledVector(ey, Math.sin(a)).addScaledVector(toCam, 0.12 + rnd() * 0.4).normalize();
      const z = toCam.clone().addScaledVector(d, -toCam.dot(d)).normalize();
      const x = new THREE.Vector3().crossVectors(d, z);
      const m = backMat(new THREE.MeshBasicMaterial({ color: 0xff5a20, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }));
      const o = new THREE.Mesh(loopGeo, m);
      o.position.copy(d).multiplyScalar(R * 0.975);
      o.quaternion.setFromRotationMatrix(basis.makeBasis(x, d, z)).multiply(new THREE.Quaternion().setFromAxisAngle(UP, (rnd() - 0.5) * 1.2));
      o.renderOrder = -9;
      sys.add(o);
      items.push({ o, m, s: R * (0.1 + rnd() * 0.15), h: 0.9 + rnd() * 1.1, T: 9 + rnd() * 9, ph: rnd() });
    }
    // The flare: a spot on the edge that bursts bright every so often.
    const fd = ex.clone().multiplyScalar(-0.75).addScaledVector(ey, 0.5).addScaledVector(toCam, 0.42).normalize();
    const burst = backGlow(0xffa050, R, 1.2, -8);
    burst.position.copy(fd).multiplyScalar(R * 0.99);
    const streak = new THREE.Sprite(backMat(new THREE.SpriteMaterial({ map: sparkleTexture(), color: 0xffc080, blending: THREE.AdditiveBlending, toneMapped: false })));
    streak.position.copy(burst.position);
    streak.renderOrder = -8;
    sys.add(burst, streak);
    const hot = new THREE.Color(0xff6a26);
    updaters.push((_dt, t) => {
      mat.uniforms.time.value = t;
      for (const it of items) {
        const p = (t / it.T + it.ph) % 1;
        const g0 = Math.min(1, p * 1.8);
        const grow = 0.3 + 0.9 * g0 * g0 * (3 - 2 * g0);
        it.o.scale.set(it.s * grow * 0.85, it.s * grow * it.h, it.s * grow);
        it.m.color.copy(hot).multiplyScalar(Math.sin(Math.PI * p) ** 0.8 * 1.5);
      }
      const f = Math.max(0, Math.sin(t * 0.55 + 1)) ** 10 + 0.5 * Math.max(0, Math.sin(t * 0.9 + 4)) ** 16;
      flare.k = Math.min(1, f);
      burst.scale.setScalar(R * (0.16 + flare.k * 0.75));
      streak.scale.setScalar(R * (0.1 + flare.k * 1.5));
      mat.uniforms.power.value = 1 + flare.k * 0.25;
    });
    backdrop(sys, C, 700);
  }

  /** The star's red light on the scenery (it brightens when the star flares). */
  const starLight = (dir: THREE.Vector3, power: number) => {
    const l = new THREE.DirectionalLight(0xff4a22, power);
    l.position.copy(dir).normalize().multiplyScalar(100);
    root.add(l, l.target);
    updaters.push(() => {
      l.intensity = power * (1 + flare.k * 0.9);
    });
  };

  // ---- Keep-out zones for the drifting ice (big things placed per mission) ----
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
  const tumbleItem = (p: THREE.Vector3, s: number, slow = 1): Tumbler['items'][number] => ({
    p, s,
    q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6)),
    axis: v3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(),
    spin: ((0.06 + rnd() * 0.4) / Math.sqrt(1 + s * 0.4)) * slow,
    bob: v3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(0.5 + rnd()),
    w: 0.1 + rnd() * 0.2,
    ph: rnd() * 6,
  });

  // ---- Comets with glowing tails, drifting slowly across ----
  const iceMat = disposable(new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.78, metalness: 0.05, emissive: 0x0c0d18 }));
  const tailMats = new Map<number, THREE.MeshBasicMaterial>();
  const tailMat = (tint: number) => {
    let m = tailMats.get(tint);
    if (!m) {
      m = disposable(new THREE.MeshBasicMaterial({
        map: tailTexture(), color: new THREE.Color(tint).multiplyScalar(1.15), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
      }));
      tailMats.set(tint, m);
    }
    return m;
  };
  const X = v3(1, 0, 0);
  /**
   * A comet: an icy lump in a glowing cloud, with a long thin gas tail and a shorter,
   * wider dust tail. It drifts along `vel`, out to `reach` either side of `home`, and back round.
   */
  const comet = (home: THREE.Vector3, vel: THREE.Vector3, tailDir: THREE.Vector3, size: number, tailLen: number, tint: number, dustTint: number, reach: number) => {
    const g = new THREE.Group();
    const lump = new THREE.Mesh(lumpGeo(Math.floor(rnd() * 3)), iceMat);
    lump.scale.setScalar(size);
    lump.castShadow = false;
    g.add(lump);
    const coma = glowSprite(tint, size * 9, 0.85);
    g.add(coma, glowSprite(0xffffff, size * 3.2, 1.2));
    const td = tailDir.clone().normalize();
    const gas = new THREE.Mesh(tailG(), tailMat(tint));
    gas.quaternion.setFromUnitVectors(X, td);
    gas.scale.set(tailLen, size * 5.5, size * 5.5);
    const bend = new THREE.Vector3().crossVectors(td, UP).normalize().multiplyScalar(0.22).add(td).normalize();
    const dustTail = new THREE.Mesh(tailG(), tailMat(dustTint));
    dustTail.quaternion.setFromUnitVectors(X, bend);
    dustTail.scale.set(tailLen * 0.6, size * 10, size * 10);
    gas.renderOrder = dustTail.renderOrder = 1;
    g.add(gas, dustTail);
    root.add(g);
    const speed = vel.length();
    const dir = vel.clone().normalize();
    let s = (rnd() * 2 - 1) * reach * 0.8;
    const spin = v3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize();
    const step = (dt: number) => {
      s += speed * dt;
      if (s > reach) s -= reach * 2;
      g.position.copy(home).addScaledVector(dir, s);
      // Fade in and out at the far ends.
      const edge = Math.min(1, (1 - Math.abs(s) / reach) * 4);
      g.scale.setScalar(0.05 + 0.95 * edge);
      lump.rotateOnAxis(spin, dt * 0.3);
    };
    step(0);
    updaters.push(step);
  };

  // ---- Per-mission set pieces (they keep the drifting ice out of their way) ----
  if (kind === 'voyager') voyagerSky();
  if (kind === 'dark') longDark();
  if (kind === 'star') theRedStar();
  if (kind === 'planet') proximaB();
  if (kind === 'station') flareStation();

  // ---- Drifting lumps of ice and rock, slowly tumbling ----
  const density = { voyager: 0.4, dark: 0.3, star: 0.5, planet: 0.3, station: 0.22 }[kind];
  const tints: number[] = {
    voyager: [0xf2f6ff, 0xdde8ff, 0xcfd9f2, 0xbfd0ee, 0xe8e2ee],
    dark: [0x8f9bb8, 0x6f7890, 0xa9b4cc, 0x59607a],
    star: [0x9a8a86, 0x6e5e5c, 0xb8a8a0, 0x4e4444],
    planet: [0x9a8a86, 0x7c6c68, 0xbcb0ac, 0x5e5454],
    station: [0x8a7c7a, 0x5e5454, 0x70686c],
  }[kind];
  {
    const sizeOf = () => (rnd() < 0.06 ? 6 + rnd() * 9 : 0.5 + rnd() ** 2.6 * 4.5);
    const c = new THREE.Color();
    for (let v = 0; v < 3; v++) {
      const spots = place(Math.round(64 * density), 4, 175, sizeOf);
      if (v === 2) spots.push(...place(Math.round(12 * density), 80, 240, () => 10 + rnd() * 14));
      const im = new THREE.InstancedMesh(lumpGeo(v), iceMat, spots.length);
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

  // ---- Dust streaking past (kept round the camera, flowing backwards) ----
  const dustTint: [number, number, number][] = kind === 'voyager' || kind === 'dark' ? [[0.8, 0.95, 1.4], [1.0, 1.0, 1.2]] : [[1.4, 0.6, 0.4], [1.3, 0.85, 0.6]];
  const DUST = kind === 'dark' ? 420 : 320;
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
  const MOTES = kind === 'dark' ? 320 : 200;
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
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  })));
  motePoints.frustumCulled = false;
  root.add(motePoints);

  // ==== 901: Voyager 1 =================================================================
  function voyagerSky() {
    // Built in metres with the dish pointing along +Y, then scaled up so he can see it well.
    const SCALE = 5.5;
    const at = beside(-150, 43, 5);
    keepOut.push({ p: at, r: 90 });
    const craft = new THREE.Group();
    craft.position.copy(at);
    craft.scale.setScalar(SCALE);
    root.add(craft);
    const white = disposable(new THREE.MeshStandardMaterial({ color: 0xf4f5f8, roughness: 0.5, metalness: 0.1, emissive: 0x30333c, side: THREE.DoubleSide }));
    const black = disposable(new THREE.MeshStandardMaterial({ color: 0x34363e, roughness: 0.6, metalness: 0.4, emissive: 0x0a0b10 }));
    const foil = disposable(new THREE.MeshStandardMaterial({ color: 0xe0a83a, roughness: 0.35, metalness: 0.9, emissive: 0x3a2606 }));
    const metal = disposable(new THREE.MeshStandardMaterial({ color: 0xb8c0cc, roughness: 0.35, metalness: 0.85, emissive: 0x16181e }));
    const record = disposable(new THREE.MeshBasicMaterial({ map: recordTexture(), color: new THREE.Color(0xffffff).multiplyScalar(1.5), toneMapped: false }));
    const mg = new Merger();
    const O = v3(0, 0, 0);
    // The big white dish (3.7 m across), its rim, the little mirror held over it, and the horn in the middle.
    mg.add(bowlG(), white, O, null, v3(1.85, 1.85, 1.85));
    mg.add(torG(0.012, 48), metal, v3(0, 0.48, 0), new THREE.Euler(Math.PI / 2, 0, 0), 1.85);
    mg.add(cylG(0.5, 1, 16), white, v3(0, 0.16, 0), null, v3(0.22, 0.3, 0.22));
    mg.add(cylG(1, 0.3, 16), white, v3(0, 1.22, 0), null, v3(0.24, 0.12, 0.24));
    for (let k = 0; k < 3; k++) {
      const a = k * 2.094 + 0.5;
      mg.rod(metal, v3(Math.sin(a) * 1.25, 0.21, Math.cos(a) * 1.25), v3(Math.sin(a) * 0.2, 1.2, Math.cos(a) * 0.2), 0.022, 6);
    }
    // The ten-sided body behind the dish, with its struts, white radiator panels and gold fuel tank.
    const BUS = -0.78;
    const turn = new THREE.Euler(0, Math.PI / 10, 0);
    mg.add(cylG(1, 1, 10), black, v3(0, BUS, 0), turn, v3(0.9, 0.47, 0.9));
    mg.add(cylG(1, 1, 10), metal, v3(0, BUS + 0.25, 0), turn, v3(0.92, 0.03, 0.92));
    mg.add(cylG(1, 1, 10), metal, v3(0, BUS - 0.25, 0), turn, v3(0.92, 0.03, 0.92));
    mg.add(sphG(16), foil, v3(0, BUS - 0.1, 0), null, 0.42);
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * Math.PI * 2;
      const dir = v3(Math.sin(a), 0, Math.cos(a));
      mg.rod(metal, dir.clone().multiplyScalar(0.86).setY(BUS + 0.24), dir.clone().multiplyScalar(1.15).setY(0.17), 0.02, 6);
      // Faces 0 (the record's), 3 and 7 are left for other things.
      if (k !== 0 && k % 3 !== 0) mg.add(boxG(), k % 2 ? white : foil, dir.clone().multiplyScalar(0.865).setY(BUS), new THREE.Euler(0, a, 0), v3(0.4, 0.34, 0.03));
    }
    // The Golden Record, on the side facing the path.
    mg.add(cylG(1, 1, 32), foil, v3(0, BUS, 0.875), new THREE.Euler(Math.PI / 2, 0, 0), v3(0.275, 0.035, 0.275));
    mg.add(cg('disc32', () => new THREE.CircleGeometry(1, 32)), record, v3(0, BUS, 0.896), null, 0.255);
    // The science boom: cameras and instruments on a turning platform at its end.
    const sci = v3(-0.8, -0.12, 0.58).normalize();
    const s0 = sci.clone().multiplyScalar(0.85).setY(BUS + 0.1);
    const s1 = s0.clone().addScaledVector(sci, 2.4);
    mg.beam(metal, s0, s1, 0.1);
    mg.beam(foil, s0.clone().addScaledVector(sci, 1.0), s0.clone().addScaledVector(sci, 1.5), 0.28, 0.22);
    mg.add(boxG(), white, s1, null, v3(0.42, 0.5, 0.42));
    mg.add(cylG(1, 0.8, 12), black, s1.clone().add(v3(0.12, 0.42, 0.1)), null, v3(0.11, 0.42, 0.11));
    mg.add(cylG(1, 0.8, 12), black, s1.clone().add(v3(-0.13, 0.36, -0.05)), null, v3(0.085, 0.3, 0.085));
    mg.add(boxG(), foil, s1.clone().add(v3(0, -0.36, 0)), null, v3(0.3, 0.22, 0.3));
    // The power boom on the other side: three nuclear batteries (RTGs) in a row.
    const pw = sci.clone().multiplyScalar(-1).setY(-0.2).normalize();
    const p0 = pw.clone().multiplyScalar(0.85).setY(BUS);
    mg.beam(metal, p0, p0.clone().addScaledVector(pw, 1.25), 0.1);
    for (let k = 0; k < 3; k++) {
      const a0 = p0.clone().addScaledVector(pw, 1.25 + k * 0.56);
      const a1 = a0.clone().addScaledVector(pw, 0.5);
      mg.rod(black, a0, a1, 0.2, 12);
      mg.rod(metal, a1, a1.clone().addScaledVector(pw, 0.06), 0.225, 12);
    }
    // The long, thin magnetometer boom (13 m), with its two sensors.
    const mag = v3(0.72, -0.34, -0.6).normalize();
    const m0 = mag.clone().multiplyScalar(0.8).setY(BUS - 0.15);
    const m1 = m0.clone().addScaledVector(mag, 13);
    mg.rod(foil, m0, m1, 0.045, 6);
    mg.add(boxG(), metal, m0.clone().addScaledVector(mag, 7), null, 0.2);
    mg.add(boxG(), metal, m1, null, 0.22);
    // Two long whip antennas in a V.
    for (const d of [v3(0.55, -0.62, 0.56), v3(0.3, -0.7, -0.65)]) {
      d.normalize();
      mg.rod(metal, d.clone().multiplyScalar(0.7).setY(BUS - 0.2), d.clone().multiplyScalar(10), 0.022, 5);
    }
    mg.build(craft);
    // A gold glint on the record.
    const glint = new THREE.Sprite(disposable(new THREE.SpriteMaterial({
      map: sparkleTexture(), color: new THREE.Color(0xffd060).multiplyScalar(1.6), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false,
    })));
    glint.position.set(0.1, BUS + 0.08, 0.95);
    craft.add(glint);
    // It turns and rocks slowly, the dish leaning back towards the Sun and the record towards the path.
    const turnIt = (_dt: number, t: number) => {
      craft.rotation.set(0.12 + Math.sin(t * 0.13) * 0.16, -0.5 + Math.sin(t * 0.09 + 1) * 0.42, 0.85 + Math.sin(t * 0.11) * 0.14);
      glint.scale.setScalar(0.9 + 0.5 * Math.sin(t * 1.7) ** 2);
    };
    turnIt(0, 0);
    updaters.push(turnIt);
    // A few far comets, their tails pointing away from the Sun.
    const away = v3(-0.35, -0.2, -1);
    comet(v3(-150, 120, -330), v3(2.5, -0.4, 1), away, 3, 95, 0x8fd0ff, 0xfff0d8, 240);
    comet(v3(170, -70, -470), v3(-2, 0.5, 1.2), away, 2.4, 80, 0x8fd0ff, 0xfff0d8, 220);
    comet(v3(120, 95, -60), v3(-1.6, -0.3, -1.2), away, 2, 60, 0x9fd8ff, 0xfff0d8, 200);
  }

  // ==== 907: the long dark =============================================================
  function longDark() {
    // The rogue planet: a dark world with no star, looming ahead on the left.
    const C = v3(-430, 150, -640);
    const R = 235;
    const sys = new THREE.Group();
    const mat = backMat(new THREE.ShaderMaterial({
      uniforms: { map: { value: rogueTexture() }, time: { value: 0 } },
      vertexShader: BALL_VERT,
      fragmentShader: ROGUE_FRAG + FRAG_END,
    }));
    sys.add(backGlow(0x2a48a0, R * 2.9, 0.16, -11));
    const ball = new THREE.Mesh(cg('ball64', () => new THREE.SphereGeometry(1, 64, 40)), mat);
    ball.scale.setScalar(R);
    ball.rotation.set(0.5, 0, -0.35);
    ball.renderOrder = -10;
    sys.add(ball);
    backdrop(sys, C, 640);
    updaters.push((dt, t) => {
      mat.uniforms.time.value = t;
      ball.rotateY(dt * 0.012);
    });
    // Comets crossing over and under the path, their long tails streaming behind them.
    const lanes: [number, number, number, number][] = [[-70, 46, 1, 3.4], [-160, -42, -1, 2.6], [-250, 60, -1, 4], [-340, -52, 1, 3], [-430, 44, 1, 2.4], [-540, -30, -1, 3.6], [-300, 130, 1, 5]];
    lanes.forEach(([z, dy, sgn, size], i) => {
      const home = beside(z, 0, dy);
      const vel = v3(sgn * (5 + rnd() * 4), (rnd() - 0.5) * 0.8, (rnd() - 0.5) * 2.4);
      const tail = vel.clone().multiplyScalar(-1).add(v3(0, dy > 0 ? 1.2 : -1.2, 0));
      comet(home, vel, tail, size, 70 + size * 22, i % 3 === 1 ? 0x9fffe0 : 0x8fc8ff, 0xfff2e0, 270);
    });
  }

  // ==== 911: the red star ==============================================================
  function theRedStar() {
    const C = v3(-560, 80, -780);
    redStar(C, 265, 9);
    const dir = C.clone().sub(frame(0.5).p).normalize();
    starLight(dir, 3.2);
    // Comets boiling in the heat: their tails blow straight away from the star.
    const away = dir.clone().multiplyScalar(-1);
    comet(v3(110, 85, -200), v3(-1.2, -0.4, 1.5), away, 3, 90, 0xffa070, 0xffd0a0, 200);
    comet(v3(150, -50, -400), v3(-1.5, 0.3, 1), away, 2.6, 80, 0xffa070, 0xffd0a0, 200);
    comet(v3(-90, -75, -120), v3(0.8, 0.2, -1.6), away, 2.2, 70, 0xffb080, 0xffd0a0, 200);
  }

  // ==== 919: Proxima b and the fuel base ================================================
  function proximaB() {
    // The star, smaller from here, up on the left; it lights one side of the planet.
    const L = v3(-0.62, 0.2, -0.76).normalize();
    redStar(start.clone().addScaledVector(L, 3000), 250, 5);
    starLight(L, 2.4);
    // The planet, huge on the right: he flies past its edge.
    const C = v3(330, -60, -700);
    const R = 280;
    const sys = new THREE.Group();
    const mat = backMat(new THREE.ShaderMaterial({
      uniforms: { map: { value: planetTexture() }, lights: { value: nightLightsTexture() }, sunDir: { value: L }, time: { value: 0 } },
      vertexShader: BALL_VERT,
      fragmentShader: PLANET_FRAG + FRAG_END,
    }));
    const air = backGlow(0xff4420, R * 2.5, 0.2, -6);
    air.position.copy(L).multiplyScalar(R * 0.16);
    sys.add(air);
    const ball = new THREE.Mesh(cg('ball64', () => new THREE.SphereGeometry(1, 64, 40)), mat);
    ball.scale.setScalar(R);
    ball.rotation.set(0.3, 2.2, 0.2);
    ball.renderOrder = -5;
    sys.add(ball);
    backdrop(sys, C, 660);
    updaters.push((dt, t) => {
      mat.uniforms.time.value = t;
      ball.rotateY(dt * 0.008);
    });

    // The fuel base, on the left of the path: a long spine with round tanks above and below,
    // long tanks further out, pipes between them, and an arm that reaches towards the path.
    const mg = new Merger();
    const lamps: THREE.Vector3[] = [];
    const flat = new THREE.Euler(Math.PI / 2, 0, 0);
    const SIDE = -74;
    const zs = [-205, -245, -285, -325, -365, -405];
    const spine = zs.map((z) => beside(z, SIDE, 6));
    for (let i = 0; i + 1 < spine.length; i++) {
      const a = spine[i];
      const b = spine[i + 1];
      for (const dy of [-4, 4]) mg.beam(am.mid, a.clone().setY(a.y + dy), b.clone().setY(b.y + dy), 3, 2.4);
      mg.beam(am.dark, a.clone().setY(a.y - 4), b.clone().setY(b.y + 4), 1.4);
      mg.beam(am.dark, a.clone().setY(a.y + 4), b.clone().setY(b.y - 4), 1.4);
      mg.beam(am.greenDim, a.clone().add(v3(1.8, 0, 0)), b.clone().add(v3(1.8, 0, 0)), 0.7);
      keepOut.push({ p: a.clone().lerp(b, 0.5), r: 58 });
    }
    // Round tanks, above and below the spine in turn.
    spine.slice(0, 5).forEach((a, i) => {
      const upDown = i % 2 ? -1 : 1;
      const mid = a.clone().lerp(spine[i + 1], 0.5);
      const r = 14 + (i % 3) * 2;
      const c = mid.clone().add(v3(-5, upDown * (r + 11), 0));
      mg.add(sphG(24), am.tank, c, null, r);
      mg.add(torG(0.035, 48), am.green, c, flat, r * 1.01);
      mg.add(torG(0.02, 48), am.greenDim, c.clone().add(v3(0, r * 0.6, 0)), flat, r * 0.81);
      mg.add(torG(0.02, 48), am.greenDim, c.clone().add(v3(0, -r * 0.6, 0)), flat, r * 0.81);
      mg.add(cylG(1, 1, 16), am.dark, c.clone().add(v3(0, upDown * r, 0)), null, v3(4, 3, 4));
      lamps.push(c.clone().add(v3(0, upDown * (r + 2.5), 0)));
      // Its pipes down to the spine.
      mg.rod(am.mid, c.clone().add(v3(3, -upDown * r * 0.9, 0)), mid.clone().add(v3(0, upDown * 4, 0)), 1.5);
      mg.rod(am.green, c.clone().add(v3(6.5, -upDown * r * 0.75, 0)), mid.clone().add(v3(3, upDown * 4, 0)), 0.45);
    });
    // Long tanks further out, joined to the spine by pipes.
    for (const [i, dy] of [[0, 2], [2, -6], [4, 4]] as [number, number][]) {
      const a = spine[i].clone().add(v3(-40, dy, 0));
      const b = spine[i + 1].clone().add(v3(-40, dy, 0));
      const c = a.clone().lerp(b, 0.5);
      const axis = b.clone().sub(a).normalize();
      const q = new THREE.Quaternion().setFromUnitVectors(UP, axis);
      mg.add(cylG(1, 1, 20), am.tank, c, q, v3(9, 30, 9));
      for (const s of [-1, 1]) {
        mg.add(sphG(20), am.tank, c.clone().addScaledVector(axis, s * 15), null, 9);
        mg.add(torG(0.05, 32), am.green, c.clone().addScaledVector(axis, s * 10), new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), axis), 9.15);
      }
      mg.add(torG(0.05, 32), am.greenDim, c, new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), axis), 9.15);
      mg.rod(am.mid, c.clone().add(v3(8, 0, 0)), c.clone().add(v3(38, -dy + 4, 0)), 1.6);
      mg.rod(am.green, c.clone().add(v3(8, 3, 0)), c.clone().add(v3(38, -dy + 7, 0)), 0.4);
      lamps.push(c.clone().addScaledVector(axis, 25));
    }
    // The control block in the middle: a hull with a glass dome, a dish and a mast.
    const hub = spine[2].clone().lerp(spine[3], 0.5);
    mg.add(boxG(), am.hull, hub.clone().add(v3(4, 0, 0)), null, v3(15, 13, 20));
    mg.add(domeG(20), am.glass, hub.clone().add(v3(4, 6.5, 0)), null, v3(6, 5, 6));
    mg.add(torG(0.07, 32), am.green, hub.clone().add(v3(4, 6.6, 0)), flat, 6);
    mg.rod(am.mid, hub.clone().add(v3(0, 6, 7)), hub.clone().add(v3(0, 26, 7)), 0.6);
    lamps.push(hub.clone().add(v3(0, 27, 7)));
    mg.add(bowlG(), am.mid, hub.clone().add(v3(8, -10, -5)), new THREE.Quaternion().setFromUnitVectors(UP, v3(0.5, -0.8, 0.2).normalize()), 5);
    // The fuelling arm, reaching out towards the path with a glowing nozzle.
    const tip = beside(-305, -31, 3);
    const elbow = hub.clone().add(v3(18, 10, 0));
    mg.rod(am.mid, hub.clone().add(v3(8, 4, 0)), elbow, 1.8);
    mg.rod(am.mid, elbow, tip, 1.4);
    mg.rod(am.green, elbow.clone().add(v3(0, 1.6, 0)), tip.clone().add(v3(0, 1.4, 0)), 0.35);
    mg.add(sphG(12), am.dark, elbow, null, 2.6);
    mg.add(cylG(1, 0.6, 12), am.dark, tip, new THREE.Quaternion().setFromUnitVectors(UP, v3(-1, 0, 0)), v3(2.4, 4, 2.4));
    mg.add(sphG(12), am.green, tip.clone().add(v3(2, 0, 0)), null, 1.3);
    lamps.push(tip.clone().add(v3(2.5, 0, 0)));
    // Small pods waiting in a row at each end.
    for (const [z, n] of [[-180, 3], [-432, 4]] as [number, number][]) {
      for (let k = 0; k < n; k++) {
        const p = beside(z, SIDE + 10 - k * 13, 6 + (k % 2) * 9);
        mg.add(sphG(12), am.tank, p, null, v3(4, 3.2, 6));
        mg.add(torG(0.08, 24), am.greenDim, p, new THREE.Euler(0, 0, 0), v3(4.05, 3.25, 1));
        keepOut.push({ p, r: 12 });
      }
    }
    mg.build(root);
    const lampSprites = lamps.map((p) => {
      const s = glowSprite(GREEN, 10, 1.4);
      s.position.copy(p);
      root.add(s);
      return s;
    });
    updaters.push((_dt, t) => {
      for (let i = 0; i < lampSprites.length; i++) lampSprites[i].scale.setScalar(8 + 4 * Math.sin(t * 2.4 - i * 0.9) ** 2);
    });
  }

  // ==== 929: the flare station =========================================================
  function flareStation() {
    const starC = v3(-620, 210, -1500);
    redStar(starC, 400, 8);
    // The ring round the place where the boss waits (he stands in front of its middle).
    const S = v3(BOSS.x, BOSS.y + 6, BOSS.z - 46);
    const R = 62;
    const D = starC.clone().sub(S).normalize();
    starLight(D, 2.6);
    keepOut.push({ p: S, r: 190 });
    const mg = new Merger();
    const lamps: THREE.Vector3[] = [];
    mg.add(torG(0.1, 96), am.dark, S, null, R);
    mg.add(torG(0.012, 96), am.green, S.clone().add(v3(0, 0, R * 0.096)), null, R * 0.98);
    mg.add(torG(0.02, 96), am.greenDim, S, null, R * 0.895);
    mg.add(torG(0.012, 96), am.greenDim, S.clone().add(v3(0, 0, R * 0.06)), null, R * 1.085);
    const nodes: THREE.Vector3[] = [];
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
      const dir = v3(Math.cos(a), Math.sin(a), 0);
      const rot = new THREE.Euler(0, 0, a - Math.PI / 2);
      mg.add(boxG(), am.hull, S.clone().addScaledVector(dir, R * 1.1), rot, v3(R * 0.26, R * 0.2, R * 0.28));
      mg.add(boxG(), am.mid, S.clone().addScaledVector(dir, R * 1.27), rot, v3(R * 0.12, R * 0.16, R * 0.14));
      mg.add(boxG(), am.green, S.clone().addScaledVector(dir, R * 1.1).add(v3(0, 0, R * 0.142)), rot, v3(R * 0.2, R * 0.03, R * 0.02));
      mg.add(boxG(), am.green, S.clone().addScaledVector(dir, R * 1.37), rot, v3(R * 0.06, R * 0.03, R * 0.06));
      lamps.push(S.clone().addScaledVector(dir, R * 1.4));
      if (k % 2 === 0) {
        // An emitter on the inside of the ring: the energy beams start here.
        const n = S.clone().addScaledVector(dir, R * 0.88).add(v3(0, 0, -4));
        mg.add(cylG(0.5, 1, 10), am.mid, n, new THREE.Quaternion().setFromUnitVectors(UP, dir.clone().multiplyScalar(-1)), v3(3, 5, 3));
        nodes.push(n);
      }
    }
    // The power core, behind the middle of the ring: a housing, with a ball of green energy at its mouth.
    const core = S.clone().add(v3(0, 0, -52));
    const back = new THREE.Euler(Math.PI / 2, 0, 0);
    mg.add(cylG(1, 0.7, 20), am.hull, core.clone().add(v3(0, 0, -34)), back, v3(17, 44, 17));
    mg.add(torG(0.1, 32), am.dark, core.clone().add(v3(0, 0, -11)), null, 17);
    mg.add(torG(0.05, 32), am.green, core.clone().add(v3(0, 0, -10)), null, 14);
    for (let k = 0; k < 3; k++) mg.add(torG(0.04, 32), am.greenDim, core.clone().add(v3(0, 0, -22 - k * 11)), null, 16.6 - k * 1.4);
    mg.add(sphG(20), am.green, core, null, 8);
    // Struts from the housing out to the ring.
    for (let k = 0; k < 4; k++) {
      const a = (k / 4) * Math.PI * 2 + Math.PI / 8 + Math.PI / 4;
      const dir = v3(Math.cos(a), Math.sin(a), 0);
      mg.beam(am.mid, core.clone().add(v3(0, 0, -26)).addScaledVector(dir, 15), S.clone().addScaledVector(dir, R * 0.95), 3, 2);
    }
    // Collector dishes out beside the way in, each turned to the star.
    const sats: { p: THREE.Vector3; side: number }[] = [];
    const toStar = new THREE.Quaternion().setFromUnitVectors(UP, D);
    [-110, -190, -270, -350, -425].forEach((z, i) => {
      const side = i % 2 ? 1 : -1;
      const p = beside(z, side * (50 + (i % 3) * 6), i % 2 ? 16 : -12);
      keepOut.push({ p, r: 22 });
      mg.add(bowlG(), am.mid, p.clone().addScaledVector(D, 2), toStar, 9);
      mg.add(torG(0.03, 32), am.green, p.clone().addScaledVector(D, 4.4), new THREE.Quaternion().setFromUnitVectors(v3(0, 0, 1), D), 9);
      mg.rod(am.dark, p.clone().addScaledVector(D, 2), p.clone().addScaledVector(D, 9), 0.35);
      mg.add(sphG(10), am.green, p.clone().addScaledVector(D, 9), null, 1);
      mg.add(boxG(), am.hull, p.clone().addScaledVector(D, -1.5), toStar, v3(5, 6, 5));
      sats.push({ p: p.clone().addScaledVector(D, 9), side });
      lamps.push(p.clone().addScaledVector(D, -5));
    });
    mg.build(root);

    // The petals: a great flower of thin collector sails behind the ring, turned to face the star.
    const flower = new THREE.Group();
    flower.position.copy(S).addScaledVector(D, 22);
    flower.quaternion.setFromUnitVectors(v3(0, 0, 1), D);
    const spinner = new THREE.Group();
    flower.add(spinner);
    root.add(flower);
    const N = 10;
    const IN = 74;
    const LEN = 64;
    const cup = 0.3;
    const sail: number[] = [];
    const fm = new Merger();
    for (let k = 0; k < N; k++) {
      const a = (k / N) * Math.PI * 2;
      const out = v3(Math.cos(a), Math.sin(a), 0);
      const tan = v3(-Math.sin(a), Math.cos(a), 0);
      const along = (f: number, w: number) => out.clone().multiplyScalar(IN + LEN * f * Math.cos(cup)).addScaledVector(tan, w).add(v3(0, 0, LEN * f * Math.sin(cup)));
      const B = along(0, 0);
      const T = along(1, 0);
      const ML = along(0.42, 15);
      const MR = along(0.42, -15);
      for (const p of [B, ML, T, B, T, MR]) sail.push(p.x, p.y, p.z);
      for (const [p, q2] of [[B, ML], [ML, T], [B, MR], [MR, T]]) fm.beam(am.dark, p, q2, 1.3);
      fm.beam(am.green, B, T, 0.7);
      fm.beam(am.greenDim, ML, MR, 0.5);
      fm.add(sphG(10), am.green, T, null, 1.6);
    }
    fm.add(torG(0.03, 64), am.dark, v3(0, 0, 0), null, IN);
    fm.build(spinner);
    const sailGeo = new THREE.BufferGeometry();
    sailGeo.setAttribute('position', new THREE.Float32BufferAttribute(sail, 3));
    const sailMat = disposable(new THREE.MeshBasicMaterial({
      color: 0xff5a1e, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    }));
    const sails = new THREE.Mesh(sailGeo, sailMat);
    sails.renderOrder = 1;
    spinner.add(sails);

    // Beams of energy: from the star into the core, from the dishes to the ring, from the ring to the core.
    const beamGeo = cg('beamG', () => new THREE.CylinderGeometry(1, 1, 1, 10, 1, true));
    const coneGeo = cg('streamG', () => new THREE.CylinderGeometry(1, 0.16, 1, 16, 1, true));
    const beamMat = (color: number, fade: boolean) => disposable(new THREE.MeshBasicMaterial({
      color, map: fade ? fadeTexture() : null, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    }));
    const greenBeam = beamMat(GREEN, false);
    const stream = beamMat(0xff7a30, true);
    const thin = beamMat(GREEN, true);
    const beam = (geo: THREE.BufferGeometry, mat: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, r: number) => {
      const dir = b.clone().sub(a);
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(a).add(b).multiplyScalar(0.5);
      m.quaternion.setFromUnitVectors(UP, dir.clone().normalize());
      m.scale.set(r, dir.length(), r);
      m.renderOrder = 2;
      root.add(m);
      return m;
    };
    const coreBeams = nodes.map((n) => beam(beamGeo, greenBeam, n, core, 1.1));
    // The fading texture is bright at the cylinder's bottom (v = 0), so each of these starts at its bright end.
    beam(coneGeo, stream, core.clone().addScaledVector(D, 8), core.clone().addScaledVector(D, 420), 34);
    for (const s of sats) beam(beamGeo, thin, S.clone().add(v3(s.side * R * 1.3, 0, 0)), s.p, 0.5);
    const coreGlow = glowSprite(GREEN, 60, 1.1);
    coreGlow.position.copy(core);
    root.add(coreGlow);
    const lampSprites = lamps.map((p) => {
      const s = glowSprite(GREEN, 9, 1.4);
      s.position.copy(p);
      root.add(s);
      return s;
    });
    const sailCol = new THREE.Color(0xff5a1e);
    const beamCol = new THREE.Color(GREEN);
    updaters.push((dt, t) => {
      spinner.rotation.z += dt * 0.05;
      const pulse = 0.5 + 0.5 * Math.sin(t * 3.1);
      sailMat.color.copy(sailCol).multiplyScalar(0.5 + flare.k * 0.6 + 0.05 * Math.sin(t * 1.3));
      greenBeam.color.copy(beamCol).multiplyScalar(0.7 + pulse * 0.5 + flare.k);
      stream.color.setHex(0xff7a30).multiplyScalar(0.35 + flare.k * 0.9 + 0.1 * Math.sin(t * 2.2));
      thin.color.copy(beamCol).multiplyScalar(0.5 + 0.3 * Math.sin(t * 4.3));
      for (let i = 0; i < coreBeams.length; i++) {
        const r = 0.9 + 0.5 * Math.sin(t * 5 + i * 1.6) ** 2;
        coreBeams[i].scale.x = coreBeams[i].scale.z = r;
      }
      coreGlow.scale.setScalar(52 + pulse * 14 + flare.k * 30);
      for (let i = 0; i < lampSprites.length; i++) lampSprites[i].scale.setScalar(Math.sin(t * 3 - i * 0.6) > 0 ? 10 : 4.5);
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
