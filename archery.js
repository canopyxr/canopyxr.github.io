import * as CANNON from 'cannon-es';
import {
  Group, Mesh, CylinderGeometry, ConeGeometry, BoxGeometry, MeshLambertMaterial, Vector3, Quaternion, Matrix4,
} from 'three';

const GRAVITY = 9.8;
const LENGTH = 0.72;
const NOCK_REACH = 0.12;
const TIP = LENGTH + 0.04;
const MAX_DRAW = 0.6;
const MIN_SPEED = 8;
const MAX_SPEED = 45;
const STUCK_LIFETIME = 10;
const MAX_ARROWS = 24;
const FORWARD = new Vector3(0, 0, -1);
const Y_AXIS = new Vector3(0, 1, 0);
const HOLD_ARROW = { thumb: 0.85, index: 0.75, grip: 0.95 };

const shaft = new MeshLambertMaterial({ color: 0x9a6a3c, flatShading: true });
const head = new MeshLambertMaterial({ color: 0x5d6266, flatShading: true });
const feather = new MeshLambertMaterial({ color: 0xd23b2b, flatShading: true });

function buildArrow() {
  const group = new Group();
  const stick = new Mesh(new CylinderGeometry(0.0035, 0.0035, LENGTH, 6), shaft);
  stick.rotation.x = Math.PI / 2;
  stick.position.z = -LENGTH / 2;
  const point = new Mesh(new ConeGeometry(0.008, 0.04, 6), head);
  point.rotation.x = -Math.PI / 2;
  point.position.z = -LENGTH - 0.02;
  group.add(stick, point);
  for (let i = 0; i < 3; i++) {
    const vane = new Mesh(new BoxGeometry(0.001, 0.014, 0.06), feather);
    vane.position.set(0, 0, -0.05);
    const turn = new Group();
    turn.rotation.z = (i / 3) * Math.PI * 2;
    vane.position.y = 0.009;
    turn.add(vane);
    group.add(turn);
  }
  return group;
}

export class Archery {
  constructor(scene, box) {
    this.scene = scene;
    this.box = box;
    this.held = [null, null];
    this.flying = [];
    this.stuck = [];
    this.wasGrip = [false, false];
    this.ray = new CANNON.RaycastResult();
  }

  bowSide() {
    const bow = this.box.bow;
    return bow && bow.heldBy >= 0 ? bow.heldBy : -1;
  }

  take(side) {
    const mesh = buildArrow();
    this.scene.add(mesh);
    this.held[side] = { mesh, nocked: false, draw: 0 };
    this.wasGrip[side] = true;
    this.box.sound.mechanism(side, 'shellIn');
    this.box.haptic(side, 0.25, 20);
  }

  bowDropped(side) {
    const other = this.held[1 - side];
    if (other) other.nocked = false;
  }

  frame(side, hand) {
    const bowSide = this.bowSide();
    const arrow = bowSide >= 0 ? this.held[1 - bowSide] : null;
    if (!arrow || !arrow.nocked || bowSide !== side) return null;
    const drawHand = this.box.hands[1 - bowSide];
    if (!drawHand) return null;
    const back = drawHand.position.clone().sub(hand.position);
    const reach = back.length();
    if (reach < 0.05) return null;
    back.divideScalar(reach);
    const up = Y_AXIS.clone().applyQuaternion(hand.turn);
    up.addScaledVector(back, -up.dot(back)).normalize();
    const across = new Vector3().crossVectors(up, back);
    return { back, up, across, reach };
  }

  aim(side, hand) {
    const frame = this.frame(side, hand);
    if (!frame) return null;
    return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(frame.across, frame.up, frame.back));
  }

  update(dt, hands) {
    const bow = this.box.bow;
    const bowSide = this.bowSide();
    for (let side = 0; side < 2; side++) {
      const arrow = this.held[side];
      const hand = hands[side];
      if (!arrow) continue;
      if (!hand) {
        this.drop(side, new Vector3());
        continue;
      }
      const gripping = hand.squeeze > 0.4;
      if (bowSide === 1 - side && !arrow.nocked) {
        const nock = bow.mesh.localToWorld(bow.behavior.nock.clone());
        if (nock.distanceTo(hand.position) < NOCK_REACH) {
          arrow.nocked = true;
          this.box.sound.mechanism(side, 'magIn');
          this.box.haptic(side, 0.3, 25);
        }
      }
      if (arrow.nocked && bowSide === 1 - side) {
        const frame = this.frame(bowSide, hands[bowSide]);
        if (frame) {
          const draw = Math.min(MAX_DRAW, Math.max(0, frame.reach - 0.1));
          if (Math.floor(draw * 20) !== Math.floor(arrow.draw * 20)) this.box.haptic(side, 0.1 + draw * 0.5, 15);
          arrow.draw = draw;
          const nockPoint = hands[bowSide].position.clone().addScaledVector(frame.back, 0.08 + draw);
          bow.behavior.pull(bow.mesh.worldToLocal(nockPoint.clone()));
          arrow.mesh.position.copy(nockPoint);
          arrow.mesh.quaternion.copy(bow.mesh.quaternion);
          if (!gripping) this.loose(side, frame, nockPoint);
          continue;
        }
      }
      arrow.nocked = false;
      arrow.mesh.quaternion.copy(hand.turn);
      arrow.mesh.position.copy(hand.position).addScaledVector(FORWARD.clone().applyQuaternion(hand.turn), -0.06);
      if (!gripping) this.drop(side, this.box.throwVelocity(side));
    }
    this.fly(dt);
    this.expire(dt);
  }

  pose(side, hand) {
    return this.held[side] ? { turn: hand.turn, curl: HOLD_ARROW } : null;
  }

  loose(side, frame, nockPoint) {
    const arrow = this.held[side];
    this.held[side] = null;
    const speed = MIN_SPEED + (arrow.draw / MAX_DRAW) * (MAX_SPEED - MIN_SPEED);
    const forward = frame.back.clone().negate();
    arrow.mesh.position.copy(nockPoint);
    arrow.mesh.quaternion.setFromUnitVectors(FORWARD, forward);
    this.launch(arrow.mesh, forward.multiplyScalar(speed));
    this.box.bow.behavior.pull(this.box.bow.behavior.nock);
    this.box.sound.twang(nockPoint, arrow.draw / MAX_DRAW);
    this.box.haptic(side, 0.5, 40);
    this.box.haptic(1 - side, 0.6, 50);
  }

  shoot(origin, direction) {
    const mesh = buildArrow();
    this.scene.add(mesh);
    mesh.position.copy(origin);
    mesh.quaternion.setFromUnitVectors(FORWARD, direction);
    this.launch(mesh, direction.clone().multiplyScalar(MAX_SPEED));
    this.box.sound.twang(origin, 1);
  }

  drop(side, velocity) {
    const arrow = this.held[side];
    this.held[side] = null;
    this.launch(arrow.mesh, velocity.lengthSq() > 0.01 ? velocity : new Vector3(0, -0.5, 0));
  }

  launch(mesh, velocity) {
    this.flying.push({ mesh, velocity: velocity.clone(), age: 0 });
    while (this.flying.length + this.stuck.length > MAX_ARROWS) this.retire(this.stuck.length ? this.stuck : this.flying);
  }

  retire(list) {
    const arrow = list.shift();
    arrow.mesh.parent?.remove(arrow.mesh);
  }

  fly(dt) {
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const arrow = this.flying[i];
      arrow.age += dt;
      arrow.velocity.y -= GRAVITY * dt;
      const speed = arrow.velocity.length();
      const direction = arrow.velocity.clone().divideScalar(speed);
      const step = speed * dt;
      const from = arrow.mesh.position.clone().addScaledVector(direction, TIP);
      const hit = this.cast(from, direction, step, speed);
      arrow.mesh.quaternion.setFromUnitVectors(FORWARD, direction);
      if (!hit) {
        arrow.mesh.position.addScaledVector(direction, step);
        if (arrow.age > 6) {
          this.flying.splice(i, 1);
          this.scene.remove(arrow.mesh);
        }
        continue;
      }
      this.flying.splice(i, 1);
      arrow.mesh.position.copy(from).addScaledVector(direction, hit.distance + 0.03 - TIP);
      if (hit.parent) hit.parent.attach(arrow.mesh);
      this.stuck.push({ mesh: arrow.mesh, age: 0 });
      this.box.sound.thunk(arrow.mesh.position, Math.min(1, speed / 30));
    }
  }

  cast(from, direction, step, speed) {
    const hooks = this.box.hooks;
    let best = null;
    const target = hooks.target?.(from, direction, step);
    if (target) best = { distance: target.distance, parent: target.parent };
    const bot = hooks.pierce?.(from, direction, best ? best.distance : step, speed * 1.1);
    if (bot) best = bot;
    this.ray.reset();
    const to = from.clone().addScaledVector(direction, best ? best.distance : step);
    this.box.physics.raycastClosest(new CANNON.Vec3(from.x, from.y, from.z), new CANNON.Vec3(to.x, to.y, to.z), { collisionFilterMask: 1, skipBackfaces: true }, this.ray);
    if (this.ray.hasHit) {
      const item = this.box.itemOf(this.ray.body);
      if (item && !item.hidden) {
        item.body.wakeUp();
        item.body.velocity.vadd(new CANNON.Vec3(direction.x * 1.5, direction.y * 1.5, direction.z * 1.5), item.body.velocity);
      }
      return { distance: this.ray.distance, parent: item && item.heldBy < 0 ? item.mesh : null };
    }
    return best;
  }

  expire(dt) {
    for (let i = this.stuck.length - 1; i >= 0; i--) {
      const arrow = this.stuck[i];
      arrow.age += dt;
      if (arrow.age < STUCK_LIFETIME) continue;
      this.stuck.splice(i, 1);
      arrow.mesh.parent?.remove(arrow.mesh);
    }
  }

  clearNear(center, radius) {
    for (let i = this.stuck.length - 1; i >= 0; i--) {
      const { mesh } = this.stuck[i];
      if (mesh.parent !== this.scene || mesh.position.distanceTo(center) > radius) continue;
      this.scene.remove(mesh);
      this.stuck.splice(i, 1);
    }
  }

  clearFrom(group) {
    for (let i = this.stuck.length - 1; i >= 0; i--) {
      if (this.stuck[i].mesh.parent !== group) continue;
      group.remove(this.stuck[i].mesh);
      this.stuck.splice(i, 1);
    }
  }

  releaseAll() {
    for (let side = 0; side < 2; side++) if (this.held[side]) this.drop(side, new Vector3());
  }
}
