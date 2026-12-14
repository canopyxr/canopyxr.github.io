import {
  Group, Mesh, BoxGeometry, CylinderGeometry, ConeGeometry, SphereGeometry, PlaneGeometry, MeshLambertMaterial, MeshBasicMaterial,
  CanvasTexture, SRGBColorSpace, Vector3,
} from 'three';
import { makeHit } from './physics.js';
import { buildRifle } from './guns.js';

export const BOSS_HEALTH = 20000;
const GRAVITY = 9.8;
const RADIUS = 1.0;
const CENTER = 1.3;
const SPEED = 2.2;
const TURN_SPEED = 1.8;
const KEEP_DISTANCE = 7;
const RIFLE_CLIP = 30;
const RIFLE_RELOAD = 5;
const RIFLE_INTERVAL = 0.13;
const AUTO_INTERVAL = 1 / 11;
const AUTO_DAMAGE = 0.1;
const ROCKETS = 6;
const ROCKET_GAP = 0.5;
const ROCKET_RELOAD = 10;
const ROCKET_SPEED = 16;
const HEAD_ROCKET = { size: 2.6, radius: 3.4, damage: 1 };
const LAUNCHER_ROCKET = { size: 4, radius: 5.5, damage: 2 };
const BARRAGE_ROCKET = { size: 1.3, radius: 2.2, damage: 0.35 };
const LAUNCHER_RELOAD = 3;
const LAUNCHER_GAP = 1.2;
const LAUNCHER_SPEED = 19;
const BARRAGE = 25;
const BARRAGE_GAP = 0.06;
const BARRAGE_RELOAD = 10;
const STREAM = 25;
const STREAM_GAP = 0.035;
const STREAM_RELOAD = 10;
const STREAM_SPEED = 42;
const LASER_WAIT = [12, 18];
const LASER_CHARGE = 1.2;
const LASER_TIME = 2.2;
const LASER_DPS = 35;
const LASER_RANGE = 40;
const LASER_TRACK = 4.5;
const LASER_CHUNK = 7;
const FLY_SPEED = 7;
const FLY_ACCEL = 9;
const HOVER = 2.6;
const ORBIT = 10;
const ORBIT_TURN = 0.45;
const ATTACK_WAIT = [2.5, 4.5];
const RECOVER = 0.8;
const FLY_RADIUS = 1.1;
const FLY_CENTER = 2.0;
const CHARGE_LIFT = 0.2;
const MOVES = {
  punch: { windup: 0.6, speed: 18, time: 1.2, damage: 30, knock: 14, reach: 1.7, homing: 2.2 },
  ram: { windup: 0.8, speed: 22, time: 1.6, damage: 40, knock: 17, reach: 2.1, homing: 0 },
};
const WORLD_GROUP = 1;
const SWARM_GROUP = 4;
const STOMP_REACH = 4.5;
const STOMP_RADIUS = 5.5;
const STOMP_COOLDOWN = 3.5;
const STOMP_RAISE = 0.8;
const STOMP_SLAM = 0.18;
const STOMP_RECOVER = 0.7;
const DEATH_TIME = 2.6;
const UP = new Vector3(0, 1, 0);
const FONT = '"Courier New", monospace';

const armor = new MeshLambertMaterial({ color: 0x4a4f54, flatShading: true });
const joint = new MeshLambertMaterial({ color: 0x2c3034, flatShading: true });
const trim = new MeshLambertMaterial({ color: 0xb83224, flatShading: true });
const plate = new MeshLambertMaterial({ color: 0x8e979c, flatShading: true });
const glass = new MeshLambertMaterial({ color: 0x0d0f11 });
const glow = new MeshBasicMaterial({ color: 0xff2414 });
const beamGlow = new MeshBasicMaterial({ color: 0xff2a14, transparent: true, opacity: 0.75, depthWrite: false });
const beamCore = new MeshBasicMaterial({ color: 0xffe2d6 });
const charge = new MeshBasicMaterial({ color: 0xff3a1e, transparent: true, opacity: 0.8, depthWrite: false });
const flame = new MeshBasicMaterial({ color: 0x4fb4ff, transparent: true, opacity: 0.85, depthWrite: false });
const casing = new MeshLambertMaterial({ color: 0xd8d6cf, flatShading: true });

function piece(parent, geometry, material, x, y, z) {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function limb(parent, radius) {
  const geometry = new CylinderGeometry(radius, radius * 0.9, 1, 8);
  geometry.translate(0, 0.5, 0);
  const mesh = new Mesh(geometry, armor);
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

function buildBigRocket() {
  const rocket = new Group();
  const tube = piece(rocket, new CylinderGeometry(0.065, 0.065, 0.5, 10), casing, 0, 0, 0);
  tube.rotation.x = Math.PI / 2;
  const tip = piece(rocket, new ConeGeometry(0.065, 0.16, 10), trim, 0, 0, -0.33);
  tip.rotation.x = -Math.PI / 2;
  for (const turn of [0, Math.PI / 2]) {
    const fin = piece(rocket, new BoxGeometry(0.2, 0.012, 0.1), trim, 0, 0, 0.2);
    fin.rotation.z = turn;
  }
  return rocket;
}

function lerpPoint(from, to, amount) {
  return from.clone().lerp(to, Math.min(1, Math.max(0, amount)));
}

export class Boss {
  constructor(scene) {
    this.scene = scene;
    this.name = 'BOSS';
    this.team = 'red';
    this.isBoss = true;
    this.color = 0x4a4f54;
    this.kills = 0;
    this.deaths = 0;
    this.fxTime = 0;
    this.health = BOSS_HEALTH;
    this.alive = false;
    this.root = new Group();
    this.root.visible = false;
    scene.add(this.root);
    this.position = this.root.position;
    this.velocity = new Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.grounded = false;
    this.hit = makeHit();
    this.second = makeHit();
    this.desired = new Vector3();
    this.target = null;
    this.visible = false;
    this.thinkTimer = 0;
    this.walk = 0;
    this.bob = 0;
    this.flash = 0;
    this.stomp = null;
    this.stompTimer = STOMP_COOLDOWN;
    this.stuckTimer = 0;
    this.lastSpot = new Vector3();
    this.rifleTimer = 1;
    this.nextRifle = 0;
    this.rocketTimer = 4;
    this.loaded = ROCKETS;
    this.launcherTimer = 3;
    this.barrageTimer = 6;
    this.barrage = null;
    this.laser = null;
    this.laserTimer = LASER_WAIT[0];
    this.deathTimer = 0;
    this.spheres = [];
    this.fistPoints = [new Vector3(), new Vector3()];
    this.build();
    this.buildBar();
  }

  build() {
    const chassis = new Group();
    this.root.add(chassis);
    this.chassis = chassis;
    this.armorParts = [];
    const add = (geometry, material, x, y, z) => {
      const mesh = piece(chassis, geometry, material, x, y, z);
      if (material === armor) this.armorParts.push(mesh);
      return mesh;
    };
    add(new BoxGeometry(0.72, 0.26, 0.62), joint, 0, 1.12, 0);
    add(new BoxGeometry(1.0, 0.7, 0.8), armor, 0, 1.6, 0);
    add(new BoxGeometry(1.5, 0.8, 1.0), armor, 0, 2.3, 0);
    add(new BoxGeometry(0.9, 0.42, 0.04), plate, 0, 2.3, -0.52);
    add(new BoxGeometry(0.18, 0.18, 0.04), glow, 0, 2.3, -0.545);
    add(new BoxGeometry(1.0, 0.08, 0.82), trim, 0, 1.92, 0);
    add(new CylinderGeometry(0.16, 0.18, 0.16, 10), joint, 0, 2.76, -0.22);

    const head = new Group();
    head.position.set(0, 3.0, -0.28);
    chassis.add(head);
    this.skull = head;
    piece(head, new BoxGeometry(0.6, 0.48, 0.58), armor, 0, 0, 0);
    piece(head, new BoxGeometry(0.5, 0.15, 0.04), glass, 0, 0.04, -0.3);
    this.eyes = [-1, 1].map((side) => {
      const eye = piece(head, new BoxGeometry(0.12, 0.06, 0.02), glow, side * 0.12, 0.04, -0.325);
      const orb = piece(head, new SphereGeometry(0.07, 10, 8), charge, side * 0.12, 0.04, -0.36);
      orb.visible = false;
      const beam = new Group();
      const outer = new CylinderGeometry(0.045, 0.045, 1, 8);
      outer.translate(0, 0.5, 0);
      const inner = new CylinderGeometry(0.016, 0.016, 1, 6);
      inner.translate(0, 0.5, 0);
      beam.add(new Mesh(outer, beamGlow), new Mesh(inner, beamCore));
      beam.visible = false;
      this.scene.add(beam);
      return { eye, orb, beam };
    });
    piece(head, new BoxGeometry(0.64, 0.05, 0.62), trim, 0, 0.265, 0);
    this.rockets = [];
    for (let level = 0; level < 3; level++) {
      for (const side of [-1, 1]) {
        const rocket = buildBigRocket();
        rocket.position.set(side * 0.4, 0.15 - level * 0.15, 0.02);
        head.add(rocket);
        this.rockets.push(rocket);
      }
    }
    for (const side of [-1, 1]) piece(head, new BoxGeometry(0.06, 0.44, 0.34), joint, side * 0.32, 0, 0.04);

    this.shoulders = [-1, 1].map((side) => new Vector3(side * 0.85, 2.45, -0.05));
    this.rifles = [-1, 1].map((side) => {
      add(new BoxGeometry(0.46, 0.4, 0.5), armor, side * 0.88, 2.62, -0.02);
      add(new SphereGeometry(0.2, 10, 8), joint, side * 0.85, 2.45, -0.05);
      const mount = new Group();
      mount.position.set(side * 0.88, 2.92, -0.05);
      chassis.add(mount);
      piece(mount, new BoxGeometry(0.14, 0.12, 0.3), joint, 0, -0.06, 0.05);
      const gun = buildRifle();
      gun.group.scale.setScalar(2.6);
      gun.group.position.set(0, -0.06, 0.45);
      mount.add(gun.group);
      return { side, mount, gun, clip: RIFLE_CLIP, reload: 0, muzzleTime: 0 };
    });
    this.waistRifles = [[-1, 1.62, 0.62], [1, 1.62, 0.62], [-1, 1.3, 0.68], [1, 1.3, 0.68]].map(([side, height, out]) => {
      const mount = new Group();
      mount.position.set(side * out, height, -0.1);
      chassis.add(mount);
      piece(mount, new BoxGeometry(0.2, 0.16, 0.34), joint, 0, -0.02, 0.05);
      const gun = buildRifle();
      gun.group.scale.setScalar(2.6);
      gun.group.position.set(0, -0.06, 0.45);
      mount.add(gun.group);
      return { side, mount, gun, clip: RIFLE_CLIP, reload: 0, muzzleTime: 0 };
    });
    this.rifles.push(...this.waistRifles);

    this.launchers = [-1, 1].map((side) => {
      add(new BoxGeometry(0.36, 0.16, 0.4), joint, side * 1.17, 2.72, -0.02);
      const mount = new Group();
      mount.position.set(side * 1.32, 2.95, -0.02);
      chassis.add(mount);
      const tube = piece(mount, new CylinderGeometry(0.21, 0.21, 1.3, 12), armor, 0, 0, -0.1);
      tube.rotation.x = Math.PI / 2;
      this.armorParts.push(tube);
      for (const z of [-0.7, 0.5]) {
        const ring = piece(mount, new CylinderGeometry(0.235, 0.235, 0.08, 12), trim, 0, 0, z);
        ring.rotation.x = Math.PI / 2;
      }
      const shell = buildBigRocket();
      shell.scale.setScalar(1.55);
      shell.position.set(0, 0, -0.4);
      mount.add(shell);
      return { side, mount, shell, reload: 0 };
    });

    this.streamPods = [-1, 1].map((side) => {
      add(new BoxGeometry(0.36, 0.16, 0.4), joint, side * 1.17, 2.15, -0.02);
      const mount = new Group();
      mount.position.set(side * 1.32, 2.38, -0.02);
      chassis.add(mount);
      const tube = piece(mount, new CylinderGeometry(0.21, 0.21, 1.3, 12), armor, 0, 0, -0.1);
      tube.rotation.x = Math.PI / 2;
      this.armorParts.push(tube);
      for (const z of [-0.7, 0.5]) {
        const ring = piece(mount, new CylinderGeometry(0.235, 0.235, 0.08, 12), trim, 0, 0, z);
        ring.rotation.x = Math.PI / 2;
      }
      const tips = [];
      for (let row = 0; row < 5; row++) {
        for (let column = 0; column < 5; column++) {
          const tip = piece(mount, new ConeGeometry(0.028, 0.1, 8), trim, (column - 2) * 0.06, (row - 2) * 0.06, -0.78);
          tip.rotation.x = -Math.PI / 2;
          tips.push(tip);
        }
      }
      return { mount, tips };
    });

    const pod = new Group();
    pod.position.set(0, 2.85, 0.7);
    pod.rotation.x = -0.35;
    chassis.add(pod);
    add(new BoxGeometry(0.5, 0.3, 0.3), joint, 0, 2.6, 0.55);
    const podBox = piece(pod, new BoxGeometry(1.05, 0.5, 0.75), armor, 0, 0, 0);
    this.armorParts.push(podBox);
    piece(pod, new BoxGeometry(1.08, 0.04, 0.78), trim, 0, 0.27, 0);
    this.barrageTips = [];
    for (let row = 0; row < 5; row++) {
      for (let column = 0; column < 5; column++) {
        const tip = piece(pod, new ConeGeometry(0.045, 0.14, 8), trim, (column - 2) * 0.19, 0.34, (row - 2) * 0.13);
        this.barrageTips.push(tip);
      }
    }
    this.pod = pod;
    this.thrusters = [-1, 1].map((side) => {
      const nozzle = piece(chassis, new CylinderGeometry(0.16, 0.22, 0.26, 10), joint, side * 0.26, 0.9, 0.05);
      const jet = piece(chassis, new ConeGeometry(0.17, 0.9, 10), flame, side * 0.26, 0.4, 0.05);
      jet.rotation.x = Math.PI;
      return { nozzle, jet };
    });

    this.arms = [-1, 1].map(() => {
      const upper = limb(this.root, 0.16);
      const fore = limb(this.root, 0.13);
      const elbow = piece(this.root, new SphereGeometry(0.17, 10, 8), joint, 0, 0, 0);
      const fist = piece(this.root, new BoxGeometry(0.44, 0.36, 0.44), armor, 0, 0, 0);
      piece(fist, new BoxGeometry(0.46, 0.08, 0.46), trim, 0, 0.12, 0);
      this.armorParts.push(upper, fore, fist);
      return { upper, fore, elbow, fist };
    });
  }

  buildBar() {
    this.barCanvas = document.createElement('canvas');
    this.barCanvas.width = 512;
    this.barCanvas.height = 80;
    this.barTexture = new CanvasTexture(this.barCanvas);
    this.barTexture.colorSpace = SRGBColorSpace;
    this.bar = new Mesh(new PlaneGeometry(1.9, 0.3), new MeshBasicMaterial({ map: this.barTexture, transparent: true }));
    this.bar.visible = false;
    this.scene.add(this.bar);
    this.barKey = '';
  }

  drawBar() {
    const key = String(Math.ceil(Math.max(0, this.health)));
    if (key === this.barKey) return;
    this.barKey = key;
    const context = this.barCanvas.getContext('2d');
    context.clearRect(0, 0, 512, 80);
    context.fillStyle = 'rgba(13, 15, 17, 0.85)';
    context.fillRect(0, 0, 512, 80);
    context.fillStyle = '#3a1512';
    context.fillRect(10, 42, 492, 28);
    context.fillStyle = '#e0412f';
    context.fillRect(10, 42, 492 * Math.max(0, this.health) / BOSS_HEALTH, 28);
    context.font = `bold 28px ${FONT}`;
    context.textBaseline = 'top';
    context.fillStyle = '#f4f2ec';
    context.fillText(`BOSS  ${key} / ${BOSS_HEALTH}`, 12, 8);
    this.barTexture.needsUpdate = true;
  }

  spawn(point, yaw, variant = 'walker') {
    this.variant = variant;
    this.flying = variant === 'flyer';
    for (const thruster of this.thrusters) {
      thruster.nozzle.visible = this.flying;
      thruster.jet.visible = this.flying;
    }
    this.attack = null;
    this.attackTimer = 3;
    this.orbitAngle = Math.random() * Math.PI * 2;
    this.position.copy(point);
    if (this.flying) this.position.y += HOVER;
    this.velocity.set(0, 0, 0);
    this.yaw = yaw;
    this.root.rotation.set(0, yaw, 0);
    this.health = BOSS_HEALTH;
    this.alive = true;
    this.root.visible = true;
    this.bar.visible = true;
    this.barKey = '';
    this.stomp = null;
    this.stompTimer = STOMP_COOLDOWN;
    this.rifleTimer = 2;
    this.rocketTimer = 5;
    this.loaded = ROCKETS;
    for (const rocket of this.rockets) rocket.visible = true;
    for (const rifle of this.rifles) {
      rifle.clip = RIFLE_CLIP - Math.floor(Math.random() * 15);
      rifle.reload = 0;
      rifle.timer = Math.random() * AUTO_INTERVAL;
    }
    for (const launcher of this.launchers) {
      launcher.reload = 0;
      launcher.shell.visible = true;
    }
    for (const tip of this.barrageTips) tip.visible = true;
    this.launcherTimer = 3;
    this.barrageTimer = 6;
    this.barrage = null;
    this.target = null;
    this.deathTimer = 0;
    this.chassis.rotation.set(0, 0, 0);
    this.lastSpot.copy(point);
    for (const rifle of this.waistRifles) rifle.mount.visible = this.flying;
    for (const pod of this.streamPods) {
      pod.mount.visible = this.flying;
      for (const tip of pod.tips) tip.visible = true;
    }
    this.streamTimer = 8;
    this.stream = null;
    if (this.flying) this.animateFlyer(0);
    else this.animate(0);
  }

  hide() {
    this.alive = false;
    this.attack = null;
    this.root.visible = false;
    this.bar.visible = false;
    this.stomp = null;
    this.endLaser();
  }

  chest(target) {
    return target.copy(this.position).addScaledVector(UP, 2.1);
  }

  eye(target) {
    return target.copy(this.position).addScaledVector(UP, 3.0);
  }

  locate() {
    this.root.updateMatrixWorld(true);
    const spheres = [
      [new Vector3(0, 3.0, -0.28), 0.4, 'head'],
      [new Vector3(0, 2.3, 0), 0.75, 'torso'],
      [new Vector3(0, 1.55, 0), 0.55, 'torso'],
      [new Vector3(-0.85, 2.6, -0.05), 0.35, 'torso'],
      [new Vector3(0.85, 2.6, -0.05), 0.35, 'torso'],
    ];
    this.spheres = spheres.map(([local, radius, part]) => ({ center: this.root.localToWorld(local.clone()), radius, part }));
    for (const arm of this.arms) {
      this.spheres.push({ center: arm.fist.getWorldPosition(new Vector3()), radius: 0.3, part: 'arm' });
      this.spheres.push({ center: arm.elbow.getWorldPosition(new Vector3()), radius: 0.25, part: 'arm' });
    }
  }

  rayHit(origin, direction, limit) {
    let best = null;
    this.struckPart = null;
    this.locate();
    const offset = new Vector3();
    for (const sphere of this.spheres) {
      offset.copy(origin).sub(sphere.center);
      const along = offset.dot(direction);
      const disc = along * along - (offset.lengthSq() - sphere.radius * sphere.radius);
      if (disc < 0) continue;
      const t = -along - Math.sqrt(disc);
      if (t >= 0 && t <= limit && (best === null || t < best)) {
        best = t;
        this.struckPart = sphere.part;
      }
    }
    return best;
  }

  touching(point, reach) {
    this.locate();
    return this.spheres.some((sphere) => point.distanceTo(sphere.center) < sphere.radius + reach);
  }

  hurt(amount, part) {
    if (!this.alive) return false;
    this.health -= amount * (part === 'head' ? 1.5 : 1);
    this.flash = 0.08;
    if (this.health > 0) return false;
    this.health = 0;
    this.alive = false;
    this.deathTimer = DEATH_TIME;
    this.stomp = null;
    this.endLaser();
    return true;
  }

  foes(match) {
    return match.actors.filter((actor) => actor !== this && actor.alive && match.foes(this, actor));
  }

  think(match) {
    const eye = this.eye(new Vector3());
    let best = null;
    let bestScore = Infinity;
    let bestVisible = false;
    for (const actor of this.foes(match)) {
      const distance = actor.position.distanceTo(this.position);
      if (distance > 45) continue;
      const visible = match.clearShot(eye, actor.chest(new Vector3()));
      const score = distance * (visible ? 1 : 2.5) * (actor === this.target ? 0.8 : 1);
      if (score < bestScore) {
        best = actor;
        bestScore = score;
        bestVisible = visible;
      }
    }
    this.target = best;
    this.visible = bestVisible;
  }

  update(dt, match) {
    if (!this.root.visible) return;
    if (!this.alive) {
      this.die(dt, match);
      return;
    }
    this.thinkTimer -= dt;
    if (this.thinkTimer <= 0) {
      this.thinkTimer = 0.3;
      this.think(match);
    }
    if (this.flying) {
      this.updateFlyer(dt, match);
      return;
    }
    this.stompTimer -= dt;
    this.desired.set(0, 0, 0);
    const target = this.target?.alive ? this.target : null;
    this.laserTimer -= dt;
    if (this.laser) this.stepLaser(dt, match);
    else if (this.stomp) this.stepStomp(dt, match);
    else if (target && this.visible && this.laserTimer <= 0 && this.grounded) this.startLaser(target, match);
    else if (target) this.chase(target, match);
    this.move(dt, match.world);
    this.checkStuck(dt);
    this.turn(dt, target);
    this.fireRifles(dt, match, target && this.visible && !this.laser ? target : null);
    this.fireRockets(dt, match, target && this.visible ? target : null);
    this.fireLaunchers(dt, match, target && this.visible ? target : null);
    this.fireBarrage(dt, match);
    this.animate(dt);
    this.updateBar(match);
    if (this.position.y < -10) this.position.y = 2;
  }

  chase(target, match) {
    const to = target.position.clone().sub(this.position).setY(0);
    const distance = to.length();
    const crowd = this.foes(match).filter((actor) => actor.position.distanceTo(this.position) < STOMP_REACH).length;
    if (this.stompTimer <= 0 && this.grounded && (distance < STOMP_REACH || crowd >= 2)) {
      this.stomp = { phase: 'raise', clock: 0 };
      this.stompTimer = STOMP_COOLDOWN;
      match.sound.mechanism(0, 'pumpBack');
      return;
    }
    if (distance > KEEP_DISTANCE || !this.visible) this.desired.copy(to.divideScalar(Math.max(distance, 1e-3)));
  }

  stepStomp(dt, match) {
    const stomp = this.stomp;
    stomp.clock += dt;
    if (stomp.phase === 'raise' && stomp.clock >= STOMP_RAISE) {
      stomp.phase = 'slam';
      stomp.clock = 0;
    } else if (stomp.phase === 'slam' && stomp.clock >= STOMP_SLAM) {
      stomp.phase = 'recover';
      stomp.clock = 0;
      match.stompAt(this.forwardPoint(1.55), STOMP_RADIUS, this);
    } else if (stomp.phase === 'recover' && stomp.clock >= STOMP_RECOVER) {
      this.stomp = null;
    }
  }

  forwardPoint(distance) {
    return new Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).multiplyScalar(distance).add(this.position);
  }

  move(dt, world) {
    const { velocity } = this;
    if (this.grounded) {
      const blend = Math.min(1, dt * 4);
      velocity.x += (this.desired.x * SPEED - velocity.x) * blend;
      velocity.z += (this.desired.z * SPEED - velocity.z) * blend;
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

  contact(cast) {
    const into = this.velocity.dot(cast.normal);
    if (into < 0) this.velocity.addScaledVector(cast.normal, -into);
    if (cast.normal.y > 0.6) this.grounded = true;
  }

  checkStuck(dt) {
    this.stuckTimer += dt;
    if (this.stuckTimer < 1.5) return;
    this.stuckTimer = 0;
    const moved = this.position.distanceTo(this.lastSpot);
    this.lastSpot.copy(this.position);
    if (this.desired.lengthSq() < 0.25 || moved > 0.5 || !this.grounded || this.stomp) return;
    const side = new Vector3(-this.desired.z, 0, this.desired.x).multiplyScalar(Math.random() < 0.5 ? -1 : 1);
    this.velocity.copy(this.desired).add(side).multiplyScalar(3.5);
    this.velocity.y = 6.5;
    this.grounded = false;
  }

  turn(dt, target) {
    let wantYaw = this.yaw;
    if (target) {
      const to = target.position.clone().sub(this.position);
      wantYaw = Math.atan2(-to.x, -to.z);
    } else if (this.desired.lengthSq() > 0.01) {
      wantYaw = Math.atan2(-this.desired.x, -this.desired.z);
    }
    const turn = Math.atan2(Math.sin(wantYaw - this.yaw), Math.cos(wantYaw - this.yaw));
    this.turning = turn;
    this.yaw += Math.sign(turn) * Math.min(Math.abs(turn), TURN_SPEED * dt);
    this.root.rotation.y = this.yaw;
  }

  fireRifles(dt, match, target) {
    this.rifleTimer -= dt;
    for (const rifle of this.rifles) {
      rifle.muzzleTime -= dt;
      rifle.gun.burst.visible = rifle.muzzleTime > 0;
      if (rifle.reload > 0) {
        rifle.reload -= dt;
        if (rifle.reload <= 0) rifle.clip = RIFLE_CLIP;
      }
    }
    if (target) {
      const chest = target.chest(new Vector3());
      const flat = Math.hypot(chest.x - this.position.x, chest.z - this.position.z);
      this.pitch = Math.max(-0.7, Math.min(0.5, Math.atan2(chest.y - (this.position.y + 2.95), flat)));
    } else {
      this.pitch *= 0.9;
    }
    for (const rifle of this.rifles) rifle.mount.rotation.x = this.pitch;
    if (!target || Math.abs(this.turning) > 0.4) return;
    if (this.flying) {
      this.fireAuto(dt, match, target);
      return;
    }
    if (this.rifleTimer > 0) return;
    const ready = this.rifles.filter((rifle) => rifle.reload <= 0 && rifle.mount.visible);
    if (!ready.length) return;
    this.nextRifle = (this.nextRifle + 1) % ready.length;
    this.rifleTimer = RIFLE_INTERVAL;
    this.rifleShot(ready[this.nextRifle], match, target, match.botDamage * 0.45);
  }

  fireAuto(dt, match, target) {
    for (const rifle of this.rifles) {
      if (!rifle.mount.visible || rifle.reload > 0) continue;
      rifle.timer -= dt;
      if (rifle.timer > 0) continue;
      rifle.timer += AUTO_INTERVAL;
      this.rifleShot(rifle, match, target, match.botDamage * AUTO_DAMAGE);
    }
  }

  rifleShot(rifle, match, target, damage) {
    this.root.updateMatrixWorld(true);
    const origin = rifle.gun.muzzle.getWorldPosition(new Vector3());
    const aimPoint = target.chest(new Vector3());
    const { miss } = match.skill;
    const spread = miss[0] * 1.3 + origin.distanceTo(aimPoint) * miss[1] * 1.3;
    aimPoint.add(new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(spread));
    match.shoot(origin, aimPoint.sub(origin).normalize(), this, damage);
    rifle.muzzleTime = 0.04;
    rifle.gun.burst.rotation.z = Math.random() * Math.PI;
    rifle.clip -= 1;
    if (rifle.clip <= 0) {
      rifle.reload = RIFLE_RELOAD;
      match.sound.mechanism(0, 'magOut');
    }
  }

  fireRockets(dt, match, target) {
    this.rocketTimer -= dt;
    if (this.rocketTimer > 0) return;
    if (this.loaded <= 0) {
      this.loaded = ROCKETS;
      for (const rocket of this.rockets) rocket.visible = true;
      match.sound.mechanism(0, 'magIn');
    }
    const salvo = this.loaded < ROCKETS;
    if (!salvo) {
      if (!target) return;
      const distance = target.position.distanceTo(this.position);
      if (distance < 6 || distance > 40 || Math.abs(this.turning) > 0.3) return;
    }
    const rocket = this.rockets[ROCKETS - this.loaded];
    this.root.updateMatrixWorld(true);
    const from = rocket.getWorldPosition(new Vector3());
    const aimPoint = target ? target.chest(new Vector3()) : this.forwardPoint(20).setY(1);
    const direction = aimPoint.sub(from);
    const distance = direction.length();
    direction.divideScalar(distance);
    direction.y += Math.min(0.25, distance * 0.01);
    direction.normalize();
    this.launch(match, from.addScaledVector(direction, 0.45), direction, ROCKET_SPEED, 1, HEAD_ROCKET);
    rocket.visible = false;
    this.loaded -= 1;
    this.rocketTimer = this.loaded > 0 ? ROCKET_GAP : ROCKET_RELOAD;
  }

  startLaser(target, match) {
    const distance = target.position.distanceTo(this.position);
    if (distance < 5 || distance > 35) {
      if (!this.flying) this.chase(target, match);
      return;
    }
    this.laser = { phase: 'charge', clock: 0, target, aim: target.chest(new Vector3()), owed: new Map(), hum: null };
    for (const eye of this.eyes) eye.orb.visible = true;
    match.sound.laserCharge(this.eye(new Vector3()), LASER_CHARGE);
  }

  stepLaser(dt, match) {
    const laser = this.laser;
    laser.clock += dt;
    const goal = laser.target.alive ? laser.target.chest(new Vector3()) : laser.aim;
    const toward = goal.sub(laser.aim);
    const step = Math.min(toward.length(), LASER_TRACK * dt);
    if (step > 1e-4) laser.aim.addScaledVector(toward.normalize(), step);
    if (laser.phase === 'charge') {
      const grow = Math.min(1, laser.clock / LASER_CHARGE);
      for (const eye of this.eyes) eye.orb.scale.setScalar(0.3 + grow * 1.6 + Math.random() * 0.15);
      if (laser.clock >= LASER_CHARGE) {
        laser.phase = 'fire';
        laser.clock = 0;
        laser.hum = match.sound.loop('laser', this.eye(new Vector3()));
      }
      return;
    }
    this.root.updateMatrixWorld(true);
    for (const eye of this.eyes) {
      eye.orb.scale.setScalar(1.4 + Math.random() * 0.4);
      const origin = eye.orb.getWorldPosition(new Vector3());
      const direction = laser.aim.clone().sub(origin).normalize();
      const wall = match.world.raycast(origin, direction, LASER_RANGE, match.ray);
      let limit = wall.hit ? wall.fraction : LASER_RANGE;
      let struck = null;
      for (const actor of this.foes(match)) {
        const t = actor.rayHit(origin, direction, limit);
        if (t !== null) {
          limit = t;
          struck = actor;
        }
      }
      const end = origin.clone().addScaledVector(direction, limit);
      eye.beam.visible = true;
      eye.beam.position.copy(origin);
      eye.beam.scale.set(1 + Math.random() * 0.3, limit, 1 + Math.random() * 0.3);
      eye.beam.quaternion.setFromUnitVectors(UP, direction);
      if (Math.random() < 0.5) match.effects?.spark(end, 3, 3);
      if (struck) this.burn(laser, struck, end, match, dt);
      else if (wall.hit && Math.random() < 0.15) match.onWall?.(wall, 4);
    }
    laser.hum?.move(laser.aim);
    if (laser.clock >= LASER_TIME) this.endLaser();
  }

  burn(laser, actor, point, match, dt) {
    const owed = (laser.owed.get(actor) || 0) + LASER_DPS * dt * 0.5;
    if (owed < LASER_CHUNK) {
      laser.owed.set(actor, owed);
      return;
    }
    laser.owed.set(actor, 0);
    match.damage(actor, owed, this, point, actor.isBoss || actor === match.player ? undefined : actor.struckPart);
  }

  endLaser() {
    if (!this.laser) return;
    this.laser.hum?.stop();
    this.laser = null;
    this.laserTimer = LASER_WAIT[0] + Math.random() * (LASER_WAIT[1] - LASER_WAIT[0]);
    for (const eye of this.eyes) {
      eye.orb.visible = false;
      eye.beam.visible = false;
    }
  }

  launch(match, from, direction, speed, boost, kind) {
    return match.toys?.launchRocket(from, direction, speed, this, boost, kind.size, kind.radius, kind.damage);
  }

  fireLaunchers(dt, match, target) {
    this.launcherTimer -= dt;
    for (const launcher of this.launchers) {
      launcher.mount.rotation.x = this.pitch;
      if (launcher.reload <= 0) continue;
      launcher.reload -= dt;
      if (launcher.reload <= 0) {
        launcher.shell.visible = true;
        match.sound.mechanism(0, 'magIn');
      }
    }
    if (!target || this.launcherTimer > 0 || Math.abs(this.turning) > 0.3) return;
    const distance = target.position.distanceTo(this.position);
    if (distance < 8 || distance > 45) return;
    const launcher = this.launchers.find((candidate) => candidate.reload <= 0);
    if (!launcher) return;
    this.root.updateMatrixWorld(true);
    const from = launcher.shell.getWorldPosition(new Vector3());
    const direction = target.chest(new Vector3()).sub(from);
    const length = direction.length();
    direction.divideScalar(length);
    direction.y += Math.min(0.2, length * 0.008);
    direction.normalize();
    this.launch(match, from.addScaledVector(direction, 0.9), direction, LAUNCHER_SPEED, 1, LAUNCHER_ROCKET);
    launcher.shell.visible = false;
    launcher.reload = LAUNCHER_RELOAD;
    this.launcherTimer = LAUNCHER_GAP;
  }

  fireStreams(dt, match, target) {
    for (const pod of this.streamPods) pod.mount.rotation.x = this.pitch;
    this.streamTimer -= dt;
    if (!this.stream) {
      if (this.streamTimer > 0 || !target) return;
      const distance = target.position.distanceTo(this.position);
      if (distance < 6 || distance > 50) return;
      for (const pod of this.streamPods) for (const tip of pod.tips) tip.visible = true;
      this.stream = { target, left: STREAM, clock: 0 };
      match.sound.mechanism(0, 'pumpBack');
      return;
    }
    const stream = this.stream;
    stream.clock -= dt;
    if (stream.clock > 0) return;
    stream.clock = STREAM_GAP;
    this.root.updateMatrixWorld(true);
    const aim = stream.target.chest(new Vector3());
    const tipIndex = STREAM - stream.left;
    for (const pod of this.streamPods) {
      const tip = pod.tips[tipIndex];
      const from = tip.getWorldPosition(new Vector3());
      const direction = aim.clone().sub(from);
      const length = direction.length();
      direction.divideScalar(length);
      direction.y += Math.min(0.06, length * 0.0015);
      direction.normalize();
      this.launch(match, from.addScaledVector(direction, 0.5), direction, STREAM_SPEED, 1, BARRAGE_ROCKET);
      tip.visible = false;
    }
    stream.left -= 1;
    if (stream.left <= 0) {
      this.stream = null;
      this.streamTimer = STREAM_RELOAD;
    }
  }

  fireBarrage(dt, match) {
    this.barrageTimer -= dt;
    if (!this.barrage) {
      if (this.barrageTimer > 0) return;
      const choices = this.foes(match).filter((actor) => actor.position.distanceTo(this.position) < 45);
      if (!choices.length) return;
      for (const tip of this.barrageTips) tip.visible = true;
      this.barrage = { target: choices[Math.floor(Math.random() * choices.length)], left: BARRAGE, clock: 0 };
      match.sound.mechanism(0, 'pumpBack');
      return;
    }
    const barrage = this.barrage;
    barrage.clock -= dt;
    if (barrage.clock > 0) return;
    barrage.clock = BARRAGE_GAP;
    const tip = this.barrageTips[BARRAGE - barrage.left];
    this.root.updateMatrixWorld(true);
    const from = tip.getWorldPosition(new Vector3());
    const landing = barrage.target.position.clone();
    const flat = Math.hypot(landing.x - from.x, landing.z - from.z);
    const time = Math.min(2.2, Math.max(1.1, 0.9 + flat * 0.035));
    const velocity = new Vector3(
      (landing.x - from.x) / time,
      (landing.y - from.y + 0.5 * GRAVITY * time * time) / time,
      (landing.z - from.z) / time,
    );
    const speed = velocity.length();
    const rocket = this.launch(match, from.addScaledVector(velocity, 0.12 / speed), velocity.divideScalar(speed), speed, 0.05, BARRAGE_ROCKET);
    if (rocket) {
      rocket.body.collisionFilterGroup = SWARM_GROUP;
      rocket.body.collisionFilterMask = WORLD_GROUP;
    }
    tip.visible = false;
    barrage.left -= 1;
    if (barrage.left <= 0) {
      this.barrage = null;
      this.barrageTimer = BARRAGE_RELOAD;
    }
  }

  animate(dt) {
    const speed = Math.hypot(this.velocity.x, this.velocity.z);
    this.walk += speed * dt * 2.4;
    this.flash -= dt;
    if (this.flash > 0) armor.emissive.setRGB(0.3, 0.04, 0.02);
    else armor.emissive.setScalar(0);
    const bob = Math.abs(Math.sin(this.walk)) * 0.12 * Math.min(1, speed / 1.5);
    this.chassis.position.y = bob;
    const stride = Math.min(1, speed / 1.5);
    this.arms.forEach((arm, index) => {
      const side = index === 0 ? -1 : 1;
      const shoulder = this.shoulders[index].clone().setY(2.45 + bob);
      const phase = this.walk + index * Math.PI;
      const rest = new Vector3(side * 1.3, 0.22 + Math.max(0, Math.sin(phase)) * 0.5 * stride, -0.95 - Math.cos(phase) * 0.7 * stride);
      let fist = rest;
      if (this.stomp) {
        const high = new Vector3(side * 0.55, 4.0, -0.75);
        const low = new Vector3(side * 0.45, 0.22, -1.55);
        const { phase: step, clock } = this.stomp;
        if (step === 'raise') fist = lerpPoint(rest, high, clock / STOMP_RAISE);
        else if (step === 'slam') fist = lerpPoint(high, low, clock / STOMP_SLAM);
        else fist = lerpPoint(low, rest, clock / STOMP_RECOVER);
      }
      this.placeArm(arm, shoulder, fist, side);
    });
  }

  updateFlyer(dt, match) {
    const target = this.target?.alive ? this.target : null;
    this.desired.set(0, 0, 0);
    this.attackTimer -= dt;
    this.laserTimer -= dt;
    if (this.laser) {
      this.stepLaser(dt, match);
      this.steerTo(this.position.clone(), dt);
    } else if (this.attack) {
      this.stepAttack(dt, match);
    } else if (target && this.visible && this.laserTimer <= 0 && this.attackTimer > 1) {
      this.startLaser(target, match);
      if (!this.laser) this.hover(dt, target, match);
    } else {
      this.hover(dt, target, match);
    }
    this.fly(dt, match);
    this.turn(dt, this.attack?.phase === 'charge' ? null : target);
    const aim = target && this.visible ? target : null;
    this.fireRifles(dt, match, aim && !this.laser ? aim : null);
    this.fireRockets(dt, match, aim);
    this.fireLaunchers(dt, match, aim);
    this.fireBarrage(dt, match);
    this.fireStreams(dt, match, aim);
    this.animateFlyer(dt);
    this.updateBar(match);
  }

  hover(dt, target, match) {
    if (!target) {
      this.steerTo(this.position.clone(), dt);
      return;
    }
    this.orbitAngle += ORBIT_TURN * dt;
    const spot = target.position.clone().add(new Vector3(Math.cos(this.orbitAngle) * ORBIT, HOVER + Math.sin(this.orbitAngle * 2.3) * 0.8, Math.sin(this.orbitAngle) * ORBIT));
    this.steerTo(spot, dt);
    if (this.attackTimer > 0) return;
    const choices = this.foes(match).filter((actor) => actor.position.distanceTo(this.position) < 22);
    const victim = choices[Math.floor(Math.random() * choices.length)] || target;
    const kind = Math.random() < 0.5 ? 'punch' : 'ram';
    this.attack = { kind, move: MOVES[kind], phase: 'windup', clock: 0, target: victim, direction: new Vector3(), travelled: 0, length: 0, struck: new Set() };
    match.sound.laserCharge(this.chest(new Vector3()), MOVES[kind].windup);
  }

  steerTo(spot, dt) {
    const want = spot.sub(this.position);
    const distance = want.length();
    if (distance > 1e-3) want.multiplyScalar(Math.min(FLY_SPEED, distance * 1.5) / distance);
    const change = want.sub(this.velocity);
    const most = FLY_ACCEL * dt;
    if (change.length() > most) change.setLength(most);
    this.velocity.add(change);
  }

  stepAttack(dt, match) {
    const attack = this.attack;
    const { move } = attack;
    attack.clock += dt;
    if (attack.phase === 'windup') {
      this.velocity.multiplyScalar(Math.max(0, 1 - dt * 4));
      this.aimAttack(attack);
      if (attack.clock >= move.windup) {
        attack.phase = 'charge';
        attack.clock = 0;
        attack.length = this.chargeGoal(attack.target).distanceTo(this.position) + (attack.kind === 'ram' ? 6 : 2);
        match.sound.thud(this.chest(new Vector3()), 0.8);
      }
      return;
    }
    if (attack.phase === 'charge') {
      if (move.homing && attack.target.alive) {
        const want = this.chargeGoal(attack.target).sub(this.position).normalize();
        attack.direction.lerp(want, Math.min(1, move.homing * dt)).normalize();
      }
      this.velocity.copy(attack.direction).multiplyScalar(move.speed);
      this.yaw = Math.atan2(-attack.direction.x, -attack.direction.z);
      this.root.rotation.y = this.yaw;
      attack.travelled += move.speed * dt;
      if (Math.random() < 0.6) match.effects?.smoke(this.chest(new Vector3()).addScaledVector(attack.direction, -1.2), attack.direction.clone().multiplyScalar(-2), 0.2, 0.6, 0x8f8f8a);
      this.plow(attack, match, dt);
      this.strike(attack, match);
      if (attack.clock >= move.time || attack.travelled >= attack.length || attack.blocked) this.endCharge(attack);
      return;
    }
    this.velocity.multiplyScalar(Math.max(0, 1 - dt * 3));
    if (attack.clock >= RECOVER) {
      this.attack = null;
      this.attackTimer = ATTACK_WAIT[0] + Math.random() * (ATTACK_WAIT[1] - ATTACK_WAIT[0]);
    }
  }

  chargeGoal(target) {
    return target.position.clone().add(new Vector3(0, CHARGE_LIFT, 0));
  }

  plow(attack, match, dt) {
    const ahead = attack.direction.clone().multiplyScalar(attack.move.speed * dt * 1.5);
    this.locate();
    const spheres = this.spheres.map((sphere) => ({ center: sphere.center.clone().add(ahead), radius: sphere.radius + 0.2 }));
    match.smash(spheres, attack.direction);
  }

  aimAttack(attack) {
    if (!attack.target.alive) return;
    attack.direction.copy(this.chargeGoal(attack.target)).sub(this.position).normalize();
    this.yaw = Math.atan2(-attack.direction.x, -attack.direction.z);
    this.root.rotation.y = this.yaw;
  }

  endCharge(attack) {
    attack.phase = 'recover';
    attack.clock = 0;
    this.velocity.multiplyScalar(0.2);
  }

  strike(attack, match) {
    const { move } = attack;
    const fronts = [1.3, 2.1].map((height) => this.position.clone().add(new Vector3(0, height, 0)).addScaledVector(attack.direction, 1.1));
    for (const actor of this.foes(match)) {
      if (attack.struck.has(actor)) continue;
      const point = actor.chest(new Vector3());
      if (Math.min(...fronts.map((front) => point.distanceTo(front))) > move.reach) continue;
      attack.struck.add(actor);
      const push = attack.direction.clone().setY(0);
      if (push.lengthSq() < 1e-4) push.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      push.normalize().multiplyScalar(move.knock).setY(6);
      if (actor === match.player) {
        match.knock(push);
      } else {
        actor.velocity.add(push);
        actor.leaping = true;
        actor.grounded = false;
      }
      match.damage(actor, move.damage, this, point, 'torso');
      match.sound.punch(point, 1);
      match.sound.thud(point, 1);
      match.effects?.spark(point, 16, 6);
      match.effects?.pop(point);
      if (attack.kind === 'punch') {
        this.endCharge(attack);
        return;
      }
    }
  }

  fly(dt, match) {
    const { world } = match;
    const start = this.position.clone();
    start.y += FLY_CENTER;
    const step = this.velocity.clone().multiplyScalar(dt);
    const cast = world.sweep(start, step, FLY_RADIUS, this.hit);
    const end = cast.position.clone();
    if (cast.hit) {
      const into = this.velocity.dot(cast.normal);
      if (into < 0) this.velocity.addScaledVector(cast.normal, -into);
      if (this.attack?.phase === 'charge' && cast.normal.y < 0.6 && !match.breakable(cast.collider)) this.attack.blocked = true;
      const rest = start.add(step).sub(end);
      rest.addScaledVector(cast.normal, -rest.dot(cast.normal));
      end.copy(world.sweep(end, rest, FLY_RADIUS, this.second).position);
    }
    this.position.copy(end);
    this.position.y -= FLY_CENTER;
    if (this.position.y < CHARGE_LIFT) {
      this.position.y = CHARGE_LIFT;
      this.velocity.y = Math.max(0, this.velocity.y);
    }
  }

  animateFlyer(dt) {
    this.flash -= dt;
    if (this.flash > 0) armor.emissive.setRGB(0.3, 0.04, 0.02);
    else armor.emissive.setScalar(0);
    this.walk += dt * 2;
    this.chassis.position.y = Math.sin(this.walk) * 0.08;
    const speed = this.velocity.length();
    this.chassis.rotation.x = -Math.min(0.55, speed / 35);
    for (const thruster of this.thrusters) thruster.jet.scale.set(1, 0.7 + Math.random() * 0.5 + speed / 20, 1);
    const attack = this.attack;
    this.arms.forEach((arm, index) => {
      const side = index === 0 ? -1 : 1;
      const shoulder = this.shoulders[index].clone().setY(2.45 + this.chassis.position.y);
      let fist = new Vector3(side * 1.1, 1.4 + Math.sin(this.walk + index) * 0.1, -0.55);
      if (attack?.kind === 'punch') {
        const back = new Vector3(side * 1.0, 2.5, side > 0 ? 0.5 : -0.5);
        const out = new Vector3(side * 0.45, 2.3, side > 0 ? -2.2 : -0.6);
        if (attack.phase === 'windup') fist = lerpPoint(fist, back, attack.clock / attack.move.windup * 1.5);
        else if (attack.phase === 'charge') fist = side > 0 ? out : new Vector3(-0.7, 2.2, -0.7);
        else fist = lerpPoint(out, fist, attack.clock / RECOVER);
      } else if (attack?.kind === 'ram') {
        const crossed = new Vector3(-side * 0.38, 2.35 + index * 0.12, -1.05);
        if (attack.phase === 'recover') fist = lerpPoint(crossed, fist, attack.clock / RECOVER);
        else fist = lerpPoint(fist, crossed, attack.phase === 'charge' ? 1 : attack.clock / attack.move.windup * 1.6);
      }
      this.placeArm(arm, shoulder, fist, side);
    });
  }

  placeArm(arm, shoulder, fist, side) {
    const reach = fist.clone().sub(shoulder);
    const bend = new Vector3(side * 0.5, 0.25, 0.45).multiplyScalar(Math.max(0.3, 1 - reach.length() / 3.2));
    const elbow = shoulder.clone().add(fist).multiplyScalar(0.5).add(bend);
    span(arm.upper, shoulder, elbow);
    span(arm.fore, elbow, fist);
    arm.elbow.position.copy(elbow);
    arm.fist.position.copy(fist);
  }

  updateBar(match) {
    this.drawBar();
    this.bar.position.copy(this.position).add(new Vector3(0, 4.05, 0));
    this.bar.lookAt(match.player.head);
  }

  die(dt, match) {
    this.deathTimer -= dt;
    if (this.flying && this.position.y > 0) {
      this.velocity.y -= GRAVITY * dt;
      this.position.addScaledVector(this.velocity, dt);
      this.position.y = Math.max(0, this.position.y);
    }
    const progress = 1 - Math.max(0, this.deathTimer) / DEATH_TIME;
    this.chassis.rotation.x = progress * 0.9;
    this.chassis.position.y = -progress * 0.9;
    this.updateBar(match);
    if (Math.random() < dt * 9) {
      const point = this.position.clone().add(new Vector3((Math.random() - 0.5) * 1.6, 1 + Math.random() * 2.2, (Math.random() - 0.5) * 1.6));
      match.effects?.explosion(point);
      match.sound.boom(point);
    }
    if (this.deathTimer > 0) return;
    const center = this.chest(new Vector3());
    match.effects?.explosion(center);
    match.effects?.explosion(center.clone().add(new Vector3(0, 1, 0)));
    match.sound.boom(center);
    match.scrap(center, [0x4a4f54, 0xb83224, 0x2c3034], 24, 0.22);
    this.hide();
  }
}

const DRONE_SCALE = 0.35;
export const DRONE_HEALTH = 150;
const DRONE_SPEED = 6;
const DRONE_ACCEL = 10;
const DRONE_ORBIT = 6;
const DRONE_HOVER = 1.6;
const DRONE_RADIUS = 0.45;
const DRONE_CENTER = 0.75;
const DRONE_LIFT = 0.1;
const DRONE_RIFLE = { interval: 0.15, clip: 30, reload: 3, damage: 0.3 };
const DRONE_ROCKETS = 4;
const DRONE_ROCKET = { size: 1, radius: 2.2, damage: 0.5, gap: 0.5, reload: 10, speed: 14 };
const DRONE_LASER = { wait: [10, 16], charge: 1, time: 1.5, dps: 20, range: 30, track: 4 };
const DRONE_RAM = { wait: [6, 9], windup: 0.6, speed: 16, time: 1, damage: 25, knock: 10, reach: 0.9, recover: 0.5 };
const DRONE_TUCK = 0.5;

export class Drone {
  constructor(scene) {
    this.scene = scene;
    this.name = 'DRONE';
    this.team = 'red';
    this.isDrone = true;
    this.kills = 0;
    this.deaths = 0;
    this.fxTime = 0;
    this.alive = false;
    this.health = DRONE_HEALTH;
    this.root = new Group();
    this.root.visible = false;
    scene.add(this.root);
    this.position = this.root.position;
    this.velocity = new Vector3();
    this.yaw = 0;
    this.hit = makeHit();
    this.second = makeHit();
    this.armor = armor.clone();
    this.build();
  }

  build() {
    const body = new Group();
    body.scale.setScalar(DRONE_SCALE);
    this.root.add(body);
    this.body = body;
    piece(body, new BoxGeometry(0.72, 0.26, 0.62), joint, 0, 1.12, 0);
    piece(body, new BoxGeometry(1.0, 0.7, 0.8), this.armor, 0, 1.6, 0);
    piece(body, new BoxGeometry(1.5, 0.8, 1.0), this.armor, 0, 2.3, 0);
    piece(body, new BoxGeometry(0.9, 0.42, 0.04), plate, 0, 2.3, -0.52);
    piece(body, new BoxGeometry(0.18, 0.18, 0.04), glow, 0, 2.3, -0.545);
    piece(body, new BoxGeometry(1.0, 0.08, 0.82), trim, 0, 1.92, 0);
    piece(body, new CylinderGeometry(0.16, 0.18, 0.16, 10), joint, 0, 2.76, -0.22);
    const head = new Group();
    head.position.set(0, 3.0, -0.28);
    body.add(head);
    this.head = head;
    piece(head, new BoxGeometry(0.6, 0.48, 0.58), this.armor, 0, 0, 0);
    piece(head, new BoxGeometry(0.5, 0.15, 0.04), glass, 0, 0.04, -0.3);
    piece(head, new BoxGeometry(0.64, 0.05, 0.62), trim, 0, 0.265, 0);
    this.eyes = [-1, 1].map((side) => {
      piece(head, new BoxGeometry(0.12, 0.06, 0.02), glow, side * 0.12, 0.04, -0.325);
      const orb = piece(head, new SphereGeometry(0.07, 8, 6), charge, side * 0.12, 0.04, -0.36);
      orb.visible = false;
      const beam = new Group();
      const outer = new CylinderGeometry(0.025, 0.025, 1, 6);
      outer.translate(0, 0.5, 0);
      const inner = new CylinderGeometry(0.009, 0.009, 1, 5);
      inner.translate(0, 0.5, 0);
      beam.add(new Mesh(outer, beamGlow), new Mesh(inner, beamCore));
      beam.visible = false;
      this.scene.add(beam);
      return { orb, beam };
    });
    this.rockets = [];
    for (const level of [0.08, -0.08]) {
      for (const side of [1, -1]) {
        const rocket = buildBigRocket();
        rocket.position.set(side * 0.4, level, 0.02);
        head.add(rocket);
        this.rockets.push(rocket);
      }
    }
    for (const side of [-1, 1]) piece(head, new BoxGeometry(0.06, 0.34, 0.34), joint, side * 0.32, 0, 0.04);
    this.rifles = [-1, 1].map((side) => {
      piece(body, new BoxGeometry(0.46, 0.4, 0.5), this.armor, side * 0.88, 2.62, -0.02);
      const mount = new Group();
      mount.position.set(side * 0.88, 2.92, -0.05);
      body.add(mount);
      const gun = buildRifle();
      gun.group.scale.setScalar(2.6);
      gun.group.position.set(0, -0.06, 0.45);
      mount.add(gun.group);
      return { mount, gun, clip: DRONE_RIFLE.clip, reload: 0, flash: 0 };
    });
    this.jets = [-1, 1].map((side) => {
      piece(body, new CylinderGeometry(0.16, 0.22, 0.26, 10), joint, side * 0.26, 0.9, 0.05);
      const jet = piece(body, new ConeGeometry(0.17, 0.9, 10), flame, side * 0.26, 0.4, 0.05);
      jet.rotation.x = Math.PI;
      return jet;
    });
  }

  spawn(point, velocity) {
    for (const jet of this.jets) jet.visible = true;
    this.root.rotation.set(0, 0, 0);
    this.position.copy(point);
    this.velocity.copy(velocity);
    this.health = DRONE_HEALTH;
    this.alive = true;
    this.root.visible = true;
    this.target = null;
    this.visible = false;
    this.thinkTimer = 0;
    this.mode = 'hover';
    this.clock = 0;
    this.tuck = 0;
    this.orbit = Math.random() * Math.PI * 2;
    this.rifleTimer = 1 + Math.random();
    this.nextRifle = 0;
    this.rocketTimer = 2 + Math.random() * 3;
    this.loaded = DRONE_ROCKETS;
    this.laserTimer = DRONE_LASER.wait[0] * Math.random() + 3;
    this.ramTimer = DRONE_RAM.wait[0] + Math.random() * 3;
    this.flash = 0;
    this.laser = null;
    for (const rocket of this.rockets) rocket.visible = true;
    for (const rifle of this.rifles) {
      rifle.clip = DRONE_RIFLE.clip;
      rifle.reload = 0;
    }
  }

  hide() {
    this.alive = false;
    this.root.visible = false;
    this.stopLaser();
  }

  chest(target) {
    return target.copy(this.position).add(new Vector3(0, 0.78, 0));
  }

  crash() {
    this.alive = false;
    this.stopLaser();
    for (const jet of this.jets) jet.visible = false;
    for (const rifle of this.rifles) rifle.gun.burst.visible = false;
    this.velocity.y = Math.min(this.velocity.y, 1);
    this.velocity.x += (Math.random() - 0.5) * 3;
    this.velocity.z += (Math.random() - 0.5) * 3;
    this.spin = new Vector3((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 8);
    this.tuck = 0;
    this.armor.emissive.setScalar(0);
  }

  fall(dt, match) {
    this.velocity.y -= GRAVITY * dt;
    this.root.rotation.x += this.spin.x * dt;
    this.root.rotation.y += this.spin.y * dt;
    this.root.rotation.z += this.spin.z * dt;
    if (Math.random() < 0.7) match.effects?.smoke(this.chest(new Vector3()), new Vector3(0, 0.6, 0), 0.12, 1.2, 0x3a3836);
    if (Math.random() < 0.25) match.effects?.spark(this.chest(new Vector3()), 3, 2);
    const start = this.position.clone();
    start.y += DRONE_CENTER;
    const step = this.velocity.clone().multiplyScalar(dt);
    const cast = match.world.sweep(start, step, DRONE_RADIUS * 0.8, this.hit);
    this.position.copy(cast.position);
    this.position.y -= DRONE_CENTER;
    return cast.hit || this.position.y < -0.3;
  }

  locate() {
    this.root.updateMatrixWorld(true);
    return [
      [new Vector3(0, 0.8, 0), 0.32, 'torso'],
      [new Vector3(0, 0.56, 0), 0.22, 'torso'],
      [new Vector3(0, 1.05 - this.tuck * DRONE_TUCK * DRONE_SCALE, -0.1), 0.16, 'head'],
    ].map(([local, radius, part]) => ({ center: this.root.localToWorld(local), radius, part }));
  }

  rayHit(origin, direction, limit) {
    let best = null;
    this.struckPart = null;
    const offset = new Vector3();
    for (const sphere of this.locate()) {
      offset.copy(origin).sub(sphere.center);
      const along = offset.dot(direction);
      const disc = along * along - (offset.lengthSq() - sphere.radius * sphere.radius);
      if (disc < 0) continue;
      const t = -along - Math.sqrt(disc);
      if (t >= 0 && t <= limit && (best === null || t < best)) {
        best = t;
        this.struckPart = sphere.part;
      }
    }
    return best;
  }

  hurt(amount, part) {
    if (!this.alive) return false;
    this.health -= amount * (part === 'head' ? 1.5 : 1);
    this.flash = 0.08;
    return this.health <= 0;
  }

  foes(match) {
    return match.actors.filter((actor) => actor.alive && match.foes(this, actor));
  }

  update(dt, match) {
    if (!this.alive) return;
    this.thinkTimer -= dt;
    if (this.thinkTimer <= 0) {
      this.thinkTimer = 0.3;
      this.think(match);
    }
    const target = this.target?.alive ? this.target : null;
    this.ramTimer -= dt;
    this.laserTimer -= dt;
    this.clock += dt;
    if (this.mode === 'hover') this.hover(dt, target, match);
    else if (this.mode === 'laser') this.stepLaser(dt, match);
    else this.stepRam(dt, match);
    this.fly(dt, match.world);
    this.face(dt, target);
    if (this.mode === 'hover' && target && this.visible) {
      this.fireRifles(dt, match, target);
      this.fireRockets(dt, match, target);
    }
    this.animate(dt);
  }

  think(match) {
    const eye = this.chest(new Vector3());
    let best = null;
    let bestScore = Infinity;
    let bestVisible = false;
    for (const actor of this.foes(match)) {
      const distance = actor.position.distanceTo(this.position);
      if (distance > 40) continue;
      const visible = match.clearShot(eye, actor.chest(new Vector3()));
      const score = distance * (visible ? 1 : 2.5) * (actor === this.target ? 0.8 : 1);
      if (score < bestScore) {
        best = actor;
        bestScore = score;
        bestVisible = visible;
      }
    }
    this.target = best;
    this.visible = bestVisible;
  }

  steerTo(spot, dt) {
    const want = spot.sub(this.position);
    const distance = want.length();
    if (distance > 1e-3) want.multiplyScalar(Math.min(DRONE_SPEED, distance * 1.5) / distance);
    const change = want.sub(this.velocity);
    const most = DRONE_ACCEL * dt;
    if (change.length() > most) change.setLength(most);
    this.velocity.add(change);
  }

  hover(dt, target, match) {
    this.tuck = Math.max(0, this.tuck - dt * 3);
    if (!target) {
      this.steerTo(this.position.clone(), dt);
      return;
    }
    this.orbit += dt * 0.6;
    const spot = target.position.clone().add(new Vector3(Math.cos(this.orbit) * DRONE_ORBIT, DRONE_HOVER + Math.sin(this.orbit * 1.7) * 0.5, Math.sin(this.orbit) * DRONE_ORBIT));
    this.steerTo(spot, dt);
    const distance = target.position.distanceTo(this.position);
    if (this.ramTimer <= 0 && this.visible) {
      this.mode = 'windup';
      this.clock = 0;
      this.ram = { target, direction: new Vector3(), travelled: 0, length: 0, blocked: false };
      match.sound.mechanism(0, 'pumpBack');
    } else if (this.laserTimer <= 0 && this.visible && distance < DRONE_LASER.range) {
      this.mode = 'laser';
      this.clock = 0;
      this.laser = { target, aim: target.chest(new Vector3()), phase: 'charge', owed: new Map(), hum: null };
      for (const eye of this.eyes) eye.orb.visible = true;
      match.sound.laserCharge(this.chest(new Vector3()), DRONE_LASER.charge);
    }
  }

  stepRam(dt, match) {
    const { ram } = this;
    if (this.mode === 'windup') {
      this.velocity.multiplyScalar(Math.max(0, 1 - dt * 5));
      this.tuck = Math.min(1, this.clock / DRONE_RAM.windup);
      if (ram.target.alive) ram.direction.copy(ram.target.position).add(new Vector3(0, DRONE_LIFT, 0)).sub(this.position).normalize();
      if (this.clock >= DRONE_RAM.windup) {
        this.mode = 'ram';
        this.clock = 0;
        ram.length = ram.target.position.distanceTo(this.position) + 2;
      }
      return;
    }
    if (this.mode === 'ram') {
      this.velocity.copy(ram.direction).multiplyScalar(DRONE_RAM.speed);
      ram.travelled += DRONE_RAM.speed * dt;
      const fronts = [0.45, 0.8].map((height) => this.position.clone().add(new Vector3(0, height, 0)).addScaledVector(ram.direction, 0.4));
      for (const actor of this.foes(match)) {
        const point = actor.chest(new Vector3());
        if (Math.min(...fronts.map((front) => point.distanceTo(front))) > DRONE_RAM.reach) continue;
        const push = ram.direction.clone().setY(0).normalize().multiplyScalar(DRONE_RAM.knock).setY(4);
        if (actor === match.player) match.knock(push);
        else {
          actor.velocity.add(push);
          actor.leaping = true;
          actor.grounded = false;
        }
        match.damage(actor, DRONE_RAM.damage, this, point, 'torso');
        match.sound.punch(point, 1);
        match.effects?.spark(point, 10, 4);
        ram.blocked = true;
        break;
      }
      if (this.clock >= DRONE_RAM.time || ram.travelled >= ram.length || ram.blocked) {
        this.mode = 'recover';
        this.clock = 0;
        this.velocity.multiplyScalar(0.2);
      }
      return;
    }
    this.velocity.multiplyScalar(Math.max(0, 1 - dt * 3));
    this.tuck = Math.max(0, 1 - this.clock / DRONE_RAM.recover);
    if (this.clock >= DRONE_RAM.recover) {
      this.mode = 'hover';
      this.ramTimer = DRONE_RAM.wait[0] + Math.random() * (DRONE_RAM.wait[1] - DRONE_RAM.wait[0]);
    }
  }

  stepLaser(dt, match) {
    const { laser } = this;
    this.steerTo(this.position.clone(), dt);
    const goal = laser.target.alive ? laser.target.chest(new Vector3()) : laser.aim.clone();
    const toward = goal.sub(laser.aim);
    const step = Math.min(toward.length(), DRONE_LASER.track * dt);
    if (step > 1e-4) laser.aim.addScaledVector(toward.normalize(), step);
    if (laser.phase === 'charge') {
      for (const eye of this.eyes) eye.orb.scale.setScalar(0.3 + Math.min(1, this.clock / DRONE_LASER.charge) * 1.4);
      if (this.clock >= DRONE_LASER.charge) {
        laser.phase = 'fire';
        this.clock = 0;
        laser.hum = match.sound.loop('laser', laser.aim);
      }
      return;
    }
    this.root.updateMatrixWorld(true);
    for (const eye of this.eyes) {
      const origin = eye.orb.getWorldPosition(new Vector3());
      const direction = laser.aim.clone().sub(origin).normalize();
      const wall = match.world.raycast(origin, direction, DRONE_LASER.range, match.ray);
      let limit = wall.hit ? wall.fraction : DRONE_LASER.range;
      let struck = null;
      for (const actor of this.foes(match)) {
        const t = actor.rayHit(origin, direction, limit);
        if (t !== null) {
          limit = t;
          struck = actor;
        }
      }
      const end = origin.clone().addScaledVector(direction, limit);
      eye.beam.visible = true;
      eye.beam.position.copy(origin);
      eye.beam.scale.set(1, limit, 1);
      eye.beam.quaternion.setFromUnitVectors(UP, direction);
      if (Math.random() < 0.4) match.effects?.spark(end, 2, 2);
      if (struck) {
        const owed = (laser.owed.get(struck) || 0) + DRONE_LASER.dps * dt * 0.5;
        if (owed >= 5) {
          laser.owed.set(struck, 0);
          match.damage(struck, owed, this, end, struck === match.player ? undefined : struck.struckPart);
        } else {
          laser.owed.set(struck, owed);
        }
      }
    }
    laser.hum?.move(laser.aim);
    if (this.clock >= DRONE_LASER.time) {
      this.stopLaser();
      this.mode = 'hover';
    }
  }

  stopLaser() {
    if (this.laser) this.laser.hum?.stop();
    this.laser = null;
    this.laserTimer = DRONE_LASER.wait[0] + Math.random() * (DRONE_LASER.wait[1] - DRONE_LASER.wait[0]);
    for (const eye of this.eyes) {
      eye.orb.visible = false;
      eye.beam.visible = false;
    }
  }

  fireRifles(dt, match, target) {
    this.rifleTimer -= dt;
    for (const rifle of this.rifles) {
      rifle.flash -= dt;
      rifle.gun.burst.visible = rifle.flash > 0;
      if (rifle.reload > 0) {
        rifle.reload -= dt;
        if (rifle.reload <= 0) rifle.clip = DRONE_RIFLE.clip;
      }
    }
    if (this.rifleTimer > 0) return;
    const ready = this.rifles.filter((rifle) => rifle.reload <= 0);
    if (!ready.length) return;
    this.nextRifle = (this.nextRifle + 1) % ready.length;
    const rifle = ready[this.nextRifle];
    this.rifleTimer = DRONE_RIFLE.interval;
    this.root.updateMatrixWorld(true);
    const origin = rifle.gun.muzzle.getWorldPosition(new Vector3());
    const aimPoint = target.chest(new Vector3());
    const { miss } = match.skill;
    const spread = miss[0] * 1.4 + origin.distanceTo(aimPoint) * miss[1] * 1.4;
    aimPoint.add(new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(spread));
    match.shoot(origin, aimPoint.sub(origin).normalize(), this, match.botDamage * DRONE_RIFLE.damage);
    rifle.flash = 0.04;
    rifle.clip -= 1;
    if (rifle.clip <= 0) rifle.reload = DRONE_RIFLE.reload;
  }

  fireRockets(dt, match, target) {
    this.rocketTimer -= dt;
    if (this.rocketTimer > 0 || !match.toys) return;
    if (this.loaded <= 0) {
      this.loaded = DRONE_ROCKETS;
      for (const rocket of this.rockets) rocket.visible = true;
    }
    const distance = target.position.distanceTo(this.position);
    if (this.loaded === DRONE_ROCKETS && (distance < 4 || distance > 30)) return;
    const rocket = this.rockets[DRONE_ROCKETS - this.loaded];
    this.root.updateMatrixWorld(true);
    const from = rocket.getWorldPosition(new Vector3());
    const direction = target.chest(new Vector3()).sub(from);
    direction.y += direction.length() * 0.01;
    direction.normalize();
    match.toys.launchRocket(from.addScaledVector(direction, 0.25), direction, DRONE_ROCKET.speed, this, 1, DRONE_ROCKET.size, DRONE_ROCKET.radius, DRONE_ROCKET.damage);
    rocket.visible = false;
    this.loaded -= 1;
    this.rocketTimer = this.loaded > 0 ? DRONE_ROCKET.gap : DRONE_ROCKET.reload;
  }

  fly(dt, world) {
    const start = this.position.clone();
    start.y += DRONE_CENTER;
    const step = this.velocity.clone().multiplyScalar(dt);
    const cast = world.sweep(start, step, DRONE_RADIUS, this.hit);
    const end = cast.position.clone();
    if (cast.hit) {
      const into = this.velocity.dot(cast.normal);
      if (into < 0) this.velocity.addScaledVector(cast.normal, -into);
      if (this.mode === 'ram' && cast.normal.y < 0.6) this.ram.blocked = true;
      const rest = start.add(step).sub(end);
      rest.addScaledVector(cast.normal, -rest.dot(cast.normal));
      end.copy(world.sweep(end, rest, DRONE_RADIUS, this.second).position);
    }
    this.position.copy(end);
    this.position.y -= DRONE_CENTER;
    if (this.position.y < DRONE_LIFT) {
      this.position.y = DRONE_LIFT;
      this.velocity.y = Math.max(0, this.velocity.y);
    }
  }

  face(dt, target) {
    let wantYaw = this.yaw;
    if (this.mode === 'ram' || this.mode === 'windup') wantYaw = Math.atan2(-this.ram.direction.x, -this.ram.direction.z);
    else if (target) wantYaw = Math.atan2(-(target.position.x - this.position.x), -(target.position.z - this.position.z));
    const turn = Math.atan2(Math.sin(wantYaw - this.yaw), Math.cos(wantYaw - this.yaw));
    this.yaw += Math.sign(turn) * Math.min(Math.abs(turn), 4 * dt);
    this.root.rotation.y = this.yaw;
  }

  animate(dt) {
    this.flash -= dt;
    if (this.flash > 0) this.armor.emissive.setRGB(0.3, 0.04, 0.02);
    else this.armor.emissive.setScalar(0);
    this.head.position.y = 3.0 - this.tuck * DRONE_TUCK;
    const speed = this.velocity.length();
    this.body.rotation.x = -Math.min(0.5, speed / 30);
    for (const jet of this.jets) jet.scale.set(1, 0.7 + Math.random() * 0.5 + speed / 15, 1);
  }
}
