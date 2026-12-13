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
const ROCKETS = 6;
const ROCKET_GAP = 0.5;
const ROCKET_RELOAD = 10;
const ROCKET_SPEED = 16;
const HEAD_ROCKET = { size: 2.6, radius: 3.4, damage: 1 };
const LAUNCHER_ROCKET = { size: 4, radius: 4.5, damage: 1.3 };
const BARRAGE_ROCKET = { size: 1.3, radius: 2.2, damage: 0.35 };
const LAUNCHER_RELOAD = 6;
const LAUNCHER_GAP = 1.2;
const LAUNCHER_SPEED = 19;
const BARRAGE = 25;
const BARRAGE_GAP = 0.06;
const BARRAGE_RELOAD = 10;
const BARRAGE_SPREAD = 3.5;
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
    for (const side of [-1, 1]) piece(head, new BoxGeometry(0.12, 0.06, 0.02), glow, side * 0.12, 0.04, -0.325);
    piece(head, new BoxGeometry(0.64, 0.05, 0.62), trim, 0, 0.265, 0);
    this.rockets = [];
    for (let row = 0; row < 2; row++) {
      for (let column = 0; column < 3; column++) {
        const rocket = buildBigRocket();
        rocket.position.set((column - 1) * 0.17, 0.36 + row * 0.15, 0.02);
        head.add(rocket);
        this.rockets.push(rocket);
      }
    }
    piece(head, new BoxGeometry(0.56, 0.04, 0.5), joint, 0, 0.3, 0.02);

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

  spawn(point, yaw) {
    this.position.copy(point);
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
      rifle.clip = RIFLE_CLIP;
      rifle.reload = 0;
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
    this.animate(0);
  }

  hide() {
    this.alive = false;
    this.root.visible = false;
    this.bar.visible = false;
    this.stomp = null;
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
    this.stompTimer -= dt;
    this.desired.set(0, 0, 0);
    const target = this.target?.alive ? this.target : null;
    if (this.stomp) this.stepStomp(dt, match);
    else if (target) this.chase(target, match);
    this.move(dt, match.world);
    this.checkStuck(dt);
    this.turn(dt, target);
    this.fireRifles(dt, match, target && this.visible ? target : null);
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
    if (!target || Math.abs(this.turning) > 0.4 || this.rifleTimer > 0) return;
    const ready = this.rifles.filter((rifle) => rifle.reload <= 0);
    if (!ready.length) return;
    const rifle = ready.find((candidate) => candidate.side === this.nextRifle) || ready[0];
    this.nextRifle = -rifle.side;
    this.rifleTimer = RIFLE_INTERVAL;
    this.root.updateMatrixWorld(true);
    const origin = rifle.gun.muzzle.getWorldPosition(new Vector3());
    const aimPoint = target.chest(new Vector3());
    const { miss } = match.skill;
    const spread = miss[0] * 1.3 + origin.distanceTo(aimPoint) * miss[1] * 1.3;
    aimPoint.add(new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(spread));
    match.shoot(origin, aimPoint.sub(origin).normalize(), this, match.botDamage * 0.45);
    rifle.muzzleTime = 0.05;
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

  launch(match, from, direction, speed, boost, kind) {
    match.toys?.launchRocket(from, direction, speed, this, boost, kind.size, kind.radius, kind.damage);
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
    const angle = Math.random() * Math.PI * 2;
    const spread = Math.sqrt(Math.random()) * BARRAGE_SPREAD;
    const landing = barrage.target.position.clone().add(new Vector3(Math.cos(angle) * spread, 0, Math.sin(angle) * spread));
    const flat = Math.hypot(landing.x - from.x, landing.z - from.z);
    const time = Math.min(2.2, Math.max(1.1, 0.9 + flat * 0.035));
    const velocity = new Vector3(
      (landing.x - from.x) / time,
      (landing.y - from.y + 0.5 * GRAVITY * time * time) / time,
      (landing.z - from.z) / time,
    );
    const speed = velocity.length();
    this.launch(match, from.addScaledVector(velocity, 0.12 / speed), velocity.divideScalar(speed), speed, 0.05, BARRAGE_ROCKET);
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
      const reach = fist.clone().sub(shoulder);
      const bend = new Vector3(side * 0.5, 0.25, 0.45).multiplyScalar(Math.max(0.3, 1 - reach.length() / 3.2));
      const elbow = shoulder.clone().add(fist).multiplyScalar(0.5).add(bend);
      span(arm.upper, shoulder, elbow);
      span(arm.fore, elbow, fist);
      arm.elbow.position.copy(elbow);
      arm.fist.position.copy(fist);
      arm.fist.rotation.y = 0;
    });
  }

  updateBar(match) {
    this.drawBar();
    this.bar.position.copy(this.position).add(new Vector3(0, 4.05, 0));
    this.bar.lookAt(match.player.head);
  }

  die(dt, match) {
    this.deathTimer -= dt;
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
