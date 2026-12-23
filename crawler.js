import { Group, Mesh, SphereGeometry, ConeGeometry, CylinderGeometry, MeshBasicMaterial, MeshPhongMaterial, Vector3 } from 'three';
import { blob, meat, MONSTER_SIZE } from './creature.js';
import { makeHit } from './physics.js';
import { piece, span } from './craft.js';

const SEGMENTS = 12;
const SPACING = 0.32;
const BODY_HEIGHT = 0.32;
const SWEEP_HEIGHT = 0.45;
const SWEEP_RADIUS = 0.45;
const TURN_RATE = 1.7;
const TURN_SLOWEST = 0.3;
const TRAIL_STEP = 0.05;
const HIP = 0.16;
const KNEE_OUT = 0.42;
const KNEE_HIGH = 0.46;
const FOOT_OUT = 0.62;
const STEP_REACH = 0.2;
const STEP_LIFT = 0.12;
const RIPPLE = 0.65;
const PACE = 9;

export function crawlerSkin() {
  return {
    shell: meat('#cdc3ab', '#f4eedd', '#6e6450', 31),
    joint: meat('#a8937a', '#d9c7ad', '#4d3e30', 37),
    claw: new MeshPhongMaterial({ color: 0x2a221c, shininess: 60 }),
    eye: new MeshBasicMaterial({ color: 0x0b0606 }),
    gleam: new MeshBasicMaterial({ color: 0xff3a24 }),
    socket: new MeshBasicMaterial({ color: 0x1a0203 }),
  };
}

export function buildCrawlerHead(skin) {
  const head = new Group();
  blob(head, skin.shell, 0.3, 0, 0, 0, 1.15, 0.62, 1.3);
  blob(head, skin.joint, 0.2, 0, -0.04, -0.28, 1.1, 0.6, 0.8);
  blob(head, skin.socket, 0.12, 0, -0.06, -0.42, 1.1, 0.6, 0.5);
  for (const [x, y, z, size] of [[-0.14, 0.1, -0.3, 0.035], [0.14, 0.1, -0.3, 0.035], [-0.22, 0.08, -0.2, 0.028], [0.22, 0.08, -0.2, 0.028], [-0.08, 0.15, -0.26, 0.022], [0.08, 0.15, -0.26, 0.022]]) {
    piece(head, new SphereGeometry(size, 10, 8), skin.eye, x, y, z);
    piece(head, new SphereGeometry(size * 0.35, 6, 4), skin.gleam, x * 1.04, y + size * 0.4, z - size * 0.6);
  }
  const mandibles = [-1, 1].map((side) => {
    const pivot = new Group();
    pivot.position.set(side * 0.16, -0.06, -0.34);
    head.add(pivot);
    const base = new Mesh(new CylinderGeometry(0.05, 0.035, 0.22, 8), skin.joint);
    base.rotation.x = Math.PI / 2;
    base.position.z = -0.1;
    pivot.add(base);
    const fang = new Mesh(new ConeGeometry(0.035, 0.26, 8), skin.claw);
    fang.position.set(-side * 0.08, 0, -0.27);
    fang.rotation.set(-Math.PI / 2, 0, side * 0.9);
    pivot.add(fang);
    return { side, pivot };
  });
  for (const side of [-1, 1]) {
    const feeler = new Mesh(new CylinderGeometry(0.006, 0.014, 0.7, 6), skin.joint);
    feeler.position.set(side * 0.12, 0.2, -0.45);
    feeler.rotation.set(-1.0, 0, -side * 0.5);
    head.add(feeler);
  }
  return { head, mandibles };
}

export function snapMandibles(mandibles, amount) {
  for (const { side, pivot } of mandibles) pivot.rotation.y = side * (0.15 + amount * 0.65);
}

export class Crawler {
  constructor(scene) {
    const skin = crawlerSkin();
    this.skin = skin;
    this.root = new Group();
    this.root.visible = false;
    scene.add(this.root);
    this.position = new Vector3();
    this.velocity = new Vector3();
    this.yaw = 0;
    this.hit = makeHit();
    this.second = makeHit();
    this.travel = 0;
    this.mouth = 0;
    this.trail = [];
    this.segments = [];
    for (let i = 0; i < SEGMENTS; i++) {
      const segment = new Group();
      this.root.add(segment);
      if (i === 0) {
        const { head, mandibles } = buildCrawlerHead(skin);
        segment.add(head);
        this.mandibles = mandibles;
      } else {
        const size = 0.28 * (1 - Math.max(0, i - 7) / 6.5);
        blob(segment, skin.shell, size, 0, 0, 0, 1.25, 0.55, 1.1);
        blob(segment, skin.joint, size * 0.75, 0, -0.06, 0.12, 1.2, 0.5, 0.6);
        const spine = new Mesh(new ConeGeometry(size * 0.18, size * 0.6, 6), skin.claw);
        spine.position.set(0, size * 0.52, 0.02);
        spine.rotation.x = 0.5;
        segment.add(spine);
      }
      const legs = i === 0 || i === SEGMENTS - 1 ? [] : [-1, 1].map((side) => ({
        side,
        upper: this.limb(scene, skin.joint, 0.03, 0.022),
        lower: this.limb(scene, skin.shell, 0.022, 0.008),
        knee: blob(scene, skin.joint, 0.03, 0, 0, 0),
        tip: piece(scene, new ConeGeometry(0.012, 0.08, 6), skin.claw, 0, 0, 0),
      }));
      for (const leg of legs) leg.tip.rotation.x = Math.PI;
      this.segments.push({ group: segment, legs });
    }
    this.place(new Vector3(), 0);
    this.show(false);
  }

  limb(scene, material, bottom, top) {
    const mesh = new Mesh(new CylinderGeometry(top, bottom, 1, 7).translate(0, 0.5, 0), material);
    scene.add(mesh);
    return mesh;
  }

  get parts() {
    return [this.root, ...this.segments.flatMap(({ legs }) => legs.flatMap((leg) => [leg.upper, leg.lower, leg.knee, leg.tip]))];
  }

  show(visible) {
    for (const part of this.parts) part.visible = visible;
  }

  place(point, yaw) {
    this.position.copy(point).setY(0);
    this.velocity.set(0, 0, 0);
    this.yaw = yaw;
    const behind = new Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    this.trail = [];
    for (let d = 0; d <= SEGMENTS * SPACING + 0.5; d += TRAIL_STEP) this.trail.push(this.position.clone().addScaledVector(behind, d));
    this.show(true);
    this.pose(0);
  }

  face(point, dt) {
    let turn = Math.atan2(-(point.x - this.position.x), -(point.z - this.position.z)) - this.yaw;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    this.yaw += Math.max(-TURN_RATE * dt, Math.min(TURN_RATE * dt, turn));
  }

  walk(dt, world, direction, speed) {
    let turn = 0;
    let turning = 0;
    if (direction.lengthSq() > 1e-6) {
      turn = Math.atan2(-direction.x, -direction.z) - this.yaw;
      turn = Math.atan2(Math.sin(turn), Math.cos(turn));
      const applied = Math.max(-TURN_RATE * dt, Math.min(TURN_RATE * dt, turn));
      this.yaw += applied;
      turning = Math.abs(applied) / (TURN_RATE * dt);
    }
    const lined = Math.max(0, Math.cos(turn));
    const pace = speed * Math.min(1 - (1 - TURN_SLOWEST) * turning, TURN_SLOWEST + (1 - TURN_SLOWEST) * lined * lined);
    const facing = new Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this.velocity.lerp(facing.multiplyScalar(pace), Math.min(1, dt * 8));
    const start = this.position.clone().setY(SWEEP_HEIGHT);
    const step = this.velocity.clone().multiplyScalar(dt);
    const cast = world.sweep(start, step, SWEEP_RADIUS, this.hit);
    const end = cast.position.clone();
    if (cast.hit) {
      const rest = start.add(step).sub(end);
      rest.addScaledVector(cast.normal, -rest.dot(cast.normal));
      end.copy(world.sweep(end, rest, SWEEP_RADIUS, this.second).position);
    }
    const before = this.position.clone();
    this.position.set(end.x, 0, end.z);
    const moved = Math.hypot(this.position.x - before.x, this.position.z - before.z);
    this.travel += moved;
    if (this.position.distanceTo(this.trail[0]) > TRAIL_STEP) {
      this.trail.unshift(this.position.clone());
      const needed = Math.ceil((SEGMENTS * SPACING + 0.5) / TRAIL_STEP) + 4;
      if (this.trail.length > needed * 3) this.trail.length = needed * 3;
    }
    return moved / Math.max(dt, 1e-4);
  }

  walkArms() {}

  along(distance) {
    let covered = 0;
    let previous = this.position;
    for (const point of this.trail) {
      const gap = previous.distanceTo(point);
      if (covered + gap >= distance && gap > 1e-6) {
        const t = (distance - covered) / gap;
        return [previous.clone().lerp(point, t), point.clone().sub(previous)];
      }
      covered += gap;
      previous = point;
    }
    const last = this.trail[this.trail.length - 1];
    const before = this.trail[this.trail.length - 2] ?? this.position;
    return [last.clone(), last.clone().sub(before)];
  }

  pose(mouth) {
    this.mouth += (mouth - this.mouth) * 0.3;
    snapMandibles(this.mandibles, this.mouth * (0.6 + 0.4 * Math.abs(Math.sin(this.travel * 6))));
    this.segments.forEach(({ group, legs }, index) => {
      const [point, back] = index === 0 ? [this.position.clone(), null] : this.along(index * SPACING * MONSTER_SIZE);
      const yaw = index === 0 || back.lengthSq() < 1e-8 ? this.yaw : Math.atan2(back.x, back.z);
      const sway = Math.sin(this.travel * 2.2 - index * 0.7) * 0.03;
      group.position.set(point.x, (BODY_HEIGHT + sway * 0.5) * MONSTER_SIZE, point.z);
      group.scale.setScalar(MONSTER_SIZE);
      group.rotation.set(index === 0 ? -0.1 : 0, yaw, Math.sin(this.travel * 3 - index) * 0.06);
      group.updateMatrixWorld(true);
      for (const leg of legs) {
        const phase = this.travel * PACE - index * RIPPLE + (leg.side > 0 ? Math.PI : 0);
        const reach = Math.sin(phase) * STEP_REACH;
        const lift = Math.max(0, Math.cos(phase)) * STEP_LIFT;
        const hip = group.localToWorld(new Vector3(leg.side * HIP, -0.02, 0));
        const knee = group.localToWorld(new Vector3(leg.side * KNEE_OUT, KNEE_HIGH - BODY_HEIGHT + lift * 0.6, -reach * 0.5));
        const foot = group.localToWorld(new Vector3(leg.side * FOOT_OUT, lift - BODY_HEIGHT + 0.03, -reach));
        span(leg.upper, hip, knee);
        span(leg.lower, knee, foot);
        leg.knee.position.copy(knee);
        leg.tip.position.copy(foot);
      }
    });
  }
}
