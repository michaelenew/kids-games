import Phaser from 'phaser';
import { sfx } from '../audio';
import {
  type ElapsedJob, type FracCmpJob, type MeasureJob, type RoundJob, type Times10Job,
  clockDigits, clockText, measureAnswer,
} from '../skills/galaxy';
import { type Frame, GOOD, type JobOptions, frame } from './jobs';
import { button, text, toast } from './widgets';

/**
 * The screens for the galaxy's problems (see skills/galaxy.ts). Like the ones
 * in ui/jobs.ts: each works in `o.area` with the keypad on the right, says what
 * to do through `o.say`, and calls `o.onDone(solo, skill)` once.
 *
 * 'guided' shows the picture and asks the steps one at a time; 'solo' is the
 * bare question, a miss brings the picture back, and three misses show the answer.
 */

const end = (scene: Phaser.Scene, f: Frame, o: JobOptions, solo: boolean, skill: string, ms = 1700) =>
  scene.time.delayedCall(ms, () => { f.destroy(); o.onDone(solo, skill); });

// ---- Rounding -----------------------------------------------------------------------------------

/** A number line from `lo` to `hi` with the halfway mark; the dot for `n` drops in when asked. */
function roundLine(scene: Phaser.Scene, f: Frame, j: RoundJob, y: number) {
  const x0 = f.work.left + 40;
  const w = f.work.w - 80;
  const g = f.add(scene.add.graphics());
  g.lineStyle(4, 0xffffff, 1).lineBetween(x0, y, x0 + w, y);
  for (let k = 0; k <= 10; k++) {
    const x = x0 + (k / 10) * w;
    const big = k === 0 || k === 10;
    g.lineStyle(big ? 5 : k === 5 ? 4 : 2, k === 5 ? 0xffd166 : 0xffffff, 1).lineBetween(x, y - (big ? 22 : k === 5 ? 18 : 10), x, y + (big ? 22 : k === 5 ? 18 : 10));
  }
  f.add(text(scene, x0, y + 48, String(j.lo), 30, '#9ad1ff'));
  f.add(text(scene, x0 + w, y + 48, String(j.hi), 30, '#9ad1ff'));
  f.add(text(scene, x0 + w / 2, y + 44, `${j.lo + j.to / 2}\nhalfway`, 16, '#ffd166'));
  const x = x0 + ((j.n - j.lo) / j.to) * w;
  const dot = f.add(scene.add.circle(x, y - 90, 13, 0x4cf0ff).setStrokeStyle(3, 0xffffff));
  const tag = f.add(text(scene, x, y - 124, String(j.n), 26, '#4cf0ff'));
  scene.tweens.add({ targets: dot, y, duration: 450, ease: 'Bounce.easeOut' });
  scene.tweens.add({ targets: tag, y: y - 34, duration: 450, ease: 'Bounce.easeOut' });
}

function roundScreen(scene: Phaser.Scene, j: RoundJob, o: JobOptions) {
  const f = frame(scene, o.area);
  const cx = f.work.left + f.work.w / 2;
  f.add(text(scene, cx, f.work.top + 52, String(j.n), 64, '#ffd166').setStroke('#000000', 6));
  f.add(text(scene, cx, f.work.top + 100, j.what, 18, '#9ad1ff'));
  let helped = o.help === 'guided';
  let misses = 0;
  const line = () => roundLine(scene, f, j, f.work.top + 270);
  if (helped) line();
  const q = `Round ${j.n} to the nearest ${j.to === 10 ? 'TEN' : 'HUNDRED'}.`;
  o.say(`ABOUT HOW MANY? (NEAREST ${j.to})`, helped ? `${q} It sits between ${j.lo} and ${j.hi}. Which one is it closer to?` : q);
  f.openPad((v) => {
    if (v === j.answer) {
      sfx.success();
      const half = j.n - j.lo === j.to / 2;
      o.say(`${j.n} → ${j.answer} ✓`, half ? `Right in the middle rounds UP: ${j.answer}.` : `${j.n} is closer to ${j.answer} than to ${j.answer === j.lo ? j.hi : j.lo}.`, GOOD);
      end(scene, f, o, misses === 0, 'rounding');
      return;
    }
    misses++;
    f.flashWrong();
    if (!helped) {
      helped = true;
      line();
      o.say('LOOK AT THE LINE', `${j.n} sits between ${j.lo} and ${j.hi}. Is it before or after halfway? Type the end it is closer to.`);
      return;
    }
    if (misses >= 3) {
      o.say('IT\'S…', `${j.n} rounds to ${j.answer}`, '#ffd166');
      end(scene, f, o, false, 'rounding', 1900);
      return;
    }
    o.say('WHICH END IS CLOSER?', v !== j.lo && v !== j.hi ? `The answer is one of the two ends: ${j.lo} or ${j.hi}.` : `Halfway is ${j.lo + j.to / 2}. Before halfway rounds DOWN; halfway or past it rounds UP.`, '#ffd166');
  }, 4);
}

// ---- Comparing fractions -----------------------------------------------------------------------------

/** A fraction written the school way: top, a line, bottom. */
function stacked(scene: Phaser.Scene, f: Frame, x: number, y: number, top: string, bottom: string, color = '#ffffff') {
  const t = f.add(text(scene, x, y - 22, top, 36, color));
  const g = f.add(scene.add.graphics());
  g.lineStyle(4, 0xffffff, 1).lineBetween(x - 22, y, x + 22, y);
  f.add(text(scene, x, y + 24, bottom, 36, color));
  return t;
}

/** A power bar cut into `d` equal parts with `n` lit. */
function fracBar(scene: Phaser.Scene, f: Frame, x: number, y: number, w: number, n: number, d: number, color: number) {
  const g = f.add(scene.add.graphics());
  for (let k = 0; k < d; k++) {
    g.fillStyle(k < n ? color : 0x1d2b53, 1).fillRect(x + (k * w) / d + 2, y, w / d - 4, 44);
  }
  g.lineStyle(3, 0xffffff, 0.9).strokeRect(x, y - 2, w, 48);
}

function fracCmpScreen(scene: Phaser.Scene, j: FracCmpJob, o: JobOptions) {
  const f = frame(scene, o.area);
  const cx = f.work.left + f.work.w / 2;
  const barX = f.work.left + 110;
  const barW = f.work.w - 140;
  const missing = j.ask === 'missing';
  stacked(scene, f, f.work.left + 56, f.work.top + 92, String(j.a[0]), String(j.a[1]), '#4cf0ff');
  const bTop = stacked(scene, f, f.work.left + 56, f.work.top + 232, missing ? '?' : String(j.b[0]), String(j.b[1]), '#ffd166');
  let helped = o.help === 'guided';
  let misses = 0;
  let drawn = false;
  const bars = () => {
    if (drawn) return;
    drawn = true;
    fracBar(scene, f, barX, f.work.top + 70, barW, j.a[0], j.a[1], 0x4cf0ff);
    // For the missing number the second bar is cut but dark: he counts how many parts reach as far.
    fracBar(scene, f, barX, f.work.top + 210, barW, missing ? 0 : j.b[0], j.b[1], 0xffd166);
    if (missing) {
      const g = f.add(scene.add.graphics());
      const x = barX + (j.a[0] / j.a[1]) * barW;
      g.lineStyle(3, 0xef476f, 1).lineBetween(x, f.work.top + 60, x, f.work.top + 266);
    }
  };
  if (helped || missing) bars();
  const tip = j.why === 'parts' ? 'The parts are the same size, so more parts lit is MORE.'
    : j.why === 'size' ? 'Cut into MORE parts, each part is SMALLER. So the bigger bottom number is the smaller fraction.'
      : 'Different numbers can light up the SAME amount of the bar. Then they are equal.';
  const done = (solo: boolean) => {
    sfx.success();
    bars();
    o.say(`${j.a[0]}/${j.a[1]} ${j.sign} ${j.b[0]}/${j.b[1]} ✓`, tip, GOOD);
    end(scene, f, o, solo, 'fraccmp', 2100);
  };
  if (missing) {
    o.say('EQUAL FRACTIONS', `The two bars must light up to the same place (the red line). ${j.a[0]}/${j.a[1]} = how many ${j.b[1]}ths?`);
    f.openPad((v) => {
      if (v === j.answer) {
        bTop.setText(String(j.answer));
        fracBar(scene, f, barX, f.work.top + 210, barW, j.b[0], j.b[1], 0xffd166);
        done(misses === 0);
        return;
      }
      misses++;
      f.flashWrong();
      if (misses >= 3) {
        o.say('IT\'S…', `${j.a[0]}/${j.a[1]} = ${j.b[0]}/${j.b[1]}`, '#ffd166');
        end(scene, f, o, false, 'fraccmp', 1900);
        return;
      }
      o.say('COUNT THE PARTS', `Count the yellow bar's parts up to the red line. How many is that?`, '#ffd166');
    }, 1);
    return;
  }
  o.say('WHICH IS MORE?', helped ? `Look at how much of each bar is lit. Is ${j.a[0]}/${j.a[1]} less than, equal to, or more than ${j.b[0]}/${j.b[1]}? Tap the sign.` : `Is ${j.a[0]}/${j.a[1]} less than, equal to, or more than ${j.b[0]}/${j.b[1]}? Tap the sign.`);
  const names = { '<': 'is LESS than', '=': 'is EQUAL to', '>': 'is MORE than' } as const;
  (['<', '=', '>'] as const).forEach((sg, i) => {
    f.add(button(scene, cx - 150 + i * 150, f.work.top + f.work.h - 70, 130, 86, sg, () => {
      if (sg === j.sign) {
        done(misses === 0);
        return;
      }
      misses++;
      sfx.buzz();
      if (!helped) {
        helped = true;
        bars();
        o.say('LOOK AT THE BARS', `Which bar is lit further along? ${tip}`, '#ffd166');
        return;
      }
      if (misses >= 3) {
        bars();
        o.say('IT\'S…', `${j.a[0]}/${j.a[1]} ${names[j.sign]} ${j.b[0]}/${j.b[1]}`, '#ffd166');
        end(scene, f, o, false, 'fraccmp', 2100);
        return;
      }
      toast(scene, cx, f.work.top + f.work.h - 140, `Not "${names[sg].toLowerCase()}". Look again!`, '#ff9f9f', 22);
      o.say('LOOK AT THE BARS', tip, '#ffd166');
    }, { fill: 0x1f6feb, size: 48 }));
  });
}

// ---- Elapsed time --------------------------------------------------------------------------------------

/** What's typed on the keypad as a time: 345 is 3:45. */
const typedClock = (t: string) => (t.length <= 2 ? t : `${t.slice(0, -2)}:${t.slice(-2)}`);

function elapsedScreen(scene: Phaser.Scene, j: ElapsedJob, o: JobOptions) {
  const f = frame(scene, o.area);
  const cx = f.work.left + f.work.w / 2;
  const dur = j.end - j.start;
  const cross = j.hops.length > 1;
  const oclock = j.start - (j.start % 60) + 60;
  const askEnd = j.ask === 'end';
  // Two digital clocks.
  const clock = (x: number, label: string, t: string, color: string) => {
    const g = f.add(scene.add.graphics());
    g.fillStyle(0x000000, 0.7).fillRoundedRect(x - 80, f.work.top + 44, 160, 74, 12);
    g.lineStyle(3, Phaser.Display.Color.HexStringToColor(color).color, 1).strokeRoundedRect(x - 80, f.work.top + 44, 160, 74, 12);
    f.add(text(scene, x, f.work.top + 26, label, 18, color));
    return f.add(text(scene, x, f.work.top + 81, t, 44, color));
  };
  clock(cx - 110, 'START', clockText(j.start), '#4cf0ff');
  const endText = clock(cx + 110, 'END', askEnd ? '?' : clockText(j.end), '#ffd166');
  if (askEnd) f.add(text(scene, cx, f.work.top + 138, `takes ${dur} minutes`, 20, '#ffffff'));
  // The time line: start, the o'clock in between (if it crosses one), and the end.
  const y = f.work.top + 290;
  const x0 = f.work.left + 50;
  const w = f.work.w - 100;
  const xOf = (t: number) => x0 + ((t - j.start) / dur) * w;
  const g = f.add(scene.add.graphics());
  g.lineStyle(4, 0xffffff, 1).lineBetween(x0 - 16, y, x0 + w + 16, y);
  // A small tick every 5 minutes, to count along.
  g.lineStyle(2, 0xffffff, 0.7);
  for (let t = Math.ceil(j.start / 5) * 5; t <= j.end; t += 5) g.lineBetween(xOf(t), y - 8, xOf(t), y + 8);
  const mark = (t: number, label: string, color: string) => {
    g.lineStyle(4, Phaser.Display.Color.HexStringToColor(color).color, 1).lineBetween(xOf(t), y - 16, xOf(t), y + 16);
    return f.add(text(scene, xOf(t), y + 36, label, 22, color));
  };
  mark(j.start, clockText(j.start), '#4cf0ff');
  if (cross) mark(oclock, clockText(oclock), '#ffffff');
  const endMark = mark(j.end, askEnd ? '?' : clockText(j.end), '#ffd166');
  const hopLabels: Phaser.GameObjects.Text[] = [];
  const hop = (from: number, to: number, label: string) => {
    const arc = f.add(scene.add.graphics());
    arc.lineStyle(3, 0x06d6a0, 1);
    const xa = xOf(from);
    const xb = xOf(to);
    new Phaser.Curves.QuadraticBezier(new Phaser.Math.Vector2(xa, y - 18), new Phaser.Math.Vector2((xa + xb) / 2, y - 92), new Phaser.Math.Vector2(xb, y - 18)).draw(arc);
    const t = f.add(text(scene, (xa + xb) / 2, y - 72, label, 22, '#06d6a0'));
    hopLabels.push(t);
    return t;
  };
  let hopsDrawn = false;
  const drawHops = () => {
    if (hopsDrawn) return;
    hopsDrawn = true;
    if (cross) {
      hop(j.start, oclock, '? min');
      hop(oclock, j.end, '? min');
    } else hop(j.start, j.end, askEnd ? `${dur} min` : '? min');
  };

  // The amounts to type, in order (see the shop screen): on his own only the last one, until a miss.
  type Stage = { label: string; ask: string; answer: number; clock?: boolean; done(): void };
  const stages: Stage[] = [];
  const whole = askEnd
    ? `${j.what} starts at ${clockText(j.start)} and takes ${dur} minutes. When does it end? (Type 3 4 5 for 3:45.)`
    : `${j.what} starts at ${clockText(j.start)} and ends at ${clockText(j.end)}. How many minutes is that?`;
  if (!cross) {
    stages.push({ label: askEnd ? 'WHEN DOES IT END?' : 'HOW LONG?', ask: whole, answer: j.answer, clock: askEnd, done: () => { if (hopLabels[0]) hopLabels[0].setText(`${dur} min`); } });
  } else {
    stages.push({
      label: 'STEP 1: TO THE O\'CLOCK', ask: `From ${clockText(j.start)} to ${clockText(oclock)}: how many minutes?`, answer: j.hops[0],
      done: () => hopLabels[0]?.setText(`${j.hops[0]} min`),
    });
    if (askEnd) {
      stages.push({
        label: 'STEP 2: WHAT\'S LEFT', ask: `It takes ${dur} minutes in all, and ${j.hops[0]} are used up getting to ${clockText(oclock)}. How many minutes are left?`, answer: j.hops[1],
        done: () => hopLabels[1]?.setText(`${j.hops[1]} min`),
      });
      stages.push({ label: 'STEP 3: THE END TIME', ask: `${clockText(oclock)} and ${j.hops[1]} minutes more. What time is that? (Type 3 4 5 for 3:45.)`, answer: clockDigits(j.end), clock: true, done: () => undefined });
    } else {
      stages.push({
        label: 'STEP 2: PAST THE O\'CLOCK', ask: `From ${clockText(oclock)} to ${clockText(j.end)}: how many minutes?`, answer: j.hops[1],
        done: () => hopLabels[1]?.setText(`${j.hops[1]} min`),
      });
      stages.push({ label: 'STEP 3: ADD THE HOPS', ask: `${j.hops[0]} + ${j.hops[1]} = how many minutes in all?`, answer: dur, done: () => undefined });
    }
  }
  let stepped = o.help === 'guided' || stages.length === 1;
  let i = stepped ? 0 : stages.length - 1;
  let misses = 0;
  if (o.help === 'guided') drawHops();
  const pad = () => {
    const st = stages[i];
    f.openPad(check, st.clock ? 4 : 3, st.clock ? typedClock : undefined);
  };
  const ask = () => {
    const st = stages[i];
    if (!stepped) o.say(askEnd ? 'WHEN DOES IT END?' : 'HOW LONG?', whole);
    else o.say(st.label, st.ask);
    pad();
  };
  function check(v: number) {
    const st = stages[i];
    if (v === st.answer) {
      st.done();
      if (i < stages.length - 1) {
        sfx.success();
        i++;
        ask();
        return;
      }
      sfx.success();
      endText.setText(clockText(j.end));
      endMark.setText(clockText(j.end));
      o.say(askEnd ? `IT ENDS AT ${clockText(j.end)} ✓` : `${dur} MINUTES ✓`, `${clockText(j.start)} to ${clockText(j.end)} is ${dur} minutes.`, GOOD);
      end(scene, f, o, misses === 0, 'elapsed', 1900);
      return;
    }
    misses++;
    f.flashWrong();
    drawHops();
    if (!stepped) {
      stepped = true;
      i = 0;
      toast(scene, cx, f.work.top + f.work.h - 40, `Let's do it in ${stages.length} steps!`, '#ffd166', 28);
      ask();
      return;
    }
    if (misses >= 3) {
      o.say('IT\'S…', askEnd ? `It ends at ${clockText(j.end)}` : `${dur} minutes`, '#ffd166');
      end(scene, f, o, false, 'elapsed', 2000);
      return;
    }
    o.say(st.label, `${st.ask} Count on by 5s along the line.`, '#ffd166');
  }
  ask();
}

// ---- Multiplying by tens --------------------------------------------------------------------------------

function times10Screen(scene: Phaser.Scene, j: Times10Job, o: JobOptions) {
  const f = frame(scene, o.area);
  const cx = f.work.left + f.work.w / 2;
  const product = j.a * j.tens * 10;
  const fact = j.missing ? `? × ${j.tens * 10} = ${product}` : `${j.a} × ${j.tens * 10} = ?`;
  f.add(text(scene, cx, f.work.top + 46, fact, 52, '#ffd166').setStroke('#000000', 6));
  let helped = o.help === 'guided';
  let misses = 0;
  let drawn = false;
  const rods = () => {
    if (drawn) return;
    drawn = true;
    // `a` rows, each with `tens` rods of ten cells.
    const rowH = Math.min(46, (f.work.h - 150) / j.a);
    const rodW = Math.min(74, (f.work.w - 110) / j.tens - 6);
    const x0 = cx - (j.tens * (rodW + 6)) / 2 - 20;
    const g = f.add(scene.add.graphics());
    for (let r = 0; r < j.a; r++) {
      const y = f.work.top + 96 + r * rowH;
      for (let c = 0; c < j.tens; c++) {
        const x = x0 + c * (rodW + 6);
        g.fillStyle(0x4cf0ff, 1).fillRoundedRect(x, y, rodW, rowH - 8, 4);
        g.lineStyle(1, 0x0b1022, 0.8);
        for (let k = 1; k < 10; k++) g.lineBetween(x + (k * rodW) / 10, y, x + (k * rodW) / 10, y + rowH - 8);
      }
      f.add(scene.add.text(x0 + j.tens * (rodW + 6) + 6, y + (rowH - 8) / 2, String((r + 1) * j.tens * 10), { fontFamily: 'Arial', fontSize: '20px', fontStyle: 'bold', color: '#ffd166' }).setOrigin(0, 0.5));
    }
    f.add(text(scene, cx, f.work.top + f.work.h - 26, j.tens === 1 ? `each rod is 10   ·   ${j.a} rods` : `each rod is 10   ·   ${j.a} rows of ${j.tens} rods`, 18, '#9ad1ff'));
  };
  if (helped) rods();
  const trick = j.tens === 1 ? `${j.a} tens is ${product}: times ten puts a zero on the end.` : `${j.a} × ${j.tens} = ${j.a * j.tens}, so ${j.a} × ${j.tens} TENS = ${j.a * j.tens} tens = ${product}.`;
  o.say('TIMES TENS', j.missing
    ? `How many ${j.tens * 10}s make ${product}?`
    : !helped ? `${j.a} groups of ${j.tens * 10}. How many in all?`
      : j.tens === 1 ? `${j.a} ten-rods. Count by 10s. How many in all?` : `${j.a} rows of ${j.tens} ten-rods. First think ${j.a} × ${j.tens}. That many TENS is…?`);
  f.openPad((v) => {
    if (v === j.answer) {
      sfx.success();
      o.say(`${j.a} × ${j.tens * 10} = ${product} ✓`, trick, GOOD);
      end(scene, f, o, misses === 0, 'times10', 1900);
      return;
    }
    misses++;
    f.flashWrong();
    if (!helped) {
      helped = true;
      rods();
      o.say('COUNT THE TEN-RODS', j.missing ? `Count by ${j.tens * 10}s down the rows until you reach ${product}. How many rows?` : `Count by ${j.tens * 10}s down the rows. Or: ${j.a} × ${j.tens}, then that many tens.`);
      return;
    }
    if (misses >= 3) {
      o.say('IT\'S…', trick, '#ffd166');
      end(scene, f, o, false, 'times10', 2200);
      return;
    }
    // A common slip: the fact without the zero.
    if (!j.missing && v === j.a * j.tens) o.say('ALMOST!', `${v} is how many TENS there are. ${v} tens is…?`, '#ffd166');
  }, 3);
}

// ---- Weight and volume -----------------------------------------------------------------------------------

/** A kitchen-scale dial from 0 to `max` grams: a labelled half circle with a needle. */
function dial(scene: Phaser.Scene, f: Frame, j: MeasureJob, cx: number, cy: number, r: number) {
  const g = f.add(scene.add.graphics());
  g.fillStyle(0xf4f1de, 1).slice(cx, cy, r, Math.PI, 0, false).fillPath();
  g.lineStyle(5, 0x8d99ae, 1).beginPath().arc(cx, cy, r, Math.PI, 0, false).strokePath();
  const every = j.max <= 200 ? 50 : 100;
  for (let v = 0; v <= j.max; v += j.tick) {
    const a = Math.PI + (v / j.max) * Math.PI;
    const big = v % every === 0;
    const r1 = r - (big ? 26 : v % (every / 2) === 0 ? 18 : 11);
    g.lineStyle(big ? 4 : 2, 0x1a1423, 1).lineBetween(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1, cx + Math.cos(a) * (r - 3), cy + Math.sin(a) * (r - 3));
    // The two ends sit on the base line: lift their labels clear of it.
    if (big) f.add(text(scene, cx + Math.cos(a) * (r - 46), cy + Math.sin(a) * (r - 46) - (v === 0 || v === j.max ? 14 : 0), String(v), 17, '#1a1423'));
  }
  const a = Math.PI + (j.value / j.max) * Math.PI;
  g.lineStyle(6, 0xc1121f, 1).lineBetween(cx, cy, cx + Math.cos(a) * (r - 30), cy + Math.sin(a) * (r - 30));
  g.fillStyle(0xc1121f, 1).fillCircle(cx, cy, 10);
  f.add(text(scene, cx, cy + 26, 'grams (g)', 18, '#9ad1ff'));
}

/** A beaker from 0 to `max` mL, marked every `tick`, filled to the reading. */
function beaker(scene: Phaser.Scene, f: Frame, j: MeasureJob, cx: number, top: number, h: number) {
  const w = 150;
  const g = f.add(scene.add.graphics());
  const yOf = (v: number) => top + h - (v / j.max) * h;
  g.fillStyle(0x4cc9f0, 0.75).fillRect(cx - w / 2, yOf(j.value), w, yOf(0) - yOf(j.value));
  g.lineStyle(5, 0xffffff, 1).strokeRect(cx - w / 2, top - 14, w, h + 14);
  for (let v = j.tick; v <= j.max; v += j.tick) {
    const big = v % 200 === 0;
    g.lineStyle(big ? 4 : 2, 0xffffff, 1).lineBetween(cx - w / 2, yOf(v), cx - w / 2 + (big ? 44 : v % 100 === 0 ? 30 : 18), yOf(v));
    if (big) f.add(scene.add.text(cx - w / 2 - 10, yOf(v), String(v), { fontFamily: 'Arial', fontSize: '18px', color: '#ffffff' }).setOrigin(1, 0.5));
  }
  f.add(text(scene, cx, top + h + 22, 'milliliters (mL)', 18, '#9ad1ff'));
}

function measureScreen(scene: Phaser.Scene, j: MeasureJob, o: JobOptions) {
  const f = frame(scene, o.area);
  const cx = f.work.left + f.work.w / 2;
  let misses = 0;
  if (j.ask === 'unit') {
    const [c0, c1] = j.choices!;
    const wet = j.unit === 'mL' || j.unit === 'L';
    f.add(text(scene, cx, f.work.top + 80, wet ? '🧪' : '⚖', 60));
    f.add(text(scene, cx, f.work.top + 160, j.thing!, 34, '#ffd166', { wordWrap: { width: f.work.w - 30 } }));
    const tip = wet
      ? 'A milliliter is a few drops. A liter is a big bottle (1,000 milliliters).'
      : 'A gram is about a paperclip. A kilogram is about a big book (1,000 grams).';
    o.say('WHICH UNIT FITS?', `Would you measure ${j.thing} in ${c0.split(' ')[0]} or ${c1.split(' ')[0]}? ${o.help === 'guided' ? tip : ''}`);
    [c0, c1].forEach((c, i) => {
      f.add(button(scene, cx, f.work.top + 250 + i * 90, Math.min(360, f.work.w - 30), 74, c, () => {
        if (i === j.answer) {
          sfx.success();
          o.say(`${c.toUpperCase()} ✓`, tip, GOOD);
          end(scene, f, o, misses === 0, 'measure', 2000);
          return;
        }
        misses++;
        sfx.buzz();
        o.say('THINK ABOUT ITS SIZE', tip, '#ffd166');
        if (misses >= 2) end(scene, f, o, false, 'measure', 2200);
      }, { fill: i === 0 ? 0x1f6feb : 0x8a3ab9, size: 26 }));
    });
    return;
  }
  const answer = measureAnswer(j);
  const word = { g: 'grams', kg: 'kilograms', mL: 'milliliters', L: 'liters' }[j.unit];
  let tip = '';
  if (j.ask === 'scale') {
    dial(scene, f, j, cx, f.work.top + 300, Math.min(190, f.work.w / 2 - 20));
    tip = `Each little mark is ${j.tick} grams.`;
    o.say('READ THE SCALE', o.help === 'guided' ? `How many grams does the star rock weigh? ${tip}` : 'How many grams does the star rock weigh?');
  } else if (j.ask === 'beaker') {
    beaker(scene, f, j, cx, f.work.top + 60, f.work.h - 130);
    tip = `Each mark is ${j.tick} milliliters.`;
    o.say('READ THE BEAKER', o.help === 'guided' ? `How many milliliters of coolant are in the beaker? ${tip}` : 'How many milliliters of coolant are in the beaker?');
  } else {
    f.add(text(scene, cx, f.work.top + 150, j.text!, 24, '#ffffff', { wordWrap: { width: f.work.w - 40 }, lineSpacing: 6 }));
    tip = `Write it as a sum: ${j.sum}.`;
    o.say('WEIGH IT UP', `Work it out, then type how many ${word}.`);
  }
  f.openPad((v) => {
    if (v === answer) {
      sfx.success();
      o.say(`${answer} ${word.toUpperCase()} ✓`, j.ask === 'story' ? `${j.sum} = ${answer} ${word}` : `It reads ${answer} ${word}.`, GOOD);
      end(scene, f, o, misses === 0, 'measure');
      return;
    }
    misses++;
    f.flashWrong();
    if (misses >= 3) {
      o.say('IT\'S…', j.ask === 'story' ? `${j.sum} = ${answer} ${word}` : `${answer} ${word}`, '#ffd166');
      end(scene, f, o, false, 'measure', 2000);
      return;
    }
    o.say('LOOK CLOSELY', j.ask === 'story' ? tip : `${tip} Find the last number it passed, then count on.`, '#ffd166');
  }, 4);
}

/** Run one galaxy problem. */
export function runGalaxyJob(scene: Phaser.Scene, j: RoundJob | FracCmpJob | ElapsedJob | Times10Job | MeasureJob, o: JobOptions): void {
  switch (j.kind) {
    case 'round': return roundScreen(scene, j, o);
    case 'fraccmp': return fracCmpScreen(scene, j, o);
    case 'elapsed': return elapsedScreen(scene, j, o);
    case 'times10': return times10Screen(scene, j, o);
    case 'measure': return measureScreen(scene, j, o);
  }
}
