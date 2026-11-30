import Phaser from 'phaser';
import * as THREE from 'three';
import { music, sfx } from '../audio';
import { type BaySet, bayById, bayParts, nextBayPart } from '../skills/bays';
import { bumpGuide, guideCount, persist, rampDone, rampOf, recordSkill, save, setOver, setTotal } from '../state';
import { missionById } from '../three/missions';
import { RIDES } from '../three/rides';
import { Showcase } from '../three/showcase';
import { getStage, px2w, py2w } from '../three/stage';
import { ADD3_LEVEL, type Help, runJob } from '../ui/jobs';
import { rungInfo } from '../skills/ramp';
import { button, dialog, panel, text } from '../ui/widgets';
import { keepValue, newSeed, seededRandom, wipDrop, wipPut } from '../wip';
import { launchMission, readyThenGo } from './launch';

/**
 * A solar-system vehicle bay (see skills/bays.ts): one part of this set's
 * vehicle at a time, each part a few problems of the set's new idea (screens
 * in ui/jobs.ts). The part turns on a stand on the left; the finished vehicle
 * shows up, part by part, in the set's missions.
 *
 * Help: the first two problems of each kind are walked through (the one-off
 * extensions, eighths and length differences, just the first), and from a
 * part's level 3 on he starts on his own. A miss brings the help back.
 */

interface BayData {
  bay: string;
  then?: string;
}

const LEFT = 570;
const RIGHT = 1255;
const CX = (LEFT + RIGHT) / 2;
const AREA = { x: CX, y: 468, w: RIGHT - LEFT, h: 470 };

export class VehicleBay extends Phaser.Scene {
  private bay!: BaySet;
  private then?: string;
  private part = 0;
  private jobIndex = 0;
  private total = 0;
  private seeds: number[] = [];
  private pips: Phaser.GameObjects.Arc[] = [];
  private stepLabel!: Phaser.GameObjects.Text;
  private task!: Phaser.GameObjects.Text;

  constructor() {
    super('VehicleBay');
  }

  init(data: BayData) {
    this.bay = bayById(data.bay);
    this.then = data.then;
    this.jobIndex = 0;
    this.pips = [];
  }

  create() {
    const s = save();
    music('calm');
    const next = nextBayPart(this.bay, s);
    this.part = next ?? Math.max(0, Math.min(this.bay.parts.length - 1, bayParts(this.bay, s) - 1));
    // Building a part: that part on the stand. Nothing to build: the whole vehicle so far.
    this.showPart(this.part, next === undefined ? bayParts(this.bay, s) : undefined);
    button(this, 95, 46, 160, 60, '◀ Garage', () => this.scene.start('Garage'), { size: 24, fill: 0x3d4458 });
    if (next === undefined) {
      this.status();
      return;
    }
    const part = this.bay.parts[next];
    // Work in progress (see wip.ts): back after quitting, he carries on at the same job,
    // and every job keeps its numbers (a seed for each).
    const kept = keepValue(this.wipSlot(next), () => ({ index: 0, seeds: part.jobs.map(() => newSeed()) }));
    this.jobIndex = Math.min(kept.index, part.jobs.length - 1);
    // How many of the part's jobs to ask this time (fewer when he's struggling: skills/stamina.ts).
    this.total = setTotal(part.jobs.length, this.jobIndex);
    this.seeds = kept.seeds;
    text(this, CX, 46, `${this.bay.title} · ${part.name.toUpperCase()}`, 34, this.bay.color).setStroke('#000000', 8);
    for (let i = 0; i < this.total; i++) {
      const x = CX + (i - (this.total - 1) / 2) * 100;
      this.pips.push(this.add.circle(x, 92, 10, 0x3d4458).setStrokeStyle(2, 0xffffff, 0.6));
    }
    const card = this.add.graphics();
    card.fillStyle(0x10203a, 0.96).fillRoundedRect(LEFT, 112, RIGHT - LEFT, 110, 16);
    card.lineStyle(3, Phaser.Display.Color.HexStringToColor(this.bay.color).color, 0.9).strokeRoundedRect(LEFT, 112, RIGHT - LEFT, 110, 16);
    this.stepLabel = text(this, CX, 132, '', 19, '#ffd166');
    this.task = text(this, CX, 178, '', 22, '#ffffff', { wordWrap: { width: RIGHT - LEFT - 30 } });
    const key = `bay-${this.bay.id}-${next}`;
    if (!s.seen.includes(key)) {
      s.seen.push(key);
      persist();
      dialog(this, this.bay.intros[next].map((t) => ({ who: 'sprocket' as const, text: t })), () => this.startJob());
    } else {
      this.startJob();
    }
  }

  private showPart(part: number, whole?: number) {
    const stage = getStage(this.game.canvas);
    new Showcase(stage, []);
    const holder = new THREE.Group();
    holder.position.set(px2w(285), py2w(630), 0);
    // Parts come in all shapes (a tall mast, a long flat hull), so fit each one
    // to the stand: about 560 px across as it turns, at most 380 px tall.
    const ride = RIDES[this.bay.ride];
    const ship = whole !== undefined ? ride.build(whole) : undefined;
    const model = ship ? ship.root : ride.partModel(part);
    const box = new THREE.Box3().setFromObject(model);
    const size = box.getSize(new THREE.Vector3());
    const across = Math.hypot(size.x, size.z) || 1;
    const k = Math.min(px2w(560) / across, px2w(380) / (size.y || 1));
    const center = box.getCenter(new THREE.Vector3());
    model.position.set(-center.x, -box.min.y, -center.z);
    const fit = new THREE.Group();
    fit.scale.setScalar(k);
    fit.add(model);
    holder.add(fit);
    holder.traverse((o) => (o.castShadow = (o as THREE.Mesh).isMesh));
    stage.content.add(holder);
    holder.rotation.y = 0.6;
    let t = 0;
    stage.onUpdate((dt) => {
      t += dt;
      holder.rotation.y += dt * 0.4;
      ship?.update(dt, t);
    });
  }

  private say(label: string, ask: string, color = '#ffffff') {
    this.stepLabel.setText(label);
    this.task.setText(ask).setColor(color).setScale(1.06);
    this.tweens.add({ targets: this.task, scale: 1, duration: 200, ease: 'Back.easeOut' });
  }

  private startJob() {
    const part = this.bay.parts[this.part];
    const kind = part.jobs[this.jobIndex];
    this.pips.forEach((p, i) => p.setFillStyle(i < this.jobIndex ? 0x06d6a0 : i === this.jobIndex ? 0xffd166 : 0x3d4458));
    const once = kind === 'ruler8' || kind === 'fracdiff';
    // A times table that's new at this part (the 8s, the 9s) is walked through the first time, whatever the part's level.
    const newTable = (kind === 'times6' || kind === 'times7' || kind === 'times8' || kind === 'times9') && guideCount(`job-${kind}`) < 1;
    let help: Help = kind === 'mixed' ? 'solo' : newTable ? 'guided'
      : once ? (guideCount(`job-${kind}`) < 1 ? 'guided' : 'solo')
        : part.level >= 3 ? 'solo' : guideCount(`job-${kind}`) < 2 ? 'guided' : 'solo';
    let level = part.level;
    // Adding three numbers and word problems follow the difficulty ramp (skills/ramp.ts):
    // the numbers, the number of steps, and whether it's broken down.
    if (kind === 'add3') {
      const ramp = rampOf('column');
      help = rungInfo('column', ramp).breakdown ? 'guided' : 'solo';
      level = ADD3_LEVEL[ramp.rung];
    } else if (kind === 'story') {
      const ramp = rampOf('story');
      help = rungInfo('story', ramp).breakdown ? 'guided' : 'solo';
      level = ramp.rung === 0 ? 0 : part.level;
    }
    const rng = seededRandom(this.seeds[this.jobIndex] ?? newSeed());
    runJob(this, kind, {
      area: AREA, help, level,
      say: (l, t, c) => this.say(l, t, c),
      onDone: (solo, skill) => {
        recordSkill(skill, solo);
        const rampKind = skill === 'wordproblems' ? 'story' : skill === 'add3' || skill === 'written' ? 'column' : null;
        if (rampKind) rampDone(rampKind, solo);
        bumpGuide(`job-${kind}`);
        this.jobIndex++;
        if (!setOver(this.jobIndex, this.total)) {
          wipPut(this.wipSlot(this.part), { index: this.jobIndex, seeds: this.seeds });
          this.startJob();
        } else this.partDone();
      },
    }, rng);
  }

  private wipSlot(part: number) {
    return `bay:${this.bay.id}:${part}`;
  }

  private partDone() {
    wipDrop(this.wipSlot(this.part));
    const s = save();
    this.pips.forEach((p) => p.setFillStyle(0x06d6a0));
    s.rides = { ...(s.rides ?? {}), [this.bay.ride]: Math.max(bayParts(this.bay, s), this.part + 1) };
    persist();
    sfx.success();
    sfx.transform();
    panel(this, CX, 400, RIGHT - LEFT, 380);
    const t = text(this, CX, 280, `${this.bay.parts[this.part].name.toUpperCase()} BUILT!`, 42, '#06d6a0').setStroke('#000000', 7).setScale(0.3);
    this.tweens.add({ targets: t, scale: 1, duration: 300, ease: 'Back.easeOut' });
    text(this, CX, 350, `It's on the ${this.bay.vehicle} now, ready for the next mission!`, 24, '#cfe8ff', { wordWrap: { width: RIGHT - LEFT - 60 } });
    this.checklist(400);
    const next = this.then;
    if (next) {
      button(this, CX - 160, 520, 290, 80, 'To the mission!', () => {
        if (missionById(next).pick) this.scene.start('Pick', { missionId: next });
        else readyThenGo(this, next, () => launchMission(this, next));
      }, { fill: 0x2a9d8f, edge: 0x9ff0e3 });
      button(this, CX + 160, 520, 260, 80, 'Garage', () => this.scene.start('Garage'), { fill: 0x3d4458 });
    } else {
      button(this, CX, 520, 300, 80, 'To the Garage', () => this.scene.start('Garage'), { fill: 0x2a9d8f, edge: 0x9ff0e3 });
    }
  }

  private status() {
    const s = save();
    text(this, CX, 46, this.bay.title, 40, this.bay.color).setStroke('#000000', 8);
    panel(this, CX, 360, RIGHT - LEFT, 360);
    const all = bayParts(this.bay, s) >= this.bay.parts.length;
    text(this, CX, 230, all ? `THE ${this.bay.vehicle.toUpperCase()} IS COMPLETE!` : 'All built for now!', 34, '#06d6a0').setStroke('#000000', 6);
    this.checklist(300);
    text(this, CX, 470, all ? 'Every part is on.' : 'Win the next mission to build the next part.', 24, '#cfe8ff');
  }

  private checklist(y: number) {
    const s = save();
    const line = this.bay.parts.map((p, i) => `${i < bayParts(this.bay, s) ? '✓' : '☐'} ${p.name}`).join('    ');
    text(this, CX, y, line, 18, '#ffffff', { wordWrap: { width: RIGHT - LEFT - 40 } });
  }
}
