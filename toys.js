import * as CANNON from 'cannon-es';
import {
  Group, Mesh, SphereGeometry, BoxGeometry, CylinderGeometry, IcosahedronGeometry, TorusGeometry,
  MeshLambertMaterial, Vector3, Quaternion,
} from 'three';
import { BoxCollider } from './physics.js';
import {
  Effects, PaintBalls, HOLD_TOOL, makeRocket, makeRideRocket, makePaintGun, makeWrench, makePipe,
  makeGrenade, makeKnife, makeBow, buildKnifeBlock, makeLauncher,
} from './gadgets.js';
import { Archery } from './archery.js';

const STEP = 1 / 72;
const HAND_RADIUS = 0.05;
const WORLD_GROUP = 1;
const HAND_GROUP = 2;
const HOLD_OBJECT = { thumb: 0.75, index: 0.8, grip: 0.9 };
const Z_TURN = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2);
const Y_AXIS = new Vector3(0, 1, 0);
const UPRIGHT = new Quaternion();
const POUCH_REACH = 0.14;
const SPARE_ROCKETS = 6;
const SPARE_LIFETIME = 10;
const CHEST_REACH = 0.12;
const PIN_REACH = 0.09;
const SPARE_GRENADES = 4;

export const solid = new CANNON.Material('solid');
export const bouncy = new CANNON.Material('bouncy');

function lambert(color) {
  return new MeshLambertMaterial({ color, flatShading: true });
}

function toVec(v) {
  return new CANNON.Vec3(v.x, v.y, v.z);
}

export function ball(radius, color, seams) {
  const group = new Group();
  group.add(new Mesh(new IcosahedronGeometry(radius, 2), lambert(color)));
  if (seams) {
    for (const turn of [0, Math.PI / 2]) {
      const band = new Mesh(new TorusGeometry(radius * 1.005, radius * 0.04, 4, 24), lambert(0x1b1b1b));
      band.rotation.y = turn;
      group.add(band);
    }
  }
  return group;
}

export function brick(width, height, depth, color) {
  const group = new Group();
  group.add(new Mesh(new BoxGeometry(width, height, depth), lambert(color)));
  return group;
}

export function pin() {
  const group = new Group();
  const white = lambert(0xf4f2ec);
  const base = new Mesh(new CylinderGeometry(0.03, 0.035, 0.1, 12), white);
  base.position.y = -0.14;
  const belly = new Mesh(new SphereGeometry(0.052, 12, 10), white);
  belly.scale.y = 1.35;
  belly.position.y = -0.07;
  const neck = new Mesh(new CylinderGeometry(0.022, 0.03, 0.12, 12), white);
  neck.position.y = 0.06;
  const head = new Mesh(new SphereGeometry(0.033, 12, 10), white);
  head.position.y = 0.152;
  const band = new Mesh(new CylinderGeometry(0.0245, 0.026, 0.02, 12), lambert(0xc0283a));
  band.position.y = 0.075;
  group.add(base, belly, neck, head, band);
  return group;
}

export class ToyBox {
  constructor({ scene, world, sound, props }) {
    this.scene = scene;
    this.sound = sound;
    this.physics = new CANNON.World({ gravity: new CANNON.Vec3(0, -9.8, 0) });
    this.statics = new Map();
    this.physics.broadphase = new CANNON.SAPBroadphase(this.physics);
    this.physics.allowSleep = true;
    this.physics.solver.iterations = 12;
    this.physics.defaultContactMaterial.friction = 0.45;
    this.physics.defaultContactMaterial.restitution = 0.15;
    this.physics.addContactMaterial(new CANNON.ContactMaterial(bouncy, solid, { friction: 0.4, restitution: 0.72 }));
    this.physics.addContactMaterial(new CANNON.ContactMaterial(bouncy, bouncy, { friction: 0.4, restitution: 0.72 }));
    this.mirror(world);

    this.items = [];
    this.byBody = new Map();
    this.held = [null, null];
    this.wasGrip = [false, false];
    this.missed = [false, false];
    this.hands = [null, null];
    this.handBodies = [0, 1].map(() => this.kinematicSphere(HAND_RADIUS));
    this.bumper = this.kinematicSphere(0.2);
    this.handTrail = [new Vector3(), new Vector3()];
    this.handVelocity = [new Vector3(), new Vector3()];
    this.throwHistory = [[], []];
    this.releasedAt = [-1, -1];
    this.throwOverride = [null, null];
    this.lastTurn = [new Quaternion(), new Quaternion()];
    this.spin = [new Vector3(), new Vector3()];
    this.seenHand = [false, false];
    this.poses = [null, null];
    this.haptics = [];
    this.buttons = [];
    this.effects = new Effects(scene);
    this.paint = new PaintBalls(scene, this);
    this.archery = new Archery(scene, this);
    this.hooks = { strike: null, blast: null, paint: null, target: null, pierce: null, basket: null };
    this.thrust = new Vector3();
    this.pouchOpen = false;
    this.gearOpen = true;
    this.discarded = [];
    this.accumulator = 0;
    this.time = 0;

    this.addRim(props.hoop);
    this.populate(props);
  }

  mirror(world) {
    for (const collider of world.colliders) this.addStatic(collider);
  }

  addStatic(collider) {
    const body = new CANNON.Body({ mass: 0, material: solid });
    this.statics.set(collider, body);
    if (collider instanceof BoxCollider) {
      body.addShape(new CANNON.Box(toVec(collider.half)));
      body.quaternion.set(collider.rotation.x, collider.rotation.y, collider.rotation.z, collider.rotation.w);
    } else {
      body.addShape(new CANNON.Cylinder(collider.radius, collider.radius, collider.top - collider.bottom, 12));
    }
    body.position.copy(toVec(collider.center));
    this.physics.addBody(body);
    return body;
  }

  dropStatic(collider) {
    const body = this.statics.get(collider);
    if (!body) return;
    this.statics.delete(collider);
    this.removeStatic(body);
  }

  removeStatic(body) {
    this.physics.removeBody(body);
    for (const item of this.items) if (!item.docked && item.heldBy === -1) item.body.wakeUp();
  }

  addRim({ rim, radius }) {
    const body = new CANNON.Body({ mass: 0, material: solid });
    for (let i = 0; i < 16; i++) {
      const angle = (i / 16) * Math.PI * 2;
      body.addShape(new CANNON.Sphere(0.012), new CANNON.Vec3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius));
    }
    body.position.copy(toVec(rim));
    this.physics.addBody(body);
    this.rim = rim;
    this.rimRadius = radius;
  }

  kinematicSphere(radius) {
    const body = new CANNON.Body({
      mass: 0, type: CANNON.Body.KINEMATIC, material: solid, collisionFilterGroup: HAND_GROUP, collisionFilterMask: WORLD_GROUP,
    });
    body.addShape(new CANNON.Sphere(radius));
    body.allowSleep = false;
    body.position.set(0, -50, 0);
    this.physics.addBody(body);
    return body;
  }

  add(options) {
    const {
      name, mesh, shape, mass, position, quaternion = UPRIGHT, material = solid, hold = 'free', grip = null,
      grabRadius = 0.13, behavior = null, docked = false, respawnAfter = Infinity, offset = new Vector3(),
      tag = 'table', sound = 'knock',
    } = options;
    const body = new CANNON.Body({ mass, material, angularDamping: 0.2, linearDamping: 0.02, collisionFilterGroup: WORLD_GROUP });
    body.addShape(shape, toVec(offset));
    body.position.copy(toVec(position));
    body.quaternion.set(quaternion.x, quaternion.y, quaternion.z, quaternion.w);
    body.sleepSpeedLimit = 0.15;
    body.sleepTimeLimit = 0.6;
    if (docked) body.type = CANNON.Body.KINEMATIC;
    this.physics.addBody(body);
    this.scene.add(mesh);
    const item = {
      name, mesh, body, hold, grip, grabRadius, behavior, docked, respawnAfter, tag, sound,
      home: { position: position.clone(), quaternion: quaternion.clone(), docked },
      heldBy: -1, idle: 0, lastKnock: 0, lastStrike: 0, hidden: false, wasAbove: false,
      holdOffset: new Vector3(), holdTurn: new Quaternion(),
    };
    body.addEventListener('collide', (event) => this.knock(item, event));
    this.items.push(item);
    this.byBody.set(body, item);
    if (!docked) body.sleep();
    this.sync(item);
    return item;
  }

  itemOf(body) {
    return this.byBody.get(body) || null;
  }

  knock(item, event) {
    const speed = Math.abs(event.contact.getImpactVelocityAlongNormal());
    item.behavior?.collide?.(item, speed, event);
    if (speed < 1.2 || this.time - item.lastKnock < 0.08 || item.hidden) return;
    item.lastKnock = this.time;
    this.sound.toyHit(item.sound, item.mesh.position, Math.min(1, speed / 6));
  }

  populate(props) {
    const { table, barrel, lane, hoop } = props;
    const top = table.center.y;
    const at = (dx, dy, dz) => new Vector3(table.center.x + dx, top + dy, table.center.z + dz);

    [[0xd23b2b, -0.5, 0.25], [0xf2c230, -0.65, 0.08], [0x2f6fd0, -0.42, 0.06]].forEach(([color, dx, dz]) => {
      this.add({ name: 'ball', mesh: ball(0.07, color), shape: new CANNON.Sphere(0.07), mass: 0.3, material: bouncy, position: at(dx, 0.07, dz), sound: 'ball' });
    });
    [[0x39b35a, -0.95, -0.28, 0], [0xe2762a, -0.84, -0.28, 0], [0x8a4fd6, -0.895, -0.17, 0], [0x1fb5b5, -0.895, -0.245, 0.1]].forEach(([color, dx, dz, lift]) => {
      this.add({ name: 'cube', mesh: brick(0.1, 0.1, 0.1, color), shape: new CANNON.Box(new CANNON.Vec3(0.05, 0.05, 0.05)), mass: 0.4, position: at(dx, 0.05 + lift, dz) });
    });
    for (let layer = 0; layer < 6; layer++) {
      for (let slot = -1; slot <= 1; slot++) {
        const across = layer % 2 === 1;
        const turn = across ? new Quaternion().setFromAxisAngle(Y_AXIS, Math.PI / 2) : UPRIGHT;
        const position = at(-0.92 + (across ? 0 : slot * 0.082), 0.025 + layer * 0.05, 0.22 + (across ? slot * 0.082 : 0));
        this.add({
          name: 'block', mesh: brick(0.078, 0.048, 0.236, (layer + slot) % 2 ? 0xc99a5b : 0xb9874a), shape: new CANNON.Box(new CANNON.Vec3(0.04, 0.025, 0.12)),
          mass: 0.15, position, quaternion: turn, grabRadius: 0.09,
        });
      }
    }

    this.add({ ...makeRocket(this), position: at(-0.12, 0.033, 0.3), quaternion: Z_TURN });
    this.add({ ...makeRideRocket(this), position: at(0.5, 0.045, -0.15), quaternion: Z_TURN });
    const knifeBlock = buildKnifeBlock();
    knifeBlock.position.copy(props.knives);
    this.scene.add(knifeBlock);
    const blockBody = new CANNON.Body({ mass: 0, material: solid });
    blockBody.addShape(new CANNON.Box(new CANNON.Vec3(0.08, 0.046, 0.05)));
    blockBody.position.set(props.knives.x, props.knives.y + 0.046, props.knives.z);
    this.physics.addBody(blockBody);
    const bladeDown = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
    for (const dx of [-0.054, -0.018, 0.018, 0.054]) {
      this.add({ ...makeKnife(this), position: props.knives.clone().add(new Vector3(dx, 0.185, 0)), quaternion: bladeDown, docked: true });
    }
    this.bow = this.add({ ...makeBow(this), position: props.bowStand.clone(), docked: true });
    this.add({ ...makeLauncher(this), position: props.launcher.clone(), quaternion: new Quaternion().setFromAxisAngle(Y_AXIS, Math.PI / 2).multiply(Z_TURN), docked: true });
    const lying = new Quaternion().setFromAxisAngle(Y_AXIS, 0.4).multiply(Z_TURN);
    this.add({ ...makePaintGun(this), position: at(0.28, 0.022, 0.2), quaternion: lying });

    const wrench = makeWrench();
    this.add({
      ...wrench, position: barrel.clone().add(new Vector3(-0.06, wrench.standHeight, 0.03)),
      quaternion: new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI + 0.1), docked: true,
    });
    const pipe = makePipe();
    this.add({
      ...pipe, position: barrel.clone().add(new Vector3(0.06, pipe.standHeight, -0.03)),
      quaternion: new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI - 0.08), docked: true,
    });

    lane.pins.forEach((spot) => this.add({
      name: 'pin', mesh: pin(), shape: new CANNON.Cylinder(0.032, 0.045, 0.38, 10), mass: 1.4,
      position: spot.clone().add(new Vector3(0, 0.19, 0)), tag: 'lane', sound: 'pin', grabRadius: 0.12,
    }));
    this.add({
      name: 'bowling ball', mesh: ball(0.11, 0x2b2f52), shape: new CANNON.Sphere(0.11), mass: 6,
      position: lane.ball.clone().add(new Vector3(0, 0.11, 0)), tag: 'lane', sound: 'heavy', grabRadius: 0.16,
    });
    hoop.balls.forEach((spot) => this.add({
      name: 'basketball', mesh: ball(0.11, 0xe2762a, true), shape: new CANNON.Sphere(0.11), mass: 0.6, material: bouncy,
      position: spot.clone(), tag: 'hoop', sound: 'ball', grabRadius: 0.16, respawnAfter: 30,
    }));

    this.addButton(at(1.05, 0, 0.3), () => this.reset('table'));
    this.addButton(lane.button.clone(), () => this.reset('lane'));
  }

  addButton(position, action) {
    const base = new Mesh(new CylinderGeometry(0.07, 0.075, 0.03, 16), lambert(0x2c3034));
    base.position.copy(position).add(new Vector3(0, 0.015, 0));
    const cap = new Mesh(new CylinderGeometry(0.05, 0.05, 0.025, 16), lambert(0xd23b2b));
    cap.position.copy(position).add(new Vector3(0, 0.0425, 0));
    this.scene.add(base, cap);
    this.buttons.push({ position: position.clone().add(new Vector3(0, 0.055, 0)), cap, rest: cap.position.y, action, pressed: false });
  }

  reset(tag) {
    for (const item of this.items) {
      if (item.tag !== tag || item.heldBy >= 0) continue;
      this.home(item);
    }
    this.sound.beep();
  }

  home(item) {
    const { body } = item;
    if (item.embedded) {
      this.scene.attach(item.mesh);
      item.embedded = false;
    }
    item.carrier = null;
    item.claimedBy = null;
    item.owner = null;
    if (item.heldBy === -2) item.heldBy = -1;
    body.type = item.home.docked ? CANNON.Body.KINEMATIC : CANNON.Body.DYNAMIC;
    body.collisionResponse = true;
    item.docked = item.home.docked;
    body.position.copy(toVec(item.home.position));
    const q = item.home.quaternion;
    body.quaternion.set(q.x, q.y, q.z, q.w);
    body.velocity.setZero();
    body.angularVelocity.setZero();
    if (item.docked) body.wakeUp();
    else body.sleep();
    item.idle = 0;
    item.hidden = false;
    item.mesh.visible = true;
    item.behavior?.reset?.(item);
    this.effects.clearFrom(item.mesh);
    this.sync(item);
  }

  hide(item) {
    const { body } = item;
    item.hidden = true;
    item.mesh.visible = false;
    body.type = CANNON.Body.KINEMATIC;
    body.collisionResponse = false;
    body.velocity.setZero();
    body.angularVelocity.setZero();
    body.position.set(item.home.position.x, -40, item.home.position.z);
  }

  sync(item) {
    const { body, mesh } = item;
    mesh.position.set(body.position.x, body.position.y, body.position.z);
    mesh.quaternion.set(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w);
  }

  haptic(side, intensity, ms) {
    this.haptics.push({ side, intensity, ms });
  }

  heldItem(side) {
    return this.held[side];
  }

  release(side, launch = true) {
    const item = this.held[side];
    if (!item) return;
    this.held[side] = null;
    this.releasedAt[side] = this.time;
    item.heldBy = -1;
    item.docked = false;
    const { body } = item;
    body.type = CANNON.Body.DYNAMIC;
    if (this.throwOverride[side]) {
      body.velocity.copy(toVec(this.throwOverride[side]));
      body.angularVelocity.setZero();
      this.throwOverride[side] = null;
    } else if (launch) {
      const lever = item.mesh.position.clone().sub(this.handTrail[side]);
      const velocity = this.throwVelocity(side).multiplyScalar(1.1).add(new Vector3().crossVectors(this.spin[side], lever));
      body.velocity.copy(toVec(velocity));
      body.angularVelocity.copy(toVec(this.spin[side]));
    } else {
      body.velocity.setZero();
    }
    body.wakeUp();
    item.behavior?.release?.(item, side);
  }

  throwVelocity(side) {
    const history = this.throwHistory[side];
    if (!history.length) return new Vector3();
    const total = new Vector3();
    for (const velocity of history) total.add(velocity);
    const average = total.divideScalar(history.length);
    return average.length() > 12 ? average.setLength(12) : average;
  }

  releaseEmbedded(group) {
    for (const item of this.items) if (item.embedded && item.mesh.parent === group) this.home(item);
  }

  releaseAll() {
    this.archery.releaseAll();
    for (let side = 0; side < 2; side++) {
      this.release(side, false);
      this.wasGrip[side] = false;
    }
  }

  busy(side) {
    return Boolean(this.held[side] || this.archery.held[side]);
  }

  spare(name, limit, make, side, hand) {
    const spares = this.items.filter((item) => item.temporary && item.name === name && item.heldBy === -1 && !item.hidden && ['idle', 'safe'].includes(item.behavior.state));
    if (spares.length >= limit) this.discard(spares[0]);
    const item = this.add({ ...make(this), position: hand.position.clone(), quaternion: hand.turn, tag: 'spare' });
    item.temporary = true;
    item.body.wakeUp();
    this.take(item, side);
    return item;
  }

  giveRide(side, hand, ignite) {
    if (this.busy(side)) return null;
    const item = this.spare('purple rocket', 1, makeRideRocket, side, hand);
    if (ignite) item.behavior.ignite(item);
    this.sound.mechanism(side, 'magOut');
    return item;
  }

  drawRocket(side, hand) {
    this.spare('rocket', SPARE_ROCKETS, makeRocket, side, hand);
    this.sound.mechanism(side, 'magOut');
  }

  discard(item) {
    if (item.heldBy >= 0) this.release(item.heldBy, false);
    item.behavior?.reset?.(item);
    this.physics.removeBody(item.body);
    this.scene.remove(item.mesh);
    this.effects.clearFrom(item.mesh);
    if (this.bow === item) return;
    item.mesh.parent?.remove(item.mesh);
    item.mesh.traverse((part) => part.geometry?.dispose());
    this.items.splice(this.items.indexOf(item), 1);
    this.byBody.delete(item.body);
  }

  grab(side, hand) {
    const other = this.held[1 - side];
    if (other?.name === 'grenade' && other.behavior.state === 'safe' && hand.position.distanceTo(other.behavior.ringPoint(other)) < PIN_REACH) {
      other.behavior.pull(other, side);
      return true;
    }
    const bowSide = this.archery.bowSide();
    const pouch = hand.pouches?.[side];
    if (bowSide === 1 - side && pouch && hand.position.distanceTo(pouch) < POUCH_REACH) {
      this.archery.take(side);
      return true;
    }
    const rockets = hand.pouches?.[0];
    if (this.gearOpen && this.pouchOpen && bowSide !== 1 && rockets && hand.position.distanceTo(rockets) < POUCH_REACH) {
      this.drawRocket(side, hand);
      return true;
    }
    if (this.gearOpen && hand.chest && hand.position.distanceTo(hand.chest) < CHEST_REACH) {
      this.spare('grenade', SPARE_GRENADES, makeGrenade, side, hand);
      this.sound.mechanism(side, 'magOut');
      return true;
    }
    let best = null;
    let bestDistance = Infinity;
    for (const item of this.items) {
      if (item.heldBy !== -1 || item.hidden || item.embedded) continue;
      const distance = hand.position.distanceTo(item.mesh.position);
      if (distance < item.grabRadius && distance < bestDistance) {
        best = item;
        bestDistance = distance;
      }
    }
    if (!best) return false;
    this.take(best, side, hand);
    return true;
  }

  take(best, side, hand = this.hands[side]) {
    if (best.hold === 'free') {
      const inverse = hand.turn.clone().invert();
      best.holdTurn.copy(inverse).multiply(best.mesh.quaternion);
      best.holdOffset.copy(best.mesh.position).sub(hand.position).applyQuaternion(inverse);
    } else {
      best.holdTurn.copy(best.grip.turn);
      best.holdOffset.copy(best.grip.offset);
      if (side === 0) best.holdOffset.x *= -1;
    }
    best.heldBy = side;
    best.docked = false;
    best.body.type = CANNON.Body.KINEMATIC;
    best.body.wakeUp();
    this.held[side] = best;
    best.behavior?.grab?.(best, side);
    this.haptic(side, 0.3, 25);
  }

  trackHand(side, hand, dt) {
    if (this.seenHand[side]) {
      this.handVelocity[side].copy(hand.position).sub(this.handTrail[side]).divideScalar(Math.max(dt, 1e-3));
      const history = this.throwHistory[side];
      history.push(this.handVelocity[side].clone());
      if (history.length > 4) history.shift();
      const delta = hand.turn.clone().multiply(this.lastTurn[side].clone().invert());
      if (delta.w < 0) delta.set(-delta.x, -delta.y, -delta.z, -delta.w);
      const angle = 2 * Math.acos(Math.min(1, delta.w));
      const axis = new Vector3(delta.x, delta.y, delta.z);
      if (axis.lengthSq() > 1e-10) this.spin[side].copy(axis.normalize()).multiplyScalar(angle / Math.max(dt, 1e-3));
      else this.spin[side].set(0, 0, 0);
    }
    this.handTrail[side].copy(hand.position);
    this.lastTurn[side].copy(hand.turn);
    this.seenHand[side] = true;
  }

  update(dt, hands, free, body) {
    this.time += dt;
    this.haptics.length = 0;
    this.thrust.set(0, 0, 0);
    this.hands = hands;
    for (let side = 0; side < 2; side++) {
      const hand = hands[side];
      this.poses[side] = null;
      this.missed[side] = false;
      const handBody = this.handBodies[side];
      if (!hand) {
        if (this.held[side]) this.release(side, false);
        this.wasGrip[side] = false;
        this.seenHand[side] = false;
        this.throwHistory[side].length = 0;
        handBody.position.set(side, -50, 0);
        continue;
      }
      this.trackHand(side, hand, dt);
      const gripping = this.wasGrip[side] ? hand.squeeze > 0.4 : hand.squeeze > 0.6;
      if (gripping && !this.wasGrip[side] && free[side] && !this.busy(side)) this.missed[side] = !this.grab(side, hand);
      if (!gripping && this.wasGrip[side] && this.held[side]) this.release(side);
      this.wasGrip[side] = gripping;

      const pushing = !this.busy(side) && free[side] && hand.squeeze < 0.3 && this.handVelocity[side].length() > 1.2 && this.time - this.releasedAt[side] > 0.4;
      if (pushing) {
        handBody.position.copy(toVec(hand.position));
        handBody.velocity.copy(toVec(this.handVelocity[side]));
      } else {
        handBody.position.set(side, -50, 0);
        handBody.velocity.setZero();
      }
    }

    if (body) {
      this.bumper.position.set(body.x, body.y - 0.45, body.z);
      this.bumper.velocity.setZero();
    }

    const position = new Vector3();
    const quaternion = new Quaternion();
    for (let side = 0; side < 2; side++) {
      const item = this.held[side];
      if (!item) continue;
      const hand = hands[side];
      const custom = item.behavior?.orient?.(item, hand, side);
      if (custom) quaternion.copy(custom);
      else quaternion.copy(hand.turn).multiply(item.holdTurn);
      position.copy(item.holdOffset).applyQuaternion(hand.turn).add(hand.position);
      const held = item.body;
      held.velocity.set((position.x - held.position.x) / dt, (position.y - held.position.y) / dt, (position.z - held.position.z) / dt);
      held.position.copy(toVec(position));
      held.quaternion.set(quaternion.x, quaternion.y, quaternion.z, quaternion.w);
      item.target = { position: held.position.clone(), quaternion: held.quaternion.clone() };
      this.sync(item);
      const pose = item.behavior?.whileHeld?.(item, hand, side, dt);
      this.poses[side] = pose || { turn: hand.palm, curl: item.hold === 'free' ? HOLD_OBJECT : HOLD_TOOL };
    }

    this.archery.update(dt, hands);
    for (let side = 0; side < 2; side++) {
      if (hands[side] && this.archery.held[side]) this.poses[side] = this.archery.pose(side, hands[side]);
    }
    this.carryRockets();
    for (const item of this.items) item.behavior?.update?.(item, dt);

    this.accumulator += dt;
    let steps = 0;
    while (this.accumulator >= STEP && steps < 3) {
      this.physics.step(STEP);
      this.accumulator -= STEP;
      steps += 1;
    }
    if (steps === 3) this.accumulator = 0;

    for (const item of this.held) {
      if (!item) continue;
      item.body.position.copy(item.target.position);
      item.body.quaternion.copy(item.target.quaternion);
    }
    for (const item of this.items) {
      if (item.embedded) continue;
      this.sync(item);
      if (item.heldBy !== -1 || item.hidden) continue;
      if (item.temporary) {
        item.idle = ['idle', 'safe'].includes(item.behavior.state) ? item.idle + dt : 0;
        if (item.idle > SPARE_LIFETIME || item.body.position.y < -10) this.discarded.push(item);
        continue;
      }
      if (item.body.position.y < -10) this.home(item);
      if (item.respawnAfter < Infinity) {
        const away = item.mesh.position.distanceTo(item.home.position) > 0.3;
        item.idle = away && item.body.sleepState === CANNON.Body.SLEEPING ? item.idle + dt : 0;
        if (item.idle > item.respawnAfter) this.home(item);
      }
      const speed = item.body.velocity.length();
      if (speed > 3.5 && this.hooks.strike && this.time - item.lastStrike > 0.3) {
        const struck = this.hooks.strike(item, speed);
        if (struck) {
          item.lastStrike = this.time;
          if (item.behavior?.struck) item.behavior.struck(item, struck);
          else item.body.velocity.scale(-0.3, item.body.velocity);
        }
      }
    }

    for (const item of this.discarded) this.discard(item);
    this.discarded.length = 0;
    this.checkBasket();
    this.pressButtons(hands);
    this.paint.update(dt);
    this.effects.update(dt);
    return this.poses;
  }

  checkBasket() {
    for (const item of this.items) {
      if (item.name !== 'basketball') continue;
      const { position, velocity } = item.body;
      const above = position.y > this.rim.y;
      const inside = Math.hypot(position.x - this.rim.x, position.z - this.rim.z) < this.rimRadius;
      if (item.wasAbove && !above && velocity.y < 0 && inside) {
        this.sound.basket(this.rim);
        this.hooks.basket?.();
      }
      item.wasAbove = above && inside;
    }
  }

  pressButtons(hands) {
    for (const button of this.buttons) {
      let touching = false;
      for (const hand of hands) {
        if (!hand) continue;
        const dy = hand.position.y - button.position.y;
        if (Math.hypot(hand.position.x - button.position.x, hand.position.z - button.position.z) < 0.08 && dy < 0.06 && dy > -0.05) touching = true;
      }
      if (touching && !button.pressed) button.action();
      button.pressed = touching;
      button.cap.position.y = button.rest - (touching ? 0.012 : 0);
    }
  }

  blast(center, radius, power, owner = null, damage = 1) {
    this.shove(center, radius, power);
    this.hooks.blast?.(center, radius, owner, damage);
  }

  shove(center, radius, power) {
    for (const item of this.items) {
      if (item.heldBy !== -1 || item.hidden || item.embedded) continue;
      const offset = item.mesh.position.clone().sub(center);
      const distance = offset.length();
      if (distance > radius) continue;
      const push = offset.normalize().multiplyScalar(power * (1 - distance / radius));
      push.y += power * 0.4 * (1 - distance / radius);
      item.body.type = CANNON.Body.DYNAMIC;
      item.docked = false;
      item.body.wakeUp();
      item.body.velocity.vadd(toVec(push), item.body.velocity);
    }
  }

  launchRocket(position, direction, speed, owner = null, boost = 2.5, size = 1, radius = null, damage = 1) {
    const turn = new Quaternion().setFromUnitVectors(Y_AXIS, direction);
    const item = this.add({ ...makeRocket(this), position, quaternion: turn, tag: 'spare' });
    item.temporary = true;
    item.mesh.scale.setScalar(size);
    item.blastRadius = radius;
    item.blastDamage = damage;
    item.boost = boost;
    item.owner = owner;
    item.body.wakeUp();
    item.body.velocity.set(direction.x * speed, direction.y * speed, direction.z * speed);
    item.behavior.launch(item);
    return item;
  }

  throwGrenade(position, velocity, owner = null) {
    const item = this.add({ ...makeGrenade(this), position, tag: 'spare' });
    item.temporary = true;
    item.owner = owner;
    item.behavior.state = 'armed';
    item.behavior.release(item, 1);
    item.body.wakeUp();
    item.body.velocity.copy(toVec(velocity));
    return item;
  }

  punchToy(item, velocity) {
    const { body } = item;
    body.type = CANNON.Body.DYNAMIC;
    item.docked = false;
    body.wakeUp();
    body.velocity.copy(toVec(velocity));
    item.behavior?.release?.(item, 1);
  }

  nearestLoose(origin, direction, reach, spread) {
    let best = null;
    let bestScore = Infinity;
    for (const item of this.items) {
      if (item.heldBy !== -1 || item.hidden || item.embedded) continue;
      const offset = item.mesh.position.clone().sub(origin);
      const along = offset.dot(direction);
      if (along < 0 || along > reach) continue;
      const aside = offset.addScaledVector(direction, -along).length();
      if (aside > spread + along * 0.12) continue;
      const score = along + aside * 3;
      if (score < bestScore) {
        best = item;
        bestScore = score;
      }
    }
    return best;
  }

  freeRocket(near, reach) {
    let best = null;
    let bestDistance = reach;
    for (const item of this.items) {
      if (item.name !== 'rocket' || item.heldBy !== -1 || item.hidden || item.claimedBy || item.behavior.state !== 'idle') continue;
      const distance = item.mesh.position.distanceTo(near);
      if (distance < bestDistance && item.mesh.position.y < 1.4) {
        best = item;
        bestDistance = distance;
      }
    }
    return best;
  }

  botTake(item, bot) {
    item.heldBy = -2;
    item.carrier = bot;
    item.claimedBy = null;
    item.body.type = CANNON.Body.KINEMATIC;
    item.body.collisionResponse = false;
    item.body.velocity.setZero();
    item.body.angularVelocity.setZero();
  }

  botLaunch(item, origin, direction, bot) {
    this.botDrop(item);
    const turn = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), direction);
    item.body.position.set(origin.x, origin.y, origin.z);
    item.body.quaternion.set(turn.x, turn.y, turn.z, turn.w);
    item.body.velocity.set(direction.x * 14, direction.y * 14, direction.z * 14);
    item.owner = bot;
    item.behavior.launch(item);
  }

  botDrop(item) {
    item.heldBy = -1;
    item.carrier = null;
    item.body.type = CANNON.Body.DYNAMIC;
    item.body.collisionResponse = true;
    item.body.wakeUp();
  }

  carryRockets() {
    for (const item of this.items) {
      if (!item.carrier) continue;
      const { position, quaternion } = item.carrier.rocketGrip();
      item.body.position.set(position.x, position.y, position.z);
      item.body.quaternion.set(quaternion.x, quaternion.y, quaternion.z, quaternion.w);
    }
  }
}
