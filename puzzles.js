import {
  Group, Mesh, BoxGeometry, CylinderGeometry, SphereGeometry, TorusGeometry, CircleGeometry, PlaneGeometry,
  MeshLambertMaterial, MeshBasicMaterial, CanvasTexture, SRGBColorSpace, Vector3, Quaternion, Sprite, SpriteMaterial,
} from 'three';
import { BoxCollider } from './physics.js';
import { labelTexture } from './craft.js';

const GRAB_REACH = 0.2;
const WHEEL_REACH = 0.3;
const SLOT_REACH = 0.24;
const USE_REACH = 2.6;
const VALVE_ZONE = 0.16;
const VALVE_HOLD = 0.6;
const DESK_TURN = 2.2;
const WHEEL_SPACING = 0.52;
const PIPE_CELLS = 4;
const TILE = 0.3;
const BOARD_HEIGHT = 1.35;
const FUSE_COUNT = 3;
const LEVER_UP = 0.35;
const LEVER_DOWN = 2.5;
const DOOR_SPEED = 1.1;
const START_DELAY = 1.5;
const BOARD_TIME = 1;
const RIDE_TIME = 3;
const WIN_SHOW = 5;
const CAB_HALF = 1.15;
const DOOR_GAP = 0.75;
const CELL_SLACK = 0.9;
const SOLO_TASKS = ['valves', 'pipes', 'fuses'];
const TEAM_TASKS = ['valves', 'valves', 'pipes', 'pipes', 'fuses', 'fuses'];
const GATE_WIDTH = 3.0;
const GATE_HEIGHT = 2.6;
const GATE_SPEED = 0.8;
const GATE_BARS = 9;
const WORK_SPOT = 1.1;
const BOT_VALVE_TURN = 2.4;
const FADE_NEAR = 3;
const FADE_BAND = 2;
const LABEL_SCALE = 0.12;
const LABEL_SMALLEST = 0.4;
const TASK_LABEL_HEIGHT = 2.4;
const FUSE_LABEL_HEIGHT = 0.7;
const ELEVATOR_LABEL_HEIGHT = 2.2;

const lambert = (color, extra) => new MeshLambertMaterial({ color, ...extra });

function part(parent, geometry, material, x, y, z) {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function shuffled(list) {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function wrapAngle(angle) {
  return Math.atan2(Math.sin(angle), Math.cos(angle));
}

function dialTexture(target) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  context.fillStyle = '#f1efe6';
  context.beginPath();
  context.arc(64, 64, 62, 0, Math.PI * 2);
  context.fill();
  const toCanvas = (share) => -Math.PI / 2 - (0.5 - share) * 4.2;
  context.lineWidth = 16;
  context.strokeStyle = '#2f9a48';
  context.beginPath();
  context.arc(64, 64, 46, toCanvas(target - VALVE_ZONE / 2), toCanvas(target + VALVE_ZONE / 2));
  context.stroke();
  context.lineWidth = 3;
  context.strokeStyle = '#2a2a2a';
  for (let i = 0; i <= 10; i++) {
    const angle = toCanvas(i / 10);
    context.beginPath();
    context.moveTo(64 + Math.cos(angle) * 54, 64 + Math.sin(angle) * 54);
    context.lineTo(64 + Math.cos(angle) * 60, 64 + Math.sin(angle) * 60);
    context.stroke();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function hazardTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 32;
  const context = canvas.getContext('2d');
  context.fillStyle = '#e8b81e';
  context.fillRect(0, 0, 256, 32);
  context.fillStyle = '#161616';
  for (let x = -32; x < 256; x += 32) {
    context.beginPath();
    context.moveTo(x, 32);
    context.lineTo(x + 16, 32);
    context.lineTo(x + 32, 0);
    context.lineTo(x + 16, 0);
    context.fill();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function screenTexture(lines, color) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const context = canvas.getContext('2d');
  context.fillStyle = '#0b1210';
  context.fillRect(0, 0, 256, 160);
  context.fillStyle = color;
  context.font = 'bold 34px monospace';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  lines.forEach((line, index) => context.fillText(line, 128, 80 + (index - (lines.length - 1) / 2) * 44));
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

class Waypoint {
  constructor(parent, name, color) {
    this.name = name;
    this.color = color;
    this.canvas = document.createElement('canvas');
    this.canvas.width = 256;
    this.canvas.height = 128;
    this.texture = new CanvasTexture(this.canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.sprite = new Sprite(new SpriteMaterial({ map: this.texture, transparent: true, depthTest: false, depthWrite: false, fog: false }));
    this.sprite.renderOrder = 945;
    this.sprite.visible = false;
    this.sprite.raycast = () => {};
    this.meters = -1;
    parent.add(this.sprite);
  }

  draw(meters) {
    this.meters = meters;
    const context = this.canvas.getContext('2d');
    context.clearRect(0, 0, 256, 128);
    context.fillStyle = this.color;
    context.strokeStyle = '#06181c';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(128, 6);
    context.lineTo(146, 26);
    context.lineTo(128, 46);
    context.lineTo(110, 26);
    context.closePath();
    context.fill();
    context.stroke();
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.lineJoin = 'round';
    context.font = 'bold 34px Georgia, serif';
    context.strokeText(this.name, 128, 72);
    context.fillText(this.name, 128, 72);
    context.font = 'bold 26px Georgia, serif';
    context.strokeText(`${meters} m`, 128, 106);
    context.fillText(`${meters} m`, 128, 106);
    this.texture.needsUpdate = true;
  }

  show(point, head, wanted) {
    const distance = head.distanceTo(point);
    const opacity = wanted ? Math.min(1, Math.max(0, (distance - FADE_NEAR) / FADE_BAND)) : 0;
    this.sprite.visible = opacity > 0.01;
    if (!this.sprite.visible) return;
    const meters = Math.round(distance);
    if (meters !== this.meters) this.draw(meters);
    this.sprite.material.opacity = opacity;
    this.sprite.position.copy(point);
    const size = Math.max(LABEL_SMALLEST, distance * LABEL_SCALE);
    this.sprite.scale.set(size * 2, size, 1);
  }

  dispose() {
    this.sprite.parent.remove(this.sprite);
    this.sprite.material.dispose();
    this.texture.dispose();
  }
}

function nearRay(head, forward, point, radius) {
  const offset = point.clone().sub(head);
  const along = offset.dot(forward);
  if (along < 0 || along > USE_REACH) return Infinity;
  const aside = offset.addScaledVector(forward, -along).length();
  return aside > radius ? Infinity : along;
}

export class Puzzles {
  constructor(lab) {
    this.lab = lab;
    this.sound = lab.sound;
    this.world = lab.world;
    this.active = false;
    this.events = {};
    this.root = new Group();
    lab.group.add(this.root);
    this.labels = new Group();
    lab.group.add(this.labels);
    this.materials = {
      steel: lambert(0x9aa3a6),
      dark: lambert(0x2c3134),
      pipe: lambert(0x6f7a7e),
      red: lambert(0xb3261e),
      yellow: lambert(0xd8a722),
      plate: lambert(0x4a5256),
      glass: new MeshLambertMaterial({ color: 0xf0b040, transparent: true, opacity: 0.75 }),
      cap: lambert(0xc9ccc6),
      knob: lambert(0xc8281e),
      wall: lambert(0xb9c0c2),
      floor: lambert(0x5e6466),
      off: new MeshBasicMaterial({ color: 0x5a1010 }),
      on: new MeshBasicMaterial({ color: 0x38e060 }),
      needle: new MeshBasicMaterial({ color: 0xc0201a }),
    };
    this.buildElevator();
    this.buildGates();
    this.elevatorLabel = new Waypoint(this.labels, 'ELEVATOR', '#5cf07c');
    this.overlayText = new Mesh(new PlaneGeometry(0.5, 0.16), new MeshBasicMaterial({ map: labelTexture(' ', 60, 640, 200), transparent: true, depthTest: false }));
    this.overlayText.position.set(0, 0.02, -0.55);
    this.overlayText.renderOrder = 1005;
    this.overlayText.visible = false;
    lab.overlay.add(this.overlayText);
    this.held = [null, null];
    this.squeezed = [false, false];
    this.pressedTile = [false, false];
    this.tasks = [];
    this.loose = [];
  }

  buildElevator() {
    const lab = this.lab;
    const { top, bottom, left, right } = lab.lobbyRect;
    const middle = lab.center((top + bottom) / 2, (left + right) / 2);
    const toDoor = lab.center(top, Math.floor((left + right) / 2)).sub(middle).setY(0).normalize();
    const yaw = Math.atan2(toDoor.x, toDoor.z);
    const m = this.materials;
    const cab = new Group();
    cab.position.copy(middle);
    cab.rotation.y = yaw;
    cab.visible = false;
    lab.group.add(cab);
    this.cab = cab;
    this.cabTurn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw);
    this.facing = Math.atan2(-toDoor.x, -toDoor.z);
    const height = 2.85;
    const walls = [
      [0, height / 2, -CAB_HALF, 2 * CAB_HALF + 0.1, height, 0.1],
      [-CAB_HALF, height / 2, 0, 0.1, height, 2 * CAB_HALF],
      [CAB_HALF, height / 2, 0, 0.1, height, 2 * CAB_HALF],
      [0, height + 0.05, 0, 2 * CAB_HALF + 0.1, 0.1, 2 * CAB_HALF + 0.1],
      [-(DOOR_GAP + CAB_HALF) / 2 - 0.02, height / 2, CAB_HALF, CAB_HALF - DOOR_GAP + 0.06, height, 0.12],
      [(DOOR_GAP + CAB_HALF) / 2 + 0.02, height / 2, CAB_HALF, CAB_HALF - DOOR_GAP + 0.06, height, 0.12],
      [0, 2.55, CAB_HALF, 2 * DOOR_GAP, 0.6, 0.12],
    ];
    this.cabColliders = walls.map(([x, y, z, w, h, d]) => {
      part(cab, new BoxGeometry(w, h, d), m.wall, x, y, z);
      return new BoxCollider(this.toWorld(new Vector3(x, y, z)), new Vector3(w, h, d), this.cabTurn, 'metal');
    });
    part(cab, new BoxGeometry(2 * CAB_HALF - 0.1, 0.04, 2 * CAB_HALF - 0.1), m.floor, 0, 0.02, 0);
    const rail = part(cab, new CylinderGeometry(0.025, 0.025, 1.9, 10), m.steel, 0, 0.95, -CAB_HALF + 0.12);
    rail.rotation.z = Math.PI / 2;
    for (const x of [-0.9, 0.9]) part(cab, new BoxGeometry(0.03, 0.03, 0.1), m.steel, x, 0.95, -CAB_HALF + 0.08);
    part(cab, new PlaneGeometry(2.2, 0.08), m.dark, 0, 2.3, CAB_HALF - 0.065).rotation.y = Math.PI;
    this.screenMaterial = new MeshBasicMaterial({ map: screenTexture(['TASKS', '0 / 3'], '#ff5040') });
    const screen = part(cab, new PlaneGeometry(0.34, 0.21), this.screenMaterial, CAB_HALF - 0.06, 1.55, 0.6);
    screen.rotation.y = -Math.PI / 2;
    part(cab, new BoxGeometry(0.02, 0.6, 0.3), m.steel, CAB_HALF - 0.055, 1.35, 0.6);
    this.callLight = part(cab, new SphereGeometry(0.035, 10, 8), m.off, CAB_HALF - 0.07, 1.15, 0.6);
    part(cab, new PlaneGeometry(1.4, 0.3), new MeshBasicMaterial({ map: labelTexture('ELEVATOR', 70, 700, 150, '#1d2a30') }), 0, 3.0, CAB_HALF + 0.07);
    this.outsideLight = part(cab, new SphereGeometry(0.06, 10, 8), m.off, 0, 2.7, CAB_HALF + 0.08);
    this.doors = [-1, 1].map((side) => {
      const door = part(cab, new BoxGeometry(DOOR_GAP + 0.02, 2.3, 0.05), m.steel, side * DOOR_GAP / 2, 1.15, CAB_HALF - 0.02);
      part(door, new BoxGeometry(0.02, 2.2, 0.06), m.dark, -side * (DOOR_GAP / 2 - 0.01), 0, 0);
      door.side = side;
      return door;
    });
    this.doorCollider = new BoxCollider(this.toWorld(new Vector3(0, 1.15, CAB_HALF - 0.02)), new Vector3(2 * DOOR_GAP, 2.3, 0.1), this.cabTurn, 'metal');
    this.spawn = this.toWorld(new Vector3(0, 0, -0.3));
  }

  buildGates() {
    const lab = this.lab;
    const { top, bottom, left, right } = lab.lobbyRect;
    const walls = [];
    for (let column = left + 1; column < right; column++) walls.push([top, column, 0], [bottom, column, 0]);
    for (let row = top + 1; row < bottom; row++) walls.push([row, left, Math.PI / 2], [row, right, Math.PI / 2]);
    const m = this.materials;
    const hazard = new MeshLambertMaterial({ map: hazardTexture() });
    this.gates = walls.filter(([row, column]) => lab.kind(row, column) !== '#').map(([row, column, yaw]) => {
      const group = new Group();
      group.position.copy(lab.center(row, column));
      group.rotation.y = yaw;
      group.visible = false;
      lab.group.add(group);
      const slab = new Group();
      group.add(slab);
      for (let i = 0; i < GATE_BARS; i++) {
        const x = -GATE_WIDTH / 2 + 0.1 + (i * (GATE_WIDTH - 0.2)) / (GATE_BARS - 1);
        part(slab, new BoxGeometry(0.07, GATE_HEIGHT - 0.1, 0.07), m.steel, x, GATE_HEIGHT / 2, 0);
      }
      for (const y of [0.5, 1.4, 2.3]) part(slab, new BoxGeometry(GATE_WIDTH, 0.1, 0.1), m.dark, 0, y, 0);
      part(slab, new BoxGeometry(GATE_WIDTH, 0.3, 0.12), hazard, 0, 0.15, 0);
      const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw);
      const collider = new BoxCollider(group.position.clone().setY(GATE_HEIGHT / 2), new Vector3(GATE_WIDTH, GATE_HEIGHT, 0.2), turn, 'metal');
      return { group, slab, collider, locked: false };
    });
  }

  lockGates(locked) {
    for (const gate of this.gates) {
      gate.group.visible = this.team;
      const shut = locked && this.team;
      if (shut && !gate.locked) this.world.add(gate.collider);
      if (!shut && gate.locked) this.world.remove(gate.collider);
      gate.locked = shut;
      if (shut) gate.slab.position.y = 0;
    }
  }

  toWorld(local) {
    return local.clone().applyQuaternion(this.cabTurn).add(this.cab.position);
  }

  insideCab(feet) {
    const local = feet.clone().sub(this.cab.position).applyQuaternion(this.cabTurn.clone().invert());
    return Math.abs(local.x) < CAB_HALF - 0.15 && local.z > -CAB_HALF && local.z < CAB_HALF - 0.2;
  }

  start(team) {
    this.team = team;
    this.active = true;
    this.cab.visible = true;
    this.root.visible = true;
    this.labels.visible = true;
    for (const collider of this.cabColliders) this.world.add(collider);
    this.setDoors(false, true);
    this.restart();
  }

  restart() {
    this.clearTasks();
    this.buildTasks();
    this.clock = 0;
    this.runTime = 0;
    this.stage = this.team ? 'playing' : 'waiting';
    this.stageTime = 0;
    this.overlayText.visible = false;
    this.setDoors(this.team, true);
    this.lockGates(true);
    this.pickSpawn();
    this.showProgress();
  }

  pickSpawn() {
    if (!this.team) {
      this.spawn = this.toWorld(new Vector3(0, 0, -0.3));
      this.spawnFacing = this.facing;
      return;
    }
    const room = shuffled(this.lab.rooms.filter((entry) => this.interiorCells(entry).length))[0];
    const cell = shuffled(this.interiorCells(room))[0];
    this.startRoom = room;
    this.spawn = this.lab.center(cell.row, cell.column);
    const middle = this.lab.center((room.top + room.bottom) / 2, (room.left + room.right) / 2);
    this.spawnFacing = Math.atan2(-(middle.x - this.spawn.x), -(middle.z - this.spawn.z));
  }

  teamSpot(index) {
    const cells = this.interiorCells(this.startRoom);
    const cell = cells[index % cells.length];
    return this.lab.center(cell.row, cell.column).add(new Vector3(0.8 * (index % 2 ? 1 : -1), 0, 0.8));
  }

  stop() {
    if (!this.active) return;
    this.active = false;
    this.cab.visible = false;
    this.root.visible = false;
    this.labels.visible = false;
    this.overlayText.visible = false;
    for (const collider of this.cabColliders) this.world.remove(collider);
    if (this.doorsClosed) this.world.remove(this.doorCollider);
    this.doorsClosed = false;
    this.lockGates(false);
    for (const gate of this.gates) gate.group.visible = false;
    this.clearTasks();
  }

  setDoors(open, instant = false) {
    this.doorsOpen = open;
    if (instant) for (const door of this.doors) door.position.x = door.side * (DOOR_GAP / 2 + (open ? DOOR_GAP : 0));
    const closed = !open;
    if (closed && !this.doorsClosed) this.world.add(this.doorCollider);
    if (!closed && this.doorsClosed) this.world.remove(this.doorCollider);
    this.doorsClosed = closed;
  }

  clearTasks() {
    for (const task of this.tasks) {
      this.root.remove(task.group);
      if (task.solid) this.world.remove(task.solid);
      task.label.dispose();
      this.lab.grid[task.cell.row][task.cell.column] = '.';
    }
    for (const fuse of this.loose) {
      this.root.remove(fuse.group);
      fuse.label.dispose();
    }
    this.tasks = [];
    this.loose = [];
    this.held = [null, null];
  }

  interiorCells(room) {
    const cells = [];
    for (let row = room.top + 2; row <= room.bottom - 2; row++) {
      for (let column = room.left + 2; column <= room.right - 2; column++) {
        if (this.lab.kind(row, column) === '.') cells.push({ row, column });
      }
    }
    return cells;
  }

  taskSpots(count) {
    const rooms = shuffled(this.lab.rooms.filter((room) => this.interiorCells(room).length));
    const spots = [];
    const taken = new Set();
    for (let pass = 0; spots.length < count && pass < 4; pass++) {
      for (const room of rooms) {
        if (spots.length === count) break;
        const cell = shuffled(this.interiorCells(room)).find(({ row, column }) => ![...taken].some((key) => {
          const [r, c] = key.split(',').map(Number);
          return Math.abs(r - row) + Math.abs(c - column) < 2;
        }));
        if (!cell) continue;
        taken.add(`${cell.row},${cell.column}`);
        spots.push({ room, cell });
      }
    }
    return spots;
  }

  buildTasks() {
    const builders = { valves: () => this.buildValves(), pipes: () => this.buildPipes(), fuses: () => this.buildFuseBox() };
    const kinds = shuffled(this.team ? TEAM_TASKS : SOLO_TASKS);
    this.taskSpots(kinds.length).forEach(({ room, cell }, index) => {
      const task = builders[kinds[index]]();
      task.cell = cell;
      task.room = room;
      task.worker = null;
      const spot = this.lab.center(cell.row, cell.column);
      const middle = this.lab.center((room.top + room.bottom) / 2, (room.left + room.right) / 2);
      const toward = middle.sub(spot);
      const yaw = toward.lengthSq() > 0.01 ? Math.round(Math.atan2(toward.x, toward.z) / (Math.PI / 2)) * (Math.PI / 2) : 0;
      task.group.position.copy(spot);
      task.group.rotation.y = yaw;
      this.root.add(task.group);
      task.group.updateMatrixWorld(true);
      const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), yaw);
      task.solid = new BoxCollider(spot.clone().add(task.footprint.center.clone().applyQuaternion(turn)), task.footprint.size, turn, 'metal');
      this.world.add(task.solid);
      this.lab.grid[cell.row][cell.column] = 'F';
      task.label = new Waypoint(this.labels, task.name, '#22e8ff');
      this.tasks.push(task);
    });
    const boxes = this.boxes();
    const boxRooms = new Set(boxes.map((box) => box.room));
    const free = shuffled(this.lab.rooms.flatMap((room) => this.interiorCells(room).map((cell) => ({ room, cell }))));
    const preferred = [...free.filter(({ room }) => !boxRooms.has(room)), ...free.filter(({ room }) => boxRooms.has(room))];
    const wanted = boxes.length * FUSE_COUNT;
    const used = new Set();
    const spots = [];
    for (const { room, cell } of preferred) {
      if (spots.length === wanted || used.has(room)) continue;
      used.add(room);
      spots.push(cell);
    }
    for (const { cell } of preferred) {
      if (spots.length < wanted && !spots.includes(cell)) spots.push(cell);
    }
    this.loose = spots.map(({ row, column }) => {
      const fuse = this.buildFuse();
      const spot = this.lab.center(row, column).add(new Vector3((Math.random() - 0.5) * CELL_SLACK * 2, 0, (Math.random() - 0.5) * CELL_SLACK * 2));
      this.restFuse(fuse, spot);
      this.root.add(fuse.group);
      fuse.label = new Waypoint(this.labels, 'FUSE', '#ffd23a');
      return fuse;
    });
  }

  boxes() {
    return this.tasks.filter((task) => task.kind === 'fuses');
  }

  buildValves() {
    const m = this.materials;
    const group = new Group();
    part(group, new BoxGeometry(1.8, 0.08, 0.6), m.dark, 0, 0.04, 0);
    for (const x of [-0.8, 0.8]) part(group, new BoxGeometry(0.1, 0.9, 0.1), m.dark, x, 0.45, -0.15);
    const main = part(group, new CylinderGeometry(0.09, 0.09, 1.8, 14), m.pipe, 0, 0.92, -0.15);
    main.rotation.z = Math.PI / 2;
    const tank = part(group, new CylinderGeometry(0.22, 0.22, 1.3, 16), m.yellow, 0, 0.5, -0.2);
    tank.rotation.z = Math.PI / 2;
    const valves = [-1, 0, 1].map((slot) => {
      const x = slot * WHEEL_SPACING;
      part(group, new CylinderGeometry(0.05, 0.05, 0.3, 10), m.pipe, x, 1.07, -0.15);
      const elbow = part(group, new CylinderGeometry(0.05, 0.05, 0.3, 10), m.pipe, x, 1.2, -0.02);
      elbow.rotation.x = Math.PI / 2;
      const wheel = new Group();
      wheel.position.set(x, 1.2, 0.14);
      group.add(wheel);
      part(wheel, new TorusGeometry(0.17, 0.022, 8, 24), m.red, 0, 0, 0);
      for (let i = 0; i < 3; i++) part(wheel, new BoxGeometry(0.34, 0.025, 0.02), m.red, 0, 0, 0).rotation.z = (i * Math.PI) / 3;
      part(wheel, new CylinderGeometry(0.04, 0.04, 0.06, 12), m.steel, 0, 0, 0).rotation.x = Math.PI / 2;
      const target = 0.2 + Math.random() * 0.6;
      const angle = Math.random() * Math.PI * 6;
      part(group, new CylinderGeometry(0.02, 0.02, 0.32, 8), m.pipe, x, 1.48, -0.1);
      part(group, new CylinderGeometry(0.15, 0.15, 0.06, 20), m.dark, x, 1.72, -0.06).rotation.x = Math.PI / 2;
      part(group, new CircleGeometry(0.13, 24), new MeshBasicMaterial({ map: dialTexture(target) }), x, 1.72, -0.025);
      const needle = new Group();
      needle.position.set(x, 1.72, -0.02);
      group.add(needle);
      part(needle, new BoxGeometry(0.012, 0.11, 0.004), m.needle, 0, 0.05, 0);
      const lamp = part(group, new SphereGeometry(0.025, 10, 8), m.off, x + 0.2, 1.9, -0.06);
      return { wheel, needle, lamp, target, angle, holder: null, last: 0, in: false };
    });
    const task = { kind: 'valves', name: 'VALVES', group, valves, done: false, settle: 0, footprint: { center: new Vector3(0, 0.95, -0.22), size: new Vector3(1.8, 1.9, 0.4) } };
    this.setValves(task);
    return task;
  }

  share(valve) {
    return (1 - Math.cos(valve.angle / 3)) / 2;
  }

  setValves(task) {
    for (const valve of task.valves) {
      valve.wheel.rotation.z = valve.angle;
      const share = this.share(valve);
      valve.needle.rotation.z = (0.5 - share) * 4.2;
      valve.in = Math.abs(share - valve.target) < VALVE_ZONE / 2;
      valve.lamp.material = valve.in ? this.materials.on : this.materials.off;
    }
  }

  buildPipes() {
    const m = this.materials;
    const group = new Group();
    for (const x of [-0.75, 0.75]) part(group, new BoxGeometry(0.08, 2.1, 0.08), m.dark, x, 1.05, -0.06);
    part(group, new BoxGeometry(1.4, 1.4, 0.06), m.plate, 0, BOARD_HEIGHT, -0.04);
    part(group, new BoxGeometry(1.6, 0.06, 0.4), m.dark, 0, 0.03, 0);
    const solution = this.pipePuzzle();
    const tiles = [];
    for (let row = 0; row < PIPE_CELLS; row++) {
      for (let column = 0; column < PIPE_CELLS; column++) {
        const spec = solution.tiles[row][column];
        const tile = new Group();
        tile.position.set((column - (PIPE_CELLS - 1) / 2) * TILE, BOARD_HEIGHT + ((PIPE_CELLS - 1) / 2 - row) * TILE, 0.0);
        group.add(tile);
        part(tile, new BoxGeometry(TILE - 0.02, TILE - 0.02, 0.02), m.dark, 0, 0, 0);
        const water = lambert(0x8a9296);
        for (const direction of spec.type === 'straight' ? [0, 2] : [0, 1]) {
          const arm = part(tile, new BoxGeometry(0.08, TILE / 2, 0.05), water, 0, TILE / 4, 0.03);
          const holder = new Group();
          holder.rotation.z = -direction * Math.PI / 2;
          tile.add(holder);
          holder.add(arm);
        }
        part(tile, new CylinderGeometry(0.055, 0.055, 0.06, 12), water, 0, 0, 0.03).rotation.x = Math.PI / 2;
        tile.rotation.z = -spec.turn * Math.PI / 2;
        tiles.push({ row, column, type: spec.type, turn: spec.turn, group: tile, water, spin: tile.rotation.z });
      }
    }
    const edgeX = (PIPE_CELLS / 2) * TILE;
    const rowY = (row) => BOARD_HEIGHT + ((PIPE_CELLS - 1) / 2 - row) * TILE;
    const inlet = part(group, new CylinderGeometry(0.05, 0.05, 0.3, 12), m.pipe, -edgeX - 0.15, rowY(solution.inlet), 0.03);
    inlet.rotation.z = Math.PI / 2;
    const outlet = part(group, new CylinderGeometry(0.05, 0.05, 0.3, 12), m.pipe, edgeX + 0.15, rowY(solution.outlet), 0.03);
    outlet.rotation.z = Math.PI / 2;
    part(group, new SphereGeometry(0.1, 14, 10), m.yellow, -edgeX - 0.32, rowY(solution.inlet), 0.03);
    const lamp = part(group, new SphereGeometry(0.07, 12, 10), m.off, edgeX + 0.32, rowY(solution.outlet), 0.03);
    const task = { kind: 'pipes', name: 'PIPES', group, tiles, inlet: solution.inlet, outlet: solution.outlet, lamp, done: false, footprint: { center: new Vector3(0, 1.05, -0.17), size: new Vector3(1.7, 2.1, 0.18) } };
    this.flowPipes(task);
    return task;
  }

  pipePuzzle() {
    const step = [[-1, 0], [0, 1], [1, 0], [0, -1]];
    const inlet = Math.floor(Math.random() * PIPE_CELLS);
    const outlet = Math.floor(Math.random() * PIPE_CELLS);
    const path = [[inlet, 0]];
    const seen = new Set([`${inlet},0`]);
    const walk = () => {
      const [row, column] = path[path.length - 1];
      if (column === PIPE_CELLS - 1 && row === outlet) return true;
      for (const direction of shuffled([0, 1, 2, 3])) {
        const next = [row + step[direction][0], column + step[direction][1]];
        if (next[0] < 0 || next[0] >= PIPE_CELLS || next[1] < 0 || next[1] >= PIPE_CELLS || seen.has(`${next}`)) continue;
        seen.add(`${next}`);
        path.push(next);
        if (walk()) return true;
        path.pop();
      }
      return false;
    };
    walk();
    const tiles = Array.from({ length: PIPE_CELLS }, () => Array.from({ length: PIPE_CELLS }, () => ({ type: Math.random() < 0.5 ? 'straight' : 'corner', turn: 0 })));
    const toward = (from, to) => step.findIndex(([dr, dc]) => from[0] + dr === to[0] && from[1] + dc === to[1]);
    path.forEach((cell, index) => {
      const enter = index === 0 ? 3 : toward(cell, path[index - 1]);
      const leave = index === path.length - 1 ? 1 : toward(cell, path[index + 1]);
      tiles[cell[0]][cell[1]].type = (enter + 2) % 4 === leave ? 'straight' : 'corner';
    });
    for (const row of tiles) for (const tile of row) tile.turn = Math.floor(Math.random() * 4);
    return { tiles, inlet, outlet };
  }

  openings(tile) {
    const base = tile.type === 'straight' ? [0, 2] : [0, 1];
    return base.map((direction) => (direction + tile.turn) % 4);
  }

  flowPipes(task) {
    const step = [[-1, 0], [0, 1], [1, 0], [0, -1]];
    const at = (row, column) => task.tiles.find((tile) => tile.row === row && tile.column === column);
    const wet = new Set();
    const first = at(task.inlet, 0);
    const queue = this.openings(first).includes(3) ? [first] : [];
    let reached = false;
    while (queue.length) {
      const tile = queue.shift();
      if (wet.has(tile)) continue;
      wet.add(tile);
      for (const direction of this.openings(tile)) {
        if (tile.column === PIPE_CELLS - 1 && tile.row === task.outlet && direction === 1) reached = true;
        const next = at(tile.row + step[direction][0], tile.column + step[direction][1]);
        if (next && this.openings(next).includes((direction + 2) % 4)) queue.push(next);
      }
    }
    for (const tile of task.tiles) tile.water.color.setHex(wet.has(tile) ? 0x2f8fe8 : 0x8a9296);
    task.lamp.material = reached ? this.materials.on : this.materials.off;
    return reached;
  }

  spinTile(task, tile) {
    if (task.done) return;
    tile.turn = (tile.turn + 1) % 4;
    tile.spin -= Math.PI / 2;
    this.sound.thunk(tile.group.getWorldPosition(new Vector3()), 0.4);
    if (this.flowPipes(task)) this.finish(task);
  }

  buildFuseBox() {
    const m = this.materials;
    const group = new Group();
    part(group, new BoxGeometry(0.12, 1.25, 0.12), m.dark, 0, 0.62, -0.05);
    part(group, new BoxGeometry(0.7, 0.06, 0.5), m.dark, 0, 0.03, 0);
    part(group, new BoxGeometry(0.95, 0.75, 0.32), m.steel, 0, 1.55, -0.06);
    part(group, new BoxGeometry(0.85, 0.65, 0.02), m.plate, 0, 1.55, 0.105);
    part(group, new BoxGeometry(0.95, 0.06, 0.06), m.yellow, 0, 1.95, 0.08);
    const slots = [-0.25, 0, 0.25].map((x) => {
      part(group, new BoxGeometry(0.1, 0.24, 0.03), m.dark, x, 1.5, 0.115);
      for (const y of [1.42, 1.58]) part(group, new BoxGeometry(0.08, 0.025, 0.04), m.cap, x, y, 0.13);
      const lamp = part(group, new SphereGeometry(0.025, 10, 8), m.off, x, 1.75, 0.12);
      return { local: new Vector3(x, 1.5, 0.15), fuse: null, lamp };
    });
    const pivot = new Group();
    pivot.position.set(0.56, 1.5, 0.0);
    group.add(pivot);
    part(group, new CylinderGeometry(0.05, 0.05, 0.08, 12), m.dark, 0.52, 1.5, 0.0).rotation.z = Math.PI / 2;
    part(pivot, new BoxGeometry(0.04, 0.34, 0.04), m.steel, 0.04, 0.17, 0);
    part(pivot, new SphereGeometry(0.05, 12, 10), m.knob, 0.04, 0.36, 0);
    pivot.rotation.x = LEVER_UP;
    const bigLamp = part(group, new SphereGeometry(0.05, 12, 10), m.off, 0, 2.03, 0.05);
    const task = { kind: 'fuses', name: 'FUSE BOX', group, slots, pivot, lever: LEVER_UP, holder: null, bigLamp, done: false, footprint: { center: new Vector3(0, 1.0, -0.1), size: new Vector3(1.0, 2.0, 0.3) } };
    return task;
  }

  buildFuse() {
    const m = this.materials;
    const group = new Group();
    part(group, new CylinderGeometry(0.03, 0.03, 0.13, 12), m.glass, 0, 0, 0);
    for (const y of [-0.075, 0.075]) part(group, new CylinderGeometry(0.034, 0.034, 0.03, 12), m.cap, 0, y, 0);
    const fuse = { group, inserted: false, holder: null };
    return fuse;
  }

  restFuse(fuse, spot) {
    const hit = this.world.raycast(spot.clone().setY(Math.max(spot.y, 0) + 1.2), new Vector3(0, -1, 0), 3, this.lab.groundHit);
    const ground = hit.hit ? hit.position.y : 0;
    fuse.group.position.set(spot.x, ground + 0.035, spot.z);
    fuse.group.rotation.set(0, Math.random() * Math.PI, Math.PI / 2);
  }

  finish(task) {
    task.done = true;
    task.worker = null;
    if (this.tasks.every((entry) => entry.done) && this.team) {
      this.lockGates(false);
      this.sound.buzzer();
    }
    this.sound.ding(task.group.position.clone().setY(1.5), true);
    this.showProgress();
  }

  get finished() {
    return this.tasks.filter((task) => task.done).length;
  }

  showProgress() {
    const ready = this.finished === this.tasks.length && this.tasks.length > 0;
    this.screenMaterial.map.dispose();
    this.screenMaterial.map = ready ? screenTexture(['ALL DONE', 'GO UP'], '#40f070') : screenTexture(['TASKS', `${this.finished} / ${this.tasks.length || 3}`], '#ff5040');
    this.screenMaterial.needsUpdate = true;
    this.callLight.material = ready ? this.materials.on : this.materials.off;
    this.outsideLight.material = ready ? this.materials.on : this.materials.off;
  }

  slotPoint(task, slot) {
    return task.group.localToWorld(slot.local.clone());
  }

  insertFuse(fuse, slot, task) {
    fuse.inserted = true;
    fuse.holder = null;
    slot.fuse = fuse;
    slot.lamp.material = this.materials.on;
    task.group.add(fuse.group);
    fuse.group.position.copy(slot.local);
    fuse.group.rotation.set(0, 0, 0);
    this.sound.thunk(this.slotPoint(task, slot), 1);
  }

  pullLever(task, angle) {
    task.lever = Math.min(LEVER_DOWN, Math.max(LEVER_UP, angle));
    if (task.lever < LEVER_DOWN - 0.1 || task.done) return;
    if (task.slots.every((slot) => slot.fuse)) {
      task.bigLamp.material = this.materials.on;
      this.sound.thunk(task.pivot.getWorldPosition(new Vector3()), 1);
      this.finish(task);
      return;
    }
    this.sound.buzzer();
    task.lever = LEVER_UP;
    if (task.holder !== null) this.held[task.holder] = null;
    task.holder = null;
  }

  grabAt(side, hand) {
    const point = hand.position;
    for (const fuse of this.loose) {
      if (fuse.inserted || fuse.holder !== null) continue;
      if (fuse.group.position.distanceTo(point) < GRAB_REACH) {
        fuse.holder = side;
        this.held[side] = { fuse };
        this.sound.click();
        return;
      }
    }
    for (const task of this.tasks) {
      if (task.done) continue;
      if (task.kind === 'valves') {
        for (const valve of task.valves) {
          if (valve.holder !== null) continue;
          const center = valve.wheel.getWorldPosition(new Vector3());
          if (center.distanceTo(point) > WHEEL_REACH) continue;
          valve.holder = side;
          valve.last = this.wheelAngle(task, valve, point);
          this.held[side] = { valve, task };
          return;
        }
      }
      if (task.kind === 'fuses' && task.holder === null) {
        const knob = task.pivot.localToWorld(new Vector3(0.04, 0.36, 0));
        if (knob.distanceTo(point) < GRAB_REACH + 0.05) {
          task.holder = side;
          this.held[side] = { lever: task };
          return;
        }
      }
      if (task.kind === 'pipes') {
        const tile = this.tileAt(task, point, 0.14);
        if (tile) this.spinTile(task, tile);
      }
    }
  }

  tileAt(task, point, depth) {
    const local = task.group.worldToLocal(point.clone());
    if (Math.abs(local.z) > depth) return null;
    const column = Math.floor(local.x / TILE + PIPE_CELLS / 2);
    const row = Math.floor((BOARD_HEIGHT - local.y) / TILE + PIPE_CELLS / 2);
    return task.tiles.find((tile) => tile.row === row && tile.column === column) ?? null;
  }

  wheelAngle(task, valve, point) {
    const local = task.group.worldToLocal(point.clone()).sub(valve.wheel.position);
    return Math.atan2(local.y, local.x);
  }

  release(side, hand) {
    const held = this.held[side];
    this.held[side] = null;
    if (!held) return;
    if (held.valve) held.valve.holder = null;
    if (held.lever) {
      held.lever.holder = null;
      if (!held.lever.done) this.pullLever(held.lever, LEVER_UP);
    }
    if (held.fuse) this.dropFuse(held.fuse, hand.position);
  }

  dropFuse(fuse, point) {
    fuse.holder = null;
    for (const box of this.boxes()) {
      const slot = box.slots.find((entry) => !entry.fuse && this.slotPoint(box, entry).distanceTo(point) < SLOT_REACH);
      if (!slot) continue;
      this.insertFuse(fuse, slot, box);
      return;
    }
    this.restFuse(fuse, point);
    this.sound.clink(fuse.group.position, 0.4);
  }

  runHands(hands) {
    hands.forEach((hand, side) => {
      const gripping = Boolean(hand) && (hand.squeeze > 0.5 || hand.trigger > 0.5);
      if (gripping && !this.squeezed[side] && !this.held[side]) this.grabAt(side, hand);
      if (!gripping && this.squeezed[side]) this.release(side, hand);
      this.squeezed[side] = gripping;
      const held = this.held[side];
      if (!held || !hand) return;
      if (held.fuse) {
        held.fuse.group.position.copy(hand.position);
        held.fuse.group.quaternion.copy(hand.turn);
      }
      if (held.valve) {
        const center = held.valve.wheel.getWorldPosition(new Vector3());
        if (center.distanceTo(hand.position) > WHEEL_REACH * 2) {
          this.release(side, hand);
          return;
        }
        const angle = this.wheelAngle(held.task, held.valve, hand.position);
        held.valve.angle += wrapAngle(angle - held.valve.last);
        held.valve.last = angle;
        this.turnSound(held.valve, held.task);
      }
      if (held.lever) {
        const local = held.lever.group.worldToLocal(hand.position.clone()).sub(held.lever.pivot.position);
        this.pullLever(held.lever, Math.atan2(local.z, local.y));
      }
    });
  }

  turnSound(valve, task) {
    const notch = Math.floor(valve.angle / 0.6);
    if (notch === valve.notch) return;
    valve.notch = notch;
    this.sound.clink(valve.wheel.getWorldPosition(new Vector3()), 0.15);
    this.setValves(task);
  }

  deskUse(dt, head, forward, holding, clicks) {
    if (!this.active || this.stage !== 'playing') return null;
    const carried = this.held[1]?.fuse;
    let best = null;
    let bestAlong = Infinity;
    const consider = (point, radius, action) => {
      const along = nearRay(head, forward, point, radius);
      if (along >= bestAlong) return;
      bestAlong = along;
      best = { point, action };
    };
    if (!carried) {
      for (const fuse of this.loose) {
        if (fuse.inserted || fuse.holder !== null) continue;
        consider(fuse.group.position.clone(), 0.2, () => {
          fuse.holder = 1;
          this.held[1] = { fuse };
          this.sound.click();
        });
      }
    }
    for (const task of this.tasks) {
      if (task.done) continue;
      if (task.kind === 'valves') {
        for (const valve of task.valves) consider(valve.wheel.getWorldPosition(new Vector3()), 0.24, { valve, task });
      }
      if (task.kind === 'pipes') {
        const normal = new Vector3(0, 0, 1).applyQuaternion(task.group.quaternion);
        const facing = forward.dot(normal);
        if (facing > -0.05) continue;
        const distance = task.group.position.clone().sub(head).dot(normal) / facing;
        if (distance <= 0 || distance > USE_REACH || distance >= bestAlong) continue;
        const point = head.clone().addScaledVector(forward, distance);
        const tile = this.tileAt(task, point, 0.1);
        if (!tile) continue;
        bestAlong = distance;
        best = { point, action: () => this.spinTile(task, tile) };
      }
      if (task.kind === 'fuses') {
        if (carried) {
          consider(task.group.localToWorld(new Vector3(0, 1.5, 0.12)), 0.5, () => {
            const slot = task.slots.find((entry) => !entry.fuse);
            this.held[1] = null;
            this.insertFuse(carried, slot, task);
          });
        }
        consider(task.pivot.localToWorld(new Vector3(0.04, 0.3, 0)), 0.22, () => this.pullLever(task, LEVER_DOWN));
      }
    }
    if (!best) {
      if (!carried || !clicks) return null;
      this.held[1] = null;
      this.dropFuse(carried, head.clone().addScaledVector(forward, 0.8));
      return { point: head.clone().addScaledVector(forward, 0.6) };
    }
    if (best.action.valve) {
      if (!holding) return null;
      best.action.valve.angle += DESK_TURN * dt;
      this.turnSound(best.action.valve, best.action.task);
      return { point: best.point, hold: true };
    }
    if (!clicks) return null;
    best.action();
    return { point: best.point };
  }

  update(dt, { hands, feet, head, vr }) {
    const out = this.events;
    this.events = {};
    if (!this.active) return out;
    this.stageTime += dt;
    for (const door of this.doors) {
      const goal = door.side * (DOOR_GAP / 2 + (this.doorsOpen ? DOOR_GAP : 0));
      door.position.x += Math.max(-DOOR_SPEED * dt, Math.min(DOOR_SPEED * dt, goal - door.position.x));
    }
    if (this.stage === 'waiting' && this.stageTime > START_DELAY) {
      this.stage = 'playing';
      this.stageTime = 0;
      this.setDoors(true);
      this.sound.ding(this.cab.position.clone().setY(2.5), false);
    }
    if (this.stage === 'playing') this.play(dt, hands, feet, vr);
    if (this.stage === 'boarding') {
      if (!this.insideCab(feet)) {
        this.stage = 'playing';
        this.stageTime = 0;
      } else if (this.stageTime > BOARD_TIME) {
        this.stage = 'riding';
        this.stageTime = 0;
        this.setDoors(false);
        this.sound.ding(this.cab.position.clone().setY(2.5), true);
        this.sound.rumble(RIDE_TIME);
      }
    }
    if (this.stage === 'riding') {
      if (this.stageTime > RIDE_TIME) {
        this.stage = 'won';
        this.stageTime = 0;
        const minutes = Math.floor(this.runTime / 60);
        const seconds = Math.floor(this.runTime % 60).toString().padStart(2, '0');
        this.overlayText.material.map.dispose();
        this.overlayText.material.map = labelTexture(`ESCAPED IN ${minutes}:${seconds}`, 64, 640, 200);
        this.overlayText.material.needsUpdate = true;
        this.overlayText.visible = true;
        this.sound.chime(true);
      }
    }
    if (this.stage === 'won' && this.stageTime > WIN_SHOW) {
      this.overlayText.visible = false;
      out.finished = true;
    }
    for (const gate of this.gates) {
      if (!gate.locked && gate.group.visible && gate.slab.position.y < GATE_HEIGHT) gate.slab.position.y = Math.min(GATE_HEIGHT, gate.slab.position.y + GATE_SPEED * dt);
    }
    for (const task of this.tasks) {
      if (task.kind === 'fuses') task.pivot.rotation.x += (task.lever - task.pivot.rotation.x) * Math.min(1, dt * 14);
      if (task.kind !== 'pipes') continue;
      for (const tile of task.tiles) tile.group.rotation.z += (tile.spin - tile.group.rotation.z) * Math.min(1, dt * 14);
    }
    this.showLabels(head);
    return out;
  }

  showLabels(head) {
    const going = this.stage === 'waiting' || this.stage === 'playing' || this.stage === 'boarding';
    for (const task of this.tasks) task.label.show(task.group.position.clone().setY(TASK_LABEL_HEIGHT), head, going && !task.done);
    const boxesDone = this.boxes().every((box) => box.done);
    for (const fuse of this.loose) {
      const wanted = going && !boxesDone && !fuse.inserted && fuse.holder === null;
      fuse.label.show(fuse.group.position.clone().setY(fuse.group.position.y + FUSE_LABEL_HEIGHT), head, wanted);
    }
    const ready = this.tasks.length > 0 && this.finished === this.tasks.length;
    this.elevatorLabel.show(this.cab.position.clone().setY(ELEVATOR_LABEL_HEIGHT), head, going && ready);
  }

  play(dt, hands, feet, vr) {
    this.runTime += dt;
    if (vr) this.runHands(hands);
    else {
      const carried = this.held[1]?.fuse;
      if (carried && hands[1]) {
        carried.group.position.copy(hands[1].position);
        carried.group.quaternion.copy(hands[1].turn);
      }
    }
    for (const valves of this.tasks) {
      if (valves.kind !== 'valves' || valves.done) continue;
      this.setValves(valves);
      valves.settle = valves.valves.every((valve) => valve.in) ? valves.settle + dt : 0;
      if (valves.settle > VALVE_HOLD) this.finish(valves);
    }
    if (this.finished === this.tasks.length && this.insideCab(feet)) {
      this.stage = 'boarding';
      this.stageTime = 0;
    }
  }

  workSpot(task) {
    return task.group.localToWorld(new Vector3(0, 0, WORK_SPOT)).setY(0);
  }

  jobFor(worker, from) {
    if (this.stage !== 'playing') return null;
    const jobs = [];
    for (const task of this.tasks) {
      if (task.done || (task.worker && task.worker !== worker)) continue;
      if (task.kind === 'fuses') {
        if (task.slots.every((slot) => slot.fuse)) jobs.push({ kind: 'lever', task, spot: this.workSpot(task) });
        continue;
      }
      jobs.push({ kind: 'work', task, spot: this.workSpot(task) });
    }
    const missing = this.boxes().reduce((sum, box) => sum + box.slots.filter((slot) => !slot.fuse).length, 0);
    const carried = this.loose.filter((fuse) => fuse.holder === 'bot').length;
    if (missing > carried) {
      for (const fuse of this.loose) {
        if (fuse.inserted || fuse.holder !== null || (fuse.claim && fuse.claim !== worker)) continue;
        jobs.push({ kind: 'fetch', fuse, spot: fuse.group.position.clone().setY(0) });
      }
    }
    if (!jobs.length) return null;
    jobs.sort((a, b) => a.spot.distanceTo(from) - b.spot.distanceTo(from));
    const job = jobs[0];
    if (job.task) job.task.worker = worker;
    if (job.fuse) job.fuse.claim = worker;
    return job;
  }

  dropJob(worker, job, at) {
    if (!job) return;
    if (job.task && job.task.worker === worker) job.task.worker = null;
    if (job.fuse && job.fuse.claim === worker) job.fuse.claim = null;
    if (job.fuse && job.fuse.holder === 'bot') {
      job.fuse.holder = null;
      this.restFuse(job.fuse, at);
    }
  }

  stillWanted(worker, job) {
    if (job.task) return !job.task.done && job.task.worker === worker;
    return !job.fuse.inserted && (job.fuse.holder === null || job.fuse.holder === 'bot') && this.boxes().some((box) => !box.done);
  }

  pickUp(fuse) {
    fuse.holder = 'bot';
    this.sound.click();
  }

  deliverJob(worker, fuse, from) {
    const boxes = this.boxes().filter((box) => !box.done && box.slots.some((slot) => !slot.fuse));
    if (!boxes.length) return null;
    boxes.sort((a, b) => this.workSpot(a).distanceTo(from) - this.workSpot(b).distanceTo(from));
    return { kind: 'deliver', fuse, task: null, box: boxes[0], spot: this.workSpot(boxes[0]) };
  }

  deliver(fuse, box) {
    const slot = box.slots.find((entry) => !entry.fuse);
    fuse.claim = null;
    if (!slot) return false;
    this.insertFuse(fuse, slot, box);
    return true;
  }

  botWork(job, dt) {
    const task = job.task;
    if (task.kind === 'fuses') {
      this.pullLever(task, LEVER_DOWN);
      if (!task.done) task.worker = null;
      return;
    }
    if (task.kind === 'valves') {
      const valve = task.valves.find((entry) => !entry.in && entry.holder === null);
      if (!valve) return;
      const base = 3 * Math.acos(1 - 2 * valve.target);
      const cycle = Math.PI * 6;
      const turns = Math.round((valve.angle - base) / cycle);
      const goal = [base + turns * cycle, -base + Math.round((valve.angle + base) / cycle) * cycle]
        .sort((a, b) => Math.abs(a - valve.angle) - Math.abs(b - valve.angle))[0];
      const step = Math.sign(goal - valve.angle) * Math.min(Math.abs(goal - valve.angle), BOT_VALVE_TURN * dt);
      valve.angle += step;
      this.turnSound(valve, task);
      return;
    }
    job.clock = (job.clock ?? 0) + dt;
    if (job.clock < 0.8) return;
    job.clock = 0;
    task.answer ??= this.solvePipes(task);
    const wrong = [...task.answer].find(([tile, turn]) => tile.turn !== turn);
    if (wrong) this.spinTile(task, wrong[0]);
  }

  solvePipes(task) {
    const step = [[-1, 0], [0, 1], [1, 0], [0, -1]];
    const at = (row, column) => task.tiles.find((tile) => tile.row === row && tile.column === column);
    const opens = (tile, turn) => (tile.type === 'straight' ? [0, 2] : [0, 1]).map((direction) => (direction + turn) % 4);
    const plan = new Map();
    const seen = new Set();
    const solve = (row, column, from) => {
      const tile = at(row, column);
      if (!tile || seen.has(tile)) return false;
      for (let turn = 0; turn < 4; turn++) {
        const open = opens(tile, turn);
        if (!open.includes(from)) continue;
        const out = open.find((direction) => direction !== from);
        plan.set(tile, turn);
        seen.add(tile);
        if (row === task.outlet && column === PIPE_CELLS - 1 && out === 1) return true;
        if (solve(row + step[out][0], column + step[out][1], (out + 2) % 4)) return true;
        seen.delete(tile);
        plan.delete(tile);
      }
      return false;
    };
    solve(task.inlet, 0, 3);
    return plan;
  }
}
