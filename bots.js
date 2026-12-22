import {
  Group, Mesh, BoxGeometry, CylinderGeometry, ConeGeometry, SphereGeometry, MeshLambertMaterial, MeshBasicMaterial, Vector3, Quaternion, Color,
} from 'three';
import { makeHit } from './physics.js';
import { buildPistol, buildRifle } from './guns.js';
import { buildLauncher } from './gadgets.js';

const GRAVITY = 9.8;
const RADIUS = 0.28;
const CENTER = 0.3;
const SPEED = 2.4;
const BOUNCE = 8.5;
const CLIP = 12;
const UP = new Vector3(0, 1, 0);

const joint = new MeshLambertMaterial({ color: 0x2c3034, flatShading: true });
const plate = new MeshLambertMaterial({ color: 0xc3c8ca, flatShading: true });
const glass = new MeshLambertMaterial({ color: 0x0d0f11 });
const eyes = new MeshBasicMaterial({ color: 0xff2414 });
const rocketRed = new MeshLambertMaterial({ color: 0xd23b2b, flatShading: true });

function piece(parent, geometry, material, x, y, z) {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function limb(parent, material, radius) {
  const geometry = new CylinderGeometry(radius, radius, 1, 6);
  geometry.translate(0, 0.5, 0);
  const mesh = new Mesh(geometry, material);
  parent.add(mesh);
  return mesh;
}

function span(mesh, from, to) {
  const direction = to.clone().sub(from);
  const length = direction.length();
  mesh.position.copy(from);
  mesh.scale.set(1, length, 1);
  mesh.quaternion.setFromUnitVectors(UP, direction.divideScalar(length));
}

const PARTS = {
  head: { max: 40, center: new Vector3(0, 1.025, 0), radius: 0.12, share: 1 },
  torso: { max: 100, center: new Vector3(0, 0.72, 0), radius: 0.19, share: 1 },
  legs: { max: 40, center: new Vector3(0, 0.3, 0), radius: 0.17, share: 0.5 },
  armL: { max: 30, center: new Vector3(-0.13, -0.14, -0.14), radius: 0.075, share: 0.5, arm: true },
  armR: { max: 30, center: new Vector3(0.14, -0.12, -0.15), radius: 0.075, share: 0.5, arm: true },
};
const SCORCHED = new Color(0x231f1c);
const EAR_RELOAD = 10;
const EAR_GAP = 0.5;
const EAR_FIRST = [3, 6];
const GRENADES = 2;
const TUBE_RELOAD = 3;
const TUBE_SPEED = 32;
const PAD_LAUNCH = 5;
const COVER_HIDE = 1.6;
const COVER_PEEK = 1.4;
const COVER_HEAL = 5;
const helpMark = new MeshBasicMaterial({ color: 0x3fd65a });
const AUTO_INTERVAL = 1 / 11;
const AUTO_CLIP = 30;
const AUTO_RELOAD = 2;
const AUTO_DAMAGE = 0.25;
const NOSE_FORWARD = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);

export function buildBody(color) {
  const tint = () => new MeshLambertMaterial({ color, flatShading: true });
  const root = new Group();
  const groups = {};
  const materials = {};
  for (const name of Object.keys(PARTS)) {
    groups[name] = new Group();
    materials[name] = tint();
  }

  const torso = groups.torso;
  root.add(torso);
  piece(torso, new BoxGeometry(0.2, 0.08, 0.12), joint, 0, 0.53, 0);
  piece(torso, new BoxGeometry(0.26, 0.32, 0.15), materials.torso, 0, 0.72, 0);
  piece(torso, new BoxGeometry(0.17, 0.16, 0.02), plate, 0, 0.73, -0.085);
  piece(torso, new CylinderGeometry(0.04, 0.045, 0.06, 8), joint, 0, 0.91, 0);

  const head = groups.head;
  root.add(head);
  piece(head, new BoxGeometry(0.18, 0.17, 0.18), materials.head, 0, 1.025, 0);
  piece(head, new BoxGeometry(0.14, 0.05, 0.02), glass, 0, 1.04, -0.095);
  for (const side of [-1, 1]) piece(head, new BoxGeometry(0.036, 0.018, 0.01), eyes, side * 0.035, 1.04, -0.104);
  piece(head, new BoxGeometry(0.19, 0.016, 0.19), plate, 0, 1.118, 0);
  piece(head, new CylinderGeometry(0.004, 0.004, 0.09, 5), joint, 0.045, 1.17, 0.03);
  piece(head, new SphereGeometry(0.012, 8, 6), eyes, 0.045, 1.22, 0.03);

  root.add(groups.legs);
  const legs = [-1, 1].map((side) => {
    const thigh = new Group();
    thigh.position.set(side * 0.07, 0.5, 0);
    piece(thigh, new BoxGeometry(0.07, 0.26, 0.08), materials.legs, 0, -0.13, 0);
    const knee = new Group();
    knee.position.y = -0.26;
    piece(knee, new BoxGeometry(0.06, 0.22, 0.07), joint, 0, -0.11, 0);
    piece(knee, new BoxGeometry(0.08, 0.04, 0.14), materials.legs, 0, -0.2, -0.03);
    thigh.add(knee);
    groups.legs.add(thigh);
    return { thigh, knee };
  });

  const aim = new Group();
  aim.position.set(0, 0.86, 0);
  torso.add(aim);
  const shoulders = [new Vector3(-0.16, 0, 0.02), new Vector3(0.16, 0, 0.02)];
  const elbows = [new Vector3(-0.12, -0.15, -0.14), new Vector3(0.15, -0.12, -0.14)];
  const fists = [new Vector3(0.0, -0.13, -0.29), new Vector3(0.06, -0.1, -0.32)];
  ['armL', 'armR'].forEach((name, i) => {
    const arm = groups[name];
    aim.add(arm);
    piece(aim, new SphereGeometry(0.035, 8, 6), joint, shoulders[i].x, shoulders[i].y, shoulders[i].z);
    span(limb(arm, materials[name], 0.022), shoulders[i], elbows[i]);
    piece(arm, new SphereGeometry(0.026, 8, 6), joint, elbows[i].x, elbows[i].y, elbows[i].z);
    span(limb(arm, joint, 0.019), elbows[i], fists[i]);
    piece(arm, new BoxGeometry(0.04, 0.05, 0.055), materials[name], fists[i].x, fists[i].y, fists[i].z);
  });
  const makeEarRocket = (side, height) => {
    const rocket = new Group();
    rocket.position.set(side * 0.105, height, -0.01);
    const tube = piece(rocket, new CylinderGeometry(0.014, 0.014, 0.12, 8), plate, 0, 0, 0);
    tube.rotation.x = Math.PI / 2;
    const tip = piece(rocket, new ConeGeometry(0.014, 0.04, 8), rocketRed, 0, 0, -0.08);
    tip.rotation.x = -Math.PI / 2;
    piece(rocket, new BoxGeometry(0.012, 0.02, 0.03), joint, -side * 0.012, 0, 0.02);
    groups.head.add(rocket);
    return rocket;
  };
  const earRockets = [-1, 1].map((side) => makeEarRocket(side, 1.03));
  const extraRockets = [0.985, 1.075].flatMap((height) => [1, -1].map((side) => makeEarRocket(side, height)));
  const gun = buildPistol();
  gun.group.position.copy(fists[1]).add(new Vector3(-0.012, 0.01, -0.012));
  groups.armR.add(gun.group);

  return { root, legs, aim, gun, groups, materials, fists, earRockets, extraRockets };
}

export class Bot {
  constructor(scene, name, color) {
    this.name = name;
    this.color = color;
    Object.assign(this, buildBody(color));
    this.root.visible = false;
    scene.add(this.root);
    this.position = this.root.position;
    this.velocity = new Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.maxHealth = 100;
    this.health = 100;
    this.alive = false;
    this.kills = 0;
    this.deaths = 0;
    this.grounded = false;
    this.leaping = false;
    this.target = null;
    this.visible = false;
    this.thinkTimer = 0;
    this.fireTimer = 1;
    this.clip = CLIP;
    this.reloadTimer = 0;
    this.strafe = 1;
    this.strafeTimer = 0;
    this.goal = null;
    this.route = null;
    this.stuckTimer = 0;
    this.lastSpot = new Vector3();
    this.walkPhase = 0;
    this.flash = 0;
    this.respawnTimer = 0;
    this.muzzleTime = 0;
    this.hit = makeHit();
    this.second = makeHit();
    this.desired = new Vector3();
    this.speed = SPEED;
    this.parts = {};
    for (const [name, spec] of Object.entries(PARTS)) {
      this.parts[name] = { name, ...spec, hp: spec.max, attached: true, group: this.groups[name], material: this.materials[name], world: new Vector3() };
    }
    this.struckPart = null;
    this.carriedBy = -1;
    this.thrower = null;
    this.punchTimer = 0;
    this.sinceHurt = 10;
    this.sparkTimer = 0;
    this.match = null;
    this.rocket = null;
    this.fetching = null;
    this.fetchTimer = 0;
    this.pistol = this.gun;
    this.rifle = buildRifle();
    this.rifle.group.position.copy(this.pistol.group.position);
    this.rifle.group.visible = false;
    this.groups.armR.add(this.rifle.group);
    this.tube = this.buildTube();
    this.heavy = false;
    for (const rocket of this.extraRockets) rocket.visible = false;
    this.shoulderGuns = [-1, 1].map((side) => {
      const gun = buildRifle();
      gun.group.scale.setScalar(0.75);
      gun.group.position.set(side * 0.2, 0.11, 0.08);
      gun.group.visible = false;
      this.aim.add(gun.group);
      return { gun, clip: AUTO_CLIP, reload: 0, flash: 0, timer: 0 };
    });
    this.tubeTimer = 0;
    this.fxTime = 0;
    this.team = null;
    this.downed = false;
    this.reviveProgress = 0;
    this.downTimer = 0;
    this.reviver = null;
    this.reviveTarget = null;
    this.grenades = GRENADES;
    this.grenadeTimer = 0;
    this.lastSeen = new Vector3();
    this.seenTime = 99;
    this.cover = null;
    this.coverCooldown = 0;
    this.packGoal = null;
    this.padGoal = null;
    this.padLaunch = null;
    this.padCooldown = 0;
    this.padTimer = 0;
    this.marker = new Group();
    for (const [w, h] of [[0.16, 0.05], [0.05, 0.16]]) this.marker.add(new Mesh(new BoxGeometry(w, h, 0.03), helpMark));
    this.marker.visible = false;
    scene.add(this.marker);
  }

  buildTube() {
    const model = buildLauncher();
    model.group.position.copy(this.pistol.group.position).add(new Vector3(0, -0.04, 0.12));
    model.group.visible = false;
    model.loaded.visible = true;
    const muzzle = new Group();
    muzzle.position.copy(model.muzzle);
    model.group.add(muzzle);
    const burst = new Group();
    model.group.add(burst);
    this.groups.armR.add(model.group);
    return { group: model.group, loaded: model.loaded, muzzle, burst };
  }

  setHeavy(on) {
    this.heavy = on;
    for (const rocket of this.extraRockets) rocket.visible = on;
    for (const mount of this.shoulderGuns) {
      mount.gun.group.visible = on;
      mount.clip = AUTO_CLIP;
      mount.reload = 0;
    }
    this.salvo = 0;
  }

  get headRack() {
    const [left, right] = this.earRockets;
    return this.heavy ? [right, left, ...this.extraRockets] : [right, left];
  }

  fireShoulders(dt, match, target, turn) {
    if (!this.heavy) return;
    for (const mount of this.shoulderGuns) {
      mount.flash -= dt;
      mount.timer -= dt;
      mount.gun.burst.visible = mount.flash > 0;
      if (mount.reload > 0) {
        mount.reload -= dt;
        if (mount.reload <= 0) mount.clip = AUTO_CLIP;
        continue;
      }
      if (!target || Math.abs(turn) > 0.3 || mount.timer > 0) continue;
      mount.timer = AUTO_INTERVAL;
      this.autoShot(mount.gun, match, target);
      mount.flash = 0.04;
      mount.clip -= 1;
      if (mount.clip <= 0) mount.reload = AUTO_RELOAD;
    }
  }

  autoShot(gun, match, target) {
    this.root.updateMatrixWorld(true);
    const origin = gun.muzzle.getWorldPosition(new Vector3());
    const aimPoint = target.chest(new Vector3());
    const { miss } = match.skill;
    const spread = miss[0] + origin.distanceTo(aimPoint) * miss[1] + (this.leaping ? 0.4 : 0);
    aimPoint.add(new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(spread));
    match.shoot(origin, aimPoint.sub(origin).normalize(), this, match.botDamage * AUTO_DAMAGE);
    gun.burst.rotation.z = Math.random() * Math.PI;
  }

  arm(kind) {
    this.gun.group.visible = false;
    this.gun = { rifle: this.rifle, launcher: this.tube }[kind] || this.pistol;
    this.gun.group.visible = this.parts.armR.attached;
    this.tubeTimer = 1 + Math.random() * 2;
  }

  fireTube(dt, match, target, turn) {
    this.tubeTimer -= dt;
    this.tube.loaded.visible = this.tubeTimer <= 0;
    if (!target || Math.abs(turn) > 0.25 || this.tubeTimer > 0 || !match.toys) return;
    const distance = target.position.distanceTo(this.position);
    if (distance < 5 || distance > 40) return;
    this.root.updateMatrixWorld(true);
    const origin = this.tube.muzzle.getWorldPosition(new Vector3());
    const direction = target.chest(new Vector3()).sub(origin);
    direction.y += direction.length() * 0.01;
    direction.normalize();
    match.toys.launchRocket(origin.addScaledVector(direction, 0.25), direction, TUBE_SPEED, this);
    const back = origin.addScaledVector(direction, -1.3);
    for (let i = 0; i < 5; i++) {
      const drift = direction.clone().multiplyScalar(-1.5 - Math.random()).add(new Vector3(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5));
      match.effects?.smoke(back, drift, 0.05 + Math.random() * 0.04, 1);
    }
    match.sound.shotAt(origin);
    this.tubeTimer = TUBE_RELOAD;
  }

  lieDown(world) {
    this.velocity.set(0, 0, 0);
    const floor = world.raycast(this.position.clone().setY(this.position.y + 1), new Vector3(0, -1, 0), 30, this.hit);
    if (floor.hit) this.position.y = floor.position.y;
    this.position.y += 0.1;
    this.root.rotation.set(0, this.yaw, Math.PI / 2);
    this.cover = null;
    this.packGoal = null;
    this.padGoal = null;
    this.reviveTarget = null;
  }

  standUp() {
    if (!this.downed && this.root.rotation.z === 0) return;
    this.downed = false;
    this.root.rotation.set(0, this.yaw, 0);
    this.position.y = Math.max(0, this.position.y - 0.1);
    this.marker.visible = false;
  }

  showDowned(dt) {
    this.marker.visible = this.downed;
    if (!this.downed) return;
    this.marker.position.copy(this.position).add(new Vector3(0, 0.9 + Math.sin(this.walkPhase) * 0.05, 0));
    this.walkPhase += dt * 3;
    this.marker.rotation.y += dt * 1.5;
  }

  get armed() {
    return this.parts.armR.attached;
  }

  get limping() {
    return !this.parts.legs.attached;
  }

  restore() {
    for (const part of Object.values(this.parts)) {
      part.hp = part.max;
      part.attached = true;
      part.group.visible = true;
      part.material.color.set(this.color);
      part.material.emissive.setScalar(0);
    }
    this.legs[0].knee.visible = true;
    this.gun.group.visible = true;
    this.marker.visible = false;
    this.carriedBy = -1;
    this.thrower = null;
  }

  rocketGrip() {
    this.root.updateMatrixWorld(true);
    const position = this.aim.localToWorld(this.fists[0].clone().add(new Vector3(0, 0.02, 0)));
    const quaternion = this.aim.getWorldQuaternion(new Quaternion()).multiply(NOSE_FORWARD);
    return { position, quaternion };
  }

  letGoOfRocket() {
    if (this.rocket && this.rocket.carrier === this) this.match.toys.botDrop(this.rocket);
    if (this.fetching && this.fetching.claimedBy === this) this.fetching.claimedBy = null;
    this.rocket = null;
    this.fetching = null;
  }

  thinkRocket(match) {
    if (this.rocket && this.rocket.carrier !== this) this.rocket = null;
    if (this.fetching && (this.fetching.claimedBy !== this || this.fetching.heldBy !== -1 || this.fetching.hidden)) this.fetching = null;
    if (this.rocket || this.fetching || !match.toys || !this.parts.armL.attached || this.limping || this.route) return;
    if (Math.random() > 0.15) return;
    const item = match.toys.freeRocket(this.position, 16);
    if (!item) return;
    item.claimedBy = this;
    this.fetching = item;
    this.fetchTimer = 10;
  }

  fetch(match, dt) {
    const item = this.fetching;
    this.fetchTimer -= dt;
    if (this.fetchTimer <= 0) {
      this.letGoOfRocket();
      return;
    }
    if (this.steer(item.mesh.position) > 0.75) return;
    this.desired.set(0, 0, 0);
    match.toys.botTake(item, this);
    this.rocket = item;
    this.fetching = null;
  }

  fireRocket(match, target) {
    const from = this.rocketGrip().position;
    const aimPoint = target.chest(new Vector3());
    const direction = aimPoint.sub(from);
    const distance = direction.length();
    direction.divideScalar(distance);
    direction.y += Math.min(0.25, distance * 0.012);
    direction.normalize();
    match.toys.botLaunch(this.rocket, from.addScaledVector(direction, 0.35), direction, this);
    this.rocket = null;
  }

  fireEar(ear, match, target) {
    this.root.updateMatrixWorld(true);
    const from = ear.getWorldPosition(new Vector3());
    const aimPoint = target ? target.chest(new Vector3()) : from.clone().add(new Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)));
    const direction = aimPoint.sub(from);
    const distance = direction.length();
    direction.divideScalar(distance);
    direction.y += Math.min(0.2, distance * 0.01);
    direction.normalize();
    match.toys.launchRocket(from.addScaledVector(direction, 0.2), direction, 14, this, 1);
    ear.visible = false;
  }

  earsUpdate(dt, match, target, turn) {
    this.earTimer -= dt;
    if (this.earTimer > 0 || !this.parts.head.attached) return;
    const rack = this.headRack;
    if (this.salvo >= rack.length) {
      this.salvo = 0;
      for (const ear of rack) ear.visible = true;
    }
    if (this.salvo === 0) {
      if (!target || Math.abs(turn) > 0.25) return;
      const distance = target.position.distanceTo(this.position);
      if (distance < 3 || distance > 24) return;
    }
    this.fireEar(rack[this.salvo], match, target);
    this.salvo += 1;
    this.earTimer = this.salvo >= rack.length ? EAR_RELOAD : EAR_GAP;
  }

  locate() {
    this.root.updateMatrixWorld(true);
    for (const part of Object.values(this.parts)) {
      part.world.copy(part.center);
      if (part.arm) this.aim.localToWorld(part.world);
      else this.root.localToWorld(part.world);
    }
  }

  nearestPart(point, reach) {
    let best = null;
    let bestGap = Infinity;
    for (const part of Object.values(this.parts)) {
      if (!part.attached) continue;
      const gap = point.distanceTo(part.world) - part.radius - reach;
      if (gap < 0 && gap < bestGap) {
        best = part;
        bestGap = gap;
      }
    }
    return best;
  }

  hurt(name, amount) {
    const part = this.parts[name];
    this.health -= amount * part.share;
    if (!part.attached) return null;
    part.hp -= amount;
    const wear = Math.min(1, Math.max(0, 1 - part.hp / part.max));
    part.material.color.set(this.color).lerp(SCORCHED, wear * 0.65);
    if (part.hp > 0) return null;
    part.attached = false;
    if (name === 'head') return 'pop';
    if (name === 'legs') {
      this.legs[0].knee.visible = false;
      this.route = null;
      return 'leg';
    }
    if (name === 'torso') return null;
    part.group.visible = false;
    return name === 'armR' ? 'disarm' : 'arm';
  }

  spawn(point) {
    this.position.copy(point);
    this.velocity.set(0, 0, 0);
    this.health = this.maxHealth;
    this.alive = true;
    this.rocket = null;
    this.fetching = null;
    this.earTimer = EAR_FIRST[0] + Math.random() * (EAR_FIRST[1] - EAR_FIRST[0]);
    this.salvo = 0;
    for (const ear of this.headRack) ear.visible = true;
    this.restore();
    this.standUp();
    this.downed = false;
    this.reviveProgress = 0;
    this.grenades = GRENADES;
    this.grenadeTimer = 4 + Math.random() * 4;
    this.seenTime = 99;
    this.cover = null;
    this.coverCooldown = 0;
    this.packGoal = null;
    this.padGoal = null;
    this.padLaunch = null;
    this.padCooldown = 3;
    this.reviveTarget = null;
    this.route = null;
    this.goal = null;
    this.target = null;
    this.clip = this.gun === this.rifle ? AUTO_CLIP : CLIP;
    this.reloadTimer = 0;
    this.fireTimer = 0.8 + Math.random();
    this.leaping = false;
    this.root.visible = true;
    this.lastSpot.copy(point);
  }

  point(height, target) {
    return target.copy(this.position).addScaledVector(UP, height);
  }

  head(target) {
    return this.point(1.025, target);
  }

  grabPoint(target) {
    return this.point(0.78, target);
  }

  chest(target) {
    return this.point(0.72, target);
  }

  rayHit(origin, direction, limit) {
    let best = null;
    this.struckPart = null;
    const offset = new Vector3();
    this.locate();
    for (const part of Object.values(this.parts)) {
      if (!part.attached) continue;
      offset.copy(origin).sub(part.world);
      const along = offset.dot(direction);
      const disc = along * along - (offset.lengthSq() - part.radius * part.radius);
      if (disc < 0) continue;
      const t = -along - Math.sqrt(disc);
      if (t >= 0 && t <= limit && (best === null || t < best)) {
        best = t;
        this.struckPart = part.name;
      }
    }
    return best;
  }

  jumpTo(point) {
    const delta = point.clone().sub(this.position);
    const flat = Math.hypot(delta.x, delta.z);
    const time = Math.min(1.2, Math.max(0.5, flat / 3.6 + 0.3));
    this.velocity.set(delta.x / time, (delta.y + 0.5 * GRAVITY * time * time) / time, delta.z / time);
    this.leaping = true;
    this.grounded = false;
    this.yaw = Math.atan2(-delta.x, -delta.z);
  }

  contact(cast) {
    const into = this.velocity.dot(cast.normal);
    if (this.thrower && into < -5 && this.match) {
      this.match.slam(this, -into, cast.normal.y > 0.6 ? 'legs' : 'torso');
    }
    if (into < 0) this.velocity.addScaledVector(cast.normal, -into);
    if (cast.normal.y > 0.6) {
      this.grounded = true;
      this.leaping = false;
      this.thrower = null;
      if (cast.surface === 'bounce') {
        this.velocity.y = BOUNCE;
        this.grounded = false;
        this.leaping = true;
        const push = this.padLaunch || this.desired;
        if (push.lengthSq() > 0.04) {
          this.velocity.x = push.x * PAD_LAUNCH;
          this.velocity.z = push.z * PAD_LAUNCH;
        }
        if (this.padGoal) {
          this.padGoal = null;
          this.padLaunch = null;
        }
      }
    }
  }

  move(dt, world) {
    const { velocity } = this;
    if (this.grounded && !this.leaping) {
      const blend = Math.min(1, dt * 10);
      const speed = this.limping ? this.speed * 0.45 : this.speed;
      velocity.x += (this.desired.x * speed - velocity.x) * blend;
      velocity.z += (this.desired.z * speed - velocity.z) * blend;
    }
    velocity.y -= GRAVITY * dt;
    const start = this.position.clone();
    start.y += CENTER;
    const step = velocity.clone().multiplyScalar(dt);
    this.grounded = false;
    const cast = world.sweep(start, step, RADIUS, this.hit);
    const end = cast.position.clone();
    if (cast.hit) {
      this.contact(cast);
      const rest = start.add(step).sub(end);
      rest.addScaledVector(cast.normal, -rest.dot(cast.normal));
      const again = world.sweep(end, rest, RADIUS, this.second);
      end.copy(again.position);
      if (again.hit) this.contact(again);
    }
    this.position.copy(end);
    this.position.y -= CENTER;
  }

  steer(toward) {
    this.desired.set(toward.x - this.position.x, 0, toward.z - this.position.z);
    const distance = this.desired.length();
    if (distance > 1e-3) this.desired.divideScalar(distance);
    return distance;
  }

  update(dt, match) {
    if (!this.alive) return;
    this.match = match;
    const { world } = match;
    this.smoulder(dt, match);
    if (this.carriedBy >= 0) {
      this.animate(dt);
      return;
    }
    this.seenTime += dt;
    this.grenadeTimer -= dt;
    this.coverCooldown -= dt;
    this.padCooldown -= dt;
    this.thinkTimer -= dt;
    if (this.thinkTimer <= 0) {
      this.thinkTimer = 0.25;
      this.thinkRocket(match);
      const choice = match.pickTarget(this);
      this.target = choice.actor;
      this.visible = choice.visible;
      if (this.target && this.visible) {
        this.lastSeen.copy(this.target.position);
        this.seenTime = 0;
      }
      if (match.mode !== 'boss' && !this.route && !this.limping && this.grounded && Math.random() < 0.006 && this.position.distanceTo(match.parkour.stumps[0]) < 26) {
        this.route = { stage: -1, perch: 0 };
      }
      this.plan(match);
    }

    this.desired.set(0, 0, 0);
    const brawling = !this.armed && this.parts.armL.attached && !this.target?.isBoss;
    if (this.route) this.followRoute(dt, match);
    else if (this.fetching) this.fetch(match, dt);
    else if (this.reviveTarget) this.goRevive(dt, match);
    else if (this.packGoal) this.goPack();
    else if (this.padGoal) this.goPad(dt);
    else if (this.cover) this.takeCover(dt);
    else if (this.target && this.visible && brawling) this.brawl();
    else if (this.target && this.visible && this.armed) this.fight(dt);
    else this.roam(match);

    this.move(dt, world);
    this.checkStuck(dt, match);
    this.aimAndShoot(dt, match);
    this.animate(dt);
    if (this.position.y < -10) match.kill(this, null);
  }

  plan(match) {
    const { target } = this;
    if (this.packGoal && (!this.packGoal.mesh.visible || this.health >= this.maxHealth * 0.9)) this.packGoal = null;
    if (this.reviveTarget && !this.reviveTarget.downed) this.reviveTarget = null;
    if (this.route || this.fetching || this.carriedBy >= 0) return;
    if (match.mode === 'boss' && !this.reviveTarget && this.health > 20) this.reviveTarget = match.needsRevive(this);
    if (this.reviveTarget) return;
    if (!this.packGoal && this.health < this.maxHealth * 0.45) this.packGoal = match.nearestPack(this.position, 22);
    if (this.packGoal) {
      this.cover = null;
      return;
    }
    if (!this.cover && this.coverCooldown <= 0 && this.health < this.maxHealth * 0.55 && target && this.visible && !this.limping) {
      const spot = match.coverSpot(this, target);
      if (spot) this.cover = { spot, threat: target, timer: 8, phase: 'go', clock: 0, side: Math.random() < 0.5 ? -1 : 1 };
      this.coverCooldown = 6;
    }
    if (!this.padGoal && !this.cover && this.padCooldown <= 0 && !this.limping) this.planPad(match);
    this.planGrenade(match);
  }

  planPad(match) {
    const { target } = this;
    if (target && this.health < this.maxHealth * 0.4 && target.position.distanceTo(this.position) < 6) {
      const pad = match.nearestPad(this.position, 6);
      if (pad) this.setPad(pad, this.position.clone().sub(target.position));
      return;
    }
    if (target && this.visible) {
      const to = target.position.clone().sub(this.position).setY(0);
      if (to.length() < 11 || Math.random() > 0.3) return;
      const pad = match.nearestPad(this.position, 7, to.normalize());
      if (pad) this.setPad(pad, target.position.clone().sub(pad.position));
      return;
    }
    if (Math.random() < 0.03) {
      const pad = match.nearestPad(this.position, 16);
      if (pad) this.setPad(pad, null);
    }
  }

  setPad(pad, launch) {
    this.padGoal = pad;
    this.padLaunch = launch && launch.setY(0).lengthSq() > 1e-4 ? launch.normalize() : null;
    this.padCooldown = 8;
    this.padTimer = 6;
    this.goal = null;
  }

  goPad(dt) {
    this.padTimer -= dt;
    if (this.padTimer <= 0) {
      this.padGoal = null;
      this.padLaunch = null;
      return;
    }
    this.steer(this.padGoal.position);
  }

  goPack() {
    if (this.steer(this.packGoal.mesh.position) < 0.2) this.desired.set(0, 0, 0);
  }

  takeCover(dt) {
    const cover = this.cover;
    cover.timer -= dt;
    if (cover.timer <= 0 || this.health >= this.maxHealth * 0.85 || !cover.threat.alive) {
      this.cover = null;
      return;
    }
    if (cover.phase === 'go') {
      if (this.steer(cover.spot) < 0.4) {
        cover.phase = 'hide';
        cover.clock = 0;
      }
      return;
    }
    cover.clock += dt;
    if (cover.phase === 'hide') {
      this.health = Math.min(this.maxHealth, this.health + COVER_HEAL * dt);
      if (cover.clock >= COVER_HIDE) {
        cover.phase = 'peek';
        cover.clock = 0;
      }
      return;
    }
    const away = cover.spot.clone().sub(cover.threat.position).setY(0).normalize();
    const peek = cover.spot.clone().add(new Vector3(-away.z, 0, away.x).multiplyScalar(cover.side * 1.1));
    if (this.steer(peek) < 0.2) this.desired.set(0, 0, 0);
    if (cover.clock >= COVER_PEEK) {
      cover.phase = 'go';
      cover.clock = 0;
    }
  }

  planGrenade(match) {
    if (this.grenades <= 0 || this.grenadeTimer > 0 || !this.parts.armL.attached || !match.toys) return;
    const { target } = this;
    if (!target || !target.alive) return;
    const spot = this.visible ? target.position : (this.seenTime < 4 ? this.lastSeen : null);
    if (!spot) return;
    const distance = spot.distanceTo(this.position);
    if (distance < 6 || distance > 20) return;
    if (Math.random() > (this.visible ? 0.06 : 0.35)) return;
    this.throwGrenade(match, spot.clone());
  }

  throwGrenade(match, spot) {
    this.grenades -= 1;
    this.grenadeTimer = 7 + Math.random() * 5;
    const from = this.point(1.15, new Vector3());
    const time = 0.8 + from.distanceTo(spot) * 0.035;
    const velocity = new Vector3(
      (spot.x - from.x) / time,
      (spot.y + 0.15 - from.y + 0.5 * GRAVITY * time * time) / time,
      (spot.z - from.z) / time,
    );
    match.toys.throwGrenade(from.addScaledVector(velocity.clone().normalize(), 0.3), velocity, this);
    this.groups.armL.position.z = -0.12;
    match.sound.mechanism(0, 'slideForward');
  }

  goRevive(dt, match) {
    const partner = this.reviveTarget;
    if (this.steer(partner.position) > 0.9) return;
    this.desired.set(0, 0, 0);
    match.reviveTick(this, partner, dt);
  }

  fight(dt) {
    const to = this.target.position.clone().sub(this.position);
    to.y = 0;
    const distance = to.length();
    to.divideScalar(Math.max(distance, 1e-3));
    const far = this.target.isBoss ? 16 : 12;
    const near = this.target.isBoss ? 9 : 5;
    const approach = distance > far ? 1 : distance < near ? -1 : 0;
    this.strafeTimer -= dt;
    if (this.strafeTimer <= 0) {
      this.strafe = Math.random() < 0.5 ? -1 : 1;
      this.strafeTimer = 1.2 + Math.random() * 1.4;
    }
    this.desired.set(to.x * approach - to.z * this.strafe * 0.8, 0, to.z * approach + to.x * this.strafe * 0.8);
    if (this.desired.lengthSq() > 1e-4) this.desired.normalize();
  }

  brawl() {
    if (this.steer(this.target.position) < 0.7) this.desired.set(0, 0, 0);
  }

  smoulder(dt, match) {
    this.sparkTimer -= dt;
    if (this.sparkTimer > 0) return;
    this.sparkTimer = 0.25 + Math.random() * 0.3;
    this.locate();
    for (const part of Object.values(this.parts)) {
      if (part.hp < part.max * 0.5 && Math.random() < 0.6) match.effects?.spark(part.world, 2, 1.2);
    }
  }

  roam(match) {
    if (!this.goal && match.mode === 'boss' && match.boss.alive) {
      const angle = Math.random() * Math.PI * 2;
      this.goal = match.boss.position.clone().add(new Vector3(Math.cos(angle) * 10, 0, Math.sin(angle) * 10));
    }
    if (!this.goal) {
      const stumps = match.parkour.stumps;
      if (match.mode !== 'boss' && !this.limping && Math.random() < 0.4 && this.position.distanceTo(stumps[0]) < 30) {
        this.route = { stage: -1, perch: 0 };
        return;
      }
      this.goal = match.randomSpot();
    }
    if (this.steer(this.goal) < 1.5) this.goal = null;
  }

  followRoute(dt, match) {
    const { stumps, deck, exit } = match.parkour;
    const route = this.route;
    if (route.stage === -1) {
      const first = stumps[0];
      const away = this.position.clone().sub(first);
      away.y = 0;
      const base = first.clone().addScaledVector(away.normalize(), 1.3);
      base.y = 0;
      if (this.steer(base) < 0.5 && this.grounded) {
        route.stage = 0;
        this.jumpTo(stumps[0].clone().add(new Vector3(0, 0.02, 0)));
      }
      return;
    }
    if (route.stage > stumps.length) {
      if (route.perch > 0) {
        route.perch -= dt;
        return;
      }
      this.steer(exit.clone().add(new Vector3(0, 0, 3)));
      if (this.position.y < deck.y - 1.5) this.route = null;
      return;
    }
    if (!this.grounded || this.leaping) return;
    const landing = route.stage < stumps.length ? stumps[route.stage] : deck;
    const close = Math.hypot(this.position.x - landing.x, this.position.z - landing.z) < 0.7 && Math.abs(this.position.y - landing.y) < 0.35;
    if (!close) {
      this.route = null;
      return;
    }
    route.stage += 1;
    if (route.stage < stumps.length) this.jumpTo(stumps[route.stage].clone().add(new Vector3(0, 0.02, 0)));
    else if (route.stage === stumps.length) this.jumpTo(deck.clone().add(new Vector3(0, 0.02, 0)));
    else route.perch = 10 + Math.random() * 8;
  }

  checkStuck(dt, match) {
    this.stuckTimer += dt;
    if (this.stuckTimer < 1.5) return;
    this.stuckTimer = 0;
    const moved = this.position.distanceTo(this.lastSpot);
    this.lastSpot.copy(this.position);
    const trying = this.desired.lengthSq() > 0.25 && !this.route;
    if (!trying || moved > 0.4 || !this.grounded) return;
    if (!this.limping && Math.random() < 0.6) {
      this.jumpTo(this.position.clone().addScaledVector(this.desired, 1.2).add(new Vector3(0, 1.2, 0)));
    } else {
      this.goal = match.randomSpot();
    }
  }

  aimAndShoot(dt, match) {
    const target = this.visible ? this.target : null;
    let wantYaw = this.yaw;
    if (target) {
      const to = target.position.clone().sub(this.position);
      wantYaw = Math.atan2(-to.x, -to.z);
      const chest = target.chest(new Vector3());
      const eye = this.point(0.86, new Vector3());
      const flat = Math.hypot(chest.x - eye.x, chest.z - eye.z);
      this.pitch = Math.max(-0.8, Math.min(0.8, Math.atan2(chest.y - eye.y, flat)));
    } else {
      this.pitch *= 0.9;
      if (this.desired.lengthSq() > 0.01 && !this.leaping) wantYaw = Math.atan2(-this.desired.x, -this.desired.z);
    }
    const turn = Math.atan2(Math.sin(wantYaw - this.yaw), Math.cos(wantYaw - this.yaw));
    this.yaw += turn * Math.min(1, dt * 8);
    this.root.rotation.y = this.yaw;
    this.aim.rotation.x = this.pitch;

    this.reloadTimer -= dt;
    this.muzzleTime -= dt;
    this.punchTimer -= dt;
    this.gun.burst.visible = this.muzzleTime > 0;
    this.earsUpdate(dt, match, target, turn);
    this.fireShoulders(dt, match, target, turn);
    if (this.rocket && target && Math.abs(turn) < 0.25) {
      const distance = target.position.distanceTo(this.position);
      if (distance > 4 && distance < 24) this.fireRocket(match, target);
    }
    this.groups.armL.position.z *= 0.85;
    if (!this.armed) {
      if (target && !target.isBoss && this.parts.armL.attached && this.punchTimer <= 0 && target.position.distanceTo(this.position) < 1) {
        this.punchTimer = 0.9;
        this.groups.armL.position.z = -0.08;
        match.punchedBy(this, target);
      }
      return;
    }
    if (this.gun === this.tube) {
      this.fireTube(dt, match, target, turn);
      return;
    }
    if (!target || Math.abs(turn) > 0.3 || this.reloadTimer > 0) return;
    this.fireTimer -= dt;
    if (this.fireTimer > 0) return;
    if (this.gun === this.rifle) {
      this.fireTimer = AUTO_INTERVAL;
      this.autoShot(this.rifle, match, target);
      this.muzzleTime = 0.04;
      this.clip -= 1;
      if (this.clip <= 0) {
        this.clip = AUTO_CLIP;
        this.reloadTimer = AUTO_RELOAD;
      }
      return;
    }
    const { interval, miss: spread } = match.skill;
    this.fireTimer = interval[0] + Math.random() * interval[1];
    this.root.updateMatrixWorld(true);
    const origin = this.gun.muzzle.getWorldPosition(new Vector3());
    const aimPoint = target.chest(new Vector3());
    const miss = spread[0] + origin.distanceTo(aimPoint) * spread[1] + (this.leaping ? 0.4 : 0);
    aimPoint.add(new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(miss));
    match.shoot(origin, aimPoint.sub(origin).normalize(), this, match.botDamage);
    this.muzzleTime = 0.05;
    this.gun.burst.rotation.z = Math.random() * Math.PI;
    this.clip -= 1;
    if (this.clip <= 0) {
      this.clip = CLIP;
      this.reloadTimer = 1.6;
      match.sound.mechanism(0, 'magOut');
    }
  }

  animate(dt) {
    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    this.flash -= dt;
    for (const part of Object.values(this.parts)) part.material.emissive.setScalar(this.flash > 0 ? 0.6 : 0);
    this.root.rotation.z = this.limping && this.grounded ? Math.sin(this.walkPhase) * 0.12 - 0.08 : 0;
    if (!this.grounded || this.carriedBy >= 0) {
      for (const leg of this.legs) {
        leg.thigh.rotation.x = 0.55;
        leg.knee.rotation.x = -1;
      }
      return;
    }
    this.walkPhase += speed * dt * 5.5;
    const stride = Math.min(1, speed / 2);
    this.legs.forEach((leg, index) => {
      const phase = this.walkPhase + index * Math.PI;
      leg.thigh.rotation.x = Math.sin(phase) * 0.7 * stride;
      leg.knee.rotation.x = -Math.max(0, Math.sin(phase + 1)) * 0.9 * stride;
    });
  }
}
