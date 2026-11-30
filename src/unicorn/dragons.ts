/**
 * Her dragons. Like her unicorns, they come in a fixed order: her 1st dragon
 * is always Shadow (night-black with green eyes), her 2nd Midnight, and so
 * on, with the same colors on every device. So the save only needs to keep
 * how many she has tamed.
 */

export interface DragonLook {
  /** Index into DRAGON_BODIES (see three/dragon.ts). */
  body: number;
  /** Index into DRAGON_EYES. */
  eyes: number;
}

/** How many scale colors and eye colors there are to go around. */
export const DRAGON_BODY_COUNT = 6;
export const DRAGON_EYE_COUNT = 4;

export const DRAGON_NAMES = [
  'Shadow', 'Midnight', 'Stormy', 'Zoom', 'Ember', 'Snowy', 'Pepper', 'Thunder', 'Inky', 'Swoop',
  'Flicker', 'Moonwing', 'Dash', 'Smoky', 'Starwing', 'Zippy', 'Cinder', 'Blink', 'Glide', 'Nightlight',
  'Rumble', 'Whoosh', 'Sooty', 'Skydancer',
];

const NAME_SIZES = ['Little', 'Big', 'Super', 'Mighty', 'Speedy', 'Starry'];

/** The name of her nth dragon (0 = the first). */
export function dragonName(n: number): string {
  if (n < DRAGON_NAMES.length) return DRAGON_NAMES[n];
  // After the first two dozen: "Little Shadow", "Little Midnight", … then "Big Shadow", …
  const k = n - DRAGON_NAMES.length;
  const round = Math.floor(k / DRAGON_NAMES.length);
  const base = DRAGON_NAMES[k % DRAGON_NAMES.length];
  if (round < NAME_SIZES.length) return `${NAME_SIZES[round]} ${base}`;
  return `${base} ${round - NAME_SIZES.length + 2}`;
}

/** The colors of her nth dragon. The eye color shifts each time the scale colors come around again. */
export function dragonLook(n: number): DragonLook {
  return { body: n % DRAGON_BODY_COUNT, eyes: (n + Math.floor(n / DRAGON_BODY_COUNT)) % DRAGON_EYE_COUNT };
}

export interface OwnedDragon {
  name: string;
  look: DragonLook;
}

export function dragonFor(n: number): OwnedDragon {
  return { name: dragonName(n), look: dragonLook(n) };
}

/** All the dragons she has, from how many she has tamed. */
export function dragonsOwned(count: number | undefined): OwnedDragon[] {
  const n = Math.max(0, Math.floor(count ?? 0));
  return Array.from({ length: n }, (_, i) => dragonFor(i));
}
