import type { RideKind } from '../three/rides';
import type { SaveData } from '../state';

/**
 * The solar system's vehicle bays (missions 56 to 85). Each set builds one
 * vehicle for one of his robots, one part before each of its five missions,
 * and each part is a few problems of that set's new idea (see skills/jobs.ts
 * and ui/jobs.ts). The first part unlocks when the previous set's last
 * mission is won.
 *
 * - Mars (56–60): RHINO's rover. Adding three 2-digit numbers; and once,
 *   eighths on the ruler (cutting the axles).
 * - The asteroid belt (61–65): TITAN's mining ship. Multi-step word problems.
 * - Europa (66–70): TRIDENT's ice sub. Picture graphs where each picture is
 *   3 or 5, and "twice as many"; and once, the difference of two lengths in eighths.
 * - Titan (71–75): ASTRO joins; TITAN's lake hovercraft. Even and odd, and ×0 and ×1.
 * - Pluto (76–80): PHANTOM's stealth shuttle. The calendar.
 * - The Kuiper Belt (81–85): BOLT's rocket fighter. Nothing new: everything, test-sheet style.
 *
 * Then out of the solar system, toward the black hole in the middle of the galaxy:
 * - Proxima Centauri (86–90): STRIKER's star cruiser. The loose ends: shopping lists with
 *   a fixed purse (money), the 3 and 4 times tables, and subtraction on his own.
 * - TRAPPIST-1 (91–95): ASTRO's planet hopper. The 6, 7, 8 and 9 times tables, and division facts.
 * - The Orion Nebula (96–100): VOYAGER's star clipper. Rounding to the nearest 10 and 100.
 * - The Pleiades (101–105): PIXEL's block cruiser. Comparing fractions, and equal fractions.
 * - The Crab Nebula (106–110): WEBB's mirror ship. Elapsed time.
 * - The Pillars of Creation (111–115): RHINO's star tank. Multiplying by tens.
 * - Sagittarius A* (116–120): the flagship, everyone's. Weight and volume, then everything from the galaxy.
 * Each set also brings back the sets before it, a job or two per part.
 */

export type JobKind = 'add3' | 'ruler8' | 'story' | 'graph' | 'fracdiff' | 'evenodd' | 'times01' | 'calendar' | 'mixed'
  // The galaxy (86 on): shopping lists (money), the 3 and 4 times tables, and written subtraction at whatever the ramp says.
  | 'shop' | 'times34' | 'subtract'
  // The road to the black hole (91 on, see skills/galaxy.ts): one table at a time, then all four; division facts;
  // rounding; comparing fractions; elapsed time; times tens; weight and volume; and a mix of all of these.
  | 'times6' | 'times7' | 'times8' | 'times9' | 'times69' | 'divfacts' | 'round' | 'fraccmp' | 'elapsed' | 'times10' | 'measure' | 'galaxymix';

export interface BayPart {
  name: string;
  /** The problems for this part, in order. */
  jobs: JobKind[];
  /** How hard the problems are (1 easiest … 5), and from 3 on, less help to start. */
  level: number;
}

export interface BaySet {
  id: string;
  /** The bay's name on screen, the vehicle, and whose it is. */
  title: string;
  vehicle: string;
  who: string;
  ride: RideKind;
  color: string;
  /** The mission whose win unlocks the first part (the previous set's last). */
  after: string;
  missions: string[];
  parts: BayPart[];
  /** What Sprocket says the first time each part comes up. */
  intros: string[][];
}

export const BAYS: BaySet[] = [
  {
    id: 'mars', title: 'ROVER BAY', vehicle: 'Mars rover', who: 'RHINO', ride: 'rover', color: '#ffb38a', after: 'space-station',
    missions: ['mars-land', 'mars-dunes', 'mars-canyon', 'mars-storm', 'mars-olympus'],
    parts: [
      { name: 'Wheels', jobs: ['ruler8', 'ruler8', 'add3'], level: 1 },
      { name: 'Drill arm', jobs: ['add3', 'add3', 'add3'], level: 2 },
      { name: 'Sample lab', jobs: ['add3', 'add3', 'ruler8'], level: 3 },
      { name: 'Radar mast', jobs: ['add3', 'add3', 'add3'], level: 4 },
      { name: 'Solar roof', jobs: ['add3', 'add3', 'ruler8'], level: 5 },
    ],
    intros: [
      ['RHINO\'s Mars rover! First the wheels: six of them on rocking legs, just like NASA\'s real rover, Perseverance. Their axles have to be cut to just the right length.', 'This ruler has EIGHTHS: even smaller marks than quarters. Let\'s look closely!'],
      ['A drill arm for rock samples, like Perseverance\'s. Each load is three numbers to add up.', 'Line them up in columns: ones under ones, tens under tens. Start with the ones!'],
      ['A sample lab! More rocks to weigh, and one more part to cut.'],
      ['A radar mast to find the aliens. Three numbers again, on your own this time.'],
      ['The solar roof! Last part. Add it all up, and one last cut.'],
    ],
  },
  {
    id: 'belt', title: 'MINING BAY', vehicle: 'mining ship', who: 'TITAN', ride: 'miner', color: '#ffc27a', after: 'mars-olympus',
    missions: ['belt-chase', 'belt-mine', 'belt-swarm', 'belt-giant', 'belt-hive'],
    parts: [
      { name: 'Ore hold', jobs: ['story', 'story', 'story'], level: 1 },
      { name: 'Grabber claws', jobs: ['story', 'story', 'story'], level: 2 },
      { name: 'Laser drills', jobs: ['story', 'story', 'story'], level: 3 },
      { name: 'Tractor beam', jobs: ['story', 'story', 'story'], level: 4 },
      { name: 'Armored hull', jobs: ['story', 'story', 'story'], level: 5 },
    ],
    intros: [
      ['TITAN\'s mining ship! It digs ore out of the asteroids.', 'The ship\'s log is full of mining stories with TWO steps. Do the first step, then the second!'],
      ['Grabber claws! More mining stories.'],
      ['Laser drills. Now some stories don\'t say which step to do first. Work it out on the page!'],
      ['A tractor beam! Stories with times and sharing in them too.'],
      ['The armored hull. The toughest stories yet. You\'ve got this!'],
    ],
  },
  {
    id: 'europa', title: 'SUB BAY', vehicle: 'ice submarine', who: 'TRIDENT', ride: 'icesub', color: '#9ff7ff', after: 'belt-hive',
    missions: ['europa-dive', 'europa-vents', 'europa-caves', 'europa-glow', 'europa-depths'],
    parts: [
      { name: 'Ice drill', jobs: ['fracdiff', 'graph', 'graph'], level: 1 },
      { name: 'Torpedo bay', jobs: ['graph', 'graph', 'graph'], level: 2 },
      { name: 'Sonar', jobs: ['graph', 'graph', 'fracdiff'], level: 3 },
      { name: 'Heated hull', jobs: ['graph', 'graph', 'graph'], level: 4 },
      { name: 'Searchlights', jobs: ['graph', 'graph', 'graph'], level: 5 },
    ],
    intros: [
      ['TRIDENT\'s ice submarine! First the drill: its pipes have to match, to the eighth of an inch.', 'Then the sonar counts the creatures under the ice. Each picture on the graph can stand for MORE than one!'],
      ['The TORPEDO BAY! Its torpedoes fire all by themselves and chase down the aliens.', 'To load it, read the creature graphs: every picture stands for 3 or 5. Count by 3s or 5s.'],
      ['The sonar, to find things under the ice. Graphs again, and one more pipe to match.'],
      ['A heated hull, to melt through the ice. Some questions ask which has TWICE as many: double it!'],
      ['Searchlights! The trickiest graphs yet.'],
    ],
  },
  {
    id: 'titan', title: 'HOVER BAY', vehicle: 'lake hovercraft', who: 'TITAN', ride: 'hover', color: '#ffd29a', after: 'europa-depths',
    missions: ['titan-land', 'titan-lakes', 'titan-haze', 'rings-chase', 'titan-core'],
    parts: [
      { name: 'Air skirt & fans', jobs: ['evenodd', 'evenodd', 'evenodd'], level: 1 },
      { name: 'Rudders & spray jets', jobs: ['times01', 'times01', 'evenodd'], level: 2 },
      { name: 'Heated pontoons', jobs: ['evenodd', 'times01', 'times01'], level: 3 },
      { name: 'Flood lamps', jobs: ['evenodd', 'times01', 'evenodd'], level: 4 },
      { name: 'Twin cannons', jobs: ['times01', 'evenodd', 'times01'], level: 5 },
    ],
    intros: [
      ['TITAN on TITAN! Saturn\'s moon has lakes, so TITAN needs a hovercraft.', 'Its air skirt has cells that work in PAIRS. A number that pairs up with none left over is EVEN. One left over? ODD!'],
      ['Rudders and spray jets! Some jets have zero nozzles firing, some just one. Times 0 and times 1!'],
      ['Heated pontoons. Pairs, and times 0 and 1, mixed up.'],
      ['Flood lamps. On your own now!'],
      ['Twin cannons! Last part.'],
    ],
  },
  {
    id: 'pluto', title: 'SHUTTLE BAY', vehicle: 'stealth shuttle', who: 'PHANTOM', ride: 'shuttle', color: '#c9a6ff', after: 'titan-core',
    missions: ['pluto-land', 'pluto-heart', 'pluto-peaks', 'pluto-dark', 'pluto-base'],
    parts: [
      { name: 'Hull & engines', jobs: ['calendar', 'calendar', 'calendar'], level: 1 },
      { name: 'Cloak wings', jobs: ['calendar', 'calendar', 'calendar'], level: 2 },
      { name: 'Ice skids', jobs: ['calendar', 'calendar', 'calendar'], level: 3 },
      { name: 'Night scanner', jobs: ['calendar', 'calendar', 'calendar'], level: 4 },
      { name: 'Pulse cannons', jobs: ['calendar', 'calendar', 'calendar'], level: 5 },
    ],
    intros: [
      ['PHANTOM\'s stealth shuttle, for sneaking up on their hideout on Pluto.', 'Pluto is SO far away that the trip takes days and days. Let\'s plan it on the calendar!'],
      ['Cloak wings. More trip planning: days and weeks.'],
      ['Ice skids, for landing on Pluto. 7 days make a week!'],
      ['A night scanner. On your own now.'],
      ['Pulse cannons! Last part.'],
    ],
  },
  {
    id: 'kuiper', title: 'ROCKET BAY', vehicle: 'rocket fighter', who: 'BOLT', ride: 'rocket', color: '#9ad1ff', after: 'pluto-base',
    missions: ['kuiper-chase', 'haumea-land', 'kuiper-fleet', 'kuiper-gate', 'kuiper-home'],
    parts: [
      { name: 'Booster engines', jobs: ['mixed', 'mixed', 'mixed', 'mixed'], level: 5 },
      { name: 'Wing blades', jobs: ['mixed', 'mixed', 'mixed', 'mixed'], level: 5 },
      { name: 'Shield generator', jobs: ['mixed', 'mixed', 'mixed', 'mixed'], level: 5 },
      { name: 'Missile pods', jobs: ['mixed', 'mixed', 'mixed', 'mixed'], level: 5 },
      { name: 'Mega cannon', jobs: ['mixed', 'mixed', 'mixed', 'mixed'], level: 5 },
    ],
    intros: [
      ['BOLT! Your very first robot gets the best ship of all: a rocket fighter, built from EVERYTHING you know.', 'These are just like a test sheet: the problem, a page to work on, and your answer. Use the page!'],
      ['Wing blades. All kinds of problems, mixed up.'],
      ['A shield generator!'],
      ['Missile pods. Almost done.'],
      ['The mega cannon. The last part of the last ship. Make it count!'],
    ],
  },
  {
    id: 'proxima', title: 'CRUISER DOCK', vehicle: 'star cruiser', who: 'STRIKER', ride: 'cruiser', color: '#ffd60a', after: 'kuiper-home',
    missions: ['star-voyager', 'star-dark', 'prox-flare', 'prox-b', 'prox-gate'],
    parts: [
      { name: 'Warp engines', jobs: ['times34', 'times34', 'shop'], level: 1 },
      { name: 'Star wings', jobs: ['times34', 'shop', 'subtract'], level: 2 },
      { name: 'Star map dish', jobs: ['shop', 'times34', 'subtract'], level: 3 },
      { name: 'Laser turrets', jobs: ['times34', 'shop', 'subtract'], level: 4 },
      { name: 'Nova cannon', jobs: ['shop', 'times34', 'subtract'], level: 5 },
    ],
    intros: [
      ['The aliens flew right out of the solar system! To chase them between the STARS we need something faster. STRIKER gets a STAR CRUISER!', 'Its warp engines have rows and rows of power cells. Rows of 3, rows of 4... let\'s learn the 3 and 4 times tables!', 'And the parts come from the star market. You have a purse of coins: work out what things cost.'],
      ['Star wings! More rows of cells, a shopping trip, and some fuel to work out on paper.'],
      ['The star map dish, to find our way. At the market: how much is left in your purse?'],
      ['Laser turrets! Now find which two parts use up your purse exactly.'],
      ['The NOVA CANNON. Last part! Show me everything.'],
    ],
  },
  {
    id: 'trappist', title: 'HOPPER BAY', vehicle: 'planet hopper', who: 'ASTRO', ride: 'hopper', color: '#ffe28a', after: 'prox-gate',
    missions: ['trap-arrive', 'trap-ice', 'trap-lava', 'trap-sky', 'trap-walker'],
    parts: [
      { name: 'Hover pads', jobs: ['times6', 'times6', 'divfacts'], level: 1 },
      { name: 'Jump jets', jobs: ['times7', 'times7', 'times6'], level: 2 },
      { name: 'Planet scanner', jobs: ['times8', 'times8', 'divfacts'], level: 3 },
      { name: 'Shield bubble', jobs: ['times9', 'times9', 'times69'], level: 4 },
      { name: 'Twin star cannons', jobs: ['times69', 'divfacts', 'times69'], level: 5 },
    ],
    intros: [
      ['Next stop: TRAPPIST-1, a little red star with SEVEN planets, each about as big as Earth! ASTRO gets a PLANET HOPPER to jump from one to the next.', 'Its hover pads come in rows of 6. Time for the 6 times table! And some sharing: how many 6s make 24?'],
      ['Jump jets! They fire in rows of 7. The 7 times table.'],
      ['The planet scanner. Rows of 8 now, and more dividing.'],
      ['A shield bubble! The 9s. Here\'s a trick: the two digits of every 9 fact add up to 9. 18, 27, 36…'],
      ['Twin star cannons! All four tables, mixed up. You know these!'],
    ],
  },
  {
    id: 'orion', title: 'CLIPPER DOCK', vehicle: 'star clipper', who: 'VOYAGER', ride: 'clipper', color: '#ffe9a8', after: 'trap-walker',
    missions: ['orion-webb', 'orion-clouds', 'orion-trapezium', 'orion-baby', 'orion-forge'],
    parts: [
      { name: 'Solar sails', jobs: ['round', 'round', 'times69'], level: 1 },
      { name: 'Ion engines', jobs: ['round', 'round', 'divfacts'], level: 2 },
      { name: 'Big dish', jobs: ['round', 'round', 'shop'], level: 3 },
      { name: 'Gold shields', jobs: ['round', 'times69', 'round'], level: 4 },
      { name: 'Comet cannon', jobs: ['round', 'divfacts', 'round'], level: 5 },
    ],
    intros: [
      ['The ORION NEBULA is a giant cloud where new stars are being born. It is 1,300 light-years away! VOYAGER gets a STAR CLIPPER with huge solar sails.', 'Out here the numbers get BIG, so pilots ROUND them: about how many? Find the nearest ten on the number line.'],
      ['Ion engines. Rounding again: watch out for numbers right in the middle. Halfway rounds UP!'],
      ['The big dish. Now the nearest HUNDRED.'],
      ['Gold shields. Three-digit numbers to the nearest ten.'],
      ['The comet cannon! Tens and hundreds, mixed.'],
    ],
  },
  {
    id: 'pleiades', title: 'BLOCK DOCK', vehicle: 'block cruiser', who: 'PIXEL', ride: 'blockship', color: '#7ff7ff', after: 'orion-forge',
    missions: ['plei-sisters', 'plei-dust', 'plei-swarm', 'plei-maia', 'plei-crown'],
    parts: [
      { name: 'Block hull', jobs: ['fraccmp', 'fraccmp', 'round'], level: 1 },
      { name: 'Pixel wings', jobs: ['fraccmp', 'fraccmp', 'times69'], level: 2 },
      { name: 'Data sails', jobs: ['fraccmp', 'fraccmp', 'round'], level: 3 },
      { name: 'Glitch shield', jobs: ['fraccmp', 'divfacts', 'fraccmp'], level: 4 },
      { name: 'Byte cannons', jobs: ['fraccmp', 'round', 'fraccmp'], level: 5 },
    ],
    intros: [
      ['The PLEIADES: the Seven Sisters! A cluster of hot blue stars you can see from your own back yard. PIXEL builds a BLOCK CRUISER, one block at a time.', 'Its power bars are cut into equal parts. Which bar has MORE lit: 3/8 or 5/8? Same-size parts, so more parts is more.'],
      ['Pixel wings. Now a tricky one: 1/3 or 1/6? Cut a bar into MORE parts and each part gets SMALLER.'],
      ['Data sails. Some fractions look different but light up the SAME amount: 1/2 is the same as 2/4!'],
      ['The glitch shield. Less, equal or more, all mixed up.'],
      ['Byte cannons! And one more thing: 1/2 = how many eighths?'],
    ],
  },
  {
    id: 'crab', title: 'MIRROR DOCK', vehicle: 'mirror ship', who: 'WEBB', ride: 'mirror', color: '#ffd166', after: 'plei-crown',
    missions: ['crab-cloud', 'crab-threads', 'crab-beam', 'crab-pulse', 'crab-heart'],
    parts: [
      { name: 'Sun shield', jobs: ['elapsed', 'elapsed', 'fraccmp'], level: 1 },
      { name: 'Gold mirrors', jobs: ['elapsed', 'elapsed', 'round'], level: 2 },
      { name: 'Pulse engines', jobs: ['elapsed', 'elapsed', 'times69'], level: 3 },
      { name: 'Star tracker', jobs: ['elapsed', 'fraccmp', 'elapsed'], level: 4 },
      { name: 'Light cannon', jobs: ['elapsed', 'divfacts', 'elapsed'], level: 5 },
    ],
    intros: [
      ['The CRAB NEBULA is what is left of a star that EXPLODED. In its middle is a pulsar: a tiny star that spins and ticks like a clock. WEBB builds a MIRROR SHIP.', 'A ticking star means it\'s time for TIME. A scan starts at 3:10 and ends at 3:35. How long did it take? Count along the time line.'],
      ['Gold mirrors. Now you know when it starts and how long it takes. When does it END?'],
      ['Pulse engines. These go past the o\'clock: hop to the o\'clock first, then the rest.'],
      ['The star tracker. Past the o\'clock: when does it end?'],
      ['The light cannon! Times to the minute.'],
    ],
  },
  {
    id: 'pillars', title: 'TANK DOCK', vehicle: 'star tank', who: 'RHINO', ride: 'startank', color: '#9dff6a', after: 'crab-heart',
    missions: ['pillar-eagle', 'pillar-towers', 'pillar-tips', 'pillar-inside', 'pillar-top'],
    parts: [
      { name: 'Armored hull', jobs: ['times10', 'times10', 'elapsed'], level: 1 },
      { name: 'Grav tracks', jobs: ['times10', 'times10', 'times69'], level: 2 },
      { name: 'Twin railguns', jobs: ['times10', 'times10', 'fraccmp'], level: 3 },
      { name: 'Missile racks', jobs: ['times10', 'round', 'times10'], level: 4 },
      { name: 'Mega turret', jobs: ['times10', 'elapsed', 'times10'], level: 5 },
    ],
    intros: [
      ['The PILLARS OF CREATION: towers of gas and dust so tall that light takes YEARS to climb them. RHINO needs something tough. A STAR TANK!', 'Its armor comes in boxes of TEN. 4 boxes of 10 is 40. Times ten: just put a zero on the end!'],
      ['Grav tracks. Now boxes of 20 and 30. Think 4 × 3 = 12… so 4 × 30 is 12 TENS: 120.'],
      ['Twin railguns. Bigger tens: 40s and 50s.'],
      ['Missile racks. All the way up to 90s.'],
      ['The mega turret! And the missing number: how many 30s make 120?'],
    ],
  },
  {
    id: 'core', title: 'FLAGSHIP DOCK', vehicle: 'flagship', who: 'EVERYONE', ride: 'flagship', color: '#ff9f6b', after: 'pillar-top',
    missions: ['core-crowd', 'core-s2', 'core-disc', 'core-edge', 'core-engine'],
    parts: [
      { name: 'Main hull', jobs: ['measure', 'measure', 'times10'], level: 1 },
      { name: 'Gravity engines', jobs: ['measure', 'measure', 'galaxymix'], level: 2 },
      { name: 'Hangar deck', jobs: ['measure', 'galaxymix', 'measure'], level: 3 },
      { name: 'Shield ring', jobs: ['measure', 'galaxymix', 'galaxymix'], level: 4 },
      { name: 'Star lance', jobs: ['galaxymix', 'measure', 'galaxymix', 'galaxymix'], level: 5 },
    ],
    intros: [
      ['This is it: the middle of the galaxy, and the black hole SAGITTARIUS A-STAR. For this one EVERY robot helps build one giant ship: the FLAGSHIP.', 'Near a black hole, how HEAVY things are matters a lot. Let\'s weigh the cargo: read the scale in GRAMS.'],
      ['Gravity engines. Grams or kilograms? Milliliters or liters? Pick the unit that fits.'],
      ['The hangar deck, with room for every robot. Reading the coolant beakers now.'],
      ['The shield ring. Weighing problems, and everything else you learned on the way here.'],
      ['The STAR LANCE. The last part of the last ship. Everything you know, one more time!'],
    ],
  },
];

export function bayFor(missionId: string): BaySet | undefined {
  return BAYS.find((b) => b.missions.includes(missionId));
}

export function bayById(id: string): BaySet {
  return BAYS.find((b) => b.id === id) ?? BAYS[0];
}

/** Parts of a bay's vehicle built so far. */
export function bayParts(bay: BaySet, s: SaveData): number {
  return s.rides?.[bay.ride] ?? 0;
}

/** The next part of this bay he can build now (one more after each of its missions won). */
export function nextBayPart(bay: BaySet, s: SaveData): number | undefined {
  if (!s.levelsDone.includes(bay.after)) return undefined;
  const won = 1 + bay.missions.filter((id) => s.levelsDone.includes(id)).length;
  const built = bayParts(bay, s);
  return built < Math.min(won, bay.parts.length) ? built : undefined;
}

/** The bay with a part ready to build, if any (the newest set first). */
export function readyBay(s: SaveData): { bay: BaySet; part: number } | undefined {
  for (const bay of [...BAYS].reverse()) {
    const part = nextBayPart(bay, s);
    if (part !== undefined) return { bay, part };
  }
  return undefined;
}

/** How many parts a mission needs built first (0 if it isn't a bay mission). */
export function bayPartsNeeded(missionId: string): number {
  const bay = bayFor(missionId);
  return bay ? bay.missions.indexOf(missionId) + 1 : 0;
}
