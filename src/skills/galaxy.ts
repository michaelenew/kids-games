/**
 * The problems for the galaxy's vehicle bays (missions 91 on; see
 * skills/bays.ts, and ui/galaxyJobs.ts for the screens). The summer packet is
 * done by now, so these are the 3rd-grade year: one new idea per set, level 1
 * (easiest, small numbers) to 5.
 *
 * - TRAPPIST-1: the 6, 7, 8 and 9 times tables, and division facts (tables in skills/jobs.ts).
 * - The Orion Nebula: rounding to the nearest 10, then the nearest 100.
 * - The Pleiades: comparing fractions, and fractions that are equal.
 * - The Crab Nebula: elapsed time.
 * - The Pillars of Creation: multiplying by tens (4 × 30).
 * - Sagittarius A*: weight (grams, kilograms) and volume (milliliters, liters).
 */

export type Rng = () => number;
const int = (rng: Rng, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));
const pick = <T,>(rng: Rng, xs: T[]): T => xs[Math.floor(rng() * xs.length)];

// ---- Rounding ----------------------------------------------------------------------------------

/** Round `n` to the nearest `to`. `lo` and `hi` are the two round numbers it sits between. */
export interface RoundJob { kind: 'round'; n: number; to: 10 | 100; lo: number; hi: number; answer: number; what: string }

/**
 * Level 1: 2-digit numbers to the nearest 10, never right in the middle. 2: the
 * middle too (5 rounds up). 3: 3-digit numbers to the nearest 100. 4: 3-digit
 * numbers to the nearest 10. 5: either, and 50 in the middle.
 */
export function roundJob(rng: Rng, level: number): RoundJob {
  const to: 10 | 100 = level <= 2 ? 10 : level === 3 ? 100 : level === 4 ? 10 : pick(rng, [10, 100]);
  const what = pick(rng, ['light-years to the next star', 'stars in the cluster', 'grams of star dust', 'degrees on the heat shield', 'seconds until the jump']);
  for (let tries = 0; tries < 200; tries++) {
    const n = to === 100 ? int(rng, 101, 989) : level <= 2 ? int(rng, 11, 98) : int(rng, 101, 989);
    const rest = n % to;
    if (rest === 0) continue;
    // The middle (5, or 50) only once he's past the first level of each size.
    if (rest === to / 2 && (level === 1 || level === 3)) continue;
    const lo = n - rest;
    return { kind: 'round', n, to, lo, hi: lo + to, answer: rest >= to / 2 ? lo + to : lo, what };
  }
  return { kind: 'round', n: 43, to: 10, lo: 40, hi: 50, answer: 40, what };
}

// ---- Comparing fractions, and equal fractions -------------------------------------------------------

export type Frac = [number, number];
/**
 * `compare`: which is bigger, a or b (answer '<', '=' or '>')? `missing`: a and
 * b are equal, and b's top number is the one asked for.
 */
export interface FracCmpJob { kind: 'fraccmp'; a: Frac; b: Frac; ask: 'compare' | 'missing'; sign: '<' | '=' | '>'; answer: number; why: 'parts' | 'size' | 'equal' }

const EQUALS: [Frac, Frac][] = [[[1, 2], [2, 4]], [[1, 2], [3, 6]], [[1, 2], [4, 8]], [[1, 3], [2, 6]], [[2, 3], [4, 6]], [[1, 4], [2, 8]], [[3, 4], [6, 8]], [[2, 2], [4, 4]]];

/**
 * Level 1: the same bottom number (more parts lit is more). 2: the same top
 * number (bigger bottom means smaller parts). 3: equal fractions come in. 4: a
 * mix. 5: also "1/2 = ?/8".
 */
export function fracCmpJob(rng: Rng, level: number): FracCmpJob {
  const whys: FracCmpJob['why'][] = level <= 1 ? ['parts'] : level === 2 ? ['size'] : level === 3 ? ['equal', 'equal', 'size'] : ['parts', 'size', 'equal'];
  const why = pick(rng, whys);
  const sign = (a: Frac, b: Frac): '<' | '=' | '>' => (a[0] * b[1] === b[0] * a[1] ? '=' : a[0] * b[1] < b[0] * a[1] ? '<' : '>');
  const job = (a: Frac, b: Frac, ask: FracCmpJob['ask'] = 'compare'): FracCmpJob => ({ kind: 'fraccmp', a, b, ask, sign: sign(a, b), answer: ask === 'missing' ? b[0] : 0, why });
  if (why === 'parts') {
    const d = pick(rng, [3, 4, 6, 8]);
    const x = int(rng, 1, d - 1);
    let y = int(rng, 1, d - 1);
    if (y === x) y = x === d - 1 ? x - 1 : x + 1;
    return job([x, d], [y, d]);
  }
  if (why === 'size') {
    const n = level <= 2 ? 1 : int(rng, 1, 2);
    const ds = [2, 3, 4, 6, 8].filter((d) => d > n);
    const d1 = pick(rng, ds);
    const d2 = pick(rng, ds.filter((d) => d !== d1));
    return job([n, d1], [n, d2]);
  }
  const [p, q] = pick(rng, EQUALS);
  const flip = rng() < 0.5;
  if (level >= 5 && rng() < 0.5) return job(p, q, 'missing');
  return flip ? job(q, p) : job(p, q);
}

// ---- Elapsed time ------------------------------------------------------------------------------------

/** A time of day in minutes after 12:00 (so 3:45 is 225). */
export const clockText = (t: number) => `${Math.floor(t / 60) % 12 || 12}:${String(t % 60).padStart(2, '0')}`;
/** A time as its digits typed on the keypad (3:45 is 345). */
export const clockDigits = (t: number) => (Math.floor(t / 60) % 12 || 12) * 100 + (t % 60);

/**
 * `minutes`: how long from start to end. `end`: when does it finish (answer as
 * digits, 3:45 is 345). `hops` are the jumps along the time line: to the next
 * o'clock, then the rest.
 */
export interface ElapsedJob { kind: 'elapsed'; start: number; end: number; ask: 'minutes' | 'end'; answer: number; hops: number[]; what: string }

/**
 * Level 1: inside one hour, in 5s: how many minutes. 2: inside one hour: when
 * does it end. 3: across the o'clock, how many minutes (two hops). 4: across the
 * o'clock, when does it end. 5: to the minute, either question.
 */
export function elapsedJob(rng: Rng, level: number): ElapsedJob {
  const step = level >= 5 ? 1 : 5;
  const cross = level >= 3;
  const ask: ElapsedJob['ask'] = level === 1 || level === 3 ? 'minutes' : level === 5 ? pick(rng, ['minutes', 'end']) : 'end';
  const what = pick(rng, ['The pulsar scan', 'The warp jump', 'Refuelling', 'The mirror check', 'The star-map download']);
  for (let tries = 0; tries < 300; tries++) {
    const hour = int(rng, 1, 10);
    const sm = int(rng, 0, 55 / step) * step;
    const dur = int(rng, 10 / step, (cross ? 70 : 45) / step) * step;
    const start = hour * 60 + sm;
    const end = start + dur;
    const crosses = Math.floor(end / 60) > hour && end % 60 !== 0;
    if (crosses !== cross) continue;
    if (!cross && end % 60 === 0) continue;
    const toHour = 60 - sm;
    const hops = cross ? [toHour, dur - toHour] : [dur];
    return { kind: 'elapsed', start, end, ask, answer: ask === 'minutes' ? dur : clockDigits(end), hops, what };
  }
  return { kind: 'elapsed', start: 200, end: 225, ask: 'minutes', answer: 25, hops: [25], what };
}

// ---- Multiplying by tens ------------------------------------------------------------------------------

/** `a` × `tens`0 (4 × 30). `missing`: the number of groups is asked ("? × 30 = 120"). */
export interface Times10Job { kind: 'times10'; a: number; tens: number; missing: boolean; answer: number }

/** Level 1: × 10 itself. 2: × 20 and × 30, small. 3: up to × 50. 4: up to × 90. 5: sometimes the missing number. */
export function times10Job(rng: Rng, level: number): Times10Job {
  const tens = level <= 1 ? 1 : level === 2 ? int(rng, 2, 3) : level === 3 ? int(rng, 2, 5) : int(rng, 2, 9);
  const a = level <= 2 ? int(rng, 2, 5) : int(rng, 2, 9);
  const missing = level >= 5 && rng() < 0.4;
  return { kind: 'times10', a, tens, missing, answer: missing ? a : a * tens * 10 };
}

// ---- Weight and volume ---------------------------------------------------------------------------------

/**
 * `scale`: read grams off a dial. `beaker`: read milliliters off a beaker.
 * `unit`: which unit fits (answer 0 or 1, an index into `choices`). `story`: a
 * one-step problem with weights or volumes.
 */
export interface MeasureJob {
  kind: 'measure';
  ask: 'scale' | 'beaker' | 'unit' | 'story';
  /** The reading (scale, beaker), with the top of the dial or beaker and the gap between marks. */
  value: number;
  max: number;
  tick: number;
  unit: 'g' | 'kg' | 'mL' | 'L';
  /** `unit`: the thing, and the two units to choose from. */
  thing?: string;
  choices?: [string, string];
  /** `story`: the words, and the sum. */
  text?: string;
  sum?: string;
  answer: number;
}

const HEAVY: [string, 'g' | 'kg'][] = [['a paperclip', 'g'], ['a pencil', 'g'], ['a grape', 'g'], ['a feather', 'g'], ['a bowling ball', 'kg'], ['a big dog', 'kg'], ['a bike', 'kg'], ['a watermelon', 'kg'], ['TITAN\'s wrench', 'kg'], ['a robot\'s bolt', 'g']];
const WET: [string, 'mL' | 'L'][] = [['a spoonful of medicine', 'mL'], ['a raindrop', 'mL'], ['a small juice box', 'mL'], ['a bathtub of water', 'L'], ['a fish tank', 'L'], ['a big bottle of soda', 'L'], ['a bucket of water', 'L'], ['a teardrop', 'mL']];

/**
 * Level 1: read a scale marked in 100s. 2: which unit fits. 3: read a beaker,
 * and scales with marks every 50. 4: one-step problems. 5: everything, finer marks.
 */
export function measureJob(rng: Rng, level: number): MeasureJob {
  const asks: MeasureJob['ask'][] = level <= 1 ? ['scale'] : level === 2 ? ['unit', 'scale'] : level === 3 ? ['beaker', 'scale'] : level === 4 ? ['story', 'beaker'] : ['story', 'scale', 'beaker', 'unit'];
  const ask = pick(rng, asks);
  if (ask === 'unit') {
    const wet = rng() < 0.5;
    const [thing, unit] = wet ? pick(rng, WET) : pick(rng, HEAVY);
    const choices: [string, string] = wet ? ['milliliters (mL)', 'liters (L)'] : ['grams (g)', 'kilograms (kg)'];
    return { kind: 'measure', ask, value: 0, max: 0, tick: 0, unit, thing, choices, answer: unit === 'g' || unit === 'mL' ? 0 : 1 };
  }
  if (ask === 'story') {
    const unit = pick(rng, ['g', 'kg', 'mL', 'L'] as const);
    const word = { g: 'grams', kg: 'kilograms', mL: 'milliliters', L: 'liters' }[unit];
    const big = unit === 'g' || unit === 'mL';
    const a = big ? int(rng, 12, 60) * 10 : int(rng, 12, 60);
    const b = big ? int(rng, 5, 30) * 10 : int(rng, 5, 30);
    const wet = unit === 'mL' || unit === 'L';
    if (rng() < 0.5) {
      return {
        kind: 'measure', ask, value: 0, max: 0, tick: 0, unit, answer: a + b, sum: `${a} + ${b}`,
        text: wet ? `One fuel tank holds ${a} ${word}. Another holds ${b} ${word}. How many ${word} is that altogether?` : `A crate of star rock weighs ${a} ${word}. A crate of crystals weighs ${b} ${word}. How much do they weigh together?`,
      };
    }
    const hi = Math.max(a, b + (big ? 100 : 10));
    return {
      kind: 'measure', ask, value: 0, max: 0, tick: 0, unit, answer: hi - b, sum: `${hi} − ${b}`,
      text: wet ? `The tank had ${hi} ${word} of coolant. The engine used ${b} ${word}. How many ${word} are left?` : `The cargo weighed ${hi} ${word}. The crew unloaded ${b} ${word}. How many ${word} are still on board?`,
    };
  }
  if (ask === 'beaker') {
    const tick = level >= 5 ? 50 : 100;
    return { kind: 'measure', ask, value: int(rng, 1, 1000 / tick - 1) * tick, max: 1000, tick, unit: 'mL', answer: 0 };
  }
  const tick = level <= 2 ? 100 : level >= 5 ? 10 : 50;
  const max = tick === 10 ? 200 : 1000;
  return { kind: 'measure', ask, value: int(rng, 1, max / tick - 1) * tick, max, tick, unit: 'g', answer: 0 };
}

/** The number to type for a reading. */
export function measureAnswer(j: MeasureJob): number {
  return j.ask === 'scale' || j.ask === 'beaker' ? j.value : j.answer;
}
