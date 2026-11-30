import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTex } from '../city';
import type { Dropship } from '../dropship';
import { cylGeo, glow, glowSprite, mesh, rboxGeo, sphereGeo, torusGeo } from '../kit';
import type { Turret } from '../moon';

/**
 * VOYAGER's star clipper: a graceful deep-space sailing ship in VOYAGER's
 * colours (white, black thermal blankets, gold foil), half tea clipper, half
 * space probe. A long slim hull with a raked, upswept clipper bow and a
 * bowsprit, a keel blade underneath, the railed deck in the middle, and a
 * tall mast on each side and at the stern. Each part he builds adds more:
 *
 *   1. Solar sails: three stacked gold-mirror sails on each side mast (raked back and leaning out), a tall spanker on the stern mast. They ripple and glint.
 *   2. Ion engines: a ten-sided black-and-gold bus at the stern with five ion thrusters, blue-violet glows and thin steady beams.
 *   3. Big dish: Voyager's white high-gain dish on the spine behind him, slowly tracking, the Golden Record on its pedestal.
 *   4. Gold shields: gold-foil armour plates along the hull and a gold prow, and two turrets on the side sponsons.
 *   5. Comet cannon: a long cannon under the bow with an icy glowing core and a frosty trail, and two more turrets on the bow.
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
const STERN = -17;
const BOW_Z = 24;
/** The side masts: their feet on the sponsons, leaning outwards. */
const MAST_X = 6.4;
const MAST_Z = 2.6;
const MAST_LEAN = 0.5;
const MAST_H = 13;
/** The stern mast, leaning back a little. */
const AFT_MAST_Z = -16.4;
const AFT_MAST_H = 12.5;
const GOLD = 0xf2b824;
const WHITE = 0xf1f0ea;
const FOIL = 0x1d1e24;

// ---- Textures -----------------------------------------------------------------------

/** A tiny seeded random, so the textures come out the same every time. */
function seeded(seed: number) {
  let s = seed;
  return () => ((s = (s * 16807) % 2147483647) / 2147483647);
}

/** Crinkled foil: gold, or the black blankets (the same crinkles, dark). */
function foilTexture(key: string, base: string, light: string, shade: string) {
  return ct(key, () => {
    const t = canvasTex(128, 128, (g) => {
      const rnd = seeded(key.length * 97 + 7);
      g.fillStyle = base;
      g.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 260; i++) {
        g.fillStyle = rnd() < 0.5 ? `rgba(${light},${0.15 + rnd() * 0.4})` : `rgba(${shade},${0.15 + rnd() * 0.3})`;
        g.beginPath();
        const x = rnd() * 128;
        const y = rnd() * 128;
        g.moveTo(x, y);
        for (let k = 0; k < 3; k++) g.lineTo(x + (rnd() - 0.5) * 26, y + (rnd() - 0.5) * 26);
        g.fill();
      }
      // Stitched seams round the edge of each blanket.
      g.fillStyle = `rgba(${shade},0.5)`;
      g.fillRect(0, 0, 128, 2);
      g.fillRect(0, 0, 2, 128);
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  });
}

/** White panels with faint seams and rivets (for the white paint). */
function plateTexture() {
  return ct('clipperPlates', () => {
    const t = canvasTex(128, 128, (g) => {
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, 128, 128);
      g.fillStyle = 'rgba(70,74,86,0.28)';
      g.fillRect(0, 0, 128, 2);
      g.fillRect(0, 64, 128, 2);
      g.fillRect(0, 0, 2, 128);
      g.fillRect(70, 0, 2, 64);
      g.fillRect(30, 64, 2, 64);
      g.fillStyle = 'rgba(70,74,86,0.35)';
      for (let x = 8; x < 128; x += 16) {
        g.fillRect(x, 6, 2, 2);
        g.fillRect(x, 70, 2, 2);
      }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  });
}

/** The dish: white, with faint panel seams (rings and spokes). The lathe's u runs round it, v from the middle out. */
function dishTexture() {
  return ct('clipperDish', () => canvasTex(256, 64, (g) => {
    g.fillStyle = '#f6f5f1';
    g.fillRect(0, 0, 256, 64);
    g.fillStyle = 'rgba(120,125,135,0.3)';
    for (let k = 0; k < 16; k++) g.fillRect(Math.round((k / 16) * 256), 0, 1, 64);
    for (const v of [0.3, 0.62]) g.fillRect(0, Math.round(v * 64), 256, 1);
    g.fillStyle = 'rgba(120,125,135,0.5)';
    g.fillRect(0, 61, 256, 3);
  }));
}

/** The Golden Record's cover: grooves round the edge, and its engraved diagrams. */
function recordTexture() {
  return ct('clipperRecord', () => canvasTex(128, 128, (g) => {
    g.fillStyle = '#f2b824';
    g.fillRect(0, 0, 128, 128);
    const shine = g.createLinearGradient(0, 0, 128, 128);
    shine.addColorStop(0, 'rgba(255,246,190,0.75)');
    shine.addColorStop(0.45, 'rgba(255,225,110,0)');
    shine.addColorStop(1, 'rgba(150,90,0,0.35)');
    g.fillStyle = shine;
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(110,65,0,0.8)';
    g.lineWidth = 2;
    for (const r of [61, 55, 49]) {
      g.beginPath();
      g.arc(64, 64, r, 0, Math.PI * 2);
      g.stroke();
    }
    g.lineWidth = 1.6;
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
  }));
}

/** A compass star (four long points, four short) path. */
function compassPath(g: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  g.beginPath();
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2 - Math.PI / 2;
    const rr = k % 2 ? r * 0.18 : k % 4 ? r * 0.55 : r;
    g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr);
  }
  g.closePath();
}

/**
 * The deck: pale white plates, a black-foil lane with gold chevrons running to
 * the bow, a golden-record badge with a compass star under his feet, and a
 * gold-and-black edge. Canvas top is the back of the ship.
 */
function deckTexture() {
  return ct('clipperDeck', () => canvasTex(DECK_HW * 2 * PX, (DECK_FRONT - DECK_BACK) * PX, (g) => {
    const W = DECK_HW * 2 * PX;
    const H = (DECK_FRONT - DECK_BACK) * PX;
    const rnd = seeded(23);
    // Long planks of white plating, like a ship's deck boards.
    const PW = PX * 1.1;
    const PL = PX * 4;
    for (let x = 0, col = 0; x < W; x += PW, col++) {
      for (let y = -((col * 37) % PL); y < H; y += PL) {
        const v = 214 + Math.floor(rnd() * 22);
        g.fillStyle = `rgb(${v},${v},${v - 6})`;
        g.fillRect(x, y, PW, PL);
        g.fillStyle = 'rgba(255,255,255,0.35)';
        g.fillRect(x + 2, y + 2, PW - 4, 2);
        g.fillStyle = 'rgba(60,60,70,0.55)';
        g.fillRect(x, y, PW, 2);
        g.fillRect(x + 4, y + 6, 3, 3);
        g.fillRect(x + PW - 7, y + 6, 3, 3);
      }
      g.fillStyle = 'rgba(70,72,84,0.6)';
      g.fillRect(x - 1, 0, 2, H);
    }
    const cx = W / 2;
    const cy = -DECK_BACK * PX;
    // The black-foil lane to the bow, gold edges, gold chevrons pointing forward.
    const lane = (x0: number, w: number) => {
      g.fillStyle = '#1c1d23';
      g.fillRect(x0, cy + PX * 1.7, w, H - cy - PX * 1.7);
      g.fillStyle = 'rgba(120,120,140,0.18)';
      for (let i = 0; i < 120; i++) g.fillRect(x0 + rnd() * w, cy + PX * 1.7 + rnd() * (H - cy), 6, 2);
    };
    lane(cx - PX * 1.1, PX * 2.2);
    g.fillStyle = '#f2b824';
    g.fillRect(cx - PX * 1.1 - 4, cy + PX * 1.7, 4, H - cy - PX * 1.7);
    g.fillRect(cx + PX * 1.1, cy + PX * 1.7, 4, H - cy - PX * 1.7);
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
    // The badge under his feet: a golden record, grooves, a white compass star.
    g.fillStyle = '#1c1d23';
    g.beginPath();
    g.arc(cx, cy, PX * 1.9, 0, Math.PI * 2);
    g.fill();
    const rg = g.createRadialGradient(cx - PX * 0.5, cy - PX * 0.5, PX * 0.2, cx, cy, PX * 1.7);
    rg.addColorStop(0, '#ffe9a0');
    rg.addColorStop(0.6, '#f2b824');
    rg.addColorStop(1, '#b57f12');
    g.fillStyle = rg;
    g.beginPath();
    g.arc(cx, cy, PX * 1.7, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(110,65,0,0.7)';
    g.lineWidth = 2;
    for (const r of [1.6, 1.48, 1.36]) {
      g.beginPath();
      g.arc(cx, cy, PX * r, 0, Math.PI * 2);
      g.stroke();
    }
    g.fillStyle = '#ffffff';
    compassPath(g, cx, cy, PX * 1.2);
    g.fill();
    g.fillStyle = '#1c1d23';
    g.beginPath();
    g.arc(cx, cy, PX * 0.16, 0, Math.PI * 2);
    g.fill();
    // Little gold compass stars in the corners behind him.
    g.fillStyle = 'rgba(242,184,36,0.9)';
    for (const [sx, sy] of [[1.1, 1.3], [7.7, 1.3], [1.1, 9.2], [7.7, 9.2]]) {
      compassPath(g, sx * PX, sy * PX, PX * 0.5);
      g.fill();
    }
    // A violet walkway line across, behind him.
    g.fillStyle = 'rgba(160,140,255,0.6)';
    g.fillRect(0, PX * 2.5, W, 6);
    // "VOYAGER" across the bow, upside down on the canvas so it reads right from behind him.
    g.save();
    g.translate(cx, H - PX * 1.25);
    g.rotate(Math.PI);
    g.font = `bold ${PX * 0.95}px sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#f2b824';
    g.strokeStyle = '#1c1d23';
    g.lineWidth = 5;
    g.strokeText('VOYAGER', 0, 0);
    g.fillText('VOYAGER', 0, 0);
    g.restore();
    // The edge: gold, with a black stripe inside it.
    g.save();
    g.beginPath();
    g.rect(0, 0, W, H);
    g.rect(12, 12, W - 24, H - 24);
    g.clip('evenodd');
    g.fillStyle = '#f2b824';
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#1c1d23';
    g.fillRect(5, 5, W - 10, 3);
    g.fillRect(5, H - 8, W - 10, 3);
    g.fillRect(5, 5, 3, H - 10);
    g.fillRect(W - 8, 5, 3, H - 10);
    g.restore();
  }));
}

/**
 * A solar sail panel: mirror-gold film in a grid of panels (some silver),
 * thin dark seams, diagonal ripstop threads, a gold hem. u across, v up.
 */
function sailTexture() {
  return ct('clipperSail', () => canvasTex(128, 256, (g) => {
    const rnd = seeded(71);
    const grad = g.createLinearGradient(0, 0, 128, 256);
    grad.addColorStop(0, '#fffbe6');
    grad.addColorStop(0.35, '#ffe08a');
    grad.addColorStop(0.7, '#f5c84e');
    grad.addColorStop(1, '#fff0b8');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 256);
    // Panels: a few lighter or silvery ones scattered in.
    for (let y = 0; y < 256; y += 32) {
      for (let x = 0; x < 128; x += 32) {
        const r = rnd();
        g.fillStyle = r < 0.25 ? 'rgba(235,242,255,0.7)' : r < 0.55 ? 'rgba(255,252,230,0.3)' : 'rgba(150,90,0,0.1)';
        g.fillRect(x, y, 32, 32);
      }
    }
    g.strokeStyle = 'rgba(255,255,255,0.18)';
    g.lineWidth = 1;
    for (let k = -256; k < 256; k += 22) {
      g.beginPath();
      g.moveTo(k, 256);
      g.lineTo(k + 256, 0);
      g.stroke();
    }
    g.fillStyle = 'rgba(90,55,0,0.45)';
    for (let y = 0; y < 256; y += 32) g.fillRect(0, y, 128, 2);
    for (let x = 0; x < 128; x += 32) g.fillRect(x, 0, 2, 256);
    // The hem.
    g.fillStyle = '#a8740d';
    g.fillRect(0, 0, 128, 5);
    g.fillRect(0, 251, 128, 5);
    g.fillRect(123, 0, 5, 256);
  }));
}

/** A made-up sky for the mirror surfaces to reflect: dark space, a bright band of the galaxy, a warm sun. */
function envTexture() {
  return ct('clipperEnv', () => {
    const t = canvasTex(256, 128, (g) => {
      const grad = g.createLinearGradient(0, 0, 0, 128);
      grad.addColorStop(0, '#5a5e70');
      grad.addColorStop(0.35, '#b8bccc');
      grad.addColorStop(0.5, '#ffffff');
      grad.addColorStop(0.62, '#a8aab8');
      grad.addColorStop(1, '#3a3c48');
      g.fillStyle = grad;
      g.fillRect(0, 0, 256, 128);
      const sun = g.createRadialGradient(70, 40, 2, 70, 40, 30);
      sun.addColorStop(0, 'rgba(255,255,240,1)');
      sun.addColorStop(1, 'rgba(255,220,150,0)');
      g.fillStyle = sun;
      g.fillRect(0, 0, 256, 128);
      const rnd = seeded(3);
      g.fillStyle = '#ffffff';
      for (let i = 0; i < 80; i++) g.fillRect(rnd() * 256, rnd() * 128, 1, 1);
    });
    t.mapping = THREE.EquirectangularReflectionMapping;
    return t;
  });
}

/** The glint that sweeps across the sails: a soft bright diagonal band on nothing. */
function glintTexture() {
  return ct('clipperGlint', () => {
    const t = canvasTex(256, 32, (g) => {
      const grad = g.createLinearGradient(0, 0, 256, 0);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(0.42, 'rgba(255,255,255,0)');
      grad.addColorStop(0.48, 'rgba(255,250,220,0.55)');
      grad.addColorStop(0.5, 'rgba(255,255,255,1)');
      grad.addColorStop(0.52, 'rgba(255,250,220,0.55)');
      grad.addColorStop(0.58, 'rgba(255,255,255,0)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grad;
      g.fillRect(0, 0, 256, 32);
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  });
}

/** An ion thruster's grid: hundreds of little holes, glowing. */
function gridTexture() {
  return ct('clipperGrid', () => canvasTex(128, 128, (g) => {
    const rg = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    rg.addColorStop(0, '#ffffff');
    rg.addColorStop(0.5, '#c6bbff');
    rg.addColorStop(1, '#5a4cc8');
    g.fillStyle = rg;
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = 'rgba(20,16,50,0.75)';
    for (let y = 4; y < 128; y += 7) {
      for (let x = (y % 14 ? 7 : 3.5); x < 128; x += 7) {
        g.beginPath();
        g.arc(x, y, 1.6, 0, Math.PI * 2);
        g.fill();
      }
    }
  }));
}

/** For the beams and trails: bright at the bottom (the source), fading to nothing at the top. */
function beamTexture() {
  return ct('clipperBeam', () => canvasTex(16, 128, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 128);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.25)');
    grad.addColorStop(0.85, 'rgba(255,255,255,0.75)');
    grad.addColorStop(1, 'rgba(255,255,255,1)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 16, 128);
  }));
}

/** A frosty trail: streaks of ice running along it, fading out at the far end. Wraps along its length. */
function frostTexture() {
  return ct('clipperFrost', () => {
    const t = canvasTex(64, 256, (g) => {
      const rnd = seeded(5);
      g.fillStyle = 'rgba(0,0,0,0)';
      g.fillRect(0, 0, 64, 256);
      for (let i = 0; i < 70; i++) {
        const x = rnd() * 64;
        const y = rnd() * 256;
        const l = 10 + rnd() * 40;
        const grad = g.createLinearGradient(0, y, 0, y + l);
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(1, `rgba(255,255,255,${0.4 + rnd() * 0.6})`);
        g.fillStyle = grad;
        g.fillRect(x, y, 1 + rnd() * 2, l);
      }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
  });
}

// ---- Materials ----------------------------------------------------------------------

function makeMats() {
  const d = <M extends THREE.Material>(m: M) => {
    m.userData.disposable = true;
    return m;
  };
  // The glint is a texture of its own per ship (its offset moves).
  const glint = glintTexture().clone();
  glint.needsUpdate = true;
  return {
    hull: d(new THREE.MeshPhysicalMaterial({ color: 0xffffff, vertexColors: true, metalness: 0.35, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12, flatShading: true })),
    white: d(new THREE.MeshPhysicalMaterial({ color: WHITE, map: plateTexture(), metalness: 0.2, roughness: 0.32, clearcoat: 0.8, clearcoatRoughness: 0.15 })),
    foil: d(new THREE.MeshStandardMaterial({ color: 0xffffff, map: foilTexture('clipperFoilBlack', '#1b1c21', '90,92,108', '0,0,0'), metalness: 0.45, roughness: 0.5 })),
    gold: d(new THREE.MeshStandardMaterial({ color: 0xffffff, map: foilTexture('clipperFoilGold', '#e4ad3a', '255,240,170', '120,76,20'), metalness: 0.8, roughness: 0.3, envMap: envTexture(), envMapIntensity: 0.9, emissive: 0x4a3000, emissiveIntensity: 0.6 })),
    brass: d(new THREE.MeshPhysicalMaterial({ color: GOLD, metalness: 0.9, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.1, envMap: envTexture(), envMapIntensity: 1.1, emissive: 0x2a1a00 })),
    dark: d(new THREE.MeshStandardMaterial({ color: 0x15161b, metalness: 0.6, roughness: 0.45 })),
    gun: d(new THREE.MeshStandardMaterial({ color: 0x2c2f38, metalness: 0.7, roughness: 0.38 })),
    steel: d(new THREE.MeshStandardMaterial({ color: 0xc3c8d2, metalness: 0.85, roughness: 0.28 })),
    dish: d(new THREE.MeshStandardMaterial({ color: 0xffffff, map: dishTexture(), metalness: 0.15, roughness: 0.4, side: THREE.DoubleSide })),
    record: d(new THREE.MeshStandardMaterial({ color: 0xffffff, map: recordTexture(), metalness: 0.8, roughness: 0.3, emissive: 0x6a4500, emissiveIntensity: 0.6 })),
    deck: d(new THREE.MeshStandardMaterial({ map: deckTexture(), color: 0xe4e4e2, metalness: 0.25, roughness: 0.55 })),
    deckSide: d(new THREE.MeshStandardMaterial({ color: 0x2a2c34, metalness: 0.6, roughness: 0.4 })),
    sail: d(new THREE.MeshPhysicalMaterial({
      color: 0xffffff, map: sailTexture(), metalness: 0.9, roughness: 0.14, clearcoat: 1, clearcoatRoughness: 0.05, envMap: envTexture(), envMapIntensity: 1.3,
      iridescence: 0.3, iridescenceIOR: 1.4, emissive: 0xffc850, emissiveMap: sailTexture(), emissiveIntensity: 0.3, side: THREE.DoubleSide,
    })),
    glint: d(new THREE.MeshBasicMaterial({
      map: glint, color: new THREE.Color(0xfff0c0).multiplyScalar(1.6), transparent: true, opacity: 0.85,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    })),
    glintTex: glint,
    edge: glow(GOLD, 2.4),
    violet: glow(0xa89bff, 2.4),
    ion: glow(0x8a7dff, 2.6),
    grid: d(new THREE.MeshBasicMaterial({ map: gridTexture(), color: new THREE.Color(0xb8a8ff).multiplyScalar(2.2), toneMapped: false })),
    ice: glow(0x8fe4ff, 2.6),
    iceCore: glow(0xe8fbff, 3.0),
    red: glow(0xff4a3a, 2.6),
    green: glow(0x5dff9a, 2.4),
  };
}
type Mats = ReturnType<typeof makeMats>;

/** A sail panel whose vertices ripple: its geometry, each vertex's (u, v), and the panel's shape. */
interface Sail {
  geo: THREE.BufferGeometry;
  uv: Float32Array;
  wb: number;
  wt: number;
  h: number;
  belly: number;
  phase: number;
}

/** Things that move, collected while building. */
interface Anim {
  spin: { o: THREE.Object3D; speed: number; axis: 'x' | 'y' | 'z' }[];
  blink: { m: THREE.Object3D; phase: number }[];
  pulse: { o: THREE.Object3D; base: number; speed: number; phase: number; amt: number }[];
  chase: THREE.Object3D[][];
  sails: Sail[];
  scroll: { t: THREE.Texture; speed: number }[];
  track: THREE.Object3D[];
  tilt: THREE.Object3D[];
  frost: { o: THREE.Object3D; z0: number; z1: number; phase: number; r: number; y: number; a: number }[];
  beams: THREE.Material[];
}
const newAnim = (): Anim => ({ spin: [], blink: [], pulse: [], chase: [], sails: [], scroll: [], track: [], tilt: [], frost: [], beams: [] });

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

/** A round rod stretched between two points. */
function rod(parent: THREE.Object3D, mat: THREE.Material, a: THREE.Vector3, b: THREE.Vector3, r: number, shadow = false) {
  const len = a.distanceTo(b);
  const m = mesh(parent, cylGeo(r, r, 1, 8), mat, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, { shadow });
  m.scale.y = len;
  m.quaternion.setFromUnitVectors(v3(0, 1, 0), b.clone().sub(a).normalize());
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

/** A flat side-on shape (z, y in the plane), `t` thick across x, centred on x = 0. */
function blade(key: string, pts: [number, number][], t: number, bevel = 0.06) {
  return cg(key, () => {
    const s = new THREE.Shape();
    pts.forEach(([z, y], i) => (i ? s.lineTo(z, y) : s.moveTo(z, y)));
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1 });
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.25, uv.getY(i) * 0.25);
    geo.translate(0, 0, -t / 2);
    geo.rotateY(-Math.PI / 2);
    return geo;
  });
}

// ---- The hull -----------------------------------------------------------------------

/** One ring of the clipper's cross-section: a flat deck, a gold-trimmed shoulder, round sides tucking into a V keel. */
function ringPts(hw: number, yt: number, yb: number): [number, number][] {
  const h = yt - yb;
  const half: [number, number][] = [[hw * 0.92, yt], [hw, yt - h * 0.14], [hw * 0.93, yt - h * 0.45], [hw * 0.62, yb + h * 0.16], [hw * 0.14, yb]];
  return [...half, ...half.slice().reverse().map(([x, y]) => [-x, y] as [number, number])];
}

/**
 * A long body lofted through cross-sections [z, half-width, top, bottom],
 * flat-shaded, coloured per band: white on top, a gold shoulder stripe, black foil sides, a dark keel.
 */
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
        if (back) tri(ctr, a, b, 0x1b1c22);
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
const HULL_COLS = [GOLD, FOIL, 0x25262e, 0x15161b, 0x101115, 0x15161b, 0x25262e, FOIL, GOLD, WHITE];

/** The hull's sections: wide under the deck, then a long fine clipper bow, rising at the stem. */
const HULL_SECS: [number, number, number, number][] = [
  [STERN, 3.4, -0.35, -2.3],
  [-15.6, 4.3, -0.15, -2.8],
  [-12, 4.75, -0.1, -3.0],
  [4, 4.75, -0.1, -3.0],
  [10, 4.25, -0.12, -2.8],
  [15, 3.1, -0.1, -2.4],
  [20, 1.7, 0.05, -1.8],
  [BOW_Z, 0.22, 0.4, -0.9],
];

/** The hull's half-width and deck height at z (linear between sections). */
function hullAt(z: number): [number, number] {
  for (let i = 0; i + 1 < HULL_SECS.length; i++) {
    const [z0, w0, t0] = HULL_SECS[i];
    const [z1, w1, t1] = HULL_SECS[i + 1];
    if (z >= z0 && z <= z1) {
      const k = (z - z0) / (z1 - z0);
      return [w0 + (w1 - w0) * k, t0 + (t1 - t0) * k];
    }
  }
  return [0.3, 0];
}

/** Posts and two glowing bars along a straight line: the deck rail. White posts, gold caps. */
function rail(parent: THREE.Object3D, m: Mats, a: THREE.Vector3, b: THREE.Vector3, h = 1.0) {
  const len = a.distanceTo(b);
  const n = Math.max(1, Math.round(len / 2));
  for (let k = 0; k <= n; k++) {
    const p = a.clone().lerp(b, k / n);
    mesh(parent, cylGeo(0.1, 0.12, h, 8), m.white, p.x, p.y + h / 2, p.z);
    mesh(parent, boxGeo(0.34, 0.16, 0.34), m.dark, p.x, p.y + 0.08, p.z, { shadow: false });
    mesh(parent, sphereGeo(0.15, 8), m.brass, p.x, p.y + h + 0.04, p.z, { shadow: false });
  }
  bar(parent, m.violet, a.clone().setY(a.y + h * 0.42), b.clone().setY(b.y + h * 0.42), 0.06);
  rod(parent, m.brass, a.clone().setY(a.y + h), b.clone().setY(b.y + h), 0.065);
}

/** A side mast: a white tapering pole leaning out, black bands, a brass cap and a blinker on top. Local +Y is up the mast. */
function mastPole(parent: THREE.Object3D, m: Mats, anim: Anim, h: number, phase: number) {
  mesh(parent, cylGeo(0.13, 0.24, h, 12), m.white, 0, h / 2, 0);
  mesh(parent, cylGeo(0.42, 0.5, 0.7, 12), m.foil, 0, 0.35, 0);
  mesh(parent, cylGeo(0.52, 0.52, 0.12, 12), m.brass, 0, 0.72, 0, { shadow: false });
  for (const y of [h * 0.3, h * 0.55, h * 0.78]) {
    const r = 0.24 - (0.11 * y) / h;
    mesh(parent, cylGeo(r + 0.04, r + 0.04, 0.28, 12), m.foil, 0, y, 0, { shadow: false });
    mesh(parent, cylGeo(r + 0.05, r + 0.05, 0.06, 12), m.brass, 0, y + 0.17, 0, { shadow: false });
  }
  mesh(parent, cylGeo(0.12, 0.2, 0.5, 10), m.brass, 0, h + 0.2, 0);
  const tip = dynamic(mesh(parent, sphereGeo(0.17, 8), m.red, 0, h + 0.55, 0, { shadow: false }));
  anim.blink.push({ m: tip, phase });
}

/** A sponson on the hull side carrying a side mast: a white block with a black-foil face and a gold trim. */
function sponson(parent: THREE.Object3D, m: Mats, s: number) {
  mesh(parent, rboxGeo(3.0, 0.9, 3.4, 0.25), m.white, s * (MAST_X - 0.8), -0.55, MAST_Z);
  mesh(parent, rboxGeo(3.06, 0.4, 3.0, 0.12), m.foil, s * (MAST_X - 0.8), -0.95, MAST_Z, { shadow: false });
  mesh(parent, boxGeo(3.1, 0.08, 0.2), m.edge, s * (MAST_X - 0.8), -0.66, MAST_Z + 1.72, { shadow: false });
  bar(parent, m.white, v3(s * 4.5, -1.6, MAST_Z - 1.4), v3(s * (MAST_X - 0.2), -0.9, MAST_Z - 0.6), 0.5, 0.4, true);
}

/** Where a side mast stands and how it leans: its group (local +Y up the mast). */
function sideMast(parent: THREE.Object3D, s: number) {
  const g = new THREE.Group();
  g.position.set(s * MAST_X, -0.1, MAST_Z);
  g.rotation.z = -s * MAST_LEAN;
  parent.add(g);
  return g;
}

function hull(root: THREE.Object3D, m: Mats, anim: Anim) {
  mesh(root, loft('clipperHull', HULL_SECS, HULL_COLS), m.hull, 0, 0, 0);
  // The keel: a dark blade under the hull with violet lights, and a gold cutwater edge at the front.
  const keel: [number, number][] = [[-14, -2.6], [7, -2.8], [5, -4.3], [-8, -4.6], [-13, -3.8]];
  mesh(root, blade('clipperKeel', keel, 0.45), m.foil, 0, 0, 0);
  bar(root, m.brass, v3(0, -2.9, 7.1), v3(0, -4.35, 5.0), 0.55, 0.2);
  for (let i = 0; i < 5; i++) {
    const z = -9 + i * 3.2;
    for (const s of [-1, 1]) mesh(root, boxGeo(0.06, 0.16, 1.2), m.ion, s * 0.29, -4.0 + i * 0.02, z, { shadow: false });
  }
  // The deck plate he stands on, with gold lights round its edge.
  const W = DECK_HW * 2;
  const D = DECK_FRONT - DECK_BACK;
  const zc = (DECK_BACK + DECK_FRONT) / 2;
  mesh(root, cg('clipperDeckTop', () => new THREE.PlaneGeometry(W, D).rotateX(-Math.PI / 2)), m.deck, 0, 0, zc, { shadow: false }).receiveShadow = true;
  mesh(root, boxGeo(W + 0.2, 0.3, D + 0.2), m.deckSide, 0, -0.16, zc, { shadow: false });
  for (let z = DECK_BACK + 1; z < DECK_FRONT; z += 2) {
    for (const x of [-DECK_HW - 0.1, DECK_HW + 0.1]) mesh(root, boxGeo(0.12, 0.12, 0.5), m.edge, x, -0.12, z, { shadow: false });
  }
  // Portholes along the black sides, gold rims, softly lit.
  for (const s of [-1, 1]) {
    for (let k = 0; k < 7; k++) {
      const z = -12 + k * 3.2;
      const [hw] = hullAt(z);
      mesh(root, torusGeo(0.3, 0.07, 14), m.brass, s * (hw + 0.02), -1.15, z, { ry: Math.PI / 2, shadow: false });
      mesh(root, cylGeo(0.26, 0.26, 0.06, 12), m.violet, s * (hw - 0.01), -1.15, z, { rz: Math.PI / 2, shadow: false });
    }
    // A gold sheer line from the deck to the stem.
    const pts = [10, 15, 20, BOW_Z - 0.4].map((z) => {
      const [hw, yt] = hullAt(z);
      return v3(s * (hw * 0.97 + 0.03), yt - 0.3, z);
    });
    for (let k = 0; k + 1 < pts.length; k++) bar(root, m.edge, pts[k], pts[k + 1], 0.08, 0.1);
    sponson(root, m, s);
  }
  // White planking on the foredeck, a dark walkway down the middle, lights in the bow.
  mesh(root, slab('clipperForedeck', [[-3.9, DECK_FRONT], [3.9, DECK_FRONT], [2.6, 15], [1.1, 20], [-1.1, 20], [-2.6, 15]], 0.12, 0.04), m.white, 0, 0.02, 0);
  for (let i = 0; i < 4; i++) {
    const z = DECK_FRONT + 1.2 + i * 2.6;
    const [hw, yt] = hullAt(z);
    mesh(root, boxGeo(0.6, 0.06, 0.6), m.edge, 0, Math.max(yt, -0.1) + 0.06, z, { shadow: false });
    for (const s of [-1, 1]) mesh(root, boxGeo(0.25, 0.06, 0.9), m.violet, s * (hw - 0.9), Math.max(yt, -0.1) + 0.06, z, { shadow: false });
  }
  // The bowsprit: a slim white spar off the stem with brass bands and a light at its tip.
  const sprA = v3(0, 0.45, BOW_Z - 1.5);
  const sprB = v3(0, 1.15, BOW_Z + 6);
  rod(root, m.white, sprA, sprB, 0.17, true);
  for (const k of [0.25, 0.55, 0.85]) mesh(root, cylGeo(0.22, 0.22, 0.14, 10), m.brass, 0, sprA.y + (sprB.y - sprA.y) * k, sprA.z + (sprB.z - sprA.z) * k, { rx: Math.PI / 2 - 0.09, shadow: false });
  const sprTip = dynamic(mesh(root, sphereGeo(0.2, 10), m.iceCore, 0, sprB.y, sprB.z + 0.1, { shadow: false }));
  anim.blink.push({ m: sprTip, phase: 0.6 });
  // Rails down both sides, and short ones across the bow (a gap to shoot through).
  for (const s of [-1, 1]) {
    rail(root, m, v3(s * (DECK_HW - 0.25), 0, DECK_BACK + 0.6), v3(s * (DECK_HW - 0.25), 0, DECK_FRONT - 0.3));
    rail(root, m, v3(s * (DECK_HW - 0.25), 0, DECK_FRONT - 0.3), v3(s * 1.6, 0, DECK_FRONT - 0.3), 0.55);
  }
  // Runway lights in the lane, running forward one after another.
  for (const s of [-1, 1]) {
    const row: THREE.Object3D[] = [];
    for (let z = 2.4; z < DECK_FRONT - 0.6; z += 1.25) row.push(dynamic(mesh(root, boxGeo(0.28, 0.06, 0.28), m.violet, s * 1.55, 0.03, z, { shadow: false })));
    anim.chase.push(row);
  }
  // The spine behind him: a low white deckhouse with a black-foil roof and a gold band.
  mesh(root, rboxGeo(3.4, 1.1, 4.6, 0.4), m.white, 0, 0.35, DECK_BACK - 1.0);
  mesh(root, boxGeo(3.5, 0.14, 4.3), m.brass, 0, 0.62, DECK_BACK - 1.0, { shadow: false });
  mesh(root, rboxGeo(2.6, 0.6, 3.8, 0.25), m.foil, 0, 1.0, DECK_BACK - 1.2);
  for (const s of [-1, 1]) mesh(root, boxGeo(0.3, 0.12, 2.6), m.violet, s * 0.85, 1.33, DECK_BACK - 1.2, { shadow: false });
  // Bare masts: one on each side, one at the stern.
  for (const s of [-1, 1]) mastPole(sideMast(root, s), m, anim, MAST_H, s * 2);
  const aft = new THREE.Group();
  aft.position.set(0, -0.15, AFT_MAST_Z);
  aft.rotation.x = -0.16;
  root.add(aft);
  mastPole(aft, m, anim, AFT_MAST_H, 1);
  mesh(root, rboxGeo(1.6, 0.6, 1.6, 0.2), m.foil, 0, 0.0, AFT_MAST_Z);
}

// ---- Solar sails --------------------------------------------------------------------

/** One rippling sail panel: a trapezoid wb wide at the bottom, wt at the top, h tall, bellying out along +Z. */
function sailPanel(parent: THREE.Object3D, m: Mats, anim: Anim, wb: number, wt: number, h: number, belly: number, phase: number) {
  const NU = 10;
  const NV = 14;
  const geo = new THREE.PlaneGeometry(1, 1, NU, NV);
  const uvs = geo.attributes.uv.array as Float32Array;
  const sail: Sail = { geo, uv: new Float32Array(uvs), wb, wt, h, belly, phase };
  shapeSail(sail, 0);
  const s = dynamic(new THREE.Mesh(geo, m.sail));
  s.castShadow = true;
  parent.add(s);
  const g = new THREE.Mesh(geo, m.glint);
  g.renderOrder = 2;
  s.add(g);
  anim.sails.push(sail);
  return s;
}

/** Lay out a sail's vertices at time t: the trapezoid, its belly, and a slow travelling ripple. */
function shapeSail(sl: Sail, t: number) {
  const pos = sl.geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const u = sl.uv[i * 2];
    const v = sl.uv[i * 2 + 1];
    const w = sl.wb + (sl.wt - sl.wb) * v;
    const x = u * w;
    const y = v * sl.h;
    const edge = Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, v * 1.1 + 0.05));
    const ripple = Math.sin(u * 7 - t * 1.7 + sl.phase + v * 2.5) * 0.12 + Math.sin(v * 5 + t * 1.1 + sl.phase) * 0.07;
    pos.setXYZ(i, x, y, sl.belly * edge * (1 + Math.sin(t * 0.7 + sl.phase) * 0.12) + ripple * u);
  }
  pos.needsUpdate = true;
  sl.geo.computeVertexNormals();
  sl.geo.computeBoundingSphere();
}

/** A yard: a brass spar across the top or bottom of a sail, a glowing tip at the end. */
function yard(parent: THREE.Object3D, m: Mats, len: number, y: number) {
  rod(parent, m.brass, v3(-0.1, y, 0), v3(len + 0.2, y, 0), 0.08);
  mesh(parent, sphereGeo(0.12, 8), m.edge, len + 0.25, y, 0, { shadow: false });
}

/**
 * The sails on a side mast: three panels stacked up it, from the mast outwards
 * and raked back, so they open like a fan beside him and never in front.
 */
function sideSails(mast: THREE.Object3D, m: Mats, anim: Anim, s: number) {
  const g = new THREE.Group();
  // Local +X runs out from the mast and back; the belly faces forward.
  g.rotation.y = s > 0 ? 0.62 : Math.PI - 0.62;
  mast.add(g);
  const panels: [number, number, number, number][] = [
    // [bottom y, height, bottom width, top width]
    [1.2, 3.7, 7.2, 6.8],
    [5.2, 3.5, 6.6, 5.6],
    [9.0, 3.2, 5.4, 3.8],
  ];
  panels.forEach(([y0, h, wb, wt], k) => {
    const p = sailPanel(g, m, anim, wb, wt, h, s * 0.45, k * 1.3 + s);
    p.position.y = y0;
    yard(g, m, wb, y0 - 0.05);
    if (k === panels.length - 1) yard(g, m, wt, y0 + h + 0.05);
  });
  // A glint of light at the masthead.
  const star = glowSprite(0xffe7a0, 1.8, 1.4);
  star.position.set(0, MAST_H + 0.55, 0);
  mast.add(star);
  anim.pulse.push({ o: star, base: 1.8, speed: 2.2, phase: s, amt: 0.3 });
}

/** The stern mast's spanker: one tall fore-and-aft sail running back from the mast. */
function aftSail(mast: THREE.Object3D, m: Mats, anim: Anim) {
  const g = new THREE.Group();
  g.rotation.y = Math.PI / 2;
  mast.add(g);
  const panels: [number, number, number, number][] = [
    [1.6, 3.8, 5.6, 5.0],
    [5.7, 3.4, 4.8, 3.8],
    [9.3, 2.6, 3.6, 2.0],
  ];
  panels.forEach(([y0, h, wb, wt], k) => {
    const p = sailPanel(g, m, anim, wb, wt, h, 0.35, k * 1.1 + 4);
    p.position.y = y0;
    // Its outer edge drapes back towards the stern.
    yard(g, m, wb, y0 - 0.05);
    if (k === panels.length - 1) yard(g, m, wt, y0 + h + 0.05);
  });
  const star = glowSprite(0xffe7a0, 1.8, 1.4);
  star.position.set(0, AFT_MAST_H + 0.55, 0);
  mast.add(star);
  anim.pulse.push({ o: star, base: 1.8, speed: 2.2, phase: 3, amt: 0.3 });
}

/** Part 1: the sails on all three masts, and gold rigging down to the hull. */
function sails(root: THREE.Object3D, m: Mats, anim: Anim) {
  for (const s of [-1, 1]) {
    const mast = sideMast(root, s);
    sideSails(mast, m, anim, s);
    // Rigging: from the masthead out and down to the hull, fore and aft (outside the deck).
    root.updateMatrixWorld(true);
    const head = root.worldToLocal(mast.localToWorld(v3(0, MAST_H - 0.3, 0)));
    rod(root, m.brass, head, v3(s * 4.8, -0.3, MAST_Z - 9), 0.04);
  }
  const aft = new THREE.Group();
  aft.position.set(0, -0.15, AFT_MAST_Z);
  aft.rotation.x = -0.16;
  root.add(aft);
  aftSail(aft, m, anim);
}

// ---- Ion engines --------------------------------------------------------------------

/** A thin steady ion beam: two nested open cones, violet outside, white-blue inside. Points down -Z from z = 0. */
function ionBeam(parent: THREE.Object3D, anim: Anim, r: number, len: number) {
  const g = dynamic(new THREE.Group());
  parent.add(g);
  const pm = (color: number, boost: number, opacity: number) => {
    const mat = new THREE.MeshBasicMaterial({
      map: beamTexture(), color: new THREE.Color(color).multiplyScalar(boost), transparent: true, opacity,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    });
    mat.userData.disposable = true;
    mat.userData.base = opacity;
    anim.beams.push(mat);
    return mat;
  };
  const cone = (r0: number, r1: number, l: number) => cg(`clipperBeam${r0},${r1},${l}`, () => new THREE.CylinderGeometry(r1, r0, l, 18, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -l / 2));
  for (const [r0, r1, l, c, b, o] of [
    [r * 0.85, r * 0.55, len, 0x6a5cff, 1.2, 0.35],
    [r * 0.45, r * 0.15, len * 0.85, 0xbfd4ff, 1.3, 0.6],
  ] as [number, number, number, number, number, number][]) {
    const f = new THREE.Mesh(cone(r0, r1, l), pm(c, b, o));
    f.renderOrder = 2;
    g.add(f);
  }
  const halo = glowSprite(0x8a7dff, r * 4.2, 1.1);
  halo.position.z = -0.25;
  g.add(halo);
  anim.pulse.push({ o: halo, base: r * 4.2, speed: 1.6, phase: r * 3, amt: 0.08 });
  return g;
}

/** One ion thruster: a gold-foil drum, a white lip, the glowing grid at the back, and its beam. Grid at z = 0, pointing -Z. */
function thruster(parent: THREE.Object3D, m: Mats, anim: Anim, x: number, y: number, z: number, r: number, beamLen: number) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  mesh(g, cylGeo(r * 1.0, r * 0.9, 1.6, 22), m.gold, 0, 0, 0.8, { rx: Math.PI / 2 });
  mesh(g, cylGeo(r * 1.12, r * 1.12, 0.3, 22), m.white, 0, 0, 0.05, { rx: Math.PI / 2 });
  mesh(g, cylGeo(r * 1.04, r * 1.04, 0.12, 22), m.foil, 0, 0, 1.0, { rx: Math.PI / 2, shadow: false });
  mesh(g, torusGeo(r * 1.02, 0.06, 24), m.ion, 0, 0, -0.12, { shadow: false });
  mesh(g, cylGeo(r * 0.92, r * 0.92, 0.06, 22), m.grid, 0, 0, -0.08, { rx: -Math.PI / 2, shadow: false });
  const b = ionBeam(g, anim, r, beamLen);
  b.position.z = -0.12;
  return g;
}

/** The engine bus: Voyager's ten-sided body, black blankets and gold bands, five thrusters behind. Its front at z = 0, back at -2.6. */
function ionCluster(parent: THREE.Object3D, m: Mats, anim: Anim, x: number, y: number, z: number, beamK = 1) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  const R = 3.0;
  mesh(g, cylGeo(R, R, 2.6, 10), m.foil, 0, 0, -1.3, { rx: Math.PI / 2, ry: Math.PI / 10 });
  for (const zz of [-0.15, -2.45]) mesh(g, cylGeo(R + 0.05, R + 0.05, 0.3, 10), m.gold, 0, 0, zz, { rx: Math.PI / 2, ry: Math.PI / 10, shadow: false });
  // Gold foil panels on the sides, like the real bus's bays.
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2;
    const rr = R * Math.cos(Math.PI / 10) + 0.02;
    if (k % 2) mesh(g, boxGeo(1.4, 0.05, 1.6), m.gold, Math.cos(a) * rr, Math.sin(a) * rr, -1.3, { rz: a + Math.PI / 2, shadow: false });
    else mesh(g, boxGeo(1.0, 0.05, 1.5), m.dark, Math.cos(a) * rr, Math.sin(a) * rr, -1.3, { rz: a + Math.PI / 2, shadow: false });
  }
  mesh(g, cylGeo(R - 0.2, R - 0.2, 0.1, 10), m.gun, 0, 0, -2.62, { rx: Math.PI / 2, ry: Math.PI / 10, shadow: false });
  // The front: a white face, a dark hub with a violet ring (hidden in the hull on the ship, seen on the stand).
  mesh(g, cylGeo(R - 0.25, R - 0.25, 0.1, 10), m.white, 0, 0, 0.02, { rx: Math.PI / 2, ry: Math.PI / 10, shadow: false });
  mesh(g, cylGeo(1.1, 1.3, 0.3, 20), m.foil, 0, 0, 0.15, { rx: Math.PI / 2, shadow: false });
  mesh(g, torusGeo(1.2, 0.06, 24), m.violet, 0, 0, 0.12, { shadow: false });
  // The thrusters: a big one in the middle, four round it.
  thruster(g, m, anim, 0, 0, -2.7, 1.0, 16 * beamK);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    thruster(g, m, anim, Math.cos(a) * 1.95, Math.sin(a) * 1.65, -2.7, 0.62, 12 * beamK);
  }
  const halo = glowSprite(0x7a6cff, 7.5, 0.55);
  halo.position.z = -3.2;
  g.add(halo);
  anim.pulse.push({ o: halo, base: 7.5, speed: 1.1, phase: 0, amt: 0.06 });
  return g;
}

/** Part 2: the engine bus at the stern, braced to the hull. */
function engines(root: THREE.Object3D, m: Mats, anim: Anim) {
  const y = -1.5;
  ionCluster(root, m, anim, 0, y, STERN + 0.2);
  for (const s of [-1, 1]) {
    bar(root, m.white, v3(s * 2.6, -0.4, STERN + 1.5), v3(s * 2.2, y + 1.6, STERN - 1.6), 0.4, 0.3, true);
    bar(root, m.white, v3(s * 2.6, -2.3, STERN + 1.5), v3(s * 2.2, y - 1.6, STERN - 1.6), 0.4, 0.3, true);
  }
}

// ---- Big dish -----------------------------------------------------------------------

/**
 * Voyager's high-gain dish on a pedestal: the dish turns slowly and nods (it
 * tracks home), the feed horn on its struts, and the Golden Record on the
 * pedestal's front as a badge. Pedestal base at y = 0.
 */
function bigDish(parent: THREE.Object3D, m: Mats, anim: Anim, x: number, y: number, z: number) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  parent.add(g);
  // The pedestal: a ten-sided black-foil drum with gold bands.
  mesh(g, cylGeo(1.15, 1.35, 1.6, 10), m.foil, 0, 0.8, 0, { ry: Math.PI / 10 });
  for (const yy of [0.12, 1.5]) mesh(g, cylGeo(1.2 + (yy < 1 ? 0.15 : 0), 1.25 + (yy < 1 ? 0.15 : 0), 0.18, 10), m.gold, 0, yy, 0, { ry: Math.PI / 10, shadow: false });
  // The Golden Record on its front face, in a gold-rimmed mount.
  mesh(g, cylGeo(0.62, 0.62, 0.08, 24), m.brass, 0, 0.82, 1.22, { rx: Math.PI / 2 - 0.12, shadow: false });
  mesh(g, cylGeo(0.56, 0.56, 0.1, 24), m.record, 0, 0.82, 1.25, { rx: Math.PI / 2 - 0.12, ry: Math.PI, shadow: false });
  mesh(g, cylGeo(0.5, 0.75, 0.4, 14), m.white, 0, 1.8, 0);
  // Everything above turns.
  const turn = dynamic(new THREE.Group());
  turn.position.y = 2.0;
  g.add(turn);
  anim.track.push(turn);
  mesh(turn, rboxGeo(1.0, 0.7, 1.0, 0.15), m.gun, 0, 0.35, 0);
  for (const s of [-1, 1]) mesh(turn, rboxGeo(0.18, 1.2, 0.6, 0.06), m.white, s * 0.6, 0.75, 0);
  const tilt = new THREE.Group();
  tilt.position.y = 1.15;
  turn.add(tilt);
  anim.tilt.push(tilt);
  mesh(tilt, cylGeo(0.1, 0.1, 1.4, 10), m.steel, 0, 0, 0, { rz: Math.PI / 2, shadow: false });
  const dish = new THREE.Group();
  dish.position.set(0, 0.25, 0);
  tilt.add(dish);
  const R = 2.7;
  mesh(dish, cg('clipperDishBowl', () => new THREE.LatheGeometry(
    Array.from({ length: 11 }, (_, k) => new THREE.Vector2(Math.max(0.001, (k / 10) * R), ((k / 10) ** 2) * 0.75)), 40)), m.dish, 0, 0, 0);
  mesh(dish, torusGeo(R, 0.07, 40), m.brass, 0, 0.75, 0, { rx: Math.PI / 2, shadow: false });
  // The back: a black-foil hub and a ring of ribs.
  mesh(dish, cylGeo(0.75, 1.0, 0.35, 16), m.foil, 0, -0.08, 0);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    bar(dish, m.white, v3(Math.cos(a) * 0.9, -0.02, Math.sin(a) * 0.9), v3(Math.cos(a) * (R - 0.1), 0.66, Math.sin(a) * (R - 0.1)), 0.08, 0.12);
  }
  // The feed: three struts to the subreflector and a gold horn.
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + Math.PI / 6;
    rod(dish, m.steel, v3(Math.cos(a) * R * 0.75, 0.44, Math.sin(a) * R * 0.75), v3(0, 1.7, 0), 0.04);
  }
  mesh(dish, cylGeo(0.2, 0.32, 0.7, 12), m.gold, 0, 0.45, 0);
  mesh(dish, cylGeo(0.45, 0.3, 0.16, 16), m.white, 0, 1.75, 0);
  mesh(dish, sphereGeo(0.12, 8), m.violet, 0, 1.62, 0, { shadow: false });
  const beacon = glowSprite(0xb8a8ff, 1.3, 1.4);
  beacon.position.set(0, 1.6, 0);
  dish.add(beacon);
  anim.pulse.push({ o: beacon, base: 1.3, speed: 3, phase: 0, amt: 0.3 });
  return g;
}

// ---- Turrets ------------------------------------------------------------------------

/** A turret: a white base with a gold band, a black-foil head that turns (twin barrels along +Z), muzzle at the barrel tips. */
function turret(parent: THREE.Object3D, m: Mats, x: number, y: number, z: number, s = 1): Turret {
  const root = new THREE.Group();
  root.position.set(x, y, z);
  root.scale.setScalar(s);
  parent.add(root);
  mesh(root, cylGeo(0.95, 1.15, 0.45, 10), m.foil, 0, 0.22, 0, { ry: Math.PI / 10 });
  mesh(root, cylGeo(1.0, 1.0, 0.12, 10), m.gold, 0, 0.46, 0, { ry: Math.PI / 10, shadow: false });
  mesh(root, cylGeo(0.45, 0.6, 1.2, 12), m.white, 0, 1.05, 0);
  mesh(root, cylGeo(0.66, 0.66, 0.16, 14), m.brass, 0, 1.6, 0, { shadow: false });
  const head = dynamic(new THREE.Group());
  head.position.y = 2.05;
  root.add(head);
  mesh(head, rboxGeo(1.3, 0.8, 1.5, 0.3), m.foil, 0, 0, 0);
  mesh(head, rboxGeo(1.36, 0.18, 1.2, 0.06), m.gold, 0, 0.2, -0.1, { shadow: false });
  // A little white dish on its back, like VOYAGER's.
  mesh(head, cylGeo(0.42, 0.12, 0.18, 16), m.white, 0, 0.5, -0.35);
  mesh(head, sphereGeo(0.1, 8), m.violet, 0, 0.64, -0.35, { shadow: false });
  for (const bx of [-0.3, 0.3]) {
    mesh(head, cylGeo(0.09, 0.13, 2.0, 10), m.white, bx, 0.05, 1.25, { rx: Math.PI / 2 });
    mesh(head, cylGeo(0.18, 0.18, 0.5, 10), m.gold, bx, 0.05, 0.8, { rx: Math.PI / 2, shadow: false });
    for (const zz of [1.3, 1.6, 1.9]) mesh(head, cylGeo(0.15, 0.15, 0.08, 10), m.ion, bx, 0.05, zz, { rx: Math.PI / 2, shadow: false });
    mesh(head, sphereGeo(0.15, 10), m.ice, bx, 0.05, 2.26, { shadow: false });
  }
  mesh(head, boxGeo(0.4, 0.14, 0.05), m.ice, 0, 0.18, 0.76, { shadow: false });
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.05, 2.4);
  head.add(muzzle);
  return { root, head, muzzle };
}

// ---- Gold shields -------------------------------------------------------------------

/** A gold-foil armour plate on the hull's side at z (s = side), with a brass edge. */
function plate(parent: THREE.Object3D, m: Mats, s: number, z: number, len: number) {
  const [hw] = hullAt(z);
  const p = mesh(parent, rboxGeo(0.28, 1.5, len, 0.1), m.gold, s * (hw + 0.1), -1.3, z, { rz: s * 0.08 });
  mesh(parent, boxGeo(0.1, 0.1, len - 0.2), m.brass, s * (hw + 0.22), -0.55, z, { shadow: false });
  mesh(parent, boxGeo(0.06, 0.06, len - 0.4), m.edge, s * (hw + 0.24), -2.0, z, { shadow: false });
  return p;
}

/** The gold prow: a foil cap over the stem and a brass ram along the cutwater. */
function prow(parent: THREE.Object3D, m: Mats) {
  const secs: [number, number, number, number][] = [
    [16.5, 2.9, 0.02, -2.35],
    [20, 1.85, 0.18, -1.9],
    [BOW_Z + 0.25, 0.3, 0.55, -0.95],
  ];
  const geo = cg('clipperProw', () => {
    const g = loft('clipperProwLoft', secs, Array(10).fill(0xffffff)).clone();
    const pos = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getZ(i) * 0.3, pos.getY(i) * 0.3 + pos.getX(i) * 0.3);
    return g;
  });
  mesh(parent, geo, m.gold, 0, 0, 0);
  for (const s of [-1, 1]) {
    bar(parent, m.brass, v3(s * 2.95, 0.04, 16.5), v3(s * 0.3, 0.6, BOW_Z + 0.25), 0.12, 0.12);
    bar(parent, m.edge, v3(s * 2.7, -1.0, 16.6), v3(s * 0.3, -0.2, BOW_Z + 0.2), 0.08, 0.08);
  }
  bar(parent, m.brass, v3(0, -0.95, BOW_Z + 0.3), v3(0, -2.4, 17), 0.3, 0.3, true);
}

/** Part 4: armour down both sides, the gold prow, and a turret on each sponson. */
function shields(root: THREE.Object3D, m: Mats): Turret[] {
  for (const s of [-1, 1]) {
    for (let k = 0; k < 6; k++) plate(root, m, s, -12.2 + k * 3.6, 3.3);
  }
  prow(root, m);
  return [-1, 1].map((s) => {
    mesh(root, rboxGeo(2.1, 0.5, 2.2, 0.15), m.foil, s * (MAST_X - 0.3), -0.3, MAST_Z + 3.6);
    mesh(root, boxGeo(2.2, 0.08, 0.2), m.edge, s * (MAST_X - 0.3), -0.1, MAST_Z + 4.7, { shadow: false });
    bar(root, m.white, v3(s * 4.6, -1.2, MAST_Z + 3.6), v3(s * (MAST_X - 0.3), -0.55, MAST_Z + 3.6), 0.6, 0.4, true);
    return turret(root, m, s * (MAST_X - 0.3), -0.1, MAST_Z + 3.6, 0.78);
  });
}

// ---- Comet cannon -------------------------------------------------------------------

/**
 * The comet cannon: a long white barrel with black-foil bands, an icy core
 * glowing through slots along it, a frosty trail streaming back from the
 * muzzle where a little comet burns. Along +Z from z0 to z1 at height y.
 */
function cometCannon(parent: THREE.Object3D, m: Mats, anim: Anim, z0: number, z1: number, y: number) {
  const L = z1 - z0;
  // The breech: a gold-foil block with ice-blue vents.
  mesh(parent, rboxGeo(1.6, 1.2, 3.2, 0.3), m.gold, 0, y, z0 + 1.6);
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) mesh(parent, boxGeo(0.06, 0.6, 0.3), m.ice, s * 0.82, y, z0 + 0.7 + k * 0.8, { shadow: false });
  // The barrel, and the icy core running down it.
  mesh(parent, cylGeo(0.48, 0.48, L - 2.5, 20), m.white, 0, y, z0 + 2.5 + (L - 2.5) / 2, { rx: Math.PI / 2 });
  const slots = L - 6;
  for (let k = 0; k < 6; k++) {
    const zz = z0 + 4 + (k * slots) / 6;
    mesh(parent, cylGeo(0.55, 0.55, 0.6, 20), m.foil, 0, y, zz, { rx: Math.PI / 2, shadow: false });
    mesh(parent, cylGeo(0.58, 0.58, 0.08, 20), m.brass, 0, y, zz + 0.34, { rx: Math.PI / 2, shadow: false });
    const coil = dynamic(mesh(parent, torusGeo(0.5, 0.05, 20), m.ice, 0, y, zz + slots / 12 + 0.2, { shadow: false }));
    anim.pulse.push({ o: coil, base: 1, speed: 5, phase: -k * 0.9, amt: 0.15 });
  }
  // The muzzle: a flared white collar, a gold ring, and the comet.
  mesh(parent, cylGeo(0.85, 0.55, 1.4, 20), m.white, 0, y, z1 - 0.7, { rx: Math.PI / 2 });
  mesh(parent, cylGeo(0.9, 0.9, 0.2, 20), m.brass, 0, y, z1, { rx: Math.PI / 2, shadow: false });
  mesh(parent, cylGeo(0.62, 0.62, 0.06, 20), m.iceCore, 0, y, z1 + 0.06, { rx: Math.PI / 2, shadow: false });
  const comet = dynamic(mesh(parent, sphereGeo(0.42, 14), m.iceCore, 0, y, z1 + 0.6, { shadow: false }));
  anim.pulse.push({ o: comet, base: 1, speed: 6, phase: 0, amt: 0.12 });
  const glowA = glowSprite(0x9fe8ff, 3.0, 1.2);
  glowA.position.set(0, y, z1 + 0.6);
  parent.add(glowA);
  anim.pulse.push({ o: glowA, base: 3.0, speed: 4, phase: 0, amt: 0.15 });
  // The frosty trail: a faint streaming cone back along the barrel, and ice crystals drifting back.
  const tex = frostTexture().clone();
  tex.needsUpdate = true;
  tex.repeat.set(2, 1);
  anim.scroll.push({ t: tex, speed: -0.6 });
  const trailMat = new THREE.MeshBasicMaterial({
    map: tex, alphaMap: beamTexture(), color: new THREE.Color(0xbfefff).multiplyScalar(1.1), transparent: true, opacity: 0.3,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });
  trailMat.userData.disposable = true;
  const TL = Math.min(L * 0.9, 16);
  const trail = new THREE.Mesh(cg(`clipperTrail${TL}`, () => new THREE.CylinderGeometry(0.3, 0.95, TL, 20, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -TL / 2)), trailMat);
  trail.position.set(0, y, z1 + 0.6);
  trail.renderOrder = 2;
  parent.add(dynamic(trail));
  for (let k = 0; k < 14; k++) {
    const sp = glowSprite(k % 3 ? 0xd8f6ff : 0x8fe4ff, 0.5, 1.3);
    parent.add(sp);
    anim.frost.push({ o: sp, z0: z1 + 0.6, z1: z1 + 0.6 - TL, phase: k / 14, r: 0.3 + ((k * 7) % 5) * 0.2, y, a: k * 2.4 });
  }
}

/** Part 5: the comet cannon under the bow, and two turrets on the bow. */
function cannon(root: THREE.Object3D, m: Mats, anim: Anim): Turret[] {
  // Its cradle along the keel.
  mesh(root, rboxGeo(1.4, 0.8, 12, 0.2), m.foil, 0, -2.3, 12);
  for (let k = 0; k < 3; k++) bar(root, m.white, v3(0, -2.2, 8 + k * 4), v3(0, -2.95, 8.6 + k * 4), 0.5, 0.3, true);
  cometCannon(root, m, anim, 6, 30, -3.1);
  return [-1, 1].map((s) => {
    mesh(root, rboxGeo(1.7, 0.4, 1.8, 0.15), m.foil, s * 2.1, -0.05, 13.4);
    mesh(root, boxGeo(1.8, 0.06, 0.18), m.edge, s * 2.1, 0.12, 14.3, { shadow: false });
    return turret(root, m, s * 2.1, 0.12, 13.4, 0.66);
  });
}

// ---- The ship -----------------------------------------------------------------------

function animate(anim: Anim, m: Mats, dt: number, t: number) {
  for (const s of anim.spin) s.o.rotation[s.axis] += s.speed * dt;
  for (const b of anim.blink) b.m.visible = Math.sin(t * 3 + b.phase) > -0.3;
  for (const p of anim.pulse) p.o.scale.setScalar(p.base * (1 + Math.sin(t * p.speed + p.phase) * p.amt));
  for (const row of anim.chase) {
    const n = row.length;
    const head = (t * 6) % (n + 2);
    row.forEach((l, i) => (l.visible = head - i >= 0 && head - i < 2));
  }
  // The sails ripple slowly; a glint of sunlight sweeps across them now and then.
  for (const s of anim.sails) shapeSail(s, t);
  m.glintTex.offset.x = ((t * 0.18) % 1.6) - 0.3;
  m.glintTex.offset.y = t * 0.05;
  m.sail.emissiveIntensity = 0.28 + Math.sin(t * 0.9) * 0.06;
  for (const s of anim.scroll) s.t.offset.y = (s.t.offset.y + s.speed * dt) % 1;
  // The dish tracks home: a slow sweep and nod.
  for (const o of anim.track) o.rotation.y = Math.sin(t * 0.23) * 0.55;
  for (const o of anim.tilt) o.rotation.x = -0.75 + Math.sin(t * 0.31 + 1) * 0.18;
  // Ice crystals drift back along the comet's trail.
  for (const f of anim.frost) {
    const k = (t * 0.45 + f.phase) % 1;
    const a = f.a + t * 1.3;
    f.o.position.set(Math.cos(a) * f.r * (0.4 + k), f.y + Math.sin(a) * f.r * (0.4 + k), f.z0 + (f.z1 - f.z0) * k);
    f.o.scale.setScalar(0.55 * (1 - k * 0.7));
  }
  // The ion beams hum, steady, just breathing.
  const hum = 1 + Math.sin(t * 2.2) * 0.06;
  for (const b of anim.beams) (b as THREE.MeshBasicMaterial).opacity = (b.userData.base as number) * hum;
  m.edge.color.setRGB(1, 0.76, 0.18).multiplyScalar(2.1 + Math.sin(t * 2.0) * 0.4);
  m.ion.color.setRGB(0.54, 0.49, 1).multiplyScalar(2.4 + Math.sin(t * 2.8) * 0.4);
  m.ice.color.setRGB(0.46, 0.84, 1).multiplyScalar(1.7 + Math.sin(t * 5) * 0.4);
  m.iceCore.color.setRGB(0.9, 0.98, 1).multiplyScalar(2.8 + Math.sin(t * 3.4) * 0.5);
}

/** VOYAGER's star clipper. `parts`: how many of its parts he has built (0 to 5). */
export function build(parts: number): Dropship & { turrets: Turret[] } {
  const n = Math.max(0, Math.min(5, Math.floor(parts)));
  const root = new THREE.Group();
  // Everything rolls gently inside the root (the engine moves the root itself).
  const body = new THREE.Group();
  root.add(body);
  const m = makeMats();
  const anim = newAnim();
  const turrets: Turret[] = [];
  hull(body, m, anim);
  if (n >= 1) sails(body, m, anim);
  if (n >= 2) engines(body, m, anim);
  else {
    // No engines yet: a plain stern plate glowing a little.
    mesh(body, rboxGeo(5.6, 2.0, 0.5, 0.15), m.foil, 0, -1.3, STERN - 0.15);
    mesh(body, cylGeo(0.8, 0.8, 0.1, 18), m.ion, 0, -1.3, STERN - 0.45, { rx: Math.PI / 2, shadow: false });
  }
  if (n >= 3) bigDish(body, m, anim, 0, 1.3, DECK_BACK - 1.4);
  if (n >= 4) turrets.push(...shields(body, m));
  if (n >= 5) turrets.push(...cannon(body, m, anim));
  mergeStatic(body);
  return {
    root,
    turrets,
    update(dt: number, t: number) {
      animate(anim, m, dt, t);
      // A sailing ship's slow roll and pitch.
      body.rotation.z = Math.sin(t * 0.45) * 0.024 + Math.sin(t * 1.1) * 0.005;
      body.rotation.x = Math.sin(t * 0.36 + 1) * 0.008;
    },
  };
}

/** One part on its own, for the bay's turntable (0 solar sails … 4 comet cannon), about 6 units across on y = 0. */
export function partModel(part: number): THREE.Group {
  const p = Math.max(0, Math.min(4, Math.floor(part)));
  const m = makeMats();
  const anim = newAnim();
  const inner = new THREE.Group();
  if (p === 0) {
    // One side mast in full sail, on its sponson.
    const mast = new THREE.Group();
    mast.rotation.z = -MAST_LEAN * 0.5;
    inner.add(mast);
    mastPole(mast, m, anim, MAST_H, 0);
    sideSails(mast, m, anim, 1);
    mesh(inner, rboxGeo(2.6, 0.8, 3.4, 0.25), m.white, 0, -0.3, 0);
    mesh(inner, rboxGeo(2.66, 0.36, 3.0, 0.12), m.foil, 0, -0.62, 0, { shadow: false });
  } else if (p === 1) {
    ionCluster(inner, m, anim, 0, 0, 0, 0.35);
  } else if (p === 2) {
    bigDish(inner, m, anim, 0, 0, 0);
  } else if (p === 3) {
    for (let k = 0; k < 2; k++) mesh(inner, rboxGeo(0.28, 1.5, 3.3, 0.1), m.gold, -2.6, 0.75, -1.8 + k * 3.6);
    mesh(inner, boxGeo(0.1, 0.1, 6.9), m.brass, -2.48, 1.5, 0, { shadow: false });
    turret(inner, m, 0.8, 0.3, 0, 0.85);
    mesh(inner, rboxGeo(5.2, 0.3, 7.2, 0.12), m.white, -0.2, 0.15, 0);
    mesh(inner, boxGeo(5.3, 0.08, 0.3), m.edge, -0.2, 0.3, 3.5, { shadow: false });
  } else {
    cometCannon(inner, m, anim, -9, 8, 1.0);
    turret(inner, m, 2.4, 0, -5.5, 0.72);
    mesh(inner, rboxGeo(2.4, 0.5, 5, 0.15), m.foil, 0, 0.25, -5.6);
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
