import * as THREE from 'three';
import { type City, type CityOptions, canvasTex } from '../city';

// STUB: replaced by the real world.
export const FOG = 0x05060f;

export function sky(): THREE.Texture {
  return canvasTex(8, 8, (g) => {
    g.fillStyle = '#05060f';
    g.fillRect(0, 0, 8, 8);
  });
}

export function build(_path: THREE.Curve<THREE.Vector3>, _opts: CityOptions): City {
  return { group: new THREE.Group(), update() {}, smokeSpots: [] };
}
