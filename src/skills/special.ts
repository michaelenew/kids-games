/**
 * Special missions come in two series that take turns once both are open:
 * calls from Mars (below), and missions INSIDE THE INTERNET (open once the
 * Mothership is beaten; he asked for them). An internet mission starts in the
 * Code Room, where he programs a scout drone to open the way in
 * (scenes/CodeRoom.ts, skills/code.ts); the first one comes straight away.
 *
 * A call from Mars. Perseverance (NASA's real rover) and
 * Ingenuity (its helicopter) need a hand, and he rides out to help. They're
 * a treat, not a lesson: no math on the way in, he can't lose anything, and
 * the talk is real facts about the two of them.
 *
 * When one comes up (once he has been to Mars):
 *  - the first: straight away;
 *  - after that, most often when he's been away: back after 2 days or more,
 *    or after a day away once he's also won 3 missions since the last one;
 *  - otherwise after every 6 missions won.
 * An offer waits in the garage until he plays it. The three missions take turns.
 */

export const SPECIAL_IDS = ['nasa-escort', 'nasa-scout', 'nasa-tubes'] as const;
export const NET_IDS = ['net-firewall', 'net-packets', 'net-core'] as const;

export type Series = 'nasa' | 'net';

/** Which series a special mission belongs to. */
export function seriesOf(id: string): Series {
  return (NET_IDS as readonly string[]).includes(id) ? 'net' : 'nasa';
}

export interface SpecialState {
  /** Special missions finished. */
  done: number;
  /** Missions won since the last one. */
  plays: number;
  /** When the game was last open (ms). */
  seen?: number;
  /** Internet missions finished (the second series). */
  netDone?: number;
  /** Which series the last one played came from, so they take turns. */
  last?: 'nasa' | 'net';
  /** One on offer, waiting in the garage. */
  waiting?: string;
}

const DAY = 24 * 60 * 60 * 1000;
export const AWAY_LONG = 2 * DAY;
export const AWAY_SHORT = DAY;
export const PLAYS_AFTER_AWAY = 3;
export const PLAYS_ANYWAY = 6;

/**
 * The special mission to offer now, if one is due. `unlocked` says which
 * series are open (true alone means just the calls from Mars).
 */
export function specialDue(st: SpecialState | undefined, now: number, unlocked: boolean | { nasa: boolean; net: boolean }): string | undefined {
  const open = typeof unlocked === 'boolean' ? { nasa: unlocked, net: false } : unlocked;
  if (!open.nasa && !open.net) return undefined;
  const done = st?.done ?? 0;
  const netDone = st?.netDone ?? 0;
  const nasaNext = SPECIAL_IDS[done % SPECIAL_IDS.length];
  const netNext = NET_IDS[netDone % NET_IDS.length];
  if (st?.waiting) return st.waiting;
  // The first of each series comes straight away (Mars first).
  if (open.nasa && done === 0) return nasaNext;
  if (open.net && netDone === 0) return netNext;
  const away = st?.seen ? now - st.seen : 0;
  const plays = st?.plays ?? 0;
  if (!(away >= AWAY_LONG || (away >= AWAY_SHORT && plays >= PLAYS_AFTER_AWAY) || plays >= PLAYS_ANYWAY)) return undefined;
  // Due: the series take turns.
  if (open.nasa && open.net) return st?.last === 'net' ? nasaNext : netNext;
  return open.net ? netNext : nasaNext;
}
