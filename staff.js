import { BoxGeometry, CylinderGeometry, SphereGeometry, PlaneGeometry, MeshLambertMaterial, MeshBasicMaterial } from 'three';
import { staticTexture } from './mall.js';

const lambert = (color) => new MeshLambertMaterial({ color });

export function backdoorsLayout(map) {
  const grid = Array.from({ length: map.rows }, () => Array(map.columns).fill('#'));
  const carve = (top, bottom, left, right, mark) => {
    for (let row = top; row <= bottom; row++) for (let column = left; column <= right; column++) grid[row][column] = mark;
  };
  const { row: spine, from, to } = map.spine;
  carve(spine, spine, from, to, '.');
  const rooms = [];
  const room = (top, bottom, left, right, door) => {
    carve(top + 1, bottom - 1, left + 1, right - 1, '.');
    grid[door[0]][door[1]] = '.';
    rooms.push({ top, bottom, left, right, name: map.names[rooms.length] });
  };
  for (const { column, top, bottom, blocks } of map.branches) {
    carve(top, bottom, column, column, '.');
    for (const side of [-1, 1]) {
      const left = side < 0 ? column - 7 : column + 1;
      const right = side < 0 ? column - 1 : column + 7;
      for (const [blockTop, blockBottom] of blocks) room(blockTop, blockBottom, left, right, [Math.floor((blockTop + blockBottom) / 2), column + side]);
    }
  }
  for (const { top, bottom, left, right, door } of map.extraRooms) room(top, bottom, left, right, door);
  const lobby = { ...map.lobby };
  carve(lobby.top + 1, lobby.bottom - 1, lobby.left + 1, lobby.right - 1, 'L');
  grid[lobby.top][Math.floor((lobby.left + lobby.right) / 2)] = 'D';
  const corridorRuns = [
    { row: spine, from, to, ends: 1 },
    ...map.branches.map(({ column, top, bottom }) => (top < spine ? { column, from: top, to: spine - 1, ends: 1 } : { column, from: spine + 1, to: bottom, ends: 1 })),
  ];
  return { grid, rooms, lobby, corridorRows: [spine], corridorColumns: map.branches.map((branch) => branch.column), corridorRuns, court: null };
}

export function staffMaterials() {
  return {
    porcelain: lambert(0xf3f2ee),
    stall: lambert(0x5f7f8f),
    mirror: lambert(0xcfd8dc),
    shutter: lambert(0x9aa0a3),
    rubber: lambert(0x232323),
    frost: lambert(0xdfe9ee),
    panel: lambert(0x8d948f),
    generator: lambert(0x3f6b4a),
    dumpster: lambert(0x2f5a3a),
    lid: lambert(0x1f3a27),
    toolRed: lambert(0xb3322a),
    pegboard: lambert(0xb89a6a),
    wrap: new MeshLambertMaterial({ color: 0xe9eef0, transparent: true, opacity: 0.85 }),
    tv: new MeshBasicMaterial({ map: staticTexture() }),
    bottles: [0x2f7fd0, 0xd94a3a, 0x3fae5a, 0xe6c23a].map(lambert),
  };
}

export function toiletStalls(it, m) {
  const k = m.staff;
  for (const x of [-1.5, 0, 1.5]) {
    it.box(k.stall, x, 1.05, -0.75, 0.04, 1.8, 1.5);
    it.box(m.steel, x, 0.075, -1.45, 0.05, 0.15, 0.05);
  }
  for (const [x, open] of [[-0.75, false], [0.75, true]]) {
    it.box(k.stall, x - 0.6, 1.05, -1.5, 0.3, 1.8, 0.04);
    if (open) it.add(new BoxGeometry(1.1, 1.8, 0.04), k.stall, x + 0.67, 1.05, -0.95, 0, Math.PI / 2, 0);
    else it.box(k.stall, x + 0.15, 1.05, -1.5, 1.1, 1.8, 0.04);
    it.box(k.porcelain, x, 0.6, -0.12, 0.45, 0.35, 0.18);
    it.tube(k.porcelain, x, 0.2, -0.45, 0.19, 0.4);
    it.box(m.white, x, 0.415, -0.45, 0.38, 0.03, 0.42);
    it.tube(m.white, x + 0.5, 0.75, -0.05, 0.06, 0.12);
  }
  it.solid(0, 1.0, -0.76, 3.04, 2.0, 1.52);
}

export function sinkCounter(it, m) {
  const k = m.staff;
  it.box(m.laminate, 0, 0.85, -0.3, 3.0, 0.08, 0.56);
  it.box(m.laminate, 0, 0.74, -0.57, 3.0, 0.14, 0.03);
  for (const x of [-1.3, 1.3]) it.box(m.steel, x, 0.405, -0.3, 0.05, 0.81, 0.05);
  for (const x of [-1, 0, 1]) {
    it.box(k.porcelain, x, 0.895, -0.32, 0.46, 0.01, 0.34);
    it.box(m.darkSteel, x, 0.902, -0.32, 0.05, 0.005, 0.05);
    it.tube(m.steel, x, 0.96, -0.08, 0.02, 0.12);
    it.box(m.steel, x, 1.02, -0.13, 0.03, 0.03, 0.12);
    it.tube(m.darkSteel, x, 0.5, -0.32, 0.025, 0.66);
    it.box(m.white, x + 0.35, 1.25, -0.04, 0.1, 0.18, 0.08);
  }
  it.box(k.mirror, 0, 1.65, -0.01, 2.8, 0.9, 0.02);
  it.solid(0, 0.45, -0.3, 3.0, 0.9, 0.6);
}

export function urinals(it, m) {
  const k = m.staff;
  for (const x of [-1.05, 0, 1.05]) {
    it.box(k.porcelain, x, 0.75, -0.17, 0.4, 0.6, 0.3);
    it.box(m.darkSteel, x, 0.52, -0.3, 0.2, 0.02, 0.1);
    it.tube(m.steel, x, 1.2, -0.05, 0.02, 0.3);
  }
  for (const x of [-0.52, 0.52]) it.box(k.stall, x, 1.15, -0.25, 0.03, 1.0, 0.5);
  it.solid(0, 0.75, -0.2, 3.0, 1.5, 0.4);
}

export function wetFloor(it, m) {
  const k = m.staff;
  for (const side of [-1, 1]) it.add(new BoxGeometry(0.3, 0.62, 0.02), m.yellow, -0.7, 0.3, side * 0.08, -side * 0.25, 0, 0);
  it.box(m.yellow, 0.4, 0.2, 0, 0.45, 0.4, 0.35);
  it.box(m.darkSteel, 0.4, 0.45, -0.1, 0.4, 0.1, 0.12);
  it.add(new CylinderGeometry(0.015, 0.015, 1.4, 6), m.wood, 0.45, 0.95, 0.05, 0.2, 0, -0.15);
  for (const x of [0.25, 0.55]) it.tube(k.rubber, x, 0.04, 0.2, 0.04, 0.08);
  it.solid(0, 0.3, 0, 1.4, 0.6, 0.8);
}

export function rollerDoor(it, m) {
  const k = m.staff;
  for (const x of [-1.6, 1.6]) it.box(m.darkSteel, x, 1.6, -0.08, 0.12, 3.2, 0.16);
  for (let i = 0; i < 15; i++) it.box(k.shutter, 0, 0.1 + i * 0.2, -0.04, 3.1, 0.18, 0.04);
  it.box(m.darkSteel, 0, 3.4, -0.2, 3.4, 0.4, 0.4);
  for (const x of [-1.2, 1.2]) it.box(k.rubber, x, 0.6, -0.15, 0.3, 0.4, 0.2);
  it.box(m.yellow, 0, 0.05, -0.4, 3.2, 0.02, 0.3);
  it.solid(0, 1.8, -0.15, 3.4, 3.6, 0.3);
}

export function forklift(it, m) {
  const k = m.staff;
  it.box(m.yellow, 0, 0.6, 0.35, 1.1, 0.8, 1.6);
  it.box(m.darkSteel, 0, 0.55, 1.2, 1.1, 0.7, 0.2);
  it.box(k.rubber, 0, 1.05, 0.55, 0.5, 0.1, 0.5);
  it.box(k.rubber, 0, 1.3, 0.8, 0.5, 0.5, 0.08);
  for (const [x, z] of [[-0.48, -0.75], [0.48, -0.75], [-0.48, 0.95], [0.48, 0.95]]) it.add(new CylinderGeometry(0.22, 0.22, 0.2, 14), k.rubber, x, 0.22, z, 0, 0, Math.PI / 2);
  for (const x of [-0.5, 0.5]) for (const z of [-0.35, 1.0]) it.box(m.darkSteel, x, 1.55, z, 0.05, 1.9, 0.05);
  it.box(m.darkSteel, 0, 2.5, 0.33, 1.06, 0.05, 1.4);
  for (const x of [-0.3, 0.3]) it.box(m.darkSteel, x, 1.25, -0.5, 0.08, 2.5, 0.08);
  for (const x of [-0.25, 0.25]) it.box(m.steel, x, 0.04, -1.0, 0.12, 0.05, 0.9);
  it.box(m.steel, 0, 0.3, -0.55, 0.7, 0.5, 0.05);
  it.solid(0, 1.25, 0.1, 1.2, 2.5, 2.4);
}

export function wrappedPallets(it, m) {
  const k = m.staff;
  for (const x of [-0.75, 0.75]) {
    for (let i = 0; i < 3; i++) it.box(m.wood, x, 0.06, -0.4 + i * 0.4, 1.2, 0.12, 0.12);
    const tall = x < 0 ? 1.3 : 0.9;
    it.box(m.cardboard, x, 0.12 + tall / 2, 0, 1.1, tall - 0.02, 0.98);
    it.box(k.wrap, x, 0.12 + tall / 2, 0, 1.14, tall, 1.02);
  }
  it.solid(0, 0.7, 0, 2.8, 1.4, 1.2);
}

export function cleaningCarts(it, m) {
  const k = m.staff;
  for (const x of [-0.75, 0.75]) {
    for (const y of [0.15, 0.55, 0.95]) it.box(m.plastic, x, y, 0, 0.9, 0.04, 0.5);
    for (const dx of [-0.42, 0.42]) for (const dz of [-0.22, 0.22]) it.box(m.darkSteel, x + dx, 0.54, dz, 0.03, 0.92, 0.03);
    for (const dx of [-0.38, 0.38]) for (const dz of [-0.18, 0.18]) it.tube(k.rubber, x + dx, 0.04, dz, 0.05, 0.08);
    it.box(m.bag, x + 0.2, 0.34, 0.02, 0.36, 0.34, 0.36);
    k.bottles.forEach((bottle, index) => it.box(bottle, x - 0.32 + index * 0.13, 1.06, -0.1, 0.08, 0.18, 0.08));
  }
  it.solid(0, 0.55, 0, 2.4, 1.1, 0.6);
}

export function utilitySink(it, m) {
  const k = m.staff;
  it.box(m.white, -0.7, 0.15, -0.35, 1.0, 0.3, 0.65);
  it.box(m.darkSteel, -0.7, 0.305, -0.35, 0.8, 0.01, 0.45);
  it.tube(m.steel, -0.7, 0.8, -0.05, 0.025, 0.5);
  it.box(m.steel, -0.7, 1.05, -0.15, 0.03, 0.03, 0.2);
  it.box(m.wood, 0.75, 1.6, -0.18, 1.6, 0.04, 0.36);
  k.bottles.forEach((bottle, index) => it.box(bottle, 0.2 + index * 0.35, 1.74, -0.18, 0.12, 0.24, 0.12));
  for (const [x, tilt] of [[0.3, 0.12], [0.7, 0.08], [1.1, 0.14]]) {
    it.add(new CylinderGeometry(0.015, 0.015, 1.35, 6), m.wood, x, 0.68, -0.12, tilt, 0, 0);
    it.box(m.straw, x, 0.06, -0.12 - Math.sin(tilt) * 0.675, 0.3, 0.12, 0.08);
  }
  it.solid(0, 0.8, -0.3, 3.0, 1.6, 0.6);
}

export function freezerRack(it, m) {
  const k = m.staff;
  for (const x of [-1.5, 1.5]) for (const z of [-0.05, -0.55]) it.box(m.steel, x, 1.1, z, 0.04, 2.2, 0.04);
  for (let shelf = 0; shelf < 4; shelf++) {
    const y = 0.3 + shelf * 0.55;
    it.box(m.rack, 0, y, -0.3, 3.0, 0.03, 0.55);
    for (let i = 0; i < 5; i++) it.box(k.frost, -1.15 + i * 0.58, y + 0.16, -0.3, 0.5, 0.3, 0.45);
  }
  it.solid(0, 1.1, -0.3, 3.1, 2.2, 0.6);
}

export function meatRail(it, m) {
  for (const x of [-1.4, 1.4]) it.box(m.darkSteel, x, 1.5, 0, 0.08, 3.0, 0.08);
  it.box(m.darkSteel, 0, 2.98, 0, 2.9, 0.06, 0.06);
  for (const x of [-0.9, -0.3, 0.3, 0.9]) {
    it.box(m.steel, x, 2.75, 0, 0.02, 0.45, 0.02);
    it.add(new SphereGeometry(0.28, 10, 8), m.meat, x, 2.25, 0);
    it.box(m.meat, x, 1.85, 0, 0.32, 0.6, 0.22);
  }
  it.solid(0, 1.5, 0, 3.0, 3.0, 0.7);
}

export function breakerPanels(it, m) {
  const k = m.staff;
  for (const x of [-1.05, 0, 1.05]) {
    it.box(k.panel, x, 1.2, -0.15, 0.85, 1.8, 0.3);
    for (let row = 0; row < 6; row++) it.box(m.black, x, 0.8 + row * 0.15, -0.305, 0.5, 0.06, 0.01);
    it.box(m.yellow, x, 1.95, -0.305, 0.3, 0.2, 0.01);
    it.tube(m.darkSteel, x - 0.25, 3.05, -0.1, 0.04, 1.9);
    it.tube(m.darkSteel, x + 0.25, 3.05, -0.1, 0.04, 1.9);
  }
  it.solid(0, 1.2, -0.15, 3.0, 2.4, 0.3);
}

export function generator(it, m) {
  const k = m.staff;
  it.box(m.yellow, 0, 0.08, 0, 2.6, 0.16, 1.4);
  it.box(k.generator, 0, 0.86, 0, 2.4, 1.4, 1.2);
  for (let i = 0; i < 6; i++) it.box(m.black, -0.9 + i * 0.36, 1.0, 0.605, 0.2, 0.8, 0.01);
  it.box(m.darkSteel, 0.8, 1.7, 0.2, 0.5, 0.28, 0.5);
  it.tube(m.darkSteel, -0.9, 1.9, -0.3, 0.07, 0.7);
  it.solid(0, 0.9, 0, 2.6, 1.8, 1.4);
}

export function cctvWall(it, m) {
  const k = m.staff;
  it.box(m.laminate, 0, 0.76, -0.4, 3.0, 0.05, 0.7);
  for (const x of [-1.4, 1.4]) it.box(m.darkSteel, x, 0.37, -0.4, 0.05, 0.74, 0.65);
  for (const x of [-0.8, 0.6]) it.box(m.black, x, 0.795, -0.5, 0.45, 0.02, 0.15);
  for (let row = 0; row < 3; row++) {
    for (let column = 0; column < 4; column++) {
      const x = -1.2 + column * 0.8;
      const y = 1.2 + row * 0.5;
      it.box(m.black, x, y, -0.03, 0.74, 0.46, 0.05);
      it.add(new PlaneGeometry(0.68, 0.4), k.tv, x, y, -0.056, 0, Math.PI, 0);
    }
  }
  it.solid(0, 0.95, -0.35, 3.0, 1.9, 0.7);
}

export function workbench(it, m) {
  const k = m.staff;
  it.box(m.wood, 0, 0.9, -0.35, 3.0, 0.06, 0.65);
  for (const x of [-1.4, 1.4]) for (const z of [-0.08, -0.62]) it.box(m.darkSteel, x, 0.435, z, 0.05, 0.87, 0.05);
  it.box(m.darkSteel, 0, 0.25, -0.35, 2.8, 0.03, 0.55);
  it.box(k.pegboard, 0, 1.75, -0.02, 3.0, 1.2, 0.03);
  for (let i = 0; i < 9; i++) it.box(i % 2 ? m.darkSteel : k.toolRed, -1.25 + i * 0.31, 1.75 + (i % 3) * 0.12, -0.05, 0.05, 0.3 + (i % 3) * 0.08, 0.02);
  it.box(k.toolRed, 0.9, 1.06, -0.4, 0.6, 0.26, 0.3);
  it.box(m.darkSteel, -1.0, 1.0, -0.55, 0.2, 0.14, 0.15);
  it.solid(0, 0.9, -0.35, 3.0, 1.8, 0.7);
}

export function toolTable(it, m) {
  const k = m.staff;
  it.box(m.wood, 0, 0.9, 0, 2.4, 0.06, 1.0);
  for (const x of [-1.1, 1.1]) for (const z of [-0.42, 0.42]) it.box(m.darkSteel, x, 0.435, z, 0.06, 0.87, 0.06);
  it.box(k.toolRed, -0.6, 1.05, 0.1, 0.5, 0.24, 0.3);
  it.add(new CylinderGeometry(0.35, 0.35, 0.3, 16), m.wood, 0.7, 0.35, 0.0, 0, 0, Math.PI / 2);
  it.add(new CylinderGeometry(0.2, 0.2, 0.32, 12), k.rubber, 0.7, 0.35, 0.0, 0, 0, Math.PI / 2);
  it.box(m.darkSteel, 0.3, 0.97, -0.2, 0.3, 0.08, 0.18);
  it.solid(0, 0.5, 0, 2.4, 1.0, 1.0);
}

export function dumpster(it, m) {
  const k = m.staff;
  it.box(k.dumpster, 0, 0.75, 0, 2.0, 1.2, 1.2);
  it.add(new BoxGeometry(2.0, 0.06, 1.25), k.lid, 0, 1.4, 0, 0.12, 0, 0);
  for (const x of [-0.8, 0.8]) for (const z of [-0.45, 0.45]) it.tube(k.rubber, x, 0.08, z, 0.07, 0.16);
  it.box(m.darkSteel, 0, 0.9, 0.62, 2.04, 0.08, 0.04);
  it.solid(0, 0.72, 0, 2.0, 1.44, 1.3);
}

export function binRow(it, m) {
  const k = m.staff;
  for (const x of [-1.15, -0.38, 0.38, 1.15]) {
    it.box(x < 0 ? m.bin : k.dumpster, x, 0.5, -0.35, 0.6, 1.0, 0.6);
    it.box(k.lid, x, 1.03, -0.37, 0.64, 0.06, 0.66);
    it.tube(k.rubber, x, 0.08, -0.05, 0.08, 0.1);
  }
  it.solid(0, 0.53, -0.35, 3.0, 1.06, 0.68);
}

export function compactor(it, m) {
  const k = m.staff;
  it.box(k.panel, 0, 1.1, -0.5, 2.8, 2.2, 0.9);
  it.box(m.black, 0, 1.4, -0.955, 1.6, 0.7, 0.01);
  for (let i = 0; i < 7; i++) it.box(i % 2 ? m.black : m.yellow, -1.2 + i * 0.4, 0.15, -0.96, 0.4, 0.3, 0.01);
  it.box(m.red, 1.1, 1.3, -0.96, 0.15, 0.15, 0.02);
  it.solid(0, 1.1, -0.5, 2.8, 2.2, 0.9);
}

export function benchIsland(it, m) {
  it.box(m.wood, 0, 0.45, 0, 2.6, 0.06, 0.45);
  for (const x of [-1.1, 0, 1.1]) it.box(m.darkSteel, x, 0.21, 0, 0.06, 0.42, 0.4);
  for (const x of [-0.6, 0.5]) it.box(m.bag, x, 0.58, 0.05, 0.35, 0.2, 0.25);
  it.solid(0, 0.24, 0, 2.6, 0.48, 0.46);
}

export function staffLockers(it, m) {
  const k = m.staff;
  for (let i = 0; i < 6; i++) {
    const x = -1.25 + i * 0.5;
    it.box(k.panel, x, 0.95, -0.25, 0.48, 1.9, 0.5);
    it.box(m.black, x, 1.2, -0.505, 0.04, 1.4, 0.01);
    it.box(m.white, x + 0.12, 1.7, -0.505, 0.14, 0.06, 0.01);
    it.box(m.handle, x + 0.16, 1.0, -0.51, 0.02, 0.12, 0.02);
  }
  it.box(m.wood, 0, 0.05, -0.25, 3.0, 0.1, 0.52);
  it.solid(0, 0.95, -0.25, 3.0, 1.9, 0.5);
}
