/**
 * The Code Room: programming a scout drone across a grid (the way into the
 * internet missions, see skills/special.ts and scenes/CodeRoom.ts). This is
 * the "control room" from the design: a program is a short list of commands,
 * the drone does exactly what it says, and if it goes wrong he sees where.
 *
 * Commands: FORWARD n (n squares the way it's pointing), TURN LEFT, TURN
 * RIGHT. From level 4 the whole program is REPEATED a few times, and there is
 * only room for a short one, so the route has to be a pattern.
 *
 * Levels (one step up after a puzzle solved on his own, one down after one he
 * needed shown):
 *  1. straight ahead: count the squares;
 *  2. one turn;
 *  3. two turns, round the bugs;
 *  4. a staircase, with REPEAT;
 *  5. a longer pattern with REPEAT, and more bugs.
 */

export type Rng = () => number;
const int = (rng: Rng, lo: number, hi: number) => lo + Math.floor(rng() * (hi - lo + 1));

/** 0 up, 1 right, 2 down, 3 left (y grows downward on the grid). */
export type Dir = 0 | 1 | 2 | 3;
export type Cmd = { op: 'fwd'; n: number } | { op: 'left' } | { op: 'right' };

export const MAX_LEVEL = 5;
/** The most squares one FORWARD can go. */
export const MAX_FWD = 5;

export interface Puzzle {
  level: number;
  w: number;
  h: number;
  start: [number, number];
  dir: Dir;
  goal: [number, number];
  /** Squares the drone can't fly through (bugs). */
  walls: [number, number][];
  /** How many commands there's room for. */
  maxCmds: number;
  /** How many times the whole program runs (1: just once). */
  repeat: number;
  /** One program that works. */
  solution: Cmd[];
}

const DX = [0, 1, 0, -1];
const DY = [-1, 0, 1, 0];

export interface Step { x: number; y: number; dir: Dir; cmd: number }
export interface Run {
  /** Every square and turn on the way, in order (the first is the start). `cmd` is which command it came from. */
  steps: Step[];
  /** Where it bumped into a bug or the edge, if it did. */
  crash?: [number, number];
  /** It flew over the switch and kept going. */
  passed: boolean;
  /** It finished sitting on the switch. */
  reached: boolean;
}

const same = (a: [number, number], x: number, y: number) => a[0] === x && a[1] === y;

/** Fly a program: where the drone goes, and how it ends. */
export function runProgram(p: Puzzle, prog: Cmd[], times: number = p.repeat): Run {
  let [x, y] = p.start;
  let dir = p.dir;
  const steps: Step[] = [{ x, y, dir, cmd: -1 }];
  let passed = false;
  for (let t = 0; t < times; t++) {
    for (let c = 0; c < prog.length; c++) {
      const cmd = prog[c];
      if (cmd.op === 'left') dir = ((dir + 3) % 4) as Dir;
      else if (cmd.op === 'right') dir = ((dir + 1) % 4) as Dir;
      if (cmd.op !== 'fwd') {
        steps.push({ x, y, dir, cmd: c });
        continue;
      }
      for (let k = 0; k < cmd.n; k++) {
        const nx = x + DX[dir];
        const ny = y + DY[dir];
        if (nx < 0 || ny < 0 || nx >= p.w || ny >= p.h || p.walls.some((w) => same(w, nx, ny))) {
          return { steps, crash: [nx, ny], passed, reached: false };
        }
        // Leaving the switch's square means it went past it.
        if (same(p.goal, x, y)) passed = true;
        x = nx;
        y = ny;
        steps.push({ x, y, dir, cmd: c });
      }
    }
  }
  const reached = same(p.goal, x, y);
  return { steps, passed: passed && !reached, reached };
}

/** The level's pattern: a program, and how many times it runs. */
function pattern(rng: Rng, level: number): { prog: Cmd[]; repeat: number } {
  const turn = (): Cmd => (rng() < 0.5 ? { op: 'left' } : { op: 'right' });
  const other = (c: Cmd): Cmd => (c.op === 'left' ? { op: 'right' } : { op: 'left' });
  if (level <= 1) return { prog: [{ op: 'fwd', n: int(rng, 2, 5) }], repeat: 1 };
  if (level === 2) return { prog: [{ op: 'fwd', n: int(rng, 1, 4) }, turn(), { op: 'fwd', n: int(rng, 1, 4) }], repeat: 1 };
  if (level === 3) {
    const t = turn();
    // A dog-leg (left then right) or a hook (the same way twice).
    return { prog: [{ op: 'fwd', n: int(rng, 1, 3) }, t, { op: 'fwd', n: int(rng, 1, 3) }, rng() < 0.6 ? other(t) : t, { op: 'fwd', n: int(rng, 1, 3) }], repeat: 1 };
  }
  // A staircase: along, turn, up, turn back; again and again.
  const t = turn();
  const a = level >= 5 ? int(rng, 1, 2) : 1;
  const b = level >= 5 ? int(rng, 1, 2) : 1;
  return { prog: [{ op: 'fwd', n: a }, t, { op: 'fwd', n: b }, other(t)], repeat: level >= 5 ? int(rng, 2, 3) : int(rng, 2, 3) };
}

/** A puzzle at a level (1 to MAX_LEVEL). */
export function makePuzzle(rng: Rng, level: number): Puzzle {
  const lvl = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
  const w = 7;
  const h = 5;
  for (let tries = 0; tries < 400; tries++) {
    const { prog, repeat } = pattern(rng, lvl);
    const start: [number, number] = [int(rng, 0, w - 1), int(rng, 0, h - 1)];
    const dir = int(rng, 0, 3) as Dir;
    const bare: Puzzle = { level: lvl, w, h, start, dir, goal: [-1, -1], walls: [], maxCmds: 0, repeat, solution: prog };
    const run = runProgram(bare, prog);
    if (run.crash) continue;
    const end = run.steps[run.steps.length - 1];
    // The way there never crosses itself, and the switch isn't where it starts.
    const cells = run.steps.filter((s, i) => i === 0 || s.x !== run.steps[i - 1].x || s.y !== run.steps[i - 1].y);
    if (new Set(cells.map((c) => `${c.x},${c.y}`)).size !== cells.length) continue;
    if (cells.length < 3) continue;
    const goal: [number, number] = [end.x, end.y];
    // Bugs: anywhere off the route. On a straight run, one right behind the switch, so "too far" bumps.
    const onPath = (x: number, y: number) => cells.some((c) => c.x === x && c.y === y);
    const walls: [number, number][] = [];
    const want = [0, 2, 4, 5, 6][lvl - 1];
    for (let k = 0; k < 60 && walls.length < want; k++) {
      const x = int(rng, 0, w - 1);
      const y = int(rng, 0, h - 1);
      if (onPath(x, y) || walls.some((q) => same(q, x, y))) continue;
      walls.push([x, y]);
    }
    return { ...bare, goal, walls, maxCmds: repeat > 1 ? prog.length : prog.length + 1 };
  }
  // Never reached in practice: a plain straight run.
  return { level: 1, w, h, start: [1, 2], dir: 1, goal: [4, 2], walls: [], maxCmds: 2, repeat: 1, solution: [{ op: 'fwd', n: 3 }] };
}

/** A command as it reads on screen. */
export function cmdText(c: Cmd): string {
  return c.op === 'fwd' ? `FORWARD ${c.n}` : c.op === 'left' ? 'TURN LEFT' : 'TURN RIGHT';
}

/** Add a command the way the buttons do: FORWARD on top of a FORWARD makes it one longer. Null if there's no room. */
export function addCmd(prog: Cmd[], op: Cmd['op'], maxCmds: number): Cmd[] | null {
  const last = prog[prog.length - 1];
  if (op === 'fwd' && last?.op === 'fwd') {
    if (last.n >= MAX_FWD) return null;
    return [...prog.slice(0, -1), { op: 'fwd', n: last.n + 1 }];
  }
  if (prog.length >= maxCmds) return null;
  return [...prog, op === 'fwd' ? { op: 'fwd', n: 1 } : { op }];
}

/** Take the last tap back (a long FORWARD gets one shorter). */
export function undoCmd(prog: Cmd[]): Cmd[] {
  const last = prog[prog.length - 1];
  if (!last) return prog;
  if (last.op === 'fwd' && last.n > 1) return [...prog.slice(0, -1), { op: 'fwd', n: last.n - 1 }];
  return prog.slice(0, -1);
}

/** The next level after a puzzle: up one if he solved it on his own, down one if he needed it shown. */
export function nextLevel(level: number, solo: boolean, shown: boolean): number {
  return Math.max(1, Math.min(MAX_LEVEL, level + (solo ? 1 : shown ? -1 : 0)));
}
