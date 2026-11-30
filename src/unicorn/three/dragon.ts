import * as THREE from 'three';
import type { DragonLook } from '../dragons';
import { damp, toon } from './stage';

/**
 * A friendly dragon: sleek and low like a big cat, with a wide round head,
 * huge shiny eyes, floppy ear fins, bat wings and a long finned tail. It
 * stands, crouches when shy, and flies. Built from simple shapes, like the
 * unicorns. It faces +z.
 */

/** Scale colors: night black, midnight blue, plum, deep teal, ruby, snowy. */
export const DRAGON_BODIES = [0x3d4058, 0x27407a, 0x55307d, 0x1f6660, 0x8a2742, 0xe6ebf5];
/** Eye colors: green, gold, sky blue, pink. */
export const DRAGON_EYES = [0x7be85a, 0xffd43b, 0x5fd4ff, 0xff8fd0];

const BODY_Y = 0.72;
const FOLD_INNER = 1.25;
const FOLD_OUTER = -2.3;

function wingShape(points: [number, number][], scallops: [number, number, number, number][]): THREE.ShapeGeometry {
  const s = new THREE.Shape();
  s.moveTo(points[0][0], points[0][1]);
  for (const [x, y] of points.slice(1)) s.lineTo(x, y);
  for (const [cx, cy, x, y] of scallops) s.quadraticCurveTo(cx, cy, x, y);
  s.closePath();
  const g = new THREE.ShapeGeometry(s, 6);
  // Drawn flat on the table: x goes out along the wing, and the front edge faces forward.
  g.rotateX(Math.PI / 2);
  return g;
}

interface Wing {
  root: THREE.Group;
  inner: THREE.Group;
  outer: THREE.Group;
}

export class Dragon {
  readonly holder = new THREE.Group();
  /** In the air: wings out and flapping, legs tucked. */
  flying = false;
  /** How shy it feels (0 = relaxed, 1 = crouched low with narrow eyes). */
  shy = 0;
  /** How happy (0–1): the tail wags and the head tilts. */
  happy = 0;
  /** Wings held open while standing (showing off). */
  spread = false;
  /** Eyes closed (a happy nuzzle). */
  eyesClosed = false;
  /** Flaps per second, roughly. */
  flapRate = 1.5;
  /** Turn the head this far to the side (radians). */
  headYaw = 0;

  private body = new THREE.Group();
  private head = new THREE.Group();
  private eyes: THREE.Group[] = [];
  private pupils: THREE.Mesh[] = [];
  private ears: { m: THREE.Object3D; base: number }[] = [];
  private wings: Wing[] = [];
  private legs: { hip: THREE.Group; front: boolean }[] = [];
  private tail: THREE.Group[] = [];
  private t = Math.random() * 10;
  private phase = Math.random() * 6;
  private flyMix = 0;
  private shyMix = 0;
  private spreadMix = 0;
  private closedMix = 0;
  private chompT = -1;

  constructor(readonly look: DragonLook) {
    const color = DRAGON_BODIES[look.body % DRAGON_BODIES.length];
    const eyeColor = DRAGON_EYES[look.eyes % DRAGON_EYES.length];
    const skin = toon(color);
    const belly = toon(new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.16));
    const membrane = toon(new THREE.Color(color).lerp(new THREE.Color(0x8f7bd8), 0.14), { side: THREE.DoubleSide });
    const dark = new THREE.MeshBasicMaterial({ color: 0x11101a });
    const sphere = new THREE.SphereGeometry(1, 20, 14);
    const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => new THREE.Mesh(g, m);

    this.holder.add(this.body);
    this.body.position.y = BODY_Y;

    const torso = mesh(sphere, skin);
    torso.scale.set(0.46, 0.4, 0.92);
    const chest = mesh(sphere, belly);
    chest.scale.set(0.38, 0.34, 0.5);
    chest.position.set(0, -0.08, 0.38);
    const rump = mesh(sphere, skin);
    rump.scale.set(0.4, 0.36, 0.5);
    rump.position.set(0, 0, -0.5);
    this.body.add(torso, chest, rump);

    // Little bumps down the back.
    for (let i = 0; i < 5; i++) {
      const bump = mesh(new THREE.ConeGeometry(0.06, 0.14, 6), skin);
      bump.position.set(0, 0.4 - Math.abs(i - 2) * 0.03, 0.5 - i * 0.3);
      bump.rotation.x = -0.4;
      this.body.add(bump);
    }

    // The head: wide and round, on a short neck.
    const neck = mesh(sphere, skin);
    neck.scale.set(0.3, 0.3, 0.36);
    neck.position.set(0, 0.16, 0.74);
    this.body.add(neck);
    this.head.position.set(0, 0.3, 0.92);
    this.body.add(this.head);
    const skull = mesh(sphere, skin);
    skull.scale.set(0.5, 0.36, 0.46);
    skull.position.set(0, 0.04, 0.2);
    const snout = mesh(sphere, skin);
    snout.scale.set(0.34, 0.22, 0.3);
    snout.position.set(0, -0.06, 0.5);
    const chin = mesh(sphere, belly);
    chin.scale.set(0.27, 0.12, 0.26);
    chin.position.set(0, -0.19, 0.42);
    this.head.add(skull, snout, chin);
    for (const s of [-1, 1]) {
      const nostril = mesh(sphere, dark);
      nostril.scale.set(0.03, 0.02, 0.02);
      nostril.position.set(0.09 * s, 0.03, 0.78);

      // Huge shiny eyes.
      const eye = new THREE.Group();
      eye.position.set(0.27 * s, 0.1, 0.5);
      eye.rotation.y = 0.5 * s;
      const ball = mesh(sphere, new THREE.MeshStandardMaterial({ color: eyeColor, emissive: eyeColor, emissiveIntensity: 0.35, roughness: 0.2 }));
      ball.scale.set(0.15, 0.155, 0.06);
      const pupil = mesh(sphere, dark);
      pupil.scale.set(0.085, 0.12, 0.03);
      pupil.position.z = 0.04;
      const shine = mesh(sphere, new THREE.MeshBasicMaterial({ color: 0xffffff }));
      shine.scale.setScalar(0.034);
      shine.position.set(-0.035 * s, 0.055, 0.07);
      const shine2 = mesh(sphere, new THREE.MeshBasicMaterial({ color: 0xffffff }));
      shine2.scale.setScalar(0.016);
      shine2.position.set(0.035 * s, -0.045, 0.068);
      eye.add(ball, pupil, shine, shine2);
      this.eyes.push(eye);
      this.pupils.push(pupil);

      // Ear fins: a big pair on top, a smaller pair at the sides.
      const big = mesh(new THREE.ConeGeometry(0.1, 0.46, 8), skin);
      big.scale.z = 0.45;
      big.position.set(0.22 * s, 0.34, -0.02);
      big.rotation.set(-0.75, 0, -0.3 * s);
      const small = mesh(new THREE.ConeGeometry(0.075, 0.3, 8), skin);
      small.scale.z = 0.45;
      small.position.set(0.42 * s, 0.14, 0.02);
      small.rotation.set(-0.9, 0, -1.0 * s);
      const tiny = mesh(new THREE.ConeGeometry(0.05, 0.16, 6), skin);
      tiny.position.set(0.09 * s, 0.38, 0.06);
      tiny.rotation.set(-0.5, 0, -0.1 * s);
      this.ears.push({ m: big, base: big.rotation.x }, { m: small, base: small.rotation.x });
      this.head.add(nostril, eye, big, small, tiny);
    }

    // Wings: an inner and an outer panel, so they can flap and fold.
    const innerG = wingShape(
      [[0, 0.22], [1.0, 0.32], [1.0, -0.5]],
      [[0.75, -0.3, 0.5, -0.5], [0.25, -0.3, 0, -0.45]],
    );
    const outerG = wingShape(
      [[0, 0.32], [0.75, 0.26], [1.35, -0.12]],
      [[0.95, -0.15, 0.75, -0.6], [0.4, -0.3, 0, -0.5]],
    );
    const boneG = new THREE.CylinderGeometry(0.035, 0.03, 1, 6);
    boneG.rotateZ(Math.PI / 2);
    for (const s of [-1, 1]) {
      const root = new THREE.Group();
      root.position.set(0.28 * s, 0.26, 0.22);
      // The left wing is the right wing in a mirror.
      root.scale.x = s;
      const inner = new THREE.Group();
      const outer = new THREE.Group();
      outer.position.x = 1.0;
      const b1 = mesh(boneG, skin);
      b1.position.set(0.5, 0, 0.27);
      b1.rotation.y = -0.1;
      const b2 = mesh(boneG, skin);
      b2.scale.x = 1.35;
      b2.position.set(0.66, 0, 0.1);
      b2.rotation.y = 0.32;
      inner.add(mesh(innerG, membrane), b1, outer);
      outer.add(mesh(outerG, membrane), b2);
      root.add(inner);
      this.body.add(root);
      this.wings.push({ root, inner, outer });
    }

    // Short sturdy legs with big paws.
    const legG = new THREE.CylinderGeometry(0.12, 0.1, 0.46, 10);
    for (const [x, z, front] of [[-0.3, 0.45, true], [0.3, 0.45, true], [-0.3, -0.5, false], [0.3, -0.5, false]] as [number, number, boolean][]) {
      const hip = new THREE.Group();
      hip.position.set(x, -0.12, z);
      const leg = mesh(legG, skin);
      leg.position.y = -0.2;
      const paw = mesh(sphere, skin);
      paw.scale.set(0.15, 0.09, 0.2);
      paw.position.set(0, -0.46, 0.06);
      hip.add(leg, paw);
      this.body.add(hip);
      this.legs.push({ hip, front });
    }

    // The tail: a long chain that tapers, with little fins partway and a pair at the tip.
    let parent: THREE.Object3D = this.body;
    const links = 9;
    for (let i = 0; i < links; i++) {
      const seg = new THREE.Group();
      seg.position.set(0, i === 0 ? 0.04 : 0, i === 0 ? -0.85 : -0.24);
      const r = 0.24 - (i / links) * 0.18;
      const link = mesh(sphere, skin);
      link.scale.set(r, r * 0.9, 0.2);
      link.position.z = -0.1;
      seg.add(link);
      if (i === 4 || i === links - 1) {
        const size = i === 4 ? 0.7 : 1.25;
        for (const s of [-1, 1]) {
          const fin = mesh(sphere, membrane);
          fin.scale.set(0.2 * size, 0.018, 0.13 * size);
          fin.position.set(0.17 * size * s, 0, -0.12);
          fin.rotation.y = -0.6 * s;
          seg.add(fin);
        }
      }
      parent.add(seg);
      this.tail.push(seg);
      parent = seg;
    }

    this.holder.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) o.castShadow = true;
    });
    this.pose(0);
  }

  /** Snap the head up for a bite (catching a fish). */
  chomp(): void {
    this.chompT = 0;
  }

  /** Where its mouth is, in the world. */
  mouth(out = new THREE.Vector3()): THREE.Vector3 {
    return this.head.localToWorld(out.set(0, -0.12, 0.78));
  }

  /** The tip of its nose, in the world. */
  nose(out = new THREE.Vector3()): THREE.Vector3 {
    return this.head.localToWorld(out.set(0, 0.04, 0.82));
  }

  /** A spot just above its head (for hearts). */
  above(out = new THREE.Vector3()): THREE.Vector3 {
    return this.head.localToWorld(out.set(0, 0.8, 0.2));
  }

  update(dt: number): void {
    this.t += dt;
    this.flyMix = damp(this.flyMix, this.flying ? 1 : 0, 5, dt);
    this.shyMix = damp(this.shyMix, this.shy, 4, dt);
    this.spreadMix = damp(this.spreadMix, this.spread ? 1 : 0, 5, dt);
    this.closedMix = damp(this.closedMix, this.eyesClosed ? 1 : 0, 10, dt);
    this.phase += dt * this.flapRate * Math.PI * 2 * (0.25 + 0.75 * this.flyMix);
    if (this.chompT >= 0) {
      this.chompT += dt * 2.6;
      if (this.chompT >= 1) this.chompT = -1;
    }
    this.pose(dt);
  }

  private pose(dt: number): void {
    const fly = this.flyMix;
    const shy = this.shyMix * (1 - fly);
    const open = Math.max(fly, this.spreadMix);
    const fold = 1 - open;
    const lerp = THREE.MathUtils.lerp;

    // Wings: flap in the air, fold up on the ground.
    const flap = Math.sin(this.phase);
    const flapOuter = Math.sin(this.phase - 0.9);
    const amount = 0.25 + 0.75 * fly;
    for (const [i, w] of this.wings.entries()) {
      const s = i === 0 ? -1 : 1;
      w.inner.rotation.z = lerp(flap * 0.6 * amount + 0.12, FOLD_INNER, fold);
      w.outer.rotation.z = lerp(flapOuter * 0.55 * amount, FOLD_OUTER, fold);
      w.root.rotation.y = s * 0.45 * fold;
    }

    // Body: crouch when shy, bob with each flap in the air.
    this.body.position.y = BODY_Y - shy * 0.2 - flap * 0.1 * fly + Math.sin(this.t * 1.8) * 0.012;
    for (const leg of this.legs) leg.hip.rotation.x = fly * (leg.front ? -1.0 : 1.0);

    // Head: low when shy, tilting when happy, snapping up to chomp.
    const chomp = this.chompT >= 0 ? Math.sin(this.chompT * Math.PI) : 0;
    this.head.rotation.x = shy * 0.3 - chomp * 0.55 + this.closedMix * 0.15 + fly * 0.1;
    this.head.rotation.z = Math.sin(this.t * 1.6) * 0.16 * this.happy * (1 - fly);
    this.head.rotation.y = damp(this.head.rotation.y, this.headYaw, 5, Math.max(dt, 0.0001));
    this.head.position.y = 0.3 - shy * 0.12;
    for (const e of this.ears) e.m.rotation.x = e.base - shy * 0.5 + Math.sin(this.t * 2.2) * 0.06 * (1 + this.happy);

    // Eyes: narrow pupils when wary, big round ones when friendly; blink now and then.
    const blink = Math.sin(this.t * 1.1) > 0.985 ? 0.12 : 1;
    for (const e of this.eyes) e.scale.y = lerp(blink, 0.1, this.closedMix);
    for (const p of this.pupils) p.scale.x = lerp(0.085 + this.happy * 0.025, 0.03, shy);

    // Tail: sways, wags when happy, streams out behind in flight.
    const wag = 0.1 + this.happy * 0.22;
    const speed = 2 + this.happy * 6;
    this.tail.forEach((seg, i) => {
      seg.rotation.y = Math.sin(this.t * speed - i * 0.55) * wag * (1 - fly * 0.6);
      seg.rotation.x = (i === 0 ? -0.3 : 0.04) * (1 - fly) + Math.sin(this.phase - i * 0.5) * 0.05 * fly;
    });
  }
}
