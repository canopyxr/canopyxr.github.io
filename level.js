import {
  Mesh, Group, BoxGeometry, CylinderGeometry, IcosahedronGeometry, PlaneGeometry, CircleGeometry,
  ConeGeometry, MeshLambertMaterial, MeshBasicMaterial, InstancedMesh, Object3D, Color,
  Vector3, Quaternion, Euler, BufferAttribute, Box3, DoubleSide, TorusGeometry,
} from 'three';
import { BoxCollider, CylinderCollider } from './physics.js';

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
const BARRIER_HEIGHT = 400;
const SPAWNS = [
  [-14, -20], [18, -16], [-24, 22], [24, 16], [0, 26], [6, -16], [-29, 0], [29, -10], [14, 26], [-19, -18], [12, 4], [-4, 13],
];
const PADS = [[4.6, 5], [2.8, -10.6], [-4, -9.5], [13, -11], [21, 2], [-20, 14]];
const ICE = { x: 7.5, z: 13.5, width: 6, depth: 4 };
const POOL = { x: -9.5, z: 3.5, width: 5, depth: 4.5, wall: 1.3, water: 1.15 };
const RACK = { x: -4.5, z: 0.75 };
const TABLE = { x: -3.8, z: 3.15, width: 2.4, depth: 0.9, top: 0.5 };
const BARREL = { x: -5.6, z: 0.7, radius: 0.2, height: 0.5 };
const LANE = { x: -1.5, z: 18, length: 10, width: 1.1 };
const HOOP = { tree: 10, z: 8.5, trunk: 0.65, rim: 1.75 };
const TRAMPOLINE = { x: -28, z: -28, size: 7 };
const RANGE = { line: -17.5, x: 1, width: 9 };
const TARGETS = [[-2.6, -27, 1.1], [-0.6, -27.5, 1.6], [1.4, -27, 1.2], [3.4, -27.5, 1.7], [-1.6, -30, 2.1], [2.6, -30, 2.0]];
const BOW_STAND = { x: -6.5, z: -0.2 };
const LAUNCHER_CRATE = { x: -3.7, z: -0.4 };
const CRATES = [[22.5, 0.5, 21.5, 0], [23.6, 0.5, 21.5, 0], [23.05, 1.5, 21.5, 0.12], [27.5, 0.5, 22.5, 0], [27.5, 1.5, 22.5, 0.25], [21.5, 0.5, 26, 0.4]];
const WHITEBOARD = { x: 0.5, z: -3.5, yaw: -0.07 };
const HEALTH_PACKS = [[6, -4], [-12, -8.5], [16, 20], [-8, 22]];
const VINES = [
  { anchor: new Vector3(8, 8.4, 7), length: 7.1 },
  { anchor: new Vector3(-8.2, 7.9, 6.6), length: 6.6 },
];

function crowded(x, z) {
  if (Math.hypot(x, z - 3) < 2.2 || Math.hypot(x + 2.6, z - 0.9) < 1.2 || Math.hypot(x - RACK.x, z - RACK.z) < 1) return true;
  if (PADS.some(([px, pz]) => Math.hypot(x - px, z - pz) < 1.1)) return true;
  if (Math.abs(x - TABLE.x) < TABLE.width / 2 + 0.3 && Math.abs(z - TABLE.z) < TABLE.depth / 2 + 0.3) return true;
  if (Math.abs(x - LANE.x) < LANE.length / 2 + 0.8 && Math.abs(z - LANE.z) < LANE.width / 2 + 0.4) return true;
  if (Math.hypot(x - BARREL.x, z - BARREL.z) < 0.5) return true;
  if (x < TRAMPOLINE.x + TRAMPOLINE.size / 2 + 0.5 && z < TRAMPOLINE.z + TRAMPOLINE.size / 2 + 0.5) return true;
  if (Math.abs(x - RANGE.x) < RANGE.width / 2 + 0.5 && z < RANGE.line + 0.6 && z > -31.5) return true;
  if (Math.hypot(x - BOW_STAND.x, z - BOW_STAND.z) < 0.5 || Math.hypot(x - LAUNCHER_CRATE.x, z - LAUNCHER_CRATE.z) < 0.8) return true;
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
  const pieces = [];
  let breakable = true;

  function box(x, y, z, width, height, depth, color, rotation, kind) {
    const quaternion = new Quaternion().setFromEuler(rotation || new Euler());
    const mesh = new Mesh(new BoxGeometry(width, height, depth), lambert(color));
    mesh.position.set(x, y, z);
    mesh.quaternion.copy(quaternion);
    level.add(mesh);
    const surface = kind || (woody.has(color) ? 'wood' : 'rock');
    if (y - height / 2 < 0.1) footprints.push([x, z, Math.hypot(width, depth) / 2 + 0.1]);
    const collider = world.add(new BoxCollider(new Vector3(x, y, z), new Vector3(width, height, depth), quaternion, surface));
    if (breakable && surface !== 'ice') pieces.push({ kind: 'box', mesh, collider });
    return mesh;
  }

  function post(x, z, radius, bottom, top, color) {
    const sides = 12;
    const outer = radius / Math.cos(Math.PI / sides);
    const mesh = new Mesh(new CylinderGeometry(outer * 0.97, outer, top - bottom, sides), lambert(color));
    mesh.position.set(x, (top + bottom) / 2, z);
    level.add(mesh);
    const collider = world.add(new CylinderCollider(x, z, bottom, top, radius));
    if (bottom < 0.1) footprints.push([x, z, radius + 0.15]);
    if (breakable) pieces.push({ kind: 'cylinder', mesh, collider });
    return mesh;
  }

  function pieceOf(mesh) {
    return pieces.find((piece) => piece.mesh === mesh);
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

    for (const [x, , z] of CRATES) footprints.push([x, z, 0.8]);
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
  breakable = false;
  for (const [offset, height, thickness] of wallPieces) {
    const shade = random() < 0.5 ? palette.rock : palette.rockDark;
    box(offset, height / 2, -half - thickness / 2, 9.6, height, thickness, shade);
    box(offset, height / 2, half + thickness / 2, 9.6, height + 0.35, thickness + 0.1, shade);
    box(-half - thickness / 2, height / 2, offset, thickness + 0.05, height + 0.2, 9.6, shade);
    box(half + thickness / 2, height / 2, offset, thickness + 0.15, height - 0.25, 9.6, shade);
  }
  breakable = true;
  for (const [x, z, width, depth] of [[0, -half - 1, half * 2 + 4, 2], [0, half + 1, half * 2 + 4, 2], [-half - 1, 0, 2, half * 2 + 4], [half + 1, 0, 2, half * 2 + 4]]) {
    const barrier = world.add(new BoxCollider(new Vector3(x, BARRIER_HEIGHT / 2, z), new Vector3(width, BARRIER_HEIGHT, depth), new Quaternion(), 'rock'));
    barrier.ghost = true;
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
    const trunk = pieceOf(post(tree.x, tree.z, tree.radius, 0, tree.height, palette.bark));
    trunk.decor = [];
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
      trunk.decor.push({ mesh: leaf });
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
  const deck = pieceOf(box(house.x, deckY, house.z, 5, 0.22, 5, palette.plank));
  deck.decor = [];
  for (let i = 0; i < 4; i++) {
    const beam = new Mesh(new BoxGeometry(0.16, 0.16, 5.2), lambert(palette.wood));
    beam.position.set(house.x - 2 + i * 1.33, deckY - 0.19, house.z);
    level.add(beam);
    deck.decor.push({ mesh: beam });
  }
  for (const rail of [
    box(house.x, deckY + 0.5, house.z - 2.45, 5, 0.12, 0.12, palette.wood),
    box(house.x - 2.45, deckY + 0.5, house.z, 0.12, 0.12, 4.78, palette.wood),
    box(house.x + 2.45, deckY + 0.5, house.z, 0.12, 0.12, 4.78, palette.wood),
  ]) pieceOf(rail).restsOn = [deck];
  for (const [px, pz] of [[-2.45, -2.45], [2.45, -2.45], [-2.45, 0.8], [2.45, 0.8], [-2.45, 2.4], [2.45, 2.4]]) {
    const postMesh = new Mesh(new BoxGeometry(0.1, 0.5, 0.1), lambert(palette.wood));
    postMesh.position.set(house.x + px, deckY + 0.36, house.z + pz);
    level.add(postMesh);
    deck.decor.push({ mesh: postMesh });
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
    [-5, -1.2, 1.4, 0.9, 1.2, 1.1], [12, -2, 3, 2.2, 2.4, 0.7],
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

  breakable = false;
  box(RACK.x, 0.54, RACK.z - 0.19, 1.3, 1.08, 0.04, palette.wood);
  for (const side of [-1, 1]) box(RACK.x + side * 0.625, 0.54, RACK.z, 0.05, 1.08, 0.42, palette.plank);
  const shelves = [0.3, 0.62, 0.94];
  for (const height of shelves) box(RACK.x, height, RACK.z + 0.005, 1.21, 0.04, 0.39, palette.plank);
  breakable = true;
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

  const top = TABLE.top;
  box(TABLE.x, top - 0.03, TABLE.z, TABLE.width, 0.06, TABLE.depth, palette.plank);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      box(TABLE.x + sx * (TABLE.width / 2 - 0.08), (top - 0.06) / 2, TABLE.z + sz * (TABLE.depth / 2 - 0.08), 0.06, top - 0.06, 0.06, palette.wood);
    }
  }
  shadow(TABLE.x, TABLE.z, 1.4, 0.2);

  const barrelWood = new MeshLambertMaterial({ color: palette.wood, flatShading: true, side: DoubleSide });
  const barrel = new Mesh(new CylinderGeometry(BARREL.radius, BARREL.radius * 0.9, BARREL.height, 14, 1, true), barrelWood);
  barrel.position.set(BARREL.x, BARREL.height / 2, BARREL.z);
  const barrelFloor = new Mesh(new CylinderGeometry(BARREL.radius * 0.9, BARREL.radius * 0.9, 0.02, 14), lambert(palette.barkDark));
  barrelFloor.position.set(BARREL.x, 0.25, BARREL.z);
  for (const height of [0.08, 0.42]) {
    const hoop = new Mesh(new CylinderGeometry(BARREL.radius + 0.006, BARREL.radius + 0.006, 0.03, 14, 1, true), new MeshLambertMaterial({ color: 0x3a3d40, side: DoubleSide }));
    hoop.position.set(BARREL.x, height, BARREL.z);
    level.add(hoop);
  }
  level.add(barrel, barrelFloor);
  world.add(new CylinderCollider(BARREL.x, BARREL.z, 0, BARREL.height, BARREL.radius, 'wood'));
  shadow(BARREL.x, BARREL.z, 0.35, 0.22);

  box(LANE.x, 0.01, LANE.z, LANE.length, 0.02, LANE.width, palette.plank, undefined, 'wood');
  box(LANE.x - LANE.length / 2 - 0.2, 0.3, LANE.z, 0.2, 0.6, LANE.width + 0.3, palette.wood);
  box(LANE.x + LANE.length / 2 - 0.3, 0.17, LANE.z - 0.95, 0.4, 0.34, 0.4, palette.wood);
  box(LANE.x + LANE.length / 2 + 0.1, 0.4, LANE.z + 0.95, 0.12, 0.8, 0.12, palette.rockDark);
  const laneBoardX = LANE.x - LANE.length / 2 - 0.7;
  for (const side of [-1, 1]) post(laneBoardX, LANE.z + side * 0.8, 0.05, 0, 1.0, palette.rockDark);
  box(laneBoardX, 1.35, LANE.z, 0.06, 0.7, 1.8, palette.rockDark);
  const pins = [];
  for (let row = 0; row < 4; row++) {
    for (let spot = 0; spot <= row; spot++) {
      pins.push(new Vector3(LANE.x - LANE.length / 2 + 1.6 - row * 0.26, 0.02, LANE.z + (spot - row / 2) * 0.3));
    }
  }

  const boardX = HOOP.tree - HOOP.trunk - 0.13;
  box(boardX, HOOP.rim + 0.17, HOOP.z, 0.03, 0.45, 0.6, 0xf2f2f2, undefined, 'wood');
  box(boardX + 0.07, HOOP.rim + 0.17, HOOP.z, 0.12, 0.08, 0.08, palette.rockDark);
  const rimCenter = new Vector3(boardX - 0.24, HOOP.rim, HOOP.z);
  const rim = new Mesh(new TorusGeometry(0.2, 0.01, 6, 20), lambert(0xd8541e));
  rim.rotation.x = Math.PI / 2;
  rim.position.copy(rimCenter);
  const rimArm = new Mesh(new BoxGeometry(0.05, 0.015, 0.04), lambert(0xd8541e));
  rimArm.position.set(boardX - 0.035, HOOP.rim, HOOP.z);
  const net = new Mesh(new CylinderGeometry(0.2, 0.13, 0.24, 12, 3, true), new MeshBasicMaterial({ color: 0xf4f4f0, wireframe: true, transparent: true, opacity: 0.7 }));
  net.position.set(rimCenter.x, HOOP.rim - 0.125, HOOP.z);
  level.add(rim, rimArm, net);
  const lineColor = lambert(0xd8541e);
  for (const [dy, dz, h, d] of [[0.02, 0, 0.012, 0.22], [0.18, 0, 0.012, 0.22], [0.1, -0.104, 0.172, 0.012], [0.1, 0.104, 0.172, 0.012]]) {
    const line = new Mesh(new BoxGeometry(0.004, h, d), lineColor);
    line.position.set(boardX - 0.017, HOOP.rim + dy, HOOP.z + dz);
    level.add(line);
  }

  const bed = TRAMPOLINE;
  box(bed.x, 0.15, bed.z, bed.size, 0.3, bed.size, palette.padBase);
  box(bed.x, 0.33, bed.z, bed.size - 0.4, 0.06, bed.size - 0.4, 0x2f6fd0, undefined, 'bounce');
  for (const [dx, dz, w, d] of [[0, -1, bed.size, 0.2], [0, 1, bed.size, 0.2], [-1, 0, 0.2, bed.size - 0.4], [1, 0, 0.2, bed.size - 0.4]]) {
    box(bed.x + dx * (bed.size / 2 - 0.1), 0.34, bed.z + dz * (bed.size / 2 - 0.1), w, 0.08, d, palette.pad);
  }
  const springLength = bed.size + 1;
  const springStart = -ARENA + springLength / 2;
  box(-ARENA + 0.06, 1.75, springStart, 0.12, 2.8, springLength, 0x2f6fd0, undefined, 'spring');
  box(springStart + 0.06, 1.75, -ARENA + 0.06, springLength - 0.12, 2.8, 0.12, 0x2f6fd0, undefined, 'spring');
  for (let i = 0; i < 5; i++) {
    const along = springStart - springLength / 2 + 0.8 + i * ((springLength - 1.6) / 4);
    box(-ARENA + 0.125, 1.75, along, 0.015, 2.6, 0.08, palette.pad);
    box(along, 1.75, -ARENA + 0.125, 0.08, 2.6, 0.015, palette.pad);
  }

  box(RANGE.x, 0.5, RANGE.line, RANGE.width, 1, 0.45, palette.wood);
  box(RANGE.x, 1.02, RANGE.line, RANGE.width + 0.1, 0.04, 0.55, palette.plank);
  for (const [x, z] of [[RANGE.x - RANGE.width / 2 - 0.3, -24], [RANGE.x + RANGE.width / 2 + 0.3, -24]]) {
    box(x, 0.4, z, 0.3, 0.8, 13, palette.stone);
  }
  const rangeBoard = { position: new Vector3(RANGE.x + RANGE.width / 2 + 1.5, 1.7, RANGE.line - 1.4), yaw: -0.8 };
  const boardPost = post(rangeBoard.position.x, rangeBoard.position.z, 0.07, 0, 1.35, palette.rockDark);
  boardPost.rotation.y = rangeBoard.yaw;

  box(LAUNCHER_CRATE.x, 0.2, LAUNCHER_CRATE.z, 1.1, 0.4, 0.4, 0xa8743f, undefined, 'wood');
  post(BOW_STAND.x, BOW_STAND.z, 0.05, 0, 1.25, palette.wood);
  box(BOW_STAND.x, 0.03, BOW_STAND.z, 0.4, 0.06, 0.4, palette.plank);

  const hoopPanel = new Vector3(boardX - 0.012, HOOP.rim + 0.55, HOOP.z);
  box(boardX + 0.098, HOOP.rim + 0.55, HOOP.z, 0.22, 0.28, 0.62, palette.rockDark);
  post(HOOP.tree - 2.4, HOOP.z + 1.4, 0.06, 0, 0.9, palette.rockDark);

  const perches = trees.map((tree) => new Vector3(tree.x, tree.height + 1, tree.z));
  const props = {
    table: { center: new Vector3(TABLE.x, TABLE.top, TABLE.z), width: TABLE.width, depth: TABLE.depth },
    barrel: new Vector3(BARREL.x, 0.26, BARREL.z),
    lane: {
      pins,
      ball: new Vector3(LANE.x + LANE.length / 2 - 0.3, 0.34, LANE.z - 0.95),
      button: new Vector3(LANE.x + LANE.length / 2 + 0.1, 0.8, LANE.z + 0.95),
      board: new Vector3(laneBoardX + 0.031, 1.35, LANE.z),
      foul: LANE.x + LANE.length / 2 - 1.5,
    },
    hoop: {
      rim: rimCenter, radius: 0.2, board: new Vector3(boardX, HOOP.rim + 0.17, HOOP.z), balls: [new Vector3(8.2, 0.12, 7.4), new Vector3(8.7, 0.12, 7.0)],
      panel: hoopPanel, button: new Vector3(HOOP.tree - 2.4, 0.9, HOOP.z + 1.4),
    },
    range: {
      targets: TARGETS.map(([x, z, height]) => ({ base: new Vector3(x, 0, z), height })),
      board: rangeBoard,
      button: new Vector3(RANGE.x + RANGE.width / 2 - 0.4, 1.04, RANGE.line),
    },
    launcher: new Vector3(LAUNCHER_CRATE.x - 0.1, 0.4 + 0.056, LAUNCHER_CRATE.z),
    bowStand: new Vector3(BOW_STAND.x + 0.064, 0.06 + 0.55, BOW_STAND.z),
    knives: new Vector3(TABLE.x + 0.92, TABLE.top, TABLE.z - 0.15),
    crates: CRATES.map(([x, y, z, yaw]) => ({ position: new Vector3(x, y, z), yaw })),
    healthPacks: HEALTH_PACKS.map(([x, z]) => new Vector3(x, 0, z)),
    whiteboard: { position: new Vector3(WHITEBOARD.x, 0, WHITEBOARD.z), yaw: WHITEBOARD.yaw },
    bossSpot: new Vector3(TRAMPOLINE.x + TRAMPOLINE.size / 2 + 2, 0, TRAMPOLINE.z + TRAMPOLINE.size / 2 + 2),
    pads: [
      ...PADS.map(([x, z]) => ({ position: new Vector3(x, 0.18, z), radius: 0.8 })),
      { position: new Vector3(TRAMPOLINE.x, 0.36, TRAMPOLINE.z), radius: TRAMPOLINE.size / 2 - 0.2 },
    ],
  };
  const spawns = SPAWNS.map(([x, z]) => new Vector3(x, 0, z));
  const parkour = {
    stumps: steps.map(([x, z, , top]) => new Vector3(x, top, z)),
    deck: new Vector3(1.2, deckY + 0.11, -10.4),
    exit: new Vector3(1.2, deckY + 0.11, -9.6),
  };
  return { spawn: new Vector3(0, 0, 3.4), spawnYaw: 0, perches, rackSlots, pool, vines: VINES, spawns, parkour, props, pieces };
}

export const SKY = palette.sky;
