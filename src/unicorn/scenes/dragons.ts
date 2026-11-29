import * as THREE from 'three';
import { type Ctx, freshPlace, lessonMoment, letterMoment, nextLetters, praise, seconds, tapIt, tween, V } from '../ctx';
import { dragonFor } from '../dragons';
import { say } from '../speak';
import { sfx } from '../sfx';
import { persist, save } from '../state';
import { Dragon, DRAGON_EYES } from '../three/dragon';
import { glyphSprite, PASTEL, RAINBOW } from '../three/fx';
import { Unicorn } from '../three/unicorn';
import { cloud, flowers, ground, hills, trees } from '../three/world';

/**
 * Dragon Cove: a shy wild dragon swoops down onto a rock at dusk. She makes
 * friends in three steps: toss it a fish, toss another (it hops closer each
 * time), then hold out a hand so it presses its nose in. Each step is a tap
 * or, on learning's turn, a letter to say. Then it gets a name, she taps the
 * sky to make it blast sparkle fire, and it flies home to the ranch.
 * Resolves with the new dragon's name.
 */

const BLASTS = 6;

export async function dragons(ctx: Ctx): Promise<string> {
  const { stage, ui } = ctx;
  const fx = freshPlace(ctx);
  const sv = save();
  const w = stage.world;

  // A rocky cove under a big moon.
  stage.setSky(0x1d2466, 0x8a7fe0, 0xffb9a8, 0xa99be8, 55, 240);
  stage.hemi.intensity = 0.95;
  stage.sun.intensity = 1.2;
  const h = hills(16, 4);
  w.add(ground(h, 300, [0x5fae8e, 0x86c7a0]));
  const spots: { x: number; z: number }[] = [];
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    const r = 26 + ((i * 41) % 40);
    spots.push({ x: Math.cos(a) * r, z: Math.sin(a) * r - 10 });
  }
  w.add(trees(spots, h, [0x4f9d8a, 0x6f7fd6, 0x9d7fe0]));
  w.add(flowers(160, (i) => ({ x: Math.cos(i * 2.4) * (4 + (i % 14)), z: Math.sin(i * 2.4) * (4 + (i % 14)) - 2 }), h));
  const stone = new THREE.MeshStandardMaterial({ color: 0x8d8fb0, flatShading: true, roughness: 0.9 });
  const rock = (x: number, z: number, size: number, tall = 1) => {
    const m = new THREE.Mesh(new THREE.DodecahedronGeometry(size, 0), stone);
    m.scale.set(1.25, tall, 1.1);
    m.position.set(x, h(x, z) + size * tall * 0.25, z);
    m.rotation.y = x * 1.7 + z;
    m.castShadow = true;
    m.receiveShadow = true;
    w.add(m);
  };
  rock(2, -10, 2.2);
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.4;
    const r = 15 + ((i * 29) % 16);
    rock(Math.cos(a) * r, Math.sin(a) * r - 12, 1.2 + (i % 3) * 0.9, 1 + (i % 4) * 0.7);
  }
  const moon = new THREE.Mesh(new THREE.SphereGeometry(9, 24, 16), new THREE.MeshBasicMaterial({ color: 0xfff6d6, fog: false }));
  moon.position.set(-45, 60, -170);
  w.add(moon);
  for (let i = 0; i < 6; i++) {
    const c = cloud(1.7, 0xd9cfff);
    c.position.set(-60 + i * 24, 30 + (i % 2) * 5, -80 - (i % 3) * 15);
    w.add(c);
  }

  const portrait = innerWidth < innerHeight;
  const camLook = V(0, 2.2, 0);
  stage.camera.position.set(0, portrait ? 4 : 3.2, portrait ? 14 : 11);
  stage.camera.lookAt(camLook);

  // Her favorite unicorn comes along to watch.
  const fav = [...sv.unicorns].sort((a, b) => b.hearts - a.hearts)[0];
  const u = new Unicorn(fav.look);
  u.holder.position.set(-3.6, 0, 5.4);
  u.holder.rotation.y = Math.atan2(4.4, -9.4);
  w.add(u.holder);

  // The next dragon in her fixed order (the same one on every device).
  const count = sv.dragons ?? 0;
  const mine = dragonFor(count);
  const d = new Dragon(mine.look);
  d.holder.scale.setScalar(1.5);
  d.holder.position.set(-28, 20, -45);
  d.flying = true;
  w.add(d.holder);
  stage.onFrame((dt) => {
    u.update(dt);
    d.update(dt);
  });

  const camHeading = () => Math.atan2(stage.camera.position.x - d.holder.position.x, stage.camera.position.z - d.holder.position.z);
  const turnTo = (heading: number, secs = 0.35) => {
    const from = d.holder.rotation.y;
    const diff = Math.atan2(Math.sin(heading - from), Math.cos(heading - from));
    return tween(ctx, secs, (k) => (d.holder.rotation.y = from + diff * k));
  };
  /** Fly (or hop) to a spot, then land facing her. */
  const flyTo = async (to: THREE.Vector3, secs: number, arc = 0, land = true) => {
    const from = d.holder.position.clone();
    d.flying = true;
    d.flapRate = 2.2;
    sfx.whoosh();
    void turnTo(Math.atan2(to.x - from.x, to.z - from.z), 0.25);
    await tween(ctx, secs, (k) => {
      d.holder.position.lerpVectors(from, to, k);
      d.holder.position.y += Math.sin(k * Math.PI) * arc;
    });
    if (land) {
      d.flying = false;
      await turnTo(camHeading());
    }
  };
  const until = (test: () => boolean) =>
    new Promise<void>((resolve) => {
      const off = stage.onFrame(() => {
        if (test()) {
          off();
          resolve();
        }
      });
    });

  void say('Look up! A wild dragon!');
  d.shy = 1;
  await flyTo(V(2, 2.05, -10), 3.2);
  sfx.chirp();
  await say('It is a little shy. Dragons love fish!');

  /** A fish sails from her hand into the dragon's mouth. */
  const tossFish = async () => {
    const fish = new THREE.Group();
    const silver = new THREE.MeshStandardMaterial({ color: 0x9bd3ff, emissive: 0x4dabf7, emissiveIntensity: 0.35, metalness: 0.5, roughness: 0.3 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), silver);
    body.scale.set(0.36, 0.16, 0.08);
    const tail = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.24, 4), silver);
    tail.scale.z = 0.3;
    tail.rotation.z = -Math.PI / 2;
    tail.position.x = -0.42;
    fish.add(body, tail);
    w.add(fish);
    const from = stage.camera.localToWorld(V(0.7, -1.5, -3.6));
    const to = V();
    sfx.whoosh();
    let bit = false;
    await tween(ctx, 0.75, (k) => {
      d.mouth(to);
      fish.position.lerpVectors(from, to, k);
      fish.position.y += Math.sin(k * Math.PI) * 1.8;
      fish.rotation.z = k * 9;
      if (k > 0.55 && !bit) {
        bit = true;
        d.chomp();
      }
    }, (k) => k);
    w.remove(fish);
    sfx.munch();
    fx.sparkles(d.mouth(), { count: 30, colors: [0x9bd3ff, 0xffffff], speed: 2.5 });
  };

  /** It closes its eyes and presses its nose into her hand. */
  const nuzzle = async () => {
    d.shy = 0;
    d.happy = 1;
    d.eyesClosed = true;
    sfx.purr();
    fx.rainbowRings(d.nose(), 3, false);
    fx.sparkles(d.nose(), { count: 60, colors: [DRAGON_EYES[mine.look.eyes], ...PASTEL] });
    await seconds(ctx, 1.7);
    d.eyesClosed = false;
  };

  const letters = nextLetters(3);
  const lessons = [0, 1, 2].map(() => lessonMoment());
  const closer = [V(0.8, 0, -4), V(0.4, 0, 1.2)];
  const askTap = ['It looks hungry! Tap the dragon to toss it a fish!', 'It wants another fish! Tap it!', 'Hold out your hand! Tap its nose!'];
  const askLetter = ['Say the magic letter to toss a fish! What letter is this?', 'Another fish! What letter is this?', 'Say the magic letter to make friends! What letter is this?'];
  for (let i = 0; i < 3; i++) {
    if (lessons[i]) {
      const glyph = letters[i];
      const bubble = glyphSprite(glyph, { size: 2.2, ring: '#8ff06a' });
      const from = d.above();
      const above = stage.camera.localToWorld(V(0, 1.1, -7));
      bubble.position.copy(from);
      w.add(bubble);
      sfx.twinkle();
      await tween(ctx, 0.8, (k) => {
        bubble.position.lerpVectors(from, above, k);
        bubble.scale.setScalar(0.01 + k * 2.2);
      });
      const bob = stage.onFrame(() => (bubble.position.y = above.y + Math.sin(stage.time * 3) * 0.12));
      await letterMoment(ctx, glyph, askLetter[i]);
      bob();
      fx.sparkles(bubble.position, { count: 70, colors: [0x8ff06a, ...PASTEL] });
      w.remove(bubble);
    } else {
      await tapIt(ctx, () => d.nose(), askTap[i]);
    }
    if (i < 2) await tossFish();
    else await nuzzle();
    sfx.chirp();
    fx.hearts(d.above(), 4);
    ui.toast(praise());
    if (i < 2) {
      d.shy = i === 0 ? 0.5 : 0;
      d.happy = i === 0 ? 0.4 : 0.8;
      await seconds(ctx, 0.5);
      await flyTo(closer[i], 1.2, 1.6);
      void say(i === 0 ? 'Yum! It hopped closer!' : 'It likes you! Almost friends!');
    }
  }

  // Friends! The save only needs to count it.
  const name = mine.name;
  sv.dragons = count + 1;
  persist();
  d.happy = 1;
  d.spread = true;
  sfx.fanfare();
  sfx.chirp();
  void u.rear();
  sfx.neigh();
  fx.rainbowRings(d.holder.position.clone().add(V(0, 0.3, 0)), 7);
  fx.confetti(d.holder.position.clone().add(V(0, 5, 0)), 160, 8);
  fx.hearts(d.above(), 10);
  ui.toast('New friend!', 2200);
  await say(`Hooray! You tamed a dragon! Let's call it ${name}!`);
  d.spread = false;

  // Sparkle fire: it circles overhead, and blasts wherever she taps the sky.
  void tween(ctx, 1.4, (k) => stage.camera.lookAt(camLook.set(0, 2.2 + k * 2.6, 0)));
  await flyTo(V(0, 7, -2.5), 1.4, 0, false);
  let a = 0;
  const circling = stage.onFrame((dt) => {
    a += dt * 0.8;
    d.holder.position.set(Math.sin(a) * 6, 7 + Math.sin(a * 2) * 0.7, -6 + Math.cos(a) * 3.5);
    d.holder.rotation.y = Math.atan2(Math.cos(a) * 6, -Math.sin(a) * 3.5);
    d.holder.rotation.z = -0.3;
  });
  let blasts = 0;
  let lastTap = performance.now();
  const ray = new THREE.Raycaster();
  const blast = (target: THREE.Vector3) => {
    lastTap = performance.now();
    ui.pointAt(null);
    const color = RAINBOW[blasts % RAINBOW.length];
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.4, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    const from = d.mouth();
    w.add(ball);
    sfx.zap();
    d.chomp();
    void tween(ctx, 0.45, (k) => {
      ball.position.lerpVectors(from, target, k);
      fx.sparkles(ball.position, { count: 3, colors: [color, 0xffffff], speed: 1, up: 0, life: 0.5, size: 0.35 });
    }, (k) => k).then(() => {
      w.remove(ball);
      fx.firework(target);
      fx.sparkles(target, { count: 80, colors: [color, ...PASTEL], speed: 7 });
      sfx.pop();
      sfx.twinkle();
      blasts++;
      ui.setStats(`<span>🔥 ${blasts}</span>`);
    });
  };
  const tap = (e: PointerEvent) => {
    if (e.target !== stage.renderer.domElement && e.target !== ui.hand) return;
    ray.setFromCamera(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1), stage.camera);
    const target = ray.ray.at(26, V());
    target.y = Math.max(5, target.y);
    blast(target);
  };
  window.addEventListener('pointerdown', tap);
  if (import.meta.env.DEV) (window as unknown as { blast: () => void }).blast = () => blast(V((Math.random() - 0.5) * 16, 9 + Math.random() * 5, -14));
  // If she waits, a finger shows her where to tap.
  const sky = V(5, 10, -12);
  const hint = stage.onFrame(() => {
    if (performance.now() - lastTap < 4000) return;
    const v = sky.clone().project(stage.camera);
    ui.pointAt(((v.x + 1) / 2) * innerWidth, ((1 - v.y) / 2) * innerHeight);
  });
  ui.setStats('<span>🔥 0</span>');
  await say(`Tap the sky! ${name} will blast sparkle fire!`);
  await Promise.race([until(() => blasts >= BLASTS), seconds(ctx, 22)]);
  window.removeEventListener('pointerdown', tap);
  hint();
  ui.pointAt(null);

  // One big blast, then home.
  for (let i = 0; i < 5; i++) setTimeout(() => fx.firework(V((Math.random() - 0.5) * 22, 11 + Math.random() * 5, -14)), i * 260);
  sfx.kaboom();
  sfx.chirp();
  void u.rear();
  await say(`Wow! ${name} is flying home to your ranch!`);
  circling();
  d.holder.rotation.z = 0;
  await flyTo(V(30, 24, -60), 2.4, 0, false);
  return name;
}
