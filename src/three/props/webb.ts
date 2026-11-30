import * as THREE from 'three';
import type { PropSpec } from '../nasa';
import type { Prop } from '../perseverance';

// STUB: replaced by the real model.
export function webb(): Prop {
  const g = new THREE.Group() as Prop;
  g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x888888 })));
  g.update = () => {};
  return g;
}

export const WEBB_SPEC: PropSpec = {
  make: () => webb(),
  hover: true,
  scale: 1, lift: 1, size: 2.4, aimY: 1,
  plates: {
    chest: [0, 0, 0.55, 0, 0.6, 0.4],
    armL: [0.55, 0, 0.2, Math.PI / 2, 0.4, 0.4],
    armR: [-0.55, 0, 0.2, -Math.PI / 2, 0.4, 0.4],
    legL: [0.55, 0, -0.25, Math.PI / 2, 0.4, 0.4],
    legR: [-0.55, 0, -0.25, -Math.PI / 2, 0.4, 0.4],
  },
  muzzle: [0, 0.2, 0.6], gun: 0.5,
  boost: [0, 0, -0.6], field: [0, 0, 0, 1, 1, 1], droneY: 1.6, shoulder: [0.5, 0.5, 0], back: [0, 0.2, -0.5], gadget: 0.7,
};
