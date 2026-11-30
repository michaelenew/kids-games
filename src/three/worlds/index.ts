import type * as THREE from 'three';
import type { City, CityOptions } from '../city';
import * as belt from './belt';
import * as europa from './europa';
import * as kuiper from './kuiper';
import * as mars from './mars';
import * as pluto from './pluto';
import * as proxima from './proxima';
import * as cyber from './cyber';
import * as crab from './crab';
import * as orion from './orion';
import * as pillars from './pillars';
import * as pleiades from './pleiades';
import * as sgra from './sgra';
import * as trappist from './trappist';
import * as titan from './titan';

/**
 * The solar system's places, all built the same way: a sky, a fog colour and
 * distances, the key light, and the scenery along the path.
 */
export interface World {
  sky(): THREE.Texture;
  fog: number;
  near: number;
  far: number;
  light: number;
  intensity: number;
  build(path: THREE.Curve<THREE.Vector3>, opts: CityOptions): City;
}

export type WorldId = 'mars' | 'belt' | 'europa' | 'titan' | 'rings' | 'pluto' | 'kuiper' | 'proxima' | 'cyber' | 'trappist' | 'orion' | 'pleiades' | 'crab' | 'pillars' | 'sgra';

export const WORLDS: Record<WorldId, World> = {
  mars: { sky: mars.sky, fog: mars.FOG, near: 80, far: 600, light: 0xffd6b0, intensity: 2.7, build: mars.build },
  belt: { sky: belt.sky, fog: belt.FOG, near: 130, far: 720, light: 0xf4f6ff, intensity: 2.8, build: belt.build },
  europa: { sky: europa.sky, fog: europa.FOG, near: 40, far: 320, light: 0xcff4ff, intensity: 2.3, build: europa.build },
  titan: { sky: titan.sky, fog: titan.FOG, near: 50, far: 420, light: 0xffc890, intensity: 2.2, build: titan.build },
  // Saturn's rings: the Titan file builds them too (a flight through the rings, with Saturn huge beside).
  rings: { sky: titan.ringsSky, fog: titan.RINGS_FOG, near: 130, far: 760, light: 0xfff0d8, intensity: 2.8, build: (p, o) => titan.build(p, { ...o, rings: true }) },
  pluto: { sky: pluto.sky, fog: pluto.FOG, near: 70, far: 600, light: 0xd8e4ff, intensity: 1.9, build: pluto.build },
  kuiper: { sky: kuiper.sky, fog: kuiper.FOG, near: 130, far: 760, light: 0xe8eeff, intensity: 2.2, build: kuiper.build },
  // Out of the solar system: past Voyager 1 to the nearest star, Proxima Centauri.
  proxima: { sky: proxima.sky, fog: proxima.FOG, near: 130, far: 760, light: 0xffd9c8, intensity: 2.4, build: proxima.build },
  // Inside the internet (the special missions, see skills/special.ts): a neon grid on the ground.
  cyber: { sky: cyber.sky, fog: cyber.FOG, near: 60, far: 520, light: 0xcfe4ff, intensity: 2.3, build: cyber.build },
  // The road to the black hole. TRAPPIST-1's seven planets are on the ground; the rest are flights.
  trappist: { sky: trappist.sky, fog: trappist.FOG, near: 70, far: 560, light: 0xffd2b8, intensity: 2.4, build: trappist.build },
  orion: { sky: orion.sky, fog: orion.FOG, near: 130, far: 760, light: 0xffe0f0, intensity: 2.5, build: orion.build },
  pleiades: { sky: pleiades.sky, fog: pleiades.FOG, near: 130, far: 760, light: 0xd8e8ff, intensity: 2.7, build: pleiades.build },
  crab: { sky: crab.sky, fog: crab.FOG, near: 130, far: 760, light: 0xe8f0ff, intensity: 2.5, build: crab.build },
  pillars: { sky: pillars.sky, fog: pillars.FOG, near: 130, far: 760, light: 0xffe6c8, intensity: 2.5, build: pillars.build },
  sgra: { sky: sgra.sky, fog: sgra.FOG, near: 130, far: 760, light: 0xffd8b0, intensity: 2.5, build: sgra.build },
};

export function isWorld(env: string | undefined): env is WorldId {
  return !!env && env in WORLDS;
}
