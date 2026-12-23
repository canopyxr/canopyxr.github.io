import { Vector3 } from 'three';
import { makeHit } from './physics.js';

const UP = new Vector3(0, 1, 0);

const RIDE_TOP_SPEED = 12;

const FAST_FROM = 3;

export const settings = {
  gravity: 9.8,
  handRadius: 0.05,
  headRadius: 0.15,
  bodyRadius: 0.2,
  bodyDrop: 0.4,
  maxArmLength: 1.5,
  unstickDistance: 1,
  slideFactor: 0.03,
  velocityLimit: 0.3,
  jumpMultiplier: 1.1,
  liftShare: 1,
  fastLift: 1,
  maxJumpSpeed: 6.5,
  historySize: 3,
  iceSlide: 0.85,
  bounceSpeed: 8.5,
  springPush: 7,
  springLift: 4.5,
  buoyancy: 1.06,
  waterDrag: 2.2,
  swimPush: 3.4,
};

export class Locomotion {
  constructor(world) {
    this.world = world;
    this.rig = new Vector3();
    this.yaw = 0;
    this.velocity = new Vector3();
    this.thrust = new Vector3();
    this.history = [];
    this.lastRig = new Vector3();
    this.lastHead = new Vector3();
    this.hands = [new Vector3(), new Vector3()];
    this.touching = [false, false];
    this.landed = [false, false];
    this.surfaces = ['grass', 'grass'];
    this.normals = [new Vector3(), new Vector3()];
    this.hit = makeHit();
    this.second = makeHit();
    this.head = new Vector3();
    this.current = new Vector3();
    this.travel = new Vector3();
    this.shift = [new Vector3(), new Vector3()];
    this.movement = new Vector3();
    this.body = new Vector3();
    this.slideBody = false;
    this.average = new Vector3();
    this.anchors = [null, null];
    this.water = null;
    this.inWater = false;
    this.headUnderwater = false;
    this.splashed = 0;
    this.paddles = [0, 0];
    this.bounced = null;
    this.previousLocal = [new Vector3(), new Vector3()];
    this.hadLocal = [false, false];
  }

  toWorld(localPosition, target) {
    return target.copy(localPosition).applyAxisAngle(UP, this.yaw).add(this.rig);
  }

  reach(handLocal, target) {
    this.toWorld(handLocal, target);
    const distance = target.distanceTo(this.head);
    if (distance > settings.maxArmLength) {
      target.sub(this.head).multiplyScalar(settings.maxArmLength / distance).add(this.head);
    }
    return target;
  }

  reset(spawn, yaw, headLocal, handsLocal) {
    this.yaw = yaw;
    this.rig.copy(spawn);
    this.velocity.set(0, 0, 0);
    this.history.length = 0;
    this.toWorld(headLocal, this.head);
    this.lastHead.copy(this.head);
    this.lastRig.copy(this.rig);
    for (let i = 0; i < 2; i++) {
      if (handsLocal[i]) this.reach(handsLocal[i], this.hands[i]);
      else this.hands[i].copy(this.head);
      this.touching[i] = false;
    }
  }

  turn(angle, headLocal, handsLocal) {
    this.toWorld(headLocal, this.head);
    this.yaw += angle;
    const turned = this.current.copy(headLocal).applyAxisAngle(UP, this.yaw);
    this.rig.copy(this.head).sub(turned);
    this.velocity.applyAxisAngle(UP, angle);
    for (const entry of this.history) entry.applyAxisAngle(UP, angle);
    this.lastRig.copy(this.rig);
    for (let i = 0; i < 2; i++) {
      if (handsLocal[i]) this.reach(handsLocal[i], this.hands[i]);
      this.touching[i] = false;
    }
  }

  slideCast(start, move, slip, target) {
    const world = this.world;
    const first = world.sweep(start, move, settings.handRadius, this.hit, true);
    if (!first.hit) return false;
    const remaining = this.travel.copy(start).add(move).sub(first.position);
    const grip = first.surface === 'ice' ? settings.iceSlide : slip;
    remaining.addScaledVector(first.normal, -remaining.dot(first.normal)).multiplyScalar(grip);
    const contact = target.copy(first.position);
    world.sweep(contact, remaining, settings.handRadius, this.second, true);
    target.copy(this.second.position);
    return true;
  }

  limitBody(head, movement) {
    const world = this.world;
    const headCast = world.sweep(head, movement, settings.headRadius, this.hit);
    const allowed = this.current.copy(headCast.position).sub(head);
    this.body.copy(head);
    this.body.y -= settings.bodyDrop;
    const bodyCast = world.sweep(this.body, allowed, settings.bodyRadius, this.second);
    movement.copy(bodyCast.position).sub(this.body);
    if (this.slideBody && bodyCast.hit) {
      const rest = allowed.clone().sub(movement);
      rest.addScaledVector(bodyCast.normal, -rest.dot(bodyCast.normal));
      const start = bodyCast.position.clone();
      const surface = bodyCast.surface;
      const normal = bodyCast.normal.clone();
      const slid = world.sweep(start, rest, settings.bodyRadius, this.second);
      movement.copy(slid.position).sub(this.body);
      if (!slid.hit) {
        this.second.hit = true;
        this.second.normal.copy(normal);
        this.second.surface = surface;
      }
    }
    return headCast.hit || bodyCast.hit;
  }

  swim(dt, headLocal, handsLocal) {
    this.toWorld(headLocal, this.head);
    this.body.copy(this.head);
    this.body.y -= settings.bodyDrop;
    const wasInWater = this.inWater;
    this.inWater = Boolean(this.water?.containsPoint(this.body));
    this.headUnderwater = Boolean(this.water?.containsPoint(this.head));
    this.splashed = this.inWater && !wasInWater ? Math.min(1, Math.abs(this.velocity.y) / 4 + 0.3) : 0;
    for (let i = 0; i < 2; i++) {
      this.paddles[i] = 0;
      const local = handsLocal[i];
      if (!local) {
        this.hadLocal[i] = false;
        continue;
      }
      if (this.inWater && this.hadLocal[i] && !this.touching[i]) {
        const stroke = local.clone().sub(this.previousLocal[i]).applyAxisAngle(UP, this.yaw);
        const handWorld = this.toWorld(local, new Vector3());
        if (this.water.containsPoint(handWorld)) {
          this.velocity.addScaledVector(stroke, -settings.swimPush);
          this.paddles[i] = stroke.length() / Math.max(dt, 1e-3);
        }
      }
      this.previousLocal[i].copy(local);
      this.hadLocal[i] = true;
    }
    if (this.inWater) {
      const lift = this.headUnderwater ? settings.buoyancy : 0.9;
      this.velocity.y += settings.gravity * lift * dt;
      this.velocity.multiplyScalar(Math.exp(-settings.waterDrag * dt));
    }
  }

  update(dt, headLocal, handsLocal) {
    const { gravity } = settings;
    this.bounced = null;

    this.velocity.y -= gravity * dt;
    if (this.thrust.lengthSq() > 0) {
      this.velocity.addScaledVector(this.thrust, dt);
      this.velocity.y += gravity * 0.6 * dt;
      if (this.velocity.length() > RIDE_TOP_SPEED) this.velocity.setLength(RIDE_TOP_SPEED);
    }
    this.swim(dt, headLocal, handsLocal);
    this.toWorld(headLocal, this.head);
    this.movement.copy(this.velocity).multiplyScalar(dt);
    if (this.limitBody(this.head, this.movement)) {
      for (const cast of [this.hit, this.second]) {
        if (!cast.hit) continue;
        const into = this.velocity.dot(cast.normal);
        if (into < 0) this.velocity.addScaledVector(cast.normal, -into);
        if (cast.surface === 'bounce' && cast.normal.y > 0.5) {
          this.velocity.y = settings.bounceSpeed;
          this.bounced = cast.position.clone();
        } else if (cast.surface === 'spring') {
          this.spring(cast.normal, cast.position);
        } else if (cast.normal.y > 0.5 && cast.surface !== 'ice') {
          const keep = Math.max(0, 1 - 6 * dt);
          this.velocity.x *= keep;
          this.velocity.z *= keep;
        }
      }
    }
    this.rig.add(this.movement);
    this.toWorld(headLocal, this.head);

    const colliding = [false, false];
    for (let i = 0; i < 2; i++) {
      this.shift[i].set(0, 0, 0);
      if (!handsLocal[i]) continue;
      this.reach(handsLocal[i], this.current);
      const current = this.current.clone();
      if (this.anchors[i]) {
        this.shift[i].copy(this.anchors[i]).sub(current);
        this.velocity.set(0, 0, 0);
        this.surfaces[i] = 'wood';
        colliding[i] = true;
        continue;
      }
      const move = current.clone().sub(this.hands[i]);
      move.y -= 2 * gravity * dt * dt;
      const landing = new Vector3();
      if (this.slideCast(this.hands[i], move, settings.slideFactor, landing)) {
        this.surfaces[i] = this.hit.surface;
        this.normals[i].copy(this.hit.normal);
        if (this.touching[i]) this.shift[i].copy(this.hands[i]).sub(current);
        else this.shift[i].copy(landing).sub(current);
        if (this.surfaces[i] === 'ice') {
          this.shift[i].x *= 1 - settings.iceSlide;
          this.shift[i].z *= 1 - settings.iceSlide;
        }
        this.velocity.set(0, 0, 0);
        colliding[i] = true;
      }
    }

    const both = (colliding[0] || this.touching[0]) && (colliding[1] || this.touching[1]);
    this.movement.copy(this.shift[0]).add(this.shift[1]);
    if (both) this.movement.multiplyScalar(0.5);
    if (this.movement.lengthSq() > 0) {
      this.limitBody(this.head, this.movement);
      this.rig.add(this.movement);
    }
    this.toWorld(headLocal, this.lastHead);
    this.head.copy(this.lastHead);

    for (let i = 0; i < 2; i++) {
      if (!handsLocal[i]) {
        colliding[i] = false;
        continue;
      }
      if (this.anchors[i]) {
        this.hands[i].copy(this.anchors[i]);
        colliding[i] = true;
        continue;
      }
      const current = this.reach(handsLocal[i], new Vector3());
      const move = current.clone().sub(this.hands[i]);
      const landing = new Vector3();
      if (this.slideCast(this.hands[i], move, both ? 0 : settings.slideFactor, landing)) {
        this.surfaces[i] = this.hit.surface;
        this.normals[i].copy(this.hit.normal);
        this.hands[i].copy(landing);
        colliding[i] = true;
      } else {
        this.hands[i].copy(current);
      }
    }

    this.storeVelocity(dt);

    if (colliding[0] || colliding[1]) {
      const speed = this.average.length();
      if (speed > settings.velocityLimit) {
        this.velocity.copy(this.average).multiplyScalar(settings.jumpMultiplier);
        const ground = Math.hypot(this.velocity.x, this.velocity.z);
        const fast = Math.min(1, Math.max(0, (ground - FAST_FROM) / (settings.maxJumpSpeed - FAST_FROM)));
        const share = settings.liftShare * (1 + (settings.fastLift - 1) * fast);
        if (this.velocity.y > 0 && share < 1) {
          const push = this.velocity.length();
          this.velocity.y *= share;
          this.velocity.setLength(push);
        }
        if (this.velocity.length() > settings.maxJumpSpeed) this.velocity.setLength(settings.maxJumpSpeed);
      }
    }

    for (let i = 0; i < 2; i++) {
      if (!colliding[i] || this.anchors[i]) continue;
      if (this.surfaces[i] === 'bounce' && !this.touching[i]) {
        this.velocity.y = Math.max(this.velocity.y, settings.bounceSpeed);
        this.bounced = this.hands[i].clone();
        colliding[i] = false;
        continue;
      }
      if (this.surfaces[i] === 'spring' && !this.touching[i]) {
        this.spring(this.normals[i], this.hands[i]);
        colliding[i] = false;
        continue;
      }
      const current = this.reach(handsLocal[i], new Vector3());
      if (current.distanceTo(this.hands[i]) > settings.unstickDistance) {
        this.hands[i].copy(current);
        colliding[i] = false;
      }
    }

    this.landed[0] = colliding[0] && !this.touching[0];
    this.landed[1] = colliding[1] && !this.touching[1];
    this.touching[0] = colliding[0];
    this.touching[1] = colliding[1];
  }

  spring(normal, point) {
    const into = this.velocity.dot(normal);
    if (into > settings.springPush * 0.5) return;
    if (into < 0) this.velocity.addScaledVector(normal, -into);
    this.velocity.addScaledVector(normal, settings.springPush);
    this.velocity.y = Math.max(this.velocity.y, settings.springLift);
    this.bounced = point.clone();
  }

  storeVelocity(dt) {
    const step = this.rig.clone().sub(this.lastRig).divideScalar(Math.max(dt, 1e-4));
    this.lastRig.copy(this.rig);
    this.history.push(step);
    if (this.history.length > settings.historySize) this.history.shift();
    this.average.set(0, 0, 0);
    for (const entry of this.history) this.average.add(entry);
    this.average.divideScalar(this.history.length);
  }
}
