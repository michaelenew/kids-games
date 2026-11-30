import { type BotId, save } from '../state';
import type { Line } from '../ui/widgets';

/**
 * Arcade missions as data. The camera rides along `path` (the robot's feet),
 * and `steps` play in order: move along the path, stop for a wave, talk, etc.
 * Positions along the path are given by control-point index, so `to: 3`
 * means "move until the 4th path point".
 */

export type AlienKind = 'skimmer' | 'krawler' | 'raider';

export interface Spawn {
  kind: AlienKind;
  /** Seconds after the step starts. */
  at: number;
  /** Where it comes from. */
  from: 'left' | 'right' | 'above' | 'roofL' | 'roofR' | 'behindL' | 'behindR' | 'ahead';
  /** Optional tougher version (more health). */
  elite?: boolean;
}

export type Vehicle = 'ship' | 'foot' | 'car' | 'jet';

export type Step =
  | { kind: 'move'; to: number; speed: number; vehicle: Vehicle; spawns?: Spawn[] }
  | { kind: 'wave'; banner: string; spawns: Spawn[] }
  | { kind: 'say'; lines: Line[] }
  | { kind: 'drop'; to: number }
  | { kind: 'transform'; to: 'car' | 'robot' | 'jet' }
  /**
   * The next robot takes over: STRIKER swoops in for BOLT (the first Egypt
   * mission); TITAN drops in for STRIKER (the first canyon mission).
   */
  | { kind: 'swap' }
  /** Reinforcements: a second robot from his collection joins in and fights alongside. */
  | { kind: 'reinforce' }
  | { kind: 'boss'; banner: string };

export interface Mission {
  id: string;
  title: string;
  blurb: string;
  path: [number, number, number][];
  highway?: boolean;
  /** Path fractions where buildings stand back to make open plazas. */
  plazas?: [number, number][];
  steps: Step[];
  /** Where the boss stands (boss missions). */
  boss?: [number, number, number];
  /** Where it happens (default the city). */
  env?: 'city' | 'desert' | 'jungle' | 'canyon' | 'arctic' | 'ocean' | 'volcano' | 'moon' | 'space' | import('./worlds').WorldId;
  /** Who flies it (default BOLT). A mission with a swap starts with `swapFrom` and ends with this one. */
  bot?: BotId;
  /** Who starts a hand-over mission (default BOLT). */
  swapFrom?: BotId;
  /**
   * A ride: he stands on the deck of a vehicle he built (vehicle 'ship' all the
   * way), and its turrets fight too. The path's height is the deck's height
   * above the ground, so aliens on the ground stand that far below him.
   */
  ride?: import('./rides').RideKind;
  /**
   * Base defense (the Moon): he stands guard in front of the base he built and
   * doesn't move. Walkers march in from the horizon and smash at the base's
   * front line until he stops them; the base has its own health bar.
   */
  defend?: boolean;
  /** He picks which of his robots plays it (the Counterattack missions). */
  pick?: boolean;
  /** Which column it sits in on the Garage (default: where it happens). */
  area?: 'tour' | 'siege';
  /** Skip mission control before it (the jet's story mission opens straight into the action). */
  noControl?: boolean;
  /** Boss health multiplier (default 1). */
  bossHp?: number;
  /**
   * Difficulty knobs (default 1): damage per alien shot, alien health, time
   * between alien shots (lower = more shots), and extra aliens per wave
   * (0.5 = half again as many).
   */
  dmg?: number;
  hp?: number;
  fire?: number;
  extra?: number;
  seed: number;
}

const sk = (at: number, from: Spawn['from'], elite = false): Spawn => ({ kind: 'skimmer', at, from, elite });
const kr = (at: number, from: Spawn['from'], elite = false): Spawn => ({ kind: 'krawler', at, from, elite });
const rd = (at: number, from: Spawn['from']): Spawn => ({ kind: 'raider', at, from });

/** Space: a long, gently weaving flight, high above nothing. */
const SPACE_PATH: [number, number, number][] = [[0, 30, 40], [0, 30, 0], [12, 34, -90], [-10, 30, -180], [14, 36, -270], [-8, 32, -360], [6, 30, -440], [0, 30, -500]];

/** Base defense missions: he stands at the start of the road, in front of the base, facing out. */
const DEFEND_PATH: [number, number, number][] = [[0, 0, 20], [0, 0, -20], [0, 0, -200]];

// ---- The solar system's missions (56 to 85), built from a few patterns ----------

/** A path at a height: the deck of a ride (or a flight), with the ground at 0. */
const pathAt = (y: number, long = false): [number, number, number][] => (long
  ? [[0, y, 40], [0, y, 0], [12, y, -90], [-10, y, -180], [14, y, -270], [-8, y, -360], [6, y, -440], [0, y, -500]]
  : [[0, y, 20], [0, y, -20], [10, y, -100], [-8, y, -180], [12, y, -260], [-6, y, -340], [8, y, -420], [-4, y, -500], [0, y, -560], [0, y, -590]]);

type Mix = 'ground' | 'air';

/**
 * A wave of n aliens, tougher as `tier` goes up (1 to 5). On the ground,
 * walkers jump in from the sides and saucers swoop; in the air (space,
 * high flights) it's saucers and fighters.
 */
function waveOf(n: number, tier: number, mix: Mix): Spawn[] {
  const out: Spawn[] = [];
  const sides: Spawn['from'][] = ['left', 'right', 'above'];
  for (let i = 0; i < n; i++) {
    const at = i * (0.7 - tier * 0.05);
    const elite = (i + tier) % Math.max(2, 6 - tier) === 0;
    if (mix === 'ground' && i % 3 !== 2) out.push(kr(at, i % 2 ? 'roofR' : 'roofL', elite));
    else if (mix === 'air' && i % 4 === 3) out.push(rd(at, i % 2 ? 'behindR' : 'behindL'));
    else out.push(sk(at, sides[i % 3], elite));
  }
  return out;
}

interface RideMissionSpec {
  id: string;
  title: string;
  blurb: string;
  seed: number;
  env: NonNullable<Mission['env']>;
  ride: NonNullable<Mission['ride']>;
  /** Deck height above the ground (and whether the path is the long space one). */
  y: number;
  mix: Mix;
  tier: number;
  say: string;
  /** More opening lines after Volt's (Sprocket chiming in, say). */
  more?: { who: 'volt' | 'sprocket'; text: string }[];
  banners: string[];
  /** Tuned by the test bot (see README "Difficulty is measured"). */
  dmg?: number;
  hp?: number;
  reinforce?: boolean;
  boss?: string;
}

/** A ride mission: two or three stretches with waves between, maybe reinforcements, maybe a boss. */
function rideMission(o: RideMissionSpec): Mission {
  const long = o.y >= 20;
  const last = long ? 7 : 9;
  const t = o.tier;
  const steps: Step[] = [
    { kind: 'say', lines: [{ who: 'volt', text: o.say }, ...(o.more ?? [])] },
    { kind: 'move', to: 2, speed: long ? 18 : 10, vehicle: 'ship', spawns: waveOf(2 + Math.ceil(t / 2), t, o.mix).map((sp) => ({ ...sp, at: sp.at + 1 })) },
    { kind: 'wave', banner: o.banners[0], spawns: waveOf(5 + t, t, o.mix) },
  ];
  if (o.reinforce) {
    steps.push({ kind: 'say', lines: [{ who: 'volt', text: 'There are too many! Calling in backup!' }] }, { kind: 'reinforce' });
  }
  steps.push(
    { kind: 'move', to: long ? 5 : 6, speed: long ? 18 : 10, vehicle: 'ship', spawns: waveOf(3 + Math.ceil(t / 2), t, o.mix).map((sp) => ({ ...sp, at: sp.at + 1 })) },
    { kind: 'wave', banner: o.banners[1], spawns: waveOf(6 + t, t, o.mix) },
  );
  if (o.boss) {
    steps.push({ kind: 'move', to: last, speed: long ? 16 : 8, vehicle: 'ship', spawns: waveOf(2, t, o.mix).map((sp) => ({ ...sp, at: sp.at + 1 })) }, { kind: 'boss', banner: o.boss });
  } else {
    steps.push(
      { kind: 'move', to: last - 1, speed: long ? 18 : 10, vehicle: 'ship', spawns: waveOf(2 + Math.ceil(t / 2), t, o.mix).map((sp) => ({ ...sp, at: sp.at + 1 })) },
      { kind: 'wave', banner: o.banners[2] ?? 'LAST WAVE!', spawns: waveOf(6 + t, t, o.mix) },
      { kind: 'move', to: last, speed: long ? 16 : 8, vehicle: 'ship' },
    );
  }
  const path = pathAt(o.y, long);
  const end = path[path.length - 1];
  return {
    id: o.id, title: o.title, blurb: o.blurb, seed: o.seed, env: o.env, ride: o.ride, pick: true,
    dmg: o.dmg ?? 1, hp: o.hp ?? 1.4 + t * 0.15, fire: 0.85 - t * 0.02, extra: 0.8 + t * 0.1,
    path, plazas: [[0.25, 0.4], [0.55, 0.7], [0.85, 1]],
    ...(o.boss ? { boss: [end[0], long ? end[1] - 14 : -8, end[2] - 65] as [number, number, number], bossHp: 3 } : {}),
    steps,
  };
}

interface FootMissionSpec {
  id: string;
  title: string;
  blurb: string;
  seed: number;
  env: NonNullable<Mission['env']>;
  bot: BotId;
  swapFrom?: BotId;
  tier: number;
  say: string;
  banners: string[];
  boss?: string;
  dmg?: number;
  hp?: number;
}

/** A robot's own mission: on foot, with a stretch in vehicle mode, like the volcano's. */
function footMission(o: FootMissionSpec): Mission {
  const t = o.tier;
  const steps: Step[] = [{ kind: 'say', lines: [{ who: 'volt', text: o.say }] }];
  steps.push(
    { kind: 'move', to: 2, speed: 6, vehicle: 'foot', spawns: waveOf(2, t, 'ground').map((sp) => ({ ...sp, at: sp.at + 1 })) },
    { kind: 'wave', banner: o.banners[0], spawns: waveOf(4 + t, t, 'ground') },
  );
  if (o.swapFrom) {
    steps.push(
      // A quick march with a few aliens to shoot (it used to be a minute's walk with nothing to do).
      { kind: 'move', to: 4, speed: 14, vehicle: 'foot', spawns: waveOf(3, t, 'ground').map((sp) => ({ ...sp, at: sp.at + 1 })) },
      {
        kind: 'say', lines: [
          { who: 'volt', text: 'The haze is too thick to see through! We need eyes in the sky.' },
          { who: 'sprocket', text: 'Then meet my newest robot! It\'s an astronaut AND a starfighter. ASTRO, LAUNCH!' },
        ],
      },
      { kind: 'swap' },
      { kind: 'say', lines: [{ who: 'sprocket', text: 'ASTRO can fly through anything. TITAN, go find a lake to float on!' }] },
    );
  }
  steps.push(
    { kind: 'transform', to: 'car' },
    { kind: 'move', to: 6, speed: 22, vehicle: 'car', spawns: [rd(1.5, 'behindL'), rd(3, 'behindR'), sk(4.5, 'above', t > 2), rd(6, 'behindL')] },
    { kind: 'transform', to: 'robot' },
    { kind: 'wave', banner: o.banners[1], spawns: waveOf(5 + t, t, 'ground') },
  );
  if (o.boss) steps.push({ kind: 'move', to: 8, speed: 5, vehicle: 'foot' }, { kind: 'boss', banner: o.boss });
  else steps.push({ kind: 'move', to: 8, speed: 6, vehicle: 'foot', spawns: waveOf(2, t, 'ground') }, { kind: 'wave', banner: o.banners[2] ?? 'LAST WAVE!', spawns: waveOf(5 + t, t, 'ground') }, { kind: 'move', to: 9, speed: 5, vehicle: 'foot' });
  return {
    id: o.id, title: o.title, blurb: o.blurb, seed: o.seed, env: o.env, bot: o.bot,
    ...(o.swapFrom ? { swapFrom: o.swapFrom, noControl: true } : {}),
    dmg: o.dmg ?? 1, hp: o.hp ?? 1.3 + t * 0.15, fire: 0.85 - t * 0.02, extra: 0.7 + t * 0.12,
    path: pathAt(0), plazas: [[0, 0.12], [0.45, 0.6], [0.85, 1]],
    ...(o.boss ? { boss: [0, -8, -655] as [number, number, number], bossHp: 3 } : {}),
    steps,
  };
}

const SOLAR: Mission[] = [
  // Mars: RHINO's rover. Ride on its deck across the red planet.
  rideMission({ id: 'mars-land', title: 'Invasion 56: Jezero Crater', blurb: 'Meet Perseverance, a real rover from Earth!', seed: 601, env: 'mars', ride: 'rover', y: 2.2, mix: 'ground', tier: 1, dmg: 1.15,
    say: 'We landed in Jezero Crater on Mars. Look who\'s here: PERSEVERANCE! It\'s a real rover from Earth. NASA landed it here in 2021.',
    more: [
      { who: 'sprocket', text: 'Jezero was a lake a long, long time ago. Perseverance drills rocks and keeps the best bits in little tubes, to look for signs of tiny life from back then.' },
      { who: 'volt', text: 'And its little helicopter, Ingenuity, flew on Mars! The aliens want those sample tubes. Keep them away from Perseverance!' },
    ], banners: ['RED DUNES!', 'DUST DEVILS!'] }),
  rideMission({ id: 'mars-dunes', title: 'Invasion 57: Dune Run', blurb: 'Guard Perseverance\'s sample tubes!', seed: 607, env: 'mars', ride: 'rover', y: 2.2, mix: 'ground', tier: 2, dmg: 0.63,
    say: 'Perseverance left a row of sample tubes on the ground, so a future mission can carry them home to Earth. The aliens are raiding them!',
    more: [{ who: 'sprocket', text: 'Those tubes hold rock from an old lake bed. Full speed over the dunes!' }], banners: ['DUNE RAIDERS!', 'SAND STRIKE!'] }),
  rideMission({ id: 'mars-canyon', title: 'Invasion 58: The Great Canyon', blurb: 'Down into the biggest canyon in the solar system!', seed: 613, env: 'mars', ride: 'rover', y: 2.2, mix: 'ground', tier: 3, dmg: 0.3,
    say: 'Perseverance\'s cameras spotted their base down in this canyon. It\'s way bigger than the Grand Canyon. And it\'s full of aliens!', banners: ['CANYON FLOOR!', 'CLIFF CRAWLERS!'] }),
  rideMission({ id: 'mars-storm', title: 'Invasion 59: Dust Storm', blurb: 'They took Perseverance! Follow its tracks.', seed: 617, env: 'mars', ride: 'rover', y: 2.2, mix: 'ground', tier: 4, dmg: 0.365, reinforce: true,
    say: 'Oh no! The aliens grabbed Perseverance in the dust storm! Its wheel tracks lead this way.',
    more: [{ who: 'sprocket', text: 'Six wheels make tracks you can\'t miss. Follow them, and watch out: they\'re attacking from inside the storm!' }], banners: ['IN THE STORM!', 'STORM BREAKERS!'] }),
  rideMission({ id: 'mars-olympus', title: 'Invasion 60: Olympus Mons', blurb: 'Rescue Perseverance from their walker. Boss!', seed: 619, env: 'mars', ride: 'rover', y: 2.2, mix: 'ground', tier: 5, dmg: 0.335, boss: 'MARS WALKER!',
    say: 'Olympus Mons, the biggest volcano in the solar system. Their Mars walker is holding Perseverance in a tractor beam up there!',
    more: [{ who: 'sprocket', text: 'Knock out the walker and the beam lets go. Let\'s rescue Perseverance!' }], banners: ['VOLCANO GUARDS!', 'UP THE SLOPE!'] }),
  // The asteroid belt: TITAN's mining ship, a space chase through the rocks.
  rideMission({ id: 'belt-chase', title: 'Invasion 61: Into the Belt', blurb: 'Chase them into the asteroid belt!', seed: 631, env: 'belt', ride: 'miner', y: 30, mix: 'air', tier: 1, dmg: 2.2,
    say: 'They\'re hiding in the asteroid belt. TITAN\'s mining ship can fly right through it!', banners: ['ROCK FIELD!', 'FIGHTERS!'] }),
  rideMission({ id: 'belt-mine', title: 'Invasion 62: The Mining Rocks', blurb: 'They want our ore!', seed: 641, env: 'belt', ride: 'miner', y: 30, mix: 'air', tier: 2, dmg: 1.15,
    say: 'They\'re trying to steal the ore we dug up. Protect the ship!', banners: ['ORE THIEVES!', 'ROCK RAIDERS!'] }),
  rideMission({ id: 'belt-swarm', title: 'Invasion 63: Rock Hoppers', blurb: 'A swarm in the rocks. Backup coming!', seed: 643, env: 'belt', ride: 'miner', y: 30, mix: 'air', tier: 3, dmg: 1.27, reinforce: true,
    say: 'They hop from rock to rock. Watch every side!', banners: ['ROCK HOPPERS!', 'SWARM!'] }),
  rideMission({ id: 'belt-giant', title: 'Invasion 64: The Giant Asteroid', blurb: 'Around the biggest asteroid of all!', seed: 647, env: 'belt', ride: 'miner', y: 30, mix: 'air', tier: 4, dmg: 0.6,
    say: 'That asteroid is as big as a city! Their base is on the far side.', banners: ['GIANT ROCK!', 'FAR SIDE!'] }),
  rideMission({ id: 'belt-hive', title: 'Invasion 65: The Hive Rock', blurb: 'Their hive inside an asteroid. Boss!', seed: 653, env: 'belt', ride: 'miner', y: 30, mix: 'air', tier: 5, dmg: 1.3, boss: 'ASTEROID HIVE!',
    say: 'They dug a whole hive into an asteroid. Smash it!', banners: ['HIVE GUARDS!', 'INSIDE THE ROCK!'] }),
  // Europa: TRIDENT's ice sub, under the ice of Jupiter's moon.
  rideMission({ id: 'europa-dive', title: 'Invasion 66: Under the Ice', blurb: 'Drill through the ice of Europa!', seed: 661, env: 'europa', ride: 'icesub', y: 3, mix: 'ground', tier: 1, dmg: 1.09,
    say: 'There\'s a whole ocean under Europa\'s ice! TRIDENT\'s sub just drilled through. Dive!', banners: ['ICE OCEAN!', 'DEEP DIVERS!'] }),
  rideMission({ id: 'europa-vents', title: 'Invasion 67: Hot Vents', blurb: 'Hot vents on the sea floor!', seed: 673, env: 'europa', ride: 'icesub', y: 3, mix: 'ground', tier: 2, dmg: 1.67,
    say: 'Hot water vents keep this ocean warm. And the aliens are using them!', banners: ['THE VENTS!', 'BUBBLE STORM!'] }),
  rideMission({ id: 'europa-caves', title: 'Invasion 68: Ice Caves', blurb: 'Through the ice caves!', seed: 677, env: 'europa', ride: 'icesub', y: 3, mix: 'ground', tier: 3, dmg: 0.56,
    say: 'Ice caves, glowing blue. Keep your eyes open!', banners: ['ICE CAVES!', 'CAVE CRAWLERS!'] }),
  rideMission({ id: 'europa-glow', title: 'Invasion 69: The Glow Reef', blurb: 'A glowing reef. Backup coming!', seed: 683, env: 'europa', ride: 'icesub', y: 3, mix: 'ground', tier: 4, dmg: 0.51, reinforce: true,
    say: 'A reef that glows in the dark... and it\'s swarming!', banners: ['GLOW REEF!', 'REEF SWARM!'] }),
  rideMission({ id: 'europa-depths', title: 'Invasion 70: Europa\'s Deep', blurb: 'The bottom of Europa\'s ocean. Boss!', seed: 691, env: 'europa', ride: 'icesub', y: 3, mix: 'ground', tier: 5, dmg: 0.44, boss: 'ICE KRAKEN!',
    say: 'All the way down. Something huge is waiting at the bottom!', banners: ['DEEP GUARDS!', 'THE ABYSS!'] }),
  // Titan: ASTRO joins. TITAN's hovercraft on the methane lakes, and a chase through Saturn's rings.
  footMission({ id: 'titan-land', title: 'Invasion 71: TITAN on Titan', blurb: 'TITAN lands on Saturn\'s moon Titan!', seed: 701, env: 'titan', bot: 'astro', swapFrom: 'titan', tier: 1, dmg: 3,
    say: 'Saturn\'s biggest moon is called Titan. So who else would we send? TITAN!', banners: ['ORANGE HAZE!', 'HAZE HUNTERS!'] }),
  rideMission({ id: 'titan-lakes', title: 'Invasion 72: Methane Lakes', blurb: 'Hovercraft across the lakes!', seed: 709, env: 'titan', ride: 'hover', y: 2.2, mix: 'ground', tier: 2, dmg: 0.63,
    say: 'Titan has lakes, but they aren\'t water! TITAN\'s hovercraft skims right over them.', banners: ['LAKE RAIDERS!', 'SHORE CRAWLERS!'] }),
  footMission({ id: 'titan-haze', title: 'Invasion 73: Into the Haze', blurb: 'ASTRO flies into the haze!', seed: 719, env: 'titan', bot: 'astro', tier: 3, dmg: 1.28,
    say: 'ASTRO, take the lead. Fly low through the haze!', banners: ['HAZE WALKERS!', 'DUNE FIGHT!'] }),
  rideMission({ id: 'rings-chase', title: 'Invasion 74: Saturn\'s Rings', blurb: 'Chase them through Saturn\'s rings!', seed: 727, env: 'rings', ride: 'starship', y: 30, mix: 'air', tier: 4, dmg: 2.2, reinforce: true,
    say: 'They\'re running into Saturn\'s rings! Starship, full speed!', banners: ['THE RINGS!', 'ICE STORM!'] }),
  footMission({ id: 'titan-core', title: 'Invasion 75: Titan\'s Walker', blurb: 'Their walker on Titan. Boss!', seed: 733, env: 'titan', bot: 'astro', tier: 5, dmg: 1.19, boss: 'METHANE WALKER!',
    say: 'Their Titan walker is guarding a lake of fuel. ASTRO, take it down!', banners: ['FUEL GUARDS!', 'THE LAKE SHORE!'] }),
  // Pluto: PHANTOM's stealth shuttle, sneaking up on their hideout.
  rideMission({ id: 'pluto-land', title: 'Invasion 76: Pluto', blurb: 'Sneak onto Pluto!', seed: 751, env: 'pluto', ride: 'shuttle', y: 8, mix: 'air', tier: 1, dmg: 1.68,
    say: 'Pluto! Cold, dark and very far away. Their hideout is here somewhere. Stay sneaky!', banners: ['ICE PLAINS!', 'FROST FIGHTERS!'] }),
  rideMission({ id: 'pluto-heart', title: 'Invasion 77: The Heart', blurb: 'Over Pluto\'s giant heart!', seed: 757, env: 'pluto', ride: 'shuttle', y: 8, mix: 'air', tier: 2, dmg: 0.97,
    say: 'Pluto has a giant heart-shaped plain of ice! Fly over it.', banners: ['THE HEART!', 'ICE GLIDERS!'] }),
  rideMission({ id: 'pluto-peaks', title: 'Invasion 78: Ice Mountains', blurb: 'Between the ice mountains!', seed: 761, env: 'pluto', ride: 'shuttle', y: 8, mix: 'ground', tier: 3, dmg: 0.265,
    say: 'Mountains made of ice, as tall as the Rockies. Weave between them!', banners: ['ICE PEAKS!', 'AVALANCHE!'] }),
  rideMission({ id: 'pluto-dark', title: 'Invasion 79: Pluto\'s Night', blurb: 'In the dark. Backup coming!', seed: 769, env: 'pluto', ride: 'shuttle', y: 8, mix: 'air', tier: 4, dmg: 1.5, reinforce: true,
    say: 'The Sun is just a bright star from here. It\'s so dark. Sensors on!', banners: ['IN THE DARK!', 'NIGHT RAID!'] }),
  rideMission({ id: 'pluto-base', title: 'Invasion 80: Their Hideout', blurb: 'Their hideout under the ice. Boss!', seed: 773, env: 'pluto', ride: 'shuttle', y: 8, mix: 'air', tier: 5, dmg: 1.25, boss: 'FROST WALKER!',
    say: 'Found it! Their hideout. They know we\'re here now!', banners: ['HIDEOUT GATES!', 'LAST GUARDS!'] }),
  // The Kuiper Belt: BOLT's rocket fighter, all the way to their home.
  rideMission({ id: 'kuiper-chase', title: 'Invasion 81: The Kuiper Belt', blurb: 'Past Pluto, into the Kuiper Belt!', seed: 801, env: 'kuiper', ride: 'rocket', y: 30, mix: 'air', tier: 2, dmg: 1.2,
    say: 'Past Pluto there\'s a whole belt of ice worlds. Their home is out here!', banners: ['ICE WORLDS!', 'FIGHTER SCREEN!'] }),
  rideMission({ id: 'haumea-land', title: 'Invasion 82: Haumea', blurb: 'Past the egg-shaped planet!', seed: 809, env: 'kuiper', ride: 'rocket', y: 30, mix: 'air', tier: 3, dmg: 0.6,
    say: 'Haumea! It spins so fast it\'s shaped like an egg. And it\'s their lookout post!', banners: ['LOOKOUT POST!', 'EGG PLANET!'] }),
  rideMission({ id: 'kuiper-fleet', title: 'Invasion 83: The Last Fleet', blurb: 'Their whole fleet. Everyone, help!', seed: 811, env: 'kuiper', ride: 'rocket', y: 30, mix: 'air', tier: 4, dmg: 0.8, reinforce: true,
    say: 'Their whole fleet is here. Everyone, together!', banners: ['THE LAST FLEET!', 'ALL TOGETHER!'] }),
  rideMission({ id: 'kuiper-gate', title: 'Invasion 84: The Star Gate', blurb: 'Through their giant gate!', seed: 821, env: 'kuiper', ride: 'rocket', y: 30, mix: 'air', tier: 5, dmg: 0.47,
    say: 'A giant gate, and their home is on the other side!', banners: ['GATE GUARDS!', 'THROUGH THE GATE!'] }),
  rideMission({ id: 'kuiper-home', title: 'Invasion 85: The Alien Mothership', blurb: 'Their mothership. The final battle!', seed: 823, env: 'kuiper', ride: 'rocket', y: 30, mix: 'air', tier: 5, dmg: 1.96, reinforce: true, boss: 'THE MOTHERSHIP!',
    say: 'There it is. Their mothership, the one that started it all. This is the final battle!', banners: ['MOTHERSHIP GUARDS!', 'FINAL WAVE!'] }),
];

// ---- Out of the solar system (86 on): the long road to the black hole in the middle of the galaxy ----------

const GALAXY: Mission[] = [
  // Proxima Centauri: STRIKER's star cruiser. Past Voyager 1 to the nearest star.
  rideMission({ id: 'star-voyager', title: 'Invasion 86: Voyager\'s Sky', blurb: 'Out of the solar system, past Voyager 1!', seed: 901, env: 'proxima', ride: 'cruiser', y: 30, mix: 'air', tier: 1, dmg: 1.6,
    say: 'We\'re leaving the solar system! And look: VOYAGER 1. NASA launched it in 1977, and it has been flying ever since. Nothing people have built has ever gone farther.',
    more: [
      { who: 'sprocket', text: 'It carries a GOLDEN RECORD with sounds and pictures from Earth, in case anyone out here finds it. The aliens want to grab it!' },
      { who: 'volt', text: 'Not on our watch. Keep them off Voyager!' },
    ], banners: ['GUARD VOYAGER!', 'RECORD RAIDERS!'] }),
  rideMission({ id: 'star-dark', title: 'Invasion 87: Between the Stars', blurb: 'The long dark between the stars.', seed: 907, env: 'proxima', ride: 'cruiser', y: 30, mix: 'air', tier: 2, dmg: 0.9,
    say: 'The space between stars is HUGE. Light takes over four years to get from our Sun to the next star, and light is the fastest thing there is.',
    more: [{ who: 'sprocket', text: 'Good thing STRIKER\'s cruiser has a warp engine. Comets ahead... and something hiding behind them!' }], banners: ['COMET AMBUSH!', 'OUT OF THE DARK!'] }),
  rideMission({ id: 'prox-flare', title: 'Invasion 88: The Red Star', blurb: 'Proxima Centauri is flaring! Backup coming.', seed: 911, env: 'proxima', ride: 'cruiser', y: 30, mix: 'air', tier: 3, dmg: 1.0, reinforce: true,
    say: 'PROXIMA CENTAURI: the nearest star to our Sun. It\'s a red dwarf: small, cool and red. But it throws out giant flares!',
    more: [{ who: 'sprocket', text: 'The aliens are using the flares for cover. Shields up!' }], banners: ['FLARE RIDERS!', 'STAR STORM!'] }),
  rideMission({ id: 'prox-b', title: 'Invasion 89: Proxima b', blurb: 'A real planet around another star!', seed: 919, env: 'proxima', ride: 'cruiser', y: 30, mix: 'air', tier: 4, dmg: 0.55,
    say: 'That planet is PROXIMA B. It\'s real: astronomers found it in 2016. It\'s about as big as Earth, and its year is only 11 days long!',
    more: [{ who: 'volt', text: 'And the aliens built a fuel base in orbit around it. Take it apart!' }], banners: ['ORBIT GUARDS!', 'FUEL BASE!'] }),
  rideMission({ id: 'prox-gate', title: 'Invasion 90: The Flare Station', blurb: 'Their station at the red star. Boss!', seed: 929, env: 'proxima', ride: 'cruiser', y: 30, mix: 'air', tier: 5, dmg: 1.5, boss: 'FLARE STATION!',
    say: 'Their station drinks power straight from the star\'s flares. Knock it out before they jump away!', banners: ['STATION GUARDS!', 'FLARE SHIELD!'] }),
  // TRAPPIST-1: ASTRO's planet hopper, skimming over five of the seven planets.
  rideMission({ id: 'trap-arrive', title: 'Invasion 91: Seven Planets', blurb: 'A star with seven Earth-sized planets!', seed: 1001, env: 'trappist', ride: 'hopper', y: 3, mix: 'ground', tier: 1, dmg: 1.1,
    say: 'TRAPPIST-1! It is a tiny red star, 40 light-years from home, with SEVEN planets. Every one of them is about as big as Earth. Astronomers found them in 2017.',
    more: [
      { who: 'sprocket', text: 'This one might even have water. Look at those waves! ASTRO\'s planet hopper skims right over them.' },
      { who: 'volt', text: 'And the aliens are already here, pumping the sea dry. Stop them!' },
    ], banners: ['SEA RAIDERS!', 'PUMP GUARDS!'] }),
  rideMission({ id: 'trap-ice', title: 'Invasion 92: The Frozen Planet', blurb: 'The farthest planet: all ice.', seed: 1009, env: 'trappist', ride: 'hopper', y: 3, mix: 'ground', tier: 2, dmg: 0.7,
    say: 'The seventh planet is the farthest from the star, so it is frozen solid. Careful on the ice!',
    more: [{ who: 'sprocket', text: 'The star is so small and cool that even its nearest planets only get a gentle red light. Out here it is always winter.' }], banners: ['ICE CRAWLERS!', 'FROST RAID!'] }),
  rideMission({ id: 'trap-lava', title: 'Invasion 93: The Hot Planet', blurb: 'The closest planet. Backup coming!', seed: 1013, env: 'trappist', ride: 'hopper', y: 3, mix: 'ground', tier: 3, dmg: 0.45, reinforce: true,
    say: 'The first planet is so close to its star that a whole YEAR there lasts only a day and a half. And it is HOT.',
    more: [{ who: 'sprocket', text: 'Imagine a birthday every day and a half! Watch the lava rivers.' }], banners: ['LAVA WALKERS!', 'HEAT WAVE!'] }),
  rideMission({ id: 'trap-sky', title: 'Invasion 94: Planets in the Sky', blurb: 'The other planets hang in the sky like moons.', seed: 1019, env: 'trappist', ride: 'hopper', y: 3, mix: 'ground', tier: 4, dmg: 0.45,
    say: 'Look up! The seven planets are so close together that you can see the others in the sky, as big as our Moon.',
    more: [{ who: 'volt', text: 'Their landing ships are coming down all over this valley. Clear them out!' }], banners: ['LANDING SHIPS!', 'VALLEY FIGHT!'] }),
  rideMission({ id: 'trap-walker', title: 'Invasion 95: The Seven-Star Walker', blurb: 'Their walker guards the seven planets. Boss!', seed: 1021, env: 'trappist', ride: 'hopper', y: 3, mix: 'ground', tier: 5, dmg: 0.4, boss: 'SEVEN-STAR WALKER!',
    say: 'Their biggest walker yet, at the foot of the red cliffs. It guards all seven planets. Take it down, and they are free!', banners: ['CLIFF GUARDS!', 'RED DUST!'] }),
  // The Orion Nebula: VOYAGER's star clipper. Where stars are born.
  rideMission({ id: 'orion-webb', title: 'Invasion 96: The Star Nursery', blurb: 'Into a giant cloud where stars are born!', seed: 1031, env: 'orion', ride: 'clipper', y: 30, mix: 'air', tier: 1, dmg: 1.6,
    say: 'The ORION NEBULA! A cloud of glowing gas so big that light takes 24 years to cross it. On a dark night you can see it from Earth, in the sword of Orion.',
    more: [
      { who: 'sprocket', text: 'We found the way in with pictures from the JAMES WEBB SPACE TELESCOPE. It is real! Its gold mirror is as tall as a house, made of 18 six-sided pieces.' },
      { who: 'volt', text: 'New stars are being born in there, and the aliens want to steal their gas. In we go!' },
    ], banners: ['GAS THIEVES!', 'CLOUD RAIDERS!'] }),
  rideMission({ id: 'orion-clouds', title: 'Invasion 97: Clouds of Color', blurb: 'Through glowing pink and green clouds.', seed: 1033, env: 'orion', ride: 'clipper', y: 30, mix: 'air', tier: 2, dmg: 0.9,
    say: 'The gas glows pink and green because hot young stars light it up, like a neon sign as big as a thousand solar systems.', banners: ['CLOUD AMBUSH!', 'NEON STORM!'] }),
  rideMission({ id: 'orion-trapezium', title: 'Invasion 98: The Four Bright Stars', blurb: 'Four giant stars light the nebula. Backup coming!', seed: 1039, env: 'orion', ride: 'clipper', y: 30, mix: 'air', tier: 3, dmg: 1.0, reinforce: true,
    say: 'Those four blazing stars are called the TRAPEZIUM. They are young, huge and so bright that they light up the whole nebula.',
    more: [{ who: 'sprocket', text: 'The aliens are hiding in the glare. Sunglasses on!' }], banners: ['OUT OF THE GLARE!', 'STAR FIGHTERS!'] }),
  rideMission({ id: 'orion-baby', title: 'Invasion 99: Baby Suns', blurb: 'Baby stars, with planets just starting to form.', seed: 1049, env: 'orion', ride: 'clipper', y: 30, mix: 'air', tier: 4, dmg: 0.55,
    say: 'Each of those dusty discs has a BABY STAR in the middle. One day the dust around it will clump into planets. Our own Sun started just like this!',
    more: [{ who: 'volt', text: 'The aliens are scooping up the discs. No planets if we let them!' }], banners: ['DISC SCOOPERS!', 'SAVE THE DISCS!'] }),
  rideMission({ id: 'orion-forge', title: 'Invasion 100: The Nebula Harvester', blurb: 'Mission ONE HUNDRED. Boss!', seed: 1051, env: 'orion', ride: 'clipper', y: 30, mix: 'air', tier: 5, dmg: 1.5, boss: 'NEBULA HARVESTER!',
    say: 'Mission ONE HUNDRED! And there is their Harvester, sucking the star nursery dry. Shut it down!', banners: ['HARVESTER GUARDS!', 'ONE HUNDRED!'] }),
  // The Pleiades: PIXEL's block cruiser. The Seven Sisters.
  rideMission({ id: 'plei-sisters', title: 'Invasion 101: The Seven Sisters', blurb: 'A cluster of hot blue stars!', seed: 1061, env: 'pleiades', ride: 'blockship', y: 30, mix: 'air', tier: 1, dmg: 1.6,
    say: 'The PLEIADES, the Seven Sisters! You can see this little cluster of stars from your own back yard on a winter night. Count them some time!',
    more: [{ who: 'sprocket', text: 'There are really about a thousand stars here. The seven brightest are hot, blue and young: the dinosaurs were around before they were!' }], banners: ['BLUE STAR RAID!', 'SISTER GUARDS!'] }),
  rideMission({ id: 'plei-dust', title: 'Invasion 102: Blue Dust', blurb: 'Dust that shines blue in the starlight.', seed: 1063, env: 'pleiades', ride: 'blockship', y: 30, mix: 'air', tier: 2, dmg: 0.9,
    say: 'This blue haze is dust, shining with the starlight that bounces off it. The cluster is just drifting through it.', banners: ['DUST DEVILS!', 'BLUE HAZE!'] }),
  rideMission({ id: 'plei-swarm', title: 'Invasion 103: A Thousand Stars', blurb: 'Stars everywhere, and a swarm. Backup coming!', seed: 1069, env: 'pleiades', ride: 'blockship', y: 30, mix: 'air', tier: 3, dmg: 1.0, reinforce: true,
    say: 'A thousand stars, all born together from the same cloud. And about a thousand alien fighters!', banners: ['FIGHTER SWARM!', 'STAR SWARM!'] }),
  rideMission({ id: 'plei-maia', title: 'Invasion 104: The Brightest Sister', blurb: 'Past the brightest star of the seven.', seed: 1087, env: 'pleiades', ride: 'blockship', y: 30, mix: 'air', tier: 4, dmg: 0.55,
    say: 'The brightest sister is called ALCYONE. It shines as bright as two thousand Suns, and it spins so fast that it bulges in the middle.', banners: ['BRIGHT STAR!', 'SPIN STORM!'] }),
  rideMission({ id: 'plei-crown', title: 'Invasion 105: The Star Crown', blurb: 'Their crown of stolen starlight. Boss!', seed: 1091, env: 'pleiades', ride: 'blockship', y: 30, mix: 'air', tier: 5, dmg: 1.5, boss: 'STAR CROWN!',
    say: 'They built a giant crown to catch the light of all seven sisters. Break it!', banners: ['CROWN GUARDS!', 'STOLEN LIGHT!'] }),
  // The Crab Nebula: WEBB's mirror ship. A star that exploded, and the pulsar it left behind.
  rideMission({ id: 'crab-cloud', title: 'Invasion 106: The Exploded Star', blurb: 'What is left of a star that blew up!', seed: 1093, env: 'crab', ride: 'mirror', y: 30, mix: 'air', tier: 1, dmg: 1.6,
    say: 'The CRAB NEBULA. A giant star blew itself apart here. People on Earth saw the flash in the year 1054: a new star so bright it showed in the daytime for 23 days!',
    more: [{ who: 'sprocket', text: 'Astronomers in China wrote it down, almost a thousand years ago. This glowing cloud is the star\'s insides, still flying outward.' }], banners: ['CLOUD RAIDERS!', 'STAR WRECK!'] }),
  rideMission({ id: 'crab-threads', title: 'Invasion 107: Glowing Threads', blurb: 'Through the tangled threads of gas.', seed: 1097, env: 'crab', ride: 'mirror', y: 30, mix: 'air', tier: 2, dmg: 0.9,
    say: 'These orange and green threads are gas from the explosion. The stuff in them will become new stars and planets one day. Even the iron in your blood was made inside a star!', banners: ['THREAD CRAWLERS!', 'TANGLE!'] }),
  rideMission({ id: 'crab-beam', title: 'Invasion 108: The Lighthouse Star', blurb: 'A spinning star with a beam. Backup coming!', seed: 1103, env: 'crab', ride: 'mirror', y: 30, mix: 'air', tier: 3, dmg: 1.0, reinforce: true,
    say: 'In the middle is a PULSAR: the crushed heart of the dead star. It is only as wide as a city, but it weighs more than our Sun, and its beams sweep round like a lighthouse.',
    more: [{ who: 'sprocket', text: 'One teaspoon of it would weigh as much as a mountain! Don\'t fly through the beam.' }], banners: ['BEAM RIDERS!', 'LIGHTHOUSE!'] }),
  rideMission({ id: 'crab-pulse', title: 'Invasion 109: Thirty Times a Second', blurb: 'The pulsar spins 30 times every second!', seed: 1109, env: 'crab', ride: 'mirror', y: 30, mix: 'air', tier: 4, dmg: 0.55,
    say: 'The pulsar spins THIRTY times every second. Tick, tick, tick: it keeps time better than almost any clock on Earth.', banners: ['TICK TOCK!', 'PULSE RAIDERS!'] }),
  rideMission({ id: 'crab-heart', title: 'Invasion 110: The Pulsar Engine', blurb: 'Their engine runs on the pulsar. Boss!', seed: 1117, env: 'crab', ride: 'mirror', y: 30, mix: 'air', tier: 5, dmg: 1.5, boss: 'PULSAR ENGINE!',
    say: 'They have clamped a giant engine onto the pulsar to steal its spin. Break the clamps!', banners: ['ENGINE GUARDS!', 'SPIN THIEVES!'] }),
  // The Pillars of Creation: RHINO's star tank.
  rideMission({ id: 'pillar-eagle', title: 'Invasion 111: The Eagle Nebula', blurb: 'A nebula shaped like an eagle!', seed: 1123, env: 'pillars', ride: 'startank', y: 30, mix: 'air', tier: 1, dmg: 1.6,
    say: 'The EAGLE NEBULA, 6,500 light-years from home. Somewhere inside it are the most famous towers in the whole sky.',
    more: [
      { who: 'sprocket', text: 'And look what the newborn stars made for us: a brand-new robot with a little star for a heart. Meet NOVA!' },
      { who: 'volt', text: 'Welcome, NOVA. Now let\'s clear a path.' },
    ], banners: ['EAGLE GUARDS!', 'WING RAIDERS!'] }),
  rideMission({ id: 'pillar-towers', title: 'Invasion 112: The Pillars of Creation', blurb: 'Towers of gas taller than you can imagine.', seed: 1129, env: 'pillars', ride: 'startank', y: 30, mix: 'air', tier: 2, dmg: 0.9,
    say: 'The PILLARS OF CREATION! Towers of gas and dust so tall that light takes four YEARS to go from the bottom to the top.',
    more: [{ who: 'sprocket', text: 'The Hubble telescope took their picture in 1995, and it became one of the most famous space pictures ever. Webb took a new one in 2022.' }], banners: ['PILLAR CRAWLERS!', 'TOWER RAID!'] }),
  rideMission({ id: 'pillar-tips', title: 'Invasion 113: Stars Being Born', blurb: 'New stars at the pillar tips. Backup coming!', seed: 1151, env: 'pillars', ride: 'startank', y: 30, mix: 'air', tier: 3, dmg: 1.0, reinforce: true,
    say: 'See the glowing red dots at the tips of the pillars? Those are stars being BORN, right now, out of the gas.', banners: ['STAR SNATCHERS!', 'TIP TOP!'] }),
  rideMission({ id: 'pillar-inside', title: 'Invasion 114: Inside a Pillar', blurb: 'Into the dark, dusty middle.', seed: 1153, env: 'pillars', ride: 'startank', y: 30, mix: 'air', tier: 4, dmg: 0.55,
    say: 'Inside a pillar it is dark and thick with dust. The Webb telescope can see through it, because it looks at heat instead of light. Sensors on!', banners: ['IN THE DUST!', 'HEAT SIGNALS!'] }),
  rideMission({ id: 'pillar-top', title: 'Invasion 115: The Pillar Titan', blurb: 'Their titan at the top of the tallest pillar. Boss!', seed: 1163, env: 'pillars', ride: 'startank', y: 30, mix: 'air', tier: 5, dmg: 1.5, boss: 'PILLAR TITAN!',
    say: 'At the top of the tallest pillar: their Titan, the last thing between us and the middle of the galaxy.', banners: ['TITAN GUARDS!', 'THE SUMMIT!'] }),
  // Sagittarius A*: the flagship, to the black hole in the middle of the galaxy.
  rideMission({ id: 'core-crowd', title: 'Invasion 116: The Crowded Core', blurb: 'The middle of the galaxy: stars everywhere!', seed: 1171, env: 'sgra', ride: 'flagship', y: 30, mix: 'air', tier: 1, dmg: 1.6,
    say: 'The MIDDLE OF THE GALAXY, 26,000 light-years from home. Stars are packed so close here that the sky is never dark.',
    more: [{ who: 'sprocket', text: 'Every robot you ever built is on this ship. Whatever the aliens are doing, it\'s right ahead.' }], banners: ['CORE GUARDS!', 'STAR CROWD!'] }),
  rideMission({ id: 'core-s2', title: 'Invasion 117: The Racing Stars', blurb: 'Stars whipping round something invisible.', seed: 1181, env: 'sgra', ride: 'flagship', y: 30, mix: 'air', tier: 2, dmg: 0.9,
    say: 'See those stars racing in tight loops? They are going round something we can\'t see. Astronomers watched one of them for 16 years to prove what is there.',
    more: [{ who: 'sprocket', text: 'Only one thing is heavy enough to swing stars around like that: a giant BLACK HOLE.' }], banners: ['STAR RACERS!', 'LOOP THE LOOP!'] }),
  rideMission({ id: 'core-disc', title: 'Invasion 118: The Ring of Fire', blurb: 'A glowing ring around the dark. Backup coming!', seed: 1187, env: 'sgra', ride: 'flagship', y: 30, mix: 'air', tier: 3, dmg: 1.0, reinforce: true,
    say: 'There it is: SAGITTARIUS A-STAR. It weighs as much as four MILLION Suns. The glowing ring is hot gas whirling round it. In 2022 telescopes all over Earth worked together to take its picture.',
    more: [{ who: 'volt', text: 'And the aliens are all over that ring. Everyone, help!' }], banners: ['RING RIDERS!', 'ALL TOGETHER!'] }),
  rideMission({ id: 'core-edge', title: 'Invasion 119: The Edge of the Dark', blurb: 'As close as anyone can go.', seed: 1193, env: 'sgra', ride: 'flagship', y: 30, mix: 'air', tier: 4, dmg: 0.55,
    say: 'A black hole pulls so hard that nothing can get back out. Not a ship. Not even LIGHT. That is why it looks black. This is as close as we dare go.', banners: ['EDGE GUARDS!', 'HOLD THE LINE!'] }),
  rideMission({ id: 'core-engine', title: 'Invasion 120: The Dark Engine', blurb: 'Their machine at the black hole. The last battle!', seed: 1201, env: 'sgra', ride: 'flagship', y: 30, mix: 'air', tier: 5, dmg: 1.9, reinforce: true, boss: 'THE DARK ENGINE!',
    say: 'So that is what it was all for. The DARK ENGINE: a machine to pull power out of the black hole itself. If they switch it on, they can reach every star in the galaxy.',
    more: [{ who: 'volt', text: 'Then we switch it OFF. This is the last battle. Everything you have got!' }], banners: ['ENGINE GUARDS!', 'FINAL WAVE!'] }),
];

interface NetMissionSpec {
  id: string;
  title: string;
  blurb: string;
  seed: number;
  say: string;
  more: { who: 'volt' | 'sprocket'; text: string }[];
  banners: string[];
  boss?: string;
}

/** A mission inside the internet: any robot, on foot along the data highway, with a fast stretch in vehicle mode. */
function netMission(o: NetMissionSpec): Mission {
  const t = 1;
  const steps: Step[] = [
    { kind: 'say', lines: [{ who: 'volt', text: o.say }, ...o.more] },
    { kind: 'move', to: 2, speed: 7, vehicle: 'foot', spawns: waveOf(3, t, 'ground').map((sp) => ({ ...sp, at: sp.at + 1 })) },
    { kind: 'wave', banner: o.banners[0], spawns: waveOf(6, t, 'ground') },
    { kind: 'transform', to: 'car' },
    { kind: 'move', to: 6, speed: 24, vehicle: 'car', spawns: [rd(1.5, 'behindL'), rd(3, 'behindR'), sk(4.5, 'above'), rd(6, 'behindL'), sk(7, 'left')] },
    { kind: 'transform', to: 'robot' },
    { kind: 'wave', banner: o.banners[1], spawns: waveOf(7, 2, 'ground') },
  ];
  if (o.boss) steps.push({ kind: 'move', to: 8, speed: 6, vehicle: 'foot' }, { kind: 'boss', banner: o.boss });
  else steps.push({ kind: 'move', to: 8, speed: 7, vehicle: 'foot', spawns: waveOf(2, t, 'ground') }, { kind: 'wave', banner: o.banners[2] ?? 'LAST WAVE!', spawns: waveOf(7, 2, 'ground') }, { kind: 'move', to: 9, speed: 6, vehicle: 'foot' });
  return {
    id: o.id, title: o.title, blurb: o.blurb, seed: o.seed, env: 'cyber', pick: true, noControl: true,
    dmg: 1, hp: 1.4, fire: 0.85, extra: 0.8,
    path: pathAt(0), plazas: [[0, 0.12], [0.45, 0.6], [0.85, 1]],
    ...(o.boss ? { boss: [0, -8, -655] as [number, number, number], bossHp: 2 } : {}),
    steps,
  };
}

export const MISSIONS: Mission[] = [
  {
    id: 'inv-drop',
    // Tuned with a kid-like bot: one alien at a time, slow to switch, sloppy aim (see README).
    dmg: 0.2, extra: 0.3,
    title: 'Invasion 1: Drop Zone',
    blurb: 'Ride the dropship into the city.',
    seed: 11,
    path: [
      [0, 30, 60], [0, 28, 10], [-6, 25, -50], [0, 24, -110], [6, 22, -150], [4, 18, -172],
      [2, 0, -190], [0, 0, -232], [0, 0, -280],
    ],
    plazas: [[0.32, 0.46]],
    steps: [
      { kind: 'move', to: 2, speed: 15, vehicle: 'ship', spawns: [sk(2.5, 'left'), sk(3.5, 'right'), sk(5.5, 'above')] },
      { kind: 'move', to: 3, speed: 15, vehicle: 'ship' },
      { kind: 'wave', banner: 'INCOMING!', spawns: [sk(0, 'left'), sk(0.6, 'right'), sk(2.5, 'above'), sk(4, 'left')] },
      { kind: 'wave', banner: 'MORE SHIPS!', spawns: [sk(0, 'right'), sk(0.5, 'left'), sk(1.5, 'above'), sk(3, 'right', true), sk(4.5, 'left'), sk(6, 'above')] },
      { kind: 'say', lines: [{ who: 'volt', text: 'Sky is clear! Jump down and secure the street.' }] },
      { kind: 'move', to: 5, speed: 12, vehicle: 'ship' },
      { kind: 'drop', to: 6 },
      { kind: 'move', to: 7, speed: 6, vehicle: 'foot', spawns: [sk(1, 'right'), sk(2, 'left')] },
      { kind: 'wave', banner: 'GROUND FORCES!', spawns: [kr(0, 'roofL'), kr(1.5, 'roofR'), sk(3, 'above'), sk(4, 'left')] },
      { kind: 'wave', banner: 'BIG ONES!', spawns: [kr(0, 'roofR'), kr(1.2, 'roofL', true), kr(3, 'ahead'), sk(5, 'right')] },
      { kind: 'move', to: 8, speed: 6, vehicle: 'foot' },
    ],
  },
  {
    id: 'inv-chase',
    // Tuned with a kid-like bot: one alien at a time, slow to switch, sloppy aim (see README).
    dmg: 0.61, hp: 1, fire: 0.85, extra: 0.5,
    title: 'Invasion 2: Highway Run',
    blurb: 'Transform and chase them down. Boss!',
    seed: 23,
    highway: true,
    path: [
      [0, 10, 20], [0, 10, -20], [-14, 10, -120], [6, 10, -230], [18, 10, -330], [-8, 10, -440], [0, 10, -540], [0, 10, -580],
    ],
    plazas: [[0.92, 1]],
    boss: [0, -6, -640],
    steps: [
      { kind: 'move', to: 1, speed: 5, vehicle: 'foot' },
      { kind: 'say', lines: [{ who: 'volt', text: 'Raiders on bikes, heading for their walker. Transform and run them down!' }] },
      { kind: 'transform', to: 'car' },
      { kind: 'move', to: 3, speed: 24, vehicle: 'car', spawns: [rd(1.5, 'behindL'), rd(3, 'behindR'), sk(5, 'above'), rd(7, 'behindL')] },
      { kind: 'wave', banner: 'ROADBLOCK!', spawns: [kr(0, 'ahead'), sk(0.5, 'left'), sk(1, 'right'), kr(2.5, 'roofR')] },
      { kind: 'move', to: 6, speed: 26, vehicle: 'car', spawns: [rd(1, 'behindR'), rd(1.6, 'behindL'), rd(4, 'behindL'), sk(6, 'above'), rd(7.5, 'behindR'), rd(9, 'behindL')] },
      { kind: 'transform', to: 'robot' },
      { kind: 'move', to: 7, speed: 5, vehicle: 'foot' },
      { kind: 'boss', banner: 'HIVE WALKER!' },
    ],
  },
  {
    id: 'inv-streets',
    // Tuned with a kid-like bot: one alien at a time, slow to switch, sloppy aim (see README).
    dmg: 0.43, hp: 1, fire: 0.85, extra: 0.5,
    title: 'Invasion 3: Street Fight',
    blurb: 'Hold the streets. Walkers on every roof!',
    seed: 37,
    path: [[0, 0, 40], [0, 0, 0], [-8, 0, -60], [4, 0, -130], [-4, 0, -200], [6, 0, -260], [0, 0, -300]],
    plazas: [[0.15, 0.25], [0.55, 0.65], [0.9, 1]],
    steps: [
      { kind: 'move', to: 1, speed: 5, vehicle: 'foot' },
      { kind: 'wave', banner: 'STREET FIGHT!', spawns: [kr(0, 'roofL'), kr(1, 'roofR'), sk(2, 'left'), sk(2.5, 'right'), kr(4, 'ahead')] },
      { kind: 'move', to: 3, speed: 7, vehicle: 'foot', spawns: [sk(1, 'left'), sk(2.5, 'right'), sk(4, 'above')] },
      { kind: 'wave', banner: 'ON THE ROOFS!', spawns: [kr(0, 'roofL'), kr(0.8, 'roofR'), kr(2, 'roofL', true), sk(3, 'above'), sk(4, 'left'), kr(5, 'ahead')] },
      { kind: 'say', lines: [{ who: 'volt', text: 'One more block. Their biggest walkers are dug in up ahead.' }] },
      { kind: 'move', to: 5, speed: 7, vehicle: 'foot', spawns: [sk(1, 'right'), sk(2, 'left'), sk(3.5, 'above')] },
      { kind: 'wave', banner: 'LAST STAND!', spawns: [kr(0, 'roofR', true), kr(1, 'roofL'), kr(2, 'ahead', true), sk(3, 'above'), sk(3.5, 'left'), sk(4, 'right'), kr(6, 'roofR')] },
      { kind: 'move', to: 6, speed: 5, vehicle: 'foot' },
    ],
  },
  {
    id: 'inv-sky',
    // Tuned with a kid-like bot: one alien at a time, slow to switch, sloppy aim (see README).
    dmg: 0.62, hp: 1.2, fire: 0.8, extra: 0.8,
    title: 'Invasion 4: Sky Battle',
    blurb: 'Their elite saucer squadron. Up high!',
    seed: 41,
    path: [[0, 32, 60], [0, 30, 0], [10, 30, -70], [-6, 28, -150], [4, 26, -230], [0, 22, -280], [0, 0, -300], [0, 0, -340]],
    plazas: [[0.85, 1]],
    steps: [
      { kind: 'move', to: 2, speed: 15, vehicle: 'ship', spawns: [sk(1.5, 'left'), sk(2, 'right'), sk(3.5, 'above'), sk(5, 'left', true)] },
      { kind: 'wave', banner: 'SAUCER SWARM!', spawns: [sk(0, 'left'), sk(0.4, 'right'), sk(1, 'above'), sk(2, 'left', true), sk(3, 'right'), sk(3.5, 'above'), sk(5, 'right', true)] },
      { kind: 'move', to: 4, speed: 15, vehicle: 'ship', spawns: [sk(1, 'right'), sk(2, 'left', true), sk(4, 'above')] },
      { kind: 'wave', banner: 'ELITE SQUADRON!', spawns: [sk(0, 'left', true), sk(0.5, 'right', true), sk(2, 'above', true), sk(3, 'left'), sk(3.5, 'right'), sk(5, 'above', true)] },
      { kind: 'say', lines: [{ who: 'volt', text: 'Landing zone ahead. Drop in and clear it!' }] },
      { kind: 'move', to: 5, speed: 12, vehicle: 'ship' },
      { kind: 'drop', to: 6 },
      { kind: 'wave', banner: 'WELCOME PARTY!', spawns: [kr(0, 'roofL', true), kr(0.8, 'roofR'), kr(2, 'ahead'), sk(3, 'above', true), kr(4, 'roofL')] },
      { kind: 'move', to: 7, speed: 6, vehicle: 'foot' },
    ],
  },
  {
    id: 'inv-queen',
    // Tuned with a kid-like bot: one alien at a time, slow to switch, sloppy aim (see README).
    dmg: 0.4, hp: 1.6, fire: 0.75, extra: 1.2,
    title: 'Invasion 5: The Hive Queen',
    blurb: 'Race to the biggest walker of all!',
    seed: 53,
    highway: true,
    path: [
      [0, 10, 20], [0, 10, -20], [12, 10, -120], [-10, 10, -230], [-18, 10, -330], [6, 10, -440], [0, 10, -560], [0, 10, -600],
    ],
    plazas: [[0.92, 1]],
    boss: [0, -6, -660],
    bossHp: 1.6,
    steps: [
      { kind: 'move', to: 1, speed: 5, vehicle: 'foot' },
      { kind: 'say', lines: [{ who: 'volt', text: 'This is it. The Hive Queen is at the end of this highway. Go, go, go!' }] },
      { kind: 'transform', to: 'car' },
      { kind: 'move', to: 3, speed: 26, vehicle: 'car', spawns: [rd(1, 'behindL'), rd(2, 'behindR'), sk(3.5, 'above', true), rd(5, 'behindL'), rd(6, 'behindR')] },
      { kind: 'wave', banner: 'ROADBLOCK!', spawns: [kr(0, 'ahead', true), sk(0.5, 'left'), sk(1, 'right', true), kr(2.5, 'roofR'), kr(3.5, 'roofL')] },
      { kind: 'move', to: 6, speed: 28, vehicle: 'car', spawns: [rd(0.8, 'behindR'), rd(1.4, 'behindL'), sk(3, 'above', true), rd(4, 'behindL'), rd(5, 'behindR'), rd(7, 'behindL'), rd(8.5, 'behindR')] },
      { kind: 'transform', to: 'robot' },
      { kind: 'move', to: 7, speed: 5, vehicle: 'foot' },
      { kind: 'boss', banner: 'HIVE QUEEN!' },
    ],
  },
  // ---- Egypt: STRIKER, the fighter jet, takes over ------------------------------
  {
    id: 'egy-drop',
    // Meant to be easy: BOLT lands, then hands over to the new jet halfway.
    dmg: 0.45, hp: 1, fire: 0.9, extra: 0.4,
    env: 'desert',
    bot: 'jet',
    noControl: true,
    title: 'Invasion 6: Desert Landing',
    blurb: 'Fly to Egypt. They took the pyramids!',
    seed: 61,
    path: [
      [0, 34, 80], [0, 32, 20], [10, 28, -60], [4, 22, -110], [2, 0, -135], [0, 0, -175], [0, 0, -205],
      [6, 9, -265], [-8, 14, -345], [6, 14, -430], [0, 12, -515], [0, 12, -560],
    ],
    plazas: [[0.28, 0.42]],
    steps: [
      { kind: 'say', lines: [{ who: 'volt', text: 'The fleet moved to Egypt! They are draining power from the pyramids. Get in there!' }] },
      { kind: 'move', to: 2, speed: 15, vehicle: 'ship', spawns: [sk(1.5, 'left'), sk(3, 'right'), sk(5, 'above')] },
      { kind: 'wave', banner: 'DESERT SQUADRON!', spawns: [sk(0, 'left'), sk(0.6, 'right'), sk(2, 'above'), sk(3.5, 'left')] },
      { kind: 'move', to: 3, speed: 12, vehicle: 'ship' },
      { kind: 'drop', to: 4 },
      { kind: 'move', to: 5, speed: 6, vehicle: 'foot', spawns: [sk(1, 'left'), sk(2.5, 'right')] },
      { kind: 'wave', banner: 'SAND WALKERS!', spawns: [kr(0, 'roofL'), kr(1.2, 'roofR'), sk(2.5, 'above')] },
      { kind: 'move', to: 6, speed: 5, vehicle: 'foot' },
      {
        kind: 'say', lines: [
          { who: 'volt', text: 'Their saucers are climbing too high to hit from the ground. We have to take the fight to the AIR!' },
          { who: 'sprocket', text: 'Leave that to me! I have been building something in secret... STRIKER, LAUNCH!' },
        ],
      },
      { kind: 'swap' },
      {
        kind: 'say', lines: [
          { who: 'sprocket', text: 'Meet STRIKER, the fighter jet robot! BOLT can rest. Blast them just like before!' },
        ],
      },
      { kind: 'move', to: 8, speed: 16, vehicle: 'jet', spawns: [sk(2, 'left'), sk(3.5, 'right'), sk(5.5, 'above')] },
      { kind: 'wave', banner: 'SKY SQUADRON!', spawns: [sk(0, 'left'), sk(0.8, 'right'), sk(2, 'above'), sk(3.5, 'left'), sk(4.5, 'right')] },
      { kind: 'move', to: 10, speed: 16, vehicle: 'jet', spawns: [sk(1.5, 'right'), sk(3, 'left'), sk(5, 'above')] },
      { kind: 'wave', banner: 'LAST WAVE!', spawns: [sk(0, 'right'), sk(0.6, 'left'), sk(2, 'above', true), sk(3.5, 'left')] },
      { kind: 'move', to: 11, speed: 12, vehicle: 'jet' },
    ],
  },
  {
    id: 'egy-nile',
    dmg: 0.58, hp: 1.2, fire: 0.85, extra: 0.7,
    env: 'desert',
    bot: 'jet',
    title: 'Invasion 7: Nile Patrol',
    blurb: 'Fly low along the river. Walkers on the banks!',
    seed: 67,
    path: [[0, 6, 40], [0, 6, 0], [14, 6, -90], [-10, 7, -190], [8, 6, -290], [-6, 6, -380], [0, 6, -460], [0, 6, -500]],
    plazas: [[0.2, 0.3], [0.55, 0.65]],
    steps: [
      { kind: 'move', to: 2, speed: 16, vehicle: 'jet', spawns: [sk(1.5, 'left'), sk(3, 'right'), sk(4.5, 'above'), sk(6, 'left', true)] },
      { kind: 'wave', banner: 'RIVER RAIDERS!', spawns: [sk(0, 'left'), sk(0.5, 'right'), kr(1.5, 'roofL'), sk(2.5, 'above'), kr(3.5, 'roofR')] },
      { kind: 'move', to: 4, speed: 16, vehicle: 'jet', spawns: [sk(1, 'right', true), sk(2.5, 'left'), sk(4, 'above')] },
      { kind: 'wave', banner: 'BANK WALKERS!', spawns: [kr(0, 'roofL', true), kr(0.8, 'roofR'), kr(2, 'ahead'), sk(3, 'above', true), sk(4, 'left')] },
      { kind: 'say', lines: [{ who: 'volt', text: 'Nice flying! Follow the river. Their main swarm is just ahead.' }] },
      { kind: 'move', to: 6, speed: 16, vehicle: 'jet', spawns: [sk(1, 'left', true), sk(2, 'right'), sk(3.5, 'above', true)] },
      { kind: 'wave', banner: 'THE SWARM!', spawns: [sk(0, 'left'), sk(0.4, 'right'), sk(1, 'above', true), sk(2, 'left', true), sk(3, 'right'), kr(3.5, 'ahead', true), sk(5, 'above')] },
      { kind: 'move', to: 7, speed: 12, vehicle: 'jet' },
    ],
  },
  {
    id: 'egy-temple',
    dmg: 0.62, hp: 1.1, fire: 0.85, extra: 0.7,
    env: 'desert',
    bot: 'jet',
    title: 'Invasion 8: Temple Run',
    blurb: 'Land in the temple and fight on foot!',
    seed: 71,
    path: [[0, 5, 40], [0, 5, 0], [10, 5, -70], [-6, 0, -130], [6, 0, -190], [-4, 0, -240], [4, 6, -300], [0, 6, -360], [0, 6, -400]],
    plazas: [[0.1, 0.3], [0.4, 0.6], [0.8, 1]],
    steps: [
      { kind: 'move', to: 1, speed: 10, vehicle: 'jet' },
      { kind: 'wave', banner: 'AMBUSH!', spawns: [kr(0, 'roofL'), kr(0.6, 'roofR'), sk(1.5, 'left'), sk(2, 'right'), kr(3, 'ahead')] },
      { kind: 'move', to: 2, speed: 14, vehicle: 'jet', spawns: [sk(1, 'left', true), sk(2, 'right')] },
      { kind: 'say', lines: [{ who: 'volt', text: 'Their guards are hiding between the columns. Transform and take them on foot!' }] },
      { kind: 'transform', to: 'robot' },
      { kind: 'drop', to: 3 },
      { kind: 'wave', banner: 'TEMPLE GUARDS!', spawns: [kr(0, 'roofR', true), kr(0.5, 'roofL'), kr(1.5, 'ahead'), sk(2.5, 'above', true), sk(3, 'left'), kr(4.5, 'roofR')] },
      { kind: 'move', to: 4, speed: 6, vehicle: 'foot', spawns: [sk(1, 'right'), kr(2.5, 'roofL')] },
      { kind: 'wave', banner: 'HOLD THE TEMPLE!', spawns: [kr(0, 'roofL', true), kr(0.5, 'roofR'), kr(1, 'ahead', true), sk(2, 'above'), sk(3, 'right')] },
      { kind: 'move', to: 5, speed: 6, vehicle: 'foot' },
      { kind: 'say', lines: [{ who: 'volt', text: 'Temple clear! Back in the air, STRIKER!' }] },
      { kind: 'transform', to: 'jet' },
      { kind: 'move', to: 6, speed: 14, vehicle: 'jet', spawns: [sk(1, 'right', true), sk(2, 'left'), sk(3, 'above', true)] },
      { kind: 'wave', banner: 'LAST SQUADRON!', spawns: [sk(0, 'left'), sk(0.5, 'right', true), sk(1.5, 'above'), sk(2.5, 'left', true), sk(3.5, 'right')] },
      { kind: 'move', to: 8, speed: 12, vehicle: 'jet' },
    ],
  },
  {
    id: 'egy-sphinx',
    dmg: 0.8, hp: 1.15, fire: 0.8, extra: 0.8,
    env: 'desert',
    bot: 'jet',
    title: 'Invasion 9: Sphinx Skies',
    blurb: 'Dogfight their elite saucers up high!',
    seed: 79,
    path: [[0, 24, 60], [0, 24, 0], [12, 24, -80], [-10, 22, -170], [8, 20, -260], [-4, 12, -330], [0, 7, -380], [0, 7, -420]],
    plazas: [[0.85, 1]],
    steps: [
      { kind: 'move', to: 2, speed: 18, vehicle: 'jet', spawns: [sk(1, 'left'), sk(1.8, 'right'), sk(3, 'above', true), sk(4.5, 'left', true)] },
      { kind: 'wave', banner: 'DOGFIGHT!', spawns: [sk(0, 'left', true), sk(0.4, 'right'), sk(1, 'above'), sk(2, 'left'), sk(2.8, 'right', true), sk(3.5, 'above'), sk(5, 'right')] },
      { kind: 'move', to: 4, speed: 18, vehicle: 'jet', spawns: [sk(1, 'right', true), sk(2, 'left'), sk(3.5, 'above')] },
      { kind: 'wave', banner: 'ACE SQUADRON!', spawns: [sk(0, 'left', true), sk(0.5, 'right'), sk(1.5, 'above', true), sk(2.5, 'left'), sk(3, 'right'), sk(4, 'above'), sk(5, 'left', true)] },
      { kind: 'say', lines: [{ who: 'volt', text: 'Dive! They have walkers guarding the Sphinx. Clear them out!' }] },
      { kind: 'move', to: 6, speed: 16, vehicle: 'jet' },
      { kind: 'wave', banner: 'SPHINX GUARDS!', spawns: [kr(0, 'roofL', true), kr(0.6, 'roofR'), kr(1.5, 'ahead'), sk(2.5, 'above', true), sk(3, 'left'), kr(4.5, 'roofR', true)] },
      { kind: 'move', to: 7, speed: 10, vehicle: 'jet' },
    ],
  },
  {
    id: 'egy-pyramid',
    dmg: 0.8, hp: 2, fire: 0.75, extra: 1.2,
    env: 'desert',
    bot: 'jet',
    title: 'Invasion 10: The Great Pyramid',
    blurb: 'Race the causeway. Final boss!',
    seed: 83,
    path: [[0, 6, 20], [0, 6, -20], [14, 6, -120], [-12, 6, -230], [10, 6, -340], [-6, 6, -450], [0, 7, -560], [0, 7, -600]],
    plazas: [[0.9, 1]],
    boss: [0, -8, -665],
    bossHp: 2,
    steps: [
      { kind: 'move', to: 1, speed: 8, vehicle: 'jet' },
      { kind: 'say', lines: [{ who: 'volt', text: 'Their biggest walker is guarding the Great Pyramid. Full throttle, STRIKER!' }] },
      { kind: 'move', to: 3, speed: 22, vehicle: 'jet', spawns: [sk(1, 'left'), sk(1.8, 'right'), sk(3, 'above', true), sk(4.5, 'left'), sk(5.5, 'right', true)] },
      { kind: 'wave', banner: 'SANDSTORM AMBUSH!', spawns: [kr(0, 'ahead', true), sk(0.5, 'left', true), sk(1, 'right', true), kr(2.5, 'roofR', true), kr(3.5, 'roofL')] },
      { kind: 'move', to: 6, speed: 22, vehicle: 'jet', spawns: [sk(0.8, 'right'), sk(1.4, 'left'), sk(3, 'above', true), sk(4, 'left'), sk(5, 'right', true), sk(7, 'above')] },
      { kind: 'move', to: 7, speed: 6, vehicle: 'jet' },
      { kind: 'boss', banner: 'PYRAMID WALKER!' },
    ],
  },
  // ---- The Amazon: STRIKER follows the fleet into the jungle --------------------
  {
    id: 'amz-landing',
    dmg: 1.4, hp: 1.3, fire: 0.8, extra: 0.8,
    env: 'jungle',
    bot: 'jet',
    title: 'Invasion 11: River Landing',
    blurb: 'Follow the fleet up the Amazon river.',
    seed: 101,
    path: [[0, 14, 60], [0, 14, 0], [16, 12, -100], [-14, 10, -210], [10, 8, -320], [0, 0, -370], [-6, 0, -420], [4, 0, -470], [0, 0, -520]],
    plazas: [[0.7, 1]],
    steps: [
      { kind: 'say', lines: [{ who: 'volt', text: 'The fleet ran off into the Amazon jungle. They\'re hiding under the giant trees. Follow the river!' }] },
      { kind: 'move', to: 2, speed: 16, vehicle: 'jet', spawns: [sk(1.5, 'left'), sk(2.5, 'right'), sk(4, 'above'), sk(5.5, 'left', true)] },
      { kind: 'wave', banner: 'RIVER PATROL!', spawns: [sk(0, 'left'), sk(0.5, 'right'), sk(1.5, 'above', true), kr(2.5, 'roofL'), sk(3.5, 'right'), kr(4.5, 'roofR')] },
      { kind: 'move', to: 4, speed: 16, vehicle: 'jet', spawns: [sk(1, 'right', true), sk(2.5, 'left'), sk(4, 'above')] },
      { kind: 'say', lines: [{ who: 'volt', text: 'Something is glowing in those ruins. Land on the old stone causeway and check it out!' }] },
      { kind: 'transform', to: 'robot' },
      { kind: 'drop', to: 5 },
      { kind: 'wave', banner: 'RUIN GUARDS!', spawns: [kr(0, 'roofL'), kr(0.7, 'roofR', true), kr(1.8, 'ahead'), sk(2.5, 'above'), kr(4, 'roofL')] },
      { kind: 'move', to: 6, speed: 6, vehicle: 'foot', spawns: [sk(1, 'left'), kr(2, 'roofR')] },
      { kind: 'wave', banner: 'THEY\'RE GUARDING SOMETHING!', spawns: [kr(0, 'ahead', true), kr(0.6, 'roofL'), kr(1.2, 'roofR', true), sk(2, 'above', true), sk(3, 'left'), kr(4.5, 'ahead')] },
      { kind: 'move', to: 8, speed: 6, vehicle: 'foot' },
    ],
  },
  {
    id: 'amz-canopy',
    dmg: 0.92, hp: 1.4, fire: 0.8, extra: 0.9,
    env: 'jungle',
    bot: 'jet',
    title: 'Invasion 12: Canopy Chase',
    blurb: 'Fly low and fast under the giant trees!',
    seed: 107,
    path: [[0, 8, 40], [0, 8, 0], [18, 8, -110], [-16, 8, -220], [14, 9, -330], [-12, 8, -440], [8, 8, -550], [0, 8, -640], [0, 8, -680]],
    plazas: [[0.45, 0.55]],
    steps: [
      { kind: 'move', to: 2, speed: 20, vehicle: 'jet', spawns: [sk(1, 'left'), sk(1.8, 'right'), sk(3, 'above', true), sk(4.5, 'left'), sk(5.5, 'right', true)] },
      { kind: 'wave', banner: 'SWARM IN THE TREES!', spawns: [sk(0, 'left', true), sk(0.4, 'right'), sk(1, 'above'), sk(2, 'left'), sk(2.8, 'right', true), sk(3.5, 'above', true), kr(4.5, 'ahead')] },
      { kind: 'move', to: 4, speed: 20, vehicle: 'jet', spawns: [sk(1, 'right', true), sk(2, 'left', true), sk(3.5, 'above'), sk(5, 'right')] },
      { kind: 'wave', banner: 'WALKERS ON THE CAUSEWAY!', spawns: [kr(0, 'roofL', true), kr(0.6, 'roofR', true), kr(1.5, 'ahead'), sk(2.5, 'above', true), sk(3, 'left'), kr(4, 'roofR')] },
      { kind: 'say', lines: [{ who: 'volt', text: 'They\'re fleeing upriver. Full speed, stay under the canopy!' }] },
      { kind: 'move', to: 7, speed: 22, vehicle: 'jet', spawns: [sk(0.8, 'left'), sk(1.4, 'right', true), sk(3, 'above', true), sk(4, 'left', true), sk(5, 'right'), sk(6.5, 'above', true)] },
      { kind: 'wave', banner: 'CORNERED!', spawns: [sk(0, 'left', true), sk(0.5, 'right', true), sk(1.5, 'above', true), kr(2, 'ahead', true), sk(3, 'left'), sk(3.5, 'right', true)] },
      { kind: 'move', to: 8, speed: 12, vehicle: 'jet' },
    ],
  },
  {
    id: 'amz-falls',
    dmg: 1.0, hp: 1.6, fire: 0.75, extra: 1,
    env: 'jungle',
    bot: 'jet',
    title: 'Invasion 13: Thunder Falls',
    blurb: 'Battle by the waterfalls, in the air and on foot.',
    seed: 113,
    path: [[0, 16, 60], [0, 16, 0], [14, 14, -100], [-10, 10, -190], [0, 0, -230], [8, 0, -280], [-6, 0, -330], [4, 12, -400], [-8, 16, -480], [0, 14, -560], [0, 14, -600]],
    plazas: [[0.35, 0.6]],
    steps: [
      { kind: 'move', to: 2, speed: 17, vehicle: 'jet', spawns: [sk(1, 'left', true), sk(2, 'right'), sk(3, 'above', true), sk(4.5, 'left')] },
      { kind: 'wave', banner: 'MIST RAIDERS!', spawns: [sk(0, 'left', true), sk(0.5, 'right', true), sk(1.5, 'above'), sk(2.5, 'left', true), sk(3.5, 'right'), sk(4.5, 'above', true)] },
      { kind: 'move', to: 3, speed: 14, vehicle: 'jet' },
      { kind: 'say', lines: [{ who: 'volt', text: 'Walkers are digging in at the bottom of the falls. Transform and stomp them!' }] },
      { kind: 'transform', to: 'robot' },
      { kind: 'drop', to: 4 },
      { kind: 'wave', banner: 'BOTTOM OF THE FALLS!', spawns: [kr(0, 'roofL', true), kr(0.5, 'roofR', true), kr(1.5, 'ahead', true), sk(2.5, 'above'), kr(3.5, 'roofL'), sk(4.5, 'right', true)] },
      { kind: 'move', to: 5, speed: 6, vehicle: 'foot', spawns: [kr(1, 'roofR'), sk(2, 'left', true)] },
      { kind: 'wave', banner: 'HOLD THE LINE!', spawns: [kr(0, 'ahead', true), kr(0.8, 'roofL', true), kr(1.4, 'roofR'), sk(2, 'above', true), sk(3, 'right'), kr(4, 'ahead', true)] },
      { kind: 'move', to: 6, speed: 6, vehicle: 'foot' },
      { kind: 'say', lines: [{ who: 'volt', text: 'Their ships are getting away up the falls. Back in the air!' }] },
      { kind: 'transform', to: 'jet' },
      { kind: 'move', to: 8, speed: 16, vehicle: 'jet', spawns: [sk(1, 'right', true), sk(2, 'left', true), sk(3.5, 'above', true), sk(5, 'right')] },
      { kind: 'wave', banner: 'TOP OF THE FALLS!', spawns: [sk(0, 'left', true), sk(0.4, 'right', true), sk(1.2, 'above', true), sk(2.2, 'left', true), sk(3, 'right', true), sk(4, 'above'), sk(5, 'left', true)] },
      { kind: 'move', to: 10, speed: 12, vehicle: 'jet' },
    ],
  },
  {
    id: 'amz-ruins',
    dmg: 1.3, hp: 1.7, fire: 0.75, extra: 1.1,
    env: 'jungle',
    bot: 'jet',
    title: 'Invasion 14: The Lost City',
    blurb: 'Stomp through the ruins of a lost city.',
    seed: 127,
    path: [[0, 10, 50], [0, 10, 0], [10, 8, -80], [0, 0, -120], [-8, 0, -170], [8, 0, -220], [-6, 0, -270], [6, 10, -340], [-8, 12, -420], [0, 0, -470], [6, 0, -520], [0, 0, -560]],
    plazas: [[0.15, 0.55], [0.75, 1]],
    steps: [
      { kind: 'move', to: 2, speed: 14, vehicle: 'jet', spawns: [sk(1, 'left'), sk(2, 'right', true), sk(3.5, 'above')] },
      { kind: 'say', lines: [{ who: 'volt', text: 'The lost city! Their walkers are everywhere. Down you go, STRIKER!' }] },
      { kind: 'transform', to: 'robot' },
      { kind: 'drop', to: 3 },
      { kind: 'wave', banner: 'CITY GATES!', spawns: [kr(0, 'roofL', true), kr(0.5, 'roofR'), kr(1.2, 'ahead', true), sk(2, 'above'), kr(3, 'roofR', true), sk(4, 'left')] },
      { kind: 'move', to: 5, speed: 6, vehicle: 'foot', spawns: [kr(1, 'roofL'), sk(2, 'right', true), kr(3.5, 'roofR')] },
      { kind: 'wave', banner: 'TEMPLE SQUARE!', spawns: [kr(0, 'ahead', true), kr(0.5, 'roofL', true), kr(1, 'roofR', true), sk(2, 'above', true), sk(2.8, 'left'), kr(4, 'ahead'), sk(5, 'right', true)] },
      { kind: 'move', to: 6, speed: 6, vehicle: 'foot' },
      { kind: 'transform', to: 'jet' },
      { kind: 'move', to: 8, speed: 16, vehicle: 'jet', spawns: [sk(0.8, 'left', true), sk(1.6, 'right', true), sk(3, 'above', true), sk(4.5, 'left')] },
      { kind: 'say', lines: [{ who: 'volt', text: 'One more square. Land and finish it!' }] },
      { kind: 'transform', to: 'robot' },
      { kind: 'drop', to: 9 },
      { kind: 'wave', banner: 'LAST STAND!', spawns: [kr(0, 'roofL', true), kr(0.4, 'roofR', true), kr(1, 'ahead', true), sk(1.8, 'above', true), sk(2.5, 'left', true), kr(3.5, 'roofR', true), sk(4.5, 'right', true)] },
      { kind: 'move', to: 11, speed: 6, vehicle: 'foot' },
    ],
  },
  {
    id: 'amz-hive',
    dmg: 2.2, hp: 2.6, fire: 0.72, extra: 1.6,
    env: 'jungle',
    bot: 'jet',
    title: 'Invasion 15: The Hive Tree',
    blurb: 'Their hive is in the biggest tree. Boss!',
    seed: 131,
    path: [[0, 10, 20], [0, 10, -20], [14, 9, -120], [-12, 9, -230], [10, 8, -340], [0, 0, -400], [0, 0, -450], [0, 0, -490]],
    plazas: [[0.85, 1]],
    boss: [0, -8, -560],
    bossHp: 3.5,
    steps: [
      { kind: 'move', to: 1, speed: 8, vehicle: 'jet' },
      { kind: 'say', lines: [{ who: 'volt', text: 'Their hive walker is guarding the giant Hive Tree. This is it, STRIKER!' }] },
      { kind: 'move', to: 4, speed: 20, vehicle: 'jet', spawns: [sk(1, 'left', true), sk(1.8, 'right', true), sk(3, 'above', true), sk(4.5, 'left'), sk(5.5, 'right', true), sk(7, 'above', true)] },
      { kind: 'wave', banner: 'HIVE SWARM!', spawns: [sk(0, 'left', true), sk(0.4, 'right', true), sk(1, 'above', true), kr(2, 'ahead', true), sk(3, 'left', true), sk(3.6, 'right', true)] },
      { kind: 'transform', to: 'robot' },
      { kind: 'drop', to: 5 },
      { kind: 'move', to: 6, speed: 5, vehicle: 'foot' },
      { kind: 'boss', banner: 'HIVE TREE WALKER!' },
    ],
  },
  // ---- The Grand Canyon: TITAN, the construction robot, takes over -----------------
  {
    id: 'cyn-drop',
    // Meant to be easy: STRIKER flies in, then TITAN drops in and takes over on the ground.
    dmg: 0.45, hp: 1, fire: 0.9, extra: 0.4,
    env: 'canyon',
    bot: 'titan',
    swapFrom: 'jet',
    noControl: true,
    title: 'Invasion 16: Canyon Drop',
    blurb: 'Follow the mothership to the Grand Canyon.',
    seed: 151,
    path: [[0, 14, 60], [0, 14, 0], [12, 12, -90], [-8, 6, -170], [0, 0, -220], [6, 0, -265], [-6, 0, -310], [4, 0, -360], [0, 0, -410], [0, 0, -440]],
    plazas: [[0.45, 0.6]],
    steps: [
      { kind: 'say', lines: [{ who: 'volt', text: 'The mothership is parked over the Grand Canyon. They\'re drilling into the rock! Fly in low, STRIKER.' }] },
      { kind: 'move', to: 2, speed: 16, vehicle: 'jet', spawns: [sk(1.5, 'left'), sk(3, 'right'), sk(4.5, 'above')] },
      { kind: 'wave', banner: 'CANYON PATROL!', spawns: [sk(0, 'left'), sk(0.6, 'right'), sk(2, 'above'), sk(3.5, 'left')] },
      { kind: 'move', to: 4, speed: 12, vehicle: 'jet' },
      {
        kind: 'say', lines: [
          { who: 'volt', text: 'Their walkers are dug into the rock down there. Lasers just bounce off!' },
          { who: 'sprocket', text: 'Then we need something HEAVY. I built one more robot... TITAN, DROP!' },
        ],
      },
      { kind: 'swap' },
      {
        kind: 'say', lines: [
          { who: 'sprocket', text: 'Meet TITAN, the construction robot! Slow, tough, and its rivet cannon hits HARD. STRIKER, go refuel!' },
        ],
      },
      { kind: 'wave', banner: 'ROCK WALKERS!', spawns: [kr(0, 'roofL'), kr(1.2, 'roofR'), sk(2.5, 'above')] },
      { kind: 'move', to: 6, speed: 6, vehicle: 'foot', spawns: [sk(1, 'left'), kr(2.5, 'roofR')] },
      { kind: 'wave', banner: 'DUG IN!', spawns: [kr(0, 'ahead'), kr(0.8, 'roofL'), sk(2, 'right'), kr(3, 'roofR')] },
      { kind: 'move', to: 8, speed: 6, vehicle: 'foot', spawns: [sk(1.5, 'right'), kr(3, 'roofL')] },
      { kind: 'wave', banner: 'LAST WAVE!', spawns: [kr(0, 'roofR'), sk(0.8, 'left'), kr(2, 'ahead'), sk(3, 'above')] },
      { kind: 'move', to: 9, speed: 5, vehicle: 'foot' },
    ],
  },
  {
    id: 'cyn-river',
    dmg: 1.95, hp: 1.2, fire: 0.85, extra: 0.7,
    env: 'canyon',
    bot: 'titan',
    title: 'Invasion 17: River Road',
    blurb: 'Bulldoze down the river road!',
    seed: 157,
    path: [[0, 0, 20], [0, 0, -20], [6, 0, -70], [-10, 0, -150], [12, 0, -240], [-8, 0, -330], [6, 0, -400], [-4, 0, -450], [0, 0, -500], [0, 0, -530]],
    plazas: [[0, 0.12], [0.85, 1]],
    steps: [
      { kind: 'move', to: 1, speed: 5, vehicle: 'foot' },
      { kind: 'wave', banner: 'ROADBLOCK!', spawns: [kr(0, 'roofL'), kr(0.8, 'roofR'), sk(2, 'above'), kr(3, 'ahead')] },
      { kind: 'move', to: 2, speed: 6, vehicle: 'foot', spawns: [sk(1, 'left')] },
      { kind: 'say', lines: [{ who: 'volt', text: 'Raiders are coming up the river road behind you! DOZER MODE, TITAN!' }] },
      { kind: 'transform', to: 'car' },
      { kind: 'move', to: 5, speed: 22, vehicle: 'car', spawns: [rd(1.5, 'behindL'), rd(3, 'behindR'), sk(4.5, 'above'), rd(6, 'behindL'), rd(7.5, 'behindR')] },
      { kind: 'move', to: 6, speed: 22, vehicle: 'car', spawns: [rd(1, 'behindR'), rd(2, 'behindL'), sk(3, 'above')] },
      { kind: 'say', lines: [{ who: 'volt', text: 'Walkers at the end of the road. Stand up and fight!' }] },
      { kind: 'transform', to: 'robot' },
      { kind: 'wave', banner: 'RIVER WALKERS!', spawns: [kr(0, 'roofL', true), kr(0.6, 'roofR'), sk(1.8, 'above'), kr(3, 'ahead'), sk(4, 'right', true)] },
      { kind: 'move', to: 8, speed: 6, vehicle: 'foot', spawns: [kr(1, 'roofL'), sk(2, 'left')] },
      { kind: 'wave', banner: 'END OF THE ROAD!', spawns: [kr(0, 'ahead', true), kr(0.6, 'roofL'), kr(1.2, 'roofR', true), sk(2.5, 'above', true)] },
      { kind: 'move', to: 9, speed: 5, vehicle: 'foot' },
    ],
  },
  {
    id: 'cyn-bridge',
    dmg: 0.54, hp: 1.35, fire: 0.8, extra: 0.9,
    env: 'canyon',
    bot: 'titan',
    title: 'Invasion 18: Under the Bridges',
    blurb: 'Aliens are dropping from the old bridges!',
    seed: 163,
    path: [[0, 0, 20], [0, 0, -20], [-8, 0, -90], [10, 0, -170], [-6, 0, -250], [8, 0, -320], [-10, 0, -400], [6, 0, -470], [0, 0, -530], [0, 0, -560]],
    plazas: [[0.3, 0.45], [0.8, 1]],
    steps: [
      { kind: 'move', to: 2, speed: 6, vehicle: 'foot', spawns: [sk(1, 'left'), kr(2.5, 'roofR'), sk(4, 'above', true)] },
      { kind: 'wave', banner: 'FROM THE BRIDGE!', spawns: [sk(0, 'above'), sk(0.5, 'above', true), kr(1.5, 'roofL'), kr(2.2, 'roofR'), sk(3.5, 'left')] },
      { kind: 'move', to: 3, speed: 6, vehicle: 'foot', spawns: [kr(1, 'roofL', true), sk(2, 'right')] },
      { kind: 'wave', banner: 'WALKER SQUAD!', spawns: [kr(0, 'ahead', true), kr(0.6, 'roofL'), kr(1.2, 'roofR', true), sk(2.4, 'above'), kr(3.6, 'ahead')] },
      { kind: 'say', lines: [{ who: 'volt', text: 'Raiders on your tail! Dozer mode, and floor it!' }] },
      { kind: 'transform', to: 'car' },
      { kind: 'move', to: 6, speed: 24, vehicle: 'car', spawns: [rd(1, 'behindL'), rd(2, 'behindR'), sk(3.5, 'above', true), rd(5, 'behindL'), rd(6, 'behindR'), rd(7.5, 'behindL')] },
      { kind: 'transform', to: 'robot' },
      { kind: 'wave', banner: 'BRIDGE GUARDS!', spawns: [kr(0, 'roofL', true), kr(0.5, 'roofR', true), sk(1.5, 'above', true), kr(2.5, 'ahead'), sk(3.5, 'left', true), kr(4.5, 'roofR')] },
      { kind: 'move', to: 8, speed: 6, vehicle: 'foot', spawns: [sk(1, 'right', true), kr(2.5, 'roofL')] },
      { kind: 'wave', banner: 'LAST BRIDGE!', spawns: [kr(0, 'ahead', true), sk(0.6, 'above', true), kr(1.2, 'roofL', true), sk(2, 'left'), kr(3, 'roofR', true)] },
      { kind: 'move', to: 9, speed: 5, vehicle: 'foot' },
    ],
  },
  {
    id: 'cyn-rigs',
    dmg: 0.55, hp: 1.5, fire: 0.78, extra: 1.1,
    env: 'canyon',
    bot: 'titan',
    title: 'Invasion 19: The Drill Rigs',
    blurb: 'Smash the alien drill rigs!',
    seed: 167,
    path: [[0, 0, 20], [0, 0, -20], [8, 0, -100], [-8, 0, -180], [10, 0, -260], [-6, 0, -340], [6, 0, -420], [-4, 0, -500], [0, 0, -560], [0, 0, -590]],
    plazas: [[0.2, 0.35], [0.55, 0.7], [0.9, 1]],
    steps: [
      { kind: 'say', lines: [{ who: 'volt', text: 'Those drill rigs are digging for the canyon\'s power crystals. Stop them!' }] },
      { kind: 'move', to: 2, speed: 6, vehicle: 'foot', spawns: [sk(1, 'left', true), kr(2, 'roofR'), sk(3.5, 'above')] },
      { kind: 'wave', banner: 'RIG ONE!', spawns: [kr(0, 'roofL', true), kr(0.5, 'roofR', true), kr(1.2, 'ahead'), sk(2, 'above', true), sk(3, 'right'), kr(4, 'ahead', true)] },
      { kind: 'transform', to: 'car' },
      { kind: 'move', to: 4, speed: 22, vehicle: 'car', spawns: [rd(1, 'behindR'), rd(2.2, 'behindL'), sk(3.5, 'above', true), rd(4.5, 'behindR')] },
      { kind: 'transform', to: 'robot' },
      { kind: 'wave', banner: 'RIG TWO!', spawns: [kr(0, 'ahead', true), kr(0.4, 'roofL', true), kr(0.8, 'roofR'), sk(1.6, 'above', true), sk(2.4, 'left', true), kr(3.5, 'roofR', true), sk(4.5, 'right')] },
      { kind: 'move', to: 6, speed: 6, vehicle: 'foot', spawns: [kr(1, 'roofL', true), sk(2, 'right', true), kr(3, 'ahead')] },
      { kind: 'wave', banner: 'RIG THREE!', spawns: [kr(0, 'roofL', true), kr(0.4, 'roofR', true), kr(1, 'ahead', true), sk(1.8, 'above', true), sk(2.5, 'left', true), kr(3.5, 'ahead', true), sk(4.5, 'right', true)] },
      { kind: 'move', to: 9, speed: 6, vehicle: 'foot' },
    ],
  },
  {
    id: 'cyn-core',
    dmg: 1.2, hp: 2.2, fire: 0.74, extra: 1.4,
    env: 'canyon',
    bot: 'titan',
    title: 'Invasion 20: The Drill Walker',
    blurb: 'Their biggest machine. Final boss!',
    seed: 173,
    path: [[0, 0, 20], [0, 0, -20], [10, 0, -110], [-10, 0, -200], [8, 0, -290], [0, 0, -360], [0, 0, -410], [0, 0, -450]],
    plazas: [[0.8, 1]],
    boss: [0, -8, -520],
    bossHp: 3,
    steps: [
      { kind: 'say', lines: [{ who: 'volt', text: 'The mothership dropped its giant Drill Walker at the bottom of the canyon. This is it, TITAN!' }] },
      { kind: 'move', to: 2, speed: 6, vehicle: 'foot', spawns: [sk(1, 'left', true), kr(2, 'roofR', true), sk(3.5, 'above', true)] },
      { kind: 'wave', banner: 'OUTER GUARD!', spawns: [kr(0, 'roofL', true), kr(0.5, 'roofR', true), kr(1.2, 'ahead', true), sk(2, 'above', true), sk(3, 'left', true)] },
      { kind: 'transform', to: 'car' },
      { kind: 'move', to: 4, speed: 24, vehicle: 'car', spawns: [rd(1, 'behindL'), rd(1.8, 'behindR'), sk(3, 'above', true), rd(4, 'behindL'), rd(5, 'behindR')] },
      { kind: 'transform', to: 'robot' },
      { kind: 'move', to: 6, speed: 5, vehicle: 'foot' },
      { kind: 'boss', banner: 'DRILL WALKER!' },
    ],
  },
  // ---- The Arctic: RHINO, the tank robot, takes over. All review: no new math here --------
  {
    id: 'arc-drop',
    // Meant to be easy: TITAN walks in, then RHINO drops in and takes over.
    dmg: 0.45, hp: 1, fire: 0.9, extra: 0.4,
    env: 'arctic',
    bot: 'tank',
    swapFrom: 'titan',
    noControl: true,
    title: 'Invasion 21: Into the Snow',
    blurb: 'Follow the last alien ship north to the Arctic.',
    seed: 191,
    path: [[0, 0, 20], [0, 0, -20], [8, 0, -90], [-6, 0, -160], [0, 0, -210], [6, 0, -260], [-6, 0, -310], [4, 0, -360], [0, 0, -400], [0, 0, -430]],
    plazas: [[0.4, 0.55]],
    steps: [
      { kind: 'say', lines: [{ who: 'volt', text: 'Brrr! Their last ship landed in the Arctic. Walkers are coming out of the ice. Go get them, TITAN!' }] },
      { kind: 'move', to: 2, speed: 6, vehicle: 'foot', spawns: [sk(1.5, 'left'), kr(3, 'roofR')] },
      { kind: 'wave', banner: 'ICE PATROL!', spawns: [kr(0, 'roofL'), kr(1, 'roofR'), sk(2, 'above'), kr(3.5, 'ahead')] },
      { kind: 'move', to: 4, speed: 6, vehicle: 'foot' },
      {
        kind: 'say', lines: [
          { who: 'volt', text: 'TITAN\'s feet keep slipping on the ice! We need tracks out here.' },
          { who: 'sprocket', text: 'I was hoping you\'d say that. Say hello to my newest robot... a TANK! RHINO, DROP!' },
        ],
      },
      { kind: 'swap' },
      {
        kind: 'say', lines: [
          { who: 'sprocket', text: 'Meet RHINO, the tank robot! Tracks for the ice, a big cannon, and it\'s tough as a rhino. TITAN, go warm up!' },
        ],
      },
      { kind: 'wave', banner: 'SNOW WALKERS!', spawns: [kr(0, 'roofL'), kr(1.2, 'roofR'), sk(2.5, 'above')] },
      { kind: 'move', to: 6, speed: 6, vehicle: 'foot', spawns: [sk(1, 'left'), kr(2.5, 'roofR')] },
      { kind: 'wave', banner: 'OUT OF THE ICE!', spawns: [kr(0, 'ahead'), kr(0.8, 'roofL'), sk(2, 'right'), kr(3, 'roofR')] },
      { kind: 'move', to: 8, speed: 6, vehicle: 'foot', spawns: [sk(1.5, 'right'), kr(3, 'roofL')] },
      { kind: 'wave', banner: 'LAST WAVE!', spawns: [kr(0, 'roofR'), sk(0.8, 'left'), kr(2, 'ahead'), sk(3, 'above')] },
      { kind: 'move', to: 9, speed: 5, vehicle: 'foot' },
    ],
  },
  {
    id: 'arc-tundra',
    dmg: 0.56, hp: 1.2, fire: 0.85, extra: 0.7,
    env: 'arctic',
    bot: 'tank',
    title: 'Invasion 22: Tundra Run',
    blurb: 'Tank mode across the frozen tundra!',
    seed: 193,
    path: [[0, 0, 20], [0, 0, -20], [6, 0, -70], [-10, 0, -150], [12, 0, -240], [-8, 0, -330], [6, 0, -400], [-4, 0, -450], [0, 0, -500], [0, 0, -530]],
    plazas: [[0, 0.12], [0.85, 1]],
    steps: [
      { kind: 'move', to: 1, speed: 5, vehicle: 'foot' },
      { kind: 'wave', banner: 'SNOWDRIFT AMBUSH!', spawns: [kr(0, 'roofL'), kr(0.8, 'roofR'), sk(2, 'above'), kr(3, 'ahead')] },
      { kind: 'move', to: 2, speed: 6, vehicle: 'foot', spawns: [sk(1, 'left')] },
      { kind: 'say', lines: [{ who: 'volt', text: 'Raiders on snow-bikes, right behind you! TANK MODE, RHINO!' }] },
      { kind: 'transform', to: 'car' },
      { kind: 'move', to: 5, speed: 22, vehicle: 'car', spawns: [rd(1.5, 'behindL'), rd(3, 'behindR'), sk(4.5, 'above'), rd(6, 'behindL'), rd(7.5, 'behindR')] },
      { kind: 'move', to: 6, speed: 22, vehicle: 'car', spawns: [rd(1, 'behindR'), rd(2, 'behindL'), sk(3, 'above')] },
      { kind: 'say', lines: [{ who: 'volt', text: 'Walkers dug in up ahead. Stand up and blast them!' }] },
      { kind: 'transform', to: 'robot' },
      { kind: 'wave', banner: 'TUNDRA WALKERS!', spawns: [kr(0, 'roofL', true), kr(0.6, 'roofR'), sk(1.8, 'above'), kr(3, 'ahead'), sk(4, 'right', true)] },
      { kind: 'move', to: 8, speed: 6, vehicle: 'foot', spawns: [kr(1, 'roofL'), sk(2, 'left')] },
      { kind: 'wave', banner: 'WHITEOUT!', spawns: [kr(0, 'ahead', true), kr(0.6, 'roofL'), kr(1.2, 'roofR', true), sk(2.5, 'above', true)] },
      { kind: 'move', to: 9, speed: 5, vehicle: 'foot' },
    ],
  },
  {
    id: 'arc-river',
    dmg: 0.19, hp: 1.35, fire: 0.8, extra: 0.9,
    env: 'arctic',
    bot: 'tank',
    title: 'Invasion 23: The Frozen River',
    blurb: 'Race along the frozen river!',
    seed: 197,
    path: [[0, 0, 20], [0, 0, -20], [-8, 0, -90], [10, 0, -170], [-6, 0, -250], [8, 0, -320], [-10, 0, -400], [6, 0, -470], [0, 0, -530], [0, 0, -560]],
    plazas: [[0.3, 0.45], [0.8, 1]],
    steps: [
      { kind: 'move', to: 2, speed: 6, vehicle: 'foot', spawns: [sk(1, 'left'), kr(2.5, 'roofR'), sk(4, 'above', true)] },
      { kind: 'wave', banner: 'ON THE ICE!', spawns: [sk(0, 'above'), sk(0.5, 'above', true), kr(1.5, 'roofL'), kr(2.2, 'roofR'), sk(3.5, 'left')] },
      { kind: 'transform', to: 'car' },
      { kind: 'move', to: 5, speed: 24, vehicle: 'car', spawns: [rd(1, 'behindL'), rd(2, 'behindR'), sk(3.5, 'above', true), rd(5, 'behindL'), rd(6, 'behindR'), rd(7.5, 'behindL')] },
      { kind: 'transform', to: 'robot' },
      { kind: 'wave', banner: 'ICE BRIDGE!', spawns: [kr(0, 'roofL', true), kr(0.5, 'roofR', true), sk(1.5, 'above', true), kr(2.5, 'ahead'), sk(3.5, 'left', true), kr(4.5, 'roofR')] },
      { kind: 'move', to: 6, speed: 6, vehicle: 'foot', spawns: [sk(1, 'right', true), kr(2.5, 'roofL')] },
      { kind: 'transform', to: 'car' },
      { kind: 'move', to: 8, speed: 22, vehicle: 'car', spawns: [rd(1, 'behindR'), rd(2.2, 'behindL'), sk(3.5, 'above', true), rd(4.5, 'behindR')] },
      { kind: 'transform', to: 'robot' },
      { kind: 'wave', banner: 'RIVER MOUTH!', spawns: [kr(0, 'ahead', true), sk(0.6, 'above', true), kr(1.2, 'roofL', true), sk(2, 'left'), kr(3, 'roofR', true)] },
      { kind: 'move', to: 9, speed: 5, vehicle: 'foot' },
    ],
  },
  {
    id: 'arc-base',
    dmg: 0.16, hp: 1.5, fire: 0.78, extra: 1.1,
    env: 'arctic',
    bot: 'tank',
    title: 'Invasion 24: The Research Base',
    blurb: 'Take back the old research base!',
    seed: 199,
    path: [[0, 0, 20], [0, 0, -20], [8, 0, -100], [-8, 0, -180], [10, 0, -260], [-6, 0, -340], [6, 0, -420], [-4, 0, -500], [0, 0, -560], [0, 0, -590]],
    plazas: [[0.2, 0.35], [0.55, 0.7], [0.9, 1]],
    steps: [
      { kind: 'say', lines: [{ who: 'volt', text: 'They took over the old research base. The scientists need it back!' }] },
      { kind: 'move', to: 2, speed: 6, vehicle: 'foot', spawns: [sk(1, 'left', true), kr(2, 'roofR'), sk(3.5, 'above')] },
      { kind: 'wave', banner: 'THE GATE!', spawns: [kr(0, 'roofL', true), kr(0.5, 'roofR', true), kr(1.2, 'ahead'), sk(2, 'above', true), sk(3, 'right'), kr(4, 'ahead', true)] },
      { kind: 'transform', to: 'car' },
      { kind: 'move', to: 4, speed: 22, vehicle: 'car', spawns: [rd(1, 'behindR'), rd(2.2, 'behindL'), sk(3.5, 'above', true), rd(4.5, 'behindR')] },
      { kind: 'transform', to: 'robot' },
      { kind: 'wave', banner: 'THE DOMES!', spawns: [kr(0, 'ahead', true), kr(0.4, 'roofL', true), kr(0.8, 'roofR'), sk(1.6, 'above', true), sk(2.4, 'left', true), kr(3.5, 'roofR', true), sk(4.5, 'right')] },
      { kind: 'move', to: 6, speed: 6, vehicle: 'foot', spawns: [kr(1, 'roofL', true), sk(2, 'right', true), kr(3, 'ahead')] },
      { kind: 'wave', banner: 'THE RADIO MAST!', spawns: [kr(0, 'roofL', true), kr(0.4, 'roofR', true), kr(1, 'ahead', true), sk(1.8, 'above', true), sk(2.5, 'left', true), kr(3.5, 'ahead', true), sk(4.5, 'right', true)] },
      { kind: 'move', to: 9, speed: 6, vehicle: 'foot' },
    ],
  },
  {
    id: 'arc-core',
    dmg: 0.36, hp: 2.2, fire: 0.74, extra: 1.4,
    env: 'arctic',
    bot: 'tank',
    title: 'Invasion 25: The Ice Walker',
    blurb: 'Their last machine, under the ice. Boss!',
    seed: 211,
    path: [[0, 0, 20], [0, 0, -20], [10, 0, -110], [-10, 0, -200], [8, 0, -290], [0, 0, -360], [0, 0, -410], [0, 0, -450]],
    plazas: [[0.8, 1]],
    boss: [0, -8, -520],
    bossHp: 3,
    steps: [
      { kind: 'say', lines: [{ who: 'volt', text: 'Their biggest walker is breaking out of the ice. This is it, RHINO!' }] },
      { kind: 'move', to: 2, speed: 6, vehicle: 'foot', spawns: [sk(1, 'left', true), kr(2, 'roofR', true), sk(3.5, 'above', true)] },
      { kind: 'wave', banner: 'ICE GUARDS!', spawns: [kr(0, 'roofL', true), kr(0.5, 'roofR', true), kr(1.2, 'ahead', true), sk(2, 'above', true), sk(3, 'left', true)] },
      { kind: 'transform', to: 'car' },
      { kind: 'move', to: 4, speed: 24, vehicle: 'car', spawns: [rd(1, 'behindL'), rd(1.8, 'behindR'), sk(3, 'above', true), rd(4, 'behindL'), rd(5, 'behindR')] },
      { kind: 'transform', to: 'robot' },
      { kind: 'move', to: 6, speed: 5, vehicle: 'foot' },
      { kind: 'boss', banner: 'ICE WALKER!' },
    ],
  },
  // ---- The Counterattack: aliens everywhere at once. He picks any robot; all review ----------
  {
    id: 'tour-city',
    dmg: 1.3, hp: 1.4, fire: 0.8, extra: 1,
    env: 'city',
    area: 'tour',
    pick: true,
    title: 'Invasion 26: Back to the City',
    blurb: 'Pick any robot!',
    seed: 223,
    path: [[0, 0, 20], [0, 0, -20], [8, 0, -100], [-8, 0, -180], [10, 0, -260], [-6, 0, -340], [6, 0, -420], [-4, 0, -500], [0, 0, -560], [0, 0, -590]],
    plazas: [[0.45, 0.6], [0.85, 1]],
    steps: [
      { kind: 'say', lines: [{ who: 'volt', text: 'They\'re back in the city, right where it all started! Show them what your robot can do now.' }] },
      { kind: 'move', to: 2, speed: 6, vehicle: 'foot', spawns: [sk(1, 'left'), kr(2, 'roofR'), sk(3.5, 'above')] },
      { kind: 'wave', banner: 'DOWNTOWN!', spawns: [kr(0, 'roofL', true), kr(0.6, 'roofR'), sk(1.5, 'above', true), kr(2.5, 'ahead'), sk(3.5, 'right')] },
      { kind: 'transform', to: 'car' },
      { kind: 'move', to: 5, speed: 22, vehicle: 'car', spawns: [rd(1.2, 'behindL'), rd(2.5, 'behindR'), sk(3.5, 'above'), rd(5, 'behindL')] },
      { kind: 'transform', to: 'robot' },
      { kind: 'wave', banner: 'CITY HALL!', spawns: [kr(0, 'ahead', true), kr(0.5, 'roofL', true), sk(1.4, 'above', true), sk(2.2, 'left'), kr(3.2, 'roofR', true)] },
      { kind: 'move', to: 8, speed: 6, vehicle: 'foot', spawns: [kr(1, 'roofL'), sk(2.5, 'right', true)] },
      { kind: 'wave', banner: 'LAST WAVE!', spawns: [kr(0, 'roofR', true), sk(0.6, 'above', true), kr(1.4, 'ahead', true), sk(2.4, 'left', true)] },
      { kind: 'move', to: 9, speed: 5, vehicle: 'foot' },
    ],
  },
  {
    id: 'tour-sands',
    dmg: 0.75, hp: 1.5, fire: 0.8, extra: 1.1,
    env: 'desert',
    area: 'tour',
    pick: true,
    title: 'Invasion 27: Sandstorm Strike',
    blurb: 'Pick a robot. Reinforcements coming!',
    seed: 227,
    path: [[0, 0, 20], [0, 0, -20], [8, 0, -100], [-8, 0, -180], [10, 0, -260], [-6, 0, -340], [6, 0, -420], [-4, 0, -500], [0, 0, -560], [0, 0, -590]],
    plazas: [[0.45, 0.6], [0.85, 1]],
    steps: [
      { kind: 'say', lines: [{ who: 'volt', text: 'A sandstorm full of saucers is rolling over the pyramids. Here they come!' }] },
      { kind: 'move', to: 2, speed: 6, vehicle: 'foot', spawns: [sk(1, 'left', true), kr(2, 'roofR'), sk(3.5, 'above')] },
      { kind: 'wave', banner: 'SANDSTORM!', spawns: [sk(0, 'left', true), sk(0.5, 'right', true), kr(1.2, 'roofL'), sk(2, 'above', true), kr(3, 'ahead', true), sk(4, 'right')] },
      { kind: 'move', to: 3, speed: 6, vehicle: 'foot', spawns: [kr(1, 'roofL', true)] },
      {
        kind: 'say', lines: [
          { who: 'volt', text: 'There are too many of them! We need REINFORCEMENTS!' },
          { who: 'sprocket', text: 'Sending one more robot in. Two robots, double the blasting!' },
        ],
      },
      { kind: 'reinforce' },
      { kind: 'wave', banner: 'TEAM UP!', spawns: [kr(0, 'roofL', true), kr(0.4, 'roofR', true), sk(1, 'above', true), sk(1.6, 'left', true), kr(2.4, 'ahead', true), sk(3.2, 'right', true), kr(4.2, 'roofL', true)] },
      { kind: 'transform', to: 'car' },
      { kind: 'move', to: 6, speed: 22, vehicle: 'car', spawns: [rd(1, 'behindL'), rd(2, 'behindR'), sk(3, 'above', true), rd(4.5, 'behindL'), rd(5.5, 'behindR')] },
      { kind: 'transform', to: 'robot' },
      { kind: 'wave', banner: 'THE SPHINX!', spawns: [kr(0, 'ahead', true), kr(0.4, 'roofL', true), kr(0.8, 'roofR', true), sk(1.6, 'above', true), sk(2.4, 'left', true), kr(3.4, 'ahead', true), sk(4.4, 'right', true)] },
      { kind: 'move', to: 8, speed: 6, vehicle: 'foot', spawns: [kr(1, 'roofL', true), sk(2, 'right', true), kr(3, 'ahead', true)] },
      { kind: 'wave', banner: 'BLOW THEM AWAY!', spawns: [kr(0, 'roofL', true), kr(0.5, 'roofR', true), sk(1.2, 'above', true), sk(2, 'left', true), kr(3, 'ahead', true), sk(4, 'right', true)] },
      { kind: 'move', to: 9, speed: 5, vehicle: 'foot' },
    ],
  },
  {
    id: 'tour-jungle',
    dmg: 0.75, hp: 1.5, fire: 0.8, extra: 1.1,
    env: 'jungle',
    area: 'tour',
    pick: true,
    title: 'Invasion 28: Jungle Rescue',
    blurb: 'Pick any robot!',
    seed: 229,
    path: [[0, 0, 20], [0, 0, -20], [8, 0, -100], [-8, 0, -180], [10, 0, -260], [-6, 0, -340], [6, 0, -420], [-4, 0, -500], [0, 0, -560], [0, 0, -590]],
    plazas: [[0.45, 0.6], [0.85, 1]],
    steps: [
      { kind: 'say', lines: [{ who: 'volt', text: 'They\'re back in the Amazon, under the giant trees. Clear the old causeway!' }] },
      { kind: 'move', to: 2, speed: 6, vehicle: 'foot', spawns: [sk(1, 'left'), kr(2, 'roofR', true), sk(3.5, 'above', true)] },
      { kind: 'wave', banner: 'TREETOP AMBUSH!', spawns: [sk(0, 'above', true), sk(0.5, 'left', true), kr(1.2, 'roofL', true), kr(2, 'roofR'), sk(3, 'right', true)] },
      { kind: 'transform', to: 'car' },
      { kind: 'move', to: 4, speed: 22, vehicle: 'car', spawns: [rd(1, 'behindR'), rd(2.2, 'behindL'), sk(3.5, 'above', true), rd(4.5, 'behindR')] },
      { kind: 'transform', to: 'robot' },
      { kind: 'wave', banner: 'THE RUINS!', spawns: [kr(0, 'ahead', true), kr(0.4, 'roofL', true), kr(0.8, 'roofR'), sk(1.6, 'above', true), sk(2.4, 'left', true), kr(3.5, 'roofR', true)] },
      { kind: 'move', to: 7, speed: 6, vehicle: 'foot', spawns: [kr(1, 'roofL', true), sk(2, 'right', true), kr(3, 'ahead')] },
      { kind: 'wave', banner: 'HIVE PODS!', spawns: [kr(0, 'roofL', true), kr(0.4, 'roofR', true), kr(1, 'ahead', true), sk(1.8, 'above', true), sk(2.6, 'left', true), kr(3.6, 'ahead', true)] },
      { kind: 'move', to: 9, speed: 5, vehicle: 'foot' },
    ],
  },
  {
    id: 'tour-canyon',
    dmg: 0.73, hp: 1.6, fire: 0.8, extra: 1.2,
    env: 'canyon',
    area: 'tour',
    pick: true,
    title: 'Invasion 29: Canyon Siege',
    blurb: 'Pick a robot. Reinforcements coming!',
    seed: 233,
    path: [[0, 0, 20], [0, 0, -20], [8, 0, -100], [-8, 0, -180], [10, 0, -260], [-6, 0, -340], [6, 0, -420], [-4, 0, -500], [0, 0, -560], [0, 0, -590]],
    plazas: [[0.45, 0.6], [0.85, 1]],
    steps: [
      { kind: 'say', lines: [{ who: 'volt', text: 'They\'re attacking the canyon from both rims at once. Hold the river road!' }] },
      { kind: 'move', to: 2, speed: 6, vehicle: 'foot', spawns: [sk(1, 'left', true), kr(2, 'roofR', true), sk(3.5, 'above', true)] },
      { kind: 'wave', banner: 'FROM THE RIMS!', spawns: [kr(0, 'roofL', true), kr(0.5, 'roofR', true), sk(1.2, 'above', true), kr(2, 'ahead', true), sk(3, 'left', true), sk(4, 'right', true)] },
      {
        kind: 'say', lines: [
          { who: 'volt', text: 'Walkers on BOTH rims! We need reinforcements, now!' },
          { who: 'sprocket', text: 'On its way! Look up!' },
        ],
      },
      { kind: 'reinforce' },
      { kind: 'wave', banner: 'TEAM UP!', spawns: [kr(0, 'roofL', true), kr(0.4, 'roofR', true), sk(1, 'above', true), sk(1.6, 'left', true), kr(2.4, 'ahead', true), sk(3.2, 'right', true), kr(4.2, 'roofL', true)] },
      { kind: 'move', to: 4, speed: 6, vehicle: 'foot', spawns: [kr(1, 'roofL', true), sk(2, 'right', true)] },
      { kind: 'transform', to: 'car' },
      { kind: 'move', to: 7, speed: 24, vehicle: 'car', spawns: [rd(1, 'behindL'), rd(1.8, 'behindR'), sk(3, 'above', true), rd(4, 'behindL'), rd(5, 'behindR'), rd(6.5, 'behindL')] },
      { kind: 'transform', to: 'robot' },
      { kind: 'wave', banner: 'DRILL RIGS!', spawns: [kr(0, 'ahead', true), kr(0.4, 'roofL', true), kr(0.8, 'roofR', true), sk(1.6, 'above', true), sk(2.4, 'left', true), kr(3.4, 'ahead', true), sk(4.4, 'right', true)] },
      { kind: 'move', to: 9, speed: 5, vehicle: 'foot' },
    ],
  },
  {
    id: 'tour-ice',
    dmg: 1.22, hp: 2.2, fire: 0.8, extra: 1.4,
    env: 'arctic',
    area: 'tour',
    pick: true,
    title: 'Invasion 30: The Last Stand',
    blurb: 'Pick a robot, call reinforcements. Final boss!',
    seed: 239,
    path: [[0, 0, 20], [0, 0, -20], [10, 0, -110], [-10, 0, -200], [8, 0, -290], [0, 0, -360], [0, 0, -410], [0, 0, -450]],
    plazas: [[0.8, 1]],
    boss: [0, -8, -520],
    bossHp: 3.5,
    steps: [
      { kind: 'say', lines: [{ who: 'volt', text: 'Every alien that\'s left is heading for the Arctic. This is their last stand!' }] },
      { kind: 'move', to: 2, speed: 6, vehicle: 'foot', spawns: [sk(1, 'left', true), kr(2, 'roofR', true), sk(3.5, 'above', true)] },
      { kind: 'wave', banner: 'ICE FORTRESS!', spawns: [kr(0, 'roofL', true), kr(0.5, 'roofR', true), kr(1.2, 'ahead', true), sk(2, 'above', true), sk(3, 'left', true)] },
      {
        kind: 'say', lines: [
          { who: 'volt', text: 'Their biggest walker is waking up under the ice. We need everyone!' },
          { who: 'sprocket', text: 'Reinforcements, GO!' },
        ],
      },
      { kind: 'reinforce' },
      { kind: 'transform', to: 'car' },
      { kind: 'move', to: 4, speed: 24, vehicle: 'car', spawns: [rd(1, 'behindL'), rd(1.8, 'behindR'), sk(3, 'above', true), rd(4, 'behindL'), rd(5, 'behindR')] },
      { kind: 'transform', to: 'robot' },
      { kind: 'move', to: 6, speed: 5, vehicle: 'foot' },
      { kind: 'boss', banner: 'MEGA ICE WALKER!' },
    ],
  },
  // ---- The Deep: TRIDENT, the submarine robot. Dividing is the one new thing here ----------
  {
    id: 'sea-drop',
    // Meant to be easy: RHINO rolls into the shallows, then TRIDENT drops in and takes over.
    dmg: 0.4, hp: 1, fire: 0.9, extra: 0.4,
    env: 'ocean',
    bot: 'sub',
    swapFrom: 'tank',
    noControl: true,
    title: 'Invasion 31: Into the Deep',
    blurb: 'The aliens dove into the ocean. Follow them!',
    seed: 241,
    path: [[0, 0, 20], [0, 0, -20], [8, 0, -90], [-6, 0, -160], [0, 0, -210], [6, 0, -260], [-6, 0, -310], [4, 0, -360], [0, 0, -400], [0, 0, -430]],
    plazas: [[0.4, 0.55]],
    steps: [
      { kind: 'say', lines: [{ who: 'volt', text: 'The last of them dove under the ocean! RHINO, roll in and see how deep it goes.' }] },
      { kind: 'move', to: 2, speed: 5, vehicle: 'foot', spawns: [sk(1.5, 'left'), kr(3, 'roofR')] },
      { kind: 'wave', banner: 'SEA FLOOR PATROL!', spawns: [kr(0, 'roofL'), kr(1, 'roofR'), sk(2, 'above'), kr(3.5, 'ahead')] },
      { kind: 'move', to: 4, speed: 5, vehicle: 'foot' },
      {
        kind: 'say', lines: [
          { who: 'volt', text: 'RHINO is way too heavy down here. It can hardly move!' },
          { who: 'sprocket', text: 'Then it\'s time for my best robot yet. A SUBMARINE! TRIDENT, DIVE!' },
        ],
      },
      { kind: 'swap' },
      {
        kind: 'say', lines: [
          { who: 'sprocket', text: 'Meet TRIDENT, the submarine robot! It swims, it torpedoes, and it LOVES the deep. RHINO, go dry off!' },
        ],
      },
      { kind: 'wave', banner: 'DEEP WALKERS!', spawns: [kr(0, 'roofL'), kr(1.2, 'roofR'), sk(2.5, 'above')] },
      { kind: 'move', to: 6, speed: 6, vehicle: 'foot', spawns: [sk(1, 'left'), kr(2.5, 'roofR')] },
      { kind: 'wave', banner: 'ALIEN DOMES!', spawns: [kr(0, 'ahead'), kr(0.8, 'roofL'), sk(2, 'right'), kr(3, 'roofR')] },
      { kind: 'move', to: 8, speed: 6, vehicle: 'foot', spawns: [sk(1.5, 'right'), kr(3, 'roofL')] },
      { kind: 'wave', banner: 'LAST WAVE!', spawns: [kr(0, 'roofR'), sk(0.8, 'left'), kr(2, 'ahead'), sk(3, 'above')] },
      { kind: 'move', to: 9, speed: 5, vehicle: 'foot' },
    ],
  },
  {
    id: 'sea-kelp',
    dmg: 1.37, hp: 1.2, fire: 0.85, extra: 0.7,
    env: 'ocean',
    bot: 'sub',
    title: 'Invasion 32: The Kelp Forest',
    blurb: 'Swim through the swaying kelp forest!',
    seed: 251,
    path: [[0, 0, 20], [0, 0, -20], [8, 0, -100], [-8, 0, -180], [10, 0, -260], [-6, 0, -340], [6, 0, -420], [-4, 0, -500], [0, 0, -560], [0, 0, -590]],
    plazas: [[0, 0.12], [0.85, 1]],
    steps: [
      { kind: 'move', to: 1, speed: 5, vehicle: 'foot' },
      { kind: 'wave', banner: 'IN THE KELP!', spawns: [kr(0, 'roofL'), kr(0.8, 'roofR'), sk(2, 'above'), kr(3, 'ahead')] },
      { kind: 'move', to: 2, speed: 6, vehicle: 'foot', spawns: [sk(1, 'left')] },
      { kind: 'say', lines: [{ who: 'volt', text: 'Alien jet-skis coming up behind you! SUB MODE, TRIDENT!' }] },
      { kind: 'transform', to: 'car' },
      { kind: 'move', to: 5, speed: 22, vehicle: 'car', spawns: [rd(1.5, 'behindL'), rd(3, 'behindR'), sk(4.5, 'above'), rd(6, 'behindL'), rd(7.5, 'behindR')] },
      { kind: 'move', to: 6, speed: 22, vehicle: 'car', spawns: [rd(1, 'behindR'), rd(2, 'behindL'), sk(3, 'above')] },
      { kind: 'say', lines: [{ who: 'volt', text: 'Walkers in the clearing. Stand up and fight!' }] },
      { kind: 'transform', to: 'robot' },
      { kind: 'wave', banner: 'KELP CLEARING!', spawns: [kr(0, 'roofL', true), kr(0.6, 'roofR'), sk(1.8, 'above'), kr(3, 'ahead'), sk(4, 'right', true)] },
      { kind: 'move', to: 8, speed: 6, vehicle: 'foot', spawns: [kr(1, 'roofL'), sk(2, 'left')] },
      { kind: 'wave', banner: 'OUT OF THE WEEDS!', spawns: [kr(0, 'ahead', true), kr(0.6, 'roofL'), kr(1.2, 'roofR', true), sk(2.5, 'above', true)] },
      { kind: 'move', to: 9, speed: 5, vehicle: 'foot' },
    ],
  },
  {
    id: 'sea-wreck',
    dmg: 0.52, hp: 1.35, fire: 0.8, extra: 0.9,
    env: 'ocean',
    bot: 'sub',
    title: 'Invasion 33: The Sunken Ship',
    blurb: 'Aliens are hiding in an old shipwreck!',
    seed: 257,
    path: [[0, 0, 20], [0, 0, -20], [8, 0, -100], [-8, 0, -180], [10, 0, -260], [-6, 0, -340], [6, 0, -420], [-4, 0, -500], [0, 0, -560], [0, 0, -590]],
    plazas: [[0.3, 0.45], [0.8, 1]],
    steps: [
      { kind: 'move', to: 2, speed: 6, vehicle: 'foot', spawns: [sk(1, 'left'), kr(2.5, 'roofR'), sk(4, 'above', true)] },
      { kind: 'wave', banner: 'THE WRECK!', spawns: [sk(0, 'above'), sk(0.5, 'above', true), kr(1.5, 'roofL'), kr(2.2, 'roofR'), sk(3.5, 'left')] },
      { kind: 'transform', to: 'car' },
      { kind: 'move', to: 5, speed: 24, vehicle: 'car', spawns: [rd(1, 'behindL'), rd(2, 'behindR'), sk(3.5, 'above', true), rd(5, 'behindL'), rd(6, 'behindR'), rd(7.5, 'behindL')] },
      { kind: 'transform', to: 'robot' },
      { kind: 'wave', banner: 'CAPTAIN\'S CABIN!', spawns: [kr(0, 'roofL', true), kr(0.5, 'roofR', true), sk(1.5, 'above', true), kr(2.5, 'ahead'), sk(3.5, 'left', true), kr(4.5, 'roofR')] },
      { kind: 'move', to: 7, speed: 6, vehicle: 'foot', spawns: [sk(1, 'right', true), kr(2.5, 'roofL')] },
      { kind: 'wave', banner: 'TREASURE GUARDS!', spawns: [kr(0, 'ahead', true), sk(0.6, 'above', true), kr(1.2, 'roofL', true), sk(2, 'left'), kr(3, 'roofR', true)] },
      { kind: 'move', to: 9, speed: 5, vehicle: 'foot' },
    ],
  },
  {
    id: 'sea-reef',
    dmg: 0.38, hp: 1.5, fire: 0.78, extra: 1.1,
    env: 'ocean',
    bot: 'sub',
    title: 'Invasion 34: Coral Canyon',
    blurb: 'Chase them through the coral reef!',
    seed: 263,
    path: [[0, 0, 20], [0, 0, -20], [8, 0, -100], [-8, 0, -180], [10, 0, -260], [-6, 0, -340], [6, 0, -420], [-4, 0, -500], [0, 0, -560], [0, 0, -590]],
    plazas: [[0.2, 0.35], [0.55, 0.7], [0.9, 1]],
    steps: [
      { kind: 'say', lines: [{ who: 'volt', text: 'They\'re draining power from the coral reef. Stop them before it goes dark!' }] },
      { kind: 'move', to: 2, speed: 6, vehicle: 'foot', spawns: [sk(1, 'left', true), kr(2, 'roofR'), sk(3.5, 'above')] },
      { kind: 'wave', banner: 'THE REEF!', spawns: [kr(0, 'roofL', true), kr(0.5, 'roofR', true), kr(1.2, 'ahead'), sk(2, 'above', true), sk(3, 'right'), kr(4, 'ahead', true)] },
      { kind: 'transform', to: 'car' },
      { kind: 'move', to: 4, speed: 22, vehicle: 'car', spawns: [rd(1, 'behindR'), rd(2.2, 'behindL'), sk(3.5, 'above', true), rd(4.5, 'behindR')] },
      { kind: 'transform', to: 'robot' },
      { kind: 'wave', banner: 'CORAL CAVES!', spawns: [kr(0, 'ahead', true), kr(0.4, 'roofL', true), kr(0.8, 'roofR'), sk(1.6, 'above', true), sk(2.4, 'left', true), kr(3.5, 'roofR', true), sk(4.5, 'right')] },
      { kind: 'move', to: 6, speed: 6, vehicle: 'foot', spawns: [kr(1, 'roofL', true), sk(2, 'right', true), kr(3, 'ahead')] },
      { kind: 'wave', banner: 'POWER PODS!', spawns: [kr(0, 'roofL', true), kr(0.4, 'roofR', true), kr(1, 'ahead', true), sk(1.8, 'above', true), sk(2.5, 'left', true), kr(3.5, 'ahead', true), sk(4.5, 'right', true)] },
      { kind: 'move', to: 9, speed: 6, vehicle: 'foot' },
    ],
  },
  {
    id: 'sea-deep',
    dmg: 1.06, hp: 2.2, fire: 0.74, extra: 1.4,
    env: 'ocean',
    bot: 'sub',
    title: 'Invasion 35: The Abyss',
    blurb: 'Their last machine, at the very bottom. Boss!',
    seed: 269,
    path: [[0, 0, 20], [0, 0, -20], [10, 0, -110], [-10, 0, -200], [8, 0, -290], [0, 0, -360], [0, 0, -410], [0, 0, -450]],
    plazas: [[0.8, 1]],
    boss: [0, -8, -520],
    bossHp: 3,
    steps: [
      { kind: 'say', lines: [{ who: 'volt', text: 'At the very bottom of the ocean... their biggest walker yet. Go get it, TRIDENT!' }] },
      { kind: 'move', to: 2, speed: 6, vehicle: 'foot', spawns: [sk(1, 'left', true), kr(2, 'roofR', true), sk(3.5, 'above', true)] },
      { kind: 'wave', banner: 'ABYSS GUARDS!', spawns: [kr(0, 'roofL', true), kr(0.5, 'roofR', true), kr(1.2, 'ahead', true), sk(2, 'above', true), sk(3, 'left', true)] },
      { kind: 'transform', to: 'car' },
      { kind: 'move', to: 4, speed: 24, vehicle: 'car', spawns: [rd(1, 'behindL'), rd(1.8, 'behindR'), sk(3, 'above', true), rd(4, 'behindL'), rd(5, 'behindR')] },
      { kind: 'transform', to: 'robot' },
      { kind: 'move', to: 6, speed: 5, vehicle: 'foot' },
      { kind: 'boss', banner: 'KRAKEN WALKER!' },
    ],
  },
  // ---- Volcano Island: PHANTOM, the stealth robot. Fractions are the one new thing here ----------
  {
    id: 'vol-drop',
    // Meant to be easy: TRIDENT climbs out onto the beach, then PHANTOM drops in and takes over.
    dmg: 0.4, hp: 1, fire: 0.9, extra: 0.4,
    env: 'volcano',
    bot: 'stealth',
    swapFrom: 'sub',
    noControl: true,
    title: 'Invasion 36: Volcano Island',
    blurb: 'Their last ship is hiding in the volcano smoke!',
    seed: 281,
    path: [[0, 0, 20], [0, 0, -20], [8, 0, -90], [-6, 0, -160], [0, 0, -210], [6, 0, -260], [-6, 0, -310], [4, 0, -360], [0, 0, -400], [0, 0, -430]],
    plazas: [[0.4, 0.55]],
    steps: [
      { kind: 'say', lines: [{ who: 'volt', text: 'TRIDENT, swim up onto the beach and take a look around. Careful, the rocks are HOT!' }] },
      { kind: 'move', to: 2, speed: 5, vehicle: 'foot', spawns: [sk(1.5, 'left'), kr(3, 'roofR')] },
      { kind: 'wave', banner: 'BEACH PATROL!', spawns: [kr(0, 'roofL'), kr(1, 'roofR'), sk(2, 'above'), kr(3.5, 'ahead')] },
      { kind: 'move', to: 4, speed: 5, vehicle: 'foot' },
      {
        kind: 'say', lines: [
          { who: 'volt', text: 'TRIDENT is drying out up here, and the smoke is full of hidden aliens!' },
          { who: 'sprocket', text: 'Then send in the sneakiest robot I\'ve ever built. PHANTOM, UNCLOAK!' },
        ],
      },
      { kind: 'swap' },
      {
        kind: 'say', lines: [
          { who: 'sprocket', text: 'Meet PHANTOM, the stealth robot! It can turn invisible, and it rides a hoverbike. TRIDENT, back to the water!' },
        ],
      },
      { kind: 'wave', banner: 'ASH WALKERS!', spawns: [kr(0, 'roofL'), kr(1.2, 'roofR'), sk(2.5, 'above')] },
      { kind: 'move', to: 6, speed: 6, vehicle: 'foot', spawns: [sk(1, 'left'), kr(2.5, 'roofR')] },
      { kind: 'wave', banner: 'LAVA LOOKOUTS!', spawns: [kr(0, 'ahead'), kr(0.8, 'roofL'), sk(2, 'right'), kr(3, 'roofR')] },
      { kind: 'move', to: 8, speed: 6, vehicle: 'foot', spawns: [sk(1.5, 'right'), kr(3, 'roofL')] },
      { kind: 'wave', banner: 'LAST WAVE!', spawns: [kr(0, 'roofR'), sk(0.8, 'left'), kr(2, 'ahead'), sk(3, 'above')] },
      { kind: 'move', to: 9, speed: 5, vehicle: 'foot' },
    ],
  },
  {
    id: 'vol-ash',
    dmg: 0.51, hp: 1.2, fire: 0.85, extra: 0.7,
    env: 'volcano',
    bot: 'stealth',
    title: 'Invasion 37: The Ash Fields',
    blurb: 'Sneak across the smoky ash fields!',
    seed: 293,
    path: [[0, 0, 20], [0, 0, -20], [8, 0, -100], [-8, 0, -180], [10, 0, -260], [-6, 0, -340], [6, 0, -420], [-4, 0, -500], [0, 0, -560], [0, 0, -590]],
    plazas: [[0, 0.12], [0.85, 1]],
    steps: [
      { kind: 'move', to: 1, speed: 5, vehicle: 'foot' },
      { kind: 'wave', banner: 'IN THE ASH!', spawns: [kr(0, 'roofL'), kr(0.8, 'roofR'), sk(2, 'above'), kr(3, 'ahead')] },
      { kind: 'move', to: 2, speed: 6, vehicle: 'foot', spawns: [sk(1, 'left')] },
      { kind: 'say', lines: [{ who: 'volt', text: 'Alien racers on the lava road! HOVERBIKE, PHANTOM!' }] },
      { kind: 'transform', to: 'car' },
      { kind: 'move', to: 5, speed: 22, vehicle: 'car', spawns: [rd(1.5, 'behindL'), rd(3, 'behindR'), sk(4.5, 'above'), rd(6, 'behindL'), rd(7.5, 'behindR')] },
      { kind: 'move', to: 6, speed: 22, vehicle: 'car', spawns: [rd(1, 'behindR'), rd(2, 'behindL'), sk(3, 'above')] },
      { kind: 'say', lines: [{ who: 'volt', text: 'Walkers in the crater ahead. Stand up and fight!' }] },
      { kind: 'transform', to: 'robot' },
      { kind: 'wave', banner: 'ASH CRATER!', spawns: [kr(0, 'roofL', true), kr(0.6, 'roofR'), sk(1.8, 'above'), kr(3, 'ahead'), sk(4, 'right', true)] },
      { kind: 'move', to: 8, speed: 6, vehicle: 'foot', spawns: [kr(1, 'roofL'), sk(2, 'left')] },
      { kind: 'wave', banner: 'OUT OF THE SMOKE!', spawns: [kr(0, 'ahead', true), kr(0.6, 'roofL'), kr(1.2, 'roofR', true), sk(2.5, 'above', true)] },
      { kind: 'move', to: 9, speed: 5, vehicle: 'foot' },
    ],
  },
  {
    id: 'vol-lava',
    dmg: 0.4, hp: 1.35, fire: 0.8, extra: 0.9,
    env: 'volcano',
    bot: 'stealth',
    title: 'Invasion 38: Lava River',
    blurb: 'Race along the river of lava!',
    seed: 307,
    path: [[0, 0, 20], [0, 0, -20], [8, 0, -100], [-8, 0, -180], [10, 0, -260], [-6, 0, -340], [6, 0, -420], [-4, 0, -500], [0, 0, -560], [0, 0, -590]],
    plazas: [[0.3, 0.45], [0.8, 1]],
    steps: [
      { kind: 'move', to: 2, speed: 6, vehicle: 'foot', spawns: [sk(1, 'left'), kr(2.5, 'roofR'), sk(4, 'above', true)] },
      { kind: 'wave', banner: 'LAVA BRIDGE!', spawns: [sk(0, 'above'), sk(0.5, 'above', true), kr(1.5, 'roofL'), kr(2.2, 'roofR'), sk(3.5, 'left')] },
      { kind: 'transform', to: 'car' },
      { kind: 'move', to: 5, speed: 24, vehicle: 'car', spawns: [rd(1, 'behindL'), rd(2, 'behindR'), sk(3.5, 'above', true), rd(5, 'behindL'), rd(6, 'behindR'), rd(7.5, 'behindL')] },
      { kind: 'transform', to: 'robot' },
      { kind: 'wave', banner: 'MAGMA POOLS!', spawns: [kr(0, 'roofL', true), kr(0.5, 'roofR', true), sk(1.5, 'above', true), kr(2.5, 'ahead'), sk(3.5, 'left', true), kr(4.5, 'roofR')] },
      { kind: 'move', to: 7, speed: 6, vehicle: 'foot', spawns: [sk(1, 'right', true), kr(2.5, 'roofL')] },
      { kind: 'wave', banner: 'FIRE GUARDS!', spawns: [kr(0, 'ahead', true), sk(0.6, 'above', true), kr(1.2, 'roofL', true), sk(2, 'left'), kr(3, 'roofR', true)] },
      { kind: 'move', to: 9, speed: 5, vehicle: 'foot' },
    ],
  },
  {
    id: 'vol-forge',
    dmg: 0.36, hp: 1.5, fire: 0.78, extra: 1.1,
    env: 'volcano',
    bot: 'stealth',
    title: 'Invasion 39: The Alien Forge',
    blurb: 'Sneak into the forge where they build walkers!',
    seed: 311,
    path: [[0, 0, 20], [0, 0, -20], [8, 0, -100], [-8, 0, -180], [10, 0, -260], [-6, 0, -340], [6, 0, -420], [-4, 0, -500], [0, 0, -560], [0, 0, -590]],
    plazas: [[0.2, 0.35], [0.55, 0.7], [0.9, 1]],
    steps: [
      { kind: 'say', lines: [{ who: 'volt', text: 'They\'re using the lava to forge new walkers. Shut the forge down!' }] },
      { kind: 'move', to: 2, speed: 6, vehicle: 'foot', spawns: [sk(1, 'left', true), kr(2, 'roofR'), sk(3.5, 'above')] },
      { kind: 'wave', banner: 'THE FORGE!', spawns: [kr(0, 'roofL', true), kr(0.5, 'roofR', true), kr(1.2, 'ahead'), sk(2, 'above', true), sk(3, 'right'), kr(4, 'ahead', true)] },
      { kind: 'transform', to: 'car' },
      { kind: 'move', to: 4, speed: 22, vehicle: 'car', spawns: [rd(1, 'behindR'), rd(2.2, 'behindL'), sk(3.5, 'above', true), rd(4.5, 'behindR')] },
      { kind: 'transform', to: 'robot' },
      { kind: 'wave', banner: 'WALKER FACTORY!', spawns: [kr(0, 'ahead', true), kr(0.4, 'roofL', true), kr(0.8, 'roofR'), sk(1.6, 'above', true), sk(2.4, 'left', true), kr(3.5, 'roofR', true), sk(4.5, 'right')] },
      { kind: 'move', to: 6, speed: 6, vehicle: 'foot', spawns: [kr(1, 'roofL', true), sk(2, 'right', true), kr(3, 'ahead')] },
      { kind: 'wave', banner: 'MOLTEN CORES!', spawns: [kr(0, 'roofL', true), kr(0.4, 'roofR', true), kr(1, 'ahead', true), sk(1.8, 'above', true), sk(2.5, 'left', true), kr(3.5, 'ahead', true), sk(4.5, 'right', true)] },
      { kind: 'move', to: 9, speed: 6, vehicle: 'foot' },
    ],
  },
  {
    id: 'vol-core',
    dmg: 1.12, hp: 2.2, fire: 0.74, extra: 1.4,
    env: 'volcano',
    bot: 'stealth',
    title: 'Invasion 40: Inside the Volcano',
    blurb: 'Their last machine, in the heart of the volcano. Boss!',
    seed: 317,
    path: [[0, 0, 20], [0, 0, -20], [10, 0, -110], [-10, 0, -200], [8, 0, -290], [0, 0, -360], [0, 0, -410], [0, 0, -450]],
    plazas: [[0.8, 1]],
    boss: [0, -8, -520],
    bossHp: 3,
    steps: [
      { kind: 'say', lines: [{ who: 'volt', text: 'Right in the heart of the volcano... their last walker. Sneak in and take it down, PHANTOM!' }] },
      { kind: 'move', to: 2, speed: 6, vehicle: 'foot', spawns: [sk(1, 'left', true), kr(2, 'roofR', true), sk(3.5, 'above', true)] },
      { kind: 'wave', banner: 'CRATER GUARDS!', spawns: [kr(0, 'roofL', true), kr(0.5, 'roofR', true), kr(1.2, 'ahead', true), sk(2, 'above', true), sk(3, 'left', true)] },
      { kind: 'transform', to: 'car' },
      { kind: 'move', to: 4, speed: 24, vehicle: 'car', spawns: [rd(1, 'behindL'), rd(1.8, 'behindR'), sk(3, 'above', true), rd(4, 'behindL'), rd(5, 'behindR')] },
      { kind: 'transform', to: 'robot' },
      { kind: 'move', to: 6, speed: 5, vehicle: 'foot' },
      { kind: 'boss', banner: 'MAGMA WALKER!' },
    ],
  },
  // ---- The Moon base: any robot he picks. Area and perimeter (building the base) are the one new thing ----------
  {
    id: 'moon-land',
    dmg: 4.5, hp: 1.2, fire: 0.85, extra: 0.7,
    env: 'moon',
    pick: true,
    title: 'Invasion 41: Moon Landing',
    blurb: 'Pick a robot and land on the Moon!',
    seed: 331,
    path: [[0, 0, 20], [0, 0, -20], [8, 0, -100], [-8, 0, -180], [10, 0, -260], [-6, 0, -340], [6, 0, -420], [-4, 0, -500], [0, 0, -560], [0, 0, -590]],
    plazas: [[0.15, 0.3], [0.42, 0.58], [0.85, 1]],
    steps: [
      { kind: 'say', lines: [{ who: 'volt', text: 'We made it to the Moon! Their last outpost is out here somewhere. Watch out, they saw us land!' }] },
      { kind: 'move', to: 2, speed: 6, vehicle: 'foot', spawns: [sk(1, 'left'), kr(2.5, 'roofR')] },
      { kind: 'wave', banner: 'MOON WALKERS!', spawns: [kr(0, 'roofL'), kr(0.8, 'roofR'), sk(2, 'above'), kr(3, 'ahead')] },
      { kind: 'transform', to: 'car' },
      { kind: 'move', to: 5, speed: 22, vehicle: 'car', spawns: [rd(1.5, 'behindL'), rd(3, 'behindR'), sk(4.5, 'above'), rd(6, 'behindL')] },
      { kind: 'transform', to: 'robot' },
      { kind: 'wave', banner: 'CRATER PATROL!', spawns: [kr(0, 'roofL', true), kr(0.6, 'roofR'), sk(1.8, 'above'), kr(3, 'ahead')] },
      { kind: 'move', to: 8, speed: 6, vehicle: 'foot', spawns: [kr(1, 'roofL'), sk(2, 'left')] },
      { kind: 'wave', banner: 'LAST WAVE!', spawns: [kr(0, 'ahead', true), kr(0.6, 'roofL'), sk(1.5, 'above', true)] },
      { kind: 'move', to: 9, speed: 5, vehicle: 'foot' },
    ],
  },
  {
    id: 'moon-crater',
    dmg: 4.4, hp: 1.6, fire: 0.8, extra: 1,
    env: 'moon',
    pick: true,
    defend: true,
    title: 'Invasion 42: Defend the Landing Pad',
    blurb: 'They\'re attacking the base. Pick a robot!',
    seed: 337,
    path: DEFEND_PATH,
    steps: [
      {
        kind: 'say', lines: [
          { who: 'volt', text: 'Here they come, marching right at our new landing pad!' },
          { who: 'sprocket', text: 'Stand guard in front of the base. Don\'t let them reach the warning lights! The turrets will help.' },
        ],
      },
      { kind: 'wave', banner: 'DEFEND THE BASE!', spawns: [kr(0, 'ahead'), kr(1.5, 'ahead'), kr(3, 'ahead'), sk(4, 'above')] },
      { kind: 'wave', banner: 'MORE WALKERS!', spawns: [kr(0, 'ahead'), kr(0.8, 'ahead'), sk(1.5, 'left'), kr(2.5, 'ahead'), kr(3.5, 'ahead', true)] },
      { kind: 'wave', banner: 'FROM THE CRATERS!', spawns: [kr(0, 'roofL'), kr(0.6, 'roofR'), kr(1.5, 'ahead'), sk(2.5, 'above'), kr(3.5, 'ahead')] },
      { kind: 'wave', banner: 'LAST WAVE!', spawns: [kr(0, 'ahead', true), kr(0.7, 'ahead'), kr(1.4, 'ahead'), sk(2, 'right', true), kr(3, 'roofL'), kr(3.5, 'roofR')] },
    ],
  },
  {
    id: 'moon-ridge',
    dmg: 2.5, hp: 1.55, fire: 0.8, extra: 0.9,
    env: 'moon',
    pick: true,
    defend: true,
    title: 'Invasion 43: Hangar Siege',
    blurb: 'Keep them away from the new hangar!',
    seed: 347,
    path: DEFEND_PATH,
    steps: [
      { kind: 'say', lines: [{ who: 'volt', text: 'They want our new hangar. A whole army, coming over the ridge. Hold the line!' }] },
      { kind: 'wave', banner: 'OVER THE RIDGE!', spawns: [kr(0, 'ahead'), kr(1, 'ahead'), kr(2, 'ahead'), sk(2.5, 'above'), kr(3.5, 'ahead')] },
      { kind: 'wave', banner: 'HANGAR DOORS!', spawns: [kr(0, 'roofL', true), kr(0.6, 'roofR'), kr(1.5, 'ahead'), kr(2.2, 'ahead'), sk(3, 'left', true), kr(4, 'ahead')] },
      { kind: 'wave', banner: 'SAUCER SQUADRON!', spawns: [sk(0, 'above', true), sk(0.6, 'left'), sk(1.2, 'right'), kr(2, 'ahead'), kr(3, 'ahead', true)] },
      { kind: 'wave', banner: 'LAST WAVE!', spawns: [kr(0, 'ahead', true), kr(0.5, 'ahead'), kr(1, 'ahead'), kr(1.5, 'ahead'), sk(2.2, 'above', true), kr(3, 'roofL', true), kr(3.6, 'roofR')] },
    ],
  },
  {
    id: 'moon-dark',
    dmg: 2.4, hp: 1.7, fire: 0.8, extra: 1.1,
    env: 'moon',
    pick: true,
    defend: true,
    title: 'Invasion 44: Night Attack',
    blurb: 'They attack in the dark. Defend the base!',
    seed: 353,
    path: DEFEND_PATH,
    steps: [
      { kind: 'say', lines: [{ who: 'volt', text: 'The base slid into the Moon\'s night side, and they\'re attacking in the dark! Fence on, turrets on!' }] },
      { kind: 'wave', banner: 'IN THE DARK!', spawns: [kr(0, 'ahead'), kr(0.8, 'ahead'), kr(1.6, 'ahead'), sk(2.4, 'above', true), kr(3.2, 'ahead')] },
      { kind: 'wave', banner: 'SHADOW WALKERS!', spawns: [kr(0, 'ahead', true), kr(0.6, 'roofL'), kr(1.2, 'roofR'), kr(2, 'ahead'), sk(2.8, 'left', true), kr(3.6, 'ahead')] },
      { kind: 'wave', banner: 'FROM ABOVE!', spawns: [sk(0, 'above', true), sk(0.6, 'left', true), sk(1.2, 'right'), kr(2, 'ahead'), kr(2.6, 'ahead')] },
      { kind: 'wave', banner: 'THE BIG PUSH!', spawns: [kr(0, 'ahead', true), kr(0.5, 'ahead'), kr(1, 'ahead', true), kr(1.5, 'ahead'), kr(2.2, 'roofL', true), kr(2.8, 'roofR'), sk(3.4, 'above', true)] },
      { kind: 'wave', banner: 'LAST WAVE!', spawns: [kr(0, 'ahead', true), kr(0.4, 'ahead', true), sk(1, 'left', true), sk(1.4, 'right', true), kr(2, 'ahead'), kr(2.6, 'ahead'), kr(3.2, 'roofL', true)] },
    ],
  },
  {
    id: 'moon-core',
    dmg: 5, hp: 2, fire: 0.8, extra: 1,
    env: 'moon',
    pick: true,
    defend: true,
    title: 'Invasion 45: The Lunar Walker',
    blurb: 'Their biggest walker is coming for the base. Boss!',
    seed: 359,
    path: DEFEND_PATH,
    boss: [0, -8, -95],
    bossHp: 9,
    steps: [
      { kind: 'say', lines: [{ who: 'volt', text: 'The ground is shaking... their biggest walker is coming for the base! Clear its guards first!' }] },
      { kind: 'wave', banner: 'ADVANCE GUARD!', spawns: [kr(0, 'ahead'), kr(0.7, 'ahead'), kr(1.4, 'ahead'), sk(2, 'above', true), kr(2.8, 'ahead', true)] },
      { kind: 'wave', banner: 'HOLD THE LINE!', spawns: [kr(0, 'roofL', true), kr(0.5, 'roofR', true), kr(1.2, 'ahead'), kr(1.8, 'ahead'), sk(2.5, 'left', true), sk(3, 'right', true), kr(3.6, 'ahead', true)] },
      { kind: 'say', lines: [{ who: 'volt', text: 'HERE IT COMES! Knock out its pods before it wrecks the base!' }] },
      { kind: 'boss', banner: 'LUNAR WALKER!' },
    ],
  },
  // ---- The Moon Siege: the whole alien fleet comes back. The base grows (L-shaped floors and fences) ----------
  {
    id: 'siege-wave',
    dmg: 4.5, hp: 2.6, fire: 0.75, extra: 1.5,
    env: 'moon',
    area: 'siege',
    pick: true,
    defend: true,
    title: 'Invasion 46: The Fleet Returns',
    blurb: 'Their whole fleet is back. Defend the base!',
    seed: 401,
    path: DEFEND_PATH,
    steps: [
      {
        kind: 'say', lines: [
          { who: 'volt', text: 'Uh oh. That wasn\'t their last walker. Their WHOLE FLEET just came out from behind the Moon!' },
          { who: 'sprocket', text: 'Then our base has to get bigger and stronger. Hold them off, and we\'ll build between attacks!' },
        ],
      },
      { kind: 'wave', banner: 'THE FLEET RETURNS!', spawns: [kr(0, 'ahead'), kr(0.8, 'ahead'), sk(1.5, 'above', true), kr(2.4, 'ahead'), kr(3.2, 'ahead')] },
      { kind: 'wave', banner: 'DROP PODS!', spawns: [kr(0, 'roofL', true), kr(0.5, 'roofR'), kr(1.2, 'ahead'), sk(2, 'left'), kr(2.8, 'ahead', true)] },
      { kind: 'wave', banner: 'MARCHING ARMY!', spawns: [kr(0, 'ahead'), kr(0.5, 'ahead'), kr(1, 'ahead'), kr(1.5, 'ahead'), sk(2.2, 'right', true)] },
      { kind: 'wave', banner: 'LAST WAVE!', spawns: [kr(0, 'ahead', true), kr(0.6, 'ahead'), sk(1.2, 'above', true), kr(1.8, 'roofL'), kr(2.4, 'roofR', true)] },
    ],
  },
  {
    id: 'siege-power',
    dmg: 2.6, hp: 2.3, fire: 0.75, extra: 1.5,
    env: 'moon',
    area: 'siege',
    pick: true,
    defend: true,
    title: 'Invasion 47: Power Plant Raid',
    blurb: 'They\'re after our new power plant!',
    seed: 409,
    path: DEFEND_PATH,
    steps: [
      { kind: 'say', lines: [{ who: 'volt', text: 'They spotted the power plant glowing. Here they come for it!' }] },
      { kind: 'wave', banner: 'POWER PLANT RAID!', spawns: [kr(0, 'ahead'), kr(0.6, 'ahead'), kr(1.2, 'ahead'), sk(1.8, 'above', true), kr(2.6, 'ahead', true)] },
      { kind: 'wave', banner: 'SAUCERS!', spawns: [sk(0, 'left', true), sk(0.5, 'right', true), sk(1, 'above'), kr(1.8, 'ahead'), kr(2.5, 'ahead')] },
      { kind: 'wave', banner: 'WALKER WALL!', spawns: [kr(0, 'ahead', true), kr(0.4, 'ahead'), kr(0.8, 'ahead'), kr(1.2, 'ahead'), kr(1.6, 'ahead', true), sk(2.4, 'above', true)] },
      { kind: 'wave', banner: 'LAST WAVE!', spawns: [kr(0, 'roofL', true), kr(0.5, 'roofR', true), kr(1.2, 'ahead', true), sk(1.8, 'left', true), kr(2.6, 'ahead')] },
    ],
  },
  {
    id: 'siege-sun',
    dmg: 2.6, hp: 2.3, fire: 0.75, extra: 1.25,
    env: 'moon',
    area: 'siege',
    pick: true,
    defend: true,
    title: 'Invasion 48: Solar Storm',
    blurb: 'Protect the solar farm!',
    seed: 419,
    path: DEFEND_PATH,
    steps: [
      { kind: 'say', lines: [{ who: 'volt', text: 'They\'re attacking from every side to get at the solar farm. Keep your eyes moving!' }] },
      { kind: 'wave', banner: 'SOLAR STORM!', spawns: [kr(0, 'ahead'), kr(0.6, 'roofL'), kr(1.2, 'roofR'), kr(1.8, 'ahead'), sk(2.4, 'above', true)] },
      { kind: 'wave', banner: 'FROM THE LEFT!', spawns: [sk(0, 'left', true), kr(0.5, 'roofL', true), kr(1, 'roofL'), kr(1.6, 'ahead'), sk(2.2, 'left')] },
      { kind: 'wave', banner: 'FROM THE RIGHT!', spawns: [sk(0, 'right', true), kr(0.5, 'roofR', true), kr(1, 'roofR'), kr(1.6, 'ahead'), sk(2.2, 'right')] },
      { kind: 'wave', banner: 'EVERYWHERE!', spawns: [kr(0, 'ahead', true), kr(0.4, 'roofL'), kr(0.8, 'roofR'), sk(1.2, 'above', true), kr(1.8, 'ahead'), kr(2.4, 'ahead', true)] },
      { kind: 'wave', banner: 'LAST WAVE!', spawns: [kr(0, 'ahead', true), sk(0.5, 'left', true), sk(1, 'right', true), kr(1.6, 'roofL', true), kr(2.2, 'roofR', true)] },
    ],
  },
  {
    id: 'siege-wall',
    dmg: 2.3, hp: 2.4, fire: 0.72, extra: 1.4,
    env: 'moon',
    area: 'siege',
    pick: true,
    defend: true,
    title: 'Invasion 49: Hold the Wall',
    blurb: 'The new wall has to hold!',
    seed: 421,
    path: DEFEND_PATH,
    steps: [
      { kind: 'say', lines: [{ who: 'volt', text: 'The big wall is up. Now let\'s see it hold! Their toughest walkers are leading the charge.' }] },
      { kind: 'wave', banner: 'HOLD THE WALL!', spawns: [kr(0, 'ahead', true), kr(0.6, 'ahead'), kr(1.2, 'ahead'), kr(1.8, 'ahead', true), sk(2.4, 'above', true)] },
      { kind: 'wave', banner: 'ARMORED WALKERS!', spawns: [kr(0, 'ahead', true), kr(0.7, 'ahead', true), sk(1.4, 'left', true), kr(2, 'ahead', true), sk(2.6, 'right')] },
      { kind: 'wave', banner: 'OVER THE TOP!', spawns: [kr(0, 'roofL', true), kr(0.4, 'roofR', true), kr(1, 'roofL'), kr(1.4, 'roofR'), sk(2, 'above', true)] },
      { kind: 'wave', banner: 'LAST WAVE!', spawns: [kr(0, 'ahead', true), kr(0.4, 'ahead', true), kr(0.8, 'ahead'), kr(1.2, 'ahead'), sk(1.8, 'left', true), sk(2.2, 'right', true), kr(2.8, 'ahead', true)] },
    ],
  },
  {
    id: 'siege-final',
    dmg: 4.5, hp: 2.6, fire: 0.72, extra: 1.4,
    env: 'moon',
    area: 'siege',
    pick: true,
    defend: true,
    title: 'Invasion 50: The Mothership\'s Walker',
    blurb: 'Their biggest walker yet, at the shield. Boss!',
    seed: 431,
    path: DEFEND_PATH,
    boss: [0, -8, -95],
    bossHp: 14,
    steps: [
      { kind: 'say', lines: [{ who: 'volt', text: 'The mothership dropped its giant walker right in front of the shield. This is it: save the base!' }] },
      { kind: 'wave', banner: 'ITS BODYGUARDS!', spawns: [kr(0, 'ahead', true), kr(0.6, 'ahead'), kr(1.2, 'ahead'), sk(1.8, 'above', true), kr(2.4, 'roofL', true), kr(3, 'roofR', true)] },
      { kind: 'wave', banner: 'SAUCER SWARM!', spawns: [sk(0, 'above', true), sk(0.4, 'left', true), sk(0.8, 'right', true), sk(1.2, 'above'), kr(2, 'ahead', true), kr(2.6, 'ahead')] },
      { kind: 'say', lines: [{ who: 'volt', text: 'HERE IT COMES! Pods first, then the core. The whole base is fighting with you!' }] },
      { kind: 'boss', banner: 'TITAN WALKER!' },
    ],
  },
  // ---- Into space: the Moon base becomes a starship, and the first space chase (Moon to Mars) ----------
  {
    id: 'space-launch',
    dmg: 3.6, hp: 2, fire: 0.8, extra: 1.1,
    env: 'space',
    pick: true,
    title: 'Invasion 51: Launch!',
    blurb: 'The Moon base is a starship now. Blast off!',
    seed: 503,
    path: SPACE_PATH,
    plazas: [[0.3, 0.45], [0.75, 0.9]],
    steps: [
      {
        kind: 'say', lines: [
          { who: 'volt', text: 'The engines are lit! The whole Moon base is flying. Their fleet is running for Mars!' },
          { who: 'sprocket', text: 'Stand on the deck and shoot down anything that chases us. The ship\'s turrets will help!' },
        ],
      },
      { kind: 'move', to: 2, speed: 16, vehicle: 'ship', spawns: [sk(1.5, 'left'), sk(2.5, 'right'), sk(4, 'above')] },
      { kind: 'wave', banner: 'ALIEN FIGHTERS!', spawns: [sk(0, 'left'), sk(0.6, 'right'), sk(1.4, 'above', true), sk(2.4, 'left'), sk(3.2, 'right')] },
      { kind: 'move', to: 5, speed: 18, vehicle: 'ship', spawns: [sk(1, 'right'), sk(2, 'left', true), sk(3.5, 'above'), sk(5, 'right')] },
      { kind: 'wave', banner: 'ON OUR TAIL!', spawns: [sk(0, 'left', true), sk(0.5, 'right'), sk(1.2, 'above'), sk(2, 'left'), sk(2.8, 'right', true)] },
      { kind: 'move', to: 7, speed: 18, vehicle: 'ship', spawns: [sk(1, 'left'), sk(2.5, 'above', true)] },
    ],
  },
  {
    id: 'space-swarm',
    dmg: 4, hp: 2.2, fire: 0.78, extra: 1.2,
    env: 'space',
    pick: true,
    title: 'Invasion 52: Fighter Swarm',
    blurb: 'A whole swarm of fighters. Protect the ship!',
    seed: 509,
    path: SPACE_PATH,
    plazas: [[0.3, 0.45], [0.75, 0.9]],
    steps: [
      { kind: 'say', lines: [{ who: 'volt', text: 'Radar\'s lighting up. It\'s a whole swarm!' }] },
      { kind: 'move', to: 2, speed: 18, vehicle: 'ship', spawns: [sk(1, 'left'), sk(1.6, 'right'), sk(2.6, 'above', true), sk(3.6, 'left')] },
      { kind: 'wave', banner: 'THE SWARM!', spawns: [sk(0, 'left'), sk(0.3, 'right'), sk(0.8, 'above'), sk(1.4, 'left', true), sk(2, 'right'), sk(2.6, 'above'), sk(3.2, 'left')] },
      { kind: 'move', to: 5, speed: 18, vehicle: 'ship', spawns: [sk(1, 'right', true), sk(2, 'left'), sk(3, 'above'), sk(4, 'right')] },
      { kind: 'wave', banner: 'BOMBERS!', spawns: [sk(0, 'above', true), sk(0.6, 'above', true), sk(1.4, 'left'), sk(2, 'right'), sk(3, 'above')] },
      { kind: 'move', to: 7, speed: 18, vehicle: 'ship', spawns: [sk(1, 'left', true), sk(2.5, 'right', true)] },
    ],
  },
  {
    id: 'space-meteor',
    dmg: 4.1, hp: 2.4, fire: 0.76, extra: 1.3,
    env: 'space',
    pick: true,
    title: 'Invasion 53: Meteor Storm',
    blurb: 'Through the meteors, with reinforcements!',
    seed: 521,
    path: SPACE_PATH,
    plazas: [[0.3, 0.45], [0.75, 0.9]],
    steps: [
      { kind: 'say', lines: [{ who: 'volt', text: 'Meteor storm ahead, and they\'re hiding fighters in it. Call for backup if it gets busy!' }] },
      { kind: 'move', to: 2, speed: 16, vehicle: 'ship', spawns: [sk(1, 'left'), sk(2, 'right', true), sk(3, 'above')] },
      { kind: 'wave', banner: 'METEOR STORM!', spawns: [sk(0, 'left', true), sk(0.6, 'right'), sk(1.2, 'above', true), sk(2, 'left'), sk(2.8, 'right')] },
      { kind: 'say', lines: [{ who: 'volt', text: 'Too many of them! Launching reinforcements!' }] },
      { kind: 'reinforce' },
      { kind: 'move', to: 5, speed: 16, vehicle: 'ship', spawns: [sk(1, 'right', true), sk(1.8, 'left', true), sk(3, 'above'), sk(4, 'left')] },
      { kind: 'wave', banner: 'OUT OF THE ROCKS!', spawns: [sk(0, 'above', true), sk(0.5, 'left', true), sk(1, 'right', true), sk(2, 'above'), sk(2.6, 'left'), sk(3.2, 'right')] },
      { kind: 'move', to: 7, speed: 18, vehicle: 'ship', spawns: [sk(1, 'left', true), sk(2, 'right', true)] },
    ],
  },
  {
    id: 'space-cruiser',
    dmg: 1.5, hp: 2.4, fire: 0.75, extra: 1.3,
    env: 'space',
    pick: true,
    title: 'Invasion 54: Cruiser Chase',
    blurb: 'Catch their cruisers before Mars!',
    seed: 523,
    path: SPACE_PATH,
    plazas: [[0.3, 0.45], [0.75, 0.9]],
    steps: [
      { kind: 'say', lines: [{ who: 'volt', text: 'Their cruisers are dropping fighters behind them to slow us down. Full speed!' }] },
      { kind: 'move', to: 2, speed: 20, vehicle: 'ship', spawns: [sk(1, 'left', true), sk(1.6, 'right'), sk(2.6, 'above', true), sk(3.4, 'left')] },
      { kind: 'wave', banner: 'CRUISER ESCORTS!', spawns: [sk(0, 'left', true), sk(0.4, 'right', true), sk(1, 'above', true), sk(1.8, 'left'), sk(2.4, 'right'), sk(3, 'above')] },
      { kind: 'move', to: 5, speed: 20, vehicle: 'ship', spawns: [sk(1, 'right', true), sk(1.6, 'left', true), sk(2.6, 'above', true), sk(3.6, 'right')] },
      { kind: 'wave', banner: 'LAST ESCORTS!', spawns: [sk(0, 'above', true), sk(0.4, 'left', true), sk(0.8, 'right', true), sk(1.6, 'above'), sk(2.2, 'left', true), sk(2.8, 'right', true)] },
      { kind: 'move', to: 7, speed: 20, vehicle: 'ship', spawns: [sk(1, 'left', true), sk(2, 'right', true), sk(3, 'above', true)] },
    ],
  },
  {
    id: 'space-station',
    dmg: 5.8, hp: 2.6, fire: 0.74, extra: 1.3,
    env: 'space',
    pick: true,
    title: 'Invasion 55: The Battle Station',
    blurb: 'Their battle station guards Mars. Boss!',
    seed: 541,
    path: SPACE_PATH,
    plazas: [[0.3, 0.45], [0.8, 1]],
    boss: [0, 16, -565],
    bossHp: 6,
    steps: [
      { kind: 'say', lines: [{ who: 'volt', text: 'Mars dead ahead... and a giant battle station in front of it. Take it down!' }] },
      { kind: 'move', to: 2, speed: 18, vehicle: 'ship', spawns: [sk(1, 'left', true), sk(2, 'right', true), sk(3, 'above', true)] },
      { kind: 'wave', banner: 'STATION GUARDS!', spawns: [sk(0, 'left', true), sk(0.5, 'right', true), sk(1.2, 'above', true), sk(2, 'left'), sk(2.6, 'right'), sk(3.2, 'above')] },
      { kind: 'move', to: 7, speed: 16, vehicle: 'ship', spawns: [sk(1, 'right', true), sk(2, 'left', true)] },
      { kind: 'boss', banner: 'BATTLE STATION!' },
    ],
  },
  ...SOLAR,
  ...GALAXY,
];

/**
 * Special missions: calls from Mars (see skills/special.ts). Not part of the
 * numbered story: they pop up in the garage from time to time. He rides
 * RHINO's rover beside Perseverance, with Ingenuity overhead, and the talk is
 * real facts. Seeds 661, 673 and 677 tell the Mars world which one it is.
 */
export const SPECIALS: Mission[] = [
  rideMission({ id: 'nasa-escort', title: 'Escort Perseverance', blurb: 'Perseverance and Ingenuity need help!', seed: 661, env: 'mars', ride: 'rover', y: 2.2, mix: 'ground', tier: 1,
    say: 'A call from MARS! It\'s PERSEVERANCE, the real rover NASA landed in Jezero Crater in 2021. Aliens are closing in on it!',
    more: [
      { who: 'sprocket', text: 'Perseverance is as big as a car and has six wheels. It drills into rocks to look for signs of tiny life from long ago, when Jezero was a lake.' },
      { who: 'sprocket', text: 'And look up! That\'s INGENUITY, its little helicopter: the first aircraft ever to fly on another planet.' },
      { who: 'volt', text: 'Drive beside Perseverance and keep the aliens off it. It can\'t go fast: its top speed is slower than you walk!' },
    ], banners: ['GUARD THE ROVER!', 'KEEP THEM BACK!', 'LAST WAVE!'] }),
  rideMission({ id: 'nasa-scout', title: 'Ingenuity\'s Scouting Flight', blurb: 'Fly cover for the little helicopter!', seed: 673, env: 'mars', ride: 'rover', y: 2.2, mix: 'ground', tier: 1,
    say: 'Mars calling again! Ingenuity is scouting a path for Perseverance, and alien skimmers are chasing it.',
    more: [
      { who: 'sprocket', text: 'Ingenuity was only meant to fly 5 times. It flew 72 times! Then a rotor blade broke on a landing. I patched it up, so today it flies again.' },
      { who: 'sprocket', text: 'The air on Mars is super thin, so its blades spin 2,400 times a minute to stay up. That\'s way faster than a helicopter on Earth.' },
      { who: 'volt', text: 'Follow Ingenuity and Perseverance, and shoot anything that gets near them!' },
    ], banners: ['SKIMMERS!', 'PROTECT INGENUITY!', 'LAST WAVE!'] }),
  rideMission({ id: 'nasa-tubes', title: 'The Sample Run', blurb: 'Help Perseverance save its rock samples!', seed: 677, env: 'mars', ride: 'rover', y: 2.2, mix: 'ground', tier: 1,
    say: 'Perseverance needs us! It\'s carrying rock samples in little metal tubes, and the aliens want them.',
    more: [
      { who: 'sprocket', text: 'It left 10 tubes in a row on the ground at a place called Three Forks. One day another mission may bring them home to Earth for scientists to study.' },
      { who: 'sprocket', text: 'Perseverance isn\'t the only one up here. Its big sister CURIOSITY has been exploring Mars since 2012, in a crater called Gale. They\'re almost twins!' },
      { who: 'volt', text: 'Guard the tubes and stay with the rover. Let\'s roll!' },
    ], banners: ['TUBE RAIDERS!', 'GUARD THE SAMPLES!', 'LAST WAVE!'] }),
  // Inside the internet (he asked to fight "in the internet"). Before each one he programs a scout
  // drone in the Code Room (scenes/CodeRoom.ts); seeds 941, 947 and 953 tell the cyber world which place it is.
  netMission({ id: 'net-firewall', title: 'Inside the Internet: The Firewall', blurb: 'Alien bugs are inside the internet!', seed: 941,
    say: 'We\'re INSIDE THE INTERNET! It\'s millions of computers all over the world, joined up by cables. Some of the cables even run along the bottom of the ocean!',
    more: [
      { who: 'sprocket', text: 'Your scout drone opened the FIREWALL. A firewall is a guard that keeps bad stuff out of a computer. The alien bugs sneaked past it!' },
      { who: 'volt', text: 'Squash every bug before they break something!' },
    ], banners: ['BUGS!', 'VIRUS SWARM!', 'LAST BUGS!'] }),
  netMission({ id: 'net-packets', title: 'Inside the Internet: Packet Highway', blurb: 'Guard the messages on the data highway!', seed: 947,
    say: 'This is the data highway. When you send a picture, the internet chops it into little pieces called PACKETS. Each packet finds its own way, and they\'re put back together at the other end!',
    more: [
      { who: 'sprocket', text: 'Those boxes with arrows are ROUTERS. A router is like a post office: it reads the address on each packet and points it the right way.' },
      { who: 'volt', text: 'The bugs are eating packets. Protect the mail!' },
    ], banners: ['PACKET THIEVES!', 'ROUTER RAID!', 'LAST BUGS!'] }),
  netMission({ id: 'net-core', title: 'Inside the Internet: The Mega Virus', blurb: 'The Mega Virus is in the server core. Boss!', seed: 953,
    say: 'These towers are SERVERS: computers that keep web pages and videos ready for anyone who asks. The very first internet message was sent in 1969. It was meant to say LOGIN, but the computer crashed after two letters: LO!',
    more: [
      { who: 'sprocket', text: 'And there\'s where the bugs come from: a MEGA VIRUS in the server core!' },
      { who: 'volt', text: 'Delete it!' },
    ], banners: ['SERVER GUARDS!', 'CORE DEFENSE!'], boss: 'MEGA VIRUS!' }),
];

/** What the win screen says after each special. */
export const SPECIAL_THANKS: Record<string, string> = {
  'nasa-escort': 'PERSEVERANCE IS SAFE!',
  'nasa-scout': 'INGENUITY IS SAFE!',
  'nasa-tubes': 'SAMPLES SAVED!',
  'net-firewall': 'FIREWALL FIXED!',
  'net-packets': 'PACKETS DELIVERED!',
  'net-core': 'VIRUS DELETED!',
};

export function isSpecial(id: string): boolean {
  return SPECIALS.some((m) => m.id === id);
}

export function missionById(id: string): Mission {
  return MISSIONS.find((m) => m.id === id) ?? SPECIALS.find((m) => m.id === id) ?? MISSIONS[0];
}

export const MISSION_IDS = MISSIONS.map((m) => m.id);

/**
 * A past mission for a patrol alert: back in an older place (not one the
 * current missions use), never a hand-over mission, and not one already
 * waiting in the tray.
 */
export function alertMission(done: string[], rng: () => number = Math.random, waiting: string[] = []): string | undefined {
  const next = MISSIONS.find((m) => !done.includes(m.id)) ?? MISSIONS[MISSIONS.length - 1];
  // In the pick-your-robot missions any robot can go on patrol.
  const current = next.pick ? null : (next.bot ?? 'bolt');
  const pool = MISSIONS.filter((m) => done.includes(m.id) && !m.pick && !waiting.includes(m.id)
    && (m.bot ?? 'bolt') !== current && !m.steps.some((st) => st.kind === 'swap'));
  return pool.length ? pool[Math.floor(rng() * pool.length)].id : undefined;
}

/**
 * Who can go on an alert: any robot when the mission is on foot or in
 * vehicle mode; STRIKER alone when it flies through the sky (Egypt and the
 * Amazon); BOLT alone on the city missions that ride the dropship.
 */
export function alertBots(id: string): BotId[] | 'any' {
  const m = missionById(id);
  const moves = m.steps.flatMap((st) => (st.kind === 'move' ? [st.vehicle] : []));
  if (moves.includes('jet')) return ['jet'];
  // On the starship's (or any built vehicle's) deck any robot can ride.
  if (m.env === 'space' || m.ride) return 'any';
  if (moves.includes('ship')) return [m.bot ?? 'bolt'];
  return 'any';
}

/** Who flies a mission (by the end of it). */
export function missionBot(id: string): BotId {
  const m = MISSIONS.find((x) => x.id === id);
  if (m?.pick) return save().picks?.[id] ?? 'bolt';
  return m?.bot ?? 'bolt';
}

/** A mission where he picks the robot. */
export function isPick(id: string): boolean {
  return !!MISSIONS.find((m) => m.id === id)?.pick;
}

/** A mission where the next robot takes over partway through. */
export function isHandOver(id: string): boolean {
  return !!MISSIONS.find((m) => m.id === id)?.steps.some((st) => st.kind === 'swap');
}

/**
 * An intro mission: the first one in a new place, or one where a new robot
 * takes over partway (he can't have upgraded that robot yet). Until he has
 * beaten it once, he can't lose it: a hit that would end the run leaves a
 * sliver of armor instead. He still has to play it through.
 */
export function isIntroMission(id: string): boolean {
  const i = MISSIONS.findIndex((m) => m.id === id);
  if (i < 0) return false;
  const place = (m: Mission) => m.area ?? m.env ?? 'city';
  return isHandOver(id) || MISSIONS.findIndex((m) => place(m) === place(MISSIONS[i])) === i;
}

/** Who starts a mission: the old robot on a hand-over, otherwise whoever flies it. */
export function startBot(id: string): BotId {
  const m = MISSIONS.find((x) => x.id === id);
  if (!m) return 'bolt';
  return isHandOver(id) ? (m.swapFrom ?? 'bolt') : missionBot(id);
}
