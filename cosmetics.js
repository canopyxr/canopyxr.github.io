import {
  Group, Mesh, BoxGeometry, CylinderGeometry, SphereGeometry, ConeGeometry, TorusGeometry,
  MeshLambertMaterial, Vector3, DoubleSide,
} from 'three';

export const DEFAULT_MOUNT = new Vector3(0.055, 0.113, 0.04);
const TOP = 0.113;

function paint(color, side) {
  const material = new MeshLambertMaterial({ color, flatShading: true, side });
  material.userData.classic = color;
  return material;
}

function put(group, geometry, material, x, y, z) {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  group.add(mesh);
  return mesh;
}

function dome(radius, squash) {
  const geometry = new SphereGeometry(radius, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  geometry.scale(1, squash, 1);
  return geometry;
}

export const HATS = [
  { name: 'NONE', build: () => ({ group: new Group(), mount: DEFAULT_MOUNT, tinted: [] }) },
  {
    name: 'CAP',
    build: () => {
      const group = new Group();
      const cloth = paint(0xc23b22);
      put(group, dome(0.106, 0.55), cloth, 0, TOP, 0);
      put(group, new BoxGeometry(0.16, 0.01, 0.09), cloth, 0, TOP + 0.005, -0.13);
      put(group, new SphereGeometry(0.009, 8, 6), cloth, 0, TOP + 0.058, 0);
      return { group, mount: new Vector3(0, TOP + 0.064, 0), tinted: [cloth] };
    },
  },
  {
    name: 'TOP HAT',
    build: () => {
      const group = new Group();
      const felt = paint(0x1d1d1f);
      put(group, new CylinderGeometry(0.1, 0.1, 0.012, 18), felt, 0, TOP + 0.006, 0);
      put(group, new CylinderGeometry(0.075, 0.075, 0.15, 18), felt, 0, TOP + 0.087, 0);
      put(group, new CylinderGeometry(0.0765, 0.0765, 0.025, 18), paint(0x8a1c1c), 0, TOP + 0.03, 0);
      return { group, mount: new Vector3(0, TOP + 0.162, 0), tinted: [felt] };
    },
  },
  {
    name: 'BEANIE',
    build: () => {
      const group = new Group();
      const knit = paint(0x2f6f9f);
      put(group, dome(0.108, 0.75), knit, 0, TOP, 0);
      put(group, new CylinderGeometry(0.11, 0.11, 0.03, 18), knit, 0, TOP + 0.015, 0);
      put(group, new SphereGeometry(0.022, 10, 8), paint(0xf2efe6), 0, TOP + 0.098, 0);
      return { group, mount: new Vector3(0, TOP + 0.118, 0), tinted: [knit] };
    },
  },
  {
    name: 'CROWN',
    build: () => {
      const group = new Group();
      const gold = paint(0xd8b13a, DoubleSide);
      put(group, new CylinderGeometry(0.085, 0.085, 0.035, 18, 1, true), gold, 0, TOP + 0.0175, 0);
      for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2;
        put(group, new ConeGeometry(0.014, 0.04, 6), gold, Math.sin(angle) * 0.08, TOP + 0.055, Math.cos(angle) * 0.08);
        put(group, new SphereGeometry(0.008, 6, 4), paint(0xc0283a), Math.sin(angle + 0.52) * 0.087, TOP + 0.018, Math.cos(angle + 0.52) * 0.087);
      }
      return { group, mount: DEFAULT_MOUNT, tinted: [gold] };
    },
  },
  {
    name: 'HEADPHONES',
    build: () => {
      const group = new Group();
      const band = paint(0x222428);
      const cups = paint(0xd04a2a);
      put(group, new TorusGeometry(0.16, 0.009, 6, 24, Math.PI), band, 0, 0, 0);
      for (const side of [-1, 1]) {
        const cup = put(group, new CylinderGeometry(0.05, 0.05, 0.04, 14), cups, side * 0.145, 0, 0);
        cup.rotation.z = Math.PI / 2;
      }
      return { group, mount: DEFAULT_MOUNT, tinted: [cups] };
    },
  },
  {
    name: 'CONE',
    build: () => {
      const group = new Group();
      const orange = paint(0xe8661c);
      put(group, new BoxGeometry(0.17, 0.015, 0.17), orange, 0, TOP + 0.0075, 0);
      put(group, new ConeGeometry(0.075, 0.2, 14), orange, 0, TOP + 0.115, 0);
      put(group, new CylinderGeometry(0.046, 0.054, 0.035, 14), paint(0xf2f2f2), 0, TOP + 0.087, 0);
      return { group, mount: null, tinted: [orange] };
    },
  },
  {
    name: 'PROPELLER',
    build: () => {
      const group = new Group();
      const cloth = paint(0x3b7bd8);
      put(group, dome(0.106, 0.6), cloth, 0, TOP, 0);
      put(group, new CylinderGeometry(0.006, 0.006, 0.03, 6), paint(0x777777), 0, TOP + 0.07, 0);
      const blades = new Group();
      blades.position.set(0, TOP + 0.087, 0);
      put(blades, new BoxGeometry(0.16, 0.004, 0.025), paint(0xe8c21c), 0, 0, 0);
      put(blades, new BoxGeometry(0.025, 0.004, 0.16), paint(0xc0283a), 0, 0, 0);
      group.add(blades);
      group.userData.spinner = blades;
      return { group, mount: null, tinted: [cloth] };
    },
  },
  {
    name: 'VIKING',
    build: () => {
      const group = new Group();
      const metal = paint(0x8a8f94);
      put(group, dome(0.108, 0.8), metal, 0, TOP, 0);
      put(group, new CylinderGeometry(0.11, 0.11, 0.02, 18), paint(0x6b4a2a), 0, TOP + 0.01, 0);
      for (const side of [-1, 1]) {
        const horn = put(group, new ConeGeometry(0.02, 0.09, 8), paint(0xe9e2cf), side * 0.105, TOP + 0.057, -0.01);
        horn.rotation.z = -side * 0.6;
      }
      return { group, mount: new Vector3(0, TOP + 0.086, 0), tinted: [metal] };
    },
  },
  {
    name: 'PARTY',
    build: () => {
      const group = new Group();
      const paper = paint(0xd94f8c);
      put(group, new ConeGeometry(0.06, 0.16, 14), paper, 0, TOP + 0.08, 0);
      put(group, new CylinderGeometry(0.034, 0.041, 0.025, 14), paint(0xf2d03a), 0, TOP + 0.07, 0);
      put(group, new SphereGeometry(0.012, 8, 6), paint(0xf2d03a), 0, TOP + 0.165, 0);
      return { group, mount: null, tinted: [paper] };
    },
  },
];

function rod(group, material, length, x = 0, z = 0, tilt = 0) {
  const holder = new Group();
  holder.position.set(x, 0, z);
  holder.rotation.z = tilt;
  put(holder, new CylinderGeometry(0.0045, 0.0045, length, 6), material, 0, length / 2, 0);
  group.add(holder);
  return holder;
}

function bulb(group, material, radius, x, y, z) {
  return put(group, new SphereGeometry(radius, 10, 8), material, x, y, z);
}

export const ANTENNAS = [
  { name: 'NONE', build: () => new Group() },
  {
    name: 'CLASSIC',
    build: (metal, tip) => {
      const group = new Group();
      rod(group, metal, 0.11);
      bulb(group, tip, 0.014, 0, 0.115, 0);
      return group;
    },
  },
  {
    name: 'DOUBLE',
    build: (metal, tip) => {
      const group = new Group();
      for (const side of [-1, 1]) {
        const holder = rod(group, metal, 0.09, side * 0.012, 0, -side * 0.3);
        bulb(holder, tip, 0.01, 0, 0.093, 0);
      }
      return group;
    },
  },
  {
    name: 'DISH',
    build: (metal, tip) => {
      const group = new Group();
      rod(group, metal, 0.05);
      const dish = put(group, new CylinderGeometry(0.035, 0.008, 0.015, 14, 1, true), metal, 0, 0.06, -0.004);
      dish.rotation.x = -0.5;
      dish.material = metal.clone();
      dish.material.side = DoubleSide;
      bulb(group, tip, 0.006, 0, 0.063, -0.01);
      return group;
    },
  },
  {
    name: 'COIL',
    build: (metal, tip) => {
      const group = new Group();
      for (let i = 0; i < 6; i++) {
        const link = put(group, new BoxGeometry(0.03, 0.006, 0.006), metal, 0, 0.012 + i * 0.016, 0);
        link.rotation.z = i % 2 ? 0.5 : -0.5;
      }
      rod(group, metal, 0.11);
      bulb(group, tip, 0.012, 0, 0.115, 0);
      return group;
    },
  },
  {
    name: 'EARS',
    build: (metal, tip) => {
      const group = new Group();
      for (const side of [-1, 1]) {
        const ear = new Group();
        ear.position.set(side * 0.02, 0, 0);
        ear.rotation.z = -side * 0.25;
        put(ear, new BoxGeometry(0.02, 0.08, 0.008), metal, 0, 0.04, 0);
        bulb(ear, tip, 0.008, 0, 0.082, 0);
        group.add(ear);
      }
      return group;
    },
  },
  {
    name: 'TALL',
    build: (metal, tip) => {
      const group = new Group();
      rod(group, metal, 0.19);
      bulb(group, tip, 0.015, 0, 0.195, 0);
      return group;
    },
  },
  {
    name: 'BENT',
    build: (metal, tip) => {
      const group = new Group();
      rod(group, metal, 0.06);
      const top = rod(group, metal, 0.06, 0, 0, 0.7);
      top.position.y = 0.058;
      bulb(top, tip, 0.012, 0, 0.062, 0);
      return group;
    },
  },
  {
    name: 'TRIPLE',
    build: (metal, tip) => {
      const group = new Group();
      for (const side of [-1, 0, 1]) {
        const holder = rod(group, metal, side ? 0.08 : 0.1, side * 0.014, 0, -side * 0.35);
        bulb(holder, tip, 0.009, 0, side ? 0.083 : 0.103, 0);
      }
      return group;
    },
  },
  {
    name: 'BULB',
    build: (metal, tip) => {
      const group = new Group();
      rod(group, metal, 0.07);
      put(group, new CylinderGeometry(0.012, 0.012, 0.014, 10), metal, 0, 0.074, 0);
      bulb(group, tip, 0.024, 0, 0.1, 0);
      return group;
    },
  },
];

export const EYE_COLORS = [
  { name: 'RED', color: 0xff2414 },
  { name: 'ORANGE', color: 0xff7a1a },
  { name: 'YELLOW', color: 0xffd21a },
  { name: 'GREEN', color: 0x39e05a },
  { name: 'CYAN', color: 0x2ee6e6 },
  { name: 'BLUE', color: 0x2f7bff },
  { name: 'PURPLE', color: 0xa64dff },
  { name: 'PINK', color: 0xff4fb0 },
  { name: 'WHITE', color: 0xf2f2f2 },
  { name: 'RAINBOW', color: null },
];

export const EYE_SHAPES = ['BARS', 'ROUND', 'ANGRY'];
export const HAT_TINTS = ['CLASSIC', 'BODY', 'BLACK'];
export const TIP_MODES = ['MATCH EYES', 'OFF', 'BLINK'];

export function buildEyes(material) {
  const sets = EYE_SHAPES.map(() => new Group());
  for (const side of [-1, 1]) {
    put(sets[0], new BoxGeometry(0.042, 0.022, 0.01), material, side * 0.042, 0.018, -0.117);
    const round = put(sets[1], new CylinderGeometry(0.015, 0.015, 0.01, 14), material, side * 0.042, 0.018, -0.117);
    round.rotation.x = Math.PI / 2;
    const angry = put(sets[2], new BoxGeometry(0.044, 0.016, 0.01), material, side * 0.042, 0.016, -0.117);
    angry.rotation.z = side * 0.35;
  }
  return sets;
}
