import { describe, expect, it } from 'vitest';
import { clockDigits, clockText, elapsedJob, fracCmpJob, measureAnswer, measureJob, roundJob, times10Job } from '../src/skills/galaxy';

function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

describe('solvable: rounding', () => {
  it('the answer is one of the two ends, the closer one (halfway goes up)', () => {
    const r = rng(3);
    for (let level = 1; level <= 5; level++) {
      for (let n = 0; n < 400; n++) {
        const j = roundJob(r, level);
        expect(j.lo).toBeLessThan(j.n);
        expect(j.hi).toBeGreaterThan(j.n);
        expect(j.hi - j.lo).toBe(j.to);
        expect([j.lo, j.hi]).toContain(j.answer);
        expect(j.answer).toBe(Math.round(j.n / j.to) * j.to);
        expect(j.answer).toBeLessThanOrEqual(9999);
        if (level === 1) expect(j.n % 10).not.toBe(5);
        if (level <= 2) expect(j.to).toBe(10);
        if (level === 3) expect(j.n % 100).not.toBe(50);
      }
    }
  });
});

describe('solvable: comparing fractions', () => {
  it('the sign is right, the fractions are real ones, and the missing top fits one key', () => {
    const r = rng(5);
    for (let level = 1; level <= 5; level++) {
      for (let n = 0; n < 400; n++) {
        const j = fracCmpJob(r, level);
        for (const [top, bottom] of [j.a, j.b]) {
          expect(top).toBeGreaterThanOrEqual(1);
          expect(top).toBeLessThanOrEqual(bottom);
          expect(bottom).toBeLessThanOrEqual(8);
        }
        const x = j.a[0] / j.a[1];
        const y = j.b[0] / j.b[1];
        expect(j.sign).toBe(Math.abs(x - y) < 1e-9 ? '=' : x < y ? '<' : '>');
        if (level === 1) expect(j.a[1]).toBe(j.b[1]);
        if (level <= 2) expect(j.sign).not.toBe('=');
        if (level === 2) expect(j.a[0]).toBe(j.b[0]);
        if (j.ask === 'missing') {
          expect(j.sign).toBe('=');
          expect(j.answer).toBe(j.b[0]);
          expect(j.answer).toBeLessThanOrEqual(9);
        }
      }
    }
  });
});

describe('solvable: elapsed time', () => {
  it('the hops add up, and the answer can be typed', () => {
    const r = rng(7);
    for (let level = 1; level <= 5; level++) {
      for (let n = 0; n < 400; n++) {
        const j = elapsedJob(r, level);
        const dur = j.end - j.start;
        expect(dur).toBeGreaterThan(0);
        expect(j.hops.reduce((a, b) => a + b, 0)).toBe(dur);
        for (const h of j.hops) expect(h).toBeGreaterThan(0);
        expect(j.answer).toBe(j.ask === 'minutes' ? dur : clockDigits(j.end));
        expect(String(j.answer).length).toBeLessThanOrEqual(j.ask === 'minutes' ? 3 : 4);
        const crosses = Math.floor(j.end / 60) > Math.floor(j.start / 60);
        expect(crosses).toBe(level >= 3);
        expect(j.hops.length).toBe(level >= 3 ? 2 : 1);
        if (level >= 3) expect(j.start + j.hops[0]).toBe((Math.floor(j.start / 60) + 1) * 60);
        if (level <= 4) expect(j.start % 5 + j.end % 5).toBe(0);
        // Hours stay on a 12-hour clock face.
        expect(Math.floor(j.end / 60)).toBeLessThanOrEqual(12);
      }
    }
    expect(clockText(225)).toBe('3:45');
    expect(clockText(605)).toBe('10:05');
    expect(clockDigits(225)).toBe(345);
  });
});

describe('solvable: multiplying by tens', () => {
  it('starts with × 10 itself, and the answer fits the keypad', () => {
    const r = rng(9);
    for (let level = 1; level <= 5; level++) {
      for (let n = 0; n < 300; n++) {
        const j = times10Job(r, level);
        if (level === 1) expect(j.tens).toBe(1);
        expect(j.answer).toBe(j.missing ? j.a : j.a * j.tens * 10);
        expect(j.answer).toBeLessThanOrEqual(999);
        expect(j.a).toBeGreaterThanOrEqual(2);
      }
    }
  });
});

describe('solvable: weight and volume', () => {
  it('readings sit on a mark inside the dial or beaker; stories and units have their answers', () => {
    const r = rng(11);
    for (let level = 1; level <= 5; level++) {
      for (let n = 0; n < 400; n++) {
        const j = measureJob(r, level);
        if (j.ask === 'scale' || j.ask === 'beaker') {
          expect(j.value % j.tick).toBe(0);
          expect(j.value).toBeGreaterThan(0);
          expect(j.value).toBeLessThan(j.max);
          expect(measureAnswer(j)).toBe(j.value);
        } else if (j.ask === 'unit') {
          expect([0, 1]).toContain(j.answer);
          expect(j.choices![j.answer]).toContain(`(${j.unit})`);
        } else {
          const [a, op, b] = j.sum!.split(' ');
          expect(j.answer).toBe(op === '+' ? Number(a) + Number(b) : Number(a) - Number(b));
          expect(j.answer).toBeGreaterThan(0);
          expect(j.answer).toBeLessThanOrEqual(9999);
          for (const num of [a, b]) expect(j.text).toContain(` ${num} `);
        }
        if (level === 1) expect(j.ask).toBe('scale');
      }
    }
  });
});
