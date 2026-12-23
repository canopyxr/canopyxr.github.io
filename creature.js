import {
  Group, Mesh, SphereGeometry, ConeGeometry, CylinderGeometry, BoxGeometry, Skeleton, Quaternion, DoubleSide, MeshBasicMaterial, MeshPhongMaterial, CanvasTexture,
  SRGBColorSpace, RepeatWrapping, Vector3, TextureLoader, MeshStandardMaterial,
} from 'three';
import { GLTFLoader } from './lib/addons/loaders/GLTFLoader.js';
import { makeHit } from './physics.js';
import { piece, span } from './craft.js';

const CENTER_HEIGHT = 1.1;
const RADIUS = 0.7;
const TORSO_HEIGHT = 0.8;
const WALK_START = 0.4;
const CYCLE_LENGTH = 1.4;
const CYCLE_FASTEST = 0.17;
const CYCLE_SLOWEST = 0.4;
const SWING_SHARE = 0.4;
const SWING_LIFT = 0.75;
const SWING_PEAK = 0.35;
const CHAIN_LINKS = 14;
const CHAIN_SPEED = 9;
const SAW_SHAKE = 0.05;
export const MONSTER_SIZE = 0.82;
const MODEL_URL = 'lib/monster1.glb';
const MODEL_UPPER = 0.8;
const MODEL_FORE = 0.82;
const MODEL_SHOULDER_X = 0.24;
const MODEL_SHOULDER_Y = 1.59;
const MODEL_DROP = 0.12;
const HAND_LIFT = 0.06;
const ELBOW_OUT = 0.6;
const SCARE_FACE = new Vector3(0, -1.8, 0.3);
const models = new Map();
const FLIP_MARGIN = 0.05;
const PALE_URL = 'lib/pale-ape.glb';
const PALE_UPPER = 0.96;
const PALE_FORE = 0.78;
const PALE_SHOULDER = new Vector3(0.37, 1.54 - MODEL_DROP, 0);
const PALE_HOME = new Vector3(0.75, 0, -0.55);
const PALE_FACE = new Vector3(0, -1.77, 0.57);
const SLUDGE_URL = 'lib/sludge-ape.glb';
const SLUDGE_UPPER = 1.4;
const SLUDGE_FORE = 1.43;
const SLUDGE_SHOULDER = new Vector3(0.43, 1.27 - MODEL_DROP, 0.21);
const SLUDGE_HOME = new Vector3(0.85, 0, -1.3);
const SLUDGE_FACE = new Vector3(0, -1.8, 0.5);
const SLUDGE_LIMBS = ['Cube_003', 'hands'];
const HAND_SPREAD = 0.55;
const FRED_STRETCH = 2.4;
const FRED_FOREARM = 1.4;
const FRED_HOME = new Vector3(0.5, 0, 0.57);
const FRED_DRIFT = 0.34;
const FRED_LEAD = 0.15;
const FRED_LIFT = 0.12;
const FRED_STEP_SLOWEST = 0.22;
const FRED_STEP_FASTEST = 0.09;
let fredLook = null;
const TWITCH_SHORTEST = 0.25;
const TWITCH_LONGEST = 1.3;

export function solveElbow(shoulder, hand, pole, upper, fore) {
  const reach = hand.clone().sub(shoulder);
  const distance = Math.min(reach.length(), upper + fore - 1e-3);
  const along = reach.normalize();
  const a = (upper * upper - fore * fore + distance * distance) / (2 * distance);
  const h = Math.sqrt(Math.max(0, upper * upper - a * a));
  const bend = pole.clone().addScaledVector(along, -pole.dot(along)).normalize();
  return shoulder.clone().addScaledVector(along, a).addScaledVector(bend, h);
}

function meatCanvas(base, light, dark, seed) {
  let state = seed;
  const random = () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const context = canvas.getContext('2d');
  context.fillStyle = dark;
  context.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 900; i++) {
    const x = random() * 512;
    const y = random() * 512;
    const size = 5 + random() * 16;
    const lump = context.createRadialGradient(x - size * 0.3, y - size * 0.35, size * 0.1, x, y, size);
    lump.addColorStop(0, light);
    lump.addColorStop(0.45, base);
    lump.addColorStop(1, dark);
    context.fillStyle = lump;
    context.beginPath();
    context.ellipse(x, y, size, size * (0.7 + random() * 0.5), random() * Math.PI, 0, Math.PI * 2);
    context.fill();
  }
  context.globalAlpha = 0.35;
  context.strokeStyle = dark;
  context.lineWidth = 2;
  for (let i = 0; i < 40; i++) {
    context.beginPath();
    let x = random() * 512;
    let y = random() * 512;
    context.moveTo(x, y);
    for (let step = 0; step < 7; step++) {
      x += (random() - 0.5) * 70;
      y += (random() - 0.5) * 70;
      context.lineTo(x, y);
    }
    context.stroke();
  }
  context.globalAlpha = 1;
  return canvas;
}

export function meat(base, light, dark, seed, specular = 0x8a4a4a, shininess = 95) {
  const canvas = meatCanvas(base, light, dark, seed);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const bump = new CanvasTexture(canvas);
  for (const texture of [map, bump]) {
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
  }
  return new MeshPhongMaterial({ map, bumpMap: bump, bumpScale: 3, shininess, specular });
}

function lumpy(geometry, amount, seed) {
  const position = geometry.attributes.position;
  const point = new Vector3();
  const normal = new Vector3();
  geometry.computeVertexNormals();
  for (let i = 0; i < position.count; i++) {
    point.fromBufferAttribute(position, i);
    normal.fromBufferAttribute(geometry.attributes.normal, i);
    const wave = Math.sin(point.x * 31 + seed) * Math.sin(point.y * 27 + seed * 2) * Math.sin(point.z * 29 + seed * 3)
      + 0.5 * Math.sin(point.x * 61 + point.y * 53 + seed) * Math.sin(point.z * 57 - point.y * 47);
    point.addScaledVector(normal, wave * amount);
    position.setXYZ(i, point.x, point.y, point.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

let lumpSeed = 1;

export function blob(parent, material, radius, x, y, z, sx = 1, sy = 1, sz = 1) {
  lumpSeed += 1.7;
  const mesh = piece(parent, lumpy(new SphereGeometry(radius, 30, 22), radius * 0.06, lumpSeed), material, x, y, z);
  mesh.scale.set(sx, sy, sz);
  return mesh;
}

export function taper(parent, material, bottom, top) {
  lumpSeed += 1.7;
  const geometry = lumpy(new CylinderGeometry(top, bottom, 1, 20, 10).translate(0, 0.5, 0), (top + bottom) * 0.05, lumpSeed);
  const mesh = new Mesh(geometry, material);
  parent.add(mesh);
  return mesh;
}

const PALETTES = {
  red: {
    meat: ['#c11a1c', '#ff8a7e', '#5c0608'],
    inner: ['#e3727a', '#ffe2dc', '#9a2a32'],
    dark: ['#8e1012', '#d8443e', '#3a0304'],
    eye: 0xff3a24,
    socket: 0x1a0203,
  },
  burnt: {
    meat: ['#2b1a13', '#6e3a22', '#0b0504'],
    inner: ['#5a2414', '#c25a24', '#1a0805'],
    dark: ['#140a07', '#3e2216', '#030101'],
    eye: 0xff7a1a,
    socket: 0x050101,
    specular: 0x3a2a20,
    shininess: 30,
  },
  pale: {
    meat: ['#c9c5bd', '#f6f3ec', '#7b766e'],
    inner: ['#e4dbd6', '#ffffff', '#a2948f'],
    dark: ['#9a948c', '#d3cec6', '#4c4842'],
    eye: 0x050505,
    socket: 0x2c2926,
  },
  mutant: {
    meat: ['#a43c34', '#e8988a', '#43120e'],
    inner: ['#d2646a', '#ffd6cc', '#7a1e26'],
    dark: ['#6a1c18', '#b8524a', '#250605'],
    eye: 0xd6dc6a,
    socket: 0x140303,
  },
};

export function monsterSkin(palette = 'red') {
  const colors = PALETTES[palette];
  return {
    meat: meat(...colors.meat, 7, colors.specular, colors.shininess),
    inner: meat(...colors.inner, 11, colors.specular, colors.shininess),
    dark: meat(...colors.dark, 13, colors.specular, colors.shininess),
    bone: new MeshPhongMaterial({ color: 0xe8dcc4, shininess: 40 }),
    claw: new MeshPhongMaterial({ color: 0x3a2a22, shininess: 50 }),
    eye: new MeshBasicMaterial({ color: colors.eye }),
    socket: new MeshBasicMaterial({ color: colors.socket }),
  };
}

export function buildMonsterHead(skin) {
  const head = new Group();
  blob(head, skin.meat, 0.26, 0, 0, 0, 0.92, 1.05, 1);
  blob(head, skin.dark, 0.2, 0, 0.1, -0.13, 1.15, 0.35, 0.8);
  blob(head, skin.meat, 0.17, 0, -0.1, -0.22, 0.85, 0.72, 1.2);
  for (const side of [-1, 1]) {
    blob(head, skin.socket, 0.06, side * 0.1, 0.04, -0.2, 1.1, 0.75, 0.6);
    piece(head, new SphereGeometry(0.032, 10, 8), skin.eye, side * 0.1, 0.04, -0.235);
    blob(head, skin.dark, 0.07, side * 0.17, -0.07, -0.12, 0.6, 1, 1);
    const ear = piece(head, new ConeGeometry(0.075, 0.3, 10), skin.meat, side * 0.17, 0.24, 0.03);
    ear.rotation.set(-0.35, 0, -side * 0.45);
  }
  piece(head, new SphereGeometry(0.11, 12, 8), skin.socket, 0, -0.2, -0.27).scale.set(1.2, 0.45, 0.8);
  for (let i = 0; i < 6; i++) {
    const tooth = piece(head, new ConeGeometry(0.018, 0.075, 6), skin.bone, -0.1 + i * 0.04, -0.18, -0.36 + Math.abs(i - 2.5) * 0.012);
    tooth.rotation.x = Math.PI;
  }
  const jaw = new Group();
  jaw.position.set(0, -0.16, -0.08);
  head.add(jaw);
  blob(jaw, skin.meat, 0.15, 0, -0.07, -0.16, 0.9, 0.45, 1.15);
  for (let i = 0; i < 5; i++) piece(jaw, new ConeGeometry(0.017, 0.07, 6), skin.bone, -0.08 + i * 0.04, -0.01, -0.3 + Math.abs(i - 2) * 0.012);
  for (const [x, length] of [[-0.07, 0.18], [0.04, 0.28], [0.1, 0.13]]) {
    piece(jaw, new CylinderGeometry(0.01, 0.005, length, 6), skin.dark, x, -0.12 - length / 2, -0.24);
  }
  return { head, jaw };
}

export function sweepWalk(body, dt, world, direction, speed) {
  const desired = direction.clone().multiplyScalar(speed);
  body.velocity.lerp(desired, Math.min(1, dt * 8));
  const start = body.position.clone().setY(body.position.y + CENTER_HEIGHT);
  const step = body.velocity.clone().multiplyScalar(dt);
  const cast = world.sweep(start, step, RADIUS, body.hit);
  const end = cast.position.clone();
  if (cast.hit) {
    const rest = start.add(step).sub(end);
    rest.addScaledVector(cast.normal, -rest.dot(cast.normal));
    end.copy(world.sweep(end, rest, RADIUS, body.second).position);
  }
  const before = body.position.clone();
  body.position.set(end.x, 0, end.z);
  const moved = body.position.clone().sub(before);
  const flat = Math.hypot(moved.x, moved.z);
  if (flat > 1e-4) {
    const facing = Math.atan2(-moved.x, -moved.z);
    let turn = facing - body.yaw;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    body.yaw += turn * Math.min(1, dt * 7);
    body.root.rotation.y = body.yaw;
  }
  return flat / Math.max(dt, 1e-4);
}

export class Creature {
  constructor(scene, shape) {
    const skin = monsterSkin(shape.palette);
    this.skin = skin;
    this.shape = shape;
    this.root = new Group();
    this.root.visible = false;
    scene.add(this.root);
    this.position = this.root.position;
    this.velocity = new Vector3();
    this.yaw = 0;
    this.hit = makeHit();
    this.second = makeHit();
    this.growth = 1;
    this.handSide = 1;
    this.buildBody(skin);
    this.arms = (shape.sides ?? [-1, 1]).map((side) => ({
      side,
      shoulder: shape.shoulder.clone().multiply(new Vector3(side, 1, 1)),
      rest: shape.home.clone().multiply(new Vector3(side, 1, 1)),
      upper: taper(scene, skin.meat, ...shape.upperWidth),
      fore: taper(scene, skin.meat, ...shape.foreWidth),
      elbow: blob(scene, skin.dark, shape.elbowWidth, 0, 0, 0),
      fist: this.buildHand(scene, skin),
      plant: new Vector3(),
      hand: new Vector3(),
      liftoff: new Vector3(),
      swinging: false,
    }));
    this.phase = 0;
  }

  buildHand(scene, skin) {
    const hand = new Group();
    blob(hand, skin.meat, 0.1, 0, 0.05, 0, 1.1, 0.55, 1.2);
    for (let i = 0; i < 4; i++) {
      const angle = (i - 1.5) * 0.34;
      const finger = new Group();
      finger.position.set(Math.sin(angle) * 0.08, 0.035, -Math.cos(angle) * 0.08);
      finger.rotation.y = -angle;
      hand.add(finger);
      const bone = piece(finger, new CylinderGeometry(0.022, 0.03, 0.17, 8), skin.meat, 0, 0, -0.085);
      bone.rotation.x = Math.PI / 2 + 0.25;
      const claw = piece(finger, new ConeGeometry(0.021, 0.08, 8), skin.claw, 0, -0.03, -0.19);
      claw.rotation.x = -Math.PI / 2 - 0.5;
    }
    const thumb = piece(hand, new CylinderGeometry(0.022, 0.03, 0.13, 8), skin.meat, 0.1, 0.04, 0.02);
    thumb.rotation.z = Math.PI / 2;
    scene.add(hand);
    return hand;
  }

  get parts() {
    return [this.root, ...this.arms.flatMap((arm) => [arm.upper, arm.fore, arm.elbow, arm.fist])];
  }

  show(visible) {
    for (const part of this.parts) part.visible = visible;
  }

  place(point, yaw) {
    this.position.copy(point);
    this.velocity.set(0, 0, 0);
    this.yaw = yaw;
    this.root.rotation.y = yaw;
    this.handSide = Math.cos(yaw) < 0 ? -1 : 1;
    this.root.scale.setScalar(this.size);
    this.root.updateMatrixWorld(true);
    for (const arm of this.arms) {
      arm.plant.copy(this.home(arm));
      arm.hand.copy(arm.plant);
      arm.liftoff.copy(arm.plant);
      arm.swinging = false;
    }
    this.phase = 0;
    this.show(true);
    this.pose(0);
  }

  home(arm) {
    const north = Math.cos(this.yaw);
    if (north < -FLIP_MARGIN) this.handSide = -1;
    if (north > FLIP_MARGIN) this.handSide = 1;
    const right = new Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const forward = new Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    return this.position.clone()
      .addScaledVector(right, arm.rest.x * HAND_SPREAD * this.size * this.handSide)
      .addScaledVector(forward, -arm.rest.z * this.size)
      .setY(arm.rest.y * this.size);
  }

  get size() {
    return this.growth * MONSTER_SIZE;
  }

  walk(dt, world, direction, speed) {
    return sweepWalk(this, dt, world, direction, speed);
  }

  face(point, dt) {
    let turn = Math.atan2(-(point.x - this.position.x), -(point.z - this.position.z)) - this.yaw;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    this.yaw += turn * Math.min(1, dt * 5);
    this.root.rotation.y = this.yaw;
  }

  walkArms(dt, speed) {
    this.root.updateMatrixWorld(true);
    if (speed < WALK_START) {
      for (const arm of this.arms) {
        const home = this.home(arm);
        if (Math.hypot(arm.plant.x - home.x, arm.plant.z - home.z) > 0.25) {
          arm.plant.copy(home);
          this.landed = arm;
        }
        arm.hand.lerp(arm.plant, Math.min(1, dt * 14));
      }
      return;
    }
    const ahead = new Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const period = Math.min(CYCLE_SLOWEST, Math.max(CYCLE_FASTEST, CYCLE_LENGTH / speed));
    const stride = speed * period * (1 - SWING_SHARE);
    this.phase = (this.phase + dt / period) % 1;
    this.arms.forEach((arm, index) => {
      const local = (this.phase + index / this.arms.length) % 1;
      const swinging = local < SWING_SHARE;
      if (swinging) {
        if (!arm.swinging) {
          arm.swinging = true;
          arm.liftoff.copy(arm.hand);
        }
        const t = local / SWING_SHARE;
        const target = this.home(arm).addScaledVector(ahead, stride * 0.5 + speed * period * (SWING_SHARE - local));
        const reach = t * t * (3 - 2 * t);
        const rise = t < SWING_PEAK ? Math.sin((t / SWING_PEAK) * Math.PI * 0.5) : Math.cos(((t - SWING_PEAK) / (1 - SWING_PEAK)) * Math.PI * 0.5) ** 0.6;
        arm.hand.lerpVectors(arm.liftoff, target, reach);
        arm.hand.addScaledVector(ahead, -Math.sin(t * Math.PI) * 0.15);
        arm.hand.y += rise * SWING_LIFT;
        return;
      }
      if (arm.swinging) {
        arm.swinging = false;
        arm.plant.copy(arm.hand).setY(0);
        this.landed = arm;
      }
      arm.hand.copy(arm.plant);
    });
  }

  pose(mouth) {
    const size = this.size;
    this.root.scale.setScalar(size);
    this.root.updateMatrixWorld(true);
    this.openMouth(mouth);
    const behind = this.root.localToWorld(new Vector3(0, 0, 1)).sub(this.root.localToWorld(new Vector3())).normalize();
    for (const arm of this.arms) {
      const shoulder = this.root.localToWorld(arm.shoulder.clone());
      const reach = size * (arm.reach ?? 1);
      const elbow = solveElbow(shoulder, arm.hand, behind, this.shape.upper * reach, this.shape.fore * reach);
      span(arm.upper, shoulder, elbow);
      span(arm.fore, elbow, arm.hand);
      for (const limb of [arm.upper, arm.fore]) {
        limb.scale.x = size * (arm.width ?? 1);
        limb.scale.z = size * (arm.width ?? 1);
      }
      arm.elbow.position.copy(elbow);
      arm.elbow.scale.setScalar(size);
      arm.fist.position.copy(arm.hand);
      arm.fist.scale.setScalar(size);
      arm.fist.rotation.y = this.yaw;
    }
  }
}

export class Ape extends Creature {
  constructor(scene, palette = 'red', thickness = 1, sides = [-1, 1]) {
    super(scene, {
      palette,
      sides,
      upper: 0.9,
      fore: 0.95,
      shoulder: new Vector3(0.52, 1.68, -0.23),
      home: new Vector3(0.53, 0, -0.32),
      upperWidth: [0.15 * thickness, 0.11 * thickness],
      foreWidth: [0.105 * thickness, 0.075 * thickness],
      elbowWidth: 0.105 * thickness,
    });
  }

  buildBody(skin) {
    const torso = new Group();
    torso.position.set(0, TORSO_HEIGHT, 0.25);
    this.root.add(torso);
    this.torso = torso;
    blob(torso, skin.meat, 0.4, 0, 0, 0, 0.82, 0.85, 0.9);
    const waist = taper(torso, skin.meat, 0.3, 0.34);
    span(waist, new Vector3(0, 0, 0), new Vector3(0, 0.55, -0.22));
    const chest = blob(torso, skin.meat, 0.5, 0, 0.75, -0.32, 0.78, 1.1, 0.72);
    chest.rotation.x = -0.4;
    const opening = blob(torso, skin.inner, 0.26, 0, 0.62, -0.62, 1.05, 0.95, 0.4);
    opening.rotation.x = -0.35;
    blob(torso, skin.dark, 0.24, 0, 1.08, -0.2, 1.15, 0.45, 0.85);
    for (const side of [-1, 1]) {
      blob(torso, skin.meat, 0.19, side * 0.45, 0.9, -0.48, 1, 0.95, 1.05);
      blob(torso, skin.dark, 0.12, side * 0.3, 0.55, -0.52, 0.7, 1.1, 0.6);
    }
    const neck = taper(torso, skin.meat, 0.15, 0.12);
    span(neck, new Vector3(0, 1.0, -0.6), new Vector3(0, 1.18, -0.84));
    const { head, jaw } = buildMonsterHead(skin);
    head.position.set(0, 1.25, -0.96);
    head.rotation.x = 0.15;
    torso.add(head);
    this.head = head;
    this.jaw = jaw;
  }

  openMouth(mouth) {
    this.jaw.rotation.x += (-mouth * 0.55 - this.jaw.rotation.x) * 0.25;
  }
}

function loadMonsterModel(url = MODEL_URL) {
  if (!models.has(url)) models.set(url, new GLTFLoader().loadAsync(url));
  return models.get(url).then((gltf) => cloneSkinned(gltf.scene));
}

function cloneSkinned(source) {
  const copy = source.clone(true);
  const bones = new Map();
  copy.traverse((node) => {
    if (node.isBone) bones.set(node.name, node);
  });
  const sourceMeshes = [];
  source.traverse((node) => {
    if (node.isSkinnedMesh) sourceMeshes.push(node);
  });
  let index = 0;
  copy.traverse((node) => {
    if (!node.isSkinnedMesh) return;
    const original = sourceMeshes[index++];
    node.bind(new Skeleton(original.skeleton.bones.map((bone) => bones.get(bone.name)), original.skeleton.boneInverses), original.bindMatrix);
  });
  return copy;
}

function aimBone(bone, child, target) {
  const start = bone.getWorldPosition(new Vector3());
  const now = child.getWorldPosition(new Vector3()).sub(start).normalize();
  const want = target.clone().sub(start).normalize();
  const turn = new Quaternion().setFromUnitVectors(now, want);
  const world = bone.getWorldQuaternion(new Quaternion()).premultiply(turn);
  const parent = bone.parent.getWorldQuaternion(new Quaternion());
  bone.quaternion.copy(parent.invert().multiply(world));
  bone.updateMatrixWorld(true);
}

function fredMaterials() {
  if (fredLook) return fredLook;
  const loader = new TextureLoader();
  const texture = (url) => {
    const map = loader.load(url);
    map.colorSpace = SRGBColorSpace;
    map.wrapS = RepeatWrapping;
    map.wrapT = RepeatWrapping;
    return map;
  };
  fredLook = {
    Meat: new MeshStandardMaterial({ name: 'Meat', map: texture('lib/fred-meat.png'), roughness: 0.75, metalness: 0, side: DoubleSide }),
    Face: new MeshStandardMaterial({ name: 'Face', map: texture('lib/fred-face.png'), roughness: 0.75, metalness: 0, side: DoubleSide }),
  };
  return fredLook;
}

export function dressFred(model) {
  const look = fredMaterials();
  model.traverse((node) => {
    if (!node.isMesh) return;
    node.material = Array.isArray(node.material) ? node.material.map((material) => look[material.name] ?? material) : look[node.material.name] ?? node.material;
  });
}

export function modelHead(dress, url = MODEL_URL, face = SCARE_FACE, hidden = (node) => node.isSkinnedMesh) {
  const head = new Group();
  const ready = loadMonsterModel(url).then((model) => {
    dress?.(model);
    model.position.copy(face);
    model.traverse((node) => {
      if (!node.isMesh) return;
      node.frustumCulled = false;
      if (hidden(node)) node.visible = false;
    });
    head.add(model);
  });
  return { head, ready };
}

export class ModelApe extends Creature {
  constructor(scene, home = new Vector3(0.53, 0, -0.32), shoulder = new Vector3(MODEL_SHOULDER_X, MODEL_SHOULDER_Y - MODEL_DROP, 0)) {
    super(scene, {
      palette: 'red',
      sides: [-1, 1],
      upper: MODEL_UPPER,
      fore: MODEL_FORE,
      shoulder,
      home,
      upperWidth: [0.1, 0.1],
      foreWidth: [0.1, 0.1],
      elbowWidth: 0.1,
    });
    for (const arm of this.arms) {
      for (const part of [arm.upper, arm.fore, arm.elbow]) part.visible = false;
    }
  }

  get parts() {
    return [this.root];
  }

  buildHand() {
    return new Group();
  }

  dress() {}

  get stretch() {
    return 1;
  }

  get forearmScale() {
    return 1;
  }

  get modelUrl() {
    return MODEL_URL;
  }

  get upperLength() {
    return MODEL_UPPER;
  }

  get foreLength() {
    return MODEL_FORE;
  }

  buildBody() {
    const holder = new Group();
    holder.position.y = -MODEL_DROP;
    holder.scale.y = this.stretch;
    this.holder = holder;
    this.root.add(holder);
    loadMonsterModel(this.modelUrl).then((model) => {
      model.traverse((node) => {
        if (node.isMesh) node.frustumCulled = false;
      });
      this.dress(model);
      holder.add(model);
      const find = (name) => {
        let found = null;
        model.traverse((node) => {
          if (node.isBone && node.name === name) found ??= node;
        });
        found.userData.rest = found.quaternion.clone();
        return found;
      };
      const chain = (side) => ({ upper: find(`${side}_UpperArm_1`), lower: find(`${side}_LowerArm_1`), hand: find(`${side}_Hand_1`) });
      this.rig = { left: chain('Left'), right: chain('Right') };
      for (const side of [this.rig.left, this.rig.right]) side.lower.scale.setScalar(this.forearmScale);
      this.pose(0);
    });
  }

  pose() {
    const size = this.size;
    this.root.scale.setScalar(size);
    this.root.updateMatrixWorld(true);
    if (!this.rig) return;
    const right = new Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const behind = new Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const targets = this.arms.map((arm) => this.holder.worldToLocal(arm.hand.clone().setY(arm.hand.y + HAND_LIFT * size)));
    if (this.stretch !== 1) {
      this.holder.scale.y = 1;
      this.root.updateMatrixWorld(true);
    }
    this.arms.forEach((arm, index) => {
      const bones = arm.side < 0 ? this.rig.left : this.rig.right;
      for (const bone of [bones.upper, bones.lower, bones.hand]) bone.quaternion.copy(bone.userData.rest);
      bones.upper.updateMatrixWorld(true);
      const shoulder = bones.upper.getWorldPosition(new Vector3());
      const target = this.holder.localToWorld(targets[index]);
      const pole = behind.clone().addScaledVector(right, arm.side * ELBOW_OUT).normalize();
      const elbow = solveElbow(shoulder, target, pole, this.upperLength * size, this.foreLength * size * this.forearmScale);
      aimBone(bones.upper, bones.lower, elbow);
      aimBone(bones.lower, bones.hand, target);
    });
    if (this.stretch !== 1) {
      this.holder.scale.y = this.stretch;
      this.root.updateMatrixWorld(true);
    }
  }
}

export class PaleApe extends ModelApe {
  constructor(scene) {
    super(scene, PALE_HOME.clone(), PALE_SHOULDER.clone());
  }

  get modelUrl() {
    return PALE_URL;
  }

  get upperLength() {
    return PALE_UPPER;
  }

  get foreLength() {
    return PALE_FORE;
  }
}

export class SludgeApe extends ModelApe {
  constructor(scene) {
    super(scene, SLUDGE_HOME.clone(), SLUDGE_SHOULDER.clone());
  }

  get modelUrl() {
    return SLUDGE_URL;
  }

  get upperLength() {
    return SLUDGE_UPPER;
  }

  get foreLength() {
    return SLUDGE_FORE;
  }
}

export function sludgeHead() {
  return modelHead(null, SLUDGE_URL, SLUDGE_FACE, (node) => SLUDGE_LIMBS.includes(node.name));
}

export function paleHead() {
  return modelHead(null, PALE_URL, PALE_FACE);
}

export class DiamondFred extends ModelApe {
  constructor(scene) {
    super(scene, FRED_HOME.clone());
  }

  get stretch() {
    return FRED_STRETCH;
  }

  get forearmScale() {
    return FRED_FOREARM;
  }

  dress(model) {
    dressFred(model);
  }

  walkArms(dt, speed) {
    this.root.updateMatrixWorld(true);
    const forward = new Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    const stepTime = Math.max(FRED_STEP_FASTEST, Math.min(FRED_STEP_SLOWEST, 0.9 / Math.max(speed, 0.1)));
    const lead = Math.min(FRED_LEAD * this.size, speed * stepTime);
    this.arms.forEach((arm) => {
      const home = this.home(arm);
      if (arm.swinging) {
        arm.swing = Math.min(1, arm.swing + dt / stepTime);
        const t = arm.swing;
        const target = home.clone().addScaledVector(forward, lead);
        arm.hand.lerpVectors(arm.liftoff, target, t * t * (3 - 2 * t));
        arm.hand.y += Math.sin(t * Math.PI) * FRED_LIFT * this.size;
        if (t < 1) return;
        arm.swinging = false;
        arm.plant.copy(arm.hand).setY(0);
        this.landed = arm;
        return;
      }
      arm.hand.copy(arm.plant);
      const drift = Math.hypot(arm.plant.x - home.x, arm.plant.z - home.z);
      if (drift < FRED_DRIFT * this.size && speed >= WALK_START) return;
      if (drift < 0.05 * this.size) return;
      arm.swinging = true;
      arm.swing = 0;
      arm.liftoff.copy(arm.hand);
    });
  }
}

function clothTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  context.fillStyle = '#e4e2da';
  context.fillRect(0, 0, 256, 256);
  let state = 91;
  const random = () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
  for (let i = 0; i < 26; i++) {
    const x = random() * 256;
    const y = random() * 256;
    const size = 6 + random() * 30;
    const stain = context.createRadialGradient(x, y, 0, x, y, size);
    const blood = random() > 0.45;
    stain.addColorStop(0, blood ? 'rgba(110, 16, 14, 0.8)' : 'rgba(120, 100, 60, 0.45)');
    stain.addColorStop(1, 'rgba(110, 16, 14, 0)');
    context.fillStyle = stain;
    context.fillRect(x - size, y - size, size * 2, size * 2);
  }
  context.strokeStyle = 'rgba(80, 80, 76, 0.25)';
  for (let i = 0; i < 40; i++) {
    context.beginPath();
    const x = random() * 256;
    context.moveTo(x, 0);
    context.lineTo(x + (random() - 0.5) * 30, 256);
    context.stroke();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  return texture;
}

function nurseClothes() {
  return {
    dress: new MeshPhongMaterial({ map: clothTexture(), shininess: 8, side: DoubleSide }),
    mask: new MeshPhongMaterial({ color: 0x8fb8c8, shininess: 10 }),
    cross: new MeshBasicMaterial({ color: 0xb3261e }),
    strap: new MeshPhongMaterial({ color: 0x2a2c2e }),
  };
}

export function dressNurseHead(head, clothes) {
  blob(head, clothes.mask, 0.172, 0, -0.055, -0.235, 0.98, 0.52, 1.25);
  for (const side of [-1, 1]) piece(head, new BoxGeometry(0.012, 0.02, 0.24), clothes.strap, side * 0.16, -0.06, -0.08).rotation.y = side * 0.35;
  const cap = piece(head, new BoxGeometry(0.24, 0.1, 0.16), clothes.dress, 0, 0.27, -0.02);
  cap.rotation.x = -0.25;
  piece(head, new BoxGeometry(0.07, 0.022, 0.005), clothes.cross, 0, 0.27, -0.112).rotation.x = -0.25;
  piece(head, new BoxGeometry(0.022, 0.07, 0.005), clothes.cross, 0, 0.27, -0.112).rotation.x = -0.25;
}

export function nurseHead() {
  const built = buildMonsterHead(monsterSkin('pale'));
  dressNurseHead(built.head, nurseClothes());
  return built;
}

export class Nurse extends Ape {
  constructor(scene) {
    super(scene, 'pale');
  }

  buildBody(skin) {
    super.buildBody(skin);
    const clothes = nurseClothes();
    const torso = this.torso;
    blob(torso, clothes.dress, 0.43, 0, 0, 0, 0.84, 0.88, 0.92);
    const waist = taper(torso, clothes.dress, 0.33, 0.37);
    span(waist, new Vector3(0, 0, 0), new Vector3(0, 0.55, -0.22));
    const chest = blob(torso, clothes.dress, 0.525, 0, 0.75, -0.32, 0.8, 1.1, 0.74);
    chest.rotation.x = -0.4;
    for (const side of [-1, 1]) blob(torso, clothes.dress, 0.2, side * 0.45, 0.9, -0.48, 1.02, 0.97, 1.07);
    const skirt = new Mesh(new CylinderGeometry(0.36, 0.5, 0.5, 22, 1, true), clothes.dress);
    skirt.position.set(0, -0.22, 0.02);
    torso.add(skirt);
    piece(torso, new BoxGeometry(0.1, 0.03, 0.01), clothes.cross, 0, 0.88, -0.74).rotation.x = -0.4;
    piece(torso, new BoxGeometry(0.03, 0.1, 0.01), clothes.cross, 0, 0.88, -0.74).rotation.x = -0.4;
    dressNurseHead(this.head, clothes);
  }
}

function chainTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 16;
  canvas.height = 64;
  const context = canvas.getContext('2d');
  context.fillStyle = '#1a1a1a';
  context.fillRect(0, 0, 16, 64);
  for (let y = 0; y < 64; y += 8) {
    context.fillStyle = '#b8bcbf';
    context.fillRect(0, y, 16, 3);
    context.fillStyle = '#5a5e62';
    context.fillRect(0, y + 3, 16, 2);
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(1, CHAIN_LINKS);
  return texture;
}

function addStaples(parent, steel, spots) {
  for (const [x, y, z, angle] of spots) {
    for (let i = 0; i < 3; i++) {
      const staple = piece(parent, new BoxGeometry(0.012, 0.06, 0.012), steel, x + Math.cos(angle) * i * 0.05, y + Math.sin(angle) * i * 0.05, z);
      staple.rotation.z = angle;
    }
  }
}

function stapleHead(head, steel) {
  addStaples(head, steel, [[-0.1, 0.12, -0.2, 0.3], [0.05, 0.02, -0.25, -0.8], [0.12, 0.18, -0.12, 1.4]]);
}

export function burntHead() {
  const built = buildMonsterHead(monsterSkin('burnt'));
  stapleHead(built.head, new MeshPhongMaterial({ color: 0x9a9fa3, shininess: 80 }));
  return built;
}

export class Butcher extends Ape {
  constructor(scene) {
    super(scene, 'burnt', 1.1, [-1]);
    this.sawOn = false;
    this.lastTime = performance.now();
  }

  buildBody(skin) {
    super.buildBody(skin);
    const steel = new MeshPhongMaterial({ color: 0x9a9fa3, shininess: 80 });
    addStaples(this.torso, steel, [
      [-0.3, 0.6, -0.62, 0.2], [0.15, 0.85, -0.66, -0.4], [0.0, 0.3, -0.52, 1.2],
      [-0.4, 0.95, -0.45, 1.6], [0.3, 0.1, -0.35, 0.6],
    ]);
    stapleHead(this.head, steel);
    const shoulder = new Vector3(0.52, 1.68, -0.23);
    const elbow = new Vector3(0.62, 1.02, -0.45);
    const upper = taper(this.root, skin.meat, 0.16, 0.12);
    span(upper, shoulder, elbow);
    blob(this.root, skin.dark, 0.13, elbow.x, elbow.y, elbow.z);
    piece(this.root, new BoxGeometry(0.2, 0.08, 0.2), steel, elbow.x, elbow.y + 0.06, elbow.z);
    const saw = new Group();
    saw.position.copy(elbow);
    saw.quaternion.setFromUnitVectors(new Vector3(0, 1, 0), new Vector3(0.05, 0.85, -0.5).normalize());
    this.root.add(saw);
    this.saw = saw;
    this.sawRest = saw.quaternion.clone();
    const housing = new MeshPhongMaterial({ color: 0xb8401c, shininess: 40 });
    piece(saw, new BoxGeometry(0.22, 0.3, 0.34), housing, 0, 0.12, 0);
    piece(saw, new BoxGeometry(0.06, 0.1, 0.24), new MeshPhongMaterial({ color: 0x222222 }), 0.13, 0.1, 0);
    piece(saw, new BoxGeometry(0.034, 0.95, 0.12), steel, 0, 0.72, 0);
    this.chain = chainTexture();
    piece(saw, new BoxGeometry(0.02, 0.97, 0.16), new MeshPhongMaterial({ map: this.chain, shininess: 60 }), 0, 0.72, 0);
    piece(saw, new CylinderGeometry(0.08, 0.08, 0.02, 16), steel, 0, 1.2, 0).rotation.z = Math.PI / 2;
  }

  pose(mouth) {
    super.pose(mouth);
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.lastTime) / 1000);
    this.lastTime = now;
    if (!this.sawOn) {
      this.saw.quaternion.copy(this.sawRest);
      return;
    }
    this.chain.offset.y -= dt * CHAIN_SPEED;
    this.saw.quaternion.copy(this.sawRest);
    this.saw.rotateX((Math.random() - 0.5) * SAW_SHAKE);
    this.saw.rotateZ((Math.random() - 0.5) * SAW_SHAKE);
  }
}

function hide(parent, material, x, y, z, sx, sy, sz) {
  return blob(parent, material, 0.1, x, y, z, sx, sy, sz);
}

function stitches(parent, thread, from, to, count) {
  const along = to.clone().sub(from);
  for (let i = 0; i <= count; i++) {
    const point = from.clone().addScaledVector(along, i / count);
    const stitch = piece(parent, new BoxGeometry(0.075, 0.014, 0.014), thread, point.x, point.y, point.z);
    stitch.rotation.set(0.3 * Math.sin(i * 2.1), Math.atan2(along.x, along.z) + Math.PI / 2, Math.atan2(along.y, Math.hypot(along.x, along.z)) + 1.2);
  }
}

function mutantHides() {
  return {
    fur: meat('#5c3b22', '#8c6242', '#22140a', 17, 0x111111, 6),
    pig: meat('#dc9a8e', '#f8d2c8', '#9c5a54', 19, 0x664444, 40),
    ape: meat('#2c2522', '#4c4039', '#0c0a08', 23, 0x111111, 6),
    face: meat('#b6907c', '#dcc0ae', '#6c5042', 29, 0x443333, 30),
    hoof: new MeshPhongMaterial({ color: 0x2a2220, shininess: 70 }),
    thread: new MeshPhongMaterial({ color: 0x150806, shininess: 10 }),
    milk: new MeshBasicMaterial({ color: 0xdcdac8 }),
  };
}

export function buildMutantHead(skin, hides) {
  const head = new Group();
  blob(head, hides.fur, 0.24, 0, 0, 0, 0.95, 0.9, 1.1);
  blob(head, skin.inner, 0.13, 0.11, 0.1, -0.06, 0.9, 0.8, 1);
  blob(head, hides.fur, 0.15, 0, -0.05, -0.27, 0.78, 0.66, 1.5);
  blob(head, hides.hoof, 0.05, 0, -0.01, -0.48, 1.3, 0.9, 0.8);
  blob(head, skin.socket, 0.065, -0.1, 0.06, -0.18, 1.1, 0.9, 0.6);
  piece(head, new SphereGeometry(0.05, 12, 10), hides.milk, -0.1, 0.06, -0.21);
  blob(head, skin.socket, 0.04, 0.1, 0.05, -0.19, 1, 0.8, 0.6);
  piece(head, new SphereGeometry(0.022, 10, 8), skin.eye, 0.1, 0.05, -0.215);
  const ear = piece(head, new ConeGeometry(0.07, 0.26, 10), hides.fur, -0.15, 0.22, 0.04);
  ear.rotation.set(-0.3, 0, 0.4);
  const torn = piece(head, new ConeGeometry(0.07, 0.12, 10), hides.fur, 0.15, 0.17, 0.04);
  torn.rotation.set(-0.3, 0, -0.6);
  blob(head, skin.inner, 0.035, 0.18, 0.22, 0.04);
  stitches(head, hides.thread, new Vector3(0.02, 0.2, -0.12), new Vector3(0.2, 0.0, -0.02), 5);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const tooth = piece(head, new ConeGeometry(0.016, 0.07 + (i % 2) * 0.03, 6), skin.bone, side * 0.075, -0.13, -0.2 - i * 0.055);
      tooth.rotation.x = Math.PI;
    }
  }
  const jaw = new Group();
  jaw.position.set(0, -0.12, -0.04);
  head.add(jaw);
  blob(jaw, hides.fur, 0.12, 0, -0.05, -0.24, 0.72, 0.42, 1.75);
  blob(jaw, skin.inner, 0.09, 0, -0.01, -0.26, 0.6, 0.25, 1.6);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) piece(jaw, new ConeGeometry(0.015, 0.06, 6), skin.bone, side * 0.06, 0.0, -0.17 - i * 0.06);
  }
  for (const [x, length] of [[-0.05, 0.22], [0.06, 0.32]]) {
    piece(jaw, new CylinderGeometry(0.009, 0.004, length, 6), skin.inner, x, -0.1 - length / 2, -0.36);
  }
  return { head, jaw };
}

export function mutantHead() {
  return buildMutantHead(monsterSkin('mutant'), mutantHides());
}

function pigHead(parent, skin, hides) {
  const head = new Group();
  parent.add(head);
  blob(head, hides.pig, 0.2, 0, 0, 0, 1, 0.9, 1);
  const snout = piece(head, new CylinderGeometry(0.085, 0.1, 0.12, 18), hides.pig, 0, -0.04, -0.2);
  snout.rotation.x = Math.PI / 2;
  for (const side of [-1, 1]) {
    piece(head, new SphereGeometry(0.022, 8, 6), skin.socket, side * 0.035, -0.04, -0.262).scale.set(1, 1.4, 0.5);
    blob(head, skin.socket, 0.03, side * 0.08, 0.07, -0.15, 1, 0.7, 0.6);
    piece(head, new SphereGeometry(0.014, 8, 6), skin.eye, side * 0.08, 0.07, -0.17);
    const ear = piece(head, new ConeGeometry(0.08, 0.16, 3), hides.pig, side * 0.15, 0.13, -0.02);
    ear.rotation.set(-1.1, 0, -side * 0.6);
  }
  const mouth = piece(head, new SphereGeometry(0.07, 12, 8), skin.socket, 0, -0.13, -0.13);
  mouth.scale.set(1.1, 0.4, 0.8);
  return head;
}

function apeFace(parent, skin, hides) {
  const face = new Group();
  parent.add(face);
  blob(face, hides.ape, 0.16, 0, 0, 0.03, 1.05, 1, 0.75);
  blob(face, hides.face, 0.12, 0, -0.01, -0.06, 0.95, 0.95, 0.55);
  for (const side of [-1, 1]) {
    blob(face, skin.socket, 0.035, side * 0.045, 0.03, -0.12, 1, 1, 0.5);
    piece(face, new SphereGeometry(0.02, 8, 6), hides.milk, side * 0.045, 0.03, -0.135);
    blob(face, hides.face, 0.05, side * 0.15, 0.01, 0.02, 0.5, 0.9, 0.7);
  }
  piece(face, new SphereGeometry(0.04, 10, 8), skin.socket, 0, -0.07, -0.11).scale.set(1.4, 0.7, 0.5);
  return face;
}

export class Mutation extends Creature {
  constructor(scene) {
    super(scene, {
      palette: 'mutant',
      sides: [1, -1, 1],
      upper: 0.9,
      fore: 0.95,
      shoulder: new Vector3(0.52, 1.68, -0.23),
      home: new Vector3(0.55, 0, -0.32),
      upperWidth: [0.17, 0.12],
      foreWidth: [0.12, 0.085],
      elbowWidth: 0.12,
    });
    const [paw, hoof, small] = this.arms;
    for (const part of [paw.upper, paw.fore, paw.elbow]) part.material = this.hides.fur;
    for (const part of [hoof.upper, hoof.fore, hoof.elbow]) part.material = this.hides.pig;
    hoof.width = 0.72;
    for (const part of [small.upper, small.fore, small.elbow]) part.material = this.hides.ape;
    small.width = 0.68;
    small.reach = 0.85;
    small.shoulder.set(0.16, 1.27, -0.62);
    small.rest.set(0.12, 0, -1.0);
    this.twitch = 0;
    this.lastTime = performance.now();
  }

  buildBody(skin) {
    const hides = mutantHides();
    this.hides = hides;
    this.handCount = 0;
    const torso = new Group();
    torso.position.set(0, TORSO_HEIGHT, 0.25);
    this.root.add(torso);
    this.torso = torso;
    blob(torso, skin.meat, 0.42, 0, 0, 0, 0.86, 0.85, 0.95);
    const waist = taper(torso, skin.meat, 0.31, 0.35);
    span(waist, new Vector3(0, 0, 0), new Vector3(0, 0.55, -0.22));
    const chest = blob(torso, skin.meat, 0.52, 0, 0.75, -0.32, 0.8, 1.1, 0.74);
    chest.rotation.x = -0.4;
    hide(torso, hides.fur, 0.3, 1.0, -0.28, 3.6, 2.6, 4.2);
    hide(torso, hides.fur, 0.18, 0.35, 0.12, 3.2, 3.4, 3.8);
    hide(torso, hides.pig, -0.32, 0.82, -0.36, 3.2, 3.4, 3.6);
    hide(torso, hides.ape, 0.36, 0.5, -0.32, 2.6, 2.8, 2.6);
    const opening = blob(torso, skin.inner, 0.2, -0.05, 0.5, -0.66, 1.1, 1.0, 0.4);
    opening.rotation.x = -0.35;
    blob(torso, skin.dark, 0.12, 0.25, 0.25, -0.5, 0.8, 1.2, 0.6);
    stitches(torso, hides.thread, new Vector3(-0.05, 1.25, -0.42), new Vector3(-0.12, 0.35, -0.72), 9);
    stitches(torso, hides.thread, new Vector3(0.12, 1.2, -0.02), new Vector3(0.42, 0.8, -0.44), 6);
    stitches(torso, hides.thread, new Vector3(-0.3, 0.1, 0.25), new Vector3(0.25, 0.25, 0.32), 6);
    blob(torso, hides.fur, 0.19, 0.46, 0.9, -0.48, 1.05, 1, 1.1);
    blob(torso, hides.pig, 0.16, -0.45, 0.9, -0.48, 1, 0.95, 1);
    const neck = taper(torso, hides.fur, 0.16, 0.12);
    span(neck, new Vector3(0, 1.0, -0.6), new Vector3(0, 1.18, -0.84));
    const { head, jaw } = buildMutantHead(skin, hides);
    head.position.set(0, 1.27, -0.92);
    head.rotation.x = 0.12;
    torso.add(head);
    this.head = head;
    this.jaw = jaw;
    const pigNeck = taper(torso, hides.pig, 0.12, 0.09);
    span(pigNeck, new Vector3(-0.42, 1.0, -0.42), new Vector3(-0.52, 1.18, -0.62));
    this.pig = pigHead(torso, skin, hides);
    this.pig.position.set(-0.56, 1.25, -0.7);
    this.pig.scale.setScalar(1.05);
    this.face = apeFace(torso, skin, hides);
    this.face.position.set(0.44, 0.52, -0.42);
    this.face.rotation.y = -0.9;
    this.rests = [this.head.rotation.clone(), new Vector3(0.1, 0.5, 0.3), new Vector3(0.1, -0.9, -0.2)];
    this.pig.rotation.set(0.1, 0.5, 0.3);
    this.face.rotation.set(0.1, -0.9, -0.2);
    const tail = new Group();
    tail.position.set(0.05, 0.1, 0.38);
    torso.add(tail);
    for (let i = 0; i < 7; i++) {
      const angle = i * 0.9;
      blob(tail, hides.pig, 0.035, Math.cos(angle) * 0.06, i * 0.02, 0.05 + Math.sin(angle) * 0.06 + i * 0.012);
    }
    for (const side of [-1, 1]) {
      const thigh = taper(torso, side > 0 ? hides.fur : hides.pig, 0.07, 0.04);
      span(thigh, new Vector3(side * 0.22, -0.2, 0.2), new Vector3(side * 0.3, -0.5, 0.42));
      blob(torso, side > 0 ? hides.fur : hides.pig, 0.05, side * 0.3, -0.52, 0.43);
    }
  }

  buildHand(scene, skin) {
    const index = this.handCount++;
    const hand = new Group();
    const hides = this.hides;
    if (index === 0) {
      blob(hand, hides.fur, 0.11, 0, 0.05, -0.02, 1.15, 0.6, 1.2);
      for (let i = 0; i < 4; i++) {
        const x = (i - 1.5) * 0.055;
        blob(hand, hides.fur, 0.04, x, 0.03, -0.12, 1, 0.8, 1.2);
        const claw = piece(hand, new ConeGeometry(0.016, 0.07, 8), skin.claw, x, 0.02, -0.17);
        claw.rotation.x = -Math.PI / 2 - 0.4;
      }
    } else if (index === 1) {
      blob(hand, hides.pig, 0.07, 0, 0.13, 0, 1, 1.3, 1);
      for (const side of [-1, 1]) {
        const toe = piece(hand, new CylinderGeometry(0.035, 0.045, 0.1, 10), hides.hoof, side * 0.03, 0.05, -0.01);
        toe.scale.set(0.8, 1, 1.25);
      }
    } else {
      const inner = new Group();
      inner.scale.setScalar(0.62);
      hand.add(inner);
      blob(inner, hides.face, 0.1, 0, 0.05, 0, 1.1, 0.55, 1.2);
      for (let i = 0; i < 4; i++) {
        const angle = (i - 1.5) * 0.34;
        const finger = new Group();
        finger.position.set(Math.sin(angle) * 0.08, 0.035, -Math.cos(angle) * 0.08);
        finger.rotation.y = -angle;
        inner.add(finger);
        const bone = piece(finger, new CylinderGeometry(0.02, 0.026, 0.2, 8), hides.face, 0, 0, -0.1);
        bone.rotation.x = Math.PI / 2 + 0.3;
      }
    }
    scene.add(hand);
    return hand;
  }

  openMouth(mouth) {
    this.jaw.rotation.x += (-mouth * 0.6 - this.jaw.rotation.x) * 0.25;
  }

  pose(mouth) {
    super.pose(mouth);
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.twitch -= dt;
    if (this.twitch <= 0) {
      this.twitch = TWITCH_SHORTEST + Math.random() * (TWITCH_LONGEST - TWITCH_SHORTEST);
      this.jerk = [0, 1, 2].map(() => new Vector3((Math.random() - 0.5) * 0.5, (Math.random() - 0.5) * 0.7, (Math.random() - 0.5) * 0.6));
    }
    if (!this.jerk) return;
    [this.head, this.pig, this.face].forEach((part, index) => {
      const rest = this.rests[index];
      const jerk = this.jerk[index];
      part.rotation.x += (rest.x + jerk.x - part.rotation.x) * Math.min(1, dt * 30);
      part.rotation.y += (rest.y + jerk.y - part.rotation.y) * Math.min(1, dt * 30);
      part.rotation.z += (rest.z + jerk.z - part.rotation.z) * Math.min(1, dt * 30);
    });
  }
}
