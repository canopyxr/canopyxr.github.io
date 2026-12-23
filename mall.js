import {
  BoxGeometry, CylinderGeometry, SphereGeometry, TorusGeometry, PlaneGeometry, ConeGeometry, RingGeometry, CircleGeometry,
  MeshLambertMaterial, MeshBasicMaterial, CanvasTexture, SRGBColorSpace, DoubleSide, Vector3, Quaternion,
} from 'three';
import { BoxCollider } from './physics.js';
import { labelTexture } from './craft.js';

export const FRONT_TOP = 3.7;
const BALCONY_FLOOR = 5.2;
const BALCONY_THICK = 0.3;
const BALCONY_DEPTH = 3;
const RAIL_HEIGHT = 1.05;
const BRIDGE_WIDTH = 3.6;
const ESCALATOR_WIDTH = 1.5;
const UPPER_GLASS = 2.0;
const X_AXIS = new Vector3(1, 0, 0);
const SIGN_COLORS = ['#7b2d26', '#1f4e5f', '#2f5d34', '#5b3a6e', '#8a5a12', '#24344d', '#6b2f4a', '#3d4a1f'];

const lambert = (color) => new MeshLambertMaterial({ color });

function canvasTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function staticTexture() {
  return canvasTexture(128, 72, (context, width, height) => {
    for (let y = 0; y < height; y += 2) {
      for (let x = 0; x < width; x += 2) {
        const shade = 40 + Math.floor(Math.random() * 150);
        context.fillStyle = `rgb(${shade},${shade},${shade + 10})`;
        context.fillRect(x, y, 2, 2);
      }
    }
  });
}

function menuTexture(lines) {
  return canvasTexture(512, 180, (context, width, height) => {
    context.fillStyle = '#161616';
    context.fillRect(0, 0, width, height);
    context.fillStyle = '#f2c14e';
    context.font = 'bold 34px monospace';
    context.fillText('MENU', 20, 42);
    context.fillStyle = '#f1ede4';
    context.font = '22px monospace';
    lines.forEach((line, index) => context.fillText(line, 20 + (index % 2) * 250, 84 + Math.floor(index / 2) * 34));
  });
}

export function mallMaterials() {
  return {
    cloth: [0x2f4a6e, 0xb83b3b, 0xe0d6c2, 0x3f6b45, 0x1d1d1f, 0xd98a3a, 0x7a5a8c, 0x9fb7c9].map(lambert),
    mannequin: lambert(0xe9e4dc),
    mirror: lambert(0xd4dde0),
    rail: lambert(0x2a2a2c),
    plaster: lambert(0xf1eee7),
    fascia: lambert(0xb9ae9a),
    stone: lambert(0xd9d3c6),
    rim: new MeshLambertMaterial({ color: 0xd9d3c6, side: DoubleSide }),
    basin: lambert(0x3e6f80),
    darkGlass: lambert(0x2f4250),
    water: new MeshLambertMaterial({ color: 0x5aa6c6, transparent: true, opacity: 0.8 }),
    rubber: lambert(0x262626),
    cushion: lambert(0x5d6e80),
    sofa: lambert(0x8a5a44),
    timber: lambert(0xb08458),
    balls: [0xe8772e, 0xf4f1e8, 0x2f6fd0, 0xd9a925, 0x1d1d1f].map(lambert),
    tv: new MeshBasicMaterial({ map: staticTexture() }),
    menus: [
      ['NOODLES 6.50', 'DUMPLINGS 4.00', 'RICE BOWL 7.00', 'SPRING ROLL 2.50', 'TEA 1.80', 'SOUP 3.20'],
      ['BURGER 5.90', 'FRIES 2.40', 'CHEESEBURGER 6.40', 'SHAKE 3.10', 'COLA 1.60', 'NUGGETS 4.20'],
      ['PIZZA SLICE 3.50', 'MARGHERITA 8.00', 'GARLIC BREAD 2.90', 'SALAD 4.50', 'LEMONADE 2.00', 'GELATO 3.00'],
    ].map((lines) => new MeshBasicMaterial({ map: menuTexture(lines) })),
  };
}

export function clothesRail(it, m) {
  const k = m.mall;
  for (const x of [-1.5, 1.5]) it.box(k.rail, x, 1.75, -0.21, 0.04, 0.04, 0.42);
  it.add(new CylinderGeometry(0.018, 0.018, 3.2, 8), k.rail, 0, 1.75, -0.42, 0, 0, Math.PI / 2);
  for (let i = 0; i < 14; i++) it.box(k.cloth[i % k.cloth.length], -1.43 + i * 0.22, 1.355, -0.42, 0.05, 0.75, 0.48);
  it.box(m.wood, 0, 2.3, -0.2, 3.2, 0.04, 0.4);
  for (let i = 0; i < 6; i++) for (let layer = 0; layer < 3; layer++) it.box(k.cloth[(i + layer) % k.cloth.length], -1.25 + i * 0.5, 2.345 + layer * 0.05, -0.2, 0.36, 0.05, 0.28);
  it.solid(0, 1.3, -0.3, 3.2, 2.6, 0.6);
}

export function mirrorWall(it, m) {
  const k = m.mall;
  for (const x of [-1.1, 0, 1.1]) {
    it.box(k.rail, x, 1.15, 0, 0.95, 2.0, 0.05);
    it.box(k.mirror, x, 1.15, -0.03, 0.85, 1.9, 0.01);
  }
  it.box(k.cushion, 0, 0.23, -0.5, 2.4, 0.46, 0.4);
  it.solid(0, 0.5, -0.25, 3.3, 1.0, 0.5);
}

export function roundRacks(it, m) {
  const k = m.mall;
  for (const x of [-0.95, 0.95]) {
    it.tube(k.rail, x, 0.03, 0, 0.35, 0.06);
    it.tube(m.steel, x, 0.7, 0, 0.025, 1.28);
    it.add(new TorusGeometry(0.6, 0.02, 6, 24), k.rail, x, 1.35, 0, Math.PI / 2, 0, 0);
    for (let i = 0; i < 14; i++) {
      const angle = (i / 14) * Math.PI * 2;
      it.add(new BoxGeometry(0.05, 0.75, 0.42), k.cloth[(i + (x > 0 ? 3 : 0)) % k.cloth.length], x + Math.cos(angle) * 0.6, 0.97, Math.sin(angle) * 0.6, 0, -angle, 0);
    }
  }
  it.solid(0, 0.7, 0, 3.2, 1.4, 1.4);
}

export function mannequins(it, m) {
  const k = m.mall;
  it.box(k.stone, 0, 0.1, 0, 2.6, 0.2, 1.0);
  [-0.85, 0, 0.85].forEach((x, index) => {
    const bottom = k.cloth[(index * 3 + 1) % k.cloth.length];
    const top = k.cloth[(index * 3 + 2) % k.cloth.length];
    it.tube(m.steel, x, 0.375, 0, 0.02, 0.35);
    it.box(bottom, x, 0.8, 0, 0.32, 0.5, 0.2);
    it.box(top, x, 1.3, 0, 0.4, 0.5, 0.23);
    for (const side of [-1, 1]) it.box(top, x + side * 0.24, 1.27, 0, 0.08, 0.5, 0.1);
    it.tube(k.mannequin, x, 1.59, 0, 0.045, 0.08);
    it.add(new SphereGeometry(0.11, 12, 10), k.mannequin, x, 1.74, 0);
  });
  it.solid(0, 0.9, 0, 2.6, 1.8, 1.0);
}

export function foldTable(it, m) {
  const k = m.mall;
  it.box(m.wood, 0, 0.75, 0, 2.0, 0.06, 1.0);
  for (const x of [-0.94, 0.94]) for (const z of [-0.44, 0.44]) it.box(m.wood, x, 0.36, z, 0.06, 0.72, 0.06);
  for (let i = 0; i < 6; i++) {
    for (const z of [-0.22, 0.22]) {
      const layers = 2 + ((i + (z > 0 ? 1 : 0)) % 3);
      for (let layer = 0; layer < layers; layer++) it.box(k.cloth[(i * 2 + layer + (z > 0 ? 1 : 0)) % k.cloth.length], -0.75 + i * 0.3, 0.805 + layer * 0.05, z, 0.26, 0.05, 0.3);
    }
  }
  it.solid(0, 0.4, 0, 2.0, 0.8, 1.0);
}

export function shoeWall(it, m) {
  const k = m.mall;
  it.box(m.wood, 0, 1.2, 0, 3.2, 2.4, 0.05);
  for (let shelf = 0; shelf < 5; shelf++) {
    const y = 0.3 + shelf * 0.44;
    it.box(k.plaster, 0, y, -0.2, 3.2, 0.03, 0.36);
    for (let pair = 0; pair < 7; pair++) {
      const color = k.cloth[(shelf * 3 + pair) % k.cloth.length];
      for (const side of [-0.06, 0.06]) it.box(color, -1.35 + pair * 0.45 + side, y + 0.065, -0.22, 0.09, 0.1, 0.26);
    }
  }
  it.solid(0, 1.2, -0.2, 3.2, 2.4, 0.4);
}

export function shoeBench(it, m) {
  const k = m.mall;
  it.box(m.wood, 0, 0.195, 0, 1.9, 0.39, 0.45);
  it.box(k.cushion, 0, 0.45, 0, 2.0, 0.12, 0.5);
  for (let i = 0; i < 3; i++) it.box(m.cardboard, 1.3, 0.07 + i * 0.14, 0, 0.36, 0.14, 0.24);
  for (const x of [-0.5, 0.4]) it.box(k.cloth[x > 0 ? 1 : 4], x, 0.56, 0.05, 0.1, 0.1, 0.26);
  it.solid(0.15, 0.26, 0, 2.6, 0.52, 0.55);
}

export function tvWall(it, m) {
  const k = m.mall;
  it.box(k.rail, 0, 0.35, -0.25, 3.2, 0.7, 0.5);
  for (let row = 0; row < 2; row++) {
    for (let column = 0; column < 3; column++) {
      const x = -1.08 + column * 1.08;
      const y = 1.2 + row * 0.72;
      it.box(m.black, x, y, 0, 1.0, 0.6, 0.06);
      it.add(new PlaneGeometry(0.94, 0.54), k.tv, x, y, -0.031, 0, Math.PI, 0);
    }
  }
  it.solid(0, 1.0, -0.2, 3.2, 2.0, 0.5);
}

export function phoneWall(it, m) {
  const k = m.mall;
  it.box(k.plaster, 0, 1.4, 0, 3.2, 1.4, 0.06);
  for (let row = 0; row < 3; row++) {
    for (let column = 0; column < 10; column++) {
      const x = -1.35 + column * 0.3;
      const y = 1.0 + row * 0.42;
      it.box(m.black, x, y, -0.035, 0.09, 0.18, 0.012);
      it.box(m.darkSteel, x, y - 0.12, -0.04, 0.03, 0.06, 0.02);
    }
  }
  it.box(m.wood, 0, 0.35, -0.3, 3.2, 0.7, 0.55);
  it.solid(0, 0.9, -0.25, 3.2, 1.8, 0.55);
}

export function gadgetTable(it, m) {
  it.box(m.white, 0, 0.85, 0, 2.2, 0.08, 1.0);
  for (const x of [-0.8, 0.8]) it.box(m.white, x, 0.405, 0, 0.3, 0.81, 0.8);
  for (const x of [-0.6, 0.0, 0.6]) {
    it.box(m.steel, x, 0.9, 0.05, 0.34, 0.02, 0.24);
    it.add(new BoxGeometry(0.34, 0.24, 0.01), m.black, x, 1.02, -0.09, -0.25, 0, 0);
  }
  for (const x of [-0.7, -0.4, 0.3, 0.7]) it.box(m.black, x, 0.895, 0.35, 0.08, 0.01, 0.16);
  it.solid(0, 0.45, 0, 2.2, 0.9, 1.0);
}

export function bookWall(it, m) {
  it.box(m.wood, 0, 1.15, -0.18, 3.2, 2.3, 0.36);
  for (const y of [0.3, 0.72, 1.14, 1.56, 1.98]) it.add(new PlaneGeometry(3.0, 0.3), m.books, 0, y, -0.365, 0, Math.PI, 0);
  it.solid(0, 1.15, -0.18, 3.2, 2.3, 0.36);
}

export function bookTable(it, m) {
  const k = m.mall;
  it.box(m.wood, 0, 0.75, 0, 2.0, 0.06, 1.0);
  for (const x of [-0.94, 0.94]) for (const z of [-0.44, 0.44]) it.box(m.wood, x, 0.36, z, 0.06, 0.72, 0.06);
  for (let i = 0; i < 8; i++) {
    const x = -0.8 + (i % 4) * 0.52;
    const z = i < 4 ? -0.22 : 0.22;
    const tall = 2 + (i % 3);
    for (let layer = 0; layer < tall; layer++) it.box(k.cloth[(i + layer * 2) % k.cloth.length], x, 0.8 + layer * 0.04, z, 0.3, 0.04, 0.22);
  }
  it.solid(0, 0.4, 0, 2.0, 0.8, 1.0);
}

export function ballRack(it, m) {
  const k = m.mall;
  for (const x of [-1.55, 1.55]) it.box(k.rail, x, 1.1, -0.2, 0.05, 2.2, 0.4);
  for (let shelf = 0; shelf < 3; shelf++) {
    const y = 0.4 + shelf * 0.65;
    it.box(k.rail, 0, y, -0.2, 3.1, 0.03, 0.4);
    for (let i = 0; i < 11; i++) it.add(new SphereGeometry(0.12, 10, 8), k.balls[(i + shelf) % k.balls.length], -1.33 + i * 0.266, y + 0.135, -0.2);
  }
  it.solid(0, 1.1, -0.2, 3.2, 2.2, 0.4);
}

export function treadmills(it, m) {
  const k = m.mall;
  for (const x of [-0.7, 0.7]) {
    it.box(m.black, x, 0.12, 0, 0.7, 0.24, 1.7);
    it.box(k.rubber, x, 0.245, 0.05, 0.56, 0.01, 1.45);
    for (const side of [-0.32, 0.32]) it.box(m.steel, x + side, 0.75, -0.75, 0.05, 1.0, 0.05);
    it.box(m.black, x, 1.3, -0.73, 0.68, 0.12, 0.26);
    it.box(m.steel, x, 1.0, -0.62, 0.68, 0.03, 0.03);
  }
  it.solid(0, 0.68, 0, 2.2, 1.36, 1.8);
}

function chairAt(it, m, x, z, yaw) {
  const k = m.mall;
  const back = new Vector3(0, 0, 0.19).applyAxisAngle(new Vector3(0, 1, 0), yaw);
  it.box(k.timber, x, 0.45, z, 0.42, 0.04, 0.42);
  for (const dx of [-0.18, 0.18]) for (const dz of [-0.18, 0.18]) it.box(m.darkSteel, x + dx, 0.215, z + dz, 0.03, 0.43, 0.03);
  it.add(new BoxGeometry(0.42, 0.36, 0.03), k.timber, x + back.x, 0.68, z + back.z, 0, yaw, 0);
}

export function cafeTable(it, m) {
  it.tube(m.darkSteel, 0, 0.015, 0, 0.25, 0.03);
  it.tube(m.darkSteel, 0, 0.375, 0, 0.04, 0.69);
  it.tube(m.white, 0, 0.74, 0, 0.45, 0.04);
  for (let i = 0; i < 4; i++) {
    const angle = (i / 4) * Math.PI * 2 + Math.PI / 4;
    chairAt(it, m, Math.sin(angle) * 0.72, Math.cos(angle) * 0.72, angle);
  }
  it.solid(0, 0.45, 0, 1.9, 0.9, 1.9);
}

export function foodCounter(it, m, index) {
  const k = m.mall;
  it.box(m.steel, 0, 0.5, -0.4, 3.2, 1.0, 0.7);
  it.box(m.white, 0, 1.02, -0.42, 3.3, 0.04, 0.78);
  for (const x of [-1.0, 0.1, 1.0]) it.box(m.darkSteel, x, 1.09, -0.32, 0.5, 0.1, 0.4);
  it.box(m.black, 0, 2.5, 0, 2.6, 0.95, 0.05);
  it.add(new PlaneGeometry(2.5, 0.88), k.menus[index % k.menus.length], 0, 2.5, -0.026, 0, Math.PI, 0);
  it.solid(0, 0.52, -0.4, 3.3, 1.04, 0.78);
}

export function sofaSet(it, m) {
  const k = m.mall;
  it.box(k.sofa, 0, 0.22, 0.35, 2.0, 0.44, 0.9);
  it.box(k.sofa, 0, 0.66, 0.72, 2.0, 0.44, 0.16);
  for (const x of [-0.93, 0.93]) it.box(k.sofa, x, 0.56, 0.35, 0.14, 0.24, 0.9);
  for (const x of [-0.45, 0.45]) it.box(k.cushion, x, 0.5, 0.3, 0.84, 0.12, 0.7);
  it.box(k.timber, 0, 0.4, -0.55, 1.2, 0.05, 0.6);
  for (const x of [-0.56, 0.56]) for (const z of [-0.8, -0.3]) it.box(k.timber, x, 0.19, z, 0.05, 0.38, 0.05);
  it.solid(0, 0.45, 0, 2.0, 0.9, 1.8);
}

export function bedSet(it, m) {
  const k = m.mall;
  it.box(k.timber, 0, 0.18, -1.08, 1.6, 0.36, 2.1);
  it.box(m.mattress, 0, 0.46, -1.08, 1.5, 0.2, 2.0);
  it.box(k.cloth[0], 0, 0.585, -1.35, 1.52, 0.05, 1.46);
  for (const x of [-0.38, 0.38]) it.box(m.white, x, 0.62, -0.28, 0.6, 0.12, 0.34);
  it.box(k.timber, 0, 0.7, -0.03, 1.6, 1.4, 0.06);
  it.solid(0, 0.5, -1.08, 1.6, 1.0, 2.16);
}

export function checkout(it, m) {
  const k = m.mall;
  it.box(m.laminate, 0, 0.5, 0, 2.2, 1.0, 0.7);
  it.box(k.stone, 0, 1.02, 0, 2.26, 0.04, 0.76);
  it.box(m.black, 0.5, 1.12, 0.05, 0.4, 0.16, 0.35);
  it.add(new BoxGeometry(0.35, 0.25, 0.03), m.black, 0.5, 1.36, -0.12, 0.3, 0, 0);
  it.box(m.darkSteel, -0.4, 1.06, -0.1, 0.12, 0.04, 0.18);
  it.solid(0, 0.52, 0, 2.26, 1.04, 0.76);
}

function addCollider(world, center, size, turn) {
  world.add(new BoxCollider(center, size, turn, 'metal'));
}

class Court {
  constructor(decor, layout) {
    this.decor = decor;
    this.lab = decor.lab;
    this.m = decor.materials;
    this.k = decor.materials.mall;
    this.layout = layout;
    this.height = decor.wallHeight;
    this.half = decor.cell / 2;
    const first = this.lab.center(layout.court.top, layout.court.left);
    const last = this.lab.center(layout.court.bottom, layout.court.right);
    this.x0 = first.x - this.half;
    this.x1 = last.x + this.half;
    this.z0 = first.z - this.half;
    this.z1 = last.z + this.half;
    this.bridgeX = this.lab.center(0, layout.bridgeColumn).x;
  }

  slab(x0, x1, z0, z1) {
    const it = this.decor.item((x0 + x1) / 2, (z0 + z1) / 2, 0);
    const width = x1 - x0;
    const depth = z1 - z0;
    const y = BALCONY_FLOOR - BALCONY_THICK / 2;
    it.box(this.k.plaster, 0, y, 0, width, BALCONY_THICK, depth);
    it.box(this.k.stone, 0, BALCONY_FLOOR + 0.005, 0, width, 0.01, depth);
    it.solid(0, y, 0, width, BALCONY_THICK, depth);
  }

  rail(xa, za, xb, zb) {
    const length = Math.hypot(xb - xa, zb - za);
    const yaw = Math.atan2(xb - xa, zb - za);
    const it = this.decor.item((xa + xb) / 2, (za + zb) / 2, yaw);
    it.box(this.k.fascia, 0, BALCONY_FLOOR - BALCONY_THICK / 2, 0, 0.12, BALCONY_THICK + 0.04, length);
    it.box(this.m.glass, 0, BALCONY_FLOOR + RAIL_HEIGHT / 2, 0, 0.03, RAIL_HEIGHT - 0.1, length);
    it.add(new CylinderGeometry(0.035, 0.035, length, 8), this.m.steel, 0, BALCONY_FLOOR + RAIL_HEIGHT, 0, Math.PI / 2, 0, 0);
    for (let at = -length / 2; at <= length / 2 + 0.01; at += 2) it.box(this.m.steel, 0, BALCONY_FLOOR + RAIL_HEIGHT / 2, at, 0.05, RAIL_HEIGHT, 0.05);
    it.solid(0, BALCONY_FLOOR + RAIL_HEIGHT / 2, 0, 0.12, RAIL_HEIGHT, length);
  }

  balcony() {
    const { x0, x1, z0, z1 } = this;
    const d = BALCONY_DEPTH;
    const bx0 = this.bridgeX - BRIDGE_WIDTH / 2;
    const bx1 = this.bridgeX + BRIDGE_WIDTH / 2;
    this.slab(x0, x1, z0, z0 + d);
    this.slab(x0, x1, z1 - d, z1);
    this.slab(x0, x0 + d, z0 + d, z1 - d);
    this.slab(x1 - d, x1, z0 + d, z1 - d);
    this.slab(bx0, bx1, z0 + d, z1 - d);
    for (const z of [z0 + d, z1 - d]) {
      this.rail(x0 + d, z, bx0, z);
      this.rail(bx1, z, x1 - d, z);
    }
    this.rail(x0 + d, z0 + d, x0 + d, z1 - d);
    this.rail(x1 - d, z0 + d, x1 - d, z1 - d);
  }

  skylight() {
    const { top, bottom, left, right } = this.layout.skylight;
    const a = this.lab.center(top, left);
    const b = this.lab.center(bottom, right);
    const width = b.x - a.x + this.decor.cell;
    const depth = b.z - a.z + this.decor.cell;
    const it = this.decor.item((a.x + b.x) / 2, (a.z + b.z) / 2, 0);
    it.add(new PlaneGeometry(width, depth), this.lab.lampMaterial, 0, this.height - 0.04, 0, Math.PI / 2, 0, 0);
    for (let x = -width / 2; x <= width / 2 + 0.01; x += 4) it.box(this.m.darkSteel, x, this.height - 0.14, 0, 0.12, 0.16, depth);
    for (let z = -depth / 2; z <= depth / 2 + 0.01; z += 4) it.box(this.m.darkSteel, 0, this.height - 0.14, z, width, 0.16, 0.12);
  }

  storefronts() {
    this.layout.shops.forEach((shop, index) => {
      const { top, bottom, left, right, front, name } = shop;
      const outward = { top: new Vector3(0, 0, -1), bottom: new Vector3(0, 0, 1), left: new Vector3(-1, 0, 0), right: new Vector3(1, 0, 0) }[front];
      const cells = [];
      if (front === 'top' || front === 'bottom') for (let column = left + 1; column < right; column++) cells.push([front === 'top' ? top : bottom, column]);
      else for (let row = top + 1; row < bottom; row++) cells.push([row, front === 'left' ? left : right]);
      const yaw = Math.atan2(outward.x, outward.z);
      const faces = cells.map(([row, column]) => ({ open: this.lab.kind(row, column) !== '#', face: this.lab.center(row, column).addScaledVector(outward, this.half + 0.012) }));
      const run = faces.filter((face) => face.open);
      const color = SIGN_COLORS[index % SIGN_COLORS.length];
      if (run.length && name) {
        const middle = run.reduce((sum, face) => sum.add(face.face), new Vector3()).multiplyScalar(1 / run.length);
        const width = Math.min(run.length * this.decor.cell - 1.0, 9);
        const sign = new MeshBasicMaterial({ map: labelTexture(name, 100, Math.round(width * 140), 126, color) });
        this.decor.flatPart(new PlaneGeometry(width, 0.9), sign, middle.x, FRONT_TOP + 0.55, middle.z, yaw);
      }
      for (const { open, face } of faces) {
        if (!open) this.decor.flatPart(new PlaneGeometry(this.decor.cell - 0.3, FRONT_TOP - 0.5), this.k.darkGlass, face.x, 0.25 + (FRONT_TOP - 0.5) / 2, face.z, yaw);
        this.decor.flatPart(new PlaneGeometry(this.decor.cell - 0.3, UPPER_GLASS), this.k.darkGlass, face.x, BALCONY_FLOOR + 0.25 + UPPER_GLASS / 2, face.z, yaw);
      }
      const ends = [faces[0].face, faces[faces.length - 1].face];
      const upperMiddle = ends[0].clone().add(ends[1]).multiplyScalar(0.5);
      const upperName = this.layout.upperNames[index % this.layout.upperNames.length];
      const upper = new MeshBasicMaterial({ map: labelTexture(upperName, 90, 1000, 126, '#2b2b2b') });
      this.decor.flatPart(new PlaneGeometry(6, 0.75), upper, upperMiddle.x, BALCONY_FLOOR + UPPER_GLASS + 0.75, upperMiddle.z, yaw);
    });
  }

  fountain(row, column) {
    const spot = this.lab.center(row, column);
    const it = this.decor.item(spot.x, spot.z, 0);
    const k = this.k;
    it.add(new CylinderGeometry(5.0, 5.0, 0.85, 40, 1, true), k.rim, 0, 0.425, 0);
    it.add(new CylinderGeometry(4.7, 4.7, 0.55, 40, 1, true), k.rim, 0, 0.575, 0);
    it.add(new RingGeometry(4.7, 5.0, 40), k.stone, 0, 0.85, 0, -Math.PI / 2, 0, 0);
    it.add(new CircleGeometry(4.7, 40), k.basin, 0, 0.3, 0, -Math.PI / 2, 0, 0);
    it.add(new CircleGeometry(4.7, 40), k.water, 0, 0.7, 0, -Math.PI / 2, 0, 0);
    it.tube(k.stone, 0, 0.875, 0, 0.45, 1.15);
    it.add(new CylinderGeometry(1.8, 1.2, 0.3, 28), k.stone, 0, 1.6, 0);
    it.add(new CircleGeometry(1.65, 28), k.water, 0, 1.755, 0, -Math.PI / 2, 0, 0);
    it.tube(k.stone, 0, 2.1, 0, 0.18, 0.7);
    it.add(new CylinderGeometry(0.9, 0.6, 0.18, 20), k.stone, 0, 2.54, 0);
    it.add(new ConeGeometry(0.12, 0.5, 10), k.water, 0, 2.88, 0);
    for (const [width, depth] of [[7.4, 7.4], [9.6, 4.2], [4.2, 9.6]]) it.solid(0, 0.4, 0, width, 0.8, depth);
    it.solid(0, 1.6, 0, 2.6, 2.0, 2.6);
  }

  escalator(column, lowRow, highRow) {
    const low = this.lab.center(lowRow, column);
    const high = this.lab.center(highRow, column);
    const direction = Math.sign(high.z - low.z);
    const start = low.z - direction * this.half;
    const end = high.z + direction * this.half;
    const run = Math.abs(end - start);
    const slope = Math.atan2(BALCONY_FLOOR, run);
    const length = Math.hypot(run, BALCONY_FLOOR);
    const middleZ = (start + end) / 2;
    const it = this.decor.item(low.x, middleZ, direction > 0 ? 0 : Math.PI);
    const k = this.k;
    const lift = (z) => BALCONY_FLOOR / 2 + (z / run) * BALCONY_FLOOR;
    it.add(new BoxGeometry(ESCALATOR_WIDTH, 0.2, length), this.m.darkSteel, 0, lift(0) - 0.1, 0, -slope, 0, 0);
    it.add(new BoxGeometry(ESCALATOR_WIDTH + 0.3, 1.1, length), this.m.steel, 0, lift(0) - 0.75, 0, -slope, 0, 0);
    for (let i = 0; i < 24; i++) {
      const z = -run / 2 + (i + 0.5) * (run / 24);
      it.box(k.rubber, 0, lift(z) + 0.01, z, ESCALATOR_WIDTH - 0.1, 0.02, 0.06);
    }
    for (const side of [-1, 1]) {
      const x = side * (ESCALATOR_WIDTH / 2 + 0.08);
      it.add(new BoxGeometry(0.04, 0.9, length), this.m.glass, x, lift(0) + 0.5, 0, -slope, 0, 0);
      it.add(new BoxGeometry(0.1, 0.06, length), k.rubber, x, lift(0) + 0.98, 0, -slope, 0, 0);
    }
    it.box(this.m.darkSteel, 0, 0.01, -run / 2 - 0.6, ESCALATOR_WIDTH + 0.3, 0.02, 1.2);
    const side = Math.sign(low.x - this.bridgeX);
    const inner = this.bridgeX + side * (BRIDGE_WIDTH / 2);
    const outer = low.x + side * (ESCALATOR_WIDTH / 2 + 0.15);
    const landingZ = end + direction * 1.0;
    const landing = this.decor.item((inner + outer) / 2, landingZ, 0);
    const landingWidth = Math.abs(outer - inner);
    landing.box(k.plaster, 0, BALCONY_FLOOR - BALCONY_THICK / 2, 0, landingWidth, BALCONY_THICK, 2.0);
    landing.box(k.stone, 0, BALCONY_FLOOR + 0.005, 0, landingWidth, 0.01, 2.0);
    landing.solid(0, BALCONY_FLOOR - BALCONY_THICK / 2, 0, landingWidth, BALCONY_THICK, 2.0);
    this.rail(inner, end + direction * 2.0, outer, end + direction * 2.0);
    this.rail(outer, end, outer, end + direction * 2.0);
    const surface = new Vector3(low.x, BALCONY_FLOOR / 2 - 0.15, middleZ);
    const turn = new Quaternion().setFromAxisAngle(X_AXIS, -direction * slope);
    addCollider(this.lab.world, surface, new Vector3(ESCALATOR_WIDTH + 0.3, 0.3, length), turn);
    for (let step = 1; step < 4; step++) {
      const from = start + direction * (step * run) / 4;
      const height = (step * BALCONY_FLOOR) / 4;
      addCollider(this.lab.world, new Vector3(low.x, height / 2, from + (direction * run) / 8), new Vector3(ESCALATOR_WIDTH + 0.3, height, run / 4), undefined);
    }
    return { side, from: Math.min(end, end + direction * 2.0), to: Math.max(end, end + direction * 2.0) };
  }

  kiosk(row, column, name) {
    const spot = this.lab.center(row, column);
    const it = this.decor.item(spot.x, spot.z, 0);
    const k = this.k;
    for (const [x, z, width, depth] of [[0, -1.0, 2.4, 0.3], [0, 1.0, 2.4, 0.3], [-1.05, 0, 0.3, 1.7], [1.05, 0, 0.3, 1.7]]) {
      it.box(k.timber, x, 0.5, z, width, 1.0, depth);
      it.box(k.stone, x, 1.02, z, width + 0.04, 0.04, depth + 0.04);
    }
    for (const x of [-1.1, 1.1]) for (const z of [-1.05, 1.05]) it.tube(this.m.darkSteel, x, 1.75, z, 0.04, 1.5);
    it.box(k.fascia, 0, 2.6, 0, 2.6, 0.5, 2.6);
    it.box(k.timber, 0, 0.5, 0, 1.8, 1.0, 1.7);
    for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const face = new Vector3(0, 0, 1.311).applyAxisAngle(new Vector3(0, 1, 0), yaw);
      this.decor.sign(name, spot.x + face.x, 2.6, spot.z + face.z, yaw, 2.2, '#22343c');
    }
    it.solid(0, 0.55, 0, 2.4, 1.1, 2.3);
    for (const x of [-1.1, 1.1]) for (const z of [-1.05, 1.05]) it.solid(x, 1.75, z, 0.1, 1.5, 0.1);
    it.solid(0, 2.6, 0, 2.6, 0.5, 2.6);
  }

  bench(row, column, yaw) {
    const spot = this.lab.center(row, column);
    const it = this.decor.item(spot.x, spot.z, yaw);
    it.box(this.k.timber, 0, 0.45, 0, 2.4, 0.06, 0.5);
    it.box(this.k.timber, 0, 0.75, 0.24, 2.4, 0.4, 0.05);
    for (const x of [-1.0, 1.0]) it.box(this.m.darkSteel, x, 0.21, 0, 0.08, 0.42, 0.44);
    it.solid(0, 0.25, 0.05, 2.4, 0.5, 0.6);
  }

  planter(row, column) {
    const spot = this.lab.center(row, column);
    const it = this.decor.item(spot.x, spot.z, 0);
    const m = this.m;
    it.box(this.k.stone, 0, 0.35, 0, 2.2, 0.7, 2.2);
    it.box(m.straw, 0, 0.71, 0, 2.0, 0.02, 2.0);
    it.tube(m.wood, 0, 1.6, 0, 0.12, 1.8);
    it.add(new SphereGeometry(1.0, 12, 10), m.leaf, 0, 2.9, 0);
    for (const [x, z] of [[-0.6, -0.5], [0.6, 0.4], [-0.4, 0.6]]) it.add(new ConeGeometry(0.25, 0.7, 6), m.leaf, x, 1.07, z);
    it.solid(0, 0.35, 0, 2.2, 0.7, 2.2);
  }

  column(row, column) {
    const spot = this.lab.center(row, column);
    const it = this.decor.item(spot.x, spot.z, 0);
    it.add(new CylinderGeometry(0.6, 0.6, this.height, 20), this.k.plaster, 0, this.height / 2, 0);
    it.add(new CylinderGeometry(0.66, 0.66, 0.3, 20), this.k.fascia, 0, 0.15, 0);
    this.lab.world.add(new BoxCollider(new Vector3(spot.x, this.height / 2, spot.z), new Vector3(1.1, this.height, 1.1), undefined, 'metal'));
  }

  build() {
    const layout = this.layout;
    this.balcony();
    this.skylight();
    this.storefronts();
    this.fountain(...layout.fountain);
    const landings = layout.escalators.map(([column, lowRow, highRow]) => this.escalator(column, lowRow, highRow));
    for (const side of [-1, 1]) {
      const x = this.bridgeX + side * (BRIDGE_WIDTH / 2);
      let from = this.z0 + BALCONY_DEPTH;
      for (const gap of landings.filter((landing) => landing.side === side).sort((a, b) => a.from - b.from)) {
        this.rail(x, from, x, gap.from);
        from = gap.to;
      }
      this.rail(x, from, x, this.z1 - BALCONY_DEPTH);
    }
    for (const [row, column, name] of layout.kiosks) this.kiosk(row, column, name);
    for (const [row, column, yaw] of layout.benches) this.bench(row, column, yaw);
    for (const [row, column] of layout.planters) this.planter(row, column);
    for (const [row, column] of layout.columns) this.column(row, column);
    for (const [row, column] of layout.tables) {
      const spot = this.lab.center(row, column);
      cafeTable(this.decor.item(spot.x, spot.z, 0), this.m);
    }
  }
}

export function buildCourt(decor, layout) {
  new Court(decor, layout).build();
}

export function mallLayout(map) {
  const grid = Array.from({ length: map.rows }, () => Array(map.columns).fill('#'));
  const carve = ({ top, bottom, left, right }, mark) => {
    for (let row = top; row <= bottom; row++) for (let column = left; column <= right; column++) grid[row][column] = mark;
  };
  const last = { row: map.rows - 1, column: map.columns - 1 };
  const court = { top: 7, bottom: last.row - 7, left: 7, right: last.column - 7 };
  carve(court, '.');
  const blocks = [
    ...map.shopColumns.map(([left, right]) => ({ top: 0, bottom: 6, left, right, front: 'bottom' })),
    ...map.shopRows.map(([top, bottom]) => ({ top, bottom, left: last.column - 6, right: last.column, front: 'left' })),
    ...map.shopColumns.map(([left, right]) => ({ top: last.row - 6, bottom: last.row, left, right, front: 'top' })),
    ...map.shopRows.map(([top, bottom]) => ({ top, bottom, left: 0, right: 6, front: 'right' })),
  ];
  const rooms = [];
  let lobby = null;
  for (const block of blocks) {
    const inside = { top: block.top + 1, bottom: block.bottom - 1, left: block.left + 1, right: block.right - 1 };
    if (block.front === 'top' && block.left === map.lobbyColumn) {
      carve(inside, 'L');
      grid[block.top][Math.floor((block.left + block.right) / 2)] = 'D';
      lobby = { ...block, name: null };
      continue;
    }
    carve(inside, '.');
    if (block.front === 'top' || block.front === 'bottom') {
      const row = block.front === 'top' ? block.top : block.bottom;
      for (let column = block.left + 2; column <= block.right - 2; column++) grid[row][column] = '.';
    } else {
      const column = block.front === 'left' ? block.left : block.right;
      for (let row = block.top + 2; row <= block.bottom - 2; row++) grid[row][column] = '.';
    }
    rooms.push({ ...block, name: map.names[rooms.length] });
  }
  const [fountainRow, fountainColumn] = map.fountain;
  const features = [
    ...map.escalators.flatMap(([column, lowRow, highRow]) => [[lowRow, column], [highRow, column]]),
    ...map.kiosks, ...map.benches, ...map.planters, ...map.pillars, ...map.tables,
  ];
  for (let row = fountainRow - 1; row <= fountainRow + 1; row++) for (let column = fountainColumn - 1; column <= fountainColumn + 1; column++) grid[row][column] = 'F';
  for (const [row, column] of features) grid[row][column] = 'F';
  return {
    grid,
    rooms,
    lobby,
    corridorRows: map.signRows,
    corridorColumns: map.signColumns,
    court: {
      court,
      shops: [...rooms, lobby],
      upperNames: map.upperNames,
      bridgeColumn: fountainColumn,
      skylight: map.skylight,
      fountain: map.fountain,
      escalators: map.escalators,
      kiosks: map.kiosks,
      benches: map.benches,
      planters: map.planters,
      columns: map.pillars,
      tables: map.tables,
    },
  };
}
