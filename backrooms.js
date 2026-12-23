import {
  BoxGeometry, PlaneGeometry, Mesh, MeshLambertMaterial, MeshBasicMaterial, CanvasTexture, SRGBColorSpace, RepeatWrapping, Vector3, Quaternion,
} from 'three';
import { mergeGeometries } from './lib/addons/utils/BufferGeometryUtils.js';
import { BoxCollider, makeHit } from './physics.js';

const THIN = 0.2;
const PILLAR = 0.8;
const WALLPAPER_SPAN = 1.6;
const CARPET_SPAN = 6;
const TILE_SPAN = 2.4;
const LAMP_SHARE = 0.62;
const DEAD_SHARE = 0.14;
const ROOM_TRIES = 400;
const SIDE = 4;
const LOOKAHEAD = 5;
const BODY = 0.6;
const EYE = 0.12;
const SWEEP_HEIGHT = 1;
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function seeded(seed) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

function canvasTexture(size, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  draw(canvas.getContext('2d'), size);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  return texture;
}

function wallpaperTexture() {
  const random = seeded(7);
  return canvasTexture(256, (context, size) => {
    context.fillStyle = '#cbb767';
    context.fillRect(0, 0, size, size);
    for (let x = 0; x < size; x += 32) {
      context.fillStyle = '#d4c174';
      context.fillRect(x + 4, 0, 14, size);
      context.fillStyle = '#c2ad5e';
      context.fillRect(x + 22, 0, 2, size);
    }
    context.fillStyle = 'rgba(150, 128, 60, 0.35)';
    for (let x = 0; x < size; x += 32) {
      for (let y = 8; y < size; y += 32) {
        context.beginPath();
        context.moveTo(x + 11, y);
        context.lineTo(x + 15, y + 6);
        context.lineTo(x + 11, y + 12);
        context.lineTo(x + 7, y + 6);
        context.fill();
      }
    }
    for (let i = 0; i < 2500; i++) {
      context.fillStyle = random() < 0.5 ? 'rgba(90, 70, 30, 0.06)' : 'rgba(255, 245, 200, 0.06)';
      context.fillRect(random() * size, random() * size, 1 + random() * 3, 1 + random() * 3);
    }
  });
}

function carpetTexture() {
  const random = seeded(31);
  return canvasTexture(256, (context, size) => {
    context.fillStyle = '#a28e55';
    context.fillRect(0, 0, size, size);
    for (let i = 0; i < 9000; i++) {
      const shade = random();
      context.fillStyle = shade < 0.5 ? `rgba(80, 66, 30, ${0.1 + shade * 0.2})` : `rgba(200, 182, 120, ${0.05 + (shade - 0.5) * 0.2})`;
      context.fillRect(random() * size, random() * size, 1, 1 + random() * 2);
    }
    for (let i = 0; i < 4; i++) {
      const x = random() * size;
      const y = random() * size;
      const radius = 14 + random() * 30;
      for (const dx of [-size, 0, size]) {
        for (const dy of [-size, 0, size]) {
          const stain = context.createRadialGradient(x + dx, y + dy, 0, x + dx, y + dy, radius);
          stain.addColorStop(0, 'rgba(70, 58, 28, 0.22)');
          stain.addColorStop(1, 'rgba(70, 58, 28, 0)');
          context.fillStyle = stain;
          context.fillRect(x + dx - radius, y + dy - radius, radius * 2, radius * 2);
        }
      }
    }
  });
}

function ceilingTexture() {
  const random = seeded(53);
  return canvasTexture(256, (context, size) => {
    context.fillStyle = '#d9d1ae';
    context.fillRect(0, 0, size, size);
    for (let i = 0; i < 3000; i++) {
      context.fillStyle = 'rgba(120, 110, 80, 0.25)';
      context.fillRect(random() * size, random() * size, 1, 1);
    }
    context.fillStyle = '#aaa184';
    for (let line = 0; line < size; line += size / 4) {
      context.fillRect(line, 0, 3, size);
      context.fillRect(0, line, size, 3);
    }
    const x = size * 0.62;
    const y = size * 0.38;
    const stain = context.createRadialGradient(x, y, 0, x, y, 26);
    stain.addColorStop(0, 'rgba(140, 110, 50, 0.3)');
    stain.addColorStop(1, 'rgba(140, 110, 50, 0)');
    context.fillStyle = stain;
    context.fillRect(x - 26, y - 26, 52, 52);
  });
}

function wallBox(center, size) {
  const geometry = new BoxGeometry(size.x, size.y, size.z);
  const uv = geometry.attributes.uv;
  const faces = [[size.z, size.y], [size.z, size.y], [size.x, size.z], [size.x, size.z], [size.x, size.y], [size.x, size.y]];
  const offset = (center.x + center.z) / WALLPAPER_SPAN;
  faces.forEach(([u, v], face) => {
    for (let k = 0; k < 4; k++) {
      const index = face * 4 + k;
      uv.setXY(index, (uv.getX(index) * u) / WALLPAPER_SPAN + offset, (uv.getY(index) * v) / WALLPAPER_SPAN);
    }
  });
  geometry.translate(center.x, center.y, center.z);
  return geometry;
}

export function backroomsLayout(map) {
  const random = seeded(map.seed);
  const { rows, columns } = map;
  const grid = Array.from({ length: rows }, (_, row) => Array.from({ length: columns }, (_, column) => (row === 0 || column === 0 || row === rows - 1 || column === columns - 1 ? '#' : '.')));
  const reserved = Array.from({ length: rows }, () => Array(columns).fill(false));
  const reserve = ({ top, bottom, left, right }) => {
    for (let row = Math.max(0, top - 1); row <= Math.min(rows - 1, bottom + 1); row++) {
      for (let column = Math.max(0, left - 1); column <= Math.min(columns - 1, right + 1); column++) reserved[row][column] = true;
    }
  };
  const free = ({ top, bottom, left, right }) => {
    if (top < 2 || left < 2 || bottom > rows - 3 || right > columns - 3) return false;
    for (let row = top - 1; row <= bottom + 1; row++) for (let column = left - 1; column <= right + 1; column++) if (reserved[row][column]) return false;
    return true;
  };
  const outline = ({ top, bottom, left, right }, inside) => {
    for (let row = top; row <= bottom; row++) {
      for (let column = left; column <= right; column++) {
        const edge = row === top || row === bottom || column === left || column === right;
        grid[row][column] = edge ? '#' : inside;
      }
    }
  };
  const lobby = { ...map.lobby };
  outline(lobby, 'L');
  grid[lobby.top][Math.floor((lobby.left + lobby.right) / 2)] = 'D';
  reserve(lobby);
  const [startRow, startColumn] = map.starts.ape;
  reserve({ top: startRow, bottom: startRow, left: startColumn, right: startColumn });
  const rooms = [];
  for (let attempt = 0; attempt < ROOM_TRIES && rooms.length < map.roomCount; attempt++) {
    const width = 7 + Math.floor(random() * 3);
    const height = 6 + Math.floor(random() * 3);
    const top = 2 + Math.floor(random() * (rows - height - 4));
    const left = 2 + Math.floor(random() * (columns - width - 4));
    const room = { top, bottom: top + height - 1, left, right: left + width - 1 };
    if (!free(room)) continue;
    outline(room, '.');
    const edges = [];
    for (let column = room.left + 1; column < room.right; column++) edges.push([room.top, column], [room.bottom, column]);
    for (let row = room.top + 1; row < room.bottom; row++) edges.push([row, room.left], [row, room.right]);
    const openings = 2 + Math.floor(random() * 3);
    for (let i = 0; i < openings; i++) {
      const [row, column] = edges[Math.floor(random() * edges.length)];
      grid[row][column] = '.';
      if (random() < 0.5) {
        const along = row === room.top || row === room.bottom ? [row, column + 1] : [row + 1, column];
        if (along[0] < room.bottom && along[1] < room.right) grid[along[0]][along[1]] = '.';
      }
    }
    reserve(room);
    rooms.push(room);
  }
  for (let i = 0; i < map.walls; i++) {
    const across = random() < 0.5;
    const length = 2 + Math.floor(random() * 6);
    const row = 1 + Math.floor(random() * (rows - 2));
    const column = 1 + Math.floor(random() * (columns - 2));
    for (let k = 0; k < length; k++) {
      const r = across ? row : row + k;
      const c = across ? column + k : column;
      if (r >= rows - 1 || c >= columns - 1 || reserved[r][c]) break;
      grid[r][c] = '#';
    }
  }
  for (let i = 0; i < map.pillars; i++) {
    const row = 2 + Math.floor(random() * (rows - 4));
    const column = 2 + Math.floor(random() * (columns - 4));
    if (!reserved[row][column]) grid[row][column] = '#';
  }
  const start = [lobby.top - 1, Math.floor((lobby.left + lobby.right) / 2)];
  const reached = Array.from({ length: rows }, () => Array(columns).fill(false));
  const queue = [start];
  reached[start[0]][start[1]] = true;
  while (queue.length) {
    const [row, column] = queue.pop();
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const r = row + dr;
      const c = column + dc;
      if (reached[r]?.[c] !== false || grid[r][c] !== '.') continue;
      reached[r][c] = true;
      queue.push([r, c]);
    }
  }
  for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) if (grid[row][column] === '.' && !reached[row][column]) grid[row][column] = '#';
  const kept = rooms.filter((room) => grid[room.top + 2][room.left + 2] === '.');
  kept.forEach((room, index) => { room.name = `ROOM ${index + 1}`; });
  return { grid, rooms: kept, lobby, corridorRows: [], corridorColumns: [], court: null };
}

export function buildBackroomsShell(lab, { grid, lobby }) {
  const { map, world, group } = lab;
  const random = seeded(map.seed + 1);
  const cell = lab.center(0, 1).x - lab.center(0, 0).x;
  const width = map.columns * cell;
  const depth = map.rows * cell;
  const height = lab.height;

  const carpet = carpetTexture();
  carpet.repeat.set(width / CARPET_SPAN, depth / CARPET_SPAN);
  const floor = new Mesh(new PlaneGeometry(width, depth), new MeshLambertMaterial({ map: carpet }));
  floor.rotation.x = -Math.PI / 2;
  floor.position.copy(map.origin);
  group.add(floor);
  world.add(new BoxCollider(map.origin.clone().setY(-0.25), new Vector3(width, 0.5, depth), undefined, 'grass'));

  const tiles = ceilingTexture();
  tiles.repeat.set(width / TILE_SPAN, depth / TILE_SPAN);
  lab.ceilingMaterial = new MeshLambertMaterial({ map: tiles, emissiveMap: tiles });
  const ceiling = new Mesh(new PlaneGeometry(width, depth), lab.ceilingMaterial);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.copy(map.origin).setY(height);
  group.add(ceiling);
  world.add(new BoxCollider(map.origin.clone().setY(height + 0.25), new Vector3(width, 0.5, depth), undefined, 'metal'));

  const solid = (row, column) => grid[row]?.[column] === '#';
  const thick = (row, column) => row >= lobby.top && row <= lobby.bottom && column >= lobby.left && column <= lobby.right && solid(row, column);
  const pieces = [];
  const place = (center, size) => {
    pieces.push(wallBox(center, size));
    world.add(new BoxCollider(center, size, undefined, 'metal'));
  };
  for (let row = 0; row < map.rows; row++) {
    for (let column = 0; column < map.columns; column++) {
      if (thick(row, column)) place(lab.center(row, column).setY(height / 2), new Vector3(cell, height, cell));
    }
  }
  const runs = (count, across) => {
    const length = across ? map.columns : map.rows;
    const at = (line, step) => (across ? [line, step] : [step, line]);
    const thickness = across ? THIN : THIN + 0.01;
    for (let line = 0; line < count; line++) {
      let step = 0;
      while (step < length) {
        if (!solid(...at(line, step))) {
          step += 1;
          continue;
        }
        let end = step;
        while (end + 1 < length && solid(...at(line, end + 1))) end += 1;
        if (end > step) {
          const a = lab.center(...at(line, step));
          const b = lab.center(...at(line, end));
          const size = across ? new Vector3(b.x - a.x + thickness, height, thickness) : new Vector3(thickness, height, b.z - a.z + thickness);
          place(a.add(b).multiplyScalar(0.5).setY(height / 2), size);
        }
        step = end + 1;
      }
    }
  };
  runs(map.rows, true);
  runs(map.columns, false);
  for (let row = 0; row < map.rows; row++) {
    for (let column = 0; column < map.columns; column++) {
      if (!solid(row, column) || thick(row, column)) continue;
      if (solid(row - 1, column) || solid(row + 1, column) || solid(row, column - 1) || solid(row, column + 1)) continue;
      place(lab.center(row, column).setY(height / 2), new Vector3(PILLAR, height, PILLAR));
    }
  }
  group.add(new Mesh(mergeGeometries(pieces), new MeshLambertMaterial({ map: wallpaperTexture() })));

  const lamps = [];
  const dead = [];
  for (let row = 0; row < map.rows; row++) {
    for (let column = 0; column < map.columns; column++) {
      if (solid(row, column) || random() > LAMP_SHARE) continue;
      const spot = lab.center(row, column).add(new Vector3((random() - 0.5) * 1.2, 0, (random() - 0.5) * 1.2));
      const panel = new BoxGeometry(1.2, 0.02, 0.6);
      panel.translate(spot.x, height - 0.01, spot.z);
      (random() < DEAD_SHARE ? dead : lamps).push(panel);
    }
  }
  lab.lampMaterial = new MeshBasicMaterial({ color: 0xffffff });
  lab.flickerTimer = 0;
  group.add(new Mesh(mergeGeometries(lamps), lab.lampMaterial));
  if (dead.length) group.add(new Mesh(mergeGeometries(dead), new MeshLambertMaterial({ color: 0x8f8a74 })));
}

export class Walkways {
  constructor(lab) {
    this.lab = lab;
    this.rows = lab.map.rows - 1;
    this.columns = lab.map.columns - 1;
    this.hit = makeHit();
    const { top, bottom, left, right } = lab.lobbyRect;
    const solid = (row, column) => lab.kind(row, column) === '#';
    const lobby = (row, column) => row >= top && row <= bottom && column >= left && column <= right;
    const count = this.rows * this.columns;
    this.closed = new Uint8Array(count);
    this.eastOpen = new Uint8Array(count);
    this.southOpen = new Uint8Array(count);
    for (let row = 0; row < this.rows; row++) {
      for (let column = 0; column < this.columns; column++) {
        const index = row * this.columns + column;
        this.closed[index] = lobby(row, column) || lobby(row + 1, column) || lobby(row, column + 1) || lobby(row + 1, column + 1) ? 1 : 0;
        this.eastOpen[index] = solid(row, column + 1) && solid(row + 1, column + 1) ? 0 : 1;
        this.southOpen[index] = solid(row + 1, column) && solid(row + 1, column + 1) ? 0 : 1;
      }
    }
  }

  spot(point) {
    const { map } = this.lab;
    return {
      row: Math.floor((point.z - map.origin.z) / SIDE + map.rows / 2 - 0.5),
      column: Math.floor((point.x - map.origin.x) / SIDE + map.columns / 2 - 0.5),
    };
  }

  middle(row, column) {
    return this.lab.center(row, column).add(new Vector3(SIDE / 2, 0, SIDE / 2));
  }

  inside(row, column) {
    return row >= 0 && column >= 0 && row < this.rows && column < this.columns;
  }

  passable(row, column, dr, dc) {
    const r = row + dr;
    const c = column + dc;
    if (!this.inside(r, c) || this.closed[r * this.columns + c]) return false;
    if (dc === 1) return this.eastOpen[row * this.columns + column] === 1;
    if (dc === -1) return this.eastOpen[r * this.columns + c] === 1;
    if (dr === 1) return this.southOpen[row * this.columns + column] === 1;
    return this.southOpen[r * this.columns + c] === 1;
  }

  field(goal) {
    const distances = new Int16Array(this.rows * this.columns).fill(-1);
    const start = this.spot(goal);
    if (!this.inside(start.row, start.column)) return distances;
    const queue = [];
    const startIndex = start.row * this.columns + start.column;
    if (!this.closed[startIndex]) queue.push(startIndex);
    else {
      for (const [dr, dc] of SIDES) {
        if (this.passable(start.row, start.column, dr, dc)) queue.push((start.row + dr) * this.columns + start.column + dc);
      }
    }
    for (const index of queue) distances[index] = 0;
    for (let i = 0; i < queue.length; i++) {
      const row = Math.floor(queue[i] / this.columns);
      const column = queue[i] % this.columns;
      for (const [dr, dc] of SIDES) {
        if (!this.passable(row, column, dr, dc)) continue;
        const next = (row + dr) * this.columns + column + dc;
        if (distances[next] >= 0) continue;
        distances[next] = distances[queue[i]] + 1;
        queue.push(next);
      }
    }
    return distances;
  }

  clear(from, to, radius = BODY) {
    const start = from.clone().setY(SWEEP_HEIGHT);
    const step = to.clone().setY(SWEEP_HEIGHT).sub(start);
    const length = step.length();
    const probe = new Vector3();
    for (let travelled = 0; travelled <= length; travelled += SIDE / 8) {
      probe.copy(start).addScaledVector(step, length ? travelled / length : 0);
      if (this.lab.inLobby(probe)) return false;
    }
    return !this.lab.world.sweep(start, step, radius, this.hit).hit;
  }

  sees(from, to) {
    return this.clear(from, to, EYE);
  }

  heading(position, goal, distances) {
    const front = this.lab.doorFront(goal);
    const aim = front ?? goal;
    if (front && Math.hypot(front.x - position.x, front.z - position.z) < SIDE) return goal.clone().sub(position).setY(0).normalize();
    if (this.clear(position, aim)) return aim.clone().sub(position).setY(0).normalize();
    let { row, column } = this.spot(position);
    const route = [];
    for (let step = 0; step < LOOKAHEAD; step++) {
      const here = this.inside(row, column) ? distances[row * this.columns + column] : -1;
      if (here === 0 && step > 0) break;
      let next = null;
      let nextDistance = here < 0 ? Infinity : here;
      for (const [dr, dc] of SIDES) {
        if (!this.inside(row, column) || !this.passable(row, column, dr, dc)) continue;
        const distance = distances[(row + dr) * this.columns + column + dc];
        if (distance >= 0 && distance < nextDistance) {
          nextDistance = distance;
          next = [row + dr, column + dc];
        }
      }
      if (!next) break;
      [row, column] = next;
      route.push(this.middle(row, column));
    }
    if (!route.length) return aim.clone().sub(position).setY(0).normalize();
    const target = route.findLast((point, index) => index === 0 || this.clear(position, point)) ?? route[0];
    return target.sub(position).setY(0).normalize();
  }
}

const BASE = new Vector3(1.5, 0.95, 1.5);
const UPPER = new Vector3(1.05, 0.85, 1.05);
const CORNER_GAP = THIN / 2 + BASE.x / 2 + 0.03;
const TAPE = 0.12;

function stackBox(center, size, yaw, boxes, tapes) {
  const box = new BoxGeometry(size.x, size.y, size.z);
  box.rotateY(yaw);
  box.translate(center.x, center.y, center.z);
  boxes.push(box);
  for (const [width, depth] of [[size.x + 0.01, TAPE], [TAPE, size.z + 0.01]]) {
    const tape = new BoxGeometry(width, 0.012, depth);
    tape.rotateY(yaw);
    tape.translate(center.x, center.y + size.y / 2, center.z);
    tapes.push(tape);
  }
  const seam = new BoxGeometry(size.x + 0.012, 0.05, size.z + 0.012);
  seam.rotateY(yaw);
  seam.translate(center.x, center.y + size.y / 2 - 0.12, center.z);
  tapes.push(seam);
}

export function buildBoxStacks(lab, rooms) {
  const { map, world, group } = lab;
  const random = seeded(map.seed + 1);
  const boxes = [];
  const tapes = [];
  const stack = (base, inward) => {
    const yaw = (random() - 0.5) * 0.3;
    const lowYaw = (random() - 0.5) * 0.08;
    const high = base.clone().addScaledVector(inward, 0.18);
    for (const [spot, size, turn] of [[base, BASE, lowYaw], [high, UPPER, yaw]]) {
      const y = spot === base ? size.y / 2 : BASE.y + size.y / 2;
      const center = spot.clone().setY(y);
      stackBox(center, size, turn, boxes, tapes);
      world.add(new BoxCollider(center, size, new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), turn), 'wood'));
    }
  };
  for (const { top, bottom, left, right } of rooms) {
    const corners = [[top, right, -1, 1], [bottom, left, 1, -1], [top, left, 1, 1], [bottom, right, -1, -1]];
    const walled = corners.filter(([row, column, dx, dz]) => lab.kind(row, column + dx) === '#' && lab.kind(row + dz, column) === '#');
    for (const [row, column, dx, dz] of walled.slice(0, 2)) {
      const corner = lab.center(row, column);
      const base = corner.clone().add(new Vector3(dx * CORNER_GAP, 0, dz * CORNER_GAP));
      stack(base, new Vector3(-dx, 0, -dz).normalize());
    }
  }
  const inRoom = (row, column) => rooms.some((room) => row >= room.top - 1 && row <= room.bottom + 1 && column >= room.left - 1 && column <= room.right + 1);
  const { top, bottom, left, right } = lab.lobbyRect;
  const nearLobby = (row, column) => row >= top - 3 && row <= bottom + 1 && column >= left - 2 && column <= right + 2;
  let placed = 0;
  for (let tries = 0; tries < 4000 && placed < map.stacks; tries++) {
    const row = 2 + Math.floor(random() * (map.rows - 4));
    const column = 2 + Math.floor(random() * (map.columns - 4));
    if (inRoom(row, column) || nearLobby(row, column)) continue;
    let open = true;
    for (let dr = -1; dr <= 1 && open; dr++) for (let dc = -1; dc <= 1 && open; dc++) open = lab.kind(row + dr, column + dc) === '.';
    if (!open) continue;
    const angle = random() * Math.PI * 2;
    stack(lab.center(row, column), new Vector3(Math.cos(angle), 0, Math.sin(angle)));
    placed += 1;
  }
  group.add(new Mesh(mergeGeometries(boxes), new MeshLambertMaterial({ color: 0xa47c4b, flatShading: true })));
  group.add(new Mesh(mergeGeometries(tapes), new MeshLambertMaterial({ color: 0x7f5f38, flatShading: true })));
}
