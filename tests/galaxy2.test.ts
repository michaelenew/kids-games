import { describe, expect, it } from 'vitest';
import { BAYS, bayFor, bayPartsNeeded } from '../src/skills/bays';
import { drillTables } from '../src/skills/facts';
import { TABLES, divJob, makeJob } from '../src/skills/jobs';
import { BOT_ORDER, PAINTS, botColor, botUnlocked, botsUnlocked, freshSave, nextPaint, paintShopOpen } from '../src/state';
import { PROP_BOTS } from '../src/three/nasa';
import { MISSIONS, alertBots, isIntroMission } from '../src/three/missions';
import { RIDES } from '../src/three/rides';
import { WORLDS } from '../src/three/worlds';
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

// ---- The road itself: missions 91 to 120 ---------------------------------------------------------

describe('the road to the black hole (91 to 120)', () => {
  const road = MISSIONS.slice(90);

  it('120 missions in all: six more sets of five, numbered in order, each ending with a boss', () => {
    expect(MISSIONS).toHaveLength(120);
    expect(new Set(MISSIONS.map((m) => m.id)).size).toBe(120);
    expect(new Set(MISSIONS.map((m) => m.seed)).size).toBe(120);
    road.forEach((m, i) => expect(m.title.startsWith(`Invasion ${91 + i}: `)).toBe(true));
    const sets = ['trappist', 'orion', 'pleiades', 'crab', 'pillars', 'sgra'];
    sets.forEach((env, k) => {
      const five = road.slice(k * 5, k * 5 + 5);
      for (const m of five) {
        expect(m.env).toBe(env);
        expect(WORLDS[env as keyof typeof WORLDS]).toBeDefined();
        expect(m.ride && RIDES[m.ride]).toBeTruthy();
        expect(m.pick).toBe(true);
        expect(alertBots(m.id)).toBe('any');
      }
      expect(new Set(five.map((m) => m.ride)).size).toBe(1);
      expect(five[4].steps.some((st) => st.kind === 'boss')).toBe(true);
      expect(five.slice(0, 4).some((m) => m.steps.some((st) => st.kind === 'boss'))).toBe(false);
      // The first mission of each new place can't be lost the first time.
      expect(isIntroMission(five[0].id)).toBe(true);
    });
    expect(MISSIONS[119].id).toBe('core-engine');
  });

  it('every set has a bay: it opens when the set before is won, and each mission waits for one more part', () => {
    const ids = ['proxima', 'trappist', 'orion', 'pleiades', 'crab', 'pillars', 'core'];
    const bays = ids.map((id) => BAYS.find((b) => b.id === id)!);
    bays.forEach((bay, k) => {
      expect(bay.parts).toHaveLength(5);
      expect(bay.intros).toHaveLength(5);
      expect(bay.missions).toEqual(MISSIONS.slice(85 + k * 5, 90 + k * 5).map((m) => m.id));
      expect(bay.after).toBe(MISSIONS[84 + k * 5].id);
      expect(MISSIONS.find((m) => m.id === bay.missions[0])!.ride).toBe(bay.ride);
      bay.missions.forEach((id, i) => expect(bayPartsNeeded(id)).toBe(i + 1));
    });
    expect(new Set(BAYS.map((b) => b.ride)).size).toBe(BAYS.length);
    expect(bayFor('core-engine')?.id).toBe('core');
  });

  it('each set leads with its own new idea, and brings back the sets before it', () => {
    const lead: Record<string, string[]> = {
      trappist: ['times6', 'times7', 'times8', 'times9', 'times69', 'divfacts'], orion: ['round'], pleiades: ['fraccmp'], crab: ['elapsed'], pillars: ['times10'], core: ['measure', 'galaxymix'],
    };
    for (const [id, kinds] of Object.entries(lead)) {
      const bay = BAYS.find((b) => b.id === id)!;
      for (const part of bay.parts) {
        expect(kinds).toContain(part.jobs[0]);
        expect(part.jobs.filter((k) => kinds.includes(k)).length).toBeGreaterThanOrEqual(2);
      }
      expect(bay.parts.map((p) => p.level)).toEqual([1, 2, 3, 4, 5]);
    }
    // After TRAPPIST-1, something from an earlier set in at least three of the five parts.
    for (const id of ['orion', 'pleiades', 'crab', 'pillars']) {
      const bay = BAYS.find((b) => b.id === id)!;
      expect(bay.parts.filter((p) => p.jobs.some((k) => !lead[id].includes(k))).length).toBeGreaterThanOrEqual(3);
    }
  });

  it('WEBB joins at Orion and NOVA at the Pillars; every robot of that kind has a model', () => {
    const s = freshSave();
    expect(botUnlocked('webb', s) || botUnlocked('nova', s)).toBe(false);
    s.levelsDone.push('orion-webb');
    expect(botsUnlocked(s)).toContain('webb');
    s.levelsDone.push('pillar-eagle');
    expect(botsUnlocked(s)[0]).toBe('nova');
    for (const b of ['voyager', 'pixel', 'webb', 'nova']) {
      expect(BOT_ORDER).toContain(b);
      expect(PROP_BOTS[b]).toBeDefined();
    }
  });
});

describe('solvable: the 6 to 9 times tables and division facts', () => {
  function rng(seed: number) {
    return () => {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
  }

  it('each table on its own starts small, then the whole table', () => {
    const r = rng(13);
    for (const [kind, table] of [['times6', 6], ['times7', 7], ['times8', 8], ['times9', 9]] as const) {
      expect(TABLES[kind]).toEqual([table]);
      for (let n = 0; n < 100; n++) {
        const small = makeJob(kind, r, 1);
        if (small.kind !== 'tables') throw new Error('not a table');
        expect(small.table).toBe(table);
        expect(small.groups).toBeLessThanOrEqual(5);
        expect(small.missing).toBe(false);
        const big = makeJob(kind, r, 4);
        if (big.kind !== 'tables') throw new Error('not a table');
        expect(big.table).toBe(table);
        expect(big.answer).toBe(big.missing ? big.groups : big.groups * table);
        expect(big.answer).toBeLessThanOrEqual(90);
      }
    }
  });

  it('division facts come out even and fit one or two keys', () => {
    const r = rng(19);
    for (let level = 1; level <= 5; level++) {
      for (let n = 0; n < 200; n++) {
        const j = divJob(r, level);
        expect(j.divide).toBe(true);
        expect(j.answer).toBe(j.groups);
        expect((j.groups * j.table) % j.table).toBe(0);
        expect(j.answer).toBeLessThanOrEqual(10);
        if (level === 1) expect([2, 5, 10]).toContain(j.table);
        if (level >= 4) expect(j.table).toBeGreaterThanOrEqual(6);
      }
    }
  });

  it('the timed drill picks up the 6s to 9s after TRAPPIST-1', () => {
    expect(drillTables(['space-launch', 'prox-gate'])).not.toContain(7);
    expect(drillTables(['space-launch', 'prox-gate', 'trap-walker'])).toEqual(expect.arrayContaining([6, 7, 8, 9, 3, 4, 2]));
  });
});

describe('the paint shop', () => {
  it('opens after the Mothership; each tap is the next colour, then back to the robot\'s own', () => {
    const s = freshSave();
    expect(paintShopOpen(s)).toBe(false);
    s.levelsDone.push('kuiper-home');
    expect(paintShopOpen(s)).toBe(true);
    const own = botColor('titan', s);
    const seen: number[] = [];
    for (let i = 0; i < PAINTS.length; i++) {
      nextPaint('titan', s);
      seen.push(botColor('titan', s));
    }
    expect(seen).toEqual(PAINTS);
    nextPaint('titan', s);
    expect(botColor('titan', s)).toBe(own);
    // BOLT's own colour is the one he picked at the start.
    nextPaint('bolt', s);
    expect(botColor('bolt', s)).toBe(PAINTS[0]);
    expect(s.color).not.toBe(PAINTS[0]);
  });
});
