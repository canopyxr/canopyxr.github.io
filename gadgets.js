import * as CANNON from 'cannon-es';
import {
  Group, Mesh, BoxGeometry, CylinderGeometry, ConeGeometry, SphereGeometry, CircleGeometry, TorusGeometry,
  MeshLambertMaterial, MeshBasicMaterial, Vector3, Quaternion,
} from 'three';

const GRAVITY = 9.8;
const UP = new Vector3(0, 1, 0);
const FORWARD = new Vector3(0, 0, -1);
const FUSE = 1.5;
const BURN = 1.3;
const FLIGHT = 2.6;
const HEAVY_BLAST = 5;
const ROCKET_RESPAWN = 4;
const RIDE_TIME = 3;
const RIDE_PUSH = 22;
const RIDE_SCALE = 1.35;
const PAINT_COLORS = [0xe23a3a, 0xf2c230, 0x2f7de0, 0x3fbf55, 0xe85fb0, 0xf4f2ec];
const PAINT_SPEED = 16;
const PAINT_INTERVAL = 0.16;
const SPLAT_LIFE = 45;
export const HOLD_TOOL = { thumb: 0.8, index: 0.9, grip: 1 };

function lambert(color) {
  return new MeshLambertMaterial({ color, flatShading: true });
}

function block(parent, material, w, h, d, x, y, z) {
  const mesh = new Mesh(new BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function rod(parent, material, radiusTop, radiusBottom, length, x, y, z, segments = 10) {
  const mesh = new Mesh(new CylinderGeometry(radiusTop, radiusBottom, length, segments), material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function toVec(v) {
  return new CANNON.Vec3(v.x, v.y, v.z);
}

function worldOf(object, local) {
  return local.clone().applyMatrix4(object.matrixWorld);
}

function fixedGrip(x, y, z, turn = new Quaternion()) {
  return { offset: new Vector3(x, y, z), turn };
}

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.smokes = [];
    this.sparks = [];
    this.flashes = [];
    this.splats = [];
    this.nextSplat = 0;
    const smokeShape = new SphereGeometry(1, 7, 5);
    for (let i = 0; i < 70; i++) {
      const mesh = new Mesh(smokeShape, new MeshLambertMaterial({ color: 0xd6d6d2, transparent: true, opacity: 0, depthWrite: false }));
      mesh.visible = false;
      scene.add(mesh);
      this.smokes.push({ mesh, life: 0, span: 1, size: 0.05, grow: 0.2, velocity: new Vector3() });
    }
    const sparkShape = new BoxGeometry(0.012, 0.012, 0.012);
    const sparkMaterial = new MeshBasicMaterial({ color: 0xffb040 });
    for (let i = 0; i < 60; i++) {
      const mesh = new Mesh(sparkShape, sparkMaterial);
      mesh.visible = false;
      scene.add(mesh);
      this.sparks.push({ mesh, life: 0, velocity: new Vector3() });
    }
    const flashShape = new SphereGeometry(1, 12, 8);
    for (let i = 0; i < 4; i++) {
      const mesh = new Mesh(flashShape, new MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0, depthWrite: false }));
      mesh.visible = false;
      scene.add(mesh);
      this.flashes.push({ mesh, life: 0, span: 0.25, size: 1 });
    }
    const splatShapes = [0, 1, 2].map((seed) => {
      const shape = new CircleGeometry(1, 14);
      const position = shape.attributes.position;
      for (let i = 1; i < position.count; i++) {
        const wobble = 0.7 + 0.3 * Math.abs(Math.sin(i * (1.7 + seed) + seed * 2.1));
        position.setXY(i, position.getX(i) * wobble, position.getY(i) * wobble);
      }
      return shape;
    });
    for (let i = 0; i < 90; i++) {
      const mesh = new Mesh(splatShapes[i % 3], new MeshLambertMaterial({
        color: 0xffffff, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      }));
      mesh.visible = false;
      mesh.userData.age = 0;
      mesh.userData.size = 0;
      scene.add(mesh);
      this.splats.push(mesh);
    }
  }

  smoke(position, velocity, size, span = 1.2, color = 0xd6d6d2) {
    const puff = this.smokes.find((candidate) => candidate.life <= 0) || this.smokes[Math.floor(Math.random() * this.smokes.length)];
    puff.life = span;
    puff.span = span;
    puff.size = size;
    puff.grow = size * 2.5;
    puff.velocity.copy(velocity);
    puff.mesh.material.color.set(color);
    puff.mesh.position.copy(position);
    puff.mesh.visible = true;
  }

  spark(position, count, spread = 2.5, normal = UP) {
    for (let i = 0; i < count; i++) {
      const piece = this.sparks.find((candidate) => candidate.life <= 0) || this.sparks[i];
      piece.life = 0.15 + Math.random() * 0.2;
      piece.mesh.visible = true;
      piece.mesh.position.copy(position);
      piece.velocity.copy(normal).multiplyScalar(1 + Math.random() * 1.5)
        .add(new Vector3(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5).multiplyScalar(spread));
    }
  }

  explosion(position) {
    const flash = this.flashes.find((candidate) => candidate.life <= 0) || this.flashes[0];
    flash.life = 0.25;
    flash.span = 0.25;
    flash.size = 1;
    flash.mesh.position.copy(position);
    flash.mesh.visible = true;
    for (let i = 0; i < 12; i++) {
      const drift = new Vector3(Math.random() - 0.5, Math.random() * 0.6, Math.random() - 0.5).multiplyScalar(1.6);
      this.smoke(position.clone().addScaledVector(drift, 0.15), drift, 0.12 + Math.random() * 0.08, 1.4 + Math.random() * 0.8, i % 3 ? 0x8f8f8a : 0x5d5b57);
    }
    this.spark(position, 24, 7);
  }

  bigExplosion(position) {
    const flash = this.flashes.find((candidate) => candidate.life <= 0) || this.flashes[0];
    flash.life = 0.55;
    flash.span = 0.55;
    flash.size = 4.5;
    flash.mesh.position.copy(position);
    flash.mesh.visible = true;
    for (let i = 0; i < 3; i++) {
      const angle = (i / 3) * Math.PI * 2;
      this.explosion(position.clone().add(new Vector3(Math.cos(angle) * 1.1, 0.4 + i * 0.5, Math.sin(angle) * 1.1)));
    }
    for (let i = 0; i < 16; i++) {
      const drift = new Vector3(Math.random() - 0.5, Math.random() * 0.8 + 0.3, Math.random() - 0.5).multiplyScalar(3);
      this.smoke(position.clone().addScaledVector(drift, 0.3), drift, 0.35 + Math.random() * 0.25, 2.2 + Math.random(), i % 2 ? 0x4a4845 : 0x6e6b66);
    }
    for (let i = 0; i < 14; i++) {
      const angle = (i / 14) * Math.PI * 2;
      const out = new Vector3(Math.cos(angle), 0.08, Math.sin(angle));
      this.smoke(position.clone().setY(Math.max(0.2, position.y - 0.8)).addScaledVector(out, 0.8), out.multiplyScalar(7), 0.25, 1.1, 0xb9a88a);
    }
    this.spark(position, 50, 14);
  }

  pop(position) {
    const flash = this.flashes.find((candidate) => candidate.life <= 0) || this.flashes[0];
    flash.life = 0.14;
    flash.span = 0.14;
    flash.size = 0.3;
    flash.mesh.position.copy(position);
    flash.mesh.visible = true;
    for (let i = 0; i < 3; i++) {
      const drift = new Vector3(Math.random() - 0.5, Math.random() * 0.8, Math.random() - 0.5);
      this.smoke(position.clone().addScaledVector(drift, 0.05), drift, 0.04 + Math.random() * 0.03, 0.7, 0x4f4d4a);
    }
    this.spark(position, 8, 3.5);
  }

  splat(point, normal, color, parent) {
    const mesh = this.splats[this.nextSplat];
    this.nextSplat = (this.nextSplat + 1) % this.splats.length;
    if (mesh.parent !== this.scene) this.scene.attach(mesh);
    mesh.material.color.set(color);
    mesh.position.copy(point).addScaledVector(normal, 0.005 + (this.nextSplat % 12) * 0.0004);
    mesh.lookAt(mesh.position.clone().add(normal));
    mesh.rotateZ(Math.random() * Math.PI * 2);
    mesh.userData.size = 0.035 + Math.random() * 0.035;
    mesh.userData.age = 0;
    mesh.scale.setScalar(mesh.userData.size);
    mesh.visible = true;
    if (parent) parent.attach(mesh);
  }

  clearNear(center, radius) {
    for (const mesh of this.splats) {
      if (mesh.visible && mesh.parent === this.scene && mesh.position.distanceTo(center) < radius) mesh.visible = false;
    }
  }

  clearFrom(parent) {
    for (const mesh of this.splats) {
      if (mesh.parent !== parent) continue;
      this.scene.attach(mesh);
      mesh.visible = false;
    }
  }

  update(dt) {
    for (const mesh of this.splats) {
      if (!mesh.visible) continue;
      mesh.userData.age += dt;
      const fade = SPLAT_LIFE - mesh.userData.age;
      if (fade < 2) mesh.scale.setScalar(mesh.userData.size * Math.max(0, fade / 2));
      if (fade <= 0) mesh.visible = false;
    }
    for (const puff of this.smokes) {
      if (puff.life <= 0) continue;
      puff.life -= dt;
      const age = 1 - puff.life / puff.span;
      puff.velocity.multiplyScalar(1 - dt * 1.5);
      puff.velocity.y += dt * 0.4;
      puff.mesh.position.addScaledVector(puff.velocity, dt);
      puff.mesh.scale.setScalar(puff.size + puff.grow * age);
      puff.mesh.material.opacity = 0.55 * (1 - age);
      puff.mesh.visible = puff.life > 0;
    }
    for (const piece of this.sparks) {
      if (piece.life <= 0) continue;
      piece.life -= dt;
      piece.velocity.y -= GRAVITY * dt;
      piece.mesh.position.addScaledVector(piece.velocity, dt);
      piece.mesh.visible = piece.life > 0;
    }
    for (const flash of this.flashes) {
      if (flash.life <= 0) continue;
      flash.life -= dt;
      const age = 1 - flash.life / flash.span;
      flash.mesh.scale.setScalar((0.15 + age * 1.1) * flash.size);
      flash.mesh.material.opacity = 0.9 * (1 - age);
      flash.mesh.visible = flash.life > 0;
    }
  }
}

function buildRocket(accent = 0xd23b2b, trim = 0xf1eee6) {
  const group = new Group();
  const red = lambert(accent);
  const white = lambert(trim);
  const dark = lambert(0x2c3034);
  rod(group, white, 0.022, 0.022, 0.2, 0, -0.02, 0);
  rod(group, red, 0.0225, 0.0225, 0.04, 0, 0.05, 0);
  const nose = new Mesh(new ConeGeometry(0.022, 0.07, 10), red);
  nose.position.y = 0.115;
  group.add(nose);
  for (let i = 0; i < 3; i++) {
    const fin = new Mesh(new BoxGeometry(0.003, 0.06, 0.02), red);
    const angle = (i / 3) * Math.PI * 2;
    fin.position.set(Math.cos(angle) * 0.03, -0.1, Math.sin(angle) * 0.03);
    fin.rotation.y = -angle;
    group.add(fin);
  }
  rod(group, dark, 0.014, 0.018, 0.012, 0, -0.126, 0);
  const fuse = rod(group, lambert(0x6b4a2b), 0.002, 0.002, 0.03, 0, -0.147, 0, 5);
  const ember = new Mesh(new SphereGeometry(0.006, 6, 4), new MeshBasicMaterial({ color: 0xffa030 }));
  ember.position.y = -0.162;
  ember.visible = false;
  group.add(ember);
  const flame = new Mesh(new ConeGeometry(0.016, 0.09, 8), new MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.85 }));
  flame.rotation.x = Math.PI;
  flame.position.y = -0.18;
  flame.visible = false;
  group.add(flame);
  return { group, fuse, ember, flame };
}

export function makeRideRocket(box) {
  const model = buildRocket(0x7b3fc4, 0xe4dcf2);
  model.group.scale.setScalar(RIDE_SCALE);
  model.fuse.visible = false;
  const tail = new Vector3(0, -0.15, 0);
  const behavior = {
    state: 'idle',
    timer: 0,
    hiss: null,
    reset() {
      this.state = 'idle';
      this.timer = 0;
      model.flame.visible = false;
      this.quiet();
    },
    quiet() {
      this.hiss?.stop();
      this.hiss = null;
    },
    whileHeld(item, hand) {
      if (this.state === 'idle' && hand.trigger > 0.6) this.ignite(item);
      return { turn: hand.turn, curl: { ...HOLD_TOOL, index: 0.6 + hand.trigger * 0.4 } };
    },
    ignite(item) {
      this.state = 'burning';
      this.timer = RIDE_TIME;
      model.flame.visible = true;
      this.hiss = box.sound.loop('thrust', item.mesh.position);
      item.body.wakeUp();
    },
    spoof(item) {
      const point = item.mesh.position.clone();
      this.quiet();
      for (let i = 0; i < 10; i++) {
        const drift = new Vector3(Math.random() - 0.5, Math.random() * 0.5, Math.random() - 0.5).multiplyScalar(0.8);
        box.effects.smoke(point.clone().addScaledVector(drift, 0.1), drift, 0.06 + Math.random() * 0.05, 1 + Math.random() * 0.6, i % 2 ? 0xb89be0 : 0xe4dcf2);
      }
      box.sound.spoof(point);
      if (item.heldBy >= 0) box.release(item.heldBy, false);
      box.hide(item);
      this.state = 'gone';
      this.timer = ROCKET_RESPAWN;
    },
    update(item, dt) {
      if (this.state === 'idle') return;
      this.timer -= dt;
      if (this.state === 'gone') {
        if (this.timer <= 0) box.home(item);
        return;
      }
      this.hiss?.move(item.mesh.position);
      if (this.timer <= 0) {
        this.spoof(item);
        return;
      }
      const nose = UP.clone().applyQuaternion(item.mesh.quaternion);
      model.flame.scale.set(1, 0.8 + Math.random() * 0.5, 1);
      box.effects.smoke(worldOf(item.mesh, tail), nose.clone().multiplyScalar(-0.6), 0.03, 0.9, 0xd2c6e8);
      if (item.heldBy >= 0) {
        box.thrust.addScaledVector(nose, RIDE_PUSH);
        box.haptic(item.heldBy, 0.35, 30);
        return;
      }
      const velocity = item.body.velocity;
      velocity.x += nose.x * 24 * dt;
      velocity.y += nose.y * 24 * dt;
      velocity.z += nose.z * 24 * dt;
    },
  };
  return {
    name: 'purple rocket',
    mesh: model.group,
    shape: new CANNON.Cylinder(0.033 * RIDE_SCALE, 0.033 * RIDE_SCALE, 0.3 * RIDE_SCALE, 8),
    offset: new Vector3(0, -0.02 * RIDE_SCALE, 0),
    mass: 0.4,
    hold: 'fixed',
    grip: fixedGrip(-0.03, 0, -0.03, new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2)),
    grabRadius: 0.16,
    behavior,
    sound: 'light',
  };
}

export function makeRocket(box) {
  const model = buildRocket();
  const tail = new Vector3(0, -0.15, 0);
  const behavior = {
    state: 'idle',
    timer: 0,
    age: 0,
    hiss: null,
    reset(item) {
      this.state = 'idle';
      this.timer = 0;
      model.fuse.visible = true;
      model.ember.visible = false;
      model.flame.visible = false;
      this.stopHiss();
      item.body.collisionResponse = true;
    },
    stopHiss() {
      this.hiss?.stop();
      this.hiss = null;
      this.whistle?.stop();
      this.whistle = null;
    },
    whileHeld(item, hand) {
      if (this.state === 'idle' && hand.trigger > 0.6) this.light(item);
      return { turn: hand.turn, curl: { ...HOLD_TOOL, index: 0.6 + hand.trigger * 0.4 } };
    },
    light(item) {
      this.state = 'lit';
      this.timer = FUSE;
      model.ember.visible = true;
      this.hiss = box.sound.loop('fuse', item.mesh.position);
    },
    release(item) {
      if (this.state === 'lit') this.launch(item);
    },
    launch(item) {
      this.state = 'flying';
      this.age = 0;
      model.fuse.visible = false;
      model.ember.visible = false;
      model.flame.visible = true;
      this.stopHiss();
      this.hiss = box.sound.loop('thrust', item.mesh.position);
      if (item.blastRadius >= HEAVY_BLAST) this.whistle = box.sound.loop('whistle', item.mesh.position);
      item.body.wakeUp();
    },
    collide(item, speed) {
      if (this.state === 'flying' && this.age > (item.boost ? 0.03 : 0.15) && speed > 1.5) this.state = 'boom';
    },
    struck() {
      if (this.state === 'flying') this.state = 'boom';
    },
    sweep(item, dt) {
      const { body } = item;
      const speed = body.velocity.length();
      const from = body.position;
      const to = new CANNON.Vec3(from.x + body.velocity.x * dt * 1.2, from.y + body.velocity.y * dt * 1.2, from.z + body.velocity.z * dt * 1.2);
      const ray = new CANNON.RaycastResult();
      box.physics.raycastClosest(from, to, { collisionFilterMask: 1, skipBackfaces: true }, ray);
      const heading = new Vector3(body.velocity.x, body.velocity.y, body.velocity.z).divideScalar(Math.max(speed, 1e-3));
      const struck = box.hooks.pierce?.(new Vector3(from.x, from.y, from.z), heading, speed * dt * 1.2, 0, item.owner);
      if (!ray.hasHit && !struck) return false;
      if (ray.hasHit && (!struck || ray.distance < struck.distance)) body.position.copy(ray.hitPointWorld);
      else body.position.vadd(new CANNON.Vec3(heading.x * struck.distance, heading.y * struck.distance, heading.z * struck.distance), body.position);
      item.mesh.position.set(body.position.x, body.position.y, body.position.z);
      this.explode(item);
      return true;
    },
    explode(item) {
      const point = item.mesh.position.clone();
      this.stopHiss();
      model.flame.visible = false;
      const heavy = item.blastRadius >= HEAVY_BLAST;
      if (heavy) {
        box.effects.bigExplosion(point);
        box.sound.bigBoom(point);
      } else {
        box.effects.explosion(point);
        if (item.blastRadius > 3) box.effects.explosion(point.clone().add(new Vector3(0, 0.5, 0)));
        box.sound.boom(point);
      }
      box.blast(point, item.blastRadius ?? 2.6, heavy ? 14 : 6, item.owner, item.blastDamage ?? 1);
      item.owner = null;
      box.hide(item);
      this.state = 'gone';
      this.timer = ROCKET_RESPAWN;
    },
    update(item, dt) {
      if (this.state === 'idle') return;
      if (this.state === 'gone') {
        this.timer -= dt;
        if (this.timer > 0) return;
        if (item.temporary) box.discarded.push(item);
        else box.home(item);
        return;
      }
      this.hiss?.move(item.mesh.position);
      this.whistle?.move(item.mesh.position);
      const tailPoint = worldOf(item.mesh, tail);
      if (this.state === 'lit') {
        this.timer -= dt;
        model.fuse.scale.y = Math.max(0.05, this.timer / FUSE);
        model.ember.position.y = -0.132 - 0.03 * model.fuse.scale.y;
        if (Math.random() < 0.5) box.effects.spark(worldOf(item.mesh, model.ember.position), 1, 0.8);
        if (this.timer > 0) return;
        const side = item.heldBy;
        this.state = 'boom';
        box.haptic(side, 1, 200);
        box.release(side, false);
        this.explode(item);
        return;
      }
      if (this.state === 'boom') {
        this.explode(item);
        return;
      }
      this.age += dt;
      const nose = UP.clone().applyQuaternion(item.mesh.quaternion);
      if (item.boost && this.sweep(item, dt)) return;
      if (this.age < BURN) {
        const push = 24 * (item.boost || 1) * dt;
        const velocity = item.body.velocity;
        velocity.x += nose.x * push;
        velocity.y += nose.y * push;
        velocity.z += nose.z * push;
        model.flame.scale.set(1, 0.8 + Math.random() * 0.5, 1);
        box.effects.smoke(tailPoint, nose.clone().multiplyScalar(-0.6), 0.025, 0.9);
      } else {
        model.flame.visible = false;
        this.hiss?.stop();
        this.hiss = null;
      }
      const heading = new Vector3(item.body.velocity.x, item.body.velocity.y, item.body.velocity.z);
      if (heading.lengthSq() > 4) {
        const turn = new Quaternion().setFromUnitVectors(nose, heading.normalize());
        const angle = 2 * Math.acos(Math.min(1, Math.abs(turn.w)));
        const axis = new Vector3(turn.x, turn.y, turn.z);
        if (axis.lengthSq() > 1e-8) item.body.angularVelocity.copy(toVec(axis.normalize().multiplyScalar(Math.sign(turn.w) * angle * 8)));
      }
      if (this.age > FLIGHT) this.explode(item);
    },
  };
  return {
    name: 'rocket',
    mesh: model.group,
    shape: new CANNON.Cylinder(0.033, 0.033, 0.3, 8),
    offset: new Vector3(0, -0.02, 0),
    mass: 0.25,
    hold: 'fixed',
    grip: fixedGrip(-0.03, 0, -0.03, new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2)),
    grabRadius: 0.14,
    behavior,
    sound: 'light',
  };
}

function buildPaintGun() {
  const group = new Group();
  const body = lambert(0x2f7f6a);
  const dark = lambert(0x1b1d1f);
  const handle = new Group();
  handle.rotation.x = -0.28;
  group.add(handle);
  block(handle, dark, 0.03, 0.1, 0.045, 0, -0.012, 0.006);
  block(group, body, 0.04, 0.05, 0.17, 0, 0.045, -0.055);
  rod(group, dark, 0.012, 0.014, 0.06, 0, 0.05, -0.165, 10).rotation.x = Math.PI / 2;
  block(group, dark, 0.006, 0.03, 0.006, 0, 0.007, -0.04);
  const tank = new Mesh(new SphereGeometry(0.035, 12, 10), lambert(PAINT_COLORS[0]));
  tank.position.set(0, 0.1, -0.035);
  group.add(tank);
  rod(group, dark, 0.012, 0.012, 0.02, 0, 0.074, -0.035, 8);
  const muzzle = new Vector3(0, 0.05, -0.2);
  return { group, tank, muzzle };
}

export function makePaintGun(box) {
  const model = buildPaintGun();
  const behavior = {
    color: 0,
    cooldown: 0,
    thumbDown: false,
    whileHeld(item, hand, side, dt) {
      this.cooldown -= dt;
      if (hand.thumb && !this.thumbDown) {
        this.color = (this.color + 1) % PAINT_COLORS.length;
        model.tank.material.color.set(PAINT_COLORS[this.color]);
        box.sound.click();
      }
      this.thumbDown = hand.thumb;
      if (hand.trigger > 0.6 && this.cooldown <= 0) {
        this.cooldown = PAINT_INTERVAL;
        item.mesh.updateMatrixWorld();
        const origin = worldOf(item.mesh, model.muzzle);
        const direction = FORWARD.clone().applyQuaternion(item.mesh.quaternion);
        direction.x += (Math.random() - 0.5) * 0.03;
        direction.y += (Math.random() - 0.5) * 0.03;
        direction.z += (Math.random() - 0.5) * 0.03;
        direction.normalize();
        box.paint.fire(origin, direction.multiplyScalar(PAINT_SPEED), PAINT_COLORS[this.color]);
        box.sound.paintShot(origin);
        box.haptic(side, 0.25, 20);
      }
      return { turn: hand.turn, curl: { ...HOLD_TOOL, index: 0.35 + hand.trigger * 0.45, thumb: 0.75 } };
    },
  };
  return {
    name: 'paint gun',
    mesh: model.group,
    shape: new CANNON.Box(new CANNON.Vec3(0.022, 0.065, 0.11)),
    offset: new Vector3(0, 0.035, -0.07),
    mass: 0.6,
    hold: 'fixed',
    grip: fixedGrip(-0.033, 0, -0.032),
    grabRadius: 0.13,
    behavior,
    sound: 'plastic',
  };
}

export class PaintBalls {
  constructor(scene, box) {
    this.box = box;
    this.balls = [];
    const shape = new SphereGeometry(0.012, 8, 6);
    for (let i = 0; i < 24; i++) {
      const mesh = new Mesh(shape, new MeshBasicMaterial({ color: 0xffffff }));
      mesh.visible = false;
      scene.add(mesh);
      this.balls.push({ mesh, velocity: new Vector3(), life: 0, color: 0 });
    }
    this.ray = new CANNON.RaycastResult();
  }

  fire(origin, velocity, color) {
    const ball = this.balls.find((candidate) => candidate.life <= 0) || this.balls[0];
    ball.life = 2.5;
    ball.color = color;
    ball.velocity.copy(velocity);
    ball.mesh.position.copy(origin);
    ball.mesh.material.color.set(color);
    ball.mesh.visible = true;
  }

  update(dt) {
    for (const ball of this.balls) {
      if (ball.life <= 0) continue;
      ball.life -= dt;
      ball.velocity.y -= GRAVITY * dt;
      const from = ball.mesh.position;
      const step = ball.velocity.clone().multiplyScalar(dt);
      const length = step.length();
      const to = from.clone().add(step);
      const direction = step.clone().divideScalar(length);
      const struck = this.box.hooks.paint?.(from, direction, length) || null;
      this.ray.reset();
      this.box.physics.raycastClosest(toVec(from), toVec(to), { collisionFilterMask: 1, skipBackfaces: true }, this.ray);
      const wallAt = this.ray.hasHit ? this.ray.distance : Infinity;
      if (struck && struck.distance < wallAt) {
        const point = from.clone().addScaledVector(direction, struck.distance);
        this.box.effects.splat(point, direction.clone().negate(), ball.color, struck.parent);
        this.box.sound.splat(point);
        ball.life = 0;
      } else if (this.ray.hasHit) {
        const point = new Vector3(this.ray.hitPointWorld.x, this.ray.hitPointWorld.y, this.ray.hitPointWorld.z);
        const normal = new Vector3(this.ray.hitNormalWorld.x, this.ray.hitNormalWorld.y, this.ray.hitNormalWorld.z);
        const item = this.box.itemOf(this.ray.body);
        this.box.effects.splat(point, normal, ball.color, item ? item.mesh : null);
        this.box.sound.splat(point);
        ball.life = 0;
      } else {
        from.copy(to);
      }
      ball.mesh.visible = ball.life > 0;
    }
  }
}

function buildWrench() {
  const group = new Group();
  const steel = lambert(0x9aa1a6);
  const grip = lambert(0xc0283a);
  rod(group, grip, 0.016, 0.016, 0.13, 0, -0.01, 0, 8);
  rod(group, steel, 0.012, 0.012, 0.16, 0, 0.13, 0, 8);
  block(group, steel, 0.075, 0.03, 0.03, 0.015, 0.22, 0);
  block(group, steel, 0.025, 0.05, 0.03, -0.012, 0.25, 0);
  block(group, steel, 0.025, 0.05, 0.03, 0.042, 0.25, 0);
  rod(group, steel, 0.012, 0.012, 0.03, 0.015, 0.19, 0, 8);
  return group;
}

function buildPipe() {
  const group = new Group();
  const metal = lambert(0x6f7a72);
  const tape = lambert(0x1b1d1f);
  rod(group, tape, 0.019, 0.019, 0.16, 0, -0.01, 0, 10);
  rod(group, metal, 0.016, 0.016, 0.6, 0, 0.12, 0, 10);
  rod(group, metal, 0.024, 0.024, 0.05, 0, 0.405, 0, 10);
  return group;
}

function meleeBehavior(tipLocal, multiplier) {
  return {
    melee: { multiplier, radius: 0.06 },
    tip: new Vector3(),
    tipVelocity: new Vector3(),
    tracked: false,
    grab() {
      this.tracked = false;
    },
    whileHeld(item, hand, side, dt) {
      item.mesh.updateMatrixWorld();
      const tip = worldOf(item.mesh, tipLocal);
      if (this.tracked) this.tipVelocity.copy(tip).sub(this.tip).divideScalar(Math.max(dt, 1e-3));
      else this.tipVelocity.set(0, 0, 0);
      this.tip.copy(tip);
      this.tracked = true;
      return { turn: hand.turn, curl: HOLD_TOOL };
    },
  };
}

const TOOL_TILT = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -0.55);

export function makeWrench() {
  return {
    name: 'wrench',
    mesh: buildWrench(),
    shape: new CANNON.Box(new CANNON.Vec3(0.03, 0.15, 0.018)),
    offset: new Vector3(0.01, 0.11, 0),
    mass: 1.2,
    hold: 'fixed',
    grip: fixedGrip(-0.033, 0, -0.03, TOOL_TILT),
    grabRadius: 0.13,
    behavior: meleeBehavior(new Vector3(0.015, 0.24, 0), 1.8),
    standHeight: 0.29,
    respawnAfter: 25,
    sound: 'metal',
  };
}

export function makePipe() {
  return {
    name: 'pipe',
    mesh: buildPipe(),
    shape: new CANNON.Cylinder(0.022, 0.022, 0.52, 8),
    offset: new Vector3(0, 0.17, 0),
    mass: 1.6,
    hold: 'fixed',
    grip: fixedGrip(-0.033, 0, -0.03, TOOL_TILT),
    grabRadius: 0.13,
    behavior: meleeBehavior(new Vector3(0, 0.41, 0), 2.2),
    standHeight: 0.44,
    respawnAfter: 25,
    sound: 'metal',
  };
}

const GRENADE_FUSE = 3;

function buildGrenade() {
  const group = new Group();
  const body = new Mesh(new SphereGeometry(0.03, 12, 10), lambert(0x4f5a2e));
  body.scale.y = 1.15;
  group.add(body);
  for (let i = 0; i < 3; i++) {
    const band = new Mesh(new CylinderGeometry(0.0305, 0.0305, 0.004, 12), lambert(0x3c4422));
    band.position.y = -0.015 + i * 0.015;
    group.add(band);
  }
  rod(group, lambert(0x2c3034), 0.011, 0.013, 0.018, 0, 0.041, 0, 8);
  const spoon = block(group, lambert(0x8e979c), 0.008, 0.05, 0.004, 0.014, 0.025, 0.028);
  spoon.rotation.x = 0.25;
  const pin = new Group();
  const ring = new Mesh(new TorusGeometry(0.011, 0.002, 4, 12), lambert(0xc3c8ca));
  ring.rotation.y = Math.PI / 2;
  ring.position.set(0.02, 0.045, 0);
  pin.add(ring);
  block(pin, lambert(0xc3c8ca), 0.012, 0.003, 0.003, 0.011, 0.045, 0);
  group.add(pin);
  return { group, pin, spoon, ring: ring.position.clone() };
}

export function makeGrenade(box) {
  const model = buildGrenade();
  const behavior = {
    state: 'safe',
    timer: 0,
    ring: model.ring,
    reset() {
      this.state = 'safe';
      model.pin.visible = true;
      model.spoon.visible = true;
    },
    ringPoint(item) {
      item.mesh.updateMatrixWorld();
      return worldOf(item.mesh, model.ring);
    },
    pull(item, side) {
      if (this.state !== 'safe') return;
      this.state = 'armed';
      model.pin.visible = false;
      box.sound.mechanism(side, 'dry');
      box.haptic(side, 0.4, 30);
      box.haptic(item.heldBy, 0.3, 20);
    },
    whileHeld(item, hand) {
      return { turn: hand.turn, curl: HOLD_TOOL };
    },
    release(item, side) {
      if (this.state !== 'armed') return;
      this.state = 'fuse';
      this.timer = GRENADE_FUSE;
      model.spoon.visible = false;
      box.sound.mechanism(side, 'slideForward');
    },
    update(item, dt) {
      if (this.state === 'gone') {
        box.discarded.push(item);
        return;
      }
      if (this.state !== 'fuse') return;
      this.timer -= dt;
      if (this.timer > 0) return;
      const point = item.mesh.position.clone();
      box.effects.explosion(point);
      box.effects.explosion(point.clone().add(new Vector3(0, 0.3, 0)));
      box.sound.boom(point);
      box.blast(point, 4, 8, item.owner);
      item.owner = null;
      box.hide(item);
      this.state = 'gone';
    },
  };
  return {
    name: 'grenade',
    mesh: model.group,
    shape: new CANNON.Sphere(0.032),
    mass: 0.4,
    hold: 'fixed',
    grip: fixedGrip(-0.03, 0, -0.03),
    grabRadius: 0.1,
    behavior,
    sound: 'metal',
  };
}

const KNIFE_STICK_TIME = 8;

function buildKnife() {
  const group = new Group();
  const steel = lambert(0xc3c8ca);
  const handle = lambert(0x1b1d1f);
  block(group, handle, 0.014, 0.022, 0.09, 0, 0, 0.03);
  block(group, lambert(0x8e979c), 0.016, 0.03, 0.008, 0, 0, -0.019);
  const blade = new Mesh(new ConeGeometry(0.014, 0.13, 4), steel);
  blade.rotation.x = -Math.PI / 2;
  blade.rotation.y = Math.PI / 4;
  blade.scale.set(0.35, 1, 1);
  blade.position.z = -0.088;
  group.add(blade);
  return group;
}

export function makeKnife(box) {
  const behavior = {
    state: 'idle',
    timer: 0,
    damage: 35,
    reset() {
      this.state = 'idle';
      this.timer = 0;
    },
    release(item) {
      if (item.body.velocity.length() > 3) {
        this.state = 'flying';
        item.body.angularVelocity.setZero();
      }
    },
    collide(item, speed) {
      if (this.state === 'flying' && speed > 1.5) this.state = 'stick';
    },
    struck(item, group) {
      this.embed(item, group);
    },
    embed(item, group) {
      box.hide(item);
      item.hidden = false;
      item.mesh.visible = true;
      item.embedded = true;
      group.attach(item.mesh);
      this.state = 'stuck';
      this.timer = KNIFE_STICK_TIME;
    },
    update(item, dt) {
      if (this.state === 'stuck') {
        this.timer -= dt;
        if (this.timer <= 0) box.home(item);
        return;
      }
      if (this.state === 'stick') {
        const { body } = item;
        body.type = CANNON.Body.KINEMATIC;
        body.velocity.setZero();
        body.angularVelocity.setZero();
        this.state = 'stuck';
        this.timer = KNIFE_STICK_TIME;
        return;
      }
      if (this.state !== 'flying') return;
      const velocity = new Vector3(item.body.velocity.x, item.body.velocity.y, item.body.velocity.z);
      const speed = velocity.length();
      if (speed < 2) {
        this.state = 'idle';
        return;
      }
      const heading = velocity.clone().divideScalar(speed);
      const turn = new Quaternion().setFromUnitVectors(FORWARD, heading);
      item.body.quaternion.set(turn.x, turn.y, turn.z, turn.w);
      item.body.angularVelocity.setZero();
      const target = box.hooks.target?.(item.mesh.position, heading, speed * dt + 0.1);
      if (target) {
        item.mesh.position.addScaledVector(heading, target.distance);
        item.mesh.quaternion.copy(turn);
        this.embed(item, target.parent);
      }
    },
  };
  return {
    name: 'knife',
    mesh: buildKnife(),
    shape: new CANNON.Box(new CANNON.Vec3(0.01, 0.015, 0.11)),
    offset: new Vector3(0, 0, -0.035),
    mass: 0.25,
    hold: 'fixed',
    grip: fixedGrip(-0.033, 0, -0.015),
    grabRadius: 0.1,
    behavior,
    respawnAfter: 15,
    sound: 'metal',
  };
}

export function buildKnifeBlock() {
  const group = new Group();
  const wood = lambert(0x8a5d36);
  block(group, wood, 0.16, 0.08, 0.1, 0, 0.04, 0);
  block(group, lambert(0x6b4a2b), 0.17, 0.012, 0.11, 0, 0.086, 0);
  return group;
}

const BOW_HALF = 0.55;
const BOW_REST = 0.1;

function buildBow() {
  const group = new Group();
  const limb = lambert(0x6b4a2b);
  const grip = lambert(0x1b1d1f);
  block(group, grip, 0.03, 0.12, 0.035, 0, 0, 0);
  const steps = 7;
  for (const sign of [-1, 1]) {
    for (let i = 0; i < steps; i++) {
      const a = (i + 0.5) / steps;
      const b = (i + 1.5) / steps;
      const y0 = sign * (0.06 + a * (BOW_HALF - 0.06));
      const y1 = sign * (0.06 + Math.min(1, b) * (BOW_HALF - 0.06));
      const z0 = BOW_REST * Math.pow(Math.abs(y0) / BOW_HALF, 2) - 0.02;
      const z1 = BOW_REST * Math.pow(Math.abs(y1) / BOW_HALF, 2) - 0.02;
      const length = Math.hypot(y1 - y0, z1 - z0) + 0.01;
      const piece = block(group, limb, 0.024 - a * 0.01, length, 0.016, 0, (y0 + y1) / 2, (z0 + z1) / 2);
      piece.rotation.x = Math.atan2(z1 - z0, y1 - y0);
    }
  }
  const strings = [0, 1].map(() => {
    const geometry = new CylinderGeometry(0.0015, 0.0015, 1, 4);
    geometry.translate(0, 0.5, 0);
    const mesh = new Mesh(geometry, lambert(0xf1eee6));
    group.add(mesh);
    return mesh;
  });
  const tips = [new Vector3(0, BOW_HALF, BOW_REST - 0.02), new Vector3(0, -BOW_HALF, BOW_REST - 0.02)];
  return { group, strings, tips };
}

export function makeBow(box) {
  const model = buildBow();
  const nock = new Vector3(0, 0, BOW_REST - 0.02);
  const pull = (point) => {
    model.strings.forEach((mesh, index) => {
      const direction = point.clone().sub(model.tips[index]);
      const length = direction.length();
      mesh.position.copy(model.tips[index]);
      mesh.scale.set(1, length, 1);
      mesh.quaternion.setFromUnitVectors(UP, direction.divideScalar(length));
    });
  };
  pull(nock);
  const behavior = {
    nock,
    pull,
    orient(item, hand, side) {
      return box.archery.aim(side, hand);
    },
    whileHeld(item) {
      return { turn: item.mesh.quaternion.clone(), curl: HOLD_TOOL };
    },
    release(item, side) {
      box.archery.bowDropped(side);
      pull(nock);
    },
    reset() {
      pull(nock);
    },
  };
  return {
    name: 'bow',
    mesh: model.group,
    shape: new CANNON.Box(new CANNON.Vec3(0.02, BOW_HALF, 0.06)),
    offset: new Vector3(0, 0, 0.03),
    mass: 0.6,
    hold: 'fixed',
    grip: fixedGrip(-0.03, 0, -0.01),
    grabRadius: 0.13,
    behavior,
    respawnAfter: 25,
    sound: 'knock',
  };
}

const LAUNCH_SPEED = 32;
const LOAD_REACH = 0.15;

export function buildLauncher() {
  const group = new Group();
  const tube = lambert(0x4f5a2e);
  const dark = lambert(0x1b1d1f);
  const handle = new Group();
  handle.rotation.x = -0.25;
  group.add(handle);
  block(handle, dark, 0.03, 0.1, 0.045, 0, -0.01, 0.006);
  block(group, dark, 0.006, 0.03, 0.006, 0, 0.006, -0.04);
  block(group, dark, 0.006, 0.006, 0.05, 0, -0.012, -0.05);
  block(group, dark, 0.03, 0.03, 0.12, 0, 0.035, -0.03);
  rod(group, tube, 0.045, 0.045, 0.9, 0, 0.085, -0.1, 14).rotation.x = Math.PI / 2;
  rod(group, dark, 0.055, 0.05, 0.06, 0, 0.085, -0.56, 14).rotation.x = Math.PI / 2;
  rod(group, dark, 0.05, 0.058, 0.07, 0, 0.085, 0.37, 14).rotation.x = Math.PI / 2;
  block(group, dark, 0.012, 0.04, 0.02, 0, 0.145, -0.2);
  block(group, dark, 0.03, 0.03, 0.012, 0, 0.145, 0.05);
  const loaded = new Mesh(new ConeGeometry(0.03, 0.07, 10), lambert(0xd23b2b));
  loaded.rotation.x = -Math.PI / 2;
  loaded.position.set(0, 0.085, -0.6);
  loaded.visible = false;
  group.add(loaded);
  return { group, loaded, muzzle: new Vector3(0, 0.085, -0.62), back: new Vector3(0, 0.085, 0.42) };
}

export function makeLauncher(box) {
  const model = buildLauncher();
  const behavior = {
    loaded: false,
    triggerDown: false,
    muzzle: model.muzzle,
    reset() {
      this.loaded = false;
      model.loaded.visible = false;
    },
    reload() {
      if (this.loaded) return false;
      this.loaded = true;
      model.loaded.visible = true;
      box.sound.mechanism(1, 'magIn');
      return true;
    },
    load(item, side) {
      const other = box.held[1 - side];
      if (this.loaded || other?.name !== 'rocket' || other.behavior.state !== 'idle') return;
      item.mesh.updateMatrixWorld();
      if (other.mesh.position.distanceTo(worldOf(item.mesh, model.muzzle)) > LOAD_REACH) return;
      box.discard(other);
      this.loaded = true;
      model.loaded.visible = true;
      box.sound.mechanism(1 - side, 'magIn');
      box.haptic(side, 0.4, 40);
      box.haptic(1 - side, 0.4, 40);
    },
    whileHeld(item, hand, side) {
      this.load(item, side);
      const down = hand.trigger > (this.triggerDown ? 0.4 : 0.75);
      if (down && !this.triggerDown) this.fire(item, side);
      this.triggerDown = down;
      return { turn: hand.turn, curl: { ...HOLD_TOOL, index: 0.35 + hand.trigger * 0.45, thumb: 0.75 } };
    },
    fire(item, side) {
      if (!this.loaded) {
        box.sound.mechanism(side, 'dry');
        return;
      }
      this.loaded = false;
      model.loaded.visible = false;
      item.mesh.updateMatrixWorld();
      const forward = FORWARD.clone().applyQuaternion(item.mesh.quaternion);
      const muzzle = worldOf(item.mesh, model.muzzle);
      box.launchRocket(muzzle.addScaledVector(forward, 0.2), forward, LAUNCH_SPEED);
      const back = worldOf(item.mesh, model.back);
      for (let i = 0; i < 6; i++) {
        const drift = forward.clone().multiplyScalar(-1.5 - Math.random() * 1.5).add(new Vector3(Math.random() - 0.5, Math.random() - 0.3, Math.random() - 0.5));
        box.effects.smoke(back, drift, 0.05 + Math.random() * 0.04, 1 + Math.random() * 0.5);
      }
      box.sound.shot('shotgun', side);
      box.haptic(side, 1, 120);
    },
  };
  return {
    name: 'launcher',
    mesh: model.group,
    shape: new CANNON.Box(new CANNON.Vec3(0.055, 0.09, 0.5)),
    offset: new Vector3(0, 0.04, -0.1),
    mass: 3,
    hold: 'fixed',
    grip: fixedGrip(-0.033, 0, -0.032),
    grabRadius: 0.14,
    behavior,
    respawnAfter: 25,
    sound: 'metal',
  };
}
