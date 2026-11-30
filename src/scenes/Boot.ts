import Phaser from 'phaser';
import { makeWorldTextures } from '../art';
import { plateTarget } from '../armor';
import { DEV, DEV_PARAMS, GUEST, GUEST_BOT, GUEST_MISSION } from '../guest';
import { BOT_ORDER, type BotId, type SaveData, botData, freshSave, persist, save } from '../state';
import { MISSIONS, isSpecial } from '../three/missions';
import { REGIONS } from '../three/robot';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create() {
    makeWorldTextures(this);
    this.anims.create({
      key: 'rustbot-walk',
      frames: [{ key: 'rustbot0' }, { key: 'rustbot1' }],
      frameRate: 6,
      repeat: -1,
    });
    if (GUEST) {
      // A guest visit from Unicorn Rancher: straight into the mission with her robot.
      const s = save();
      setUpGuest(s, GUEST_BOT);
      persist();
      this.scene.start('Invasion', { missionId: GUEST_MISSION, alert: true, bot: GUEST_BOT, guest: true });
      return;
    }
    if (DEV) {
      this.devJump();
      return;
    }
    this.scene.start('Title');
  }

  /** A dev jump (see guest.ts): everything unlocked on a throwaway save, then straight to a mission or a screen. */
  private devJump() {
    const s = save();
    const keep = DEV_PARAMS.has('keep');
    if (!keep) {
      for (const k of Object.keys(s)) delete (s as unknown as Record<string, unknown>)[k];
      Object.assign(s, freshSave());
      const upto = DEV_PARAMS.get('upto');
      const end = upto ? MISSIONS.findIndex((m) => m.id === upto) : -1;
      s.levelsDone = MISSIONS.slice(0, end < 0 ? MISSIONS.length : end).map((m) => m.id);
      s.seen.push('garage-intro', 'pick-intro', 'alert-pick');
      s.special = { done: 3, plays: 0, netDone: Number(DEV_PARAMS.get('net') ?? 3) };
      s.scrap = 500;
      const parts = Number(DEV_PARAMS.get('parts') ?? 5);
      s.rides = { rover: parts, miner: parts, icesub: parts, hover: parts, shuttle: parts, rocket: parts, cruiser: parts };
      s.ship = 5;
      s.base = 8;
      const mark = Number(DEV_PARAMS.get('mark') ?? 3) as 0 | 1 | 2 | 3;
      for (const b of BOT_ORDER) if (mark > 0) setUpGuest(s, b, mark as 1 | 2 | 3);
    }
    const bot = (DEV_PARAMS.get('bot') ?? 'bolt') as BotId;
    s.bot = bot;
    const g = DEV_PARAMS.get('gadget');
    if (g) s.gadgets = { [bot]: g as 'mega' };
    persist();
    const what = DEV_PARAMS.get('dev') ?? '';
    if (what.startsWith('scene:')) {
      this.scene.start(what.slice(6), JSON.parse(DEV_PARAMS.get('data') ?? '{}'));
      return;
    }
    const m = MISSIONS.find((x) => x.id === what);
    if (m && !DEV_PARAMS.has('alert')) {
      s.levelsDone = s.levelsDone.filter((id) => id !== what);
      if (m.pick) s.picks = { ...(s.picks ?? {}), [what]: bot };
      persist();
      this.scene.start('Invasion', { missionId: what });
      return;
    }
    if (m || isSpecial(what)) this.scene.start('Invasion', { missionId: what, alert: true, bot });
    else this.scene.start('Garage');
  }
}

/** The guest's robot: fully upgraded and armored, so it looks its coolest. */
function setUpGuest(s: SaveData, bot: BotId, mark: 1 | 2 | 3 = 3): void {
  const d = botData(bot, s);
  d.gear = { armor: mark, blaster: mark, boots: mark };
  d.armor = {};
  for (const r of REGIONS) {
    const max = plateTarget(Math.random, mark, r);
    d.armor[r] = { mark, max, hp: max };
  }
  s.bot = bot;
}
