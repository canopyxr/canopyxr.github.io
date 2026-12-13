import * as CANNON from 'cannon-es';
import {
  Group, Mesh, BoxGeometry, CylinderGeometry, ConeGeometry, SphereGeometry, CircleGeometry, PlaneGeometry,
  MeshLambertMaterial, MeshBasicMaterial, PerspectiveCamera, WebGLRenderTarget, Vector3, Quaternion, Euler,
} from 'three';
import { HIDDEN_IN_FIRST_PERSON } from './avatar.js';

const GRAVITY = 9.8;
const UP = new Vector3(0, 1, 0);
const FORWARD = new Vector3(0, 0, -1);
const FUSE = 1.5;
const BURN = 1.3;
const FLIGHT = 2.6;
const ROCKET_RESPAWN = 4;
const PAINT_COLORS = [0xe23a3a, 0xf2c230, 0x2f7de0, 0x3fbf55, 0xe85fb0, 0xf4f2ec];
const PAINT_SPEED = 16;
const PAINT_INTERVAL = 0.16;
const SPLAT_LIFE = 45;
export const HOLD_TOOL = { thumb: 0.8, index: 0.9, grip: 1 };
const HOLD_REMOTE = { thumb: 0.55, index: 0.55, grip: 0.9 };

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
      this.flashes.push({ mesh, life: 0, size: 1 });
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
    flash.mesh.position.copy(position);
    flash.mesh.visible = true;
    for (let i = 0; i < 12; i++) {
      const drift = new Vector3(Math.random() - 0.5, Math.random() * 0.6, Math.random() - 0.5).multiplyScalar(1.6);
      this.smoke(position.clone().addScaledVector(drift, 0.15), drift, 0.12 + Math.random() * 0.08, 1.4 + Math.random() * 0.8, i % 3 ? 0x8f8f8a : 0x5d5b57);
    }
    this.spark(position, 24, 7);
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
      const age = 1 - flash.life / 0.25;
      flash.mesh.scale.setScalar(0.15 + age * 1.1);
      flash.mesh.material.opacity = 0.9 * (1 - age);
      flash.mesh.visible = flash.life > 0;
    }
  }
}

function buildRocket() {
  const group = new Group();
  const red = lambert(0xd23b2b);
  const white = lambert(0xf1eee6);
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
      item.body.wakeUp();
    },
    collide(item, speed) {
      if (this.state === 'flying' && this.age > 0.15 && speed > 1.5) this.state = 'boom';
    },
    explode(item) {
      const point = item.mesh.position.clone();
      this.stopHiss();
      model.flame.visible = false;
      box.effects.explosion(point);
      box.sound.boom(point);
      box.blast(point, 2.6, 6);
      box.hide(item);
      this.state = 'gone';
      this.timer = ROCKET_RESPAWN;
    },
    update(item, dt) {
      if (this.state === 'idle') return;
      if (this.state === 'gone') {
        this.timer -= dt;
        if (this.timer <= 0) box.home(item);
        return;
      }
      this.hiss?.move(item.mesh.position);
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
      if (this.age < BURN) {
        const velocity = item.body.velocity;
        velocity.x += nose.x * 24 * dt;
        velocity.y += nose.y * 24 * dt;
        velocity.z += nose.z * 24 * dt;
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
    shape: new CANNON.Cylinder(0.03, 0.03, 0.3, 8),
    offset: new Vector3(0, -0.02, 0),
    mass: 0.25,
    hold: 'fixed',
    grip: fixedGrip(-0.03, 0, -0.03, new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2)),
    grabRadius: 0.14,
    behavior,
    sound: 'light',
  };
}

function buildDrone() {
  const group = new Group();
  const body = lambert(0x2c3034);
  const accent = lambert(0xf2c230);
  block(group, body, 0.08, 0.035, 0.11, 0, 0, 0);
  block(group, accent, 0.05, 0.008, 0.06, 0, 0.021, 0.01);
  const rotors = [];
  for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const arm = block(group, body, 0.012, 0.01, 0.1, x * 0.045, 0.004, z * 0.045);
    arm.rotation.y = x * z > 0 ? -Math.PI / 4 : Math.PI / 4;
    rod(group, body, 0.012, 0.012, 0.03, x * 0.08, 0.012, z * 0.08, 8);
    const rotor = new Group();
    rotor.position.set(x * 0.08, 0.03, z * 0.08);
    block(rotor, lambert(0x8e979c), 0.1, 0.003, 0.012, 0, 0, 0);
    group.add(rotor);
    rotors.push(rotor);
  }
  for (const x of [-1, 1]) block(group, body, 0.008, 0.03, 0.09, x * 0.03, -0.03, 0);
  const lens = rod(group, lambert(0x0d0f11), 0.012, 0.012, 0.012, 0, -0.004, -0.058, 10);
  lens.rotation.x = Math.PI / 2;
  const light = new Mesh(new SphereGeometry(0.005, 6, 4), new MeshBasicMaterial({ color: 0x3a3d40 }));
  light.position.set(0, 0.01, 0.057);
  group.add(light);
  return { group, rotors, light };
}

export function makeDrone(box) {
  const model = buildDrone();
  const camera = new PerspectiveCamera(75, 4 / 3, 0.05, 90);
  camera.position.set(0, -0.004, -0.07);
  camera.rotation.x = -0.2;
  camera.layers.enable(HIDDEN_IN_FIRST_PERSON);
  model.group.add(camera);
  const view = new WebGLRenderTarget(320, 240);
  let yaw = 0;
  const behavior = {
    camera,
    view,
    hum: null,
    spin: 0,
    powered: false,
    reset() {
      yaw = 0;
      this.setPower(false, null);
    },
    setPower(on, item) {
      if (on === this.powered) return;
      this.powered = on;
      model.light.material.color.set(on ? 0x50e060 : 0x3a3d40);
      if (on) {
        this.hum = box.sound.loop('hum', item.mesh.position);
        yaw = new Euler().setFromQuaternion(item.mesh.quaternion, 'YXZ').y;
      } else {
        this.hum?.stop();
        this.hum = null;
      }
    },
    update(item, dt) {
      const remote = box.remote;
      const hand = remote && remote.heldBy >= 0 ? box.hands[remote.heldBy] : null;
      const on = Boolean(hand) && item.heldBy < 0 && !item.hidden;
      this.setPower(on, item);
      this.spin = on ? Math.min(1, this.spin + dt * 3) : Math.max(0, this.spin - dt * 1.5);
      for (const [index, rotor] of model.rotors.entries()) rotor.rotation.y += (index % 2 ? 1 : -1) * this.spin * 60 * dt;
      if (!on) return;
      const { body } = item;
      body.wakeUp();
      yaw -= hand.stickX * 2.2 * dt;
      const forward = FORWARD.clone().applyAxisAngle(UP, yaw);
      const climb = hand.trigger * 2.6 - (hand.thumb ? 2.2 : 0);
      const push = -hand.stickY * 4.5;
      const want = forward.multiplyScalar(push);
      want.y = climb;
      const blend = Math.min(1, dt * 5);
      body.velocity.x += (want.x - body.velocity.x) * blend;
      body.velocity.z += (want.z - body.velocity.z) * blend;
      body.velocity.y += (want.y - body.velocity.y) * blend + GRAVITY * dt;
      const tilt = new Quaternion().setFromEuler(new Euler(-push * 0.05, yaw, 0, 'YXZ'));
      body.quaternion.set(tilt.x, tilt.y, tilt.z, tilt.w);
      body.angularVelocity.setZero();
      this.hum.move(item.mesh.position);
      this.hum.pitch(0.85 + Math.abs(climb) * 0.08 + Math.abs(push) * 0.04);
    },
  };
  return {
    name: 'drone',
    mesh: model.group,
    shape: new CANNON.Box(new CANNON.Vec3(0.12, 0.045, 0.12)),
    offset: new Vector3(0, 0, 0),
    mass: 0.5,
    hold: 'fixed',
    grip: fixedGrip(0, 0.065, -0.03),
    grabRadius: 0.15,
    behavior,
    sound: 'plastic',
  };
}

export function makeRemote(box, drone) {
  const group = new Group();
  const shell = lambert(0x3a3d40);
  const dark = lambert(0x1b1d1f);
  const casing = new Group();
  group.add(casing);
  block(casing, shell, 0.14, 0.022, 0.085, 0, 0, 0);
  for (const x of [-1, 1]) {
    block(casing, shell, 0.03, 0.022, 0.05, x * 0.07, -0.004, 0.025);
    rod(casing, dark, 0.006, 0.006, 0.014, x * 0.05, 0.018, 0.022, 8);
    const cap = new Mesh(new SphereGeometry(0.009, 8, 6), dark);
    cap.position.set(x * 0.05, 0.026, 0.022);
    casing.add(cap);
  }
  rod(casing, lambert(0x8e979c), 0.002, 0.002, 0.08, 0.06, 0.05, -0.04, 5).rotation.x = -0.4;
  block(casing, dark, 0.072, 0.003, 0.056, 0, 0.0115, -0.012);
  const screen = new Mesh(new PlaneGeometry(0.064, 0.048), new MeshBasicMaterial({ map: drone.behavior.view.texture }));
  screen.rotation.x = -Math.PI / 2;
  screen.position.set(0, 0.0135, -0.012);
  screen.visible = false;
  casing.add(screen);
  const behavior = {
    screen,
    whileHeld(item, hand) {
      screen.visible = true;
      return { turn: hand.turn, curl: HOLD_REMOTE };
    },
    release() {
      screen.visible = false;
    },
    reset() {
      screen.visible = false;
    },
  };
  return {
    name: 'remote',
    mesh: group,
    shape: new CANNON.Box(new CANNON.Vec3(0.085, 0.015, 0.045)),
    offset: new Vector3(0, 0, 0.005),
    mass: 0.25,
    hold: 'fixed',
    grip: fixedGrip(-0.045, 0.035, -0.06, new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 0.75)),
    grabRadius: 0.13,
    behavior,
    sound: 'plastic',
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
