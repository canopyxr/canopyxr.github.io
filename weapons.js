import {
  Mesh, BoxGeometry, CircleGeometry, CylinderGeometry, SphereGeometry, MeshBasicMaterial, Vector3, Quaternion, Matrix4,
} from 'three';
import { makeHit } from './physics.js';
import { buildPistol, buildShotgun, buildRifle, buildMagazine, buildCartridge } from './guns.js';

const GRAVITY = 9.8;
const X_AXIS = new Vector3(1, 0, 0);
const Y_AXIS = new Vector3(0, 1, 0);
const Z_AXIS = new Vector3(0, 0, 1);

const SPECS = {
  pistol: {
    build: buildPistol, feed: 'mag', capacity: 17, twoHanded: false, auto: false, pellets: 1, damage: 34,
    spread: 0.004, wildSpread: 0.004, kick: 0.16, rackTravel: 0.042, slideKicks: true, center: 0.07, rest: 0.016,
  },
  shotgun: {
    build: buildShotgun, feed: 'tube', capacity: 6, twoHanded: true, auto: false, pellets: 8, damage: 14,
    spread: 0.04, wildSpread: 0.12, kick: 0.3, pumpTravel: 0.09, center: 0.17, rest: 0.027,
  },
  rifle: {
    build: buildRifle, feed: 'mag', capacity: 30, twoHanded: true, auto: true, interval: 1 / 11, pellets: 1, damage: 22,
    spread: 0.006, wildSpread: 0.07, kick: 0.05, rackTravel: 0.075, slideKicks: false, center: 0.205, rest: 0.027,
  },
};

const PUMP_SLACK = 0.03;
const WILD_KICK = 2;

const HOLD_GUN = { thumb: 0.75, index: 0.35, grip: 1 };
const HOLD_SUPPORT = { thumb: 0.6, index: 0.95, grip: 1 };
const HOLD_PINCH = { thumb: 0.85, index: 0.75, grip: 0.95 };
const HOLD_MAG = { thumb: 0.7, index: 0.85, grip: 0.95 };

const UNDER_LEFT = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(
  new Vector3(0, 1, 0), new Vector3(0, 0, -1), new Vector3(-1, 0, 0),
));
const UNDER_RIGHT = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(
  new Vector3(0, -1, 0), new Vector3(0, 0, -1), new Vector3(1, 0, 0),
));
const LYING = new Quaternion().setFromAxisAngle(Y_AXIS, Math.PI / 2)
  .multiply(new Quaternion().setFromAxisAngle(Z_AXIS, Math.PI / 2));

const sparkMaterial = new MeshBasicMaterial({ color: 0xffb040 });
const beamMaterial = new MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0.6, depthWrite: false });
const dotMaterial = new MeshBasicMaterial({ color: 0xff3a24 });
const LASER_RANGE = 60;
const DESPAWN_AFTER = 10;
const AUTO_PUMP = 0.35;
const holeMaterial = new MeshBasicMaterial({
  color: 0x141210, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
});

function sideSign(side) {
  return side === 0 ? -1 : 1;
}

function cavity(side) {
  return new Vector3(-sideSign(side) * 0.033, 0, -0.032);
}

function worldPoint(object) {
  return object.getWorldPosition(new Vector3());
}

function scatter(forward, angle) {
  const across = Math.abs(forward.y) < 0.9 ? Y_AXIS : X_AXIS;
  const first = new Vector3().crossVectors(forward, across).normalize();
  const second = new Vector3().crossVectors(forward, first);
  const tilt = angle * Math.sqrt(Math.random());
  const spin = Math.random() * Math.PI * 2;
  return forward.clone().multiplyScalar(Math.cos(tilt))
    .addScaledVector(first, Math.sin(tilt) * Math.cos(spin))
    .addScaledVector(second, Math.sin(tilt) * Math.sin(spin))
    .normalize();
}

class Loose {
  constructor(object, radius, restHeight, onBounce) {
    this.object = object;
    this.radius = radius;
    this.restHeight = restHeight;
    this.onBounce = onBounce;
    this.velocity = new Vector3();
    this.spin = new Vector3();
    this.settled = false;
    this.hit = makeHit();
    this.turn = new Quaternion();
    this.move = new Vector3();
  }

  launch(velocity, spin) {
    this.velocity.copy(velocity);
    this.spin.copy(spin);
    this.settled = false;
  }

  step(world, dt) {
    if (this.settled) return;
    const { object, velocity } = this;
    velocity.y -= GRAVITY * dt;
    this.move.copy(velocity).multiplyScalar(dt);
    const cast = world.sweep(object.position, this.move, this.radius, this.hit);
    object.position.copy(cast.position);
    const speed = this.spin.length();
    if (speed > 1e-4) {
      this.turn.setFromAxisAngle(this.move.copy(this.spin).divideScalar(speed), speed * dt);
      object.quaternion.premultiply(this.turn);
    }
    if (!cast.hit) return;
    const into = velocity.dot(cast.normal);
    if (into < 0) {
      if (-into > 0.6) this.onBounce(object.position, Math.min(1, -into / 4), cast.surface);
      velocity.addScaledVector(cast.normal, -1.35 * into);
      velocity.multiplyScalar(0.55);
      this.spin.multiplyScalar(0.5);
    }
    if (cast.normal.y > 0.6 && velocity.length() < 0.35) this.settle(cast.position.y - this.radius);
  }

  settle(floor) {
    const { object } = this;
    const forward = new Vector3(0, 0, -1).applyQuaternion(object.quaternion);
    const yaw = Math.atan2(-forward.x, -forward.z);
    object.quaternion.setFromAxisAngle(Y_AXIS, yaw).multiply(new Quaternion().setFromAxisAngle(Z_AXIS, Math.PI / 2));
    object.position.y = floor + this.restHeight;
    this.velocity.set(0, 0, 0);
    this.spin.set(0, 0, 0);
    this.settled = true;
  }
}

class Magazine {
  constructor(kind, rounds) {
    Object.assign(this, buildMagazine(kind));
    this.kind = kind;
    this.rounds = rounds;
    this.radius = kind === 'rifle' ? 0.04 : 0.03;
    this.rest = kind === 'rifle' ? 0.013 : 0.012;
    this.loose = null;
    this.round.visible = rounds > 0;
  }
}

class Gun {
  constructor(kind, home, onBounce) {
    this.kind = kind;
    this.spec = SPECS[kind];
    this.parts = this.spec.build();
    this.group = this.parts.group;
    this.loose = new Loose(this.group, 0.05, this.spec.rest, onBounce);
    this.home = home;
    this.holder = -1;
    this.mag = null;
    this.chamber = null;
    this.tube = 0;
    this.locked = false;
    this.pump = 0;
    this.recoil = 0;
    this.kickAnim = 0;
    this.flash = 0;
    this.cooldown = 0;
    this.idle = 0;
    this.triggerDown = true;
    this.thumbDown = false;
    this.autoPump = 0;
  }
}

export class Armory {
  constructor(scene, world, sound, rackSlots) {
    this.scene = scene;
    this.world = world;
    this.sound = sound;
    this.bounce = (point, strength, surface) => {
      if (surface === 'metal' || surface === 'rock') sound.clink(point, strength);
      else sound.thud(point, strength);
    };

    this.beamShape = new CylinderGeometry(0.002, 0.002, 1, 5);
    this.beamShape.translate(0, 0.5, 0);
    this.dotShape = new SphereGeometry(0.007, 8, 6);
    this.probe = null;
    this.steady = false;
    this.guns = Object.entries(rackSlots).map(([kind, center]) => {
      const spec = SPECS[kind];
      const barrel = new Vector3(0, 0, -1).applyQuaternion(LYING);
      const position = center.clone().addScaledVector(barrel, -spec.center);
      position.y += spec.rest;
      const gun = new Gun(kind, { position, quaternion: LYING.clone() }, this.bounce);
      scene.add(gun.group);
      gun.beam = new Mesh(this.beamShape, beamMaterial);
      gun.dot = new Mesh(this.dotShape, dotMaterial);
      gun.beam.visible = false;
      gun.dot.visible = false;
      scene.add(gun.beam, gun.dot);
      this.respawn(gun);
      return gun;
    });

    this.held = [null, null];
    this.wasGrip = [false, false];
    this.lastHand = [new Vector3(), new Vector3()];
    this.handVelocity = [new Vector3(), new Vector3()];
    this.seen = [false, false];
    this.looseMags = [];
    this.casings = [];
    this.sparks = [];
    this.holes = [];
    this.nextHole = 0;
    this.ray = makeHit();
    this.haptics = [];
    this.poses = [null, null];
    this.time = 0;
    this.hitScan = null;
    this.deathmatch = false;

    for (let i = 0; i < 24; i++) {
      const piece = new Mesh(new BoxGeometry(0.008, 0.008, 0.008), sparkMaterial);
      piece.visible = false;
      scene.add(piece);
      this.sparks.push({ mesh: piece, velocity: new Vector3(), life: 0 });
    }
    const holeShape = new CircleGeometry(0.009, 8);
    for (let i = 0; i < 90; i++) {
      const mark = new Mesh(holeShape, holeMaterial);
      mark.visible = false;
      scene.add(mark);
      this.holes.push(mark);
    }
  }

  gunIn(side) {
    return this.held[side]?.kind === 'gun' ? this.held[side].gun : null;
  }

  heldKind() {
    return (this.gunIn(1) || this.gunIn(0))?.kind ?? null;
  }

  supportOf(gun) {
    if (gun.holder < 0) return -1;
    const other = 1 - gun.holder;
    const holding = this.held[other];
    return holding?.kind === 'support' && holding.gun === gun ? other : -1;
  }

  respawn(gun) {
    const { group, loose, spec } = gun;
    group.position.copy(gun.home.position);
    group.quaternion.copy(gun.home.quaternion);
    loose.velocity.set(0, 0, 0);
    loose.spin.set(0, 0, 0);
    loose.settled = true;
    gun.idle = 0;
    gun.locked = false;
    gun.pump = 0;
    gun.recoil = 0;
    gun.chamber = 'live';
    if (spec.feed === 'tube') {
      gun.tube = spec.capacity;
    } else {
      if (gun.mag) gun.parts.magSeat.remove(gun.mag.group);
      gun.mag = new Magazine(gun.kind, spec.capacity);
      this.seat(gun, gun.mag);
    }
  }

  seat(gun, mag) {
    gun.parts.magSeat.add(mag.group);
    mag.group.position.copy(mag.seatOffset);
    mag.group.quaternion.identity();
    mag.body.visible = !mag.hideBody;
    mag.round.visible = false;
  }

  buzz(side, intensity, ms) {
    if (side >= 0) this.haptics.push({ side, intensity, ms });
  }

  drop(item, velocity, spin, list, limit) {
    this.scene.attach(item.group);
    item.loose = new Loose(item.group, item.radius, item.rest, this.bounce);
    item.loose.launch(velocity, spin);
    item.age = 0;
    list.push(item);
    while (list.length > limit) this.discard(list.shift());
  }

  discard(item) {
    this.scene.remove(item.group);
    item.group.traverse((part) => part.geometry?.dispose());
  }

  expire(list, dt) {
    for (let i = list.length - 1; i >= 0; i--) {
      const item = list[i];
      item.age += dt;
      if (item.age < DESPAWN_AFTER) continue;
      list.splice(i, 1);
      this.discard(item);
    }
  }

  randomSpin(amount) {
    return new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(amount);
  }

  ejectMagazine(gun, side) {
    const { mag } = gun;
    if (!mag) return;
    gun.mag = null;
    mag.body.visible = true;
    mag.round.visible = mag.rounds > 0;
    const down = new Vector3(0, -1.2, 0).applyQuaternion(gun.parts.magSeat.getWorldQuaternion(new Quaternion()));
    this.drop(mag, down.add(this.handVelocity[side]), this.randomSpin(4), this.looseMags, 8);
    this.sound.mechanism(side, 'magOut');
    this.buzz(side, 0.3, 30);
  }

  ejectCartridge(gun, side, live) {
    const shell = buildCartridge(gun.kind, live);
    shell.group.position.copy(worldPoint(gun.parts.port));
    shell.group.quaternion.copy(gun.group.quaternion);
    this.scene.add(shell.group);
    const fling = new Vector3(1.1 + Math.random() * 0.5, 1.3 + Math.random() * 0.5, 0.2 + Math.random() * 0.3)
      .applyQuaternion(gun.group.quaternion)
      .add(this.handVelocity[side]);
    this.drop(shell, fling, this.randomSpin(20), this.casings, 50);
    const onBounce = gun.kind === 'shotgun' ? (point, strength) => this.sound.thud(point, strength * 0.4) : (point, strength) => this.sound.clink(point, strength);
    shell.loose.onBounce = onBounce;
  }

  fire(gun, side) {
    const { spec, parts } = gun;
    if (spec.feed === 'tube' && gun.pump > PUMP_SLACK) return;
    if (gun.chamber !== 'live') {
      this.sound.mechanism(side, 'dry');
      this.buzz(side, 0.15, 15);
      return;
    }
    gun.chamber = spec.feed === 'tube' ? 'spent' : null;
    if (spec.feed === 'tube' && this.steady) gun.autoPump = AUTO_PUMP;
    const supported = !spec.twoHanded || this.supportOf(gun) >= 0 || this.steady;
    this.sound.shot(gun.kind, side);
    this.buzz(side, 1, gun.kind === 'shotgun' ? 110 : 60);
    this.buzz(this.supportOf(gun), 0.7, 50);
    gun.recoil = Math.min(0.5, gun.recoil + spec.kick * (supported ? 1 : WILD_KICK));
    gun.kickAnim = 1;
    gun.flash = 0.045;
    parts.burst.rotation.z = Math.random() * Math.PI;
    parts.burst.scale.setScalar(0.8 + Math.random() * 0.5);
    if (spec.feed === 'mag') this.ejectCartridge(gun, side, false);

    const origin = worldPoint(parts.muzzle);
    const forward = new Vector3(0, 0, -1).applyQuaternion(gun.group.quaternion);
    const aim = supported ? forward : scatter(forward, spec.wildSpread);
    for (let i = 0; i < spec.pellets; i++) {
      const direction = scatter(aim, spec.spread);
      const hit = this.world.raycast(origin, direction, 80, this.ray);
      const struck = this.hitScan ? this.hitScan(origin, direction, hit.hit ? hit.fraction : 80, spec.damage) : null;
      if (struck) this.flare(struck, direction.clone().negate());
      else if (hit.hit) this.strike(hit, i < 2);
    }

    if (spec.feed === 'mag') {
      if (gun.mag && gun.mag.rounds > 0) {
        gun.mag.rounds -= 1;
        gun.chamber = 'live';
      } else {
        gun.locked = true;
        if (gun.mag) this.ejectMagazine(gun, side);
      }
    }
  }

  flare(point, normal) {
    for (let i = 0; i < 3; i++) {
      const piece = this.sparks.find((candidate) => candidate.life <= 0) || this.sparks[i];
      piece.life = 0.15 + Math.random() * 0.1;
      piece.mesh.visible = true;
      piece.mesh.position.copy(point);
      piece.velocity.copy(normal).multiplyScalar(1.5 + Math.random() * 1.5)
        .add(new Vector3(Math.random() - 0.5, Math.random() - 0.2, Math.random() - 0.5).multiplyScalar(2));
    }
  }

  clearMarks(center, radius) {
    for (const mark of this.holes) if (mark.visible && mark.position.distanceTo(center) < radius) mark.visible = false;
  }

  quickReload(side) {
    const gun = this.gunIn(side);
    if (!gun) return false;
    const { spec } = gun;
    if (spec.feed === 'tube') {
      if (gun.tube >= spec.capacity && gun.chamber === 'live') return false;
      gun.tube = spec.capacity;
      if (gun.chamber !== 'live') {
        gun.chamber = 'live';
        gun.tube -= 1;
      }
      this.sound.mechanism(side, 'shellIn');
      this.sound.mechanism(side, 'pumpForward');
      return true;
    }
    if (!gun.mag) {
      gun.mag = new Magazine(gun.kind, spec.capacity);
      this.seat(gun, gun.mag);
    } else {
      gun.mag.rounds = spec.capacity;
    }
    if (gun.chamber !== 'live') {
      gun.chamber = 'live';
      gun.mag.rounds -= 1;
    }
    gun.locked = false;
    this.sound.mechanism(side, 'magIn');
    this.sound.mechanism(side, gun.kind === 'rifle' ? 'handleForward' : 'slideForward');
    return true;
  }

  releaseAll() {
    for (let side = 0; side < 2; side++) {
      if (this.held[side]) this.release(side);
      this.wasGrip[side] = false;
    }
  }

  strike(hit, audible) {
    const mark = this.holes[this.nextHole];
    this.nextHole = (this.nextHole + 1) % this.holes.length;
    mark.position.copy(hit.position).addScaledVector(hit.normal, 0.002);
    mark.lookAt(mark.position.clone().add(hit.normal));
    mark.visible = true;
    for (let i = 0; i < 4; i++) {
      const piece = this.sparks.find((candidate) => candidate.life <= 0) || this.sparks[i];
      piece.life = 0.18 + Math.random() * 0.12;
      piece.mesh.visible = true;
      piece.mesh.position.copy(hit.position).addScaledVector(hit.normal, 0.01);
      piece.velocity.copy(hit.normal).multiplyScalar(1.5 + Math.random() * 2)
        .add(new Vector3(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).multiplyScalar(2.5));
    }
    if (audible) this.sound.impact(hit.surface, hit.position);
  }

  rack(gun, side) {
    if (gun.chamber === 'live') this.ejectCartridge(gun, side, true);
    gun.chamber = null;
    if (gun.mag && gun.mag.rounds > 0) {
      gun.mag.rounds -= 1;
      gun.chamber = 'live';
    }
    gun.locked = false;
    this.sound.mechanism(side, gun.kind === 'rifle' ? 'handleBack' : 'slideBack');
    this.buzz(side, 0.4, 30);
  }

  pumpBack(gun, side) {
    if (gun.chamber) this.ejectCartridge(gun, side, gun.chamber === 'live');
    gun.chamber = null;
    this.sound.mechanism(side, 'pumpBack');
    this.buzz(side, 0.4, 30);
  }

  pumpForward(gun, side) {
    if (gun.tube > 0 && !gun.chamber) {
      gun.tube -= 1;
      gun.chamber = 'live';
    }
    this.sound.mechanism(side, 'pumpForward');
    this.buzz(side, 0.5, 30);
  }

  spacing(gun, hand, hands) {
    const back = Z_AXIS.clone().applyQuaternion(gun.group.quaternion);
    return hand.position.clone().sub(hands[gun.holder].position).dot(back);
  }

  grab(side, hand, hands) {
    const otherGun = this.gunIn(1 - side);
    if (otherGun) {
      const { parts, spec } = otherGun;
      if (parts.rackGrip && hand.position.distanceTo(worldPoint(parts.rackGrip)) < 0.075) {
        this.held[side] = { kind: 'rack', gun: otherGun, start: this.spacing(otherGun, hand, hands), offset: 0, racked: false };
        return;
      }
      if (hand.position.distanceTo(worldPoint(parts.support)) < (spec.twoHanded ? 0.14 : 0.1)) {
        const span = hand.position.distanceTo(hands[otherGun.holder].position);
        this.held[side] = { kind: 'support', gun: otherGun, span, pumpedBack: false };
        this.buzz(side, 0.2, 20);
        return;
      }
    }
    const ammoFor = otherGun || this.gunIn(side);
    if (ammoFor && hand.pouch && hand.position.distanceTo(hand.pouch) < 0.14) {
      if (ammoFor.kind === 'shotgun') {
        const shell = buildCartridge('shotgun', true);
        this.scene.add(shell.group);
        this.held[side] = { kind: 'shell', shell };
      } else {
        const mag = new Magazine(ammoFor.kind, ammoFor.spec.capacity);
        this.scene.add(mag.group);
        this.held[side] = { kind: 'mag', mag };
      }
      this.buzz(side, 0.25, 25);
      return;
    }
    let nearestMag = null;
    let magDistance = 0.11;
    for (const mag of this.looseMags) {
      const distance = hand.position.distanceTo(mag.group.position);
      if (distance < magDistance) {
        nearestMag = mag;
        magDistance = distance;
      }
    }
    if (nearestMag) {
      this.looseMags.splice(this.looseMags.indexOf(nearestMag), 1);
      nearestMag.loose = null;
      this.held[side] = { kind: 'mag', mag: nearestMag };
      this.buzz(side, 0.25, 25);
      return;
    }
    let nearestGun = null;
    let gunDistance = 0.13;
    for (const gun of this.guns) {
      if (gun.holder >= 0 || !gun.group.visible) continue;
      const distance = hand.position.distanceTo(gun.group.position);
      if (distance < gunDistance) {
        nearestGun = gun;
        gunDistance = distance;
      }
    }
    if (nearestGun) {
      nearestGun.holder = side;
      nearestGun.loose.settled = true;
      nearestGun.triggerDown = true;
      nearestGun.idle = 0;
      this.held[side] = { kind: 'gun', gun: nearestGun };
      this.buzz(side, 0.35, 30);
    }
  }

  release(side) {
    const holding = this.held[side];
    this.held[side] = null;
    if (!holding) return;
    if (holding.kind === 'gun') {
      const { gun } = holding;
      gun.holder = -1;
      const other = this.held[1 - side];
      if (other?.kind === 'support' && other.gun === gun) {
        gun.holder = 1 - side;
        gun.triggerDown = true;
        this.held[1 - side] = { kind: 'gun', gun };
        return;
      }
      if (other?.gun === gun) this.held[1 - side] = null;
      gun.loose.launch(this.handVelocity[side], this.randomSpin(6));
      return;
    }
    if (holding.kind === 'rack' && holding.offset > 0.004) {
      this.sound.mechanism(side, holding.gun.kind === 'rifle' ? 'handleForward' : 'slideForward');
    }
    if (holding.kind === 'support' && holding.pumpedBack) this.pumpForward(holding.gun, side);
    if (holding.kind === 'mag') {
      this.drop(holding.mag, this.handVelocity[side].clone(), this.randomSpin(5), this.looseMags, 8);
    }
    if (holding.kind === 'shell') {
      this.drop(holding.shell, this.handVelocity[side].clone(), this.randomSpin(10), this.casings, 50);
    }
  }

  update(dt, hands) {
    this.time += dt;
    this.haptics.length = 0;
    for (let side = 0; side < 2; side++) {
      const hand = hands[side];
      if (!hand) {
        if (this.held[side]) this.release(side);
        this.seen[side] = false;
        continue;
      }
      if (this.seen[side]) this.handVelocity[side].copy(hand.position).sub(this.lastHand[side]).divideScalar(Math.max(dt, 1e-3));
      this.lastHand[side].copy(hand.position);
      this.seen[side] = true;

      const gripping = this.wasGrip[side] ? hand.squeeze > 0.4 : hand.squeeze > 0.6;
      if (gripping && !this.wasGrip[side] && !this.held[side]) this.grab(side, hand, hands);
      if (!gripping && this.wasGrip[side]) this.release(side);
      this.wasGrip[side] = gripping;
    }

    for (const gun of this.guns) {
      if (!gun.group.visible) {
        gun.beam.visible = false;
        gun.dot.visible = false;
        continue;
      }
      if (gun.holder >= 0) this.wield(gun, hands, dt);
      else this.rest(gun, dt);
      this.animate(gun, dt);
      this.aimLaser(gun);
    }
    this.handleHeld(hands);
    this.stepDebris(dt);
    return this.poses;
  }

  wield(gun, hands, dt) {
    const hand = hands[gun.holder];
    if (gun.autoPump > 0) {
      gun.autoPump -= dt;
      if (gun.autoPump <= 0) {
        this.pumpBack(gun, gun.holder);
        this.pumpForward(gun, gun.holder);
      }
    }
    const { group, spec, parts } = gun;
    const supportSide = this.supportOf(gun);
    const support = supportSide >= 0 ? hands[supportSide] : null;
    const reach = support ? support.position.clone().sub(hand.position) : null;
    if (spec.twoHanded && reach && reach.length() > 0.15) {
      const back = reach.normalize().negate();
      const up = Y_AXIS.clone().applyQuaternion(hand.turn);
      up.addScaledVector(back, -up.dot(back)).normalize();
      const side = new Vector3().crossVectors(up, back);
      group.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(side, up, back));
    } else {
      group.quaternion.copy(hand.turn);
      if (spec.twoHanded && !this.steady) {
        group.quaternion
          .multiply(new Quaternion().setFromAxisAngle(X_AXIS, Math.sin(this.time * 1.7) * 0.05))
          .multiply(new Quaternion().setFromAxisAngle(Y_AXIS, Math.sin(this.time * 1.3 + 1) * 0.06));
      }
    }
    group.quaternion.multiply(new Quaternion().setFromAxisAngle(X_AXIS, gun.recoil));
    group.position.copy(hand.position).add(cavity(gun.holder).applyQuaternion(group.quaternion));
    parts.trigger.rotation.x = -hand.trigger * 0.35;

    const down = hand.trigger > (gun.triggerDown ? 0.4 : 0.75);
    if (down && !gun.triggerDown) {
      this.fire(gun, gun.holder);
      gun.cooldown = spec.interval || 0;
    } else if (down && spec.auto && gun.chamber === 'live') {
      gun.cooldown -= dt;
      if (gun.cooldown <= 0) {
        this.fire(gun, gun.holder);
        gun.cooldown += spec.interval;
      }
    }
    gun.triggerDown = down;

    if (hand.thumb && !gun.thumbDown && spec.feed === 'mag') this.ejectMagazine(gun, gun.holder);
    gun.thumbDown = hand.thumb;
  }

  aimLaser(gun) {
    const held = gun.holder >= 0;
    gun.beam.visible = held;
    gun.dot.visible = false;
    if (!held) return;
    gun.group.updateMatrixWorld(true);
    const muzzle = worldPoint(gun.parts.muzzle);
    const forward = new Vector3(0, 0, -1).applyQuaternion(gun.group.quaternion);
    const wall = this.world.raycast(muzzle, forward, LASER_RANGE, this.ray);
    let reach = wall.hit ? wall.fraction : LASER_RANGE;
    const body = this.probe ? this.probe(muzzle, forward, reach) : null;
    if (body !== null) reach = body;
    const target = muzzle.addScaledVector(forward, reach);
    const start = worldPoint(gun.parts.laser);
    const span = target.clone().sub(start);
    const length = span.length();
    gun.beam.position.copy(start);
    gun.beam.scale.set(1, length, 1);
    gun.beam.quaternion.setFromUnitVectors(Y_AXIS, span.divideScalar(length));
    if (wall.hit || body !== null) {
      gun.dot.position.copy(target).addScaledVector(forward, -0.004);
      gun.dot.visible = true;
    }
  }

  rest(gun, dt) {
    gun.parts.trigger.rotation.x = 0;
    gun.loose.step(this.world, dt);
    const home = gun.home.position;
    const atHome = gun.loose.settled && gun.group.position.distanceTo(home) < 0.05;
    gun.idle = atHome || this.deathmatch ? 0 : gun.idle + dt;
    if (gun.idle > 12 || gun.group.position.y < -15) this.respawn(gun);
  }

  setDeathmatch(on, kind = 'pistol') {
    this.deathmatch = on;
    this.releaseAll();
    for (const mag of this.looseMags) this.discard(mag);
    this.looseMags.length = 0;
    for (const gun of this.guns) {
      gun.group.visible = !on || gun.kind === kind;
      this.respawn(gun);
    }
  }

  dropAhead(kind, point, yaw) {
    const gun = this.guns.find((candidate) => candidate.kind === kind);
    if (gun.holder >= 0) this.release(gun.holder);
    this.respawn(gun);
    const floor = this.world.raycast(point.clone().setY(point.y + 1.5), new Vector3(0, -1, 0), 20, this.ray);
    gun.group.position.set(point.x, (floor.hit ? floor.position.y : 0) + gun.spec.rest, point.z);
    gun.group.quaternion.setFromAxisAngle(Y_AXIS, yaw + Math.PI / 2).multiply(new Quaternion().setFromAxisAngle(Z_AXIS, Math.PI / 2));
  }

  animate(gun, dt) {
    const { spec, parts } = gun;
    gun.recoil = Math.max(0, gun.recoil - dt * 1.6) * Math.exp(-dt * 14);
    gun.kickAnim = Math.max(0, gun.kickAnim - dt * 16);
    gun.flash -= dt;
    parts.burst.visible = gun.flash > 0;
    if (parts.rack) {
      let offset = 0;
      if (spec.slideKicks) offset = gun.locked ? spec.rackTravel : Math.sin(gun.kickAnim * Math.PI) * spec.rackTravel;
      for (const holding of this.held) {
        if (holding?.kind === 'rack' && holding.gun === gun) offset = Math.max(offset, holding.offset);
      }
      parts.rack.position.z = offset;
    }
    if (parts.pump) {
      let offset = 0;
      for (const holding of this.held) {
        if (holding?.kind === 'support' && holding.gun === gun) offset = gun.pump;
      }
      gun.pump = offset;
      parts.pump.position.z = offset;
    }
  }

  handleHeld(hands) {
    for (let side = 0; side < 2; side++) {
      const holding = this.held[side];
      const hand = hands[side];
      this.poses[side] = null;
      if (!holding || !hand) continue;
      const { kind } = holding;

      if (kind === 'gun') {
        this.poses[side] = { turn: holding.gun.group.quaternion, curl: { ...HOLD_GUN, index: 0.35 + hand.trigger * 0.45 } };
      } else if (kind === 'support') {
        const { gun } = holding;
        if (gun.kind === 'shotgun') {
          const span = hand.position.distanceTo(hands[gun.holder].position);
          gun.pump = Math.min(gun.spec.pumpTravel, Math.max(0, holding.span - span));
          if (gun.pump > gun.spec.pumpTravel * 0.8 && !holding.pumpedBack) {
            holding.pumpedBack = true;
            this.pumpBack(gun, side);
          }
          if (gun.pump < PUMP_SLACK && holding.pumpedBack) {
            holding.pumpedBack = false;
            this.pumpForward(gun, side);
          }
        }
        const turn = gun.group.quaternion.clone();
        if (gun.spec.twoHanded) turn.multiply(side === 0 ? UNDER_LEFT : UNDER_RIGHT);
        gun.group.updateMatrixWorld(true);
        const position = worldPoint(gun.parts.support).sub(cavity(side).applyQuaternion(turn));
        this.poses[side] = { position, turn, curl: HOLD_SUPPORT };
      } else if (kind === 'rack') {
        const { gun } = holding;
        const travel = gun.spec.rackTravel;
        const pulled = Math.min(travel, Math.max(0, this.spacing(gun, hand, hands) - holding.start));
        holding.offset = gun.locked && gun.spec.slideKicks ? Math.max(pulled, travel) : pulled;
        if (pulled > travel * 0.85 && !holding.racked) {
          holding.racked = true;
          this.rack(gun, side);
        }
        if (pulled < travel * 0.2 && holding.racked) {
          holding.racked = false;
          this.sound.mechanism(side, gun.kind === 'rifle' ? 'handleForward' : 'slideForward');
        }
        gun.parts.rack.position.z = holding.offset;
        gun.group.updateMatrixWorld(true);
        this.poses[side] = { position: worldPoint(gun.parts.rackGrip), turn: gun.group.quaternion, curl: HOLD_PINCH };
      } else if (kind === 'mag') {
        const { mag } = holding;
        mag.group.position.copy(hand.position);
        mag.group.quaternion.copy(hand.turn);
        this.poses[side] = { turn: hand.turn, curl: HOLD_MAG };
        const gun = this.gunIn(1 - side);
        if (gun && gun.kind === mag.kind && !gun.mag && worldPoint(mag.top).distanceTo(worldPoint(gun.parts.loadPort)) < 0.06) {
          this.held[side] = null;
          gun.mag = mag;
          this.seat(gun, mag);
          this.sound.mechanism(side, 'magIn');
          this.buzz(side, 0.5, 35);
          this.buzz(gun.holder, 0.5, 35);
          this.poses[side] = null;
        }
      } else if (kind === 'shell') {
        const { shell } = holding;
        shell.group.position.copy(hand.position);
        shell.group.quaternion.copy(hand.turn);
        this.poses[side] = { turn: hand.turn, curl: HOLD_PINCH };
        const gun = this.gunIn(1 - side);
        if (gun?.kind === 'shotgun' && gun.tube < gun.spec.capacity && hand.position.distanceTo(worldPoint(gun.parts.loadPort)) < 0.07) {
          this.held[side] = null;
          this.scene.remove(shell.group);
          gun.tube += 1;
          this.sound.mechanism(side, 'shellIn');
          this.buzz(side, 0.4, 30);
          this.buzz(gun.holder, 0.3, 30);
          this.poses[side] = null;
        }
      }
    }
  }

  stepDebris(dt) {
    for (const mag of this.looseMags) mag.loose?.step(this.world, dt);
    for (const casing of this.casings) casing.loose.step(this.world, dt);
    this.expire(this.looseMags, dt);
    this.expire(this.casings, dt);
    for (const piece of this.sparks) {
      if (piece.life <= 0) continue;
      piece.life -= dt;
      piece.velocity.y -= GRAVITY * dt;
      piece.mesh.position.addScaledVector(piece.velocity, dt);
      piece.mesh.visible = piece.life > 0;
    }
  }
}
