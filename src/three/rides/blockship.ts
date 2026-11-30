import * as THREE from 'three';
import type { Dropship } from '../dropship';
import type { Turret } from '../moon';

// STUB: replaced by the real vehicle.
export function build(_parts: number): Dropship & { turrets: Turret[] } {
  return { root: new THREE.Group(), turrets: [], update() {} };
}

export function partModel(_part: number): THREE.Group {
  return new THREE.Group();
}
