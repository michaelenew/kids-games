import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { type City, type CityOptions, canvasTex, ribbon, seeded } from '../city';
import { glowSprite, glowTexture } from '../kit';

/**
 * Inside the internet, the way a nine-year-old pictures it: a dark blue-black
 * void with a glowing neon grid for a floor, a bright data highway under the
 * path with pulses of light racing along it, fibre cables arcing overhead with
 * packets of light running through them, 0s and 1s floating in the air, and
 * tall server towers with rows of blinking lights. Cyan, electric blue,
 * magenta and a little yellow; wherever the alien bugs have been, it's all
 * glitchy green blocks and square-cornered vines.
 *
 * The robot walks and drives on the highway (the path at y = 0). The first
 * 9 units either side of it are flat and clear; nothing tall stands closer
 * than 16.
 *
 * Seed 941 (the Firewall): 40% along, a giant wall of orange-red hexagon
 * energy panels right across the scene, with a wide open gate the highway runs
 * through. The panels round the gate flicker, and bugs have chewed holes in it.
 * Seed 947 (Packet Highway): lanes of little envelope packets streaming beside
 * and above the highway, big routers at the plazas with arrow signs that swing
 * to point new ways, and giant floating pictures (a cat, a star, a rocket)
 * breaking up into packets.
 * Seed 953 (the Server Core, boss): a canyon of server racks that get taller
 * and more infected toward the end, where the highway runs out onto a round
 * platform under the core: a giant ball of light in spinning rings, with
 * green virus tendrils reaching up round it. The Mega Virus waits there.
 */

export const FOG = 0x070b26;
const ALIEN = 0x5dff7a;
const CYAN = 0x35e6ff;
const BLUE = 0x2a6bff;
const MAGENTA = 0xff3ad0;
const YELLOW = 0xffd23a;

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

/** Merge geometries down to plain positions (normals recomputed). */
function plain(geos: THREE.BufferGeometry[]) {
  const all = geos.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(n.attributes)) if (k !== 'position') n.deleteAttribute(k);
    return n;
  });
  const out = mergeGeometries(all)!;
  out.computeVertexNormals();
  return out;
}

const css = (hex: number, a = 1) => `rgba(${(hex >> 16) & 255},${(hex >> 8) & 255},${hex & 255},${a})`;

// ---- The sky ------------------------------------------------------------------------

/** A dark void: faint data rain falling, far-off lights, a cyan and magenta glow along the horizon. */
export function sky(): THREE.Texture {
  return ct('cyberSky', () => {
    const W = 2048;
    const H = 1024;
    const rnd = seeded(94);
    const t = canvasTex(W, H, (g) => {
      const hz = H / 2;
      const up = g.createLinearGradient(0, 0, 0, hz);
      up.addColorStop(0, '#010208');
      up.addColorStop(0.55, '#030618');
      up.addColorStop(0.86, '#070d30');
      up.addColorStop(1, css(FOG));
      g.fillStyle = up;
      g.fillRect(0, 0, W, hz);
      g.fillStyle = css(FOG);
      g.fillRect(0, hz, W, H - hz);
      g.globalCompositeOperation = 'lighter';
      // Data rain: faint dashed columns of light, far away.
      for (let i = 0; i < 260; i++) {
        const x = Math.floor(rnd() * W / 6) * 6;
        const y0 = rnd() * hz * 0.9;
        const n = 4 + Math.floor(rnd() * 16);
        const c = rnd() < 0.7 ? CYAN : rnd() < 0.6 ? BLUE : MAGENTA;
        for (let k = 0; k < n; k++) {
          const y = y0 + k * 7;
          if (y > hz - 6) break;
          g.fillStyle = css(c, (0.05 + 0.22 * (k / n)) * (0.4 + 0.6 * (y / hz)));
          g.fillRect(x, y, 3, 4);
        }
      }
      // Far-off points of light.
      for (let i = 0; i < 2600; i++) {
        const y = rnd() ** 0.7 * hz;
        const c = rnd() < 0.6 ? CYAN : rnd() < 0.5 ? 0xffffff : MAGENTA;
        g.fillStyle = css(c, 0.15 + rnd() * 0.5);
        const s = rnd() < 0.9 ? 1.5 : 2.5;
        g.fillRect(rnd() * W, y, s, s);
      }
      // A far skyline of server blocks with lights, low on the horizon.
      g.globalCompositeOperation = 'source-over';
      for (let x = 0; x < W;) {
        const w = 10 + rnd() * 34;
        const h = 6 + rnd() ** 2 * 60;
        g.fillStyle = `rgba(${10 + rnd() * 8},${16 + rnd() * 10},${50 + rnd() * 20},1)`;
        g.fillRect(x, hz - h, w, h + 1);
        for (let k = 0; k < h * w * 0.02; k++) {
          g.fillStyle = css(rnd() < 0.7 ? CYAN : rnd() < 0.5 ? MAGENTA : YELLOW, 0.5 + rnd() * 0.4);
          g.fillRect(x + 2 + rnd() * (w - 4), hz - rnd() * (h - 2) - 2, 2, 1.5);
        }
        x += w + rnd() * 14;
      }
      // The glow along the horizon.
      g.globalCompositeOperation = 'lighter';
      const band = g.createLinearGradient(0, hz - 120, 0, hz);
      band.addColorStop(0, 'rgba(40,90,255,0)');
      band.addColorStop(0.7, 'rgba(40,110,255,0.16)');
      band.addColorStop(1, 'rgba(70,200,255,0.34)');
      g.fillStyle = band;
      g.fillRect(0, hz - 120, W, 120);
      for (let i = 0; i < 7; i++) {
        const x = rnd() * W;
        const r = 160 + rnd() * 240;
        const grad = g.createRadialGradient(x, hz, 0, x, hz, r);
        grad.addColorStop(0, 'rgba(255,60,210,0.09)');
        grad.addColorStop(1, 'rgba(255,60,210,0)');
        g.fillStyle = grad;
        for (const dx of [-W, 0, W]) g.fillRect(x - r + dx, hz - r, r * 2, r);
      }
      g.globalCompositeOperation = 'source-over';
      g.fillStyle = css(FOG);
      g.fillRect(0, hz, W, H - hz);
    });
    t.mapping = THREE.EquirectangularReflectionMapping;
    t.anisotropy = 1;
    return t;
  });
}

// ---- Textures -----------------------------------------------------------------------

/** The data highway: a dark glassy deck with bright edges, lane lines and chevrons pointing the way (tiles along it). */
function roadTexture() {
  return ct('cyberRoad', () => {
    const W = 256;
    const H = 256;
    const t = canvasTex(W, H, (g) => {
      const rnd = seeded(7);
      g.fillStyle = '#060b22';
      g.fillRect(0, 0, W, H);
      // Circuit traces.
      g.strokeStyle = 'rgba(40,90,220,0.5)';
      g.lineWidth = 1.5;
      for (let i = 0; i < 16; i++) {
        let x = 24 + rnd() * (W - 48);
        let y = rnd() * H;
        g.beginPath();
        g.moveTo(x, y);
        for (let k = 0; k < 4; k++) {
          if (k % 2) x = Math.min(W - 24, Math.max(24, x + (rnd() - 0.5) * 60));
          else y += 14 + rnd() * 30;
          g.lineTo(x, y);
        }
        g.stroke();
        g.fillStyle = 'rgba(80,160,255,0.7)';
        g.fillRect(x - 2, y - 2, 4, 4);
      }
      // Cross seams.
      g.fillStyle = 'rgba(60,140,255,0.35)';
      for (const y of [0, 128]) g.fillRect(14, y, W - 28, 2);
      // Lane lines.
      g.fillStyle = css(MAGENTA, 0.75);
      for (const x of [70, 184]) for (let y = 0; y < H; y += 64) g.fillRect(x, y + 8, 3, 40);
      // Chevrons down the middle, pointing ahead.
      g.strokeStyle = css(CYAN, 0.9);
      g.lineWidth = 5;
      for (const y of [80, 208]) {
        g.beginPath();
        g.moveTo(W / 2 - 22, y + 14);
        g.lineTo(W / 2, y - 10);
        g.lineTo(W / 2 + 22, y + 14);
        g.stroke();
      }
      // Bright edges.
      for (const [x, w, a] of [[0, 14, 0.25], [3, 8, 0.6], [5, 4, 1]] as [number, number, number][]) {
        g.fillStyle = css(CYAN, a);
        g.fillRect(x, 0, w, H);
        g.fillRect(W - x - w, 0, w, H);
      }
      g.fillStyle = '#ffffff';
      g.fillRect(6, 0, 2, H);
      g.fillRect(W - 8, 0, 2, H);
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  });
}

/** Pulses of light for the highway: a few comets in different lanes (tiles along it; slides to make them race). */
function pulseTexture(v: number) {
  return ct(`cyberPulse${v}`, () => {
    const W = 64;
    const H = 512;
    const t = canvasTex(W, H, (g) => {
      const rnd = seeded(50 + v * 9);
      g.fillStyle = '#000';
      g.fillRect(0, 0, W, H);
      g.globalCompositeOperation = 'lighter';
      const lanes = v === 0 ? [3, 60, 32, 17, 47] : [3, 60, 9, 54, 25, 39];
      for (const x of lanes) {
        const y = rnd() * H;
        const L = 70 + rnd() * 90;
        const c = x === 3 || x === 60 ? '255,255,255' : v === 0 ? '90,230,255' : rnd() < 0.5 ? '255,90,220' : '255,220,90';
        // The comet's head is toward the top of the picture (ahead).
        for (const dy of [-H, 0, H]) {
          const grad = g.createLinearGradient(0, y + dy, 0, y + dy + L);
          grad.addColorStop(0, `rgba(${c},1)`);
          grad.addColorStop(0.08, `rgba(${c},0.7)`);
          grad.addColorStop(1, `rgba(${c},0)`);
          g.fillStyle = grad;
          g.fillRect(x - 2, y + dy, 4, L);
        }
      }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  });
}

/** A lane for packets: a dashed line of light (tiles along it). */
function laneTexture() {
  return ct('cyberLane', () => {
    const t = canvasTex(32, 128, (g) => {
      g.fillStyle = '#000';
      g.fillRect(0, 0, 32, 128);
      g.fillStyle = 'rgba(255,255,255,0.25)';
      g.fillRect(2, 0, 28, 128);
      g.fillStyle = '#fff';
      g.fillRect(0, 0, 4, 128);
      g.fillRect(28, 0, 4, 128);
      g.beginPath();
      g.moveTo(8, 70);
      g.lineTo(16, 40);
      g.lineTo(24, 70);
      g.lineTo(20, 70);
      g.lineTo(16, 54);
      g.lineTo(12, 70);
      g.fill();
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  });
}

/** Hexagon tiles of light for the plazas' floors (tiles). */
function hexTexture() {
  return ct('cyberHex', () => {
    const W = 256;
    const H = Math.round(256 * Math.sqrt(3) / 2 / 1.5 * 2);
    const t = canvasTex(W, H, (g) => {
      g.fillStyle = '#000';
      g.fillRect(0, 0, W, H);
      const R = W / 6;
      const hx = R * 1.5;
      const hy = R * Math.sqrt(3);
      const rnd = seeded(3);
      for (let i = -1; i < 6; i++) {
        for (let j = -1; j < 4; j++) {
          const cx = i * hx;
          const cy = j * hy + (i & 1 ? hy / 2 : 0);
          g.beginPath();
          for (let k = 0; k < 6; k++) {
            const a = (k / 6) * Math.PI * 2;
            g.lineTo(cx + Math.cos(a) * (R - 3), cy + Math.sin(a) * (R - 3));
          }
          g.closePath();
          const lit = rnd();
          g.fillStyle = `rgba(255,255,255,${lit < 0.2 ? 0.22 : 0.05})`;
          g.fill();
          g.strokeStyle = 'rgba(255,255,255,0.8)';
          g.lineWidth = 2;
          g.stroke();
        }
      }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  });
}

/** A server rack's face (one tile = 8 wide, 16 high: sixteen units stacked up). */
function rackTexture() {
  return ct('cyberRack', () => {
    const t = canvasTex(128, 256, (g) => {
      const rnd = seeded(21);
      g.fillStyle = '#0a1024';
      g.fillRect(0, 0, 128, 256);
      for (let r = 0; r < 16; r++) {
        const y = r * 16;
        const grad = g.createLinearGradient(0, y, 0, y + 16);
        grad.addColorStop(0, '#1b2748');
        grad.addColorStop(0.2, '#121b36');
        grad.addColorStop(1, '#0a1126');
        g.fillStyle = grad;
        g.fillRect(4, y + 1, 120, 14);
        // Vents.
        g.fillStyle = '#04060f';
        if (rnd() < 0.6) for (let x = 68; x < 118; x += 5) g.fillRect(x, y + 4, 3, 8);
        else g.fillRect(66, y + 5, 52, 6);
        // Handles.
        g.fillStyle = '#2b3a62';
        g.fillRect(6, y + 4, 3, 8);
        g.fillRect(119, y + 4, 3, 8);
      }
      // The frame's rails.
      g.fillStyle = '#1e2c52';
      g.fillRect(0, 0, 4, 256);
      g.fillRect(124, 0, 4, 256);
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  });
}

/** Its lights: little LEDs on the left of each unit (they blink), a light bar on some, glowing rails. */
function rackLightTexture() {
  return ct('cyberRackLights', () => {
    const t = canvasTex(128, 256, (g) => {
      const rnd = seeded(22);
      g.fillStyle = '#000';
      g.fillRect(0, 0, 128, 256);
      const leds = [CYAN, CYAN, CYAN, BLUE, 0x6fa8ff, MAGENTA, YELLOW, 0xffffff];
      for (let r = 0; r < 16; r++) {
        const y = r * 16;
        for (let c = 1; c < 4; c++) {
          if (rnd() < 0.2) continue;
          g.fillStyle = css(leds[Math.floor(rnd() * leds.length)]);
          g.fillRect(c * 16 + 3, y + 4, 10, 8);
        }
        if (rnd() < 0.45) {
          g.fillStyle = css(rnd() < 0.75 ? BLUE : MAGENTA, 0.9);
          g.fillRect(68, y + 6, 20 + Math.floor(rnd() * 3) * 14, 4);
        }
      }
      g.fillStyle = css(CYAN, 0.9);
      g.fillRect(0, 0, 2, 256);
      g.fillRect(126, 0, 2, 256);
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  });
}

/** 0 and 1, side by side. */
function digitTexture() {
  return ct('cyberDigits', () => canvasTex(128, 64, (g) => {
    g.clearRect(0, 0, 128, 64);
    g.font = 'bold 54px monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.shadowColor = '#fff';
    g.shadowBlur = 8;
    g.fillStyle = '#fff';
    g.fillText('0', 32, 34);
    g.fillText('1', 96, 34);
  }));
}

/** A packet: a little envelope with a light on it. */
function envelopeTexture() {
  return ct('cyberEnvelope', () => canvasTex(96, 64, (g) => {
    g.fillStyle = '#dff6ff';
    g.fillRect(0, 0, 96, 64);
    g.fillStyle = '#9fdcff';
    g.fillRect(0, 34, 96, 30);
    g.strokeStyle = '#1b4a9a';
    g.lineWidth = 5;
    g.strokeRect(2.5, 2.5, 91, 59);
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(4, 4);
    g.lineTo(48, 36);
    g.lineTo(92, 4);
    g.stroke();
    // The light.
    const grad = g.createRadialGradient(48, 38, 0, 48, 38, 13);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.45, '#ffe25a');
    grad.addColorStop(1, '#ff9a1a');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(48, 38, 11, 0, Math.PI * 2);
    g.fill();
  }));
}

/** A travelling picture in a glowing frame, its trailing edge breaking up into square packets. */
function pictureTexture(kind: number) {
  return ct(`cyberPic${kind}`, () => {
    const W = 256;
    const H = 192;
    const t = canvasTex(W, H, (g) => {
      const rnd = seeded(60 + kind);
      const bg = ['#16255e', '#2a1458', '#0c3350', '#3a1648', '#10304a'][kind % 5];
      g.fillStyle = bg;
      g.fillRect(0, 0, W, H);
      const cx = 118;
      const cy = 100;
      if (kind === 0) {
        // A cat's face.
        g.fillStyle = '#ffb347';
        g.beginPath();
        g.moveTo(cx - 58, cy - 20);
        g.lineTo(cx - 50, cy - 78);
        g.lineTo(cx - 12, cy - 46);
        g.moveTo(cx + 58, cy - 20);
        g.lineTo(cx + 50, cy - 78);
        g.lineTo(cx + 12, cy - 46);
        g.fill();
        g.beginPath();
        g.ellipse(cx, cy, 62, 54, 0, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#ff7fb0';
        g.beginPath();
        g.moveTo(cx - 44, cy - 42);
        g.lineTo(cx - 44, cy - 62);
        g.lineTo(cx - 28, cy - 48);
        g.moveTo(cx + 44, cy - 42);
        g.lineTo(cx + 44, cy - 62);
        g.lineTo(cx + 28, cy - 48);
        g.fill();
        g.fillStyle = '#17203a';
        for (const s of [-1, 1]) {
          g.beginPath();
          g.ellipse(cx + s * 24, cy - 8, 9, 13, 0, 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = '#fff';
        for (const s of [-1, 1]) g.fillRect(cx + s * 24 - 5, cy - 16, 5, 5);
        g.fillStyle = '#ff5f8f';
        g.beginPath();
        g.moveTo(cx - 8, cy + 10);
        g.lineTo(cx + 8, cy + 10);
        g.lineTo(cx, cy + 20);
        g.fill();
        g.strokeStyle = '#17203a';
        g.lineWidth = 3;
        g.beginPath();
        g.arc(cx - 9, cy + 22, 9, 0, Math.PI);
        g.arc(cx + 9, cy + 22, 9, 0, Math.PI);
        g.stroke();
        g.lineWidth = 2;
        for (const s of [-1, 1]) for (const dy of [-4, 6]) {
          g.beginPath();
          g.moveTo(cx + s * 30, cy + 16);
          g.lineTo(cx + s * 76, cy + 12 + dy * 2);
          g.stroke();
        }
      } else if (kind === 1) {
        // A star.
        g.fillStyle = '#ffe14a';
        g.strokeStyle = '#ff9a2a';
        g.lineWidth = 6;
        g.beginPath();
        for (let k = 0; k < 10; k++) {
          const a = -Math.PI / 2 + (k / 10) * Math.PI * 2;
          const r = k % 2 ? 30 : 70;
          g.lineTo(cx + Math.cos(a) * r, cy + 4 + Math.sin(a) * r);
        }
        g.closePath();
        g.fill();
        g.stroke();
        g.fillStyle = '#17203a';
        for (const s of [-1, 1]) {
          g.beginPath();
          g.arc(cx + s * 13, cy, 5, 0, Math.PI * 2);
          g.fill();
        }
        g.strokeStyle = '#17203a';
        g.lineWidth = 3;
        g.beginPath();
        g.arc(cx, cy + 8, 13, 0.2, Math.PI - 0.2);
        g.stroke();
      } else if (kind === 2) {
        // A rocket.
        g.save();
        g.translate(cx, cy);
        g.rotate(0.6);
        g.fillStyle = '#ff7a2a';
        g.beginPath();
        g.moveTo(-14, 52);
        g.lineTo(0, 92);
        g.lineTo(14, 52);
        g.fill();
        g.fillStyle = '#ffe14a';
        g.beginPath();
        g.moveTo(-8, 52);
        g.lineTo(0, 76);
        g.lineTo(8, 52);
        g.fill();
        g.fillStyle = '#ff4a5a';
        g.beginPath();
        g.moveTo(-22, 20);
        g.lineTo(-46, 58);
        g.lineTo(-22, 50);
        g.moveTo(22, 20);
        g.lineTo(46, 58);
        g.lineTo(22, 50);
        g.fill();
        g.fillStyle = '#eef4ff';
        g.beginPath();
        g.moveTo(0, -78);
        g.quadraticCurveTo(30, -40, 24, 52);
        g.lineTo(-24, 52);
        g.quadraticCurveTo(-30, -40, 0, -78);
        g.fill();
        g.fillStyle = '#ff4a5a';
        g.beginPath();
        g.moveTo(0, -78);
        g.quadraticCurveTo(16, -58, 20, -40);
        g.lineTo(-20, -40);
        g.quadraticCurveTo(-16, -58, 0, -78);
        g.fill();
        g.fillStyle = '#3ad0ff';
        g.strokeStyle = '#2a5aa0';
        g.lineWidth = 4;
        g.beginPath();
        g.arc(0, -8, 12, 0, Math.PI * 2);
        g.fill();
        g.stroke();
        g.restore();
        g.fillStyle = '#fff';
        for (let k = 0; k < 14; k++) g.fillRect(14 + rnd() * 220, 14 + rnd() * 160, 3, 3);
      } else if (kind === 3) {
        // A heart.
        g.fillStyle = '#ff4a8a';
        g.beginPath();
        g.moveTo(cx, cy + 58);
        g.bezierCurveTo(cx - 100, cy - 10, cx - 50, cy - 80, cx, cy - 30);
        g.bezierCurveTo(cx + 50, cy - 80, cx + 100, cy - 10, cx, cy + 58);
        g.fill();
        g.fillStyle = 'rgba(255,255,255,0.6)';
        g.beginPath();
        g.ellipse(cx - 30, cy - 30, 12, 7, -0.6, 0, Math.PI * 2);
        g.fill();
      } else {
        // A smiling sun.
        g.strokeStyle = '#ffb02a';
        g.lineWidth = 8;
        for (let k = 0; k < 12; k++) {
          const a = (k / 12) * Math.PI * 2;
          g.beginPath();
          g.moveTo(cx + Math.cos(a) * 52, cy + Math.sin(a) * 52);
          g.lineTo(cx + Math.cos(a) * 74, cy + Math.sin(a) * 74);
          g.stroke();
        }
        g.fillStyle = '#ffe14a';
        g.beginPath();
        g.arc(cx, cy, 44, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#17203a';
        for (const s of [-1, 1]) {
          g.beginPath();
          g.arc(cx + s * 15, cy - 8, 5, 0, Math.PI * 2);
          g.fill();
        }
        g.strokeStyle = '#17203a';
        g.lineWidth = 4;
        g.beginPath();
        g.arc(cx, cy + 4, 20, 0.25, Math.PI - 0.25);
        g.stroke();
      }
      // The frame.
      const fc = [CYAN, MAGENTA, YELLOW, CYAN, MAGENTA][kind % 5];
      g.strokeStyle = css(fc);
      g.lineWidth = 10;
      g.strokeRect(5, 5, W - 10, H - 10);
      g.strokeStyle = '#fff';
      g.lineWidth = 2;
      g.strokeRect(5, 5, W - 10, H - 10);
      // The right-hand side breaks up into packets.
      const B = 16;
      for (let x = W - B * 6; x < W; x += B) {
        const k = (x - (W - B * 6)) / (B * 6);
        for (let y = 0; y < H; y += B) {
          if (rnd() < 0.12 + k * 0.75) g.clearRect(x, y, B, B);
          else if (k > 0.3) {
            g.clearRect(x, y, B, 2);
            g.clearRect(x, y, 2, B);
          }
        }
      }
    });
    return t;
  });
}

/** The sign over the firewall's gate. */
function signTexture() {
  return ct('cyberSign', () => canvasTex(512, 96, (g) => {
    g.fillStyle = '#0a0612';
    g.fillRect(0, 0, 512, 96);
    g.strokeStyle = '#ff8a2a';
    g.lineWidth = 5;
    g.strokeRect(4, 4, 504, 88);
    g.font = 'bold 60px monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.shadowColor = '#ff5a1a';
    g.shadowBlur = 14;
    g.fillStyle = '#ffb04a';
    g.fillText('FIREWALL', 190, 50);
    g.shadowColor = '#35e6ff';
    g.fillStyle = '#8ff2ff';
    g.font = 'bold 44px monospace';
    g.fillText('OPEN', 430, 52);
  }));
}

/** The core's skin: bright bands and cells of light, with a few green infected patches. */
function coreTexture() {
  return ct('cyberCore', () => canvasTex(512, 256, (g) => {
    const rnd = seeded(953);
    const grad = g.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, '#5fb8ff');
    grad.addColorStop(0.5, '#eaffff');
    grad.addColorStop(1, '#5fb8ff');
    g.fillStyle = grad;
    g.fillRect(0, 0, 512, 256);
    for (let y = 0; y < 256; y += 16) {
      for (let x = 0; x < 512; x += 16) {
        const r = rnd();
        if (r < 0.3) {
          g.fillStyle = `rgba(30,90,220,${0.25 + rnd() * 0.4})`;
          g.fillRect(x + 1, y + 1, 14, 14);
        } else if (r < 0.42) {
          g.fillStyle = 'rgba(255,255,255,0.9)';
          g.fillRect(x + 1, y + 1, 14, 14);
        }
      }
    }
    g.fillStyle = 'rgba(20,60,190,0.75)';
    for (const y of [60, 124, 188]) g.fillRect(0, y, 512, 5);
    // Infected patches.
    for (let i = 0; i < 7; i++) {
      const cx = rnd() * 512;
      const cy = 40 + rnd() * 176;
      for (let k = 0; k < 22; k++) {
        const x = Math.floor((cx + (rnd() - 0.5) * 90) / 8) * 8;
        const y = Math.floor((cy + (rnd() - 0.5) * 60) / 8) * 8;
        g.fillStyle = rnd() < 0.3 ? '#063a14' : '#4dff72';
        g.fillRect(x, y, 8 + (rnd() < 0.3 ? 8 : 0), 8);
      }
    }
  }));
}

/** The round platform under the core: rings and ticks of light. */
function arenaTexture() {
  return ct('cyberArena', () => canvasTex(512, 512, (g) => {
    const rnd = seeded(77);
    g.fillStyle = '#060b22';
    g.fillRect(0, 0, 512, 512);
    g.translate(256, 256);
    for (const [r, w, c] of [[250, 8, CYAN], [236, 2, 0xffffff], [200, 3, MAGENTA], [150, 3, BLUE], [96, 4, CYAN], [40, 3, MAGENTA]] as [number, number, number][]) {
      g.strokeStyle = css(c);
      g.lineWidth = w;
      g.beginPath();
      g.arc(0, 0, r, 0, Math.PI * 2);
      g.stroke();
    }
    g.strokeStyle = css(BLUE, 0.8);
    g.lineWidth = 2;
    for (let k = 0; k < 48; k++) {
      const a = (k / 48) * Math.PI * 2;
      const r0 = k % 4 ? 206 : 156;
      g.beginPath();
      g.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
      g.lineTo(Math.cos(a) * 232, Math.sin(a) * 232);
      g.stroke();
    }
    // Infected squares creeping in.
    for (let k = 0; k < 90; k++) {
      const a = rnd() * Math.PI * 2;
      const r = 120 + rnd() * 130;
      g.fillStyle = css(ALIEN, 0.5 + rnd() * 0.5);
      const s = 5 + rnd() * 9;
      g.fillRect(Math.round(Math.cos(a) * r / 6) * 6, Math.round(Math.sin(a) * r / 6) * 6, s, s);
    }
  }));
}

// ---- Shapes -------------------------------------------------------------------------

/** A unit box standing on the ground (y from 0 to 1). */
function standBox() {
  return cg('cyberStandBox', () => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0));
}
function unitBox() {
  return cg('cyberBox', () => new THREE.BoxGeometry(1, 1, 1));
}

/** A router's body: a chunky box on feet with a visor and antennae (16 wide; its front faces +Z). */
function routerGeo() {
  return cg('cyberRouter', () => {
    const parts: THREE.BufferGeometry[] = [
      new THREE.BoxGeometry(16, 6.4, 9).translate(0, 4.6, 0),
      new THREE.BoxGeometry(14.6, 1.2, 8).translate(0, 8.3, 0),
      new THREE.BoxGeometry(16.6, 0.8, 9.6).translate(0, 1.8, 0),
      new THREE.BoxGeometry(12, 1.6, 1).translate(0, 6.3, 4.6),
      new THREE.CylinderGeometry(0.9, 1.2, 9, 8).translate(0, 13, 0),
    ];
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) parts.push(new THREE.BoxGeometry(2.2, 1.6, 2.2).translate(sx * 6.2, 0.8, sz * 3));
    for (const [x, tilt] of [[-6.4, 0.22], [6.4, -0.22], [-3.4, 0.08], [3.4, -0.08]] as [number, number][]) {
      parts.push(new THREE.CylinderGeometry(0.22, 0.34, 8.5, 6).translate(0, 4.25, 0).rotateZ(tilt).translate(x, 8.8, -3));
    }
    return plain(parts);
  });
}
/** Its lights: a row of LEDs, sockets, a stripe, the antennae's tips. */
function routerGlowGeo() {
  return cg('cyberRouterGlow', () => {
    const parts: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 6; k++) parts.push(new THREE.BoxGeometry(0.9, 0.7, 0.3).translate(-5 + k * 2, 6.3, 5.15));
    parts.push(new THREE.BoxGeometry(15, 0.35, 0.3).translate(0, 2.6, 4.56));
    for (const sx of [-1, 1]) parts.push(new THREE.BoxGeometry(0.3, 0.35, 8.6).translate(sx * 8.02, 2.6, 0));
    for (const [x, tilt] of [[-6.4, 0.22], [6.4, -0.22], [-3.4, 0.08], [3.4, -0.08]] as [number, number][]) {
      parts.push(new THREE.SphereGeometry(0.55, 8, 6).translate(0, 8.7, 0).rotateZ(tilt).translate(x, 8.8, -3));
    }
    parts.push(new THREE.CylinderGeometry(1.3, 1.3, 0.5, 10).translate(0, 17.4, 0));
    return plain(parts);
  });
}
/** Its sockets, lit a different colour. */
function routerPortGeo() {
  return cg('cyberRouterPorts', () => {
    const parts: THREE.BufferGeometry[] = [];
    for (let k = 0; k < 5; k++) parts.push(new THREE.BoxGeometry(1.7, 1.3, 0.3).translate(-5.4 + k * 2.7, 4.2, 4.56));
    return plain(parts);
  });
}
/** The big arrow sign (points along +X, turns round its mast). `grow` fattens it for the dark backing. */
function arrowGeo(grow: number) {
  return cg(`cyberArrow${grow}`, () => {
    const s = new THREE.Shape();
    const g = grow;
    s.moveTo(-7 - g, -1.5 - g);
    s.lineTo(1.5 - g * 0.4, -1.5 - g);
    s.lineTo(1.5 - g * 0.4, -3.6 - g * 2);
    s.lineTo(7.5 + g * 1.6, 0);
    s.lineTo(1.5 - g * 0.4, 3.6 + g * 2);
    s.lineTo(1.5 - g * 0.4, 1.5 + g);
    s.lineTo(-7 - g, 1.5 + g);
    s.closePath();
    const d = grow ? 0.5 : 0.9;
    const geo = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
    geo.translate(0, 0, -d / 2);
    // Two plates crossed, one upright and one lying flat, so it reads as an arrow from any side.
    return plain([geo, geo.clone().rotateX(Math.PI / 2)]);
  });
}

/** A tube along a curve that thins from `r0` to `r1`. */
function taperTube(curve: THREE.Curve<THREE.Vector3>, T: number, r0: number, r1: number, R: number) {
  const geo = new THREE.TubeGeometry(curve, T, 1, R, false);
  const pos = geo.attributes.position;
  const c = new THREE.Vector3();
  const p = new THREE.Vector3();
  for (let i = 0; i <= T; i++) {
    curve.getPointAt(i / T, c);
    const r = r0 + (r1 - r0) * (i / T);
    for (let j = 0; j <= R; j++) {
      const k = i * (R + 1) + j;
      p.fromBufferAttribute(pos, k).sub(c).multiplyScalar(r).add(c);
      pos.setXYZ(k, p.x, p.y, p.z);
    }
  }
  return geo;
}

// ---- The scene ----------------------------------------------------------------------

type Kind = 'firewall' | 'packets' | 'core';

const HASH = 'float rhash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }';

export function build(path: THREE.Curve<THREE.Vector3>, opts: CityOptions): City {
  const kind: Kind = opts.seed === 947 ? 'packets' : opts.seed === 953 ? 'core' : 'firewall';
  // The highway runs along the path, on the ground.
  const curve = new THREE.CatmullRomCurve3(path.getSpacedPoints(80).map((v) => new THREE.Vector3(v.x, 0, v.z)), false, 'catmullrom', 0.35);
  const rnd = seeded(opts.seed);
  const root = new THREE.Group();
  const len = curve.getLength();
  const uTime = { value: 0 };
  const disposable = <M extends THREE.Material>(m: M) => {
    m.userData.disposable = true;
    return m;
  };
  const glowMat = (color: number, boost: number) => disposable(new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(boost), toneMapped: false }));
  /** A point along the path; past either end it carries on straight. */
  const frame = (u: number) => {
    const c = Math.min(1, Math.max(0, u));
    const t = curve.getTangentAt(c);
    const p = curve.getPointAt(c).addScaledVector(t, (u - c) * len);
    const n = new THREE.Vector3().crossVectors(t, new THREE.Vector3(0, 1, 0)).normalize();
    return { p, t, n };
  };
  const end = curve.getPointAt(1);
  const mid = curve.getPointAt(0.5);
  const endT = curve.getTangentAt(1);
  const endN = new THREE.Vector3().crossVectors(endT, new THREE.Vector3(0, 1, 0)).normalize();
  /** Where the boss waits (the core), and the core itself beyond. */
  const PIT = end.clone().addScaledVector(endT, 65);
  const PIT_R = 32;
  const CORE = PIT.clone().addScaledVector(endT, 112).setY(52);
  const inPlaza = (u: number) => (opts.plazas ?? []).some(([a, b]) => u > a && u < b);
  const before = 70;
  const after = kind === 'core' ? 65 : 170;
  const u0 = -before / len;
  const u1 = 1 + after / len;
  /** The highway's whole line, with its run-in and run-out. */
  const ext = new THREE.CatmullRomCurve3(Array.from({ length: 110 }, (_, i) => frame(u0 + (i / 109) * (u1 - u0)).p), false, 'catmullrom', 0.35);
  const pathPts = Array.from({ length: 240 }, (_, i) => frame(u0 + (i / 239) * (u1 - u0)).p);
  const pathDist = (x: number, z: number) => {
    let best = Infinity;
    for (const p of pathPts) {
      const dd = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (dd < best) best = dd;
    }
    return Math.sqrt(best);
  };
  /** The firewall stands here. */
  const WALL_U = 0.4;
  const wallD = WALL_U * len;

  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const eul = new THREE.Euler();
  const sc = new THREE.Vector3();
  const at = new THREE.Vector3();
  const col = new THREE.Color();

  // ---- The floor: a neon grid out to the horizon ----
  {
    const floorMat = disposable(new THREE.MeshStandardMaterial({ color: 0x050816, roughness: 0.8, metalness: 0.1 }));
    const gridA = new THREE.Color(kind === 'core' ? BLUE : CYAN).multiplyScalar(kind === 'core' ? 1.2 : 0.8);
    const gridB = new THREE.Color(kind === 'packets' ? MAGENTA : kind === 'core' ? 0x2ad0ff : BLUE);
    // The core: the grid turns green, in patches, toward the end.
    const sick = new THREE.Vector4(end.z + 420, end.z - 60, kind === 'core' ? 0.75 : kind === 'firewall' ? 0.0 : 0.0, 0);
    floorMat.onBeforeCompile = (sh) => {
      sh.uniforms.gTime = uTime;
      sh.uniforms.gridA = { value: gridA };
      sh.uniforms.gridB = { value: gridB };
      sh.uniforms.sick = { value: sick };
      sh.uniforms.floorAt = { value: new THREE.Vector2(mid.x, mid.z) };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nuniform vec2 floorAt;\nvarying vec2 vXZ;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvXZ = transformed.xz + floorAt;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform float gTime;
          uniform vec3 gridA;
          uniform vec3 gridB;
          uniform vec4 sick;
          varying vec2 vXZ;
          ${HASH}
          float gridLine(vec2 gp, float px) {
            vec2 fw = fwidth(gp);
            vec2 d = abs(fract(gp - 0.5) - 0.5) / max(fw, vec2(1e-5));
            float l = 1.0 - min(min(d.x, d.y) / px, 1.0);
            float far = max(fw.x, fw.y);
            return mix(l, 0.16, smoothstep(0.2, 0.75, far));
          }`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          {
            vec2 gp = vXZ / 8.0;
            float fine = gridLine(gp, 1.4);
            float big = gridLine(gp / 5.0, 2.2);
            // A soft glow beside each line.
            vec2 dl = abs(fract(gp - 0.5) - 0.5) * 8.0;
            float halo = exp(-min(dl.x, dl.y) * 2.2) * 0.1 * (1.0 - smoothstep(0.02, 0.2, max(fwidth(gp).x, fwidth(gp).y)));
            // Pulses of light running along the lines.
            float ix = floor(gp.x + 0.5);
            float iz = floor(gp.y + 0.5);
            float onX = 1.0 - smoothstep(0.0, 0.35, abs(gp.x - ix) * 8.0);
            float onZ = 1.0 - smoothstep(0.0, 0.35, abs(gp.y - iz) * 8.0);
            float p1 = fract(vXZ.y / 190.0 + gTime * (0.1 + 0.12 * rhash(vec2(ix, 3.0))) + rhash(vec2(ix, 7.0)));
            float p2 = fract(vXZ.x / 190.0 - gTime * (0.1 + 0.12 * rhash(vec2(iz, 5.0))) + rhash(vec2(iz, 9.0)));
            float pulse = onX * smoothstep(0.93, 1.0, p1) * step(0.55, rhash(vec2(ix, 1.0))) + onZ * smoothstep(0.93, 1.0, p2) * step(0.55, rhash(vec2(iz, 2.0)));
            float tone = 0.5 + 0.5 * sin(vXZ.x * 0.011 + 1.0) * sin(vXZ.y * 0.013);
            vec3 gc = mix(gridA, gridB, tone);
            // Infected squares of grid.
            vec2 cell = floor(gp / 2.0);
            float s = smoothstep(sick.x, sick.y, vXZ.y) * sick.z;
            float bad = step(rhash(cell), s * (0.6 + 0.4 * sin(gTime * 0.8 + rhash(cell + 4.0) * 6.28)));
            gc = mix(gc, vec3(0.36, 1.0, 0.48) * 0.9, bad);
            totalEmissiveRadiance += gc * (fine * 0.55 + big * 0.6 + halo) + (gc + 0.4) * pulse * 1.3;
          }`)
        // Only a little of the studio reflections (it's a dark, glassy floor).
        .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\nradiance *= 0.1;\niblIrradiance *= 0.3;');
    };
    floorMat.customProgramCacheKey = () => 'cyberFloor';
    const floor = new THREE.Mesh(cg('cyberFloor', () => new THREE.PlaneGeometry(2600, 2600).rotateX(-Math.PI / 2)), floorMat);
    floor.position.set(mid.x, -0.02, mid.z);
    floor.receiveShadow = true;
    root.add(floor);
  }

  // ---- The data highway ----
  const segs = Math.ceil(ext.getLength() / 3);
  const slides: { t: THREE.Texture; v: number }[] = [];
  {
    const tex = roadTexture();
    const roadMat = disposable(new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.9, roughness: 0.4, metalness: 0.4 }));
    const road = new THREE.Mesh(ribbon(ext, -8, 8, 0.03, segs, 16), roadMat);
    road.receiveShadow = true;
    root.add(road);
    // Pulses racing along it (two layers, at different speeds).
    for (const [v, speed, boost] of [[0, 0.62, 1.5], [1, 0.95, 1.1]] as [number, number, number][]) {
      if (v === 1 && kind !== 'packets') continue;
      const pm = disposable(new THREE.MeshBasicMaterial({
        map: pulseTexture(v), color: new THREE.Color(0xffffff).multiplyScalar(boost), transparent: true,
        blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
      }));
      const m = new THREE.Mesh(ribbon(ext, -8, 8, 0.06 + v * 0.01, segs, 90), pm);
      m.renderOrder = 1;
      root.add(m);
      slides.push({ t: pulseTexture(v), v: speed });
    }
    // The plazas: a wide floor of hexagon tiles of light.
    const padMat = disposable(new THREE.MeshBasicMaterial({
      map: hexTexture(), color: new THREE.Color(kind === 'packets' ? 0x6a5cff : CYAN).multiplyScalar(0.2), transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }));
    for (const [a, b] of opts.plazas ?? []) {
      const b2 = kind === 'core' && b >= 1 ? 1 + 20 / len : b;
      const sub = new THREE.CatmullRomCurve3(Array.from({ length: 12 }, (_, i) => frame(a + (i / 11) * (b2 - a)).p), false, 'catmullrom', 0.35);
      const n = Math.ceil(sub.getLength() / 4);
      for (const [l, r] of [[-17, -8], [8, 17]]) {
        const pad = new THREE.Mesh(ribbon(sub, l, r, 0.04, n, 14), padMat);
        const uv = pad.geometry.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setX(i, (uv.getX(i) * (r - l) + l) / 16);
        pad.renderOrder = 1;
        root.add(pad);
      }
    }
  }

  // ---- Studs of light along the highway's edges, and on top of things (one draw call each) ----
  const studs: number[] = [];
  const studCols: number[] = [];
  const addLight = (x: number, y: number, z: number, c: number, b = 1) => {
    studs.push(x, y, z);
    col.setHex(c).multiplyScalar(b);
    studCols.push(col.r, col.g, col.b);
  };
  {
    const n = Math.floor(ext.getLength() / 8);
    for (let i = 0; i < n; i++) {
      const f = frame(u0 + ((i + 0.5) / n) * (u1 - u0));
      for (const s of [-1, 1]) addLight(f.p.x + f.n.x * s * 8.6, 0.35, f.p.z + f.n.z * s * 8.6, i % 4 === 0 ? MAGENTA : CYAN, 0.9);
    }
  }

  // ---- Server towers ----
  interface Tower { x: number; z: number; w: number; h: number; d: number; yaw: number; bad: number; side: number; dist: number; nx: number; nz: number; tx: number; tz: number; near: boolean }
  const towers: Tower[] = [];
  const rows: Tower[][] = [[], []];
  {
    const core = kind === 'core';
    const fill = core ? 1 : kind === 'packets' ? 0.5 : 0.72;
    for (const side of [-1, 1]) {
      let d = -before;
      const dEnd = core ? len + 22 : len + after;
      while (d < dEnd) {
        const w = core ? 11 + rnd() * 5 : 8 + rnd() * 7;
        const u = (d + w / 2) / len;
        const f = frame(u);
        const plaza = inPlaza(u);
        const depth = core ? 10 + rnd() * 6 : 8 + rnd() * 6;
        const k = THREE.MathUtils.clamp(u, 0, 1);
        const skip = rnd() > fill || (kind === 'firewall' && Math.abs(d + w / 2 - wallD) < w / 2 + 5);
        if (!skip) {
          const off = (core ? 18 : 19) + rnd() * (core ? 3 : 8) + (plaza ? (core ? 9 : kind === 'packets' ? 24 : 13) : 0);
          const h = core ? (20 + 78 * k ** 1.4) * (0.8 + rnd() * 0.4) : kind === 'packets' ? 9 + rnd() * rnd() * 30 : 14 + rnd() * rnd() * 46;
          const bad = core ? THREE.MathUtils.clamp(k * 0.85 - 0.2 + (rnd() - 0.5) * 0.5, 0, 0.72) : rnd() < (kind === 'firewall' ? 0.3 : 0.16) ? 0.25 + rnd() * 0.45 : 0;
          const t: Tower = {
            x: f.p.x + f.n.x * side * (off + depth / 2), z: f.p.z + f.n.z * side * (off + depth / 2), w, h, d: depth,
            yaw: Math.atan2(f.t.x, f.t.z), bad, side, dist: d + w / 2, nx: f.n.x, nz: f.n.z, tx: f.t.x, tz: f.t.z, near: true,
          };
          towers.push(t);
          rows[side < 0 ? 0 : 1].push(t);
          // The core's canyon: a second, taller row behind.
          if (core && rnd() < 0.8) {
            const d2 = 12 + rnd() * 8;
            const o2 = off + depth + 2 + d2 / 2;
            towers.push({ ...t, x: f.p.x + f.n.x * side * o2, z: f.p.z + f.n.z * side * o2, d: d2, h: h * (1.25 + rnd() * 0.5), bad: bad * 0.8, near: false });
          }
        }
        d += w + (core ? 0.8 + rnd() * 1.5 : 2 + rnd() * 8);
      }
    }
    // The core: racks round the sides of the boss's platform, low ones at the back so the core shows.
    if (core) {
      for (let k = 0; k < 26; k++) {
        const a = -2.75 + (k / 25) * 5.5;
        const back = Math.abs(a) < 0.95;
        if (Math.abs(a) < 0.3) continue;
        const r = (back ? 60 : 54) + rnd() * 8;
        const dx = endN.x * Math.sin(a) + endT.x * Math.cos(a);
        const dz = endN.z * Math.sin(a) + endT.z * Math.cos(a);
        const x = PIT.x + dx * r;
        const z = PIT.z + dz * r;
        if (pathDist(x, z) < 26) continue;
        towers.push({
          x, z, w: 12 + rnd() * 4, h: back ? 7 + rnd() * 9 + Math.abs(a) * 8 : 80 + rnd() * 50, d: 10 + rnd() * 5,
          yaw: Math.atan2(-dz, dx), bad: 0.35 + rnd() * 0.35, side: 1, dist: len + 65, nx: -dx, nz: -dz, tx: -dz, tz: dx, near: false,
        });
      }
    }
    // A far skyline, for depth.
    let tries = 0;
    let n = 0;
    while (n < 46 && tries++ < 400) {
      const f = frame(u0 + rnd() * (u1 - u0 + 0.25));
      const side = rnd() < 0.5 ? -1 : 1;
      const o = 95 + rnd() ** 1.3 * 330;
      const x = f.p.x + f.n.x * side * o;
      const z = f.p.z + f.n.z * side * o;
      if (pathDist(x, z) < 80) continue;
      if (core && Math.hypot(x - CORE.x, z - CORE.z) < 90) continue;
      const w = 16 + rnd() * 24;
      towers.push({
        x, z, w, h: 50 + rnd() * 150, d: 16 + rnd() * 22, yaw: Math.atan2(f.t.x, f.t.z) + (rnd() - 0.5) * 0.5,
        bad: core ? rnd() * 0.7 : rnd() < 0.15 ? 0.4 : 0, side, dist: -1, nx: f.n.x, nz: f.n.z, tx: f.t.x, tz: f.t.z, near: false,
      });
      n++;
    }

    const rackMat = disposable(new THREE.MeshStandardMaterial({
      map: rackTexture(), emissiveMap: rackLightTexture(), emissive: 0xffffff, roughness: 0.5, metalness: 0.55,
    }));
    rackMat.onBeforeCompile = (sh) => {
      sh.uniforms.rackTime = uTime;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 rack;\nvarying vec2 vRack;\nvarying vec4 vRk;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          #ifdef USE_INSTANCING
            vec3 isc = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
          #else
            vec3 isc = vec3(1.0);
          #endif
          float rw = abs(normal.x) > 0.5 ? isc.z : isc.x;
          vRack = vec2(uv.x * max(1.0, floor(rw / 8.0 + 0.5)), uv.y * isc.y / 16.0);
          vRk = vec4(rack.x, rack.y, step(0.5, abs(normal.y)), uv.y);`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform float rackTime;\nvarying vec2 vRack;\nvarying vec4 vRk;\n${HASH}`)
        .replace('#include <map_fragment>', 'diffuseColor *= mix(texture2D(map, vRack), vec4(0.1, 0.13, 0.22, 1.0), vRk.z);')
        .replace('#include <emissivemap_fragment>', `
          {
            vec2 cell = floor(vRack * vec2(8.0, 16.0));
            float cx = mod(cell.x, 8.0);
            float seed = floor(vRk.y * 60.0 + 0.5);
            float h = rhash(cell + seed * 3.7);
            float blink = cx < 3.5 ? step(0.3, fract(h * 13.0 + rackTime * (0.15 + h * 1.3))) : 0.75 + 0.25 * sin(rackTime * 1.3 + h * 6.28);
            vec3 led = texture2D(emissiveMap, vRack).rgb * (0.12 + 0.88 * blink) * 1.35;
            // The infection: squares of the rack turned glitchy green, climbing from the ground.
            vec2 gc = floor(vRack * vec2(4.0, 8.0));
            float hb = rhash(gc + seed * 1.3);
            float prof = 1.0 - smoothstep(vRk.x * 1.3 - 0.35, vRk.x * 1.3 + 0.1, vRk.w);
            float mask = step(hb, vRk.x * (0.06 + 0.62 * prof)) * step(0.001, vRk.x);
            float fl = rhash(gc + floor(rackTime * 4.0 + hb * 9.0) * 0.61);
            vec3 virus = vec3(0.1, 1.0, 0.25) * (0.1 + 0.42 * step(0.45, fl));
            totalEmissiveRadiance = mix(led, virus, mask) * (1.0 - vRk.z);
            diffuseColor.rgb *= 1.0 - 0.7 * mask;
          }`)
        .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\nradiance *= 0.5;');
    };
    rackMat.customProgramCacheKey = () => 'cyberRack';
    const geo = standBox().clone();
    const rack = new Float32Array(towers.length * 2);
    const im = new THREE.InstancedMesh(geo, rackMat, towers.length);
    towers.forEach((t, i) => {
      q.setFromEuler(eul.set(0, t.yaw, 0));
      m4.compose(at.set(t.x, -0.05, t.z), q, sc.set(t.d, t.h, t.w));
      im.setMatrixAt(i, m4);
      rack[i * 2] = t.bad;
      rack[i * 2 + 1] = rnd();
      // A light on top of some.
      if (t.dist >= 0 && rnd() < 0.5) addLight(t.x, t.h + 0.6, t.z, t.bad > 0.5 ? ALIEN : rnd() < 0.7 ? CYAN : MAGENTA, 1.3);
    });
    geo.setAttribute('rack', new THREE.InstancedBufferAttribute(rack, 2));
    im.castShadow = false;
    im.receiveShadow = false;
    im.frustumCulled = false;
    root.add(im);
  }

  // ---- Fibre cables arcing overhead, with packets of light running through them ----
  {
    type Cable = { a: THREE.Vector3; c: THREE.Vector3; b: THREE.Vector3; col: number };
    const cables: Cable[] = [];
    const cols = kind === 'packets' ? [CYAN, MAGENTA, YELLOW, CYAN] : kind === 'core' ? [CYAN, BLUE, BLUE, MAGENTA] : [CYAN, BLUE, MAGENTA, CYAN];
    const top = (t: Tower) => new THREE.Vector3(t.x, t.h, t.z);
    const L = rows[0];
    const R = rows[1];
    // Across the highway, high up.
    const every = kind === 'packets' ? 2 : 3;
    for (let i = 1; i < L.length; i += every) {
      const a = L[i];
      const want = a.dist + (rnd() - 0.5) * 50;
      let b = R[0];
      for (const t of R) if (Math.abs(t.dist - want) < Math.abs(b.dist - want)) b = t;
      if (!b) continue;
      const pa = top(a);
      const pb = top(b);
      const c = pa.clone().add(pb).multiplyScalar(0.5);
      c.y = Math.max(26, Math.max(pa.y, pb.y) + 8 + rnd() * 12);
      cables.push({ a: pa, c, b: pb, col: cols[Math.floor(rnd() * cols.length)] });
    }
    // Slung from tower to tower along each side.
    for (const row of [L, R]) {
      for (let i = 0; i + 1 < row.length; i++) {
        if (rnd() < 0.35) continue;
        const pa = top(row[i]);
        const pb = top(row[i + 1]);
        if (pa.distanceTo(pb) > 60) continue;
        const c = pa.clone().add(pb).multiplyScalar(0.5);
        c.y = Math.min(pa.y, pb.y) - 2 - rnd() * 3;
        cables.push({ a: pa, c, b: pb, col: cols[Math.floor(rnd() * cols.length)] });
      }
    }
    // Long ones sweeping in from far away.
    for (let i = 0; i < 14; i++) {
      const t = towers[Math.floor(rnd() * (L.length + R.length))];
      if (!t || !t.near) continue;
      const pb = top(t);
      const pa = new THREE.Vector3(t.x + t.nx * t.side * (120 + rnd() * 160) + t.tx * (rnd() - 0.5) * 200, 60 + rnd() * 90, t.z + t.nz * t.side * (120 + rnd() * 160) + t.tz * (rnd() - 0.5) * 200);
      const c = pa.clone().add(pb).multiplyScalar(0.5);
      c.y = Math.max(pa.y, pb.y) + 20;
      cables.push({ a: pa, c, b: pb, col: cols[Math.floor(rnd() * cols.length)] });
    }
    if (cables.length) {
      const parts: THREE.BufferGeometry[] = [];
      const pa: number[] = [];
      const pc: number[] = [];
      const pb: number[] = [];
      const ph: number[] = [];
      const pcol: number[] = [];
      const per = kind === 'packets' ? 5 : 3;
      for (const cb of cables) {
        const g = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(cb.a, cb.c, cb.b), 14, 0.16, 3, false).toNonIndexed();
        g.deleteAttribute('uv');
        g.deleteAttribute('normal');
        col.setHex(cb.col).multiplyScalar(0.75);
        const n = g.attributes.position.count;
        const ca = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) ca.set([col.r, col.g, col.b], i * 3);
        g.setAttribute('color', new THREE.BufferAttribute(ca, 3));
        parts.push(g);
        const speed = (0.05 + rnd() * 0.08) * (rnd() < 0.5 ? 1 : -1);
        for (let k = 0; k < per; k++) {
          pa.push(cb.a.x, cb.a.y, cb.a.z);
          pc.push(cb.c.x, cb.c.y, cb.c.z);
          pb.push(cb.b.x, cb.b.y, cb.b.z);
          ph.push((k + rnd() * 0.6) / per, speed);
          col.setHex(rnd() < 0.3 ? 0xffffff : cb.col === BLUE ? CYAN : cb.col);
          pcol.push(col.r, col.g, col.b);
        }
      }
      const mesh = new THREE.Mesh(mergeGeometries(parts)!, disposable(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })));
      mesh.frustumCulled = false;
      root.add(mesh);
      const pg = new THREE.BufferGeometry();
      pg.setAttribute('position', new THREE.Float32BufferAttribute(pa, 3));
      pg.setAttribute('ctl', new THREE.Float32BufferAttribute(pc, 3));
      pg.setAttribute('to', new THREE.Float32BufferAttribute(pb, 3));
      pg.setAttribute('ph', new THREE.Float32BufferAttribute(ph, 2));
      pg.setAttribute('tint', new THREE.Float32BufferAttribute(pcol, 3));
      const pm = disposable(new THREE.ShaderMaterial({
        uniforms: { map: { value: glowTexture() }, time: uTime, scale: { value: kind === 'packets' ? 900 : 760 } },
        vertexShader: `
          attribute vec3 ctl;
          attribute vec3 to;
          attribute vec2 ph;
          attribute vec3 tint;
          uniform float time;
          uniform float scale;
          varying vec3 vC;
          void main() {
            float t = fract(ph.x + time * ph.y);
            vec3 p = mix(mix(position, ctl, t), mix(ctl, to, t), t);
            vec4 mv = modelViewMatrix * vec4(p, 1.0);
            float fog = 1.0 - smoothstep(60.0, 520.0, -mv.z);
            vC = tint * fog * 2.2;
            gl_PointSize = min(40.0, scale / -mv.z);
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: `
          uniform sampler2D map;
          varying vec3 vC;
          void main() {
            float a = texture2D(map, gl_PointCoord).r;
            gl_FragColor = vec4(vC * a * a, 1.0);
          }`,
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      }));
      const pts = new THREE.Points(pg, pm);
      pts.frustumCulled = false;
      root.add(pts);
    }
  }

  // ---- Floating 0s and 1s ----
  {
    const N = 620;
    const pos = new Float32Array(N * 3);
    const info = new Float32Array(N * 4);
    const tint = new Float32Array(N * 3);
    const pal = kind === 'core' ? [CYAN, BLUE, 0x8fd0ff, ALIEN] : kind === 'packets' ? [CYAN, MAGENTA, YELLOW, 0xffffff] : [CYAN, 0x6fa8ff, MAGENTA, CYAN];
    for (let i = 0; i < N; i++) {
      const u = u0 + rnd() * (u1 - u0);
      const f = frame(u);
      const side = rnd() < 0.5 ? -1 : 1;
      const o = 10 + rnd() ** 1.5 * 80;
      const up = rnd() < 0.25;
      // Some drift right over the highway, high up.
      const oo = up ? (rnd() - 0.5) * 18 : side * o;
      pos.set([f.p.x + f.n.x * oo, up ? 12 + rnd() * 24 : 1.5 + rnd() ** 1.3 * 34, f.p.z + f.n.z * oo], i * 3);
      info.set([rnd() < 0.5 ? 0 : 1, rnd() * 20, 0.6 + rnd() * 1.1, 0.4 + rnd() * 0.8], i * 4);
      const sickHere = kind === 'core' && rnd() < THREE.MathUtils.clamp(u, 0, 1) * 0.6;
      col.setHex(sickHere ? ALIEN : pal[Math.floor(rnd() * (kind === 'core' ? 3 : pal.length))]);
      tint.set([col.r, col.g, col.b], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('info', new THREE.BufferAttribute(info, 4));
    g.setAttribute('tint', new THREE.BufferAttribute(tint, 3));
    const dm = disposable(new THREE.ShaderMaterial({
      uniforms: { map: { value: digitTexture() }, time: uTime, scale: { value: 1050 } },
      vertexShader: `
        attribute vec4 info;
        attribute vec3 tint;
        uniform float time;
        uniform float scale;
        varying vec3 vC;
        varying float vK;
        void main() {
          vec3 p = position;
          p.y += sin(time * info.w + info.y) * 0.9;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float fog = 1.0 - smoothstep(50.0, 330.0, -mv.z);
          // Now and then one flips from 0 to 1.
          vK = mod(info.x + floor(time * 0.35 * info.w + info.y), 2.0);
          vC = tint * fog * (1.0 + 0.5 * sin(time * 2.0 * info.w + info.y * 3.0));
          gl_PointSize = min(90.0, info.z * scale / -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform sampler2D map;
        varying vec3 vC;
        varying float vK;
        void main() {
          vec2 uv = vec2((gl_PointCoord.x + vK) * 0.5, 1.0 - gl_PointCoord.y);
          gl_FragColor = vec4(vC * texture2D(map, uv).a * 1.5, 1.0);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    const pts = new THREE.Points(g, dm);
    pts.frustumCulled = false;
    root.add(pts);
  }

  // ---- The aliens' corruption: glitchy green blocks and square-cornered vines (two flickering sets) ----
  type Block = { x: number; y: number; z: number; yaw: number; sx: number; sy: number; sz: number };
  const blocks: Block[][] = [[], []];
  const addBlock = (x: number, y: number, z: number, yaw: number, sx: number, sy: number, sz: number) => {
    blocks[rnd() < 0.5 ? 0 : 1].push({ x, y, z, yaw, sx, sy, sz });
  };
  /** A cluster of glitch blocks round a spot. */
  const glitch = (x: number, y: number, z: number, n: number, spread: number, yaw: number, flat = false) => {
    for (let k = 0; k < n; k++) {
      const s = 0.4 + rnd() ** 2 * 1.8;
      const px = x + (rnd() - 0.5) * spread;
      const pz = z + (rnd() - 0.5) * spread;
      if (pathDist(px, pz) < 11) continue;
      addBlock(px, Math.max(s * 0.3, y + (flat ? rnd() * 1.2 : (rnd() - 0.5) * spread)), pz, yaw, s * (0.6 + rnd()), s * (0.4 + rnd() * 0.8), s * (0.6 + rnd()));
    }
  };
  for (const t of towers) {
    if (t.dist < 0 || t.bad < 0.2) continue;
    // The face that looks at the highway.
    const fx = t.x - t.nx * t.side * (t.d / 2 + 0.25);
    const fz = t.z - t.nz * t.side * (t.d / 2 + 0.25);
    if (pathDist(fx, fz) < 15) continue;
    const topY = Math.min(t.h * 0.95, t.h * t.bad * 1.1);
    // Vines: up, across, up, across, like a circuit gone wrong.
    const vines = !t.near ? 0 : kind === 'core' ? (rnd() < 0.3 + t.bad * 0.5 ? 1 : 0) : 1 + Math.floor(rnd() * 2.5 * t.bad + 0.5);
    for (let v = 0; v < vines; v++) {
      let a = (rnd() - 0.5) * (t.w - 1.5);
      let y = 0;
      const th = 0.3 + rnd() * 0.25;
      while (y < topY) {
        const up = 1.5 + rnd() * 5;
        addBlock(fx + t.tx * a, y + up / 2, fz + t.tz * a, t.yaw, th, up + th, th);
        y += up;
        if (y >= topY) {
          glitch(fx + t.tx * a, y, fz + t.tz * a, 3, 2.5, t.yaw);
          break;
        }
        const na = THREE.MathUtils.clamp(a + (rnd() < 0.5 ? -1 : 1) * (1 + rnd() * 3), -t.w / 2 + 0.6, t.w / 2 - 0.6);
        addBlock(fx + t.tx * (a + na) / 2, y, fz + t.tz * (a + na) / 2, t.yaw, th, th, Math.abs(na - a) + th);
        a = na;
        if (rnd() < 0.3) glitch(fx + t.tx * a, y, fz + t.tz * a, 2, 1.6, t.yaw);
      }
    }
    // Blocks at its foot.
    if (t.near) glitch(fx - t.nx * t.side * 1.5, 0.4, fz - t.nz * t.side * 1.5, Math.round(2 + t.bad * 4), 5, t.yaw, true);
  }
  // A few patches out on the grid.
  for (let i = 0; i < (kind === 'core' ? 26 : 9); i++) {
    const u = kind === 'core' ? 0.2 + rnd() * 0.85 : rnd();
    const f = frame(u);
    const o = (rnd() < 0.5 ? -1 : 1) * (12.5 + rnd() * 5);
    if (inPlaza(u)) continue;
    glitch(f.p.x + f.n.x * o, 0.3, f.p.z + f.n.z * o, 5, 4, Math.atan2(f.t.x, f.t.z), true);
  }

  // ---- Seed 941: the Firewall ----
  let wallMat: THREE.ShaderMaterial | null = null;
  if (kind === 'firewall') {
    const f = frame(WALL_U);
    const yaw = Math.atan2(f.t.x, f.t.z);
    const wall = new THREE.Group();
    wall.position.copy(f.p);
    wall.rotation.y = yaw + Math.PI;
    root.add(wall);
    // (In the wall's own space: x across, y up, the start of the highway toward +Z.)
    const GW = 17;
    const GH = 24;
    const WH = 54;
    const holes = [[-50, 22, 9], [64, 15, 11], [98, 37, 7], [-112, 17, 10], [-34, 41, 5.5], [37, 39, 6.5], [-160, 30, 9], [150, 20, 8]];
    wallMat = disposable(new THREE.ShaderMaterial({
      uniforms: {
        time: uTime,
        gate: { value: new THREE.Vector2(GW, GH) },
        holes: { value: holes.map(([x, y, r]) => new THREE.Vector3(x, y, r)) },
        fogColor: { value: new THREE.Color(FOG) },
      },
      vertexShader: `
        varying vec2 vP;
        varying float vDepth;
        void main() {
          vP = position.xy;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vDepth = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float time;
        uniform vec2 gate;
        uniform vec3 holes[8];
        uniform vec3 fogColor;
        varying vec2 vP;
        varying float vDepth;
        ${HASH}
        const vec2 HS = vec2(1.0, 1.7320508);
        vec4 hexAt(vec2 p) {
          vec4 hC = floor(vec4(p, p - vec2(0.5, 1.0)) / HS.xyxy) + 0.5;
          vec4 h = vec4(p - hC.xy * HS, p - (hC.zw + 0.5) * HS);
          return dot(h.xy, h.xy) < dot(h.zw, h.zw) ? vec4(h.xy, hC.xy) : vec4(h.zw, hC.zw + 0.5);
        }
        void main() {
          float x = vP.x;
          float y = vP.y;
          // The open gate (its top corners cut off).
          float gateTop = gate.y - max(0.0, abs(x) - gate.x + 6.0);
          if (abs(x) < gate.x && y < gateTop) discard;
          float gd = max(abs(x) - gate.x, y - gate.y);
          vec4 hx = hexAt(vP / 3.4);
          vec2 id = hx.zw;
          vec2 hp = abs(hx.xy);
          float edge = 0.5 - max(dot(hp, HS * 0.5), hp.x);
          float r = rhash(id);
          // A ragged top, and a few panels missing.
          float topCut = ${WH.toFixed(1)} - 9.0 * rhash(vec2(id.x, 3.0)) - 3.0;
          if (id.y * 3.4 * 1.732 > topCut || r < 0.035) discard;
          // The holes the bugs chewed: blocky edges, green round the rim.
          vec2 bp = floor(vP / 0.9) * 0.9 + 0.45;
          float rim = 0.0;
          for (int i = 0; i < 8; i++) {
            vec3 h = holes[i];
            float wob = 1.6 * sin(atan(bp.y - h.y, bp.x - h.x) * 5.0 + float(i) * 2.0) + 1.2 * rhash(bp);
            float d = length(bp - h.xy) - h.z - wob;
            if (d < 0.0) discard;
            rim = max(rim, 1.0 - smoothstep(0.0, 4.5, d));
          }
          float fill = smoothstep(0.0, 0.035, edge);
          float line = 1.0 - smoothstep(0.03, 0.11, edge);
          float shimmer = 0.72 + 0.28 * sin(time * 1.6 + id.y * 1.1 - id.x * 0.4 + r * 6.28);
          float sweep = pow(0.5 + 0.5 * sin(y * 0.22 - time * 1.8 + x * 0.015), 10.0);
          // The panels round the gate flicker.
          float near = 1.0 - smoothstep(3.0, 20.0, gd);
          float fl = step(0.42, rhash(id + floor(time * 7.0 + r * 5.0) * 0.37));
          float power = mix(1.0, 0.12 + 0.88 * fl, near);
          vec3 base = mix(vec3(1.0, 0.1, 0.02), vec3(1.0, 0.4, 0.04), r);
          base = mix(base, vec3(1.0, 0.62, 0.12), near * 0.5);
          vec3 c = (base * fill * (0.42 * shimmer + 0.5 * sweep) + vec3(1.0, 0.42, 0.05) * line * 0.95) * power;
          float a = (fill * 0.62 + line * 0.3) * (0.35 + 0.65 * power);
          // Green where the bugs have been.
          float gl = rim * step(0.35, rhash(bp + floor(time * 5.0) * 0.21));
          c = mix(c, vec3(0.36, 1.0, 0.48) * 1.5, gl);
          a = max(a, gl * 0.9);
          float fog = smoothstep(60.0, 520.0, vDepth) * 0.7;
          c = mix(c, fogColor, fog);
          gl_FragColor = vec4(c, a * (1.0 - fog * 0.6));
          #include <colorspace_fragment>
        }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
    }));
    const plane = new THREE.Mesh(cg('cyberWall', () => new THREE.PlaneGeometry(760, WH).translate(0, WH / 2, 0)), wallMat);
    plane.renderOrder = 2;
    plane.frustumCulled = false;
    wall.add(plane);
    // A line of fire-light along its foot.
    const footMat = disposable(new THREE.MeshBasicMaterial({
      map: glowTexture(), color: new THREE.Color(0xff5a1a).multiplyScalar(0.8), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }));
    for (const s of [-1, 1]) {
      const foot = new THREE.Mesh(cg('cyberWallFoot', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), footMat);
      foot.scale.set(360, 1, 16);
      foot.position.set(s * (GW + 180), 0.07, 0);
      foot.renderOrder = 1;
      wall.add(foot);
    }
    // The gate's frame: two big posts and a beam, with strips of light.
    const frameGeo = cg('cyberGate', () => plain([
      new THREE.BoxGeometry(6, GH + 8, 6).translate(-(GW + 3.4), (GH + 8) / 2, 0),
      new THREE.BoxGeometry(6, GH + 8, 6).translate(GW + 3.4, (GH + 8) / 2, 0),
      new THREE.BoxGeometry(8, 3, 8).translate(-(GW + 3.4), 1.5, 0),
      new THREE.BoxGeometry(8, 3, 8).translate(GW + 3.4, 1.5, 0),
      new THREE.BoxGeometry(GW * 2 + 14, 4.5, 4.5).translate(0, GH + 4.2, 0),
      new THREE.BoxGeometry(7.5, 2, 7.5).translate(-(GW + 3.4), GH + 9, 0),
      new THREE.BoxGeometry(7.5, 2, 7.5).translate(GW + 3.4, GH + 9, 0),
    ]));
    const frameMat = disposable(new THREE.MeshStandardMaterial({ color: 0x1a2038, roughness: 0.4, metalness: 0.7 }));
    wall.add(new THREE.Mesh(frameGeo, frameMat));
    const stripGeo = cg('cyberGateStrips', () => {
      const parts: THREE.BufferGeometry[] = [];
      for (const s of [-1, 1]) {
        for (const z of [-3.05, 3.05]) {
          parts.push(new THREE.BoxGeometry(0.5, GH + 4, 0.2).translate(s * (GW + 1.4), (GH + 4) / 2 + 2, z));
          parts.push(new THREE.BoxGeometry(0.5, GH + 4, 0.2).translate(s * (GW + 5.4), (GH + 4) / 2 + 2, z));
        }
        // The inner faces: bars of light, like a door slid open.
        for (let k = 0; k < 7; k++) parts.push(new THREE.BoxGeometry(0.2, 0.5, 4.4).translate(s * (GW + 0.35), 3.5 + k * 3, 0));
      }
      for (const z of [-2.3, 2.3]) parts.push(new THREE.BoxGeometry(GW * 2 + 10, 0.4, 0.2).translate(0, GH + 2.3, z));
      return plain(parts);
    });
    wall.add(new THREE.Mesh(stripGeo, glowMat(CYAN, 1.5)));
    for (const z of [2.4, -2.4]) {
      const sign = new THREE.Mesh(cg('cyberSignGeo', () => new THREE.PlaneGeometry(22, 4.1)), disposable(new THREE.MeshBasicMaterial({ map: signTexture(), color: new THREE.Color(0xffffff).multiplyScalar(1.5), toneMapped: false })));
      sign.position.set(0, GH + 4.6, z);
      if (z < 0) sign.rotation.y = Math.PI;
      wall.add(sign);
    }
    for (const s of [-1, 1]) {
      const lamp = glowSprite(YELLOW, 9, 1.4);
      lamp.position.set(s * (GW + 3.4), GH + 11.5, 0);
      wall.add(lamp);
    }
    // Glitch blocks spilling from the holes.
    const c = Math.cos(yaw + Math.PI);
    const s = Math.sin(yaw + Math.PI);
    for (const [hx, hy, hr] of holes) {
      for (let k = 0; k < 14; k++) {
        const a = rnd() * Math.PI * 2;
        const rr = hr * (0.8 + rnd() * 0.5);
        const lx = hx + Math.cos(a) * rr;
        const ly = Math.max(0.5, hy + Math.sin(a) * rr);
        const lz = (rnd() - 0.5) * 3;
        if (Math.abs(lx) < GW + 8) continue;
        const sz = 0.5 + rnd() ** 2 * 1.9;
        addBlock(f.p.x + lx * c + lz * s, ly, f.p.z - lx * s + lz * c, yaw, sz * (0.6 + rnd()), sz * (0.5 + rnd() * 0.7), sz * 0.5);
      }
      // And a trail of them fallen to the ground.
      if (Math.abs(hx) > GW + 14) glitch(f.p.x + hx * c, 0.3, f.p.z - hx * s, 6, 9, yaw, true);
    }
  }

  // ---- Seed 947: Packet Highway ----
  const arrows: { o: THREE.Object3D; rot: number; target: number; base: number; timer: number; k: number }[] = [];
  const pics: { o: THREE.Object3D; y: number; ph: number }[] = [];
  let envMesh: THREE.InstancedMesh | null = null;
  let envData: Float32Array | null = null;
  let laneTab: Float32Array | null = null;
  const TAB_STEP = 2;
  const tabS0 = -before + 4;
  const tabS1 = len + after - 4;
  const tabN = Math.ceil((tabS1 - tabS0) / TAB_STEP) + 1;
  if (kind === 'packets') {
    // The routers: one each side of every plaza.
    const spots: { u: number; side: number }[] = [];
    for (const [a, b] of opts.plazas ?? []) {
      spots.push({ u: a + (b - a) * 0.3, side: -1 }, { u: a + (b - a) * 0.75, side: 1 });
    }
    spots.push({ u: 0.29, side: 1 }, { u: 0.72, side: -1 });
    const bodyMat = disposable(new THREE.MeshStandardMaterial({ color: 0x2a3f7a, roughness: 0.42, metalness: 0.55, emissive: 0x0a1a48, emissiveIntensity: 0.6 }));
    const body = new THREE.InstancedMesh(routerGeo(), bodyMat, spots.length);
    const lights = new THREE.InstancedMesh(routerGlowGeo(), glowMat(CYAN, 1.6), spots.length);
    const ports = new THREE.InstancedMesh(routerPortGeo(), glowMat(YELLOW, 1.4), spots.length);
    const arrowMat = glowMat(YELLOW, 1.5);
    const arrowMat2 = glowMat(MAGENTA, 1.5);
    const backMat = disposable(new THREE.MeshStandardMaterial({ color: 0x0c1230, roughness: 0.5, metalness: 0.5 }));
    spots.forEach((sp, i) => {
      const f = frame(sp.u);
      const o = sp.side * 27;
      const x = f.p.x + f.n.x * o;
      const z = f.p.z + f.n.z * o;
      // Facing the highway, turned a little toward whoever's coming.
      const yaw = Math.atan2(-f.n.x * sp.side - f.t.x * 0.45, -f.n.z * sp.side - f.t.z * 0.45);
      q.setFromEuler(eul.set(0, yaw, 0));
      m4.compose(at.set(x, 0, z), q, sc.setScalar(1));
      body.setMatrixAt(i, m4);
      lights.setMatrixAt(i, m4);
      ports.setMatrixAt(i, m4);
      const arrow = new THREE.Group();
      arrow.add(new THREE.Mesh(arrowGeo(0), i % 2 ? arrowMat2 : arrowMat), new THREE.Mesh(arrowGeo(0.6), backMat));
      arrow.position.set(x, 21.5, z);
      root.add(arrow);
      const base = yaw + Math.PI / 2;
      arrows.push({ o: arrow, rot: base, target: base, base, timer: 0.5 + rnd() * 2, k: Math.floor(rnd() * 5) });
      const pool = glowSprite(CYAN, 26, 0.25);
      pool.position.set(x, 4, z);
      root.add(pool);
    });
    for (const im of [body, lights, ports]) {
      im.castShadow = false;
      im.frustumCulled = false;
      root.add(im);
    }

    // Lanes of packets beside the highway and above it.
    const lanes: { off: number; y: number; v: number; n: number; c: number }[] = [
      { off: -12.6, y: 1.1, v: 30, n: 20, c: YELLOW }, { off: -10.4, y: 1.1, v: 19, n: 20, c: CYAN },
      { off: 10.4, y: 1.1, v: 22, n: 20, c: MAGENTA }, { off: 12.6, y: 1.1, v: 34, n: 20, c: CYAN },
      { off: -5.5, y: 17, v: 26, n: 12, c: MAGENTA }, { off: 5.5, y: 18.5, v: 38, n: 12, c: YELLOW },
    ];
    laneTab = new Float32Array(tabN * 5);
    for (let i = 0; i < tabN; i++) {
      const f = frame((tabS0 + i * TAB_STEP) / len);
      laneTab.set([f.p.x, f.p.z, f.n.x, f.n.z, Math.atan2(f.t.x, f.t.z)], i * 5);
    }
    const total = lanes.reduce((a, l) => a + l.n, 0);
    envData = new Float32Array(total * 5);
    envMesh = new THREE.InstancedMesh(cg('cyberEnv', () => new THREE.BoxGeometry(1.7, 1.15, 0.4)), disposable(new THREE.MeshBasicMaterial({ map: envelopeTexture(), toneMapped: false })), total);
    let k = 0;
    for (const l of lanes) {
      const lm = disposable(new THREE.MeshBasicMaterial({
        map: laneTexture(), color: new THREE.Color(l.c).multiplyScalar(l.y > 5 ? 0.5 : 0.7), transparent: true, blending: THREE.AdditiveBlending,
        depthWrite: false, toneMapped: false, side: THREE.DoubleSide,
      }));
      const strip = new THREE.Mesh(ribbon(ext, l.off - 0.75, l.off + 0.75, l.y > 5 ? l.y - 1 : 0.05, segs, 5), lm);
      strip.renderOrder = 1;
      root.add(strip);
      for (let i = 0; i < l.n; i++) {
        envData.set([tabS0 + ((i + rnd() * 0.7) / l.n) * (tabS1 - tabS0), l.off, l.y, l.v * (0.9 + rnd() * 0.2), rnd() * 6], k * 5);
        envMesh.setColorAt(k, col.setHex(rnd() < 0.5 ? 0xffffff : l.c).lerp(new THREE.Color(0xffffff), 0.45).multiplyScalar(1.15));
        k++;
      }
    }
    envMesh.frustumCulled = false;
    envMesh.castShadow = false;
    root.add(envMesh);

    // Giant pictures floating by, breaking up into packets.
    const picGeo = cg('cyberPicGeo', () => new THREE.PlaneGeometry(1, 0.75));
    [0.16, 0.3, 0.42, 0.63, 0.78, 0.93].forEach((u, i) => {
      const f = frame(u);
      const side = i % 2 ? 1 : -1;
      const o = side * (30 + rnd() * 12);
      const size = 20 + rnd() * 8;
      const m = new THREE.Mesh(picGeo, disposable(new THREE.MeshBasicMaterial({
        map: pictureTexture(i % 5), color: new THREE.Color(0xffffff).multiplyScalar(1.15), transparent: true, alphaTest: 0.5, side: THREE.DoubleSide, toneMapped: false,
      })));
      const y = 19 + rnd() * 9;
      m.position.set(f.p.x + f.n.x * o, y, f.p.z + f.n.z * o);
      // Looking back down the highway at whoever's coming.
      const back = frame(u - 70 / len).p;
      m.rotation.y = Math.atan2(back.x - m.position.x, back.z - m.position.z);
      m.scale.setScalar(size);
      root.add(m);
      pics.push({ o: m, y, ph: rnd() * 6 });
      // Loose packets trailing off its broken edge.
      const ex = Math.cos(m.rotation.y);
      const ez = -Math.sin(m.rotation.y);
      for (let n = 0; n < 9; n++) {
        const d = size * (0.52 + n * 0.07 + rnd() * 0.05);
        addLight(m.position.x + ex * d, y + (rnd() - 0.5) * size * 0.6, m.position.z + ez * d, [CYAN, MAGENTA, YELLOW][n % 3], 1.2);
      }
    });
  }

  // ---- Seed 953: the Server Core ----
  const rings: THREE.Object3D[] = [];
  let coreBall: THREE.Object3D | null = null;
  if (kind === 'core') {
    // The round platform where the Mega Virus waits.
    const tex = arenaTexture();
    const pad = new THREE.Mesh(
      cg('cyberArenaGeo', () => new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2)),
      disposable(new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 1.2, roughness: 0.4, metalness: 0.4 })),
    );
    pad.scale.set(PIT_R, 1, PIT_R);
    pad.position.set(PIT.x, 0.02, PIT.z);
    pad.receiveShadow = true;
    root.add(pad);
    for (let k = 0; k < 28; k++) {
      const a = (k / 28) * Math.PI * 2;
      addLight(PIT.x + Math.sin(a) * (PIT_R + 1), 0.5, PIT.z + Math.cos(a) * (PIT_R + 1), k % 2 ? CYAN : ALIEN, 1.2);
    }

    // The core: a ball of light in spinning rings, on a beam.
    const g = new THREE.Group();
    g.position.copy(CORE);
    root.add(g);
    const ball = new THREE.Mesh(
      cg('cyberCoreBall', () => new THREE.SphereGeometry(22, 40, 24)),
      disposable(new THREE.MeshBasicMaterial({ map: coreTexture(), color: new THREE.Color(0xffffff).multiplyScalar(1.25), toneMapped: false, fog: false })),
    );
    g.add(ball);
    coreBall = ball;
    const ringDefs: [number, number, number, number][] = [[31, 1.3, CYAN, 1.6], [38, 1.0, MAGENTA, 1.5], [45, 1.5, 0x9fe8ff, 1.5]];
    ringDefs.forEach(([r, tube, c, b], i) => {
      const m = glowMat(c, b);
      m.fog = false;
      const ring = new THREE.Mesh(cg(`cyberRing${i}`, () => new THREE.TorusGeometry(r, tube, 6, 64)), m);
      ring.rotation.set(1.1 + i * 0.5, i * 1.1, 0);
      g.add(ring);
      rings.push(ring);
    });
    for (const [size, boost, c] of [[150, 0.55, 0x6fd8ff], [300, 0.16, 0x4a7aff]] as [number, number, number][]) {
      const halo = glowSprite(c, size, boost);
      halo.material.fog = false;
      halo.material.depthWrite = false;
      g.add(halo);
    }
    const beamMat = disposable(new THREE.MeshBasicMaterial({
      map: glowTexture(), color: new THREE.Color(0x7fe0ff).multiplyScalar(0.9), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending,
      depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false,
    }));
    const beam = new THREE.Mesh(cg('cyberBeam', () => new THREE.CylinderGeometry(5, 9, 400, 16, 1, true)), beamMat);
    beam.position.y = 120;
    g.add(beam);
    // Its stand: stacked rings of machinery on the ground under it.
    const standGeo = cg('cyberCoreStand', () => plain([
      new THREE.CylinderGeometry(30, 36, 5, 12).translate(0, 2.5, 0),
      new THREE.CylinderGeometry(20, 26, 6, 12).translate(0, 8, 0),
      new THREE.CylinderGeometry(9, 15, 12, 12).translate(0, 17, 0),
    ]));
    const stand = new THREE.Mesh(standGeo, disposable(new THREE.MeshStandardMaterial({ color: 0x18244a, roughness: 0.4, metalness: 0.7, flatShading: true, emissive: 0x0a1c50, emissiveIntensity: 0.8 })));
    stand.position.set(CORE.x, 0, CORE.z);
    root.add(stand);
    const standGlow = new THREE.Mesh(cg('cyberCoreStandGlow', () => plain([
      new THREE.TorusGeometry(33.2, 0.5, 5, 48).rotateX(Math.PI / 2).translate(0, 5.1, 0),
      new THREE.TorusGeometry(23.2, 0.5, 5, 48).rotateX(Math.PI / 2).translate(0, 11.1, 0),
      new THREE.TorusGeometry(12.2, 0.5, 5, 48).rotateX(Math.PI / 2).translate(0, 23.1, 0),
    ])), glowMat(CYAN, 1.5));
    standGlow.position.copy(stand.position);
    root.add(standGlow);

    // The virus's tendrils: thick green vines climbing out of the ground round the platform and reaching for the core.
    const tendrilMat = disposable(new THREE.MeshStandardMaterial({ color: 0x06300f, emissive: 0x1fae3c, emissiveIntensity: 0.45, roughness: 0.45, metalness: 0.1, flatShading: true }));
    const parts: THREE.BufferGeometry[] = [];
    const local = (side: number, across: number, ahead: number, y: number) => new THREE.Vector3(PIT.x + endN.x * side * across + endT.x * ahead, y, PIT.z + endN.z * side * across + endT.z * ahead);
    for (const side of [-1, 1]) {
      for (let k = 0; k < 5; k++) {
        const across = 40 + k * 7 + rnd() * 5;
        const ahead = -10 + k * 22 + rnd() * 8;
        const base = local(side, across, ahead, -1);
        const reach = 0.55 + rnd() * 0.4;
        const tip = CORE.clone().lerp(base, 1 - reach).add(new THREE.Vector3(endN.x * side * (8 + rnd() * 14), 6 + rnd() * 16, endN.z * side * (8 + rnd() * 14)));
        const p1 = local(side, across + 6 + rnd() * 8, ahead + 4, 14 + rnd() * 10);
        const p2 = base.clone().lerp(tip, 0.55).add(new THREE.Vector3(endN.x * side * (10 + rnd() * 10), 16 + rnd() * 14, endN.z * side * (10 + rnd() * 10)));
        const cv = new THREE.CatmullRomCurve3([base, p1, p2, tip], false, 'catmullrom', 0.6);
        parts.push(taperTube(cv, 26, 2.6 + rnd() * 1.4, 0.35, 6));
        for (let n = 0; n < 9; n++) {
          const p = cv.getPointAt(0.1 + rnd() * 0.85);
          const s = 0.8 + rnd() * 2.2;
          addBlock(p.x + (rnd() - 0.5) * 5, p.y + (rnd() - 0.5) * 5, p.z + (rnd() - 0.5) * 5, rnd() * 3, s, s * (0.5 + rnd()), s);
        }
        addLight(tip.x, tip.y, tip.z, ALIEN, 1.6);
      }
    }
    // Smaller ones creeping up the racks along the last of the canyon.
    for (let i = 0; i < 12; i++) {
      const t = rows[i % 2][rows[i % 2].length - 1 - Math.floor(rnd() * 14)];
      if (!t) continue;
      const fx = t.x - t.nx * t.side * (t.d / 2 + 0.6);
      const fz = t.z - t.nz * t.side * (t.d / 2 + 0.6);
      if (pathDist(fx, fz) < 16) continue;
      const a0 = (rnd() - 0.5) * t.w * 0.7;
      const pts: THREE.Vector3[] = [];
      const n = 5;
      for (let k = 0; k <= n; k++) {
        const a = a0 + Math.sin(k * 1.7 + i) * 2.2;
        pts.push(new THREE.Vector3(fx + t.tx * a, -1 + (k / n) * t.h * (0.45 + rnd() * 0.1), fz + t.tz * a));
      }
      parts.push(taperTube(new THREE.CatmullRomCurve3(pts), 16, 1.0 + rnd() * 0.5, 0.2, 5));
    }
    const all = parts.map((p) => {
      const n = p.toNonIndexed();
      n.deleteAttribute('uv');
      n.deleteAttribute('normal');
      return n;
    });
    const merged = mergeGeometries(all)!;
    merged.computeVertexNormals();
    const tendrils = new THREE.Mesh(merged, tendrilMat);
    tendrils.frustumCulled = false;
    root.add(tendrils);
  }

  // ---- Build the corruption's blocks (two sets that flicker out of step) ----
  const virusMats = [glowMat(ALIEN, 1.0), glowMat(ALIEN, 0.6)];
  blocks.forEach((list, i) => {
    if (!list.length) return;
    const im = new THREE.InstancedMesh(unitBox(), virusMats[i], list.length);
    list.forEach((b, k) => {
      q.setFromEuler(eul.set(0, b.yaw, 0));
      m4.compose(at.set(b.x, b.y, b.z), q, sc.set(b.sx, b.sy, b.sz));
      im.setMatrixAt(k, m4);
    });
    im.castShadow = false;
    im.frustumCulled = false;
    root.add(im);
  });

  // ---- The little lights ----
  const studGeo = new THREE.BufferGeometry();
  studGeo.setAttribute('position', new THREE.Float32BufferAttribute(studs, 3));
  studGeo.setAttribute('color', new THREE.Float32BufferAttribute(studCols, 3));
  const studMat = disposable(new THREE.PointsMaterial({
    map: glowTexture(), color: new THREE.Color(0xffffff).multiplyScalar(1.6), vertexColors: true, size: 1.5, sizeAttenuation: true,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
  }));
  const studPts = new THREE.Points(studGeo, studMat);
  studPts.frustumCulled = false;
  root.add(studPts);

  const SWING = [0, 1.25, -0.9, 2.3, -1.7, 0.6];
  const green = new THREE.Color(ALIEN);
  let time = 0;
  return {
    group: root,
    smokeSpots: [],
    update(dt: number) {
      time += dt;
      uTime.value = time;
      // Pulses racing along the highway.
      for (const s of slides) s.t.offset.y = -((time * s.v) % 1);
      studMat.size = 1.5 * (1 + 0.2 * Math.sin(time * 3.1));
      // The corruption glitches: each set jumps in brightness now and then.
      for (let i = 0; i < 2; i++) {
        const k = Math.sin(Math.floor(time * (7 + i * 4)) * (12.9898 + i * 5.1)) * 43758.5453;
        const f = k - Math.floor(k);
        virusMats[i].color.copy(green).multiplyScalar((i ? 0.4 : 0.7) + f * 0.55);
      }
      // The routers' arrows swing to point a new way.
      for (const a of arrows) {
        a.timer -= dt;
        if (a.timer <= 0) {
          a.k++;
          a.target = a.base + SWING[a.k % SWING.length];
          a.timer = 2.2 + (a.k % 3) * 0.8;
        }
        a.rot += (a.target - a.rot) * (1 - Math.exp(-dt * 5));
        a.o.rotation.y = a.rot + Math.sin(time * 9 + a.base) * 0.02;
      }
      for (const p of pics) p.o.position.y = p.y + Math.sin(time * 0.7 + p.ph) * 1.2;
      // Packets streaming along their lanes.
      if (envMesh && envData && laneTab) {
        const arr = envMesh.instanceMatrix.array as Float32Array;
        const span = tabS1 - tabS0;
        for (let i = 0, n = envMesh.count; i < n; i++) {
          const e = i * 5;
          let s = envData[e] + envData[e + 3] * dt;
          if (s >= tabS1) s -= span;
          envData[e] = s;
          const fi = (s - tabS0) / TAB_STEP;
          const i0 = Math.min(tabN - 2, Math.floor(fi));
          const k = fi - i0;
          const a = i0 * 5;
          const off = envData[e + 1];
          const x = laneTab[a] + (laneTab[a + 5] - laneTab[a]) * k + (laneTab[a + 2] + (laneTab[a + 7] - laneTab[a + 2]) * k) * off;
          const z = laneTab[a + 1] + (laneTab[a + 6] - laneTab[a + 1]) * k + (laneTab[a + 3] + (laneTab[a + 8] - laneTab[a + 3]) * k) * off;
          const yaw = laneTab[a + 4];
          const c = Math.cos(yaw);
          const sn = Math.sin(yaw);
          const m = i * 16;
          arr[m] = c;
          arr[m + 1] = 0;
          arr[m + 2] = -sn;
          arr[m + 4] = 0;
          arr[m + 5] = 1;
          arr[m + 6] = 0;
          arr[m + 8] = sn;
          arr[m + 9] = 0;
          arr[m + 10] = c;
          arr[m + 12] = x;
          arr[m + 13] = envData[e + 2] + Math.sin(time * 2.4 + envData[e + 4]) * 0.18;
          arr[m + 14] = z;
          arr[m + 15] = 1;
        }
        envMesh.instanceMatrix.needsUpdate = true;
      }
      // The core turns in its rings.
      if (coreBall) coreBall.rotation.y += dt * 0.25;
      for (let i = 0; i < rings.length; i++) {
        const r = rings[i];
        r.rotation.x += dt * (0.25 + i * 0.12);
        r.rotation.y += dt * (0.18 - i * 0.14);
      }
    },
  };
}
