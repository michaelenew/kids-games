import Phaser from 'phaser';
import { music, sfx } from '../audio';
import { type Cmd, type Puzzle, type Run, addCmd, cmdText, makePuzzle, nextLevel, runProgram, undoCmd } from '../skills/code';
import { hasSeen, markSeen, persist, recordSkill, save } from '../state';
import { missionById } from '../three/missions';
import { Showcase } from '../three/showcase';
import { getStage } from '../three/stage';
import { W, button, dialog, panel, text, toast } from '../ui/widgets';
import { keepValue, newSeed, seededRandom, wipDrop, wipPut } from '../wip';

/**
 * The Code Room (see skills/code.ts): before an internet mission he programs
 * a scout drone to fly to the firewall switch. The program is a short list of
 * commands; RUN flies it, one command at a time, and the trail it flew stays
 * on the grid, so a wrong program shows where it went wrong.
 *
 * Help: the first miss leaves the trail; the second lights up the first
 * command that should change; the third shows a program that works, for him
 * to copy and run (that one doesn't count as solved on his own).
 */

interface CodeData {
  missionId: string;
}

const CELL = 76;
const GX = 60;
const GY = 196;
const PX = 660;
const ARROWS = ['▲', '▶', '▼', '◀'];

export class CodeRoom extends Phaser.Scene {
  private missionId = '';
  private puzzle!: Puzzle;
  private prog: Cmd[] = [];
  private misses = 0;
  private shown = false;
  private running = false;
  private drone!: Phaser.GameObjects.Container;
  private droneArrow!: Phaser.GameObjects.Text;
  private trail!: Phaser.GameObjects.Graphics;
  private slots: Phaser.GameObjects.GameObject[] = [];
  private card!: Phaser.GameObjects.Text;
  private label!: Phaser.GameObjects.Text;
  private hintAt = -1;

  constructor() {
    super('CodeRoom');
  }

  init(data: CodeData) {
    this.missionId = data.missionId;
    this.misses = 0;
    this.shown = false;
    this.running = false;
    this.slots = [];
    this.hintAt = -1;
  }

  private get level(): number {
    return Math.max(1, save().guide?.['code-level'] ?? 1);
  }

  create() {
    music('calm');
    new Showcase(getStage(this.game.canvas), []);
    const m = missionById(this.missionId);
    // Work in progress (see wip.ts): back after quitting, the same puzzle and his program so far.
    const kept = keepValue('code', () => ({ seed: newSeed(), level: this.level, prog: [] as Cmd[] }));
    this.puzzle = makePuzzle(seededRandom(kept.seed), kept.level);
    this.prog = kept.prog;
    const p = this.puzzle;

    button(this, 95, 46, 160, 60, '◀ Garage', () => this.scene.start('Garage'), { size: 24, fill: 0x3d4458 });
    text(this, W / 2, 46, '🌐 CODE ROOM', 40, '#7ff7ff').setStroke('#000000', 8);
    text(this, W - 150, 46, m.title.replace(/^Inside the Internet: /, ''), 20, '#c9d6ff').setStroke('#000000', 5);

    const card = this.add.graphics();
    card.fillStyle(0x10203a, 0.96).fillRoundedRect(GX, 86, W - GX * 2, 92, 16);
    card.lineStyle(3, 0x35e0ff, 0.9).strokeRoundedRect(GX, 86, W - GX * 2, 92, 16);
    this.label = text(this, W / 2, 106, '', 19, '#ffd166');
    this.card = text(this, W / 2, 144, '', 22, '#ffffff', { wordWrap: { width: W - GX * 2 - 40 } });

    this.drawGrid();
    this.drawPanel();
    this.refresh();
    this.say('PROGRAM THE SCOUT DRONE', p.repeat > 1
      ? `The drone runs your program ${p.repeat} times. Get it to the ⚡ switch. Only ${p.maxCmds} commands fit!`
      : 'Fly the drone to the ⚡ switch. Count the squares! Then press RUN.');

    if (!hasSeen('code-intro')) {
      markSeen('code-intro');
      dialog(this, [
        { who: 'sprocket', text: 'Alien bugs got inside the INTERNET! We can go in after them, but the way in is shut. This is the CODE ROOM: from here we send in a scout drone to flip the switch.' },
        { who: 'sprocket', text: 'The drone does EXACTLY what your program says, one command at a time. FORWARD moves it one square the way it\'s pointing. Tap FORWARD again to go further.' },
        { who: 'sprocket', text: 'TURN LEFT and TURN RIGHT spin it on the spot. Write your program, then press RUN and watch it fly!' },
      ], () => undefined);
    } else if (p.repeat > 1 && !hasSeen('code-repeat')) {
      markSeen('code-repeat');
      dialog(this, [
        { who: 'sprocket', text: 'Something new: REPEAT! The drone will run your whole program, then run it again, and again.' },
        { who: 'sprocket', text: 'So a SHORT program can go a LONG way. Look for a pattern: a step along, a step up... like stairs!' },
      ], () => undefined);
    }
  }

  private say(label: string, ask: string, color = '#ffffff') {
    this.label.setText(label);
    this.card.setText(ask).setColor(color);
  }

  private cx(x: number) {
    return GX + x * CELL + CELL / 2;
  }

  private cy(y: number) {
    return GY + y * CELL + CELL / 2;
  }

  private drawGrid() {
    const p = this.puzzle;
    const g = this.add.graphics();
    g.fillStyle(0x07101f, 0.96).fillRoundedRect(GX - 10, GY - 10, p.w * CELL + 20, p.h * CELL + 20, 14);
    for (let y = 0; y < p.h; y++) {
      for (let x = 0; x < p.w; x++) {
        g.fillStyle((x + y) % 2 ? 0x0f2440 : 0x13305a, 1).fillRect(GX + x * CELL + 2, GY + y * CELL + 2, CELL - 4, CELL - 4);
      }
    }
    g.lineStyle(2, 0x35e0ff, 0.5);
    for (let x = 0; x <= p.w; x++) g.lineBetween(GX + x * CELL, GY, GX + x * CELL, GY + p.h * CELL);
    for (let y = 0; y <= p.h; y++) g.lineBetween(GX, GY + y * CELL, GX + p.w * CELL, GY + y * CELL);
    for (const [x, y] of p.walls) {
      g.fillStyle(0x2f7d3a, 1).fillRoundedRect(GX + x * CELL + 8, GY + y * CELL + 8, CELL - 16, CELL - 16, 10);
      text(this, this.cx(x), this.cy(y), '🐛', 34);
    }
    // The switch: a pulsing pad.
    const pad = this.add.circle(this.cx(p.goal[0]), this.cy(p.goal[1]), CELL * 0.38, 0xffd166, 0.35).setStrokeStyle(4, 0xffd166);
    this.tweens.add({ targets: pad, scale: 1.12, duration: 600, yoyo: true, repeat: -1 });
    text(this, this.cx(p.goal[0]), this.cy(p.goal[1]), '⚡', 38);
    this.trail = this.add.graphics();
    const body = this.add.graphics();
    body.fillStyle(0x35e0ff, 1).fillCircle(0, 0, CELL * 0.32);
    body.lineStyle(4, 0xffffff, 1).strokeCircle(0, 0, CELL * 0.32);
    this.droneArrow = text(this, 0, 0, ARROWS[p.dir], 32, '#07101f');
    this.drone = this.add.container(this.cx(p.start[0]), this.cy(p.start[1]), [body, this.droneArrow]).setDepth(5);
  }

  private drawPanel() {
    const p = this.puzzle;
    panel(this, PX + 280, 420, 600, 470, 0x10203a, 0x35e0ff);
    text(this, PX + 130, 214, 'COMMANDS', 20, '#9ad1ff');
    const add = (op: Cmd['op']) => () => {
      if (this.running) return;
      const next = addCmd(this.prog, op, p.maxCmds);
      if (!next) {
        sfx.buzz();
        toast(this, PX + 420, 250, op === 'fwd' && this.prog.length ? 'That\'s as far as one FORWARD goes!' : 'No more room!', '#ff9f9f', 22);
        return;
      }
      sfx.tick();
      this.setProg(next);
    };
    button(this, PX + 130, 268, 240, 70, '⬆ FORWARD', add('fwd'), { fill: 0x1f6feb, size: 26 });
    button(this, PX + 130, 350, 240, 70, '↰ TURN LEFT', add('left'), { fill: 0x8a3ab9, size: 26 });
    button(this, PX + 130, 432, 240, 70, '↱ TURN RIGHT', add('right'), { fill: 0x8a3ab9, size: 26 });
    button(this, PX + 130, 526, 240, 60, '⌫ UNDO', () => {
      if (this.running) return;
      sfx.tick();
      this.setProg(undoCmd(this.prog));
    }, { fill: 0x3d4458, size: 24 });
    const run = button(this, PX + 130, 606, 240, 76, 'RUN ▶', () => this.run(), { fill: 0x2a9d8f, edge: 0x9ff0e3, size: 34 });
    this.tweens.add({ targets: run, scale: 1.04, duration: 600, yoyo: true, repeat: -1 });
    text(this, PX + 420, 214, p.repeat > 1 ? `MY PROGRAM  (REPEAT ×${p.repeat})` : 'MY PROGRAM', 20, p.repeat > 1 ? '#ffd166' : '#9ad1ff');
  }

  private setProg(next: Cmd[]) {
    this.prog = next;
    this.hintAt = -1;
    wipPut('code', { ...keepValue('code', () => ({ seed: 0, level: this.level, prog: [] as Cmd[] })), prog: next });
    this.refresh();
  }

  /** The program's slots: his commands, empty slots for the room left, and the one being run lit up. */
  private refresh(active = -1) {
    this.slots.forEach((o) => o.destroy());
    this.slots = [];
    const p = this.puzzle;
    const x = PX + 420;
    const rowH = Math.min(64, 360 / p.maxCmds);
    const g = this.add.graphics();
    this.slots.push(g);
    if (p.repeat > 1) {
      // A bracket round the whole program: it all runs again and again.
      g.lineStyle(5, 0xffd166, 1);
      const top = 240;
      const bottom = 240 + p.maxCmds * rowH;
      g.strokeRoundedRect(x - 150, top - 6, 300, bottom - top + 12, 14);
      this.slots.push(text(this, x, bottom + 26, `🔁 runs ${p.repeat} times`, 20, '#ffd166'));
    }
    for (let i = 0; i < p.maxCmds; i++) {
      const y = 240 + i * rowH + rowH / 2;
      const c = this.prog[i];
      const lit = i === active;
      const hint = i === this.hintAt;
      g.fillStyle(lit ? 0xffd166 : c ? 0x1d3b6a : 0x0b1830, 1).fillRoundedRect(x - 140, y - rowH / 2 + 4, 280, rowH - 8, 10);
      g.lineStyle(hint ? 5 : 2, hint ? 0xef476f : 0x35e0ff, hint ? 1 : 0.6).strokeRoundedRect(x - 140, y - rowH / 2 + 4, 280, rowH - 8, 10);
      this.slots.push(text(this, x - 118, y, String(i + 1), 18, lit ? '#07101f' : '#6f89b5'));
      if (c) this.slots.push(text(this, x + 10, y, cmdText(c), 24, lit ? '#07101f' : '#ffffff'));
    }
  }

  private placeDrone(x: number, y: number, dir: number) {
    this.drone.setPosition(this.cx(x), this.cy(y));
    this.droneArrow.setText(ARROWS[dir]);
  }

  private run() {
    if (this.running) return;
    const p = this.puzzle;
    if (!this.prog.length) {
      sfx.buzz();
      toast(this, PX + 420, 300, 'Add a command first!', '#ff9f9f', 24);
      return;
    }
    this.running = true;
    this.hintAt = -1;
    this.trail.clear();
    this.placeDrone(p.start[0], p.start[1], p.dir);
    const result = runProgram(p, this.prog);
    let i = 1;
    const step = () => {
      const s = result.steps[i];
      if (!s) {
        this.finish(result);
        return;
      }
      const prev = result.steps[i - 1];
      this.refresh(s.cmd);
      this.droneArrow.setText(ARROWS[s.dir]);
      if (s.x !== prev.x || s.y !== prev.y) {
        this.trail.lineStyle(8, 0x7ff7ff, 0.8).lineBetween(this.cx(prev.x), this.cy(prev.y), this.cx(s.x), this.cy(s.y));
        sfx.tick();
      }
      i++;
      this.tweens.add({ targets: this.drone, x: this.cx(s.x), y: this.cy(s.y), duration: 260, onComplete: step });
    };
    step();
  }

  private finish(result: Run) {
    const p = this.puzzle;
    this.refresh();
    if (result.reached) {
      this.win();
      return;
    }
    this.misses++;
    sfx.buzz();
    const last = result.steps[result.steps.length - 1];
    if (result.crash) {
      // Bump toward the bug (or the edge), and back.
      const [bx, by] = result.crash;
      this.tweens.add({ targets: this.drone, x: (this.cx(last.x) + this.cx(bx)) / 2, y: (this.cy(last.y) + this.cy(by)) / 2, duration: 120, yoyo: true });
      this.cameras.main.shake(160, 0.006);
    }
    const why = result.crash
      ? (p.walls.some(([x, y]) => x === result.crash![0] && y === result.crash![1]) ? 'BUMP! It flew into a bug.' : 'BUMP! It flew off the edge of the grid.')
      : result.passed ? 'Too far! It flew right over the switch.' : 'It stopped before it reached the switch.';
    // Where his program first differs from one that works.
    const sol = p.solution;
    const same = (a?: Cmd, b?: Cmd) => !!a && !!b && a.op === b.op && (a.op !== 'fwd' || a.n === (b as { n: number }).n);
    const diff = sol.findIndex((c, k) => !same(this.prog[k], c));
    if (this.misses >= 3) {
      this.shown = true;
      this.say('HERE\'S ONE WAY', `${why} Try this: ${sol.map(cmdText).join(', then ')}${p.repeat > 1 ? ` (it runs ${p.repeat} times)` : ''}. Build it and press RUN!`, '#ffd166');
    } else if (this.misses === 2 && diff >= 0) {
      this.hintAt = Math.min(diff, p.maxCmds - 1);
      const c = sol[diff];
      this.say('LOOK AT THE RED BOX', `${why} Command ${diff + 1} is where it goes wrong. ${c.op === 'fwd' ? 'Count the squares from there.' : 'Which way does it need to turn there?'}`, '#ffb3b3');
      this.refresh();
    } else {
      this.say('NOT YET!', `${why} The blue trail shows where it went. Fix your program and RUN it again.`, '#ffb3b3');
    }
    this.time.delayedCall(900, () => {
      this.placeDrone(p.start[0], p.start[1], p.dir);
      this.running = false;
    });
  }

  private win() {
    const s = save();
    const solo = this.misses === 0;
    sfx.success();
    sfx.transform();
    recordSkill('coding', solo);
    s.guide = { ...(s.guide ?? {}), 'code-level': nextLevel(this.puzzle.level, solo, this.shown), code: (s.guide?.code ?? 0) + 1 };
    persist();
    wipDrop('code');
    this.say('SWITCH FLIPPED ✓', 'Your program worked! The way into the internet is open.', '#06d6a0');
    const pad = this.add.circle(this.cx(this.puzzle.goal[0]), this.cy(this.puzzle.goal[1]), 10, 0x06d6a0, 0.6).setDepth(4);
    this.tweens.add({ targets: pad, scale: 14, alpha: 0, duration: 900 });
    this.time.delayedCall(1000, () => {
      panel(this, W / 2, 400, 640, 300, 0x0b2a2a, 0x06d6a0).setDepth(20);
      const t = text(this, W / 2, 310, 'YOU\'RE IN!', 60, '#06d6a0').setStroke('#000000', 8).setDepth(21).setScale(0.3);
      this.tweens.add({ targets: t, scale: 1, duration: 300, ease: 'Back.easeOut' });
      text(this, W / 2, 380, 'Your scout drone is coming along to help.', 24, '#cfe8ff').setDepth(21);
      const go = button(this, W / 2, 470, 360, 84, 'Pick a robot! 🚀', () => this.scene.start('Pick', { missionId: this.missionId, alert: true, special: true }), {
        fill: 0x2a9d8f, edge: 0x9ff0e3, size: 30,
      }).setDepth(21);
      this.tweens.add({ targets: go, scale: 1.05, duration: 500, yoyo: true, repeat: -1 });
    });
  }
}
