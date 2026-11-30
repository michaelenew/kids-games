import Phaser from 'phaser';
import { COLORS, FONT } from '../art';
import { REGIONS, forgeScene, lookFromSave } from '../armor';
import { Showcase } from '../three/showcase';
import { BAYS } from '../skills/bays';
import { getStage } from '../three/stage';
import {
  BOTS, BUILD_COST, GADGET_IDS, type BotId, type GadgetId, type GearId, activeBot, botData, botName, botsUnlocked, egyptUnlocked,
  fullyUpgraded, gadgetInfo, gadgetOf, gearInfo, hasSeen, markSeen, save, setActiveBot, superLabUnlocked,
} from '../state';
import { W, button, dialog, scrapBadge, text } from '../ui/widgets';

const ROMAN = ['', 'I', 'II', 'III'];
const BENCH_SCENE: Record<GearId, string> = { armor: 'ArmorBench', blaster: 'BlasterBench', boots: 'BootsBench' };
const STORY: Record<BotId, Record<GearId, string>> = {
  bolt: {
    armor: 'Bolt on plates so hits hurt less.',
    blaster: 'Cut a longer barrel for bigger shots.',
    boots: 'Pump up springs to jump higher.',
  },
  jet: {
    armor: 'Forge hull plates so hits hurt less.',
    blaster: 'Cut new cannon barrels for bigger shots.',
    boots: 'Pump up the afterburners to roll past shots.',
  },
  titan: {
    armor: 'Build brick walls, row by row.',
    blaster: 'Cut new rivet barrels for bigger shots.',
    boots: 'Pump up the treads so its digger arm swats shots.',
  },
  sub: {
    armor: 'Share hull tiles out into equal rows.',
    blaster: 'Cut new torpedo tubes for bigger shots.',
    boots: 'Fuel the jet fins to dash past shots.',
  },
  rover: {
    armor: 'Forge dust-proof panels so hits hurt less.',
    blaster: 'Cut a longer laser barrel for bigger shots.',
    boots: 'Fuel the boosters to dash past shots.',
  },
  voyager: {
    armor: 'Forge gold-foil panels so hits hurt less.',
    blaster: 'Cut a longer laser barrel for bigger shots.',
    boots: 'Fuel the thrusters to dash past shots.',
  },
  webb: {
    armor: 'Forge sun-shield panels so hits hurt less.',
    blaster: 'Cut a longer laser barrel for bigger shots.',
    boots: 'Fuel the thrusters to dash past shots.',
  },
  nova: {
    armor: 'Forge star armor so hits hurt less.',
    blaster: 'Cut a longer flare barrel for bigger shots.',
    boots: 'Fuel the comet jets to dash past shots.',
  },
  pixel: {
    armor: 'Forge armor blocks so hits hurt less.',
    blaster: 'Cut a longer blaster barrel for bigger shots.',
    boots: 'Charge the speed chips to dash past shots.',
  },
  heli: {
    armor: 'Forge feather-light panels so hits hurt less.',
    blaster: 'Cut a longer laser barrel for bigger shots.',
    boots: 'Fuel the boosters to dash past shots.',
  },
  astro: {
    armor: 'Forge space armor plates so hits hurt less.',
    blaster: 'Cut new star-blaster barrels for bigger shots.',
    boots: 'Fuel the jet pack to dash past shots.',
  },
  stealth: {
    armor: 'Charge cloak cells: equal parts, lit just right.',
    blaster: 'Cut new pulse barrels for bigger shots.',
    boots: 'Charge the cloak emitter so shots pass through.',
  },
  tank: {
    armor: 'Forge heavy tank plates so hits hurt less.',
    blaster: 'Cut new cannon barrels for bigger shots.',
    boots: 'Fuel the rocket boosters to dash past shots.',
  },
};
const TAB = (b: BotId) => BOTS[b].tab;

/** Robots whose Super Lab is open. */
const labBots = (s = save()) => botsUnlocked(s).filter((b) => superLabUnlocked(b, s));

/**
 * The upgrade benches. Once STRIKER (the jet) has joined, a menu at the top
 * picks which robot to work on; the newest robot is the one picked by default.
 */
export class EngineeringScene extends Phaser.Scene {
  /** Showing the Super Lab (STRIKER's one-mission gadgets) instead of the benches. */
  private lab = false;

  constructor() {
    super('Engineering');
  }

  init(data?: { lab?: boolean }) {
    this.lab = !!data?.lab && labBots().length > 0;
  }

  create() {
    const s = save();
    if (this.lab) {
      this.createLab();
      return;
    }
    const bot = activeBot(s);
    const gear = botData(bot, s).gear;
    // Each bench shows the robot wearing that bench's next upgrade.
    const gears: GearId[] = ['armor', 'blaster', 'boots'];
    new Showcase(getStage(this.game.canvas), gears.map((g, i) => {
      const look = lookFromSave(s, bot);
      if (g === 'armor') {
        const next = Math.min(3, look.armor + 1) as 1 | 2 | 3;
        for (const r of REGIONS) look.plates![r] = { mark: next, damage: 0 };
      } else if (look[g] < 3) look[g] = (look[g] + 1) as 1 | 2 | 3;
      return { look, x: 230 + i * 410, y: bot === 'jet' ? 380 : 400, height: 220, spin: 0.6, yaw: 0.5 + i };
    }));
    this.add.graphics().fillStyle(0x0b0f1a, 0.75).fillRect(0, 0, W, 122).fillStyle(0xf77f00, 1).fillRect(0, 120, W, 6);

    const twoBots = botsUnlocked(s).length > 1;
    text(this, W / 2, twoBots ? 42 : 60, 'ENGINEERING ZONE', twoBots ? 44 : 56, '#ffd166').setStroke('#6a040f', 10);
    scrapBadge(this, W - 180, 60, s.scrap);
    button(this, 105, 60, 170, 64, '◀ Garage', () => this.scene.start('Garage'), { size: 26, fill: 0x3d4458 });

    if (twoBots || labBots(s).length > 0) this.botMenu(bot);

    gears.forEach((g, i) => this.station(bot, g, gear[g], 230 + i * 410));

    if (fullyUpgraded(bot, s) && !hasSeen(`maxed-${bot}`)) {
      dialog(this, [
        { who: 'sprocket', text: `WOW! ${botName(bot, s)} is FULLY UPGRADED! Every bench is at Mark III.` },
        { who: 'sprocket', text: `That opens the ⚡ SUPER LAB for ${botName(bot, s)}: giant gadgets you can build again and again. Tap it up top!` },
      ], () => markSeen(`maxed-${bot}`));
    } else if (!hasSeen('engineering-intro')) {
      dialog(this, [
        { who: 'sprocket', text: 'This is my favorite place! Each bench builds one kind of upgrade.' },
        { who: 'sprocket', text: 'Building takes scrap, and a little brain power. Pick whatever you like!' },
      ], () => markSeen('engineering-intro'));
    } else if (bot === 'astro' && !hasSeen('engineering-astro')) {
      dialog(this, [
        { who: 'sprocket', text: 'ASTRO\'s benches! Space armor, a star blaster and a jet pack.' },
        { who: 'sprocket', text: 'It\'s all stuff you know how to build already. Show the new robot what you can do!' },
      ], () => markSeen('engineering-astro'));
    } else if (bot === 'stealth' && !hasSeen('engineering-stealth')) {
      dialog(this, [
        { who: 'sprocket', text: 'PHANTOM\'s benches! Cloak cells, a pulse blaster and a cloak emitter.' },
        { who: 'sprocket', text: 'Cloak cells are new: you cut power bars into EQUAL parts and light some up. That\'s FRACTIONS!' },
      ], () => markSeen('engineering-stealth'));
    } else if (bot === 'sub' && !hasSeen('engineering-sub')) {
      dialog(this, [
        { who: 'sprocket', text: 'TRIDENT\'s benches! Hull tiles, torpedoes and jet fins.' },
        { who: 'sprocket', text: 'The hull bay is new: you share tiles out into equal rows. That\'s DIVIDING!' },
      ], () => markSeen('engineering-sub'));
    } else if (bot === 'tank' && !hasSeen('engineering-tank')) {
      dialog(this, [
        { who: 'sprocket', text: 'RHINO\'s benches! Heavy tank plates, a big cannon and rocket boosters.' },
        { who: 'sprocket', text: 'It\'s all stuff you already know how to build. Show RHINO what you can do!' },
      ], () => markSeen('engineering-tank'));
    } else if (bot === 'titan' && !hasSeen('engineering-titan')) {
      dialog(this, [
        { who: 'sprocket', text: 'TITAN\'s benches! Its armor isn\'t plates, it\'s BRICK WALLS.' },
        { who: 'sprocket', text: 'Walls are built in rows. Rows of bricks are where multiplying comes in!' },
      ], () => markSeen('engineering-titan'));
    } else if (twoBots && !hasSeen('engineering-jet')) {
      dialog(this, [
        { who: 'sprocket', text: 'STRIKER has its own benches: hull armor, wing cannons and afterburners!' },
        { who: 'sprocket', text: 'STRIKER flies the Egypt missions. Tap BOLT up top any time to upgrade BOLT instead.' },
      ], () => markSeen('engineering-jet'));
    }
  }

  /** Big tabs: the robots, and (once found) the Super Lab. In the lab, the robot tabs pick whose gadgets. */
  private botMenu(bot: BotId) {
    const lab = labBots().length > 0;
    // The Moon base's builder gets a tab once he has landed there.
    const base = save().levelsDone.includes('moon-land');
    // Once the Moon is won, the base is the starship: its dock takes the tab.
    const dock = save().levelsDone.includes('siege-final');
    // In the solar system, the current set's vehicle bay takes the tab.
    const bay = [...BAYS].reverse().find((b) => save().levelsDone.includes(b.after));
    const tabs: { id: BotId | 'lab' | 'base' | 'dock' | 'bay'; label: string; fill: number; edge: number }[] = [
      ...botsUnlocked().map((b) => ({ id: b, label: `${TAB(b).icon} ${botName(b)}`, fill: TAB(b).fill, edge: TAB(b).edge })),
      ...(lab ? [{ id: 'lab' as const, label: '⚡ SUPER LAB', fill: 0x7b2cbf, edge: 0xe0aaff }] : []),
      ...(base && !dock ? [{ id: 'base' as const, label: '🌕 MOON BASE', fill: 0x3a4a66, edge: 0xcfe8ff }] : []),
      ...(dock && !bay ? [{ id: 'dock' as const, label: '🚀 STARSHIP', fill: 0x1f4f6a, edge: 0x9ff0ff }] : []),
      ...(bay ? [{ id: 'bay' as const, label: `🔧 ${bay.vehicle.toUpperCase()}`, fill: 0x3a4a7a, edge: 0xffe28a }] : []),
    ];
    // The tabs share the space right of the Garage button.
    const left = 200;
    const slot = Math.min(240, (W - left - 20) / tabs.length);
    const w = slot - 16;
    const x0 = tabs.length * slot < W - 2 * left ? W / 2 - (tabs.length * slot) / 2 : left;
    tabs.forEach((t, i) => {
      const x = x0 + slot * (i + 0.5);
      const on = t.id === 'lab' ? this.lab : t.id === bot;
      const b = button(this, x, 92, w, 46, t.label, () => {
        if (on) return;
        if (t.id === 'base') {
          this.scene.start('BaseBuilder', {});
          return;
        }
        if (t.id === 'dock') {
          this.scene.start('StarshipDock', {});
          return;
        }
        if (t.id === 'bay') {
          if (bay) this.scene.start('VehicleBay', { bay: bay.id });
          return;
        }
        if (t.id === 'lab') {
          if (!labBots().includes(bot)) setActiveBot(labBots()[0]);
          this.scene.restart({ lab: true });
          return;
        }
        setActiveBot(t.id);
        // In the lab, switching robots stays in the lab when that robot has one.
        this.scene.restart({ lab: this.lab && labBots().includes(t.id) });
      }, { fill: on ? t.fill : 0x2b2f3a, edge: on ? t.edge : 0x5c677d, size: 22 });
      if (!on) b.label.setColor('#9aa3b5');
      // With lots of robots the tabs get narrow: keep each label on one line, shrunk to fit.
      b.label.setWordWrapWidth(null);
      if (b.label.width > w - 14) b.label.setScale((w - 14) / b.label.width);
    });
  }

  /**
   * The Super Lab: over-the-top gadgets for the robot picked up top. One per
   * robot at a time, good for one mission, then it blows off and he can build
   * another, as often as he likes.
   */
  private createLab() {
    const s = save();
    const bot = labBots(s).includes(activeBot(s)) ? activeBot(s) : labBots(s)[0];
    setActiveBot(bot, s);
    new Showcase(getStage(this.game.canvas), GADGET_IDS.map((g, i) => ({
      look: { ...lookFromSave(s, bot), gadget: g }, x: 165 + i * 317, y: bot === 'jet' ? 380 : 400, height: 190, spin: 0.6, yaw: 0.5 + i,
    })));
    this.add.graphics().fillStyle(0x0b0f1a, 0.75).fillRect(0, 0, W, 122).fillStyle(0x7b2cbf, 1).fillRect(0, 120, W, 6);
    text(this, W / 2, 42, 'ENGINEERING ZONE', 44, '#ffd166').setStroke('#6a040f', 10);
    scrapBadge(this, W - 180, 60, s.scrap);
    button(this, 105, 60, 170, 64, '◀ Garage', () => this.scene.start('Garage'), { size: 26, fill: 0x3d4458 });
    this.botMenu(bot);
    GADGET_IDS.forEach((g, i) => this.gadgetCard(bot, g, 165 + i * 317));
    if (bot !== 'jet' && !hasSeen('super-lab-all')) {
      dialog(this, [
        { who: 'sprocket', text: `Super gadgets for ${botName(bot, s)}! They're so powerful they blow off after one mission.` },
        { who: 'sprocket', text: 'Tap a robot up top to see its gadgets. Build one before a mission, and watch it blow off at the end!' },
      ], () => markSeen('super-lab-all'));
    } else if (!hasSeen('super-lab')) {
      dialog(this, [
        { who: 'sprocket', text: 'The alien tech from the jungle ruins! With it I can build SUPER gadgets for STRIKER.' },
        { who: 'sprocket', text: 'They\'re so powerful they burn out after one mission. But you can always build another!' },
      ], () => markSeen('super-lab'));
    }
  }

  private gadgetCard(bot: BotId, g: GadgetId, x: number) {
    const s = save();
    const info = gadgetInfo(bot, g);
    const have = gadgetOf(bot, s);
    const built = have === g;
    const other = have && !built ? gadgetInfo(bot, have).title : null;
    const afford = s.scrap >= info.cost;
    const card = this.add.graphics();
    card.fillStyle(0x0b0f1a, 0.55).fillRoundedRect(x - 150, 140, 300, 520, 20);
    card.fillStyle(0x0b0f1a, 0.85).fillRoundedRect(x - 150, 430, 300, 230, { tl: 0, tr: 0, bl: 20, br: 20 });
    card.lineStyle(4, built ? 0x06d6a0 : 0xc77dff, 1).strokeRoundedRect(x - 150, 140, 300, 520, 20);
    text(this, x, 170, info.title.toUpperCase(), 26, '#e0aaff').setStroke('#000000', 6);
    this.add.text(x, 500, `${info.perk}\n${info.story}`, {
      fontFamily: FONT, fontSize: '18px', color: COLORS.text, align: 'center', wordWrap: { width: 270 },
    }).setOrigin(0.5);
    if (built) {
      text(this, x, 605, 'READY! ✓\nfor the next mission', 22, '#06d6a0');
      return;
    }
    const label = other ? 'One at a time' : afford ? `BUILD (${info.cost} scrap)` : `Need ${info.cost - s.scrap} more`;
    const b = button(this, x, 605, 260, 70, label, () => {
      const gear: GearId = info.bench === 'BlasterBench' ? 'blaster' : info.bench === 'ArmorBench' ? 'armor' : 'boots';
      this.scene.start('Trader', {
        gear, mark: 2, label: info.title,
        then: { key: info.bench, data: { gear, mark: 2, practice: false, gadget: g } },
      });
    }, { fill: 0x7b2cbf, edge: 0xe0aaff, disabled: !!other || !afford, size: 22 });
    if (!other && afford) this.tweens.add({ targets: b, scale: 1.04, duration: 600, yoyo: true, repeat: -1 });
  }

  private station(bot: BotId, gear: GearId, mark: number, x: number) {
    const s = save();
    const info = gearInfo(bot)[gear];
    const maxed = mark >= 3;
    const next = (mark + 1) as 1 | 2 | 3;
    const cost = maxed ? 0 : BUILD_COST[next];
    const afford = s.scrap >= cost;

    const card = this.add.graphics();
    card.fillStyle(0x0b0f1a, 0.55).fillRoundedRect(x - 190, 140, 380, 520, 20);
    card.fillStyle(0x0b0f1a, 0.85).fillRoundedRect(x - 190, 410, 380, 250, { tl: 0, tr: 0, bl: 20, br: 20 });
    card.lineStyle(4, maxed ? 0x06d6a0 : TAB(bot).card, 1).strokeRoundedRect(x - 190, 140, 380, 520, 20);
    text(this, x, 170, `${info.title.toUpperCase()} BENCH`, info.title.length > 10 ? 26 : 30, '#ffffff').setStroke('#000000', 6);

    // Mark pips.
    for (let m = 1; m <= 3; m++) {
      this.add.circle(x - 50 + (m - 1) * 50, 432, 13, m <= mark ? 0x06d6a0 : 0x3d4458).setStrokeStyle(3, 0xffffff, 0.6);
    }

    if (maxed) {
      text(this, x, 490, `Mark III built!\n${info.perks[3]}`, 22, '#06d6a0', { wordWrap: { width: 340 } });
      button(this, x, 600, 320, 80, 'Practice\n+3 scrap', () =>
        this.scene.start(BENCH_SCENE[gear], { gear, mark: 3, practice: true }), { fill: 0x3d4458, size: 26 });
      return;
    }

    this.add
      .text(x, 502, `Mark ${ROMAN[next]}: ${info.perks[next]}\n${STORY[bot][gear]}`, {
        fontFamily: FONT, fontSize: '19px', color: COLORS.text, align: 'center', wordWrap: { width: 350 },
      })
      .setOrigin(0.5);

    const label = afford ? `BUILD  (${cost} scrap)` : `Need ${cost - s.scrap} more scrap`;
    const b = button(this, x, 600, 320, 80, label, () => {
      // Armor is built plate by plate in the forge.
      // First buy the power core from the junk trader (money), then build.
      // TITAN's armor is brick walls, built in the wall yard.
      const then = gear === 'armor'
        ? { key: forgeScene(bot), data: { mode: 'build', mark: next } }
        : { key: BENCH_SCENE[gear], data: { gear, mark: next, practice: false } };
      if (egyptUnlocked()) this.scene.start('Trader', { gear, mark: next, then });
      else this.scene.start(then.key, then.data);
    }, {
      fill: 0x2a9d8f, edge: 0x9ff0e3, disabled: !afford, size: 26,
    });
    if (afford) this.tweens.add({ targets: b, scale: 1.04, duration: 600, yoyo: true, repeat: -1 });
  }
}
