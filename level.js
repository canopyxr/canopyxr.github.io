import {
  Mesh, Group, BoxGeometry, CylinderGeometry, IcosahedronGeometry, PlaneGeometry, CircleGeometry,
  ConeGeometry, MeshLambertMaterial, MeshBasicMaterial, InstancedMesh, Object3D, Color,
  Vector3, Quaternion, Euler, BufferAttribute, Box3, DoubleSide,
} from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { BoxCollider, CylinderCollider } from './physics.js';
import { HIDDEN_IN_FIRST_PERSON } from './avatar.js';

const palette = {
  grass: 0x6d8f3f,
  grassDark: 0x56762f,
  bark: 0x5b4130,
  barkDark: 0x46311f,
  leaves: [0x3f6b2a, 0x4d7b30, 0x355d25],
  rock: 0x8a8378,
  rockDark: 0x6f695f,
  wood: 0x9a6a3f,
  plank: 0xb5814c,
  sky: 0xd9e4cf,
  ice: 0xcfe6ee,
  pad: 0xff6b3d,
  padRing: 0xffc9a8,
  padBase: 0x3a3f44,
  stone: 0x9b958a,
  sand: 0xd8c48f,
  water: 0x2f8fb0,
};

const ARENA = 32;
const SPAWNS = [
  [-24, -24], [18, -16], [-24, 22], [24, 16], [0, 26], [2, -22], [-29, 0], [29, -10], [14, 26], [-19, -18], [12, 4], [-4, 13],
];
const PADS = [[4.6, 5], [2.8, -10.6], [-4, -9.5], [13, -11], [21, 2], [-20, 14]];
const ICE = { x: 7.5, z: 13.5, width: 6, depth: 4 };
const POOL = { x: -9.5, z: 3.5, width: 5, depth: 4.5, wall: 1.3, water: 1.15 };
const RACK = { x: -4.5, z: 0.75 };
const VINES = [
  { anchor: new Vector3(8, 8.4, 7), length: 7.1 },
  { anchor: new Vector3(-8.2, 7.9, 6.6), length: 6.6 },
];

function crowded(x, z) {
  if (Math.hypot(x, z - 3) < 2.2 || Math.hypot(x + 2.6, z - 0.9) < 1.2 || Math.hypot(x - RACK.x, z - RACK.z) < 1) return true;
  if (PADS.some(([px, pz]) => Math.hypot(x - px, z - pz) < 1.1)) return true;
  if (Math.abs(x - ICE.x) < ICE.width / 2 + 0.2 && Math.abs(z - ICE.z) < ICE.depth / 2 + 0.2) return true;
  return Math.abs(x - POOL.x) < POOL.width / 2 + 0.6 && Math.abs(z - POOL.z) < POOL.depth / 2 + 0.6;
}

let seed = 7;
function random() {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
}

function lambert(color) {
  return new MeshLambertMaterial({ color, flatShading: true });
}

function jitter(geometry, amount) {
  const position = geometry.attributes.position;
  const offsets = new Map();
  for (let i = 0; i < position.count; i++) {
    const key = `${position.getX(i).toFixed(3)},${position.getY(i).toFixed(3)},${position.getZ(i).toFixed(3)}`;
    if (!offsets.has(key)) offsets.set(key, [(random() - 0.5) * amount, (random() - 0.5) * amount, (random() - 0.5) * amount]);
    const [x, y, z] = offsets.get(key);
    position.setXYZ(i, position.getX(i) + x, position.getY(i) + y, position.getZ(i) + z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function buildLevel(scene, world) {
  const level = new Group();
  scene.add(level);

  const woody = new Set([palette.bark, palette.barkDark, palette.wood, palette.plank]);
  const footprints = [];

  function box(x, y, z, width, height, depth, color, rotation, kind) {
    const quaternion = new Quaternion().setFromEuler(rotation || new Euler());
    const mesh = new Mesh(new BoxGeometry(width, height, depth), lambert(color));
    mesh.position.set(x, y, z);
    mesh.quaternion.copy(quaternion);
    level.add(mesh);
    const surface = kind || (woody.has(color) ? 'wood' : 'rock');
    if (y - height / 2 < 0.1) footprints.push([x, z, Math.hypot(width, depth) / 2 + 0.1]);
    world.add(new BoxCollider(new Vector3(x, y, z), new Vector3(width, height, depth), quaternion, surface));
    return mesh;
  }

  function post(x, z, radius, bottom, top, color) {
    const sides = 12;
    const outer = radius / Math.cos(Math.PI / sides);
    const mesh = new Mesh(new CylinderGeometry(outer * 0.97, outer, top - bottom, sides), lambert(color));
    mesh.position.set(x, (top + bottom) / 2, z);
    level.add(mesh);
    world.add(new CylinderCollider(x, z, bottom, top, radius));
    if (bottom < 0.1) footprints.push([x, z, radius + 0.15]);
    return mesh;
  }

  function buildOutskirts() {
    box(26.5, 2, -26, 3, 4, 3, palette.stone);
    box(24.4, 1.5, -26, 1.2, 3, 1.4, palette.stone);
    box(23.2, 1, -26, 1.2, 2, 1.4, palette.stone);
    box(22, 0.5, -26, 1.2, 1, 1.4, palette.stone);
    box(26.5, 4.25, -27.4, 3, 0.5, 0.2, palette.stone);
    box(27.9, 4.25, -26, 0.2, 0.5, 2.6, palette.stone);
    box(26.5, 4.25, -24.6, 3, 0.5, 0.2, palette.stone);
    box(21.5, 0.6, -21.5, 3, 1.2, 0.4, palette.stone, new Euler(0, 0.3, 0));
    box(24.5, 1.1, -20.8, 2.2, 2.2, 0.45, palette.rockDark);
    box(28.5, 0.7, -21.5, 0.45, 1.4, 3, palette.stone);
    box(22.5, 1.25, -28.5, 0.6, 2.5, 0.6, palette.stone);
    box(29, 0.4, -29.5, 1.5, 0.8, 1.5, palette.rockDark);
    shadow(26.5, -26, 2.6, 0.22);

    const crate = 0xa8743f;
    box(22.5, 0.5, 21.5, 1, 1, 1, crate, undefined, 'wood');
    box(23.6, 0.5, 21.5, 1, 1, 1, crate, undefined, 'wood');
    box(23.05, 1.5, 21.5, 1, 1, 1, crate, new Euler(0, 0.12, 0), 'wood');
    box(27.5, 0.5, 22.5, 1, 1, 1, crate, undefined, 'wood');
    box(27.5, 1.5, 22.5, 1, 1, 1, crate, new Euler(0, 0.25, 0), 'wood');
    box(21.5, 0.5, 26, 1, 1, 1, crate, new Euler(0, 0.4, 0), 'wood');
    box(26, 1.2, 28, 6, 2.4, 2.4, 0x3f6f8c, undefined, 'metal');
    for (let i = 0; i < 9; i++) box(23.4 + i * 0.65, 1.2, 26.79, 0.08, 2.2, 0.02, 0x345c74, undefined, 'metal');
    shadow(25, 25, 4, 0.18);

    box(-27, 1.6, -6, 3, 3.2, 3, palette.rock);
    box(-27, 1.6, 6, 3, 3.2, 3, palette.rockDark);
    box(-27, 3.35, 0, 0.8, 0.3, 12, palette.bark);

    for (const [x, z, width, height, depth, turn] of [[25, -6, 2.4, 1.6, 2, 0.5], [24, 7, 2, 1.2, 2.6, 1.2], [28.5, 0.5, 1.8, 2.2, 1.8, 0.2], [-22, 16, 2.2, 1.4, 1.8, 0.8], [15, 15, 1.6, 1.1, 2.2, 2.1]]) {
      box(x, height * 0.42, z, width, height, depth, palette.rock, new Euler(0.05, turn, -0.04));
      shadow(x, z, Math.max(width, depth) * 0.85, 0.2);
    }
  }

  function shadow(x, z, radius, opacity) {
    const mesh = new Mesh(
      new CircleGeometry(radius, 20),
      new MeshBasicMaterial({
        color: 0x1d2a12, transparent: true, opacity, depthWrite: false,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      }),
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.012, z);
    level.add(mesh);
  }

  const groundGeometry = new PlaneGeometry(160, 160, 80, 80);
  groundGeometry.rotateX(-Math.PI / 2);
  const groundColors = [];
  const tint = new Color();
  for (let i = 0; i < groundGeometry.attributes.position.count; i++) {
    tint.set(random() < 0.5 ? palette.grass : palette.grassDark).offsetHSL(0, 0, (random() - 0.5) * 0.04);
    groundColors.push(tint.r, tint.g, tint.b);
  }
  groundGeometry.setAttribute('color', new BufferAttribute(new Float32Array(groundColors), 3));
  const ground = new Mesh(groundGeometry, new MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  level.add(ground);
  world.add(new BoxCollider(new Vector3(0, -1, 0), new Vector3(160, 2, 160), new Quaternion(), 'grass'));

  const half = ARENA;
  const wallPieces = [
    [-28.5, 4.4, 1.2], [-19, 3.6, 0.95], [-9.5, 5.0, 1.15], [0, 4.2, 1.0], [9.5, 3.4, 1.3], [19, 4.8, 1.05], [28.5, 3.9, 1.4],
  ];
  for (const [offset, height, thickness] of wallPieces) {
    const shade = random() < 0.5 ? palette.rock : palette.rockDark;
    box(offset, height / 2, -half - thickness / 2, 9.6, height, thickness, shade);
    box(offset, height / 2, half + thickness / 2, 9.6, height + 0.35, thickness + 0.1, shade);
    box(-half - thickness / 2, height / 2, offset, thickness + 0.05, height + 0.2, 9.6, shade);
    box(half + thickness / 2, height / 2, offset, thickness + 0.15, height - 0.25, 9.6, shade);
  }

  const leafMaterials = palette.leaves.map(lambert);
  const trees = [
    { x: -7, z: -6, radius: 0.7, height: 11 },
    { x: 8.5, z: -8, radius: 0.8, height: 12 },
    { x: -10, z: 8, radius: 0.6, height: 9.5 },
    { x: 10, z: 8.5, radius: 0.65, height: 10 },
    { x: 0, z: -12, radius: 0.95, height: 13 },
    { x: -20, z: -26, radius: 0.7, height: 10 },
    { x: -8, z: -25, radius: 0.75, height: 11 },
    { x: 10, z: -27, radius: 0.7, height: 10.5 },
    { x: -14, z: 24, radius: 0.8, height: 12 },
    { x: -4, z: 27, radius: 0.65, height: 10 },
    { x: 8, z: 23, radius: 0.7, height: 11 },
    { x: -26, z: -12, radius: 0.7, height: 10 },
    { x: 27, z: 12, radius: 0.75, height: 11 },
  ];
  for (const tree of trees) {
    post(tree.x, tree.z, tree.radius, 0, tree.height, palette.bark);
    const roots = new Mesh(new CylinderGeometry(tree.radius * 1.05, tree.radius * 1.45, 0.5, 12), lambert(palette.barkDark));
    roots.position.set(tree.x, 0.25, tree.z);
    level.add(roots);
    world.add(new CylinderCollider(tree.x, tree.z, 0, 0.5, tree.radius * 1.3));
    shadow(tree.x, tree.z, tree.radius * 4, 0.28);

    const crown = [
      [0, 0, 0, 3.4], [1.6, -0.6, 0.8, 2.4], [-1.4, -0.4, -1.1, 2.6], [0.4, 1.4, -0.5, 2.2],
    ];
    for (const [dx, dy, dz, size] of crown) {
      const leaf = new Mesh(jitter(new IcosahedronGeometry(size, 1), size * 0.18), leafMaterials[Math.floor(random() * 3)]);
      leaf.position.set(tree.x + dx, tree.height + dy, tree.z + dz);
      level.add(leaf);
    }

    let angle = random() * Math.PI * 2;
    for (let y = 1.8; y < tree.height - 2.5; y += 1.25 + random() * 0.4) {
      const length = 1.4 + random() * 0.7;
      const reach = tree.radius * 0.6 + length / 2;
      box(
        tree.x + Math.sin(angle) * reach, y, tree.z + Math.cos(angle) * reach,
        0.26, 0.24, length, palette.bark, new Euler(0, angle, 0),
      );
      angle += 2.1 + random() * 0.6;
    }
  }

  const house = trees[4];
  const deckY = 5.6;
  box(house.x, deckY, house.z, 5, 0.22, 5, palette.plank);
  for (let i = 0; i < 4; i++) {
    const beam = new Mesh(new BoxGeometry(0.16, 0.16, 5.2), lambert(palette.wood));
    beam.position.set(house.x - 2 + i * 1.33, deckY - 0.19, house.z);
    level.add(beam);
  }
  box(house.x, deckY + 0.5, house.z - 2.45, 5, 0.12, 0.12, palette.wood);
  box(house.x - 2.45, deckY + 0.5, house.z, 0.12, 0.12, 4.78, palette.wood);
  box(house.x + 2.45, deckY + 0.5, house.z, 0.12, 0.12, 4.78, palette.wood);
  for (const [px, pz] of [[-2.45, -2.45], [2.45, -2.45], [-2.45, 0.8], [2.45, 0.8], [-2.45, 2.4], [2.45, 2.4]]) {
    const postMesh = new Mesh(new BoxGeometry(0.1, 0.5, 0.1), lambert(palette.wood));
    postMesh.position.set(house.x + px, deckY + 0.36, house.z + pz);
    level.add(postMesh);
  }

  const steps = [
    [3.5, 1.5, 0.45, 0.8], [5, -0.5, 0.4, 1.4], [6, -2.6, 0.4, 2.1], [5.3, -4.8, 0.4, 2.9],
    [3.6, -6.4, 0.4, 3.7], [2.2, -8.2, 0.42, 4.5],
  ];
  for (const [x, z, radius, top] of steps) {
    post(x, z, radius, 0, top, palette.barkDark);
    shadow(x, z, radius * 2.2, 0.22);
  }

  const rocks = [
    [-4, 3, 2.2, 1.4, 1.8, 0.3], [-5, -1.2, 1.4, 0.9, 1.2, 1.1], [12, -2, 3, 2.2, 2.4, 0.7],
    [-12, -2, 2.4, 1.6, 3, 2.4], [-13, 13, 3.2, 2.6, 2.6, 0.4], [3, 12, 2.6, 1.2, 1.6, 1.9],
  ];
  for (const [x, z, width, height, depth, turn] of rocks) {
    box(x, height * 0.42, z, width, height, depth, random() < 0.5 ? palette.rock : palette.rockDark,
      new Euler(0.12 * (random() - 0.5), turn, 0.14 * (random() - 0.5)));
    shadow(x, z, Math.max(width, depth) * 0.85, 0.2);
  }

  box(-3, 0.22, 10, 5, 0.44, 0.5, palette.bark, new Euler(0, 0.35, 0));
  box(-14.6, 1.6, -9, 3, 0.3, 7, palette.rockDark, new Euler(-0.48, 0, 0));
  box(-14.6, 1.75, -14.5, 3, 3.5, 3.6, palette.rock);

  buildOutskirts();

  const tufts = new InstancedMesh(new ConeGeometry(0.07, 0.22, 4), lambert(palette.grassDark), 520);
  const holder = new Object3D();
  let count = 0;
  while (count < 520) {
    const x = (random() - 0.5) * (ARENA * 2 - 2);
    const z = (random() - 0.5) * (ARENA * 2 - 2);
    if (crowded(x, z) || footprints.some(([fx, fz, reach]) => Math.hypot(x - fx, z - fz) < reach)) continue;
    holder.position.set(x, 0.1, z);
    holder.rotation.set(0, random() * 3, 0);
    holder.scale.setScalar(0.7 + random() * 0.8);
    holder.updateMatrix();
    tufts.setMatrixAt(count++, holder.matrix);
  }
  level.add(tufts);

  for (let i = 0; i < 14; i++) {
    const angle = (i / 14) * Math.PI * 2;
    const distance = 52 + random() * 12;
    const hill = new Mesh(jitter(new IcosahedronGeometry(9 + random() * 6, 1), 2.5), leafMaterials[i % 3]);
    hill.position.set(Math.cos(angle) * distance, -2, Math.sin(angle) * distance);
    hill.scale.y = 0.8 + random() * 0.6;
    level.add(hill);
  }

  const mirrorZ = 0.6;
  box(0, 1.25, mirrorZ - 0.1, 2.6, 2.5, 0.1, palette.wood);
  box(-1.3, 1.3, mirrorZ, 0.2, 2.6, 0.24, palette.plank);
  box(1.3, 1.3, mirrorZ, 0.2, 2.6, 0.24, palette.plank);
  box(0, 2.5, mirrorZ, 2.4, 0.2, 0.24, palette.plank);
  box(0, 0.1, mirrorZ, 2.4, 0.2, 0.24, palette.plank);
  const mirror = new Reflector(new PlaneGeometry(2.4, 2.2), {
    textureWidth: 768, textureHeight: 704, color: 0xc8cfc8,
  });
  mirror.position.set(0, 1.3, mirrorZ - 0.03);
  mirror.camera.layers.enable(HIDDEN_IN_FIRST_PERSON);
  level.add(mirror);

  box(RACK.x, 0.54, RACK.z - 0.19, 1.3, 1.08, 0.04, palette.wood);
  for (const side of [-1, 1]) box(RACK.x + side * 0.625, 0.54, RACK.z, 0.05, 1.08, 0.42, palette.plank);
  const shelves = [0.3, 0.62, 0.94];
  for (const height of shelves) box(RACK.x, height, RACK.z + 0.005, 1.21, 0.04, 0.39, palette.plank);
  shadow(RACK.x, RACK.z, 0.75, 0.2);
  const rackSlots = {
    pistol: new Vector3(RACK.x, shelves[0] + 0.02, RACK.z + 0.03),
    shotgun: new Vector3(RACK.x, shelves[1] + 0.02, RACK.z + 0.03),
    rifle: new Vector3(RACK.x, shelves[2] + 0.02, RACK.z + 0.03),
  };

  for (const [x, z] of PADS) {
    const base = new Mesh(new CylinderGeometry(0.88, 0.9, 0.12, 20), lambert(palette.padBase));
    base.position.set(x, 0.06, z);
    const top = new Mesh(new CylinderGeometry(0.8, 0.8, 0.06, 20), lambert(palette.pad));
    top.position.set(x, 0.15, z);
    const ring = new Mesh(new CylinderGeometry(0.42, 0.42, 0.006, 20), lambert(palette.padRing));
    ring.position.set(x, 0.183, z);
    level.add(base, top, ring);
    world.add(new CylinderCollider(x, z, 0, 0.12, 0.9, 'rock'));
    world.add(new CylinderCollider(x, z, 0.12, 0.18, 0.8, 'bounce'));
    shadow(x, z, 1.15, 0.22);
  }

  box(ICE.x, 0.02, ICE.z, ICE.width, 0.06, ICE.depth, palette.ice, undefined, 'ice');
  for (let i = 0; i < 7; i++) {
    const crack = new Mesh(new BoxGeometry(0.6 + random() * 1.2, 0.002, 0.03), lambert(0xf4fbfd));
    crack.position.set(ICE.x + (random() - 0.5) * (ICE.width - 1.6), 0.0505, ICE.z + (random() - 0.5) * (ICE.depth - 1.2));
    crack.rotation.y = random() * Math.PI;
    level.add(crack);
  }

  const basin = { x: POOL.width / 2, z: POOL.depth / 2 };
  box(POOL.x, POOL.wall / 2, POOL.z - basin.z - 0.15, POOL.width + 0.6, POOL.wall, 0.3, palette.stone);
  box(POOL.x, POOL.wall / 2, POOL.z + basin.z + 0.15, POOL.width + 0.6, POOL.wall, 0.3, palette.stone);
  box(POOL.x - basin.x - 0.15, POOL.wall / 2, POOL.z, 0.3, POOL.wall, POOL.depth, palette.stone);
  box(POOL.x + basin.x + 0.15, POOL.wall / 2, POOL.z, 0.3, POOL.wall, POOL.depth, palette.stone);
  box(POOL.x + basin.x + 0.6, 0.3, POOL.z, 0.6, 0.6, 1, palette.stone);
  box(POOL.x, 0, POOL.z, POOL.width, 0.04, POOL.depth, palette.sand, undefined, 'grass');
  const water = new Mesh(
    new PlaneGeometry(POOL.width, POOL.depth),
    new MeshLambertMaterial({ color: palette.water, transparent: true, opacity: 0.55, depthWrite: false, side: DoubleSide }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(POOL.x, POOL.water, POOL.z);
  level.add(water);
  const pool = new Box3(
    new Vector3(POOL.x - basin.x, 0, POOL.z - basin.z),
    new Vector3(POOL.x + basin.x, POOL.water, POOL.z + basin.z),
  );

  const perches = trees.map((tree) => new Vector3(tree.x, tree.height + 1, tree.z));
  const spawns = SPAWNS.map(([x, z]) => new Vector3(x, 0, z));
  const parkour = {
    stumps: steps.map(([x, z, , top]) => new Vector3(x, top, z)),
    deck: new Vector3(1.2, deckY + 0.11, -10.4),
    exit: new Vector3(1.2, deckY + 0.11, -9.6),
  };
  return { spawn: new Vector3(0, 0, 3.4), spawnYaw: 0, perches, rackSlots, pool, vines: VINES, spawns, parkour };
}

export const SKY = palette.sky;
