import { Group, Plane, PlaneGeometry, SphereGeometry, ConeGeometry, Vector3, Mesh } from 'three';
import { Creature, blob, taper, solveElbow } from './creature.js';
import { buildBody } from './bots.js';
import { span } from './craft.js';
import { makeHit } from './physics.js';

const HINGE = 0.09;
const SPREAD = 0.5;
const TIP = 1.35;
const SLIDE = 0.3;
const GRAB_UPPER = 0.45;
const GRAB_FORE = 0.5;
const STROLL_RADIUS = 0.28;
const STROLL_CENTER = 0.3;

export function buildMaw(skin) {
  const maw = new Group();
  blob(maw, skin.socket, 0.2, 0, 0, 0.08, 0.75, 2.6, 0.45);
  for (const y of [-0.3, 0, 0.3]) blob(maw, skin.inner, 0.07, 0, y, 0.02, 1.3, 0.5, 0.5);
  const lips = [-1, 1].map((side) => {
    const lip = new Group();
    lip.position.set(side * 0.04, 0, 0.18);
    maw.add(lip);
    const flesh = new Group();
    flesh.position.set(0, 0, -0.18);
    lip.add(flesh);
    blob(flesh, skin.meat, 0.2, side * 0.14, 0, -0.08, 0.55, 2.7, 0.75);
    blob(flesh, skin.inner, 0.16, side * 0.07, 0, -0.11, 0.4, 2.55, 0.6);
    for (let i = 0; i < 11; i++) {
      const length = 0.07 + ((i * 7) % 5) * 0.014;
      const tooth = new Mesh(new ConeGeometry(0.022, length, 6), skin.bone);
      tooth.position.set(side * (0.03 - length * 0.3), -0.5 + i * 0.1, -0.17);
      tooth.rotation.set(-0.45, 0, side * Math.PI / 2);
      flesh.add(tooth);
    }
    return { side, lip };
  });
  return { maw, lips };
}

export function openMaw(lips, amount) {
  for (const { side, lip } of lips) lip.rotation.y = -side * (0.12 + amount * 0.8);
}

export class MawCreature extends Creature {
  constructor(scene) {
    super(scene, {
      upper: 1.05,
      fore: 1.15,
      shoulder: new Vector3(0.48, 1.9, 0),
      home: new Vector3(0.62, 0, -0.6),
      upperWidth: [0.1, 0.075],
      foreWidth: [0.075, 0.05],
      elbowWidth: 0.075,
    });
    this.grabbers = [-1, 1].map((side) => ({
      side,
      shoulder: new Vector3(side * 0.3, 1.2, -0.3),
      upper: taper(scene, this.skin.dark, 0.06, 0.045),
      fore: taper(scene, this.skin.meat, 0.045, 0.03),
      fist: this.buildHand(scene, this.skin),
    }));
    this.mouth = 0;
  }

  buildBody(skin) {
    const body = new Group();
    this.root.add(body);
    blob(body, skin.meat, 0.3, 0, 0.12, 0.12, 1.45, 0.45, 1.5);
    blob(body, skin.dark, 0.3, 0, 0.42, 0.1, 1, 0.9, 1);
    blob(body, skin.meat, 0.38, 0, 0.82, 0.08, 0.9, 1, 0.85);
    for (const [x, z] of [[-0.32, -0.1], [0.3, 0.05], [-0.15, 0.4], [0.2, 0.38], [0.05, -0.28]]) blob(body, skin.dark, 0.12, x, 0.08, z + 0.12, 1.2, 0.5, 1.2);
    blob(body, skin.meat, 0.55, 0, 1.45, 0.1, 0.8, 1.25, 0.7);
    blob(body, skin.dark, 0.35, 0, 1.75, 0.35, 1, 0.8, 0.9);
    blob(body, skin.meat, 0.28, 0, 2.08, 0.05, 1, 0.85, 0.95);
    for (const [x, y, size] of [[-0.12, 2.12, 0.035], [0.1, 2.16, 0.03], [0.02, 2.22, 0.025], [-0.05, 2.02, 0.04], [0.15, 2.04, 0.026], [-0.17, 2.0, 0.022], [0.06, 2.09, 0.028]]) {
      const eye = new Mesh(new SphereGeometry(size, 10, 8), skin.eye);
      eye.position.set(x, y, -0.2 - Math.abs(x) * 0.2);
      body.add(eye);
    }
    for (const side of [-1, 1]) {
      blob(body, skin.meat, 0.17, side * 0.42, 1.85, 0, 1, 0.9, 1);
      blob(body, skin.dark, 0.13, side * 0.36, 1.1, -0.1, 0.8, 1.6, 0.8);
    }
    const { maw, lips } = buildMaw(skin);
    maw.position.set(0, 1.42, -0.32);
    body.add(maw);
    this.lips = lips;
  }

  get parts() {
    return [...super.parts, ...(this.grabbers ?? []).flatMap((arm) => [arm.upper, arm.fore, arm.fist])];
  }

  openMouth(mouth) {
    this.mouth += (mouth - this.mouth) * 0.25;
    const time = performance.now() / 1000;
    openMaw(this.lips, this.mouth + Math.sin(time * 9) * 0.06 * this.mouth);
  }

  pose(mouth) {
    super.pose(mouth);
    const time = performance.now() / 1000;
    const size = this.growth;
    const down = new Vector3(0, -1, 0);
    for (const arm of this.grabbers) {
      const reach = this.mouth;
      const wave = time * 7 + arm.side * 1.7;
      const local = new Vector3(
        arm.side * (0.3 + reach * (0.08 + Math.sin(wave) * 0.1)),
        1.0 + reach * (0.15 + Math.sin(wave * 1.3) * 0.22),
        -0.55 - reach * (0.35 + Math.sin(wave * 0.8) * 0.18),
      );
      const shoulder = this.root.localToWorld(arm.shoulder.clone());
      const hand = this.root.localToWorld(local);
      const elbow = solveElbow(shoulder, hand, down, GRAB_UPPER * size, GRAB_FORE * size);
      span(arm.upper, shoulder, elbow);
      span(arm.fore, elbow, hand);
      for (const limb of [arm.upper, arm.fore]) {
        limb.scale.x = size;
        limb.scale.z = size;
      }
      arm.fist.position.copy(hand);
      arm.fist.scale.setScalar(size * 0.7);
      arm.fist.rotation.set(-0.9, this.yaw, 0);
    }
  }
}

export class Husk {
  constructor(scene, color, skin) {
    this.root = new Group();
    this.root.visible = false;
    scene.add(this.root);
    this.base = new Vector3();
    this.velocity = new Vector3();
    this.hit = makeHit();
    this.second = makeHit();
    this.walkPhase = 0;
    this.legs = [];
    this.heads = [];
    this.halves = [-1, 1].map((side) => {
      const hinge = new Group();
      hinge.position.z = HINGE;
      this.root.add(hinge);
      const body = buildBody(color);
      body.root.position.z = -HINGE;
      hinge.add(body.root);
      body.gun.group.visible = false;
      for (const rocket of body.extraRockets) rocket.visible = false;
      const local = new Plane(new Vector3(side, 0, 0), 0);
      const plane = local.clone();
      body.root.traverse((part) => {
        if (!part.isMesh) return;
        part.material = part.material.clone();
        part.material.clippingPlanes = [plane];
      });
      for (const [y, width, height] of [[0.72, 0.15, 0.33], [1.025, 0.18, 0.17], [0.53, 0.12, 0.08]]) {
        const cap = new Mesh(new PlaneGeometry(width, height), skin.inner);
        cap.position.set(side * 0.002, y, 0);
        cap.rotation.y = -side * Math.PI / 2;
        body.root.add(cap);
      }
      this.heads.push(body.groups.head);
      this.legs.push(...body.legs);
      return { side, hinge, body: body.root, local, plane };
    });
    this.open = 0;
  }

  place(point, yaw) {
    this.base.copy(point);
    this.velocity.set(0, 0, 0);
    this.root.position.copy(point);
    this.root.rotation.set(0, yaw, 0);
    this.stride(0);
    this.root.visible = true;
  }

  stroll(dt, world, direction, speed) {
    const blend = Math.min(1, dt * 10);
    this.velocity.x += (direction.x * speed - this.velocity.x) * blend;
    this.velocity.z += (direction.z * speed - this.velocity.z) * blend;
    const start = this.base.clone().setY(this.base.y + STROLL_CENTER);
    const step = this.velocity.clone().multiplyScalar(dt);
    const cast = world.sweep(start, step, STROLL_RADIUS, this.hit);
    const end = cast.position.clone();
    if (cast.hit) {
      const rest = start.add(step).sub(end);
      rest.addScaledVector(cast.normal, -rest.dot(cast.normal));
      end.copy(world.sweep(end, rest, STROLL_RADIUS, this.second).position);
    }
    this.base.set(end.x, this.base.y, end.z);
    const moving = Math.hypot(this.velocity.x, this.velocity.z);
    if (moving > 0.3) this.root.rotation.y = Math.atan2(-this.velocity.x, -this.velocity.z);
    this.walkPhase += moving * dt * 5.5;
    this.stride(Math.min(1, moving / 2));
  }

  stride(amount) {
    this.legs.forEach((leg, index) => {
      const phase = this.walkPhase + (index % 2) * Math.PI;
      leg.thigh.rotation.x = Math.sin(phase) * 0.7 * amount;
      leg.knee.rotation.x = -Math.max(0, Math.sin(phase + 1)) * 0.9 * amount;
    });
  }

  get look() {
    return this.heads[0].rotation.y;
  }

  set look(angle) {
    for (const head of this.heads) head.rotation.y = angle;
  }

  update(shake) {
    this.root.position.set(this.base.x + (Math.random() - 0.5) * shake, this.base.y, this.base.z + (Math.random() - 0.5) * shake);
    for (const half of this.halves) {
      half.hinge.position.x = half.side * this.open * SLIDE;
      half.hinge.rotation.set(0, -half.side * this.open * SPREAD, -half.side * this.open * TIP);
    }
    this.root.updateMatrixWorld(true);
    for (const half of this.halves) half.plane.copy(half.local).applyMatrix4(half.body.matrixWorld);
  }
}
