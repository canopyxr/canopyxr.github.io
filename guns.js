import {
  Group, Object3D, Mesh, BoxGeometry, CylinderGeometry, SphereGeometry, IcosahedronGeometry,
  MeshLambertMaterial, MeshBasicMaterial, AdditiveBlending, Vector3,
} from 'three';

const polymer = new MeshLambertMaterial({ color: 0x2c2e30, flatShading: true });
const steel = new MeshLambertMaterial({ color: 0x1a1b1d, flatShading: true });
const gunmetal = new MeshLambertMaterial({ color: 0x3a3d40, flatShading: true });
const walnut = new MeshLambertMaterial({ color: 0x6b4226, flatShading: true });
const brass = new MeshLambertMaterial({ color: 0xc89a3e, flatShading: true });
const copper = new MeshLambertMaterial({ color: 0xa8653a, flatShading: true });
const hull = new MeshLambertMaterial({ color: 0xb02a22, flatShading: true });
const lens = new MeshBasicMaterial({ color: 0xff2a1a });
const flashMaterial = new MeshBasicMaterial({
  color: 0xffc35a, transparent: true, opacity: 0.95, blending: AdditiveBlending, depthWrite: false,
});

function block(parent, material, width, height, depth, x, y, z) {
  const mesh = new Mesh(new BoxGeometry(width, height, depth), material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function tube(parent, material, radius, length, x, y, z, sides = 10) {
  const mesh = new Mesh(new CylinderGeometry(radius, radius, length, sides), material);
  mesh.rotation.x = Math.PI / 2;
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function marker(parent, x, y, z) {
  const point = new Object3D();
  point.position.set(x, y, z);
  parent.add(point);
  return point;
}

function muzzleFlash(parent, position, size) {
  const burst = new Group();
  burst.position.copy(position);
  burst.add(new Mesh(new IcosahedronGeometry(0.022 * size, 0), flashMaterial));
  const cone = new Mesh(new CylinderGeometry(0.004 * size, 0.02 * size, 0.07 * size, 6, 1, true), flashMaterial);
  cone.rotation.x = -Math.PI / 2;
  cone.position.z = -0.03 * size;
  burst.add(cone);
  burst.visible = false;
  parent.add(burst);
  return burst;
}

function laserModule(parent, x, y, z, width, height, depth) {
  block(parent, steel, width, height, depth, x, y, z);
  const glass = new Mesh(new CylinderGeometry(0.0035, 0.0035, 0.002, 8), lens);
  glass.rotation.x = Math.PI / 2;
  glass.position.set(x, y, z - depth / 2 - 0.001);
  parent.add(glass);
  return marker(parent, x, y, z - depth / 2 - 0.002);
}

function trigger(parent, x, y, z) {
  const pivot = new Group();
  pivot.position.set(x, y, z);
  block(pivot, steel, 0.005, 0.024, 0.006, 0, -0.012, 0);
  parent.add(pivot);
  return pivot;
}

export function buildPistol() {
  const group = new Group();
  const handle = new Group();
  handle.rotation.x = -0.32;
  group.add(handle);
  block(handle, polymer, 0.03, 0.105, 0.047, 0, -0.01, 0.006);
  for (let i = 0; i < 4; i++) block(handle, steel, 0.0312, 0.004, 0.03, 0, -0.045 + i * 0.016, 0.008);
  const magSeat = marker(handle, 0, -0.01, 0.006);
  const loadPort = marker(handle, 0, -0.07, 0.006);

  block(group, polymer, 0.029, 0.022, 0.124, 0, 0.034, -0.098);
  block(group, polymer, 0.029, 0.02, 0.05, 0, 0.036, 0.004);
  block(group, polymer, 0.006, 0.036, 0.007, 0, 0.007, -0.075);
  block(group, polymer, 0.006, 0.006, 0.05, 0, -0.012, -0.053);

  const rack = new Group();
  group.add(rack);
  block(rack, steel, 0.027, 0.032, 0.186, 0, 0.06, -0.072);
  for (let i = 0; i < 5; i++) block(rack, polymer, 0.0278, 0.024, 0.003, 0, 0.06, 0.004 + i * 0.0045);
  block(rack, steel, 0.004, 0.006, 0.006, 0, 0.079, -0.157);
  block(rack, steel, 0.02, 0.006, 0.008, 0, 0.079, 0.012);
  const rackGrip = marker(rack, 0, 0.06, 0.03);

  block(group, steel, 0.013, 0.013, 0.006, 0, 0.06, -0.166);
  const muzzle = marker(group, 0, 0.06, -0.172);
  return {
    group,
    laser: laserModule(group, 0, 0.0135, -0.13, 0.02, 0.02, 0.035),
    trigger: trigger(group, 0, 0.022, -0.042),
    rack,
    rackGrip,
    magSeat,
    loadPort,
    muzzle,
    port: marker(group, 0.016, 0.075, -0.034),
    support: marker(group, 0, -0.05, 0.02),
    burst: muzzleFlash(group, muzzle.position, 1),
  };
}

export function buildShotgun() {
  const group = new Group();
  block(group, walnut, 0.032, 0.05, 0.11, 0, 0, 0.03);
  block(group, walnut, 0.038, 0.1, 0.3, 0, -0.015, 0.23);
  block(group, steel, 0.04, 0.105, 0.02, 0, -0.015, 0.39);
  block(group, gunmetal, 0.044, 0.075, 0.2, 0, 0.045, -0.12);
  block(group, steel, 0.006, 0.006, 0.06, 0, -0.015, -0.05);
  block(group, steel, 0.006, 0.03, 0.006, 0, 0, -0.08);
  tube(group, steel, 0.012, 0.52, 0, 0.068, -0.48);
  tube(group, steel, 0.011, 0.44, 0, 0.035, -0.44);
  tube(group, steel, 0.013, 0.02, 0, 0.035, -0.67);
  const bead = new Mesh(new SphereGeometry(0.004, 6, 4), brass);
  bead.position.set(0, 0.082, -0.73);
  group.add(bead);

  const pump = new Group();
  group.add(pump);
  block(pump, walnut, 0.052, 0.05, 0.18, 0, 0.04, -0.4);
  for (let i = 0; i < 4; i++) block(pump, steel, 0.0526, 0.004, 0.15, 0, 0.026 + i * 0.009, -0.4);

  const muzzle = marker(group, 0, 0.068, -0.745);
  return {
    group,
    laser: laserModule(group, 0, 0.014, -0.62, 0.022, 0.022, 0.04),
    trigger: trigger(group, 0, 0.008, -0.045),
    pump,
    support: marker(pump, 0, 0.04, -0.4),
    loadPort: marker(group, 0, 0, -0.13),
    muzzle,
    port: marker(group, 0.024, 0.06, -0.12),
    burst: muzzleFlash(group, muzzle.position, 1.7),
  };
}

export function buildRifle() {
  const group = new Group();
  const handle = new Group();
  handle.rotation.x = -0.35;
  group.add(handle);
  block(handle, polymer, 0.028, 0.085, 0.038, 0, -0.012, 0.006);

  block(group, gunmetal, 0.034, 0.045, 0.2, 0, 0.05, -0.05);
  block(group, gunmetal, 0.036, 0.045, 0.24, 0, 0.0955, -0.06);
  block(group, steel, 0.024, 0.01, 0.22, 0, 0.1225, -0.06);
  block(group, steel, 0.024, 0.02, 0.02, 0, 0.137, 0.03);
  block(group, polymer, 0.05, 0.055, 0.3, 0, 0.095, -0.33);
  for (let i = 0; i < 5; i++) block(group, steel, 0.0504, 0.012, 0.03, 0, 0.098, -0.43 + i * 0.05);
  block(group, steel, 0.02, 0.012, 0.02, 0, 0.1285, -0.44);
  block(group, steel, 0.006, 0.02, 0.01, 0, 0.144, -0.44);
  tube(group, steel, 0.0085, 0.2, 0, 0.095, -0.58);
  tube(group, steel, 0.012, 0.05, 0, 0.095, -0.705, 8);
  tube(group, polymer, 0.015, 0.14, 0, 0.095, 0.13);
  block(group, polymer, 0.036, 0.085, 0.16, 0, 0.075, 0.23);
  block(group, steel, 0.038, 0.09, 0.015, 0, 0.075, 0.3175);
  block(group, gunmetal, 0.036, 0.04, 0.07, 0, 0.012, -0.105);
  block(group, steel, 0.006, 0.006, 0.06, 0, 0.002, -0.045);

  const magSeat = new Group();
  magSeat.position.set(0, -0.008, -0.105);
  magSeat.rotation.x = 0.18;
  group.add(magSeat);

  const rack = new Group();
  group.add(rack);
  block(rack, steel, 0.05, 0.012, 0.02, 0, 0.112, 0.072);
  block(rack, steel, 0.012, 0.01, 0.05, 0, 0.112, 0.05);
  const rackGrip = marker(rack, 0, 0.112, 0.075);

  const muzzle = marker(group, 0, 0.095, -0.735);
  return {
    group,
    laser: laserModule(group, 0, 0.057, -0.44, 0.024, 0.024, 0.04),
    trigger: trigger(group, 0, 0.03, -0.035),
    rack,
    rackGrip,
    magSeat,
    loadPort: marker(group, 0, -0.008, -0.105),
    muzzle,
    port: marker(group, 0.02, 0.095, -0.04),
    support: marker(group, 0, 0.095, -0.33),
    burst: muzzleFlash(group, muzzle.position, 1.2),
  };
}

export function buildMagazine(kind) {
  const group = new Group();
  const round = new Group();
  if (kind === 'rifle') {
    const body = block(group, steel, 0.024, 0.17, 0.06, 0, 0, 0);
    block(group, polymer, 0.03, 0.012, 0.066, 0, -0.091, 0.002);
    tube(round, brass, 0.0045, 0.03, 0, 0.088, 0.004, 8);
    const tip = new Mesh(new CylinderGeometry(0.001, 0.0045, 0.01, 8), copper);
    tip.rotation.x = -Math.PI / 2;
    tip.position.set(0, 0.088, -0.016);
    round.add(tip);
    group.add(round);
    return { group, body, round, top: marker(group, 0, 0.085, 0), seatOffset: new Vector3(0, -0.085, 0), hideBody: false };
  }
  const body = block(group, steel, 0.022, 0.1, 0.033, 0, -0.0025, 0);
  block(group, polymer, 0.03, 0.011, 0.044, 0, -0.058, 0.002);
  tube(round, brass, 0.0045, 0.02, 0, 0.0505, -0.002, 8);
  const tip = new Mesh(new CylinderGeometry(0.001, 0.0045, 0.007, 8), copper);
  tip.rotation.x = -Math.PI / 2;
  tip.position.set(0, 0.0505, -0.0155);
  round.add(tip);
  group.add(round);
  return { group, body, round, top: marker(group, 0, 0.05, 0), seatOffset: new Vector3(), hideBody: true };
}

export function buildCartridge(kind, live) {
  const group = new Group();
  if (kind === 'shotgun') {
    tube(group, hull, 0.0095, 0.05, 0, 0, -0.005, 10);
    tube(group, brass, 0.0099, 0.014, 0, 0, 0.024, 10);
    return { group, radius: 0.011, rest: 0.0095 };
  }
  if (kind === 'rifle') {
    tube(group, brass, 0.0048, 0.036, 0, 0, 0, 8);
    tube(group, brass, 0.0032, 0.01, 0, 0, -0.022, 8);
  } else {
    tube(group, brass, 0.0045, 0.019, 0, 0, 0, 8);
  }
  if (live) {
    const tip = new Mesh(new CylinderGeometry(0.001, 0.0035, 0.01, 8), copper);
    tip.rotation.x = -Math.PI / 2;
    tip.position.z = kind === 'rifle' ? -0.032 : -0.0135;
    group.add(tip);
  }
  return { group, radius: 0.007, rest: 0.0047 };
}
