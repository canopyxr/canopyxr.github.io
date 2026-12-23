import {
  Group, Object3D, Mesh, BoxGeometry, CylinderGeometry, ConeGeometry, SphereGeometry, TorusGeometry, MeshLambertMaterial, MeshBasicMaterial,
  Vector3, Color, SRGBColorSpace,
} from 'three';
import { HATS, ANTENNAS, EYE_COLORS, buildEyes } from './cosmetics.js';

export const HIDDEN_IN_FIRST_PERSON = 3;

const steel = new MeshLambertMaterial({ color: 0x8e979c, flatShading: true });
const plate = new MeshLambertMaterial({ color: 0xc3c8ca, flatShading: true });
const joint = new MeshLambertMaterial({ color: 0x2c3034, flatShading: true });
const glass = new MeshLambertMaterial({ color: 0x0d0f11 });
const glow = new MeshBasicMaterial({ color: 0xff2414 });
const tipGlow = new MeshBasicMaterial({ color: 0xff2414 });
const shell = new MeshLambertMaterial({ color: 0xb02a22, flatShading: true });
const brass = new MeshLambertMaterial({ color: 0xc89a3e, flatShading: true });
const olive = new MeshLambertMaterial({ color: 0x4f5a2e, flatShading: true });
const wood = new MeshLambertMaterial({ color: 0x9a6a3c, flatShading: true });
const fletch = new MeshLambertMaterial({ color: 0xe8e2d4, flatShading: true });
const GLOW_OFF = new Color(0x2a2d30);

const UP = new Vector3(0, 1, 0);
const WRIST = new Vector3(0, 0, 0.073);
const scratch = new Vector3();
const forward = new Vector3();
const headUp = new Vector3();

function part(geometry, material, x = 0, y = 0, z = 0) {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  return mesh;
}

function segment(radiusTop, radiusBottom) {
  const geometry = new CylinderGeometry(radiusTop, radiusBottom, 1, 6, 1);
  geometry.translate(0, 0.5, 0);
  return new Mesh(geometry, steel);
}

function buildHead() {
  const head = new Group();
  head.add(part(new BoxGeometry(0.2, 0.19, 0.2), steel));
  head.add(part(new BoxGeometry(0.16, 0.06, 0.02), glass, 0, 0.018, -0.108));
  for (const side of [-1, 1]) {
    const ear = part(new CylinderGeometry(0.035, 0.035, 0.024, 10), joint, side * 0.11, 0.005, 0);
    ear.rotation.z = Math.PI / 2;
    head.add(ear);
  }
  for (let i = 0; i < 4; i++) {
    head.add(part(new BoxGeometry(0.08, 0.007, 0.012), joint, 0, -0.035 - i * 0.014, -0.104));
  }
  head.add(part(new BoxGeometry(0.21, 0.018, 0.21), plate, 0, 0.104, 0));
  const eyes = buildEyes(glow);
  head.add(...eyes);
  const hat = new Group();
  const antenna = new Group();
  head.add(hat, antenna);
  hideFromSelf(head);
  return { head, eyes, hat, antenna };
}

function hideFromSelf(object) {
  object.traverse((piece) => piece.layers.set(HIDDEN_IN_FIRST_PERSON));
}

function buildTorso() {
  const torso = new Group();
  const neck = part(new CylinderGeometry(0.035, 0.04, 0.14, 8), joint, 0, -0.16, 0.02);
  neck.layers.set(HIDDEN_IN_FIRST_PERSON);
  torso.add(neck);
  torso.add(part(new BoxGeometry(0.3, 0.32, 0.16), steel, 0, -0.38, 0.03));
  torso.add(part(new BoxGeometry(0.2, 0.2, 0.02), plate, 0, -0.37, -0.055));
  const core = part(new CylinderGeometry(0.028, 0.028, 0.012, 14), glow, 0, -0.37, -0.066);
  core.rotation.x = Math.PI / 2;
  torso.add(core);
  for (const side of [-1, 1]) {
    const pad = part(new BoxGeometry(0.09, 0.045, 0.13), plate, side * 0.18, -0.21, 0.03);
    pad.layers.set(HIDDEN_IN_FIRST_PERSON);
    torso.add(pad);
  }
  const left = buildPouch(-0.168, ['pistol', 'rifle', 'shotgun', 'rocket', 'arrow']);
  const right = buildPouch(0.168, ['arrow']);
  torso.add(left.pouch, right.pouch);
  const vest = new Group();
  for (const side of [-1, 1]) {
    vest.add(part(new BoxGeometry(0.03, 0.05, 0.012), joint, side * 0.1, -0.27, -0.068));
    const grenade = part(new SphereGeometry(0.024, 10, 8), olive, side * 0.1, -0.27, -0.09);
    grenade.scale.y = 1.15;
    vest.add(grenade);
    vest.add(part(new CylinderGeometry(0.009, 0.011, 0.014, 8), joint, side * 0.1, -0.24, -0.09));
    const ring = part(new TorusGeometry(0.008, 0.0016, 4, 10), steel, side * 0.1 + 0.012, -0.235, -0.09);
    ring.rotation.y = Math.PI / 2;
    vest.add(ring);
  }
  torso.add(vest);
  return { torso, left, right, vest };
}

function buildPouch(x, kinds) {
  const pouch = new Group();
  pouch.position.set(x, -0.47, 0.03);
  pouch.add(part(new BoxGeometry(0.04, 0.1, 0.09), joint));
  const ammo = {};
  for (const kind of kinds) ammo[kind] = new Group();
  if (ammo.pistol) {
    for (const z of [-0.02, 0.02]) {
      ammo.pistol.add(part(new BoxGeometry(0.02, 0.03, 0.03), joint, 0, 0.058, z));
      ammo.rifle.add(part(new BoxGeometry(0.022, 0.05, 0.04), joint, 0, 0.066, z));
    }
    for (let i = 0; i < 4; i++) {
      const hull = part(new CylinderGeometry(0.0095, 0.0095, 0.04, 10), shell, 0, 0.06, -0.03 + i * 0.02);
      hull.add(part(new CylinderGeometry(0.0099, 0.0099, 0.01, 10), brass, 0, -0.012, 0));
      ammo.shotgun.add(hull);
    }
    for (const z of [-0.02, 0.02]) {
      ammo.rocket.add(part(new CylinderGeometry(0.009, 0.009, 0.05, 8), plate, 0, 0.07, z));
      ammo.rocket.add(part(new ConeGeometry(0.009, 0.025, 8), shell, 0, 0.1075, z));
    }
  }
  for (const z of [-0.025, 0, 0.025]) {
    ammo.arrow.add(part(new CylinderGeometry(0.003, 0.003, 0.13, 5), wood, 0, 0.11, z));
    ammo.arrow.add(part(new BoxGeometry(0.002, 0.035, 0.016), fletch, 0, 0.155, z));
  }
  for (const group of Object.values(ammo)) {
    group.visible = false;
    pouch.add(group);
  }
  return { pouch, ammo };
}

export const REST_CURL = { thumb: 0.1, index: 0.15, grip: 0.2 };

function digit(width, height, first, second) {
  const base = new Group();
  const near = new Mesh(new BoxGeometry(width, height, first), joint);
  near.position.z = -first / 2;
  const knuckle = new Group();
  knuckle.position.z = -first;
  const far = new Mesh(new BoxGeometry(width * 0.9, height * 0.9, second), steel);
  far.position.z = -second / 2;
  const tip = new Object3D();
  tip.position.z = -second;
  knuckle.add(far, tip);
  base.add(near, knuckle);
  return { base, knuckle, tip };
}

function buildHand(side) {
  const group = new Group();
  group.add(part(new BoxGeometry(0.045, 0.075, 0.07), steel, 0, 0, 0.01));
  group.add(part(new BoxGeometry(0.008, 0.062, 0.058), joint, -side * 0.026, 0, 0.012));
  group.add(part(new BoxGeometry(0.034, 0.026, 0.03), plate, 0, 0, 0.058));

  const index = digit(0.018, 0.018, 0.038, 0.032);
  index.base.position.set(-side * 0.004, 0.018, -0.025);
  const grip = digit(0.02, 0.03, 0.035, 0.03);
  grip.base.position.set(-side * 0.004, -0.019, -0.025);
  const thumb = digit(0.017, 0.017, 0.036, 0.028);
  thumb.base.position.set(-side * 0.012, 0.045, 0.005);
  group.add(index.base, grip.base, thumb.base);

  return { group, side, index, grip, thumb, curl: { ...REST_CURL } };
}

function bend(hand, target, dt) {
  const ease = Math.min(1, dt * 20);
  for (const name of ['thumb', 'index', 'grip']) hand.curl[name] += (target[name] - hand.curl[name]) * ease;
  const { side, curl } = hand;
  for (const name of ['index', 'grip']) {
    hand[name].base.rotation.set(0, side * curl[name] * 1.3, 0);
    hand[name].knuckle.rotation.set(0, side * curl[name] * 1.5, 0);
  }
  hand.thumb.base.rotation.set(-curl.thumb * 0.7, side * 0.15, 0);
  hand.thumb.knuckle.rotation.set(-curl.thumb * 0.9, 0, 0);
}

export class Avatar {
  constructor() {
    this.root = new Group();
    const { head, eyes, hat, antenna } = buildHead();
    this.head = head;
    this.eyes = eyes;
    this.hat = hat;
    this.antenna = antenna;
    this.spinner = null;
    this.look = null;
    this.clock = 0;
    const { torso, left, right, vest } = buildTorso();
    this.body = torso;
    this.pouches = [left, right];
    this.vest = vest;
    this.root.add(this.head, this.body);

    this.shoulders = [new Vector3(-0.2, -0.26, 0.03), new Vector3(0.2, -0.26, 0.03)];
    this.arms = [-1, 1].map((side) => {
      const upper = segment(0.022, 0.028);
      const lower = segment(0.018, 0.024);
      const elbow = part(new SphereGeometry(0.034, 10, 8), joint);
      const socket = part(new SphereGeometry(0.042, 10, 8), joint);
      socket.layers.set(HIDDEN_IN_FIRST_PERSON);
      const hand = buildHand(side);
      this.root.add(upper, lower, elbow, socket, hand.group);
      return { side, upper, lower, elbow, socket, hand };
    });

    this.upperLength = 0.31;
    this.lowerLength = 0.33;
    this.yaw = 0;
    this.hasYaw = false;
  }

  applyLook(look) {
    this.look = { ...look };
    steel.color.setRGB(look.r / 9, look.g / 9, look.b / 9, SRGBColorSpace);

    this.hat.clear();
    const hat = HATS[look.hat].build();
    for (const material of hat.tinted) {
      if (look.hatTint === 1) material.color.copy(steel.color);
      else if (look.hatTint === 2) material.color.set(0x151517);
      else material.color.set(material.userData.classic);
    }
    this.hat.add(hat.group);
    this.spinner = hat.group.userData.spinner || null;

    this.antenna.clear();
    this.antenna.visible = Boolean(hat.mount);
    if (hat.mount) {
      this.antenna.position.copy(hat.mount);
      this.antenna.add(ANTENNAS[look.antenna].build(joint, tipGlow));
    }

    this.eyes.forEach((set, index) => { set.visible = index === look.eyeShape; });
    this.paintGlow(0);
    hideFromSelf(this.head);
  }

  tint(color) {
    if (color !== null) steel.color.set(color);
    else if (this.look) steel.color.setRGB(this.look.r / 9, this.look.g / 9, this.look.b / 9, SRGBColorSpace);
  }

  paintGlow(time) {
    const { eyes, tip } = this.look;
    const choice = EYE_COLORS[eyes].color;
    if (choice === null) glow.color.setHSL((time * 0.25) % 1, 1, 0.55, SRGBColorSpace);
    else glow.color.set(choice);
    if (tip === 1) tipGlow.color.copy(GLOW_OFF);
    else if (tip === 2) tipGlow.color.copy(Math.sin(time * 6) > 0 ? glow.color : GLOW_OFF);
    else tipGlow.color.copy(glow.color);
  }

  facing(headQuaternion) {
    forward.set(0, 0, -1).applyQuaternion(headQuaternion);
    headUp.set(0, 1, 0).applyQuaternion(headQuaternion);
    forward.addScaledVector(headUp, -forward.y);
    return Math.atan2(-forward.x, -forward.z);
  }

  pouchPoint(side, target) {
    return this.pouches[side].pouch.getWorldPosition(target);
  }

  chestPoint(target) {
    return target.set(0, -0.27, -0.09).applyMatrix4(this.body.matrixWorld);
  }

  showPouchAmmo(left, right) {
    for (const [side, kind] of [[0, left], [1, right]]) {
      for (const [name, group] of Object.entries(this.pouches[side].ammo)) group.visible = name === kind;
    }
  }

  fingertip(side, target) {
    return this.arms[side].hand.index.tip.getWorldPosition(target);
  }

  update(dt, headPosition, headQuaternion, handPositions, handQuaternions, curls) {
    this.clock += dt;
    if (this.look) this.paintGlow(this.clock);
    if (this.spinner) this.spinner.rotation.y += dt * 14;
    this.head.position.copy(headPosition);
    this.head.quaternion.copy(headQuaternion);

    const target = this.facing(headQuaternion);
    if (!this.hasYaw) {
      this.yaw = target;
      this.hasYaw = true;
    } else {
      const delta = Math.atan2(Math.sin(target - this.yaw), Math.cos(target - this.yaw));
      this.yaw += delta * Math.min(1, dt * 18);
    }
    this.body.position.copy(headPosition);
    this.body.rotation.set(0, this.yaw, 0);

    for (let i = 0; i < 2; i++) {
      const arm = this.arms[i];
      const shoulder = scratch.copy(this.shoulders[i]).applyAxisAngle(UP, this.yaw).add(headPosition).clone();
      arm.socket.position.copy(shoulder);
      arm.hand.group.position.copy(handPositions[i]);
      arm.hand.group.quaternion.copy(handQuaternions[i]);
      bend(arm.hand, curls[i], dt);
      const wrist = WRIST.clone().applyQuaternion(handQuaternions[i]).add(handPositions[i]);
      this.solveArm(arm, shoulder, wrist);
    }
    this.root.updateMatrixWorld(true);
  }

  solveArm(arm, shoulder, hand) {
    const toHand = hand.clone().sub(shoulder);
    const distance = Math.max(0.05, toHand.length());
    const direction = toHand.divideScalar(distance);
    let upper = this.upperLength;
    let lower = this.lowerLength;
    if (distance > upper + lower) {
      const stretch = distance / (upper + lower);
      upper *= stretch;
      lower *= stretch;
    }
    const pole = new Vector3(arm.side, -0.8, 0.6).applyAxisAngle(UP, this.yaw);
    pole.addScaledVector(direction, -pole.dot(direction));
    if (pole.lengthSq() < 1e-6) pole.set(0, -1, 0);
    pole.normalize();
    const along = Math.min(upper, (upper * upper - lower * lower + distance * distance) / (2 * distance));
    const out = Math.sqrt(Math.max(0, upper * upper - along * along));
    const elbow = shoulder.clone().addScaledVector(direction, along).addScaledVector(pole, out);

    this.place(arm.upper, shoulder, elbow);
    this.place(arm.lower, elbow, hand);
    arm.elbow.position.copy(elbow);
  }

  place(mesh, from, to) {
    const span = to.clone().sub(from);
    const length = span.length();
    mesh.position.copy(from);
    mesh.scale.set(1, Math.max(length, 0.001), 1);
    if (length > 1e-6) mesh.quaternion.setFromUnitVectors(UP, span.divideScalar(length));
  }
}
