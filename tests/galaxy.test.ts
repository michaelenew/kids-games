import { describe, expect, it } from 'vitest';
import { BAYS, bayFor, nextBayPart } from '../src/skills/bays';
import { type Cmd, MAX_FWD, MAX_LEVEL, addCmd, makePuzzle, nextLevel, runProgram, undoCmd } from '../src/skills/code';
import { drillTables, makeQuickFact } from '../src/skills/facts';
import { shopJob, tableJob } from '../src/skills/jobs';
import { NET_IDS, seriesOf, specialDue } from '../src/skills/special';
import { BOT_ORDER, botUnlocked, freshSave, specialDone } from '../src/state';
import { PROP_BOTS } from '../src/three/nasa';
import { MISSIONS, alertBots, isIntroMission, missionById } from '../src/three/missions';

function rng(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

const DAY = 24 * 60 * 60 * 1000;
const NOW = 1_800_000_000_000;

describe('out of the solar system: Proxima Centauri (86 to 90)', () => {
  it('five missions after the Mothership, on STRIKER\'s star cruiser, ending with a boss', () => {
    const i = MISSIONS.findIndex((m) => m.id === 'star-voyager');
    expect(i).toBe(85);
    const set = MISSIONS.slice(85, 90);
    expect(set.map((m) => m.title.match(/^Invasion (\d+)/)?.[1])).toEqual(['86', '87', '88', '89', '90']);
    for (const m of set) {
      expect(m.ride).toBe('cruiser');
      expect(m.env).toBe('proxima');
      expect(alertBots(m.id)).toBe('any');
    }
    expect(set[4].steps.some((st) => st.kind === 'boss')).toBe(true);
    expect(isIntroMission('star-voyager')).toBe(true);
    expect(isIntroMission('star-dark')).toBe(false);
  });

  it('the cruiser dock opens once the Mothership is beaten, one part per mission', () => {
    const bay = bayFor('prox-b')!;
    expect(bay.id).toBe('proxima');
    expect(bay.after).toBe('kuiper-home');
    const s = freshSave();
    expect(nextBayPart(bay, s)).toBeUndefined();
    s.levelsDone.push('kuiper-home');
    expect(nextBayPart(bay, s)).toBe(0);
    expect(BAYS.map((b) => b.id)).toContain('proxima');
  });

  it('VOYAGER joins after the first mission, and every robot has a model', () => {
    const s = freshSave();
    expect(botUnlocked('voyager', s)).toBe(false);
    s.levelsDone.push('star-voyager');
    expect(botUnlocked('voyager', s)).toBe(true);
    for (const b of ['rover', 'heli', 'voyager', 'pixel']) expect(PROP_BOTS[b]).toBeDefined();
    expect(BOT_ORDER).toContain('pixel');
  });
});

describe('solvable: shopping lists', () => {
  it('amounts fit the keypad, and the answer is what the screen says it is', () => {
    const r = rng(5);
    for (let level = 1; level <= 5; level++) {
      for (let n = 0; n < 300; n++) {
        const j = shopJob(r, level);
        const [a, b] = j.items;
        expect(j.answer).toBeGreaterThan(0);
        expect(j.answer).toBeLessThanOrEqual(999);
        for (const it of j.items) expect(it.price).toBeGreaterThan(0);
        expect(new Set(j.items.map((it) => it.name)).size).toBe(j.items.length);
        if (j.ask === 'total') expect(j.answer).toBe(a.price + b.price);
        if (j.ask === 'left') expect(j.answer).toBe(j.purse - a.price);
        if (j.ask === 'bothleft') expect(j.answer).toBe(j.purse - a.price - b.price);
        if (j.ask === 'pick') {
          // Exactly one pair of tags uses up the purse.
          let pairs = 0;
          for (let x = 0; x < 4; x++) for (let y = x + 1; y < 4; y++) if (j.items[x].price + j.items[y].price === j.purse) pairs++;
          expect(pairs).toBe(1);
          expect(j.items[j.pair![0]].price + j.items[j.pair![1]].price).toBe(j.purse);
          expect(j.pair![0]).toBeLessThan(j.pair![1]);
        }
      }
    }
  });

  it('starts with plain adding (no cents spilling over), in dimes', () => {
    const r = rng(9);
    for (let n = 0; n < 100; n++) {
      const j = shopJob(r, 1);
      expect(j.ask).toBe('total');
      expect((j.items[0].price % 100) + (j.items[1].price % 100)).toBeLessThan(100);
      expect(j.items[0].price % 10).toBe(0);
    }
  });
});

describe('solvable: times tables', () => {
  it('the 3s first, then the 4s, then both, with the missing number last', () => {
    const r = rng(3);
    for (let n = 0; n < 200; n++) {
      expect(tableJob(r, [3, 4], 1).table).toBe(3);
      expect(tableJob(r, [3, 4], 2).table).toBe(4);
      expect(tableJob(r, [3, 4], 1).missing).toBe(false);
      const j = tableJob(r, [3, 4], 5);
      expect([3, 4]).toContain(j.table);
      expect(j.groups).toBeGreaterThanOrEqual(2);
      expect(j.groups).toBeLessThanOrEqual(10);
      expect(j.answer).toBe(j.missing ? j.groups : j.groups * j.table);
    }
  });

  it('the timed drill picks up 3s and 4s after Proxima', () => {
    expect(drillTables([])).toEqual([]);
    expect(drillTables(['space-launch'])).toEqual([2, 5, 10]);
    expect(drillTables(['space-launch', 'prox-gate'])).toContain(4);
    const r = rng(11);
    const seen = new Set<number>();
    for (let n = 0; n < 400; n++) {
      const f = makeQuickFact(r, [3, 4]);
      if (f.op === '×') {
        seen.add(Math.min(f.a, f.b) <= 4 && [3, 4].includes(f.a) ? f.a : f.b);
        expect(f.answer).toBe(f.a * f.b);
      }
    }
    expect(seen.has(3) && seen.has(4)).toBe(true);
  });
});

describe('solvable: the Code Room', () => {
  it('every puzzle has a program that works and fits', () => {
    const r = rng(17);
    for (let level = 1; level <= MAX_LEVEL; level++) {
      for (let n = 0; n < 300; n++) {
        const p = makePuzzle(r, level);
        expect(p.level).toBe(level);
        expect(p.solution.length).toBeLessThanOrEqual(p.maxCmds);
        for (const c of p.solution) if (c.op === 'fwd') expect(c.n).toBeLessThanOrEqual(MAX_FWD);
        const run = runProgram(p, p.solution);
        expect(run.crash).toBeUndefined();
        expect(run.reached).toBe(true);
        // The switch isn't under the drone or a bug, and the bugs are on the grid.
        expect(p.goal).not.toEqual(p.start);
        for (const [x, y] of p.walls) {
          expect(x >= 0 && x < p.w && y >= 0 && y < p.h).toBe(true);
          expect([x, y]).not.toEqual(p.goal);
          expect([x, y]).not.toEqual(p.start);
        }
        // It can be typed in with the buttons.
        let prog: Cmd[] = [];
        for (const c of p.solution) for (let k = 0; k < (c.op === 'fwd' ? c.n : 1); k++) prog = addCmd(prog, c.op, p.maxCmds)!;
        expect(prog).toEqual(p.solution);
      }
    }
  });

  it('repeat levels need the repeat: the program alone, run once, falls short', () => {
    const r = rng(23);
    for (let n = 0; n < 100; n++) {
      const p = makePuzzle(r, 4);
      expect(p.repeat).toBeGreaterThan(1);
      expect(runProgram(p, p.solution, 1).reached).toBe(false);
    }
  });

  it('says what went wrong: short, too far, or a bump', () => {
    const p = { level: 1, w: 7, h: 5, start: [1, 2] as [number, number], dir: 1 as const, goal: [4, 2] as [number, number], walls: [[6, 2]] as [number, number][], maxCmds: 2, repeat: 1, solution: [{ op: 'fwd' as const, n: 3 }] };
    expect(runProgram(p, [{ op: 'fwd', n: 2 }])).toMatchObject({ reached: false, passed: false });
    expect(runProgram(p, [{ op: 'fwd', n: 4 }])).toMatchObject({ reached: false, passed: true });
    expect(runProgram(p, [{ op: 'fwd', n: 5 }]).crash).toEqual([6, 2]);
    expect(runProgram(p, [{ op: 'left' }, { op: 'fwd', n: 3 }]).crash).toEqual([1, -1]);
    expect(runProgram(p, [{ op: 'fwd', n: 3 }]).reached).toBe(true);
  });

  it('the buttons: FORWARD stacks up, undo takes one tap back, and the level follows how he did', () => {
    let prog = addCmd([], 'fwd', 2)!;
    prog = addCmd(prog, 'fwd', 2)!;
    expect(prog).toEqual([{ op: 'fwd', n: 2 }]);
    prog = addCmd(prog, 'left', 2)!;
    expect(addCmd(prog, 'right', 2)).toBeNull();
    expect(undoCmd(undoCmd(prog))).toEqual([{ op: 'fwd', n: 1 }]);
    expect(nextLevel(1, true, false)).toBe(2);
    expect(nextLevel(3, false, false)).toBe(3);
    expect(nextLevel(3, false, true)).toBe(2);
    expect(nextLevel(MAX_LEVEL, true, false)).toBe(MAX_LEVEL);
  });
});

describe('inside the internet (the second special series)', () => {
  it('opens after the Mothership, first one straight away, then takes turns with the calls from Mars', () => {
    const both = { nasa: true, net: true };
    expect(specialDue({ done: 3, plays: 0, seen: NOW }, NOW, { nasa: true, net: false })).toBeUndefined();
    expect(specialDue({ done: 3, plays: 0, seen: NOW }, NOW, both)).toBe('net-firewall');
    expect(specialDue({ done: 3, netDone: 1, last: 'net', plays: 0, seen: NOW }, NOW, both)).toBeUndefined();
    expect(specialDue({ done: 3, netDone: 1, last: 'net', plays: 6, seen: NOW }, NOW, both)).toBe('nasa-escort');
    expect(specialDue({ done: 4, netDone: 1, last: 'nasa', plays: 0, seen: NOW - 2 * DAY }, NOW, both)).toBe('net-packets');
  });

  it('PIXEL joins after the first one, which counts apart from the calls from Mars', () => {
    const s = freshSave();
    s.special = { done: 3, plays: 2, waiting: 'net-firewall' };
    expect(botUnlocked('pixel', s)).toBe(false);
    specialDone(s);
    expect(s.special).toMatchObject({ done: 3, netDone: 1, last: 'net', plays: 0 });
    expect(botUnlocked('pixel', s)).toBe(true);
    specialDone(s, 'nasa-escort');
    expect(s.special.done).toBe(4);
  });

  it('are on foot in the cyber world, for any robot', () => {
    for (const id of NET_IDS) {
      const m = missionById(id);
      expect(seriesOf(id)).toBe('net');
      expect(m.env).toBe('cyber');
      expect(alertBots(id)).toBe('any');
    }
    expect(seriesOf('nasa-scout')).toBe('nasa');
  });
});
