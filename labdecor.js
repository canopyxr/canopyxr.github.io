import {
  Group, Mesh, BoxGeometry, CylinderGeometry, CircleGeometry, TorusGeometry, SphereGeometry, ConeGeometry, PlaneGeometry, BufferGeometry, BufferAttribute,
  MeshLambertMaterial, MeshBasicMaterial, CanvasTexture, SRGBColorSpace, RepeatWrapping, DoubleSide, Vector3,
} from 'three';
import { BoxCollider } from './physics.js';
import { labelTexture } from './craft.js';
import {
  mallMaterials, buildCourt, clothesRail, mirrorWall, roundRacks, mannequins, foldTable, shoeWall, shoeBench, tvWall, phoneWall,
  gadgetTable, bookWall, bookTable, ballRack, treadmills, cafeTable, foodCounter, sofaSet, bedSet, checkout,
} from './mall.js';
import {
  staffMaterials, toiletStalls, sinkCounter, urinals, wetFloor, rollerDoor, forklift, wrappedPallets, cleaningCarts, utilitySink,
  freezerRack, meatRail, breakerPanels, generator, cctvWall, workbench, toolTable, dumpster, binRow, compactor, benchIsland, staffLockers,
} from './staff.js';

const WALL_GAP = 0.04;
const DOOR_OPENING = 3.0;
const DOOR_HEIGHT = 2.6;
const BLINK_TIME = 0.18;
const LAMP_GLOW = 0xf4f6ef;
const LAMP_OFF = 0x1c1d1b;
const UNDERSIDE_GLOW = 0x77756f;

let seed = 7;
function random() {
  seed = (seed * 16807) % 2147483647;
  return seed / 2147483647;
}

function canvasTexture(width, height, draw, repeat) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  if (repeat) {
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
  }
  return texture;
}

function floorTexture(base, line, tiles, speckle) {
  return canvasTexture(128, 128, (context, size) => {
    context.fillStyle = base;
    context.fillRect(0, 0, size, size);
    for (let i = 0; i < speckle; i++) {
      context.fillStyle = `rgba(${random() > 0.5 ? '255,255,255' : '0,0,0'}, 0.08)`;
      context.fillRect(random() * size, random() * size, 2, 2);
    }
    if (!tiles) return;
    context.strokeStyle = line;
    context.lineWidth = 2;
    for (let i = 0; i <= tiles; i++) {
      const at = (i * size) / tiles;
      context.beginPath();
      context.moveTo(at, 0);
      context.lineTo(at, size);
      context.moveTo(0, at);
      context.lineTo(size, at);
      context.stroke();
    }
  }, true);
}

function checkerTexture(light, dark) {
  return canvasTexture(128, 128, (context, size) => {
    for (let row = 0; row < 4; row++) {
      for (let column = 0; column < 4; column++) {
        context.fillStyle = (row + column) % 2 ? dark : light;
        context.fillRect((column * size) / 4, (row * size) / 4, size / 4, size / 4);
      }
    }
  }, true);
}

function screenTexture(kind) {
  return canvasTexture(256, 160, (context, width, height) => {
    context.fillStyle = '#0b1a24';
    context.fillRect(0, 0, width, height);
    context.strokeStyle = kind === 'heart' ? '#4cff7a' : '#59c7ff';
    context.lineWidth = 3;
    context.beginPath();
    for (let x = 0; x <= width; x += 4) {
      const t = x / width;
      const y = kind === 'heart'
        ? height * 0.55 - (Math.abs((x % 64) - 32) < 3 ? 50 : 0) + Math.sin(x * 0.3) * 2
        : height * 0.6 - Math.sin(t * 9) * 25 - t * 30;
      if (x === 0) context.moveTo(x, y);
      else context.lineTo(x, y);
    }
    context.stroke();
    context.fillStyle = 'rgba(160, 220, 255, 0.7)';
    for (let line = 0; line < 4; line++) context.fillRect(12, 12 + line * 12, 60 + random() * 120, 5);
    context.fillStyle = kind === 'heart' ? '#4cff7a' : '#ffb347';
    context.font = 'bold 22px sans-serif';
    context.fillText(kind === 'heart' ? '72 BPM' : 'CORE TEMP 4.1 C', 12, height - 14);
  });
}

function whiteboardTexture() {
  return canvasTexture(512, 256, (context, width, height) => {
    context.fillStyle = '#f4f5f2';
    context.fillRect(0, 0, width, height);
    context.lineWidth = 3;
    context.strokeStyle = '#2a56b8';
    for (const [x, y] of [[40, 40], [200, 40], [360, 40]]) context.strokeRect(x, y, 110, 50);
    context.beginPath();
    context.moveTo(150, 65);
    context.lineTo(200, 65);
    context.moveTo(310, 65);
    context.lineTo(360, 65);
    context.stroke();
    context.strokeStyle = '#c0392b';
    context.beginPath();
    for (let x = 40; x < 300; x += 3) context.lineTo(x, 190 - Math.sin(x / 22) * 30 - (x - 40) * 0.15);
    context.stroke();
    context.fillStyle = '#1d1d1d';
    context.font = '22px sans-serif';
    context.fillText('TRIAL 14', 52, 72);
    context.fillText('SUBJECT', 214, 72);
    context.fillText('RESULT ?', 372, 72);
    context.fillStyle = '#c0392b';
    context.font = 'bold 24px sans-serif';
    context.fillText('DO NOT OPEN CELL 3', 310, 200);
  });
}

function vendingTexture(hue) {
  return canvasTexture(128, 256, (context, width, height) => {
    context.fillStyle = '#16181b';
    context.fillRect(0, 0, width, height);
    context.fillStyle = hue;
    context.fillRect(0, 0, width, 34);
    context.fillStyle = '#f4f2ec';
    context.font = 'bold 20px sans-serif';
    context.textAlign = 'center';
    context.fillText('SNACKS', width / 2, 24);
    const colors = ['#d94a3a', '#e8b13a', '#3a8fd9', '#4fbf62', '#e86fb0', '#f0f0e8'];
    for (let row = 0; row < 6; row++) {
      for (let column = 0; column < 4; column++) {
        context.fillStyle = colors[(row * 3 + column) % colors.length];
        context.fillRect(10 + column * 27, 46 + row * 32, 20, 22);
      }
      context.fillStyle = '#5a5e62';
      context.fillRect(6, 70 + row * 32, width - 12, 3);
    }
  });
}

function noticeTexture() {
  return canvasTexture(256, 160, (context, width, height) => {
    context.fillStyle = '#b08a5a';
    context.fillRect(0, 0, width, height);
    const notes = ['#fff8a8', '#f4f4ee', '#ffd0d0', '#d8f0ff', '#f4f4ee'];
    notes.forEach((color, i) => {
      const x = 14 + (i % 3) * 80 + random() * 10;
      const y = 14 + Math.floor(i / 3) * 72 + random() * 8;
      context.fillStyle = color;
      context.fillRect(x, y, 62, 58);
      context.fillStyle = 'rgba(40, 40, 40, 0.6)';
      for (let line = 0; line < 4; line++) context.fillRect(x + 6, y + 10 + line * 11, 30 + random() * 20, 3);
      context.fillStyle = '#c0392b';
      context.beginPath();
      context.arc(x + 31, y + 4, 4, 0, Math.PI * 2);
      context.fill();
    });
  });
}

function clockTexture() {
  return canvasTexture(128, 128, (context, size) => {
    const middle = size / 2;
    context.fillStyle = '#f2f2ee';
    context.beginPath();
    context.arc(middle, middle, middle - 4, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = '#1d1d1d';
    context.lineWidth = 6;
    context.stroke();
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      context.lineWidth = i % 3 ? 2 : 4;
      context.beginPath();
      context.moveTo(middle + Math.sin(angle) * 44, middle - Math.cos(angle) * 44);
      context.lineTo(middle + Math.sin(angle) * 54, middle - Math.cos(angle) * 54);
      context.stroke();
    }
    context.lineWidth = 5;
    context.beginPath();
    context.moveTo(middle, middle);
    context.lineTo(middle + 22, middle + 14);
    context.moveTo(middle, middle);
    context.lineTo(middle - 6, middle - 40);
    context.stroke();
  });
}

function alphabetTexture() {
  const colors = ['#e5533d', '#f29a2e', '#d9b31e', '#5bb85a', '#3d8fe0', '#9a5cc8', '#e0679a'];
  return canvasTexture(1024, 256, (context, width, height) => {
    context.fillStyle = '#fbf6e6';
    context.fillRect(0, 0, width, height);
    context.font = 'bold 96px Georgia, serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    'ABCDEFGHIJKLM'.split('').forEach((letter, index) => {
      context.fillStyle = colors[index % colors.length];
      context.fillText(letter, 40 + index * 73, height / 2 + (index % 2 ? 18 : -18));
    });
  });
}

function drawingsTexture() {
  return canvasTexture(512, 256, (context, width, height) => {
    context.fillStyle = '#f3ead2';
    context.fillRect(0, 0, width, height);
    for (let sheet = 0; sheet < 4; sheet++) {
      const x = 14 + sheet * 124;
      context.fillStyle = '#ffffff';
      context.fillRect(x, 30, 112, 150);
      context.lineWidth = 6;
      context.lineCap = 'round';
      context.strokeStyle = ['#e5533d', '#3d8fe0', '#5bb85a', '#9a5cc8'][sheet];
      context.beginPath();
      context.arc(x + 56, 82, 26, 0, Math.PI * 2);
      context.moveTo(x + 56, 108);
      context.lineTo(x + 56, 150);
      context.moveTo(x + 30, 125);
      context.lineTo(x + 82, 125);
      context.moveTo(x + 56, 150);
      context.lineTo(x + 36, 175);
      context.moveTo(x + 56, 150);
      context.lineTo(x + 76, 175);
      context.stroke();
      context.fillStyle = '#f2cf3a';
      context.beginPath();
      context.arc(x + 92, 44, 12, 0, Math.PI * 2);
      context.fill();
    }
    context.fillStyle = '#8a5a2a';
    context.font = 'bold 34px Georgia, serif';
    context.textAlign = 'center';
    context.fillText('MY FAMILY', width / 2, 228);
  });
}

function booksTexture() {
  const colors = ['#c0392b', '#2d6fb5', '#e3a72f', '#3d8a45', '#8e4bb0', '#e0679a', '#1f8a8a'];
  return canvasTexture(256, 64, (context, width, height) => {
    let x = 0;
    while (x < width) {
      const spine = 10 + Math.floor(random() * 14);
      context.fillStyle = colors[Math.floor(random() * colors.length)];
      context.fillRect(x, 6 + random() * 10, spine - 2, height);
      x += spine;
    }
  });
}

function makeMaterials() {
  const lambert = (color, extra) => new MeshLambertMaterial({ color, ...extra });
  const basic = (color) => new MeshBasicMaterial({ color });
  return {
    white: lambert(0xdfe2dc),
    cream: lambert(0xd8cfb8),
    black: lambert(0x1e2123),
    steel: lambert(0xa3abae),
    darkSteel: lambert(0x4a5154),
    handle: lambert(0x6b7275),
    seam: lambert(0x9da29c),
    wood: lambert(0x8f6c45),
    laminate: lambert(0xc9b99a),
    fabric: lambert(0x3d5266),
    teal: lambert(0x3f7a80),
    bag: new MeshLambertMaterial({ color: 0x141517 }),
    partition: lambert(0x7c8a8f),
    cardboard: lambert(0xb08b5c),
    tape: lambert(0xd8c08a),
    bin: lambert(0x2f5f9a),
    rack: lambert(0x2a5fa8),
    beam: lambert(0xd9822b),
    yellow: lambert(0xc9a227),
    blue: lambert(0x2d5fa0),
    red: lambert(0xb3261e),
    green: lambert(0x3d7a45),
    leaf: lambert(0x3f8a3a),
    pot: lambert(0x6a4a34),
    mattress: lambert(0x6f93b3),
    sheet: lambert(0xeef0ec),
    curtain: lambert(0x8fb7b2, { side: DoubleSide }),
    meat: lambert(0x7a1e1c),
    straw: lambert(0xc8b04a),
    rackBlack: lambert(0x1a1c1f),
    rackGrey: lambert(0x33373b),
    glass: new MeshLambertMaterial({ color: 0xa8d8e8, transparent: true, opacity: 0.3, depthWrite: false }),
    tankGlass: new MeshLambertMaterial({ color: 0x5fbf8a, transparent: true, opacity: 0.45 }),
    liquids: [basic(0x46c06a), basic(0x3a7fd0), basic(0xd09a2a), basic(0xc0392b), basic(0x9b59b6)],
    lamp: basic(LAMP_GLOW),
    leds: [basic(0x3cff6a), basic(0xffb02e), basic(0x46a8ff)],
    buttons: [basic(0xe03a2e), basic(0x3cd25a), basic(0xf0c02a)],
    screens: ['graph', 'heart', 'graph'].map((kind) => new MeshBasicMaterial({ map: screenTexture(kind) })),
    whiteboard: new MeshLambertMaterial({ map: whiteboardTexture() }),
    notice: new MeshLambertMaterial({ map: noticeTexture() }),
    vending: ['#b3261e', '#2a5fa8'].map((hue) => new MeshBasicMaterial({ map: vendingTexture(hue) })),
    exit: new MeshBasicMaterial({ map: labelTexture('EXIT', 70, 256, 96, '#1f7a3a') }),
    redCross: new MeshLambertMaterial({ map: labelTexture('+', 120, 128, 128, '#b3261e') }),
    clock: new MeshLambertMaterial({ map: clockTexture() }),
    duct: lambert(0xb4bab8),
    crayons: [0xe5533d, 0xf29a2e, 0xf2cf3a, 0x5bb85a, 0x3d8fe0, 0x9a5cc8, 0xf08ab0].map((color) => lambert(color)),
    kidWood: lambert(0xd9b27c),
    plastic: lambert(0xf4f1e8),
    alphabet: new MeshLambertMaterial({ map: alphabetTexture() }),
    drawings: new MeshLambertMaterial({ map: drawingsTexture() }),
    books: new MeshLambertMaterial({ map: booksTexture() }),
    spills: {
      blood: new MeshLambertMaterial({ color: 0x5a0c0c, transparent: true, opacity: 0.85, depthWrite: false }),
      green: new MeshLambertMaterial({ color: 0x3f8a3a, transparent: true, opacity: 0.6, depthWrite: false }),
      paper: new MeshLambertMaterial({ color: 0xf0f0ea }),
      cable: new MeshLambertMaterial({ color: 0x15171a }),
      tape: new MeshLambertMaterial({ color: 0xd9b22c }),
    },
  };
}

class Item {
  constructor(kit, x, z, yaw) {
    this.kit = kit;
    this.x = x;
    this.z = z;
    this.yaw = yaw;
    this.frame = new Group();
    this.frame.position.set(x, 0, z);
    this.frame.rotation.y = yaw;
    kit.parts.add(this.frame);
  }

  add(geometry, material, x, y, z, rx = 0, ry = 0, rz = 0) {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    this.frame.add(mesh);
    return mesh;
  }

  box(material, x, y, z, width, height, depth) {
    return this.add(new BoxGeometry(width, height, depth), material, x, y, z);
  }

  tube(material, x, y, z, radius, height, top = radius) {
    return this.add(new CylinderGeometry(top, radius, height, 12), material, x, y, z);
  }

  solid(x, y, z, width, height, depth) {
    const cos = Math.cos(this.yaw);
    const sin = Math.sin(this.yaw);
    const center = new Vector3(this.x + x * cos + z * sin, y, this.z - x * sin + z * cos);
    const size = new Vector3(Math.abs(cos) * width + Math.abs(sin) * depth, height, Math.abs(sin) * width + Math.abs(cos) * depth);
    this.kit.world.add(new BoxCollider(center, size, undefined, 'metal'));
  }
}

function bottle(it, m, x, y, z, size = 1) {
  it.tube(m.liquids[Math.floor(random() * m.liquids.length)], x, y + 0.08 * size, z, 0.045 * size, 0.16 * size);
  it.tube(m.black, x, y + 0.18 * size, z, 0.018 * size, 0.05 * size);
}

function flask(it, m, x, y, z) {
  it.add(new ConeGeometry(0.07, 0.13, 12), m.liquids[Math.floor(random() * m.liquids.length)], x, y + 0.065, z);
  it.tube(m.glass, x, y + 0.17, z, 0.018, 0.09);
}

function beaker(it, m, x, y, z) {
  it.tube(m.glass, x, y + 0.07, z, 0.05, 0.14);
  it.tube(m.liquids[Math.floor(random() * m.liquids.length)], x, y + 0.04, z, 0.045, 0.07);
}

function cabinets(it, m, width, depth, height, body, top) {
  it.box(body, 0, height / 2, -depth / 2, width, height, depth);
  it.box(top, 0, height + 0.02, -depth / 2 - 0.01, width + 0.02, 0.04, depth + 0.03);
  const doors = Math.max(1, Math.round(width / 0.6));
  for (let i = 0; i < doors; i++) {
    const x = -width / 2 + ((i + 0.5) * width) / doors;
    it.box(m.handle, x, height - 0.13, -depth - 0.008, 0.14, 0.02, 0.02);
    if (i) it.box(m.seam, -width / 2 + (i * width) / doors, height / 2, -depth - 0.003, 0.012, height - 0.06, 0.006);
  }
}

function monitor(it, m, x, y, z, screen = 0) {
  it.box(m.darkSteel, x, y + 0.02, z, 0.22, 0.02, 0.16);
  it.box(m.darkSteel, x, y + 0.15, z + 0.03, 0.04, 0.26, 0.03);
  it.box(m.black, x, y + 0.34, z, 0.56, 0.34, 0.03);
  it.add(new PlaneGeometry(0.52, 0.3), m.screens[screen], x, y + 0.34, z - 0.016, 0, Math.PI, 0);
}

function chair(it, m, x, z, facing) {
  it.box(m.fabric, x, 0.48, z, 0.48, 0.08, 0.48);
  it.box(m.fabric, x, 0.82, z - Math.cos(facing) * 0.22, 0.46, 0.5, 0.06);
  it.tube(m.darkSteel, x, 0.26, z, 0.025, 0.42);
  for (let i = 0; i < 5; i++) {
    const angle = (i / 5) * Math.PI * 2;
    it.box(m.darkSteel, x + Math.sin(angle) * 0.14, 0.04, z + Math.cos(angle) * 0.14, 0.05, 0.03, 0.28).rotation.y = angle;
  }
}

function stool(it, m, x, z) {
  it.tube(m.black, x, 0.66, z, 0.17, 0.05);
  it.tube(m.steel, x, 0.33, z, 0.025, 0.62);
  it.tube(m.steel, x, 0.02, z, 0.2, 0.03);
}

function microscope(it, m, x, y, z) {
  it.box(m.white, x, y + 0.015, z, 0.16, 0.03, 0.22);
  it.box(m.white, x, y + 0.16, z + 0.08, 0.05, 0.28, 0.05);
  it.box(m.black, x, y + 0.13, z - 0.01, 0.13, 0.012, 0.13);
  it.tube(m.black, x, y + 0.3, z + 0.01, 0.025, 0.2).rotation.x = -0.4;
}

function fumeHood(it, m) {
  cabinets(it, m, 1.9, 0.85, 0.88, m.white, m.black);
  for (const side of [-1, 1]) it.box(m.white, side * 0.93, 1.62, -0.42, 0.05, 1.44, 0.84);
  it.box(m.white, 0, 2.42, -0.42, 1.9, 0.2, 0.84);
  it.box(m.darkSteel, 0, 1.62, -0.04, 1.8, 1.44, 0.04);
  it.box(m.glass, 0, 1.82, -0.8, 1.82, 0.9, 0.02);
  it.box(m.steel, 0, 1.36, -0.81, 1.82, 0.05, 0.04);
  for (let i = 0; i < 4; i++) (i % 2 ? flask : bottle)(it, m, -0.6 + i * 0.4, 0.92, -0.38);
  for (const x of [-0.5, 0.5]) it.box(m.lamp, x, 2.3, -0.42, 0.6, 0.02, 0.1);
  it.solid(0, 1.27, -0.43, 1.9, 2.54, 0.88);
}

function wallBench(it, m) {
  cabinets(it, m, 3.2, 0.75, 0.88, m.white, m.black);
  it.box(m.darkSteel, -0.8, 0.905, -0.4, 0.55, 0.02, 0.42);
  it.tube(m.steel, -0.8, 1.05, -0.1, 0.015, 0.3);
  it.box(m.steel, -0.8, 1.2, -0.18, 0.03, 0.03, 0.18);
  for (const y of [1.55, 1.95]) {
    it.box(m.white, 0, y, -0.16, 3.0, 0.03, 0.3);
    for (let i = 0; i < 9; i++) if (random() > 0.25) bottle(it, m, -1.35 + i * 0.34, y + 0.015, -0.16, 0.8 + random() * 0.5);
  }
  for (let i = 0; i < 4; i++) (i % 2 ? beaker : flask)(it, m, 0.1 + i * 0.32, 0.92, -0.45);
  microscope(it, m, -0.25, 0.92, -0.45);
  it.solid(0, 0.47, -0.38, 3.2, 0.95, 0.78);
}

function labIsland(it, m) {
  it.box(m.white, 0, 0.44, 0, 3.0, 0.88, 1.3);
  it.box(m.black, 0, 0.9, 0, 3.06, 0.04, 1.36);
  for (const x of [-1.3, 1.3]) it.tube(m.steel, x, 1.25, 0, 0.02, 0.66);
  it.box(m.steel, 0, 1.45, 0, 2.7, 0.03, 0.3);
  for (let i = 0; i < 8; i++) bottle(it, m, -1.15 + i * 0.33, 1.465, 0, 0.8 + random() * 0.4);
  for (let i = 0; i < 6; i++) (i % 3 === 0 ? flask : beaker)(it, m, -1.2 + i * 0.48, 0.92, i % 2 ? 0.42 : -0.42);
  microscope(it, m, 0.95, 0.92, -0.35);
  for (const z of [-1.0, 1.0]) for (const x of [-0.9, 0, 0.9]) stool(it, m, x, z);
  it.solid(0, 0.47, 0, 3.06, 0.95, 1.36);
}

function tank(it, m, x, z) {
  it.tube(m.darkSteel, x, 0.125, z, 0.66, 0.25, 0.62);
  it.tube(m.darkSteel, x, 2.35, z, 0.62, 0.2, 0.66);
  it.tube(m.tankGlass, x, 1.25, z, 0.55, 2.0);
  it.add(new SphereGeometry(0.3, 10, 8), m.meat, x, 1.2, z).scale.set(1, 1.3, 0.9);
  it.add(new SphereGeometry(0.14, 8, 6), m.meat, x + 0.12, 1.62, z - 0.05);
  it.tube(m.darkSteel, x, 3.2, z, 0.06, 1.6);
}

function tankPair(it, m) {
  for (const x of [-0.8, 0.8]) tank(it, m, x, -0.72);
  it.solid(0, 1.25, -0.72, 3.0, 2.5, 1.36);
}

function fridgePair(it, m) {
  for (const x of [-0.75, 0.75]) {
    it.box(m.white, x, 1.0, -0.05, 0.9, 2.0, 0.06);
    for (const side of [-1, 1]) it.box(m.white, x + side * 0.43, 1.0, -0.4, 0.04, 2.0, 0.72);
    it.box(m.white, x, 1.98, -0.4, 0.9, 0.06, 0.72);
    it.box(m.white, x, 0.08, -0.4, 0.9, 0.16, 0.72);
    for (let shelf = 0; shelf < 4; shelf++) {
      const y = 0.45 + shelf * 0.4;
      it.box(m.steel, x, y, -0.4, 0.82, 0.02, 0.66);
      for (let i = 0; i < 6; i++) it.tube(m.liquids[(shelf + i) % m.liquids.length], x - 0.3 + i * 0.12, y + 0.07, -0.5, 0.02, 0.12);
    }
    it.box(m.lamp, x, 1.92, -0.4, 0.7, 0.02, 0.05);
    it.box(m.glass, x, 1.0, -0.77, 0.86, 1.94, 0.02);
    it.box(m.handle, x + 0.36, 1.1, -0.8, 0.03, 0.4, 0.03);
  }
  it.solid(0, 1.0, -0.4, 3.0, 2.0, 0.8);
}

function steelDesk(it, m, width) {
  it.box(m.steel, 0, 0.9, -0.38, width, 0.04, 0.75);
  for (const x of [-width / 2 + 0.05, width / 2 - 0.05]) for (const z of [-0.06, -0.7]) it.box(m.darkSteel, x, 0.45, z, 0.04, 0.88, 0.04);
  it.solid(0, 0.46, -0.38, width, 0.92, 0.76);
}

function microscopeDesk(it, m) {
  steelDesk(it, m, 3.0);
  for (const x of [-0.9, 0.2]) microscope(it, m, x, 0.92, -0.4);
  for (let i = 0; i < 5; i++) it.tube(m.glass, -0.3 + i * 0.12, 0.93, -0.55, 0.05, 0.015);
  monitor(it, m, 1.05, 0.92, -0.25, 0);
  for (const x of [-0.9, 0.2]) stool(it, m, x, -1.05);
}

function dissectionTable(it, m) {
  it.box(m.steel, 0, 0.9, 0, 2.2, 0.05, 1.0);
  for (const side of [-1, 1]) it.box(m.steel, 0, 0.95, side * 0.49, 2.2, 0.06, 0.03);
  for (const x of [-1.0, 1.0]) for (const z of [-0.42, 0.42]) it.tube(m.darkSteel, x, 0.45, z, 0.03, 0.9);
  it.add(new SphereGeometry(0.4, 14, 10), m.sheet, 0.1, 1.0, 0).scale.set(1.6, 0.35, 0.75);
  it.add(new SphereGeometry(0.14, 12, 10), m.sheet, -0.75, 1.02, 0).scale.set(1, 0.7, 1);
  it.add(new SphereGeometry(0.2, 12, 10), m.sheet, 0.85, 0.98, 0).scale.set(1.6, 0.4, 0.8);
  it.box(m.meat, 0.2, 0.86, 0.56, 0.06, 0.18, 0.06);
  it.add(new SphereGeometry(0.05, 8, 6), m.meat, 0.2, 0.75, 0.57);
  it.tube(m.darkSteel, 1.45, 1.2, 0.5, 0.03, 2.4);
  it.box(m.darkSteel, 1.0, 2.35, 0.5, 0.9, 0.04, 0.04);
  it.tube(m.lamp, 0.6, 2.28, 0.5, 0.22, 0.08);
  it.box(m.steel, -1.45, 0.85, -0.6, 0.6, 0.03, 0.4);
  it.tube(m.darkSteel, -1.45, 0.42, -0.6, 0.02, 0.84);
  for (let i = 0; i < 4; i++) it.box(m.steel, -1.6 + i * 0.1, 0.87, -0.6, 0.015, 0.01, 0.2);
  it.solid(0, 0.5, 0, 2.2, 1.0, 1.0);
}

function rack(it, m, x, z, facing) {
  it.box(m.rackBlack, x, 1.05, z, 0.62, 2.1, 0.95);
  const front = z + facing * 0.48;
  for (let i = 0; i < 18; i++) it.box(m.rackGrey, x, 0.2 + i * 0.1, front, 0.54, 0.05, 0.01);
  for (let i = 0; i < 12; i++) {
    it.box(m.leds[(i + Math.floor(random() * 3)) % 3], x - 0.2 + (i % 4) * 0.035, 0.3 + Math.floor(i / 4) * 0.55 + random() * 0.2, front + facing * 0.008, 0.015, 0.015, 0.006);
  }
}

function serverRacks(it, m) {
  for (let i = 0; i < 4; i++) rack(it, m, -0.99 + i * 0.66, -0.52, -1);
  it.box(m.darkSteel, 0, 2.5, -0.5, 2.8, 0.06, 0.4);
  it.solid(0, 1.05, -0.52, 2.7, 2.1, 0.96);
}

function serverIsland(it, m) {
  for (let i = 0; i < 4; i++) for (const side of [-1, 1]) rack(it, m, -0.99 + i * 0.66, side * 0.5, side);
  it.box(m.darkSteel, 0, 2.5, 0, 2.8, 0.06, 0.5);
  for (const x of [-1.3, 1.3]) it.box(m.darkSteel, x, 3.25, 0, 0.04, 1.5, 0.04);
  it.solid(0, 1.05, 0, 2.7, 2.1, 1.96);
}

function monitorDesk(it, m) {
  it.box(m.laminate, 0, 0.74, -0.4, 3.0, 0.04, 0.78);
  for (const x of [-1.45, 1.45]) it.box(m.darkSteel, x, 0.37, -0.4, 0.04, 0.72, 0.74);
  for (const [x, screen] of [[-0.75, 0], [0, 1], [0.75, 0]]) monitor(it, m, x, 0.76, -0.25, screen);
  it.box(m.black, 0, 0.775, -0.6, 0.5, 0.02, 0.16);
  chair(it, m, 0, -1.05, 0);
  it.solid(0, 0.38, -0.4, 3.0, 0.76, 0.8);
}

function coolingUnit(it, m) {
  it.box(m.white, 0, 0.95, 0, 1.0, 1.9, 0.8);
  for (let i = 0; i < 10; i++) it.box(m.handle, 0, 0.3 + i * 0.12, -0.405, 0.8, 0.03, 0.01);
  it.box(m.leds[0], 0.3, 1.75, -0.405, 0.06, 0.03, 0.01);
  it.solid(0, 0.95, 0, 1.0, 1.9, 0.8);
}

function officeDesks(it, m) {
  for (const x of [-0.85, 0.85]) {
    it.box(m.wood, x, 0.74, -0.42, 1.55, 0.04, 0.75);
    for (const side of [-1, 1]) it.box(m.darkSteel, x + side * 0.74, 0.37, -0.42, 0.04, 0.72, 0.7);
    monitor(it, m, x, 0.76, -0.22, x < 0 ? 0 : 2);
    it.box(m.black, x, 0.775, -0.55, 0.42, 0.02, 0.14);
    it.box(m.black, x + 0.32, 0.775, -0.55, 0.06, 0.02, 0.09);
    for (let i = 0; i < 3; i++) it.box(m.sheet, x - 0.5 + i * 0.03, 0.77 + i * 0.004, -0.5, 0.21, 0.003, 0.29).rotation.y = random() * 0.4;
    it.tube(m.white, x + 0.55, 0.81, -0.6, 0.04, 0.1);
    chair(it, m, x, -1.1, 0);
  }
  it.solid(0, 0.38, -0.42, 3.2, 0.76, 0.78);
}

function filingWall(it, m) {
  for (let i = 0; i < 3; i++) {
    const x = -1.2 + i * 0.52;
    it.box(m.steel, x, 0.66, -0.33, 0.5, 1.32, 0.65);
    for (let drawer = 0; drawer < 4; drawer++) {
      it.box(m.seam, x, 0.18 + drawer * 0.32, -0.66, 0.46, 0.01, 0.01);
      it.box(m.handle, x, 0.3 + drawer * 0.32, -0.665, 0.14, 0.025, 0.02);
    }
  }
  it.add(new CylinderGeometry(0.12, 0.09, 0.2, 10), m.pot, -0.7, 1.42, -0.3);
  for (let i = 0; i < 6; i++) it.add(new ConeGeometry(0.05, 0.35, 5), m.leaf, -0.7 + Math.sin(i) * 0.05, 1.65, -0.3 + Math.cos(i) * 0.05, Math.sin(i * 2) * 0.4, 0, Math.cos(i * 2) * 0.4);
  it.box(m.wood, 0.85, 1.0, -0.18, 1.3, 2.0, 0.35);
  for (let shelf = 0; shelf < 4; shelf++) {
    let x = 0.26;
    while (x < 1.42) {
      const width = 0.04 + random() * 0.05;
      const height = 0.28 + random() * 0.12;
      it.box([m.red, m.blue, m.green, m.cream, m.black][Math.floor(random() * 5)], x + width / 2, 0.12 + shelf * 0.48 + height / 2, -0.36, width, height, 0.24);
      x += width + 0.005;
    }
    it.box(m.wood, 0.85, 0.1 + shelf * 0.48, -0.36, 1.26, 0.02, 0.3);
  }
  it.solid(-0.68, 0.66, -0.33, 1.56, 1.32, 0.66);
  it.solid(0.85, 1.0, -0.18, 1.3, 2.0, 0.36);
}

function whiteboardWall(it, m) {
  it.box(m.steel, 0, 1.65, -0.02, 2.7, 1.3, 0.03);
  it.add(new PlaneGeometry(2.6, 1.2), m.whiteboard, 0, 1.65, -0.04, 0, Math.PI, 0);
  it.box(m.steel, 0, 0.98, -0.07, 2.4, 0.03, 0.08);
  for (let i = 0; i < 3; i++) it.box(m.buttons[i], -0.3 + i * 0.12, 1.0, -0.08, 0.1, 0.02, 0.02);
  it.box(m.wood, 0, 0.4, -0.25, 2.2, 0.8, 0.45);
  for (let i = 0; i < 4; i++) it.box(m.sheet, -0.6 + i * 0.4, 0.81 + i * 0.005, -0.25, 0.21, 0.01, 0.3);
  it.solid(0, 0.4, -0.25, 2.2, 0.8, 0.46);
}

function cubicles(it, m) {
  it.box(m.partition, 0, 0.7, 0, 3.0, 1.4, 0.06);
  it.box(m.partition, 0, 0.7, 0, 0.06, 1.4, 3.0);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const x = sx * 0.8;
      const z = sz * 0.38;
      it.box(m.laminate, x, 0.74, z, 1.4, 0.04, 0.7);
      it.box(m.darkSteel, x + sx * 0.66, 0.37, z, 0.04, 0.72, 0.66);
      monitor(it, m, x, 0.76, sz * 0.18, (sx + sz + 2) % 3);
      it.box(m.black, x, 0.775, sz * 0.52, 0.42, 0.02, 0.14);
    }
  }
  it.solid(0, 0.7, 0, 3.0, 1.4, 3.0);
}

function shelving(it, m) {
  for (const x of [-1.5, 1.5]) for (const z of [-0.06, -0.8]) it.box(m.rack, x, 1.25, z, 0.07, 2.5, 0.07);
  for (const y of [0.15, 0.85, 1.55, 2.25]) {
    it.box(m.beam, 0, y, -0.43, 3.0, 0.08, 0.8);
    let x = -1.35;
    while (x < 1.2) {
      const width = 0.35 + random() * 0.4;
      const height = 0.25 + random() * 0.3;
      const depth = 0.4 + random() * 0.3;
      const plastic = random() > 0.75;
      it.box(plastic ? m.bin : m.cardboard, x + width / 2, y + 0.04 + height / 2, -0.43, width, height, depth);
      if (!plastic) it.box(m.tape, x + width / 2, y + 0.045 + height, -0.43, 0.06, 0.005, depth);
      x += width + 0.05 + random() * 0.15;
    }
  }
  it.solid(0, 1.25, -0.43, 3.1, 2.5, 0.86);
}

function barrel(it, m, x, z, material) {
  it.tube(material, x, 0.45, z, 0.3, 0.9);
  for (const y of [0.2, 0.7]) it.tube(m.darkSteel, x, y, z, 0.31, 0.03);
}

function palletStack(it, m) {
  for (const [x, z] of [[-0.75, 0.55], [0.75, 0.55]]) {
    for (let i = 0; i < 3; i++) it.box(m.wood, x, 0.06, z - 0.4 + i * 0.4, 1.2, 0.12, 0.12);
    let y = 0.12;
    for (let layer = 0; layer < 2 + Math.floor(random() * 2); layer++) {
      const height = 0.4 + random() * 0.15;
      for (const dx of [-0.29, 0.29]) for (const dz of [-0.24, 0.24]) it.box(m.cardboard, x + dx, y + height / 2, z + dz, 0.56, height, 0.46);
      y += height;
    }
  }
  for (const x of [-0.9, -0.25, 0.4, 1.05]) barrel(it, m, x, -0.7, x > 0 ? m.blue : m.yellow);
  it.solid(0, 0.8, 0, 3.0, 1.6, 2.4);
}

function barrels(it, m) {
  for (const [x, z] of [[-0.3, -0.3], [0.33, -0.3], [0, 0.32]]) barrel(it, m, x, z, m.yellow);
  it.solid(0, 0.45, 0, 1.3, 0.9, 1.3);
}

function vendingWall(it, m) {
  m.vending.forEach((face, i) => {
    const x = i ? 0.6 : -0.6;
    it.box(i ? m.blue : m.red, x, 0.95, -0.42, 1.0, 1.9, 0.82);
    it.add(new PlaneGeometry(0.78, 1.5), face, x - 0.06, 1.1, -0.836, 0, Math.PI, 0);
    it.box(m.black, x - 0.06, 0.2, -0.84, 0.6, 0.16, 0.02);
    it.box(m.handle, x + 0.38, 1.0, -0.84, 0.1, 0.3, 0.02);
  });
  it.solid(0, 0.95, -0.42, 2.2, 1.9, 0.84);
}

function kitchenWall(it, m) {
  cabinets(it, m, 3.2, 0.65, 0.9, m.cream, m.laminate);
  it.box(m.steel, -0.9, 0.925, -0.35, 0.5, 0.02, 0.36);
  it.tube(m.steel, -0.9, 1.06, -0.08, 0.015, 0.28);
  it.box(m.white, 0.2, 1.08, -0.3, 0.5, 0.3, 0.38);
  it.box(m.black, 0.14, 1.08, -0.495, 0.32, 0.22, 0.01);
  it.box(m.black, 0.85, 1.12, -0.3, 0.28, 0.4, 0.3);
  it.tube(m.white, 0.85, 0.98, -0.42, 0.04, 0.1);
  it.box(m.cream, 0, 2.05, -0.18, 3.2, 0.7, 0.35);
  for (let i = 1; i < 5; i++) it.box(m.seam, -1.6 + i * 0.64, 2.05, -0.36, 0.01, 0.66, 0.005);
  it.solid(0, 0.46, -0.33, 3.2, 0.92, 0.68);
}

function noticeBench(it, m) {
  it.box(m.wood, 0, 1.6, -0.02, 2.0, 1.2, 0.03);
  it.add(new PlaneGeometry(1.92, 1.12), m.notice, 0, 1.6, -0.04, 0, Math.PI, 0);
  it.box(m.wood, 0, 0.45, -0.3, 2.4, 0.06, 0.45);
  for (const x of [-1.1, 1.1]) it.box(m.darkSteel, x, 0.22, -0.3, 0.06, 0.44, 0.4);
  it.solid(0, 0.24, -0.3, 2.4, 0.48, 0.46);
}

function breakTable(it, m) {
  it.box(m.laminate, 0, 0.74, 0, 2.0, 0.04, 1.0);
  for (const x of [-0.9, 0.9]) for (const z of [-0.42, 0.42]) it.tube(m.darkSteel, x, 0.36, z, 0.025, 0.72);
  for (const x of [-0.55, 0.55]) {
    for (const side of [-1, 1]) {
      it.box(m.fabric, x, 0.46, side * 0.85, 0.44, 0.05, 0.44);
      it.box(m.fabric, x, 0.72, side * 1.05, 0.44, 0.48, 0.05);
      it.tube(m.darkSteel, x, 0.23, side * 0.85, 0.02, 0.46);
    }
  }
  for (const [x, z] of [[-0.4, 0.2], [0.3, -0.25], [0.7, 0.3]]) it.tube(m.white, x, 0.81, z, 0.04, 0.1);
  it.box(m.cardboard, -0.1, 0.78, 0.05, 0.4, 0.04, 0.4);
  it.solid(0, 0.38, 0, 2.0, 0.76, 1.0);
}

function plant(it, m) {
  it.add(new CylinderGeometry(0.25, 0.2, 0.45, 12), m.pot, 0, 0.225, 0);
  for (let i = 0; i < 9; i++) {
    const angle = (i / 9) * Math.PI * 2;
    it.add(new ConeGeometry(0.09, 0.8, 5), m.leaf, Math.sin(angle) * 0.1, 0.8, Math.cos(angle) * 0.1, Math.cos(angle) * 0.45, 0, -Math.sin(angle) * 0.45);
  }
  it.solid(0, 0.4, 0, 0.6, 0.8, 0.6);
}

function cage(it, m, x) {
  it.box(m.darkSteel, x, 0.05, -0.55, 1.5, 0.1, 1.1);
  it.box(m.darkSteel, x, 2.2, -0.55, 1.5, 0.06, 1.1);
  it.box(m.straw, x, 0.11, -0.55, 1.4, 0.02, 1.0);
  for (let i = 0; i <= 12; i++) {
    const along = x - 0.72 + i * 0.12;
    if (x > 0 && i > 3 && i < 9) continue;
    it.tube(m.steel, along, 1.12, -1.09, 0.014, 2.1);
  }
  for (let i = 0; i <= 8; i++) for (const side of [-1, 1]) it.tube(m.steel, x + side * 0.74, 1.12, -0.05 - i * 0.13, 0.014, 2.1);
  if (x > 0) {
    for (let i = 0; i < 5; i++) {
      const bar = it.tube(m.steel, x - 0.25 + Math.cos(1.2) * i * 0.12, 1.12, -1.09 - Math.sin(1.2) * i * 0.12, 0.014, 2.1);
      bar.rotation.z = 0.05;
    }
  }
}

function cageWall(it, m) {
  cage(it, m, -0.82);
  cage(it, m, 0.82);
  it.solid(0, 1.12, -0.55, 3.2, 2.25, 1.1);
}

function consoleWall(it, m) {
  it.box(m.darkSteel, 0, 0.45, -0.38, 3.0, 0.9, 0.76);
  const panel = it.box(m.rackGrey, 0, 0.98, -0.5, 2.9, 0.04, 0.5);
  panel.rotation.x = 0.35;
  for (let i = 0; i < 18; i++) it.tube(m.buttons[i % 3], -1.2 + (i % 9) * 0.3, 1.02 + Math.floor(i / 9) * 0.08, -0.5 - Math.floor(i / 9) * 0.15, 0.025, 0.03);
  for (const [x, screen] of [[-0.9, 1], [0, 0], [0.9, 2]]) monitor(it, m, x, 1.05, -0.15, screen);
  chair(it, m, 0, -1.05, 0);
  it.solid(0, 0.5, -0.38, 3.0, 1.0, 0.78);
}

function sealedCell(it, m, hazard) {
  it.add(new PlaneGeometry(3.2, 3.2), hazard, 0, 0.012, 0, -Math.PI / 2, 0, 0);
  it.box(m.darkSteel, 0, 0.06, 0, 2.5, 0.12, 2.5);
  it.box(m.darkSteel, 0, 2.62, 0, 2.5, 0.12, 2.5);
  for (const x of [-1.2, 1.2]) for (const z of [-1.2, 1.2]) it.box(m.darkSteel, x, 1.34, z, 0.1, 2.56, 0.1);
  for (const z of [-1.2, 1.2]) it.box(m.glass, 0, 1.34, z, 2.3, 2.44, 0.03);
  for (const x of [-1.2, 1.2]) it.box(m.glass, x, 1.34, 0, 0.03, 2.44, 2.3);
  it.add(new SphereGeometry(0.45, 12, 10), m.meat, 0.2, 0.4, 0.1).scale.set(1.4, 0.8, 1.1);
  it.add(new SphereGeometry(0.25, 10, 8), m.meat, -0.35, 0.3, -0.3);
  for (let i = 0; i < 4; i++) it.box(m.meat, -0.2 + i * 0.18, 0.2, 0.55, 0.05, 0.05, 0.5).rotation.y = i * 0.5;
  it.box(m.red, 1.26, 2.2, 0, 0.02, 0.15, 0.15);
  it.solid(0, 1.34, 0, 2.5, 2.68, 2.5);
}

function meetingTable(it, m) {
  it.box(m.wood, 0, 0.74, 0, 2.8, 0.05, 1.2);
  for (const x of [-1.1, 1.1]) it.box(m.darkSteel, x, 0.36, 0, 0.08, 0.72, 0.9);
  for (const x of [-0.95, 0, 0.95]) for (const side of [-1, 1]) chair(it, m, x, side * 0.95, side > 0 ? 0 : Math.PI);
  for (let i = 0; i < 4; i++) it.box(m.sheet, -0.9 + i * 0.6, 0.77, (i % 2 ? 1 : -1) * 0.25, 0.21, 0.004, 0.29);
  it.box(m.black, 0, 0.78, 0, 0.3, 0.04, 0.2);
  it.solid(0, 0.38, 0, 2.8, 0.76, 1.2);
}

function bedIsland(it, m) {
  for (const side of [-1, 1]) {
    const z = side * 0.75;
    it.box(m.white, 0, 0.45, z, 2.0, 0.1, 0.9);
    it.box(m.mattress, 0, 0.58, z, 1.95, 0.16, 0.88);
    it.box(m.sheet, -0.8, 0.71, z, 0.32, 0.1, 0.6);
    it.box(m.sheet, 0.2, 0.675, z, 1.4, 0.03, 0.92);
    for (const x of [-0.9, 0.9]) for (const dz of [-0.38, 0.38]) it.tube(m.darkSteel, x, 0.22, z + dz, 0.025, 0.42);
  }
  it.box(m.steel, 0, 2.4, 0, 2.2, 0.03, 0.03);
  it.box(m.curtain, 0, 1.35, 0, 2.2, 2.0, 0.02);
  it.solid(0, 0.4, 0, 2.05, 0.8, 2.4);
}

function containmentCell(it, m, hazard) {
  it.add(new PlaneGeometry(3.2, 3.2), hazard, 0, 0.012, 0, -Math.PI / 2, 0, 0);
  it.box(m.darkSteel, 0, 0.06, 0, 2.5, 0.12, 2.5);
  it.box(m.darkSteel, 0, 2.62, 0, 2.5, 0.12, 2.5);
  for (const x of [-1.2, 1.2]) for (const z of [-1.2, 1.2]) it.box(m.darkSteel, x, 1.34, z, 0.1, 2.56, 0.1);
  it.box(m.glass, 0, 1.34, 1.2, 2.3, 2.44, 0.03);
  it.box(m.glass, -1.2, 1.34, 0, 0.03, 2.44, 2.3);
  it.box(m.glass, 1.2, 1.34, 0, 0.03, 2.44, 2.3);
  it.box(m.glass, 0.6, 0.62, -1.2, 1.1, 1.0, 0.03);
  for (let i = 0; i < 9; i++) {
    const shard = it.add(new ConeGeometry(0.06, 0.18, 3), m.glass, -0.9 + random() * 1.8, 0.03, -1.45 - random() * 0.6, Math.PI / 2, 0, random() * 3);
    shard.scale.y = 0.6 + random();
  }
  it.box(m.black, 0, 0.5, 0.2, 0.55, 0.08, 0.55);
  it.box(m.black, 0, 1.0, 0.45, 0.55, 0.9, 0.08);
  for (const x of [-0.3, 0.3]) {
    it.box(m.black, x, 0.7, 0.2, 0.08, 0.06, 0.5);
    it.box(m.darkSteel, x, 0.25, 0.2, 0.06, 0.5, 0.06);
  }
  for (const y of [0.85, 1.25]) it.box(m.handle, 0, y, 0.4, 0.6, 0.05, 0.02);
  it.solid(0, 1.34, 0, 2.5, 2.68, 2.5);
}

function singleTank(it, m) {
  tank(it, m, 0, 0);
  it.solid(0, 1.25, 0, 1.3, 2.5, 1.3);
}

function gasCylinders(it, m) {
  for (const [x, z, material] of [[-0.25, -0.2, m.green], [0.15, -0.25, m.blue], [-0.05, 0.22, m.steel], [0.35, 0.18, m.green]]) {
    it.tube(material, x, 0.75, z, 0.12, 1.5);
    it.add(new SphereGeometry(0.12, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), material, x, 1.5, z);
    it.tube(m.darkSteel, x, 1.66, z, 0.03, 0.12);
  }
  it.box(m.yellow, 0.05, 1.1, -0.45, 1.0, 0.04, 0.04);
  it.solid(0, 0.85, 0, 1.0, 1.7, 1.0);
}

function oxygenTanks(it, m) {
  for (const [x, z] of [[-0.2, -0.15], [0.2, -0.15], [0, 0.22]]) {
    it.tube(m.green, x, 0.6, z, 0.1, 1.2);
    it.tube(m.white, x, 1.25, z, 0.1, 0.12, 0.04);
  }
  it.solid(0, 0.65, 0, 0.8, 1.3, 0.8);
}

function crayon(m, index) {
  return m.crayons[Math.abs(index) % m.crayons.length];
}

function kidChair(it, m, x, z, facing, color) {
  const seat = new Vector3(x, 0, z);
  const back = new Vector3(Math.sin(facing), 0, Math.cos(facing)).multiplyScalar(-0.15);
  it.box(color, seat.x, 0.3, seat.z, 0.32, 0.04, 0.32);
  it.add(new BoxGeometry(0.32, 0.3, 0.04), color, seat.x + back.x, 0.47, seat.z + back.z, 0, facing, 0);
  for (const dx of [-0.13, 0.13]) for (const dz of [-0.13, 0.13]) it.tube(m.steel, seat.x + dx, 0.14, seat.z + dz, 0.015, 0.28);
}

function kidTable(it, m) {
  it.box(crayon(m, Math.floor(random() * 7)), 0, 0.5, 0, 1.6, 0.05, 0.9);
  for (const x of [-0.72, 0.72]) for (const z of [-0.37, 0.37]) it.tube(m.steel, x, 0.24, z, 0.025, 0.48);
  [[-0.45, 0.7, Math.PI], [0.45, 0.7, Math.PI], [-0.45, -0.7, 0], [0.45, -0.7, 0]].forEach(([x, z, facing], index) => kidChair(it, m, x, z, facing, crayon(m, index + 2)));
  for (let i = 0; i < 5; i++) it.box(crayon(m, i), -0.4 + i * 0.12, 0.535, 0.1 + (i % 2) * 0.08, 0.1, 0.015, 0.015);
  it.box(m.white, 0.35, 0.53, -0.1, 0.3, 0.005, 0.21);
  it.solid(0, 0.3, 0, 1.6, 0.6, 1.7);
}

function cubbies(it, m) {
  it.box(m.kidWood, 0, 0.6, -0.22, 3.0, 1.2, 0.44);
  for (let column = 0; column < 6; column++) {
    for (let row = 0; row < 3; row++) {
      const x = -1.25 + column * 0.5;
      const y = 0.22 + row * 0.38;
      it.box(m.black, x, y, -0.43, 0.42, 0.3, 0.02);
      if ((column + row) % 3 !== 2) it.box(crayon(m, column + row * 2), x, y - 0.03, -0.38, 0.36, 0.22, 0.1);
    }
  }
  for (const x of [-1.0, -0.2, 0.9]) {
    it.box(crayon(m, Math.round(x * 10)), x, 1.38, -0.12, 0.3, 0.34, 0.16);
    it.tube(m.black, x, 1.6, -0.02, 0.012, 0.1);
  }
  it.solid(0, 0.65, -0.22, 3.0, 1.3, 0.44);
}

function alphabetWall(it, m) {
  it.add(new PlaneGeometry(3.0, 0.75), m.alphabet, 0, 2.2, -0.02, 0, Math.PI, 0);
  it.box(m.kidWood, 0, 0.42, -0.25, 2.6, 0.06, 0.45);
  for (const x of [-1.2, 1.2]) it.box(m.kidWood, x, 0.2, -0.25, 0.06, 0.4, 0.4);
  for (let i = 0; i < 4; i++) it.box(crayon(m, i + 3), -0.9 + i * 0.6, 0.55, -0.25, 0.26, 0.2, 0.26);
  it.solid(0, 0.33, -0.25, 2.6, 0.66, 0.46);
}

function drawingsWall(it, m) {
  it.add(new PlaneGeometry(2.4, 1.2), m.drawings, 0, 1.6, -0.02, 0, Math.PI, 0);
  it.box(m.plastic, 0, 0.35, -0.2, 1.8, 0.7, 0.4);
  for (let i = 0; i < 3; i++) it.box(crayon(m, i * 2), -0.6 + i * 0.6, 0.73, -0.2, 0.4, 0.06, 0.3);
  it.solid(0, 0.38, -0.2, 1.8, 0.76, 0.4);
}

function napMats(it, m) {
  for (let i = 0; i < 3; i++) {
    const x = -0.75 + i * 0.75;
    it.box(crayon(m, i + 4), x, 0.04, 0, 0.6, 0.08, 1.3);
    it.box(m.sheet, x, 0.11, -0.5, 0.42, 0.08, 0.24);
    if (i !== 1) it.box(crayon(m, i), x, 0.1, 0.25, 0.56, 0.04, 0.6);
  }
  it.solid(0, 0.08, 0, 2.2, 0.16, 1.3);
}

function cotRow(it, m) {
  for (const x of [-0.85, 0.85]) {
    it.box(m.steel, x, 0.3, -0.75, 0.7, 0.04, 1.4);
    it.box(crayon(m, Math.round(x * 3) + 4), x, 0.34, -0.75, 0.66, 0.05, 1.36);
    it.box(m.sheet, x, 0.41, -1.25, 0.4, 0.08, 0.26);
    for (const dx of [-0.32, 0.32]) for (const dz of [-0.1, -1.4]) it.tube(m.steel, x + dx, 0.15, dz, 0.015, 0.3);
  }
  it.add(new SphereGeometry(0.16, 12, 10), m.kidWood, 0.85, 0.5, -0.4);
  it.solid(0, 0.22, -0.75, 2.4, 0.44, 1.45);
}

function toyBlocks(it, m) {
  it.box(m.kidWood, 0, 0.3, 0.25, 1.1, 0.6, 0.6);
  it.box(crayon(m, 0), 0, 0.62, 0.25, 1.14, 0.05, 0.64);
  let index = 0;
  for (const [x, z, layers] of [[-0.5, -0.45, 3], [-0.05, -0.55, 2], [0.4, -0.4, 4], [0.65, 0.5, 1]]) {
    for (let layer = 0; layer < layers; layer++) {
      it.add(new BoxGeometry(0.2, 0.2, 0.2), crayon(m, index++), x + (layer % 2) * 0.03, 0.1 + layer * 0.2, z, 0, layer * 0.4, 0);
    }
  }
  it.solid(0, 0.4, 0, 1.6, 0.8, 1.4);
}

function ballPit(it, m) {
  for (const [x, z, w, d] of [[0, -0.8, 1.7, 0.1], [0, 0.8, 1.7, 0.1], [-0.8, 0, 0.1, 1.5], [0.8, 0, 0.1, 1.5]]) it.box(m.crayons[4], x, 0.25, z, w, 0.5, d);
  for (let i = 0; i < 70; i++) {
    const x = (random() - 0.5) * 1.4;
    const z = (random() - 0.5) * 1.4;
    it.add(new SphereGeometry(0.07, 8, 6), crayon(m, i), x, 0.12 + random() * 0.26, z);
  }
  it.solid(0, 0.25, 0, 1.7, 0.5, 1.7);
}

function easels(it, m) {
  for (const x of [-0.8, 0.8]) {
    it.add(new BoxGeometry(0.04, 1.5, 0.04), m.kidWood, x - 0.3, 0.72, -0.4, -0.12, 0, 0.12);
    it.add(new BoxGeometry(0.04, 1.5, 0.04), m.kidWood, x + 0.3, 0.72, -0.4, -0.12, 0, -0.12);
    it.add(new BoxGeometry(0.04, 1.4, 0.04), m.kidWood, x, 0.7, -0.15, 0.3, 0, 0);
    it.add(new BoxGeometry(0.7, 0.55, 0.02), m.white, x, 1.05, -0.47, -0.12, 0, 0);
    for (let i = 0; i < 3; i++) it.add(new CircleGeometry(0.06 + i * 0.02, 10), crayon(m, i + Math.round(x * 5)), x - 0.15 + i * 0.15, 1.05 + (i % 2) * 0.1, -0.455, -0.12, Math.PI, 0);
    it.box(m.kidWood, x, 0.7, -0.5, 0.7, 0.04, 0.08);
  }
  it.solid(0, 0.75, -0.35, 2.4, 1.5, 0.5);
}

function paintTable(it, m) {
  it.box(m.plastic, 0, 0.5, 0, 1.6, 0.05, 0.9);
  for (const x of [-0.72, 0.72]) for (const z of [-0.37, 0.37]) it.tube(m.steel, x, 0.24, z, 0.025, 0.48);
  for (let i = 0; i < 6; i++) {
    const x = -0.6 + i * 0.24;
    it.tube(m.plastic, x, 0.56, -0.2, 0.06, 0.08);
    it.tube(crayon(m, i), x, 0.6, -0.2, 0.05, 0.01);
    it.add(new BoxGeometry(0.015, 0.2, 0.015), m.kidWood, x + 0.04, 0.66, -0.2, 0, 0, 0.4);
  }
  for (let i = 0; i < 5; i++) it.add(new CircleGeometry(0.05 + random() * 0.08, 10), crayon(m, i + 2), -0.5 + i * 0.25, 0.527, 0.2, -Math.PI / 2, 0, 0);
  [[-0.45, 0.7, Math.PI], [0.45, -0.7, 0]].forEach(([x, z, facing], index) => kidChair(it, m, x, z, facing, crayon(m, index + 5)));
  it.solid(0, 0.3, 0, 1.6, 0.6, 1.7);
}

function lunchTable(it, m) {
  it.box(m.crayons[2], 0, 0.55, 0, 2.6, 0.05, 0.8);
  for (const x of [-1.15, 1.15]) for (const z of [-0.3, 0.3]) it.tube(m.steel, x, 0.26, z, 0.025, 0.52);
  for (const side of [-1, 1]) {
    it.box(m.crayons[4], 0, 0.32, side * 0.65, 2.5, 0.05, 0.3);
    for (const x of [-1.1, 1.1]) it.tube(m.steel, x, 0.15, side * 0.65, 0.02, 0.3);
  }
  for (let i = 0; i < 4; i++) {
    const x = -0.9 + i * 0.6;
    const z = i % 2 ? 0.2 : -0.2;
    it.box(m.plastic, x, 0.59, z, 0.36, 0.02, 0.26);
    it.tube(crayon(m, i), x + 0.1, 0.63, z, 0.035, 0.07);
    it.add(new SphereGeometry(0.04, 8, 6), m.red, x - 0.08, 0.62, z);
  }
  it.solid(0, 0.3, 0, 2.6, 0.6, 1.6);
}

function lowShelf(it, m) {
  it.box(m.kidWood, 0, 0.55, -0.18, 2.8, 1.1, 0.36);
  for (const y of [0.25, 0.62, 0.99]) it.add(new PlaneGeometry(2.6, 0.26), m.books, 0, y, -0.37, 0, Math.PI, 0);
  it.solid(0, 0.55, -0.18, 2.8, 1.1, 0.36);
}

function beanbags(it, m) {
  [[-0.6, -0.3], [0.55, -0.4], [0, 0.5]].forEach(([x, z], index) => {
    it.add(new SphereGeometry(0.42, 16, 12), crayon(m, index * 2 + 1), x, 0.25, z).scale.set(1, 0.6, 1);
    it.add(new SphereGeometry(0.25, 12, 10), crayon(m, index * 2 + 1), x, 0.42, z + 0.25).scale.set(1, 0.9, 0.6);
  });
  it.box(m.crayons[6], 0, 0.006, 0, 2.2, 0.01, 2.0);
  it.box(m.books, 0.1, 0.03, 0, 0.25, 0.04, 0.18);
  it.solid(0, 0.25, 0, 1.9, 0.5, 1.8);
}

function slide(it, m) {
  it.box(m.crayons[4], -0.55, 0.6, 0, 0.6, 0.05, 0.6);
  for (const x of [-0.82, -0.28]) for (const z of [-0.27, 0.27]) it.tube(m.crayons[2], x, 0.3, z, 0.035, 0.6);
  for (let i = 0; i < 4; i++) it.box(m.crayons[2], -0.95, 0.12 + i * 0.15, 0, 0.12, 0.03, 0.5);
  const chute = it.add(new BoxGeometry(1.25, 0.04, 0.5), m.crayons[0], 0.25, 0.35, 0);
  chute.rotation.z = -0.45;
  for (const z of [-0.26, 0.26]) it.add(new BoxGeometry(1.25, 0.12, 0.03), m.crayons[0], 0.25, 0.41, z, 0, 0, -0.45);
  it.solid(-0.55, 0.32, 0, 0.7, 0.64, 0.7);
  it.solid(0.3, 0.2, 0, 1.0, 0.4, 0.55);
}

function climbFrame(it, m) {
  for (const x of [-1.2, 1.2]) for (const z of [-0.55, -0.05]) it.tube(m.crayons[3], x, 0.75, z, 0.04, 1.5);
  for (let y = 0.3; y < 1.5; y += 0.3) for (const z of [-0.55, -0.05]) it.add(new CylinderGeometry(0.025, 0.025, 2.4, 8), m.crayons[1], 0, y, z, 0, 0, Math.PI / 2);
  for (let x = -1.0; x <= 1.0; x += 0.4) it.add(new CylinderGeometry(0.025, 0.025, 0.5, 8), m.crayons[4], x, 1.5, -0.3, Math.PI / 2, 0, 0);
  it.box(m.crayons[4], 0, 0.02, -0.3, 2.8, 0.04, 1.0);
  it.solid(0, 0.75, -0.3, 2.5, 1.5, 0.6);
}

function toyPiano(it, m) {
  it.box(m.crayons[0], 0, 0.45, -0.3, 1.4, 0.4, 0.5);
  for (let i = 0; i < 14; i++) it.box(m.plastic, -0.6 + i * 0.093, 0.67, -0.12, 0.085, 0.03, 0.18);
  for (const i of [0, 1, 3, 4, 5, 7, 8, 10, 11, 12]) it.box(m.black, -0.555 + i * 0.093, 0.7, -0.17, 0.05, 0.03, 0.1);
  for (const x of [-0.6, 0.6]) it.box(m.crayons[0], x, 0.12, -0.3, 0.1, 0.24, 0.4);
  kidChair(it, m, 0, 0.35, Math.PI, m.crayons[2]);
  it.box(m.kidWood, 0, 1.8, -0.02, 2.4, 0.6, 0.03);
  for (let i = 0; i < 5; i++) it.add(new CircleGeometry(0.08, 12), crayon(m, i), -0.9 + i * 0.45, 1.8, -0.04, 0, Math.PI, 0);
  it.solid(0, 0.35, -0.3, 1.4, 0.7, 0.5);
}

function drums(it, m) {
  for (const [x, z, radius, height] of [[-0.45, 0, 0.3, 0.45], [0.35, -0.3, 0.22, 0.38], [0.4, 0.4, 0.26, 0.32]]) {
    it.tube(crayon(m, Math.round(x * 10)), x, height / 2, z, radius, height);
    it.tube(m.plastic, x, height + 0.005, z, radius * 0.96, 0.01);
  }
  it.add(new BoxGeometry(0.02, 0.35, 0.02), m.kidWood, -0.3, 0.55, 0.1, 0.5, 0, 0.6);
  it.add(new BoxGeometry(0.02, 0.35, 0.02), m.kidWood, -0.25, 0.55, -0.05, -0.4, 0, -0.5);
  it.add(new TorusGeometry(0.18, 0.03, 8, 20), m.yellow, -0.1, 0.2, -0.6, Math.PI / 2 - 0.3, 0, 0);
  it.solid(0, 0.25, 0, 1.6, 0.5, 1.6);
}

function toyChest(it, m) {
  it.box(m.crayons[5], 0, 0.25, 0, 0.8, 0.5, 0.5);
  it.box(m.crayons[1], 0, 0.52, 0, 0.84, 0.05, 0.54);
  it.add(new SphereGeometry(0.12, 12, 10), m.kidWood, 0.1, 0.66, 0);
  it.add(new SphereGeometry(0.07, 10, 8), m.kidWood, 0.1, 0.84, 0);
  it.solid(0, 0.3, 0, 0.84, 0.6, 0.54);
}

function hospitalBed(it, m) {
  it.box(m.white, 0.2, 0.45, -0.58, 2.0, 0.1, 0.9);
  it.box(m.mattress, 0.2, 0.58, -0.58, 1.95, 0.16, 0.88);
  it.box(m.sheet, -0.62, 0.71, -0.58, 0.32, 0.1, 0.6);
  it.box(m.sheet, 0.4, 0.675, -0.58, 1.4, 0.03, 0.92);
  it.box(m.white, -0.82, 0.85, -0.58, 0.06, 0.8, 0.9);
  for (const x of [-0.7, 1.1]) for (const z of [-0.2, -0.96]) {
    it.tube(m.darkSteel, x, 0.22, z, 0.025, 0.42);
    it.add(new SphereGeometry(0.04, 8, 6), m.black, x, 0.04, z);
  }
  it.tube(m.steel, -1.3, 1.0, -0.3, 0.015, 2.0);
  it.box(m.glass, -1.3, 1.75, -0.3, 0.14, 0.22, 0.04);
  it.tube(m.darkSteel, -1.3, 0.02, -0.3, 0.22, 0.03);
  it.tube(m.darkSteel, -1.3, 1.1, -0.85, 0.02, 1.2);
  monitor(it, m, -1.3, 1.7, -0.85, 1);
  it.box(m.steel, 1.45, 2.4, -0.9, 0.03, 0.03, 1.8);
  it.box(m.curtain, 1.45, 1.35, -1.05, 0.02, 2.0, 1.5);
  it.solid(0.2, 0.4, -0.58, 2.05, 0.8, 0.92);
}

function medCabinets(it, m) {
  for (const x of [-0.75, 0.75]) {
    it.box(m.white, x, 1.0, -0.03, 1.2, 2.0, 0.05);
    for (const side of [-1, 1]) it.box(m.white, x + side * 0.58, 1.0, -0.23, 0.04, 2.0, 0.42);
    it.box(m.white, x, 1.98, -0.23, 1.2, 0.05, 0.42);
    it.box(m.white, x, 0.03, -0.23, 1.2, 0.06, 0.42);
    for (let shelf = 0; shelf < 5; shelf++) {
      const y = 0.15 + shelf * 0.38;
      it.box(m.steel, x, y, -0.23, 1.12, 0.02, 0.38);
      for (let i = 0; i < 7; i++) {
        if (random() < 0.25) continue;
        const box = random() > 0.5;
        if (box) it.box([m.white, m.blue, m.cream][i % 3], x - 0.45 + i * 0.15, y + 0.08, -0.25, 0.12, 0.14, 0.18);
        else bottle(it, m, x - 0.45 + i * 0.15, y + 0.01, -0.25, 0.8);
      }
    }
    it.box(m.glass, x, 1.0, -0.44, 1.14, 1.94, 0.02);
  }
  it.add(new PlaneGeometry(0.5, 0.5), m.redCross, 0, 2.4, -0.03, 0, Math.PI, 0);
  it.solid(0, 1.0, -0.23, 2.7, 2.0, 0.46);
}

function operatingTable(it, m) {
  it.tube(m.darkSteel, 0, 0.45, 0, 0.12, 0.9);
  it.box(m.darkSteel, 0, 0.04, 0, 0.8, 0.08, 0.5);
  it.box(m.steel, 0, 0.92, 0, 2.0, 0.06, 0.65);
  it.box(m.green, 0, 0.98, 0, 1.95, 0.06, 0.6);
  it.tube(m.darkSteel, 0, 3.5, 0, 0.05, 1.0);
  it.box(m.darkSteel, 0.3, 3.0, 0, 0.6, 0.05, 0.05);
  it.tube(m.white, 0.6, 2.65, 0, 0.38, 0.12, 0.3);
  it.add(new CylinderGeometry(0.3, 0.3, 0.01, 18), m.lamp, 0.6, 2.585, 0);
  it.box(m.steel, 1.4, 0.9, 0, 0.6, 0.03, 0.45);
  it.box(m.steel, 1.4, 0.45, 0, 0.6, 0.03, 0.45);
  for (const x of [1.12, 1.68]) for (const z of [-0.2, 0.2]) it.tube(m.darkSteel, x, 0.45, z, 0.015, 0.9);
  for (let i = 0; i < 5; i++) it.box(m.steel, 1.22 + i * 0.08, 0.92, 0, 0.015, 0.008, 0.22);
  it.solid(0, 0.5, 0, 2.0, 1.0, 0.7);
}

function lockers(it, m) {
  for (let i = 0; i < 5; i++) {
    const x = -1.2 + i * 0.6;
    it.box(m.blue, x, 1.0, -0.25, 0.58, 2.0, 0.5);
    for (let slot = 0; slot < 4; slot++) it.box(m.black, x, 1.7 + slot * 0.04, -0.505, 0.3, 0.012, 0.01);
    it.box(m.handle, x + 0.2, 1.05, -0.51, 0.03, 0.15, 0.02);
  }
  it.solid(0, 1.0, -0.25, 3.0, 2.0, 0.5);
}

function lobbyBench(it, m) {
  it.box(m.wood, 0, 0.45, -0.3, 2.8, 0.06, 0.45);
  it.box(m.wood, 0, 0.75, -0.06, 2.8, 0.4, 0.04);
  for (const x of [-1.3, 0, 1.3]) it.box(m.darkSteel, x, 0.22, -0.3, 0.06, 0.44, 0.4);
  it.solid(0, 0.24, -0.3, 2.8, 0.48, 0.46);
}

function morgueDrawers(it, m) {
  it.box(m.steel, 0, 1.0, -0.45, 3.0, 2.0, 0.9);
  for (let row = 0; row < 3; row++) {
    for (let column = 0; column < 4; column++) {
      const x = -1.1 + column * 0.73;
      const y = 0.4 + row * 0.62;
      it.box(m.darkSteel, x, y, -0.905, 0.62, 0.52, 0.01);
      it.box(m.handle, x, y + 0.12, -0.92, 0.22, 0.03, 0.03);
      it.box(m.white, x - 0.18, y - 0.14, -0.912, 0.16, 0.06, 0.005);
    }
  }
  it.box(m.steel, -0.37, 1.02, -1.25, 0.6, 0.06, 0.7);
  it.add(new SphereGeometry(0.3, 12, 10), m.sheet, -0.37, 1.12, -1.35).scale.set(0.8, 0.35, 1.3);
  it.solid(0, 1.0, -0.45, 3.0, 2.0, 0.92);
}

function waitingChair(it, m, x, z, facing) {
  it.box(m.teal, x, 0.45, z, 0.5, 0.05, 0.46);
  it.box(m.teal, x, 0.74, z - Math.cos(facing) * 0.22, 0.5, 0.52, 0.05);
  for (const dx of [-0.22, 0.22]) it.box(m.darkSteel, x + dx, 0.22, z, 0.04, 0.44, 0.4);
}

function chairRow(it, m) {
  for (let i = 0; i < 5; i++) waitingChair(it, m, -1.2 + i * 0.6, -0.3, Math.PI);
  it.box(m.darkSteel, 0, 0.36, -0.3, 3.0, 0.04, 0.06);
  it.box(m.cardboard, 0.9, 0.49, -0.3, 0.3, 0.04, 0.22);
  it.solid(0, 0.5, -0.32, 3.0, 1.0, 0.56);
}

function chairIsland(it, m) {
  for (const side of [-1, 1]) for (let i = 0; i < 5; i++) waitingChair(it, m, -1.2 + i * 0.6, side * 0.32, side > 0 ? Math.PI : 0);
  it.box(m.darkSteel, 0, 0.36, 0, 3.0, 0.04, 0.7);
  it.solid(0, 0.5, 0, 3.0, 1.0, 1.3);
}

function nurseCounter(it, m) {
  it.box(m.cream, 0, 0.55, 0.15, 3.0, 1.1, 0.6);
  it.box(m.laminate, 0, 1.12, 0.12, 3.06, 0.04, 0.7);
  it.box(m.laminate, 0, 0.76, -0.4, 3.0, 0.04, 0.6);
  for (const [x, screen] of [[-0.9, 0], [0.1, 1]]) monitor(it, m, x, 0.78, -0.25, screen);
  it.box(m.black, 0.9, 0.8, -0.35, 0.2, 0.06, 0.18);
  for (let i = 0; i < 5; i++) it.box(m.sheet, 0.6 + i * 0.05, 1.145 + i * 0.004, 0.1, 0.21, 0.003, 0.29).rotation.y = random() * 0.5;
  chair(it, m, -0.4, -1.05, 0);
  it.solid(0, 0.57, -0.05, 3.06, 1.14, 1.1);
}

function bodyGurney(it, m) {
  for (const z of [-0.6, 0.6]) {
    it.box(m.steel, 0, 0.82, z, 2.0, 0.05, 0.7);
    for (const x of [-0.9, 0.9]) for (const dz of [-0.28, 0.28]) {
      it.tube(m.darkSteel, x, 0.4, z + dz, 0.02, 0.8);
      it.add(new SphereGeometry(0.04, 8, 6), m.black, x, 0.04, z + dz);
    }
    it.add(new SphereGeometry(0.4, 14, 10), m.bag, 0, 0.98, z).scale.set(2.2, 0.38, 0.62);
    it.add(new SphereGeometry(0.16, 12, 10), m.bag, -0.82, 1.0, z).scale.set(1, 0.7, 0.9);
    it.box(m.steel, 0, 1.12, z, 1.6, 0.01, 0.02);
  }
  it.solid(0, 0.55, 0, 2.0, 1.1, 1.9);
}

function scanner(it, m) {
  it.add(new TorusGeometry(0.85, 0.32, 14, 28), m.white, 0, 1.1, 0.2);
  it.box(m.white, 0, 0.45, 0.2, 1.6, 0.9, 0.5);
  it.add(new CylinderGeometry(0.55, 0.55, 0.66, 24), m.black, 0, 1.1, 0.2, Math.PI / 2, 0, 0);
  it.box(m.steel, 0, 0.78, -0.75, 0.55, 0.08, 1.6);
  it.box(m.mattress, 0, 0.84, -0.75, 0.5, 0.05, 1.55);
  it.tube(m.darkSteel, 0, 0.38, -1.2, 0.08, 0.76);
  it.box(m.leds[2], 0.5, 1.75, -0.12, 0.25, 0.06, 0.01);
  it.solid(0, 1.0, -0.3, 2.3, 2.0, 2.4);
}

const THEMES = {
  classroom: { name: 'CLASSROOM', floor: () => checkerTexture('#f3e6c4', '#e3b56e'), walls: [alphabetWall, cubbies, drawingsWall], islands: [kidTable, kidTable, kidTable], corner: toyChest, posters: ['RAISE YOUR HAND', 'CIRCLE TIME 9 AM'], clutter: 'paper' },
  naproom: { name: 'NAP ROOM', floor: () => floorTexture('#7d95b8', '#6a82a5', 0, 300), walls: [cotRow, cotRow, lowShelf], islands: [napMats, napMats, napMats], corner: toyChest, posters: ['SHHH SLEEPING', 'NAP TIME 1 PM'], clutter: 'paper' },
  playroom: { name: 'PLAYROOM', floor: () => checkerTexture('#e8665a', '#f2cf3a'), walls: [cubbies, lowShelf, drawingsWall], islands: [ballPit, toyBlocks, toyBlocks], corner: toyChest, posters: ['SHARING IS CARING', 'TIDY UP TIME'], clutter: 'paper' },
  artroom: { name: 'ART ROOM', floor: () => floorTexture('#dcd6c8', '#b9b2a2', 2, 400), walls: [easels, drawingsWall, cubbies], islands: [paintTable, paintTable, kidTable], corner: toyChest, posters: ['SMOCKS ON', 'WASH YOUR BRUSHES'], clutter: 'paint' },
  lunchroom: { name: 'LUNCHROOM', floor: () => checkerTexture('#f2ede0', '#5bb85a'), walls: [kitchenWall, vendingWall, alphabetWall], islands: [lunchTable, lunchTable, lunchTable], corner: plant, posters: ['NO NUTS PLEASE', 'SAY THANK YOU'], clutter: 'paper' },
  reading: { name: 'STORY CORNER', floor: () => floorTexture('#9ac08a', '#86ad76', 0, 300), walls: [lowShelf, lowShelf, alphabetWall], islands: [beanbags, beanbags, beanbags], corner: plant, posters: ['ONCE UPON A TIME', 'QUIET READING'], clutter: 'paper' },
  gym: { name: 'PLAY GYM', floor: () => floorTexture('#3d8fe0', '#2f78c4', 1, 120), walls: [climbFrame, cubbies], islands: [slide, ballPit, slide], corner: toyChest, posters: ['NO PUSHING', 'TAKE TURNS'], clutter: 'paper' },
  music: { name: 'MUSIC ROOM', floor: () => checkerTexture('#c9a2e0', '#f3e6c4'), walls: [toyPiano, lowShelf, drawingsWall], islands: [drums, drums, kidTable], corner: toyChest, posters: ['SING ALONG', 'GENTLE HANDS'], clutter: 'paper' },
  chemistry: { name: 'CHEMISTRY LAB', floor: () => floorTexture('#3d4649', '#2f3638', 2, 200), walls: [fumeHood, wallBench], islands: [labIsland, labIsland, labIsland], corner: gasCylinders, posters: ['EYE WASH STATION', 'NO FOOD OR DRINK'], clutter: 'green' },
  servers: { name: 'SERVER ROOM', floor: () => floorTexture('#9aa1a5', '#6e7579', 2, 60), walls: [serverRacks, serverRacks, monitorDesk], islands: [serverIsland, serverIsland, serverIsland], corner: coolingUnit, posters: ['NO LIQUIDS NEAR RACKS', 'COOLING LEVEL 3'], clutter: 'cable' },
  offices: { name: 'OFFICES', floor: () => floorTexture('#5a6570', '#525c66', 0, 900), walls: [officeDesks, filingWall, whiteboardWall], islands: [cubicles, meetingTable, cubicles], corner: plant, posters: ['CLEAN DESK POLICY', 'REPORT ODD SOUNDS'], clutter: 'paper' },
  biology: { name: 'BIOLOGY LAB', floor: () => floorTexture('#b8c6bd', '#93a59a', 2, 80), walls: [tankPair, fridgePair, microscopeDesk], islands: [dissectionTable, labIsland, dissectionTable], corner: singleTank, posters: ['BIOHAZARD LEVEL 2', 'SEAL ALL SAMPLES'], clutter: 'blood' },
  containment: { name: 'CONTAINMENT', floor: () => floorTexture('#4b4f51', '#3a3d3f', 1, 300), walls: [cageWall, consoleWall], islands: [containmentCell, sealedCell, sealedCell], corner: singleTank, posters: ['CELL 3 BREACHED', 'LOCKDOWN ACTIVE'], clutter: 'trail' },
  storage: { name: 'STORAGE', floor: () => floorTexture('#8f8b84', '#7a766f', 1, 700), walls: [shelving], islands: [palletStack, palletStack, palletStack], corner: barrels, posters: ['STACK MAX 3 HIGH', 'FORKLIFTS ONLY'], clutter: 'tape' },
  medical: { name: 'MEDICAL BAY', floor: () => floorTexture('#e2e8e9', '#b7c4c7', 3, 40), walls: [hospitalBed, medCabinets, hospitalBed], islands: [operatingTable, bedIsland, bedIsland], corner: oxygenTanks, posters: ['WASH YOUR HANDS', 'QUARANTINE WARD'], clutter: 'blood' },
  ward: { name: 'WARD', floor: () => checkerTexture('#cfd8cc', '#9fb09c'), walls: [hospitalBed, hospitalBed, medCabinets], islands: [bedIsland, bedIsland, bedIsland], corner: oxygenTanks, posters: ['NO VISITORS', 'PATIENT ROOM 12'], clutter: 'blood' },
  theatre: { name: 'OPERATING THEATRE', floor: () => floorTexture('#dfe5e3', '#b3bfbc', 3, 40), walls: [medCabinets, consoleWall], islands: [operatingTable, operatingTable, operatingTable], corner: gasCylinders, posters: ['STERILE AREA', 'MASKS ON'], clutter: 'blood' },
  morgue: { name: 'MORGUE', floor: () => floorTexture('#5d6461', '#454b49', 2, 200), walls: [morgueDrawers, morgueDrawers, fridgePair], islands: [dissectionTable, bodyGurney, dissectionTable], corner: oxygenTanks, posters: ['KEEP AT 4 C', 'COUNT THE DRAWERS'], clutter: 'trail' },
  nurses: { name: 'NURSE STATION', floor: () => floorTexture('#c9cdbd', '#a3a896', 2, 120), walls: [filingWall, monitorDesk, medCabinets], islands: [nurseCounter, nurseCounter, nurseCounter], corner: plant, posters: ['CALL BUTTON BROKEN', 'NIGHT SHIFT ONLY'], clutter: 'paper' },
  waiting: { name: 'WAITING ROOM', floor: () => checkerTexture('#d8d2c0', '#8a9a8c'), walls: [chairRow, vendingWall, noticeBench], islands: [chairIsland, chairIsland, chairIsland], corner: plant, posters: ['TAKE A NUMBER', 'NOW SERVING 0'], clutter: 'paper' },
  pharmacy: { name: 'PHARMACY', floor: () => floorTexture('#c4c9c6', '#9da3a0', 2, 80), walls: [shelving, medCabinets], islands: [nurseCounter, palletStack, nurseCounter], corner: barrels, posters: ['PRESCRIPTIONS ONLY', 'CONTROLLED DRUGS'], clutter: 'paper' },
  radiology: { name: 'RADIOLOGY', floor: () => floorTexture('#9da7a9', '#7c8789', 2, 60), walls: [consoleWall, medCabinets, monitorDesk], islands: [scanner, bedIsland, scanner], corner: coolingUnit, posters: ['RADIATION AREA', 'REMOVE ALL METAL'], clutter: 'cable' },
  noodles: { name: 'NOODLE BAR', floor: () => checkerTexture('#efe7d6', '#b8463a'), walls: [(it, m) => foodCounter(it, m, 0), kitchenWall], islands: [cafeTable, cafeTable, cafeTable], corner: plant, posters: ['ORDER HERE', 'HOT FOOD'], clutter: 'paper' },
  burgers: { name: 'BURGER SHACK', floor: () => checkerTexture('#f2ede0', '#2b2b2b'), walls: [(it, m) => foodCounter(it, m, 1), kitchenWall], islands: [cafeTable, cafeTable, cafeTable], corner: plant, posters: ['ORDER HERE', 'NOW HIRING'], clutter: 'paper' },
  pizza: { name: 'SLICE HOUSE', floor: () => checkerTexture('#f2ede0', '#3f7a4c'), walls: [(it, m) => foodCounter(it, m, 2), kitchenWall], islands: [cafeTable, cafeTable, cafeTable], corner: plant, posters: ['ORDER HERE', 'FRESH DOUGH DAILY'], clutter: 'paper' },
  clothing: { name: 'CLOTHING', floor: () => floorTexture('#b99a74', '#a58761', 0, 600), walls: [clothesRail, mirrorWall, clothesRail], islands: [checkout, roundRacks, mannequins], corner: plant, posters: ['NEW SEASON', 'FITTING ROOMS'], clutter: 'paper' },
  shoes: { name: 'SHOES', floor: () => floorTexture('#8f8a83', '#7c766e', 0, 500), walls: [shoeWall], islands: [checkout, shoeBench, foldTable], corner: plant, posters: ['BUY ONE GET ONE', 'ASK FOR YOUR SIZE'], clutter: 'paper' },
  electronics: { name: 'ELECTRONICS', floor: () => floorTexture('#e6e8ea', '#c3c7cb', 2, 40), walls: [tvWall, phoneWall], islands: [checkout, gadgetTable, gadgetTable], corner: plant, posters: ['PLEASE DO NOT TOUCH', 'REPAIRS AT DESK'], clutter: 'cable' },
  toys: { name: 'TOYS', floor: () => checkerTexture('#e8665a', '#f2cf3a'), walls: [lowShelf, cubbies], islands: [checkout, toyBlocks, ballPit], corner: toyChest, posters: ['TRY ME', 'HAVE FUN'], clutter: 'paper' },
  books: { name: 'BOOKS', floor: () => floorTexture('#7a5c40', '#6a4e35', 0, 600), walls: [bookWall], islands: [checkout, bookTable, beanbags], corner: plant, posters: ['STAFF PICKS', 'QUIET PLEASE'], clutter: 'paper' },
  sports: { name: 'SPORTS', floor: () => floorTexture('#5a7d9a', '#4b6c87', 1, 200), walls: [ballRack, shoeWall], islands: [checkout, treadmills, roundRacks], corner: plant, posters: ['TRAIN HARDER', 'TRY BEFORE YOU BUY'], clutter: 'paper' },
  furniture: { name: 'FURNITURE', floor: () => floorTexture('#c8b89c', '#b4a385', 0, 600), walls: [bedSet], islands: [checkout, sofaSet, sofaSet], corner: plant, posters: ['SHOWROOM', 'DELIVERY AVAILABLE'], clutter: 'paper' },
  market: { name: 'MARKET', floor: () => floorTexture('#d8d6d0', '#b8b5ae', 2, 60), walls: [shelving, fridgePair], islands: [checkout, palletStack, foldTable], corner: barrels, posters: ['FRESH TODAY', 'BAGS 10 CENTS'], clutter: 'tape' },
  restroom: { name: 'TOILETS', floor: () => checkerTexture('#e6e9e7', '#aab6b9'), walls: [toiletStalls, sinkCounter, toiletStalls, urinals], islands: [wetFloor, cleaningCarts, wetFloor], corner: barrels, posters: ['STAFF MUST WASH HANDS', 'OUT OF ORDER'], clutter: 'paper' },
  lockerroom: { name: 'STAFF LOCKERS', floor: () => floorTexture('#7d8a8f', '#68757a', 2, 200), walls: [staffLockers, staffLockers, sinkCounter], islands: [benchIsland, benchIsland, benchIsland], corner: plant, posters: ['NO VALUABLES LEFT OVERNIGHT', 'SHIFT ROTA'], clutter: 'paper' },
  loading: { name: 'LOADING DOCK', floor: () => floorTexture('#8c8a84', '#6f6d68', 1, 900), walls: [rollerDoor, shelving], islands: [forklift, wrappedPallets, palletStack], corner: barrels, posters: ['KEEP DOCK CLEAR', 'FORKLIFTS ONLY'], clutter: 'tape' },
  janitor: { name: 'JANITOR', floor: () => floorTexture('#8e938f', '#767b77', 1, 500), walls: [utilitySink, shelving], islands: [cleaningCarts, wetFloor, cleaningCarts], corner: barrels, posters: ['DO NOT MIX CHEMICALS', 'GLOVES ON'], clutter: 'tape' },
  freezer: { name: 'COLD STORAGE', floor: () => floorTexture('#c9d4d9', '#a9b7be', 1, 300), walls: [freezerRack], islands: [meatRail, meatRail, meatRail], corner: barrels, posters: ['KEEP DOOR SHUT', 'MINUS 18 C'], clutter: 'blood' },
  electrical: { name: 'ELECTRICAL', floor: () => floorTexture('#5d6366', '#4b5154', 1, 300), walls: [breakerPanels], islands: [generator, serverIsland, generator], corner: coolingUnit, posters: ['HIGH VOLTAGE', 'AUTHORISED STAFF ONLY'], clutter: 'cable' },
  security: { name: 'SECURITY', floor: () => floorTexture('#4f5a62', '#46505a', 0, 900), walls: [cctvWall, filingWall, staffLockers], islands: [cubicles, meetingTable, cubicles], corner: plant, posters: ['CAMERA 7 OFFLINE', 'LOG ALL INCIDENTS'], clutter: 'paper' },
  waste: { name: 'WASTE ROOM', floor: () => floorTexture('#6f6b62', '#5a564e', 1, 900), walls: [binRow, compactor], islands: [dumpster, dumpster, dumpster], corner: barrels, posters: ['RECYCLE CARDBOARD', 'KEEP LIDS CLOSED'], clutter: 'trail' },
  workshop: { name: 'MAINTENANCE', floor: () => floorTexture('#76746d', '#5f5d57', 1, 700), walls: [workbench], islands: [toolTable, toolTable, toolTable], corner: gasCylinders, posters: ['WEAR EAR PROTECTION', 'RETURN ALL TOOLS'], clutter: 'cable' },
  backroom: { name: '', walls: [() => {}] },
  breakroom: { name: 'BREAK ROOM', floor: () => checkerTexture('#e7e1d2', '#a9483c'), walls: [vendingWall, kitchenWall, noticeBench], islands: [breakTable, breakTable, breakTable], corner: plant, posters: ['LABEL YOUR FOOD', 'NO SLEEPING HERE'], clutter: 'paper' },
};

function mergeParts(root) {
  root.updateMatrixWorld(true);
  const byMaterial = new Map();
  root.traverse((part) => {
    if (!part.isMesh) return;
    let geometry = part.geometry.clone().applyMatrix4(part.matrixWorld);
    if (geometry.index) geometry = geometry.toNonIndexed();
    if (!geometry.attributes.uv) geometry.setAttribute('uv', new BufferAttribute(new Float32Array(geometry.attributes.position.count * 2), 2));
    if (!byMaterial.has(part.material)) byMaterial.set(part.material, []);
    byMaterial.get(part.material).push(geometry);
    part.geometry.dispose();
  });
  const merged = new Group();
  for (const [material, parts] of byMaterial) {
    const geometry = new BufferGeometry();
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]]) {
      const total = parts.reduce((sum, part) => sum + part.attributes[name].count * size, 0);
      const array = new Float32Array(total);
      let at = 0;
      for (const part of parts) {
        array.set(part.attributes[name].array, at);
        at += part.attributes[name].count * size;
      }
      geometry.setAttribute(name, new BufferAttribute(array, size));
    }
    geometry.computeBoundingSphere();
    for (const part of parts) part.dispose();
    merged.add(new Mesh(geometry, material));
  }
  return merged;
}

export class LabDecor {
  constructor(lab, { cell, rooms, lobby, corridorRows, corridorColumns, corridorRuns, wallHeight, roomHeight, court, hazard, map }) {
    this.map = map;
    this.lab = lab;
    this.cell = cell;
    this.wallHeight = wallHeight;
    this.roomHeight = roomHeight;
    this.court = court;
    this.hazard = hazard;
    this.materials = makeMaterials();
    this.parts = new Group();
    this.flat = new Group();
    this.world = lab.world;
    this.blinkTimer = 0;
    this.labels = new Map();
    if (map.layout === 'backdoors') this.materials.staff = staffMaterials();
    if (court) {
      this.materials.mall = mallMaterials();
      this.bulkhead = new MeshLambertMaterial({ color: map.wall });
      this.roomCeiling = new MeshLambertMaterial({ color: 0xe9e6de });
    }
    rooms.forEach((room, index) => this.furnish(room, THEMES[map.rooms[index % map.rooms.length]], room.name));
    this.furnish(lobby, { name: 'SAFE ROOM', walls: [lockers, lobbyBench], corner: plant, lobby: true });
    this.corridors(corridorRows, corridorColumns, corridorRuns);
    if (court) buildCourt(this, court);
    lab.group.add(mergeParts(this.parts));
    lab.group.add(this.flat);
  }

  item(x, z, yaw) {
    return new Item(this, x, z, yaw);
  }

  sign(text, x, y, z, yaw, width = 2.4, background = '#22343c') {
    const key = `${text}|${width}|${background}`;
    if (!this.labels.has(key)) this.labels.set(key, new MeshLambertMaterial({ map: labelTexture(text, 54, Math.round(width * 260), 110, background) }));
    this.flatPart(new PlaneGeometry(width, 0.42), this.labels.get(key), x, y, z, yaw);
  }

  flatPart(geometry, material, x, y, z, yaw, tilt = 0, spin = 0) {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.set(tilt, yaw, spin);
    this.parts.add(mesh);
    return mesh;
  }

  furnish({ top, bottom, left, right }, theme, label = theme.name) {
    const lab = this.lab;
    const m = this.materials;
    const half = this.cell / 2;
    const middle = lab.center((top + bottom) / 2, (left + right) / 2);
    if (theme.floor) {
      const texture = theme.floor();
      const width = (right - left - 1) * this.cell;
      const depth = (bottom - top - 1) * this.cell;
      texture.repeat.set(width / 4, depth / 4);
      const floor = new Mesh(new PlaneGeometry(width, depth), new MeshLambertMaterial({ map: texture }));
      floor.rotation.x = -Math.PI / 2;
      floor.position.copy(middle).setY(0.006);
      this.flat.add(floor);
    }
    const slots = [];
    for (let column = left + 2; column <= right - 2; column++) {
      slots.push({ row: top + 1, column, door: [top, column], inward: new Vector3(0, 0, 1) });
      slots.push({ row: bottom - 1, column, door: [bottom, column], inward: new Vector3(0, 0, -1) });
    }
    for (let row = top + 2; row <= bottom - 2; row++) {
      slots.push({ row, column: left + 1, door: [row, left], inward: new Vector3(1, 0, 0) });
      slots.push({ row, column: right - 1, door: [row, right], inward: new Vector3(-1, 0, 0) });
    }
    let used = 0;
    for (const slot of slots) {
      if (lab.kind(...slot.door) !== '#') continue;
      if (theme.lobby && slot.row === bottom - 1 && slot.column === Math.floor((left + right) / 2)) continue;
      const center = lab.center(slot.row, slot.column);
      const wall = center.clone().addScaledVector(slot.inward, -(half - WALL_GAP));
      const yaw = Math.atan2(-slot.inward.x, -slot.inward.z);
      const build = theme.walls[used % theme.walls.length];
      const face = wall.clone().addScaledVector(slot.inward, 0.012);
      const facing = Math.atan2(slot.inward.x, slot.inward.z);
      if (theme.posters && used < theme.posters.length) this.sign(theme.posters[used], face.x, 3.05, face.z, facing, 2.2, '#6a2a24');
      if (theme.posters && used === theme.posters.length) {
        this.flatPart(new PlaneGeometry(0.5, 0.5), m.clock, face.x, 3.05, face.z, facing);
      }
      used += 1;
      build(this.item(wall.x, wall.z, yaw), m);
    }
    if (theme.islands) {
      [[top + 2, left + 2, 0], [top + 3, left + 4, Math.PI / 2], [top + 2, left + 4, 0]].forEach(([row, column, yaw], index) => {
        if (lab.kind(row, column) !== '.') return;
        lab.grid[row][column] = 'F';
        const spot = lab.center(row, column);
        theme.islands[index](this.item(spot.x, spot.z, yaw), m, this.hazard);
      });
      if (!this.court) this.ceiling(middle, (right - left - 1) * this.cell);
      this.clutter({ top, bottom, left, right }, theme.clutter);
      const pillar = lab.center(Math.floor((top + bottom) / 2), Math.floor((left + right) / 2));
      if (lab.kind(Math.floor((top + bottom) / 2), Math.floor((left + right) / 2)) === '#') this.pillar(pillar, label);
    }
    if (this.roomHeight < this.wallHeight) {
      const width = (right - left - 1) * this.cell;
      const depth = (bottom - top - 1) * this.cell;
      const lid = new Mesh(new PlaneGeometry(width, depth), this.roomCeiling);
      lid.rotation.x = Math.PI / 2;
      lid.position.copy(middle).setY(this.roomHeight);
      this.flat.add(lid);
      this.world.add(new BoxCollider(middle.clone().setY(this.roomHeight + 0.15), new Vector3(width, 0.3, depth), undefined, 'metal'));
    }
    for (const [row, column, dx, dz] of theme.corner ? [[top + 1, left + 1, -1, -1], [bottom - 1, right - 1, 1, 1]] : []) {
      const spot = lab.center(row, column).add(new Vector3(dx * 1.1, 0, dz * 1.1));
      theme.corner(this.item(spot.x, spot.z, 0), m);
    }
    this.doors({ top, bottom, left, right }, label);
  }

  doors({ top, bottom, left, right }, name) {
    const lab = this.lab;
    const m = this.materials;
    const half = this.cell / 2;
    const openings = [];
    for (let column = left; column <= right; column++) {
      openings.push([top, column, new Vector3(0, 0, -1)]);
      openings.push([bottom, column, new Vector3(0, 0, 1)]);
    }
    for (let row = top + 1; row < bottom; row++) {
      openings.push([row, left, new Vector3(-1, 0, 0)]);
      openings.push([row, right, new Vector3(1, 0, 0)]);
    }
    for (const [row, column, outward] of openings) {
      const kind = lab.kind(row, column);
      if (kind === '#') continue;
      const center = lab.center(row, column);
      if (this.map.plainDoorways && kind !== 'D') continue;
      if (this.court && kind !== 'D') {
        const it = this.item(center.x, center.z, 0);
        const tall = this.wallHeight - this.roomHeight;
        it.box(this.bulkhead, 0, this.roomHeight + tall / 2, 0, this.cell, tall, this.cell);
        it.solid(0, this.roomHeight + tall / 2, 0, this.cell, tall, this.cell);
        continue;
      }
      const post = (half * 2 - DOOR_OPENING) / 2;
      const it = this.item(center.x, center.z, Math.atan2(outward.x, outward.z));
      for (const side of [-1, 1]) {
        it.box(m.white, side * (DOOR_OPENING / 2 + post / 2), this.wallHeight / 2, 0, post, this.wallHeight, this.cell);
        it.solid(side * (DOOR_OPENING / 2 + post / 2), this.wallHeight / 2, 0, post, this.wallHeight, this.cell);
      }
      const lintel = this.wallHeight - DOOR_HEIGHT;
      it.box(m.white, 0, DOOR_HEIGHT + lintel / 2, 0, DOOR_OPENING, lintel, this.cell);
      it.solid(0, DOOR_HEIGHT + lintel / 2, 0, DOOR_OPENING, lintel, this.cell);
      for (const side of [-1, 1]) it.box(m.darkSteel, side * (DOOR_OPENING / 2 - 0.04), DOOR_HEIGHT / 2, -half + 0.08, 0.08, DOOR_HEIGHT, 0.12);
      it.box(m.darkSteel, 0, DOOR_HEIGHT - 0.04, -half + 0.08, DOOR_OPENING, 0.08, 0.12);
      it.box(m.steel, -DOOR_OPENING / 2 + 0.05, DOOR_HEIGHT / 2 - 0.05, -half + 0.75, 0.05, DOOR_HEIGHT - 0.12, 1.2);
      it.box(m.glass, -DOOR_OPENING / 2 + 0.05, 1.65, -half + 0.75, 0.06, 0.5, 0.4);
      it.box(m.handle, -DOOR_OPENING / 2 + 0.11, 1.05, -half + 1.2, 0.06, 0.04, 0.16);
      const outside = center.clone().addScaledVector(outward, half + 0.012);
      const inside = center.clone().addScaledVector(outward, -half - 0.012);
      this.sign(name, outside.x, DOOR_HEIGHT + 0.42, outside.z, Math.atan2(outward.x, outward.z), 2.4, kind === 'D' ? '#1d3b24' : '#22343c');
      this.flatPart(new PlaneGeometry(0.7, 0.26), m.exit, inside.x, DOOR_HEIGHT + 0.3, inside.z, Math.atan2(-outward.x, -outward.z));
    }
  }

  corridors(rows, columns, runs) {
    const lab = this.lab;
    const m = this.materials;
    const half = this.cell / 2;
    const lines = new MeshLambertMaterial({ color: 0xd9b22c });
    const rowRuns = runs ? runs.filter((run) => run.row !== undefined) : rows.map((row) => ({ row, from: columns[0], to: columns[columns.length - 1], ends: 0 }));
    const columnRuns = runs ? runs.filter((run) => run.column !== undefined) : columns.map((column) => ({ column, from: rows[0], to: rows[rows.length - 1], ends: 0 }));
    for (const { row, from, to, ends } of this.map.pipes === false ? [] : rowRuns) {
      const start = lab.center(row, from);
      const end = lab.center(row, to);
      const length = end.x - start.x + ends * this.cell;
      const it = this.item((start.x + end.x) / 2, start.z, 0);
      const center = start;
      it.tube(m.steel, 0, 3.6, half - 0.35, 0.09, length).rotation.z = Math.PI / 2;
      it.tube(m.red, 0, 3.78, half - 0.6, 0.05, length).rotation.z = Math.PI / 2;
      for (let x = -length / 2; x <= length / 2; x += this.cell) it.box(m.darkSteel, x, 3.82, half - 0.45, 0.04, 0.36, 0.5);
      for (const side of [-1, 1]) this.flatStrip(lines, (start.x + end.x) / 2, center.z + side * 1.55, length, 0.06, 0);
    }
    for (const { column, from, to, ends } of this.map.pipes === false ? [] : columnRuns) {
      const start = lab.center(from, column);
      const end = lab.center(to, column);
      const length = end.z - start.z + ends * this.cell;
      const it = this.item(start.x, (start.z + end.z) / 2, 0);
      const center = start;
      it.tube(m.steel, half - 0.35, 3.6, 0, 0.09, length).rotation.x = Math.PI / 2;
      it.tube(m.red, half - 0.6, 3.78, 0, 0.05, length).rotation.x = Math.PI / 2;
      for (let z = -length / 2; z <= length / 2; z += this.cell) it.box(m.darkSteel, half - 0.45, 3.82, z, 0.5, 0.36, 0.04);
      for (const side of [-1, 1]) this.flatStrip(lines, center.x + side * 1.55, (start.z + end.z) / 2, 0.06, length, 0);
    }
    let junction = 0;
    for (const row of rows) {
      for (const column of columns) {
        const spot = lab.center(row, column);
        const text = this.map.sectors[junction % this.map.sectors.length];
        junction += 1;
        if (junction % 2) continue;
        for (const yaw of [0, Math.PI]) this.sign(text, spot.x, 3.2, spot.z + (yaw ? -0.02 : 0.02), yaw, 1.8, '#3a3f2a');
        const it = this.item(spot.x, spot.z, 0);
        for (const x of [-0.8, 0.8]) it.box(m.darkSteel, x, (3.3 + this.wallHeight) / 2, 0, 0.02, this.wallHeight - 3.3, 0.02);
      }
    }
    let count = 0;
    const visit = (row, column) => {
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        if (lab.kind(row + dr, column + dc) !== '#') continue;
        count += 1;
        if (count % 5) continue;
        const center = lab.center(row, column);
        const toWall = new Vector3(dc, 0, dr);
        const wall = center.clone().addScaledVector(toWall, half - 0.02);
        const yaw = Math.atan2(toWall.x, toWall.z);
        const kind = Math.floor(count / 5) % 3;
        if (kind === 0) this.extinguisher(wall, yaw);
        else if (kind === 1) this.sign(this.map.posters[Math.floor(count / 15) % this.map.posters.length], wall.x - toWall.x * 0.01, 1.7, wall.z - toWall.z * 0.01, yaw + Math.PI, 1.6, '#8a2a20');
        else this.vent(wall, yaw);
      }
    };
    for (const row of rows) for (let column = 1; column < this.map.columns - 1; column++) if (lab.kind(row, column) === '.') visit(row, column);
    for (const column of columns) for (let row = 1; row < this.map.rows - 1; row++) if (lab.kind(row, column) === '.' && !rows.includes(row)) visit(row, column);
  }

  ceiling(middle, width) {
    const m = this.materials;
    const it = this.item(middle.x, middle.z, 0);
    it.box(m.duct, 0, 3.55, 0, width, 0.5, 0.9);
    for (let x = -width / 2 + 2; x < width / 2; x += 4) {
      it.box(m.darkSteel, x, 3.85, 0, 0.04, 0.3, 1.0);
      it.box(m.darkSteel, x + 1, 3.29, 0, 0.6, 0.02, 0.5);
      for (let i = 0; i < 4; i++) it.box(m.black, x + 1, 3.28, -0.18 + i * 0.12, 0.54, 0.01, 0.03);
    }
  }

  pillar(center, name) {
    const half = this.cell / 2;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const face = center.clone().add(new Vector3(dx * (half + 0.012), 0, dz * (half + 0.012)));
      const yaw = Math.atan2(dx, dz);
      this.sign(name, face.x, 2.4, face.z, yaw, 2.6);
      this.flatPart(new PlaneGeometry(this.cell, 0.3), this.hazard, face.x, 0.15, face.z, yaw);
    }
  }

  clutter({ top, bottom, left, right }, kind) {
    const lab = this.lab;
    const spills = this.materials.spills;
    const decal = (material, x, z, width, depth, angle, shape) => {
      const geometry = shape === 'round' ? new CircleGeometry(width / 2, 18).scale(1, depth / width, 1) : new PlaneGeometry(width, depth);
      this.flatPart(geometry, material, x, 0.01 + random() * 0.002, z, 0, -Math.PI / 2, angle);
    };
    const open = [];
    for (let row = top + 1; row < bottom; row++) for (let column = left + 1; column < right; column++) if (lab.kind(row, column) === '.') open.push(lab.center(row, column));
    const spot = () => open[Math.floor(random() * open.length)].clone().add(new Vector3((random() - 0.5) * 3, 0, (random() - 0.5) * 3));
    if (kind === 'trail') {
      const start = lab.center(top + 2, left + 2);
      const end = lab.center(Math.floor((top + bottom) / 2), left);
      for (let i = 0; i < 14; i++) {
        const t = i / 13;
        decal(spills.blood, start.x + (end.x - start.x) * t + Math.sin(i) * 0.3, start.z - 1.8 + (end.z - start.z + 1.8) * t, 0.35 + random() * 0.3, 0.6, random(), 'round');
      }
      return;
    }
    for (let i = 0; i < 7; i++) {
      const at = spot();
      if (kind === 'paper') decal(spills.paper, at.x, at.z, 0.21, 0.29, random() * 3, 'flat');
      else if (kind === 'cable') decal(spills.cable, at.x, at.z, 3 + random() * 3, 0.04, Math.floor(random() * 2) * Math.PI / 2, 'flat');
      else if (kind === 'tape') decal(spills.tape, at.x, at.z, 3.2, 0.08, Math.floor(random() * 2) * Math.PI / 2, 'flat');
      else if (kind === 'paint') decal(this.materials.crayons[i], at.x, at.z, 0.3 + random() * 0.4, 0.25 + random() * 0.3, random() * 3, 'round');
      else decal(spills[kind], at.x, at.z, 0.5 + random() * 0.9, 0.4 + random() * 0.6, random() * 3, 'round');
    }
  }

  flatStrip(material, x, z, width, depth) {
    this.flatPart(new PlaneGeometry(width, depth), material, x, 0.008, z, 0, -Math.PI / 2);
  }

  extinguisher(wall, yaw) {
    const m = this.materials;
    const it = this.item(wall.x, wall.z, yaw);
    it.tube(m.red, 0, 0.75, -0.12, 0.09, 0.5);
    it.tube(m.black, 0, 1.04, -0.12, 0.03, 0.08);
    it.box(m.black, 0.06, 1.0, -0.2, 0.12, 0.02, 0.02);
    it.box(m.darkSteel, 0, 0.75, -0.02, 0.24, 0.1, 0.04);
    this.sign('FIRE', wall.x + Math.sin(yaw) * -0.01, 1.35, wall.z + Math.cos(yaw) * -0.01, yaw + Math.PI, 0.5, '#b3261e');
  }

  vent(wall, yaw) {
    const m = this.materials;
    const it = this.item(wall.x, wall.z, yaw);
    it.box(m.darkSteel, 0, 0.45, -0.02, 0.8, 0.5, 0.04);
    for (let i = 0; i < 6; i++) it.box(m.black, 0, 0.27 + i * 0.07, -0.045, 0.72, 0.025, 0.01);
  }

  setLights(on) {
    this.materials.lamp.color.setHex(on ? LAMP_GLOW : LAMP_OFF);
    if (!this.court) return;
    for (const material of [this.roomCeiling, this.bulkhead, this.materials.mall.plaster]) material.emissive.setHex(on ? UNDERSIDE_GLOW : 0);
  }

  update(dt) {
    this.blinkTimer -= dt;
    if (this.blinkTimer > 0) return;
    this.blinkTimer = BLINK_TIME;
    const [green, amber, blue] = this.materials.leds;
    green.color.setHex(random() > 0.3 ? 0x3cff6a : 0x0f4a1e);
    amber.color.setHex(random() > 0.5 ? 0xffb02e : 0x4a3008);
    blue.color.setHex(random() > 0.2 ? 0x46a8ff : 0x10304a);
  }
}
