import {
  Group, Mesh, BoxGeometry, SphereGeometry, CylinderGeometry, PlaneGeometry, BufferGeometry, BufferAttribute,
  MeshBasicMaterial, MeshLambertMaterial, BackSide, PointLight, CanvasTexture, SRGBColorSpace, RepeatWrapping, Vector3, Matrix4,
} from 'three';
import { BoxCollider, makeHit } from './physics.js';
import { Bot } from './bots.js';
import { BOTS } from './match.js';
import { lambert, piece, labelTexture } from './craft.js';
import { ModelApe, PaleApe, paleHead, DiamondFred, dressFred, Nurse, SludgeApe, Butcher, Mutation, monsterSkin, modelHead, nurseHead, sludgeHead, burntHead, mutantHead } from './creature.js';
import { MawCreature, Husk, buildMaw, openMaw } from './mimic.js';
import { Angel, stoneSkin, buildAngelHead } from './angel.js';
import { LabDecor } from './labdecor.js';
import { Flashlight } from './flashlight.js';
import { Crawler, crawlerSkin, buildCrawlerHead, snapMandibles } from './crawler.js';
import { Puzzles } from './puzzles.js';
import { mallLayout, FRONT_TOP } from './mall.js';
import { backdoorsLayout } from './staff.js';
import { backroomsLayout, buildBackroomsShell, buildBoxStacks, Walkways } from './backrooms.js';

const CELL = 4;
const WALL_HEIGHT = 4;
const HOLD = 2.1;
const CATCH = 1.35;
const FAST_SHARE = 0.25;
const MUTATION_ESCAPE = 0.5;
const SIGHT_RANGE = 32;
const NEAR_RANGE = 7;
const MEMORY = 4;
export const VOICE_REACH = 10;
export const VOICE_REACHES = { fred: 45 };
export const VOICE_FADE_IN = 2.5;
const STATIC_RANGE = 14;
const STATIC_FULL = 1.6;
const STATIC_MOST = 0.65;
const SCARE_TIME = 2;
const REST_AFTER_CATCH = 3;
const BOT_COUNT = 6;
const BOT_RESPAWN = 5;
const BOT_WANDER_SPEED = 2.4;
const BOT_FLEE_SHARE = 0.7;
const BOT_SCARE_RANGE = 13;
const TEAM_SIZE = 3;
const TEAM_SPEED = 3.4;
const TEAM_RESPAWN = 8;
const TEAM_ARRIVE = 1.0;
const TEAM_DIRECT = 3;
const TEAM_BACK_OFF = 1.5;
const TEAM_BODY = 0.28;
const CENTER_LINE = 0.6;
const TEAM_STUCK = 4;
const MONSTER_FAR = 50;
const CARRY_SPOT = new Vector3(0.16, 0.85, -0.22);
const THINK = 0.25;
const MIMIC_COUNT = 3;
const REVEAL_RANGE = 4.5;
const BOT_REVEAL_RANGE = 2.5;
const OPEN_TIME = 0.9;
const CLOSE_TIME = 1.4;
const WATCH_RANGE = 7;
const HIDE_AWAY = 15;
const PERCH_HEIGHT = 0.7;
const PERCH_WAIT = 2.4;
const GIVE_UP = 5;
const BORED_TIME = 15;
const LAMP_ON = 0xf2f4ee;
const SAFE_GLOW = 0x9fe0a8;
const SAFE_POWER = 8;
const SAFE_REACH = 16;
const FLASH_HOLD = new Vector3(-0.16, -0.17, -0.34);
const LAMP_DIM = 0x3a3c38;
const LAMP_DEAD = 0x0b0b0a;
const FLICKER_SHORTEST = 0.06;
const FLICKER_SPREAD = 0.3;
const FAR_AWAY = 25;
const UP_SETTLE = 0.4;
const STANDING_HEAD = 0.8;
const DOWN = new Vector3(0, -1, 0);
export const VOICES = { ape: 'lib/monster-voice.mp3', fred: 'lib/fred-voice.mp3', pale: 'lib/pale-voice.mp3', nurse: 'lib/nurse-voice.mp3', sludge: 'lib/sludge-voice.mp3', chainsaw: 'lib/chainsaw-idle.mp3', engine: 'lib/chainsaw-engine.mp3', mutation: 'lib/mutation-voice.mp3', mimic: 'lib/mimic-voice.mp3', angel: 'lib/angel-voice.mp3', crawler: 'lib/crawler-voice.mp3' };
const CRAWLER_RUSH = 1.1;
export const IDLE_PACE = 0.5;
export const GRIP = 1.15;
export const GRIPS = { fred: 2.1, crawler: 0.75, angel: 1.4 };
export const FEED_TIME = 0.8;
const DOOR_DEPTH = CELL / 2;
const DOOR_LANE = 0.35;
const DOOR_CLOSE = 1.0;
const X_AXIS = new Vector3(1, 0, 0);
const Z_AXIS = new Vector3(0, 0, 1);
const ANGEL_RUSH = 8;
const ANGEL_CATCH = 1.2;
const VR_VIEW = { tanX: Math.tan(0.92), tanY: Math.tan(0.88) };
const VIEW_MARGIN = 1.12;
const LOOK_POINTS = [[0, 0.2, 0], [0, 1.0, 0], [0, 1.85, 0], [0.42, 1.4, 0], [-0.42, 1.4, 0]];
const RADAR_RANGE = 30;
const RADAR_SIZE = 256;
const PING_FASTEST = 0.12;
const PING_SLOWEST = 1.5;
const POUCH_REACH = 0.14;
const SCREEN_HOLD = new Vector3(0.13, -0.16, -0.36);

function buildGrid(map) {
  if (map.layout === 'mall') return mallLayout(map);
  if (map.layout === 'backdoors') return backdoorsLayout(map);
  if (map.layout === 'backrooms') return backroomsLayout(map);
  const grid = Array.from({ length: map.rows }, () => Array(map.columns).fill('#'));
  for (const row of map.corridorRows) for (let column = 1; column < map.columns - 1; column++) grid[row][column] = '.';
  for (const column of map.corridorColumns) for (let row = 1; row < map.rows - 1; row++) grid[row][column] = '.';
  const rooms = [];
  map.blockRows.forEach(([top, bottom], blockRow) => {
    map.blockColumns.forEach(([left, right], blockColumn) => {
      const lobby = blockRow === map.lobbyBlock[0] && blockColumn === map.lobbyBlock[1];
      for (let row = top + 1; row < bottom; row++) {
        for (let column = left + 1; column < right; column++) grid[row][column] = lobby ? 'L' : '.';
      }
      const middleRow = Math.floor((top + bottom) / 2);
      const middleColumn = Math.floor((left + right) / 2);
      if (lobby) {
        grid[top][middleColumn] = 'D';
        return;
      }
      if ((blockRow + blockColumn) % 2 === 0) {
        grid[top][middleColumn - 1] = '.';
        grid[bottom][middleColumn + 1] = '.';
        grid[middleRow][left] = '.';
      } else {
        grid[middleRow][left] = '.';
        grid[middleRow - 1][right] = '.';
        grid[bottom][middleColumn] = '.';
      }
      if ((blockRow * 3 + blockColumn) % 3 === 1) grid[middleRow][middleColumn] = '#';
      rooms.push({ top, bottom, left, right });
    });
  });
  const [lobbyTop, lobbyBottom] = map.blockRows[map.lobbyBlock[0]];
  const [lobbyLeft, lobbyRight] = map.blockColumns[map.lobbyBlock[1]];
  const lobby = { top: lobbyTop, bottom: lobbyBottom, left: lobbyLeft, right: lobbyRight };
  return { grid, rooms, lobby, corridorRows: map.corridorRows, corridorColumns: map.corridorColumns, court: null };
}

function wallRectangles(grid, map) {
  const used = grid.map((row) => row.map(() => false));
  const rectangles = [];
  for (let row = 0; row < map.rows; row++) {
    for (let column = 0; column < map.columns; column++) {
      if (grid[row][column] !== '#' || used[row][column]) continue;
      let width = 1;
      while (column + width < map.columns && grid[row][column + width] === '#' && !used[row][column + width]) width++;
      let height = 1;
      const rowFree = (r) => {
        for (let c = column; c < column + width; c++) if (grid[r][c] !== '#' || used[r][c]) return false;
        return true;
      };
      while (row + height < map.rows && rowFree(row + height)) height++;
      for (let r = row; r < row + height; r++) for (let c = column; c < column + width; c++) used[r][c] = true;
      rectangles.push({ row, column, width, height });
    }
  }
  return rectangles;
}

function mergeBoxes(boxes) {
  const parts = boxes.map(({ center, size }) => new BoxGeometry(size.x, size.y, size.z).translate(center.x, center.y, center.z).toNonIndexed());
  const merged = new BufferGeometry();
  for (const name of ['position', 'normal']) {
    const total = parts.reduce((sum, part) => sum + part.attributes[name].array.length, 0);
    const array = new Float32Array(total);
    let at = 0;
    for (const part of parts) {
      array.set(part.attributes[name].array, at);
      at += part.attributes[name].array.length;
    }
    merged.setAttribute(name, new BufferAttribute(array, 3));
  }
  for (const part of parts) part.dispose();
  merged.computeBoundingSphere();
  return merged;
}

function tileTexture(base, line, tiles) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  context.fillStyle = base;
  context.fillRect(0, 0, 128, 128);
  context.strokeStyle = line;
  context.lineWidth = 3;
  for (let i = 0; i <= tiles; i++) {
    const at = (i * 128) / tiles;
    context.beginPath();
    context.moveTo(at, 0);
    context.lineTo(at, 128);
    context.moveTo(0, at);
    context.lineTo(128, at);
    context.stroke();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  return texture;
}

export class Lab {
  constructor({ scene, world, sound, map }) {
    this.map = map;
    this.scene = scene;
    this.world = world;
    this.sound = sound;
    this.active = false;
    this.built = false;
    this.events = {};
    this.botsOn = true;
    this.bots = [];
    this.playerSpeed = 0;
  }

  center(row, column) {
    return new Vector3(this.map.origin.x + (column - this.map.columns / 2 + 0.5) * CELL, 0, this.map.origin.z + (row - this.map.rows / 2 + 0.5) * CELL);
  }

  cellOf(point) {
    return {
      row: Math.floor((point.z - this.map.origin.z) / CELL + this.map.rows / 2),
      column: Math.floor((point.x - this.map.origin.x) / CELL + this.map.columns / 2),
    };
  }

  kind(row, column) {
    return this.grid[row]?.[column] ?? '#';
  }

  doorFront(point) {
    const { row, column } = this.cellOf(point);
    if (this.kind(row, column) !== 'D' || this.inLobby(point)) return null;
    const door = this.center(row, column);
    const { top, bottom, left, right } = this.lobbyRect;
    const inward = this.center((top + bottom) / 2, (left + right) / 2).sub(door).setY(0).normalize();
    return door.addScaledVector(inward, -CELL);
  }

  inLobby(point) {
    const { row, column } = this.cellOf(point);
    const kind = this.kind(row, column);
    if (kind !== 'D') return kind === 'L';
    const door = this.center(row, column);
    const { top, bottom, left, right } = this.lobbyRect;
    const inside = this.center((top + bottom) / 2, (left + right) / 2).sub(door);
    return (point.x - door.x) * inside.x + (point.z - door.z) * inside.z > 0;
  }

  open(row, column, lobbyAllowed) {
    const kind = this.kind(row, column);
    return kind === '.' || (lobbyAllowed && (kind === 'L' || kind === 'D'));
  }

  field(from, lobbyAllowed) {
    const distances = new Int16Array(this.map.rows * this.map.columns).fill(-1);
    const start = this.cellOf(from);
    if (!this.open(start.row, start.column, true)) return distances;
    const queue = [start.row * this.map.columns + start.column];
    distances[queue[0]] = 0;
    for (let i = 0; i < queue.length; i++) {
      const index = queue[i];
      const row = Math.floor(index / this.map.columns);
      const column = index % this.map.columns;
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const r = row + dr;
        const c = column + dc;
        if (!this.open(r, c, lobbyAllowed)) continue;
        const next = r * this.map.columns + c;
        if (distances[next] >= 0) continue;
        distances[next] = distances[index] + 1;
        queue.push(next);
      }
    }
    return distances;
  }

  clearLine(from, to, lobbyAllowed, furnitureClear = false) {
    const length = Math.hypot(to.x - from.x, to.z - from.z);
    const steps = Math.max(1, Math.ceil(length / 0.5));
    const point = new Vector3();
    for (let i = 0; i <= steps; i++) {
      point.lerpVectors(from, to, i / steps);
      for (const [dx, dz] of [[0.6, 0.6], [-0.6, 0.6], [0.6, -0.6], [-0.6, -0.6]]) {
        const { row, column } = this.cellOf(point.clone().add(new Vector3(dx, 0, dz)));
        if (!this.open(row, column, lobbyAllowed) && !(furnitureClear && this.kind(row, column) === 'F')) return false;
      }
    }
    return true;
  }

  findDoors(blocks) {
    this.doorAt = new Map();
    for (const { top, bottom, left, right } of blocks) {
      const walls = [];
      for (let column = left + 1; column < right; column++) walls.push([top, column, Z_AXIS], [bottom, column, Z_AXIS]);
      for (let row = top + 1; row < bottom; row++) walls.push([row, left, X_AXIS], [row, right, X_AXIS]);
      for (const [row, column, through] of walls) {
        if (this.kind(row, column) === '#') continue;
        this.doorAt.set(row * this.map.columns + column, { center: this.center(row, column), through });
      }
    }
  }

  throughDoor(position, aim) {
    const length = Math.hypot(aim.x - position.x, aim.z - position.z);
    const steps = Math.max(1, Math.ceil(length / 0.5));
    const point = new Vector3();
    for (let i = 0; i <= steps; i++) {
      point.lerpVectors(position, aim, i / steps);
      const { row, column } = this.cellOf(point);
      const door = this.doorAt.get(row * this.map.columns + column);
      if (!door) continue;
      const offset = position.clone().sub(door.center).setY(0);
      const along = offset.dot(door.through);
      const sideways = offset.clone().addScaledVector(door.through, -along).length();
      if (Math.abs(along) <= DOOR_DEPTH) {
        const ahead = Math.sign(aim.clone().sub(door.center).dot(door.through)) || 1;
        return door.center.clone().addScaledVector(door.through, ahead * (DOOR_DEPTH + 1));
      }
      const entrance = door.center.clone().addScaledVector(door.through, Math.sign(along) * (DOOR_DEPTH + 0.6));
      if (sideways > DOOR_LANE && Math.hypot(entrance.x - position.x, entrance.z - position.z) > DOOR_CLOSE) return entrance;
      if (sideways > DOOR_LANE) return door.center.clone().addScaledVector(door.through, -Math.sign(along) * (DOOR_DEPTH + 1));
      return aim.clone();
    }
    return aim.clone();
  }

  heading(position, goal, distances, lobbyAllowed) {
    const front = this.doorFront(goal);
    if (front && Math.hypot(front.x - position.x, front.z - position.z) < CELL) return goal.clone().sub(position).setY(0).normalize();
    if (!distances || this.clearLine(position, front ?? goal, lobbyAllowed)) return this.throughDoor(position, front ?? goal).sub(position).setY(0).normalize();
    const { row, column } = this.cellOf(position);
    let best = null;
    let bestDistance = distances[row * this.map.columns + column];
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const r = row + dr;
      const c = column + dc;
      if (!this.open(r, c, lobbyAllowed)) continue;
      const distance = distances[r * this.map.columns + c];
      if (distance >= 0 && (bestDistance < 0 || distance < bestDistance)) {
        bestDistance = distance;
        best = this.center(r, c);
      }
    }
    if (!best) best = this.center(row, column);
    return this.throughDoor(position, best).sub(position).setY(0).normalize();
  }

  randomCell(lobbyAllowed = false) {
    for (;;) {
      const row = Math.floor(Math.random() * this.map.rows);
      const column = Math.floor(Math.random() * this.map.columns);
      if (this.kind(row, column) === '.' || (lobbyAllowed && this.kind(row, column) === 'L')) return this.center(row, column);
    }
  }

  buildShell(grid, rooms, lobby, width, depth) {
    const floorTexture = tileTexture(...this.map.floor);
    floorTexture.repeat.set(this.map.columns, this.map.rows);
    const floor = new Mesh(new PlaneGeometry(width, depth), new MeshLambertMaterial({ map: floorTexture }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.copy(this.map.origin);
    this.group.add(floor);
    this.world.add(new BoxCollider(this.map.origin.clone().setY(-0.25), new Vector3(width, 0.5, depth), undefined, 'metal'));

    const ceilingTexture = tileTexture(...this.map.ceiling);
    ceilingTexture.repeat.set(this.map.columns, this.map.rows);
    this.ceilingMaterial = new MeshLambertMaterial({ map: ceilingTexture, emissiveMap: ceilingTexture });
    const ceiling = new Mesh(new PlaneGeometry(width, depth), this.ceilingMaterial);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.copy(this.map.origin).setY(this.height);
    this.group.add(ceiling);
    this.world.add(new BoxCollider(this.map.origin.clone().setY(this.height + 0.25), new Vector3(width, 0.5, depth), undefined, 'metal'));

    const walls = [];
    const bands = [];
    for (const { row, column, width: cells, height: tall } of wallRectangles(grid, this.map)) {
      const corner = this.center(row, column).sub(new Vector3(CELL / 2, 0, CELL / 2));
      const size = new Vector3(cells * CELL, this.height, tall * CELL);
      const center = corner.add(new Vector3(size.x / 2, this.height / 2, size.z / 2));
      walls.push({ center, size });
      bands.push({ center: center.clone().setY(1.1), size: new Vector3(size.x + 0.04, 0.22, size.z + 0.04) });
      bands.push({ center: center.clone().setY(0.08), size: new Vector3(size.x + 0.03, 0.16, size.z + 0.03) });
      this.world.add(new BoxCollider(center, size, undefined, 'metal'));
    }
    this.group.add(new Mesh(mergeBoxes(walls), new MeshLambertMaterial({ color: this.map.wall })));
    this.group.add(new Mesh(mergeBoxes(bands), new MeshLambertMaterial({ color: this.map.band })));

    const lamps = [];
    const alarms = [];
    const inside = (row, column) => [...rooms, lobby].some((room) => row > room.top && row < room.bottom && column > room.left && column < room.right);
    for (let row = 0; row < this.map.rows; row++) {
      for (let column = 0; column < this.map.columns; column++) {
        if (grid[row][column] === '#') continue;
        const spot = this.center(row, column).setY((inside(row, column) ? this.roomHeight : this.height) - 0.03);
        if ((row + column) % 7 === 0) alarms.push({ center: spot, size: new Vector3(0.35, 0.06, 0.35) });
        else if ((row + column) % 2 === 0) lamps.push({ center: spot, size: new Vector3(1.6, 0.06, 0.4) });
      }
    }
    this.lampMaterial = new MeshBasicMaterial({ color: LAMP_ON });
    this.flickerTimer = 0;
    this.group.add(new Mesh(mergeBoxes(lamps), this.lampMaterial));
    this.group.add(new Mesh(mergeBoxes(alarms), new MeshBasicMaterial({ color: 0xc81e1e })));
  }

  build() {
    this.built = true;
    const { grid, rooms, lobby, corridorRows, corridorColumns, corridorRuns, court } = buildGrid(this.map);
    this.grid = grid;
    this.lobbyRect = lobby;
    this.height = this.map.height ?? WALL_HEIGHT;
    this.roomHeight = court ? FRONT_TOP : this.height;
    this.group = new Group();
    this.group.visible = false;
    this.scene.add(this.group);
    const width = this.map.columns * CELL;
    const depth = this.map.rows * CELL;

    if (this.map.layout === 'backrooms') {
      buildBackroomsShell(this, { grid, lobby });
      this.walkways = new Walkways(this);
    } else this.buildShell(grid, rooms, lobby, width, depth);

    this.decor = new LabDecor(this, {
      cell: CELL,
      rooms,
      lobby,
      corridorRows,
      corridorColumns,
      corridorRuns,
      wallHeight: this.height,
      roomHeight: this.roomHeight,
      court,
      hazard: new MeshLambertMaterial({ map: this.hazardTexture() }),
      map: this.map,
    });

    const { top: lobbyTop, bottom: lobbyBottom, left: lobbyLeft, right: lobbyRight } = lobby;
    const lobbyWidth = (lobbyRight - lobbyLeft - 1) * CELL;
    const lobbyDepth = (lobbyBottom - lobbyTop - 1) * CELL;
    const lobbyMiddle = this.center((lobbyTop + lobbyBottom) / 2, (lobbyLeft + lobbyRight) / 2);
    const safeFloor = new Mesh(new PlaneGeometry(lobbyWidth, lobbyDepth), new MeshLambertMaterial({ color: 0x3f7a4c }));
    safeFloor.rotation.x = -Math.PI / 2;
    safeFloor.position.copy(lobbyMiddle).setY(0.01);
    this.group.add(safeFloor);
    const door = this.center(lobbyTop, Math.floor((lobbyLeft + lobbyRight) / 2));
    const stripe = new Mesh(new PlaneGeometry(CELL, 0.4), new MeshLambertMaterial({ map: this.hazardTexture() }));
    stripe.rotation.x = -Math.PI / 2;
    stripe.position.copy(door).add(new Vector3(0, 0.012, CELL / 2 - 0.2));
    this.group.add(stripe);
    this.lobbySpot = this.center(lobbyBottom - 2, Math.floor((lobbyLeft + lobbyRight) / 2));
    this.safeLight = new PointLight(SAFE_GLOW, SAFE_POWER, SAFE_REACH, 1.4);
    this.safeLight.position.copy(lobbyMiddle).setY(this.roomHeight - 0.6);
    this.safeLight.visible = false;
    this.group.add(this.safeLight);
    this.flashlight = new Flashlight(this.scene);
    this.doorSpot = door;

    const backWall = this.center(lobbyBottom, Math.floor((lobbyLeft + lobbyRight) / 2)).add(new Vector3(0, 0, -CELL / 2));
    const sign = new Mesh(new PlaneGeometry(3, 0.6), new MeshBasicMaterial({ map: labelTexture('SAFE ROOM', 80, 1000, 200, '#1d3b24') }));
    sign.position.copy(backWall).add(new Vector3(0, 2.9, -0.01));
    sign.rotation.y = Math.PI;
    this.group.add(sign);
    const edge = new MeshBasicMaterial({ color: 0x3a3d40 });
    this.botButtonFace = new MeshBasicMaterial({ map: this.botLabel() });
    this.botButton = new Mesh(new BoxGeometry(0.7, 0.32, 0.1), [edge, edge, edge, edge, edge, this.botButtonFace]);
    this.botButton.position.copy(backWall).add(new Vector3(0, 1.5, -0.05));
    this.group.add(this.botButton);
    this.pressed = false;

    this.rooms = rooms;
    this.groundHit = makeHit();
    this.teamHit = makeHit();
    this.findDoors([...rooms, lobby]);
    if (this.map.perches === 'boxes') buildBoxStacks(this, rooms);
    else if (this.map.perches !== false) this.buildPerches();
    this.ape = this.map.monster === 'fred' ? { kind: 'fred', body: new DiamondFred(this.scene) } : { kind: 'ape', body: new ModelApe(this.scene) };
    this.ape.body.show(false);
    const skin = monsterSkin();
    this.mimics = BOTS.slice(BOT_COUNT, BOT_COUNT + MIMIC_COUNT).map((entry) => {
      const body = new MawCreature(this.scene);
      body.show(false);
      return { kind: 'mimic', body, husk: new Husk(this.scene, entry.color, skin) };
    });
    this.angel = { kind: 'angel', body: new Angel(this.scene) };
    this.angel.body.show(false);
    this.crawler = { kind: 'crawler', body: new Crawler(this.scene), rush: CRAWLER_RUSH };
    this.pale = { kind: 'pale', body: new PaleApe(this.scene) };
    this.pale.body.show(false);
    this.sludge = { kind: 'sludge', body: new SludgeApe(this.scene) };
    this.sludge.body.show(false);
    this.butcher = { kind: 'chainsaw', body: new Butcher(this.scene) };
    this.butcher.body.show(false);
    this.mutation = { kind: 'mutation', body: new Mutation(this.scene), escape: MUTATION_ESCAPE };
    this.mutation.body.show(false);
    this.hunters = [this.ape, this.pale, this.sludge, this.butcher, this.mutation, ...this.mimics, this.angel, this.crawler];
    if (this.map.starts.nurse) {
      this.nurse = { kind: 'nurse', body: new Nurse(this.scene) };
      this.nurse.body.show(false);
      this.hunters.push(this.nurse);
    }
    this.clips = {};
    this.bots = BOTS.slice(0, BOT_COUNT).map((entry, index) => {
      const bot = new Bot(this.scene, entry.name, entry.color);
      bot.gun.group.visible = false;
      return { bot, index, state: 'waiting', timer: 0, goal: null, flee: false };
    });
    this.buildOverlay();
    this.buildRadar();
    this.puzzles = new Puzzles(this);
  }

  buildPerches() {
    const wood = lambert(0x8a6a44);
    const dark = lambert(0x5e4630);
    const boxes = [];
    const edges = [];
    for (const { top, bottom, left, right } of this.rooms) {
      for (const [row, column, dx, dz] of [[top + 1, right - 1, 1, -1], [bottom - 1, left + 1, -1, 1]]) {
        const corner = this.center(row, column).add(new Vector3(dx * 1.0, 0, dz * 1.0));
        const high = corner.clone().add(new Vector3(dx * 0.2, 0, dz * 0.2));
        for (const [middle, size, y] of [[corner, new Vector3(1.5, 0.95, 1.5), 0.475], [high, new Vector3(1.05, 0.85, 1.05), 1.375]]) {
          const center = middle.clone().setY(y);
          boxes.push({ center, size });
          edges.push({ center: center.clone().setY(y + size.y / 2 - 0.04), size: new Vector3(size.x + 0.03, 0.08, size.z + 0.03) });
          edges.push({ center: center.clone().setY(y - size.y / 2 + 0.04), size: new Vector3(size.x + 0.03, 0.08, size.z + 0.03) });
          this.world.add(new BoxCollider(center, size, undefined, 'wood'));
        }
      }
    }
    this.group.add(new Mesh(mergeBoxes(boxes), wood));
    this.group.add(new Mesh(mergeBoxes(edges), dark));
  }

  runFlashlight(head, turn, hands, vrButtons) {
    const hand = hands[this.radarHand === 0 ? 1 : 0];
    if (vrButtons && hand) this.flashlight.hold(hand.position, hand.turn);
    else this.flashlight.aimFrom(head, turn, FLASH_HOLD);
  }

  flicker(dt) {
    if (!this.map.flicker || this.dark) return;
    this.flickerTimer -= dt;
    if (this.flickerTimer > 0) return;
    this.flickerTimer = FLICKER_SHORTEST + Math.random() * FLICKER_SPREAD;
    this.lampMaterial.color.setHex(Math.random() < this.map.flicker ? LAMP_DIM : LAMP_ON);
  }

  farCell(from) {
    for (let tries = 0; tries < 40; tries++) {
      const cell = this.randomCell();
      if (Math.hypot(cell.x - from.x, cell.z - from.z) > FAR_AWAY) return cell;
    }
    return this.randomCell();
  }

  hideSpot(avoid) {
    for (let tries = 0; tries < 60; tries++) {
      const { top, bottom, left, right } = this.rooms[Math.floor(Math.random() * this.rooms.length)];
      const row = top + 2 + Math.floor(Math.random() * Math.max(1, bottom - top - 3));
      const column = left + 2 + Math.floor(Math.random() * Math.max(1, right - left - 3));
      if (this.kind(row, column) !== '.') continue;
      const spot = this.center(row, column);
      if (avoid && Math.hypot(spot.x - avoid.x, spot.z - avoid.z) < HIDE_AWAY) continue;
      if (this.mimics.some((mimic) => mimic.spot && mimic.spot.distanceTo(spot) < 8)) continue;
      return spot;
    }
    return this.randomCell();
  }

  awake(hunter) {
    if (hunter.off) return false;
    return hunter.kind === 'ape' || hunter.kind === 'fred' || hunter.state !== 'hidden';
  }

  buildRadar() {
    this.radar = new Group();
    this.radar.visible = false;
    this.scene.add(this.radar);
    piece(this.radar, new BoxGeometry(0.13, 0.03, 0.17), lambert(0x2b3133), 0, 0, 0);
    piece(this.radar, new BoxGeometry(0.135, 0.012, 0.03), lambert(0x4a5458), 0, 0.012, 0.075);
    const antenna = piece(this.radar, new CylinderGeometry(0.004, 0.006, 0.09, 6), lambert(0x4a5458), 0.05, 0.02, -0.1);
    antenna.rotation.x = -0.6;
    this.radarCanvas = document.createElement('canvas');
    this.radarCanvas.width = RADAR_SIZE;
    this.radarCanvas.height = RADAR_SIZE;
    this.radarTexture = new CanvasTexture(this.radarCanvas);
    this.radarTexture.colorSpace = SRGBColorSpace;
    const screen = new Mesh(new PlaneGeometry(0.11, 0.11), new MeshBasicMaterial({ map: this.radarTexture }));
    screen.rotation.x = -Math.PI / 2;
    screen.position.set(0, 0.0155, -0.012);
    this.radar.add(screen);
    this.radar.traverse((part) => {
      if (!part.isMesh) return;
      part.material.transparent = true;
      part.material.depthTest = false;
      part.renderOrder = part === screen ? 1002 : 1001;
    });
    this.radarHand = null;
    this.radarSweep = 0;
    this.radarPing = 0;
    this.radarFlash = 0;
    this.thumbHeld = [false, false];
    this.gripHeld = [false, false];
    this.radarGripped = false;
  }

  toggleRadar(side) {
    this.radarGripped = false;
    this.radarHand = this.radarHand === side ? null : side;
    this.radar.visible = this.radarHand !== null;
    this.sound.click();
  }

  runRadar(dt, head, turn, hands, vrButtons) {
    if (vrButtons) {
      hands.forEach((hand, side) => {
        const pressed = Boolean(hand?.thumb);
        if (pressed && !this.thumbHeld[side]) this.toggleRadar(side);
        this.thumbHeld[side] = pressed;
        const gripping = (hand?.squeeze ?? 0) > 0.5;
        const pouch = hand?.pouches?.[side];
        if (gripping && !this.gripHeld[side] && pouch && hand.position.distanceTo(pouch) < POUCH_REACH) {
          this.radarHand = side;
          this.radarGripped = true;
          this.sound.click();
        }
        if (!gripping && this.radarGripped && this.radarHand === side) {
          this.radarHand = null;
          this.radarGripped = false;
        }
        this.gripHeld[side] = gripping;
      });
    }
    const hand = this.radarHand === null ? null : hands[this.radarHand];
    if (!hand) {
      this.radar.visible = false;
      return;
    }
    this.radar.visible = true;
    const forward = new Vector3(0, 0, -1).applyQuaternion(turn).setY(0).normalize();
    const right = new Vector3(-forward.z, 0, forward.x);
    const holder = vrButtons ? hand.position.clone() : head.clone().add(SCREEN_HOLD.clone().applyQuaternion(turn));
    const facing = head.clone().sub(holder).normalize();
    const top = forward.clone().addScaledVector(facing, -forward.dot(facing)).normalize();
    const back = top.clone().negate();
    const side = new Vector3().crossVectors(facing, back);
    this.radar.position.copy(holder).addScaledVector(facing, 0.03);
    this.radar.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(side, facing, back));

    const blips = this.hunters.filter((hunter) => this.awake(hunter)).map((hunter) => {
      const offset = hunter.body.position.clone().sub(head).setY(0);
      return { across: offset.dot(right), ahead: offset.dot(forward), distance: offset.length() };
    });
    const distance = Math.min(...blips.map((blip) => blip.distance));
    this.radarSweep = (this.radarSweep + dt * Math.PI) % (Math.PI * 2);
    this.radarPing -= dt;
    this.radarFlash = Math.max(0, this.radarFlash - dt * 3);
    if (this.radarPing <= 0) {
      const closeness = Math.max(0, 1 - distance / RADAR_RANGE);
      this.radarPing = PING_SLOWEST - (PING_SLOWEST - PING_FASTEST) * closeness;
      this.radarFlash = 1;
      this.sound.ping(hand.position, closeness);
    }
    this.drawRadar(blips, distance);
  }

  drawRadar(blips, distance) {
    const context = this.radarCanvas.getContext('2d');
    const middle = RADAR_SIZE / 2;
    const radius = middle - 10;
    context.fillStyle = '#04140a';
    context.fillRect(0, 0, RADAR_SIZE, RADAR_SIZE);
    context.strokeStyle = '#1f6b3a';
    context.lineWidth = 2;
    for (const ring of [1 / 3, 2 / 3, 1]) {
      context.beginPath();
      context.arc(middle, middle, radius * ring, 0, Math.PI * 2);
      context.stroke();
    }
    context.beginPath();
    context.moveTo(middle, middle - radius);
    context.lineTo(middle, middle + radius);
    context.moveTo(middle - radius, middle);
    context.lineTo(middle + radius, middle);
    context.stroke();
    context.strokeStyle = 'rgba(80, 230, 130, 0.8)';
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(middle, middle);
    context.lineTo(middle + Math.sin(this.radarSweep) * radius, middle - Math.cos(this.radarSweep) * radius);
    context.stroke();
    context.fillStyle = '#7dffa8';
    context.beginPath();
    context.moveTo(middle, middle - 9);
    context.lineTo(middle - 7, middle + 6);
    context.lineTo(middle + 7, middle + 6);
    context.fill();
    for (const blip of blips) {
      const reach = Math.min(1, blip.distance / RADAR_RANGE);
      const angle = Math.atan2(blip.across, blip.ahead);
      const x = middle + Math.sin(angle) * reach * radius;
      const y = middle - Math.cos(angle) * reach * radius;
      context.fillStyle = blip.distance > RADAR_RANGE ? 'rgba(255, 70, 50, 0.45)' : `rgba(255, ${70 + this.radarFlash * 120}, 50, ${0.6 + this.radarFlash * 0.4})`;
      context.beginPath();
      context.arc(x, y, 9 + this.radarFlash * 6, 0, Math.PI * 2);
      context.fill();
    }
    context.fillStyle = '#7dffa8';
    context.font = 'bold 26px "Courier New", monospace';
    context.textAlign = 'right';
    context.textBaseline = 'top';
    context.fillText(`${Math.round(distance)} m`, RADAR_SIZE - 10, 8);
    this.radarTexture.needsUpdate = true;
  }

  hazardTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 32;
    const context = canvas.getContext('2d');
    context.fillStyle = '#e6c229';
    context.fillRect(0, 0, 256, 32);
    context.fillStyle = '#151515';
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

  botLabel() {
    return labelTexture(this.botsOn ? 'BOTS: ON' : 'BOTS: OFF', 70, 512, 230, this.botsOn ? '#1d3b24' : '#3b1d1d');
  }

  buildOverlay() {
    this.overlay = new Group();
    this.overlay.visible = false;
    this.scene.add(this.overlay);
    this.staticCanvas = document.createElement('canvas');
    this.staticCanvas.width = 128;
    this.staticCanvas.height = 128;
    this.staticPixels = this.staticCanvas.getContext('2d').createImageData(128, 128);
    this.staticTexture = new CanvasTexture(this.staticCanvas);
    this.staticTexture.wrapS = RepeatWrapping;
    this.staticTexture.wrapT = RepeatWrapping;
    this.staticTexture.repeat.set(1.6, 1.3);
    this.staticMaterial = new MeshBasicMaterial({
      map: this.staticTexture, alphaMap: this.edgeTexture(0.3, 1), transparent: true, opacity: 0, depthTest: false, depthWrite: false,
    });
    this.staticPlane = new Mesh(new PlaneGeometry(0.62, 0.5), this.staticMaterial);
    this.staticPlane.position.z = -0.2;
    this.staticPlane.renderOrder = 1000;
    this.overlay.add(this.staticPlane);
    this.vignetteMaterial = new MeshBasicMaterial({
      color: 0x2a0000, alphaMap: this.edgeTexture(0, 1), transparent: true, opacity: 0, depthTest: false, depthWrite: false,
    });
    const vignette = new Mesh(new PlaneGeometry(0.62, 0.5), this.vignetteMaterial);
    vignette.position.z = -0.201;
    vignette.renderOrder = 999;
    this.overlay.add(vignette);
    const { head, ready } = modelHead();
    this.scareHead = head;
    head.scale.setScalar(1.3);
    head.visible = false;
    ready.then(() => this.onTop(head));
    const fred = modelHead(dressFred);
    this.scareFred = fred.head;
    fred.head.scale.setScalar(1.3);
    fred.head.visible = false;
    fred.ready.then(() => this.onTop(fred.head));
    this.overlay.add(head);
    this.overlay.add(fred.head);
    const pale = paleHead();
    this.scarePale = pale.head;
    const nurse = nurseHead();
    this.scareNurse = nurse.head;
    const sludge = sludgeHead();
    this.scareSludge = sludge.head;
    const burnt = burntHead();
    this.scareBurnt = burnt.head;
    const mutant = mutantHead();
    this.scareMutant = mutant.head;
    this.scareJaws = [nurse.jaw, burnt.jaw, mutant.jaw];
    mutant.head.scale.setScalar(1.35);
    mutant.head.visible = false;
    this.onTop(mutant.head);
    this.overlay.add(mutant.head);
    burnt.head.scale.setScalar(1.3);
    burnt.head.visible = false;
    this.onTop(burnt.head);
    this.overlay.add(burnt.head);
    sludge.head.scale.setScalar(1.3);
    sludge.head.visible = false;
    sludge.ready.then(() => this.onTop(sludge.head));
    this.overlay.add(sludge.head);
    nurse.head.scale.setScalar(1.3);
    nurse.head.visible = false;
    this.onTop(nurse.head);
    this.overlay.add(nurse.head);
    pale.head.scale.setScalar(1.3);
    pale.head.visible = false;
    pale.ready.then(() => this.onTop(pale.head));
    this.overlay.add(pale.head);
    const { maw, lips } = buildMaw(monsterSkin());
    this.scareMaw = maw;
    this.scareLips = lips;
    maw.scale.setScalar(0.95);
    maw.rotation.y = Math.PI;
    maw.visible = false;
    this.onTop(maw);
    const angelFace = buildAngelHead(stoneSkin());
    this.scareFace = angelFace.head;
    angelFace.closed.visible = false;
    angelFace.head.scale.setScalar(2.9);
    angelFace.head.visible = false;
    this.onTop(angelFace.head);
    this.overlay.add(angelFace.head);
    const bug = buildCrawlerHead(crawlerSkin());
    this.scareBug = bug.head;
    this.scareMandibles = bug.mandibles;
    bug.head.scale.setScalar(1.5);
    bug.head.visible = false;
    this.onTop(bug.head);
    this.overlay.add(bug.head);
    this.overlay.add(maw);
    this.blackout = new Mesh(new SphereGeometry(3, 16, 12), new MeshBasicMaterial({ color: 0x000000, side: BackSide, depthTest: false, transparent: true }));
    this.blackout.renderOrder = 900;
    this.blackout.visible = false;
    this.overlay.add(this.blackout);
  }

  onTop(model) {
    model.traverse((part) => {
      part.renderOrder = 950;
      if (part.material) part.material.transparent = true;
    });
  }

  edgeTexture(middle, edge) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const context = canvas.getContext('2d');
    const gradient = context.createRadialGradient(64, 64, 10, 64, 64, 56);
    const shade = (amount) => {
      const level = Math.round(amount * 255);
      return `rgb(${level}, ${level}, ${level})`;
    };
    gradient.addColorStop(0, shade(middle));
    gradient.addColorStop(1, shade(edge));
    context.fillStyle = gradient;
    context.fillRect(0, 0, 128, 128);
    return new CanvasTexture(canvas);
  }

  drawStatic(amount, scared) {
    const pixels = this.staticPixels.data;
    for (let i = 0; i < pixels.length; i += 4) {
      const value = Math.random() * 255;
      pixels[i] = Math.min(255, value * (scared ? 1.2 : 1) + 50);
      pixels[i + 1] = value * (scared ? 0.18 : 0.28);
      pixels[i + 2] = value * (scared ? 0.18 : 0.26);
      pixels[i + 3] = 255;
    }
    this.staticCanvas.getContext('2d').putImageData(this.staticPixels, 0, 0);
    this.staticTexture.needsUpdate = true;
    this.staticMaterial.opacity = amount;
    this.vignetteMaterial.opacity = Math.min(1, amount * 1.6);
  }

  enter(dark = false, puzzles = false, team = false) {
    if (!this.built) this.build();
    this.dark = dark;
    this.lampMaterial.color.setHex(dark ? LAMP_DEAD : LAMP_ON);
    this.ceilingMaterial.emissive.setHex(dark ? 0 : this.map.ceilingGlow ?? 0);
    this.decor.setLights(!dark);
    this.safeLight.visible = dark;
    this.flashlight.on = dark;
    this.active = true;
    this.group.visible = true;
    this.overlay.visible = true;
    this.scare = null;
    this.monsterRest = 0;
    this.lastRig = null;
    this.playerSpeed = 0;
    this.perchTime = 0;
    this.upTime = 0;
    for (const hunter of this.hunters) Object.assign(hunter, { goal: null, target: null, memory: 0, lastSeen: null, think: 0, field: null, home: null, bored: 0 });
    this.ape.body.place(this.center(...this.map.starts.ape), Math.PI);
    this.angel.body.place(this.center(...this.map.starts.angel), 0);
    this.crawler.body.place(this.center(...this.map.starts.crawler), Math.PI);
    this.pale.body.place(this.center(...this.map.starts.pale), 0);
    this.nurse?.body.place(this.center(...this.map.starts.nurse), 0);
    this.sludge.body.place(this.center(...this.map.starts.sludge), Math.PI);
    this.butcher.body.place(this.center(...this.map.starts.chainsaw), 0);
    this.mutation.body.place(this.center(...this.map.starts.mutation), 0);
    this.angel.body.pose('weep');
    this.angel.moving = false;
    for (const mimic of this.mimics) mimic.spot = null;
    for (const mimic of this.mimics) this.disguise(mimic, this.hideSpot(this.lobbySpot));
    this.puzzleMode = puzzles;
    this.botButton.visible = !puzzles;
    for (const hunter of this.hunters) {
      hunter.off = (puzzles || Boolean(this.map.monster)) && hunter !== this.ape;
      if (!hunter.off) continue;
      hunter.body.show(false);
      if (hunter.husk) hunter.husk.root.visible = false;
    }
    if (puzzles) {
      for (const entry of this.bots) {
        entry.bot.root.visible = false;
        entry.bot.alive = false;
      }
      this.puzzles.start(team);
      this.startRun();
    } else {
      this.setBots(this.botsOn);
      this.events.teleport = { spot: this.lobbySpot.clone(), facing: 0 };
    }
    this.radarHand = null;
    this.radarGripped = false;
    this.radar.visible = false;
  }

  disguise(mimic, spot) {
    mimic.state = 'hidden';
    mimic.spot = spot;
    mimic.clock = 0;
    mimic.wander = null;
    mimic.wanderThink = 0;
    mimic.husk.place(spot, Math.random() * Math.PI * 2);
    mimic.husk.open = 0;
    mimic.husk.look = 0;
    mimic.husk.update(0);
    mimic.body.show(false);
    this.silence(mimic);
  }

  silence(hunter) {
    if (hunter.voice) this.sound.stopLoop(hunter.voice);
    if (hunter.engine) this.sound.stopLoop(hunter.engine);
    hunter.voice = null;
    hunter.engine = null;
  }

  leave() {
    if (!this.active) return;
    this.active = false;
    this.puzzles.stop();
    this.group.visible = false;
    this.overlay.visible = false;
    this.radar.visible = false;
    this.radarHand = null;
    this.flashlight.on = false;
    for (const hunter of this.hunters) {
      hunter.body.show(false);
      if (hunter.husk) hunter.husk.root.visible = false;
      this.silence(hunter);
    }
    for (const entry of this.bots) {
      entry.bot.root.visible = false;
      entry.bot.alive = false;
    }
  }

  setBots(on) {
    this.botsOn = on;
    this.botButtonFace.map.dispose();
    this.botButtonFace.map = this.botLabel();
    this.botButtonFace.needsUpdate = true;
    for (const entry of this.bots) {
      if (on) this.spawnBot(entry);
      else {
        entry.bot.root.visible = false;
        entry.bot.alive = false;
      }
    }
  }

  spawnBot(entry) {
    const spot = this.lobbySpot.clone().add(new Vector3((entry.index % 3 - 1) * 1.6, 0, Math.floor(entry.index / 3) * 1.4 - 0.7));
    entry.bot.spawn(spot);
    entry.bot.gun.group.visible = false;
    entry.state = 'waiting';
    entry.timer = 1 + Math.random() * 4;
    entry.goal = null;
  }

  pressButtons(hands) {
    if (this.puzzleMode) return;
    const touching = hands.some((hand) => {
      if (!hand) return false;
      const point = this.botButton.worldToLocal(hand.position.clone());
      return Math.abs(point.x) < 0.38 && Math.abs(point.y) < 0.2 && point.z > -0.12 && point.z < 0.14;
    });
    if (touching && !this.pressed) {
      this.setBots(!this.botsOn);
      this.sound.click();
    }
    this.pressed = touching;
  }

  loopFor(path, position, reach = VOICE_REACH) {
    if (!this.clips[path]) {
      this.clips[path] = { clip: null };
      this.sound.loadClip(path).then((clip) => { this.clips[path].clip = clip; });
    }
    const { clip } = this.clips[path];
    return clip ? this.sound.startLoop(clip, position, reach, VOICE_FADE_IN) : null;
  }

  voiceFor(hunter) {
    if (!this.sound.context || !this.awake(hunter)) return;
    if (!hunter.voice) hunter.voice = this.loopFor(VOICES[hunter.kind], hunter.body.position, VOICE_REACHES[hunter.kind]);
    if (hunter === this.butcher && !hunter.engine) hunter.engine = this.loopFor(VOICES.engine, hunter.body.position);
  }

  update(dt, { rig, head, turn, hands, maxSpeed, vrButtons, view }) {
    const out = this.events;
    this.events = {};
    if (!this.active) return out;
    if (out.teleport) {
      this.lastRig = null;
      return out;
    }
    if (this.lastRig) {
      const moved = Math.hypot(rig.x - this.lastRig.x, rig.z - this.lastRig.z) / Math.max(dt, 1e-4);
      this.playerSpeed += (Math.min(moved, 20) - this.playerSpeed) * Math.min(1, dt * 5);
    }
    this.lastRig = rig.clone();
    this.pressButtons(hands);
    const below = this.world.raycast(head, DOWN, head.y + 1, this.groundHit);
    const surface = below.hit ? below.position.y : 0;
    const feet = new Vector3(head.x, surface, head.z);
    const standing = surface > PERCH_HEIGHT && head.y - surface > STANDING_HEAD;
    this.upTime = standing ? this.upTime + dt : 0;
    const up = this.upTime > UP_SETTLE;
    if (!up) this.perchTime = 0;
    const chased = this.hunters.some((hunter) => hunter.target?.actor === 'player');
    if (up && chased) this.perchTime += dt;
    if (this.perchTime > GIVE_UP) {
      this.perchTime = 0;
      for (const hunter of this.hunters) {
        if (hunter.target?.actor !== 'player' && !(hunter.memory > 0)) continue;
        hunter.target = null;
        hunter.memory = 0;
        hunter.goal = this.farCell(feet);
        hunter.think = THINK;
        hunter.bored = BORED_TIME;
      }
    }
    for (const hunter of this.hunters) hunter.bored = Math.max(0, (hunter.bored ?? 0) - dt);
    this.monsterRest -= dt;
    this.decor.update(dt);
    this.flicker(dt);
    if (this.scare) this.runScare(dt);
    else if (this.puzzleMode || this.map.monster) this.runHunter(this.ape, dt, feet, maxSpeed, up);
    else {
      this.runHunter(this.ape, dt, feet, maxSpeed, up);
      if (!this.scare) this.runHunter(this.crawler, dt, feet, maxSpeed, up);
      if (!this.scare) this.runHunter(this.pale, dt, feet, maxSpeed, up);
      if (this.nurse && !this.scare) this.runHunter(this.nurse, dt, feet, maxSpeed, up);
      if (!this.scare) this.runHunter(this.sludge, dt, feet, maxSpeed, up);
      if (!this.scare) this.runHunter(this.butcher, dt, feet, maxSpeed, up);
      if (!this.scare) this.runHunter(this.mutation, dt, feet, maxSpeed, up);
      this.butcher.body.sawOn = Boolean(this.butcher.target) || this.butcher.memory > 0;
      for (const mimic of this.mimics) if (!this.scare) this.runMimic(mimic, dt, feet, maxSpeed, up);
      if (!this.scare) this.runAngel(dt, feet, maxSpeed, up, this.watching(this.angel.body, head, turn, view));
    }
    this.runBots(dt, maxSpeed);
    if (this.puzzleMode && this.puzzles.team) this.runTeam(dt, maxSpeed);
    let nearest = Infinity;
    const solved = this.puzzles.update(dt, { hands, feet, head, vr: vrButtons });
    if (solved.finished) out.finished = true;
    for (const hunter of this.hunters) {
      if (hunter.off) continue;
      this.voiceFor(hunter);
      const point = hunter.body.position.clone().setY(1.8);
      if (hunter.voice) this.sound.moveLoop(hunter.voice, point);
      if (hunter.voice && hunter.kind === 'angel') this.sound.setLoopLevel(hunter.voice, hunter.moving ? 1 : 0);
      if (hunter.engine) {
        this.sound.moveLoop(hunter.engine, point);
        this.sound.setLoopLevel(hunter.engine, hunter.body.sawOn ? 1 : 0);
        if (hunter.voice) this.sound.setLoopLevel(hunter.voice, hunter.body.sawOn ? 0 : 1);
      }
      if (this.awake(hunter)) nearest = Math.min(nearest, head.distanceTo(point));
    }
    this.overlay.position.copy(head);
    this.overlay.quaternion.copy(turn);
    this.runRadar(dt, head, turn, hands, vrButtons);
    if (this.dark) this.runFlashlight(head, turn, hands, vrButtons);
    if (!this.scare) {
      const amount = Math.pow(Math.min(1, Math.max(0, (STATIC_RANGE - nearest) / (STATIC_RANGE - STATIC_FULL))), 1.5) * STATIC_MOST;
      if (amount > 0.01 || this.staticMaterial.opacity > 0) this.drawStatic(amount, false);
    }
    return out;
  }

  notices(hunter, position) {
    const from = hunter.body.position;
    const distance = Math.hypot(position.x - from.x, position.z - from.z);
    if (distance < NEAR_RANGE) return true;
    const seen = this.doorFront(position) ?? position;
    if (distance >= SIGHT_RANGE) return false;
    return this.walkways ? this.walkways.sees(from, seen) : this.clearLine(from, seen, false, true);
  }

  playerFree(feet) {
    return !this.inLobby(feet) && this.monsterRest <= 0;
  }

  pickTarget(hunter, feet) {
    const options = [];
    if (this.playerFree(feet) && !(hunter.bored > 0)) options.push({ actor: 'player', position: feet });
    for (const entry of this.bots) {
      if (entry.bot.alive && !this.inLobby(entry.bot.position)) options.push({ actor: entry, position: entry.bot.position });
    }
    let best = null;
    let bestDistance = Infinity;
    for (const option of options) {
      if (!this.notices(hunter, option.position)) continue;
      const distance = option.position.distanceTo(hunter.body.position) * (option.actor === 'player' ? 0.8 : 1);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = option;
      }
    }
    return best;
  }

  runHunter(hunter, dt, feet, maxSpeed, up) {
    const { body } = hunter;
    if (hunter.feeding > 0) {
      hunter.feeding -= dt;
      body.walkArms(dt, 0);
      body.pose(1);
      return;
    }
    hunter.think -= dt;
    if (hunter.think <= 0) {
      hunter.think = THINK;
      hunter.target = this.pickTarget(hunter, feet);
      if (hunter.target) {
        hunter.lastSeen = hunter.target.position.clone();
        hunter.memory = MEMORY;
      }
      const hunting = !hunter.target && hunter.memory > 0;
      if (!hunter.target && !hunting && (!hunter.goal || body.position.distanceTo(hunter.goal) < 2)) hunter.goal = hunter.roam ? hunter.roam() : this.randomCell();
      const goal = hunter.target ? hunter.target.position : hunting ? hunter.lastSeen : hunter.goal;
      hunter.field = this.walkways ? this.walkways.field(goal) : this.field(goal, false);
      hunter.home = this.field(body.position, true);
    }
    hunter.memory -= dt;
    const target = hunter.target;
    const hunting = !target && hunter.memory > 0;
    if (hunting && body.position.distanceTo(hunter.lastSeen) < 1.5) hunter.memory = 0;
    if (!target && !hunting && !hunter.goal) hunter.goal = this.randomCell();
    const goal = target ? (target.actor === 'player' ? feet : target.actor.bot.position) : hunting ? hunter.lastSeen : hunter.goal;
    const direction = this.walkways ? this.walkways.heading(body.position, goal, hunter.field) : this.heading(body.position, goal, hunter.field, false);
    let speed = maxSpeed * (hunter.rush ?? 1) * (target || hunting ? 1 : IDLE_PACE);
    const distance = Math.hypot(goal.x - body.position.x, goal.z - body.position.z);
    const onPlayer = target?.actor === 'player';
    if (onPlayer && !hunter.rush && this.playerSpeed >= maxSpeed * (hunter.escape ?? FAST_SHARE) && distance < HOLD) {
      speed = Math.min(maxSpeed, this.playerSpeed) * (distance < HOLD - 0.4 ? 0.7 : 1);
    }
    const waiting = onPlayer && up && distance < PERCH_WAIT;
    if (waiting) speed = 0;
    const before = body.position.clone();
    const actual = body.walk(dt, this.world, direction, speed);
    if (this.inLobby(body.position)) body.position.copy(before);
    if (waiting) body.face(feet, dt);
    body.walkArms(dt, actual);
    if (body.landed) {
      this.sound.thud(body.landed.plant, 0.6);
      body.landed = null;
    }
    body.pose(target && distance < 5 ? 1 : 0.2);
    if (!target || distance > CATCH || (onPlayer && up)) return;
    if (onPlayer) this.startScare(hunter);
    else this.catchBot(hunter, target.actor);
  }

  runMimic(mimic, dt, feet, maxSpeed, up) {
    const { husk, body } = mimic;
    mimic.clock += dt;
    if (mimic.state === 'hidden') {
      const spot = husk.base;
      const near = Math.hypot(feet.x - spot.x, feet.z - spot.z);
      if (near < WATCH_RANGE && this.playerFree(feet)) {
        const local = husk.root.worldToLocal(feet.clone().setY(1));
        husk.look += (Math.max(-1.1, Math.min(1.1, Math.atan2(-local.x, -local.z))) - husk.look) * Math.min(1, dt * 1.5);
      }
      this.strollMimic(mimic, dt);
      husk.update(0);
      const sees = near < REVEAL_RANGE && this.playerFree(feet) && !up && this.clearLine(spot, feet, false, true);
      const prey = this.bots.find((entry) => entry.bot.alive && entry.bot.position.distanceTo(spot) < BOT_REVEAL_RANGE);
      if (sees || prey) this.reveal(mimic, sees ? { actor: 'player', position: feet } : { actor: prey, position: prey.bot.position });
      return;
    }
    if (mimic.state === 'opening') {
      const t = Math.min(1, mimic.clock / OPEN_TIME);
      const burst = Math.max(0, (t - 0.25) / 0.75);
      husk.open = 1 - (1 - burst) ** 3;
      husk.update(t < 0.3 ? 0.05 : 0);
      body.growth = 0.35 + 0.65 * Math.min(1, burst * 1.15) + Math.sin(Math.min(1, burst) * Math.PI) * 0.08;
      body.show(burst > 0);
      if (mimic.target) body.face(mimic.target.position, dt);
      body.walkArms(dt, 0);
      body.pose(burst > 0 ? 1 : 0);
      if (t >= 1) {
        mimic.state = 'hunting';
        body.growth = 1;
        body.root.scale.setScalar(1);
        mimic.think = 0;
      }
      return;
    }
    if (mimic.state === 'closing') {
      const t = Math.min(1, mimic.clock / CLOSE_TIME);
      husk.open = t < 0.5 ? 1 : 1 - ((t - 0.5) / 0.5) ** 2;
      husk.update(0);
      body.growth = Math.max(0.35, 1 - t * 0.9);
      body.walkArms(dt, 0);
      body.pose(0);
      if (t >= 1) this.disguise(mimic, mimic.spot);
      return;
    }
    this.runHunter(mimic, dt, feet, maxSpeed, up);
    if (this.scare || mimic.target || mimic.memory > 0) {
      mimic.spot = null;
      return;
    }
    if (!mimic.spot) {
      mimic.spot = this.hideSpot(feet);
      mimic.goal = mimic.spot;
      mimic.roam = () => mimic.spot;
      mimic.think = 0;
    }
    if (Math.hypot(body.position.x - mimic.spot.x, body.position.z - mimic.spot.z) < 1.2) {
      mimic.state = 'closing';
      mimic.clock = 0;
      mimic.roam = null;
      husk.place(body.position.clone(), body.yaw);
      husk.open = 1;
    }
  }

  watching(body, head, turn, view) {
    const limits = view ? { tanY: Math.tan((view.fov * Math.PI) / 360) } : VR_VIEW;
    if (view) limits.tanX = limits.tanY * view.aspect;
    const inverse = turn.clone().invert();
    return LOOK_POINTS.some(([x, y, z]) => {
      const point = body.root.localToWorld(new Vector3(x, y, z));
      const local = point.clone().sub(head).applyQuaternion(inverse);
      if (local.z > -0.05) return false;
      const ahead = -local.z;
      if (Math.abs(local.x) > ahead * limits.tanX * VIEW_MARGIN || Math.abs(local.y) > ahead * limits.tanY * VIEW_MARGIN) return false;
      return this.clearLine(head, point, true, true);
    });
  }

  runAngel(dt, feet, maxSpeed, up, seen) {
    const angel = this.angel;
    const { body } = angel;
    angel.think -= dt;
    if (angel.think <= 0) {
      angel.think = THINK;
      angel.target = this.pickTarget(angel, feet);
      if (angel.target) {
        angel.lastSeen = angel.target.position.clone();
        angel.memory = MEMORY * 2;
      }
      const hunting = !angel.target && angel.memory > 0;
      if (!angel.target && !hunting && (!angel.goal || body.position.distanceTo(angel.goal) < 2)) angel.goal = this.randomCell();
      const goal = angel.target ? angel.target.position : hunting ? angel.lastSeen : angel.goal;
      angel.field = this.field(goal, false);
      angel.home = this.field(body.position, true);
    }
    angel.memory -= dt;
    if (seen) {
      if (angel.moving) {
        const distance = Math.hypot(feet.x - body.position.x, feet.z - body.position.z);
        if (angel.target) body.face(feet);
        body.pose(distance < 4 ? 'claw' : distance < 11 ? 'reach' : 'weep');
      }
      angel.moving = false;
      body.velocity.set(0, 0, 0);
      return;
    }
    const target = angel.target;
    const hunting = !target && angel.memory > 0;
    if (hunting && body.position.distanceTo(angel.lastSeen) < 1.5) angel.memory = 0;
    if (!target && !hunting && !angel.goal) angel.goal = this.randomCell();
    const goal = target ? (target.actor === 'player' ? feet : target.actor.bot.position) : hunting ? angel.lastSeen : angel.goal;
    const direction = this.heading(body.position, goal, angel.field, false);
    const distance = Math.hypot(goal.x - body.position.x, goal.z - body.position.z);
    const onPlayer = target?.actor === 'player';
    const speed = onPlayer && up && distance < PERCH_WAIT ? 0 : ANGEL_RUSH * (target || hunting ? 1 : IDLE_PACE);
    const before = body.position.clone();
    body.walk(dt, this.world, direction, speed);
    if (this.inLobby(body.position)) body.position.copy(before);
    angel.moving = body.position.distanceTo(before) > 1e-3 || speed > 0;
    if (!target || distance > ANGEL_CATCH || (onPlayer && up)) return;
    if (onPlayer) this.startScare(angel);
    else this.catchBot(angel, target.actor);
  }

  strollMimic(mimic, dt) {
    const { husk } = mimic;
    if (!mimic.wander || husk.base.distanceTo(mimic.wander) < 1.2 || mimic.wanderTime > 25) {
      mimic.wander = this.randomCell();
      mimic.wanderTime = 0;
      mimic.wanderPath = null;
    }
    mimic.wanderTime += dt;
    mimic.wanderThink -= dt;
    if (!mimic.wanderPath || mimic.wanderThink <= 0) {
      mimic.wanderPath = this.field(mimic.wander, false);
      mimic.wanderThink = 1;
    }
    husk.stroll(dt, this.world, this.heading(husk.base, mimic.wander, mimic.wanderPath, false), BOT_WANDER_SPEED);
    mimic.spot = husk.base;
  }

  reveal(mimic, target) {
    mimic.state = 'opening';
    mimic.clock = 0;
    mimic.target = target;
    mimic.lastSeen = target.position.clone();
    mimic.memory = MEMORY;
    mimic.spot = null;
    mimic.roam = null;
    mimic.body.growth = 0.35;
    mimic.body.place(mimic.husk.base.clone(), mimic.husk.root.rotation.y);
    mimic.body.show(false);
    this.sound.thud(mimic.husk.base, 1);
  }

  startScare(hunter) {
    this.scare = { clock: 0, hunter };
    this.scareHead.visible = hunter.kind === 'ape';
    this.scareFred.visible = hunter.kind === 'fred';
    this.scarePale.visible = hunter.kind === 'pale';
    this.scareNurse.visible = hunter.kind === 'nurse';
    this.scareSludge.visible = hunter.kind === 'sludge';
    this.scareBurnt.visible = hunter.kind === 'chainsaw';
    this.scareMutant.visible = hunter.kind === 'mutation';
    this.scareMaw.visible = hunter.kind === 'mimic';
    this.scareFace.visible = hunter.kind === 'angel';
    this.scareBug.visible = hunter.kind === 'crawler';
    this.blackout.visible = true;
    this.sound.scream();
    hunter.body.velocity.set(0, 0, 0);
    hunter.body.show(false);
  }

  runScare(dt) {
    const scare = this.scare;
    scare.clock += dt;
    const lunge = Math.min(1, scare.clock / 0.15);
    const shake = 0.025 * (1 - Math.min(1, scare.clock / SCARE_TIME));
    const model = { ape: this.scareHead, fred: this.scareFred, pale: this.scarePale, nurse: this.scareNurse, sludge: this.scareSludge, chainsaw: this.scareBurnt, mutation: this.scareMutant, mimic: this.scareMaw, angel: this.scareFace, crawler: this.scareBug }[scare.hunter.kind];
    model.position.set((Math.random() - 0.5) * shake, 0.1 + (Math.random() - 0.5) * shake, -1.6 + lunge * 0.85);
    model.rotation.set(0, Math.PI, (Math.random() - 0.5) * 0.08);
    if (model === this.scareMaw) model.position.y = -0.05;
    if (model === this.scareFace) model.position.y = 0.06;
    if (model === this.scareMutant) {
      model.position.y = 0.22;
      model.position.z -= 0.3;
      model.rotation.x = 0.24;
    }
    if (model === this.scareBug) {
      model.position.y = 0.05;
      model.position.z -= 0.45;
      model.rotation.x = 0.25;
    }
    snapMandibles(this.scareMandibles, 0.5 + Math.sin(scare.clock * 30) * 0.5);
    for (const jaw of this.scareJaws) jaw.rotation.x = -0.95 + Math.sin(scare.clock * 40) * 0.12;
    openMaw(this.scareLips, 0.18 + Math.sin(scare.clock * 40) * 0.07);
    this.drawStatic(Math.min(0.55, 0.2 + scare.clock * 0.4), true);
    if (scare.clock < SCARE_TIME) return;
    this.scare = null;
    this.scareHead.visible = false;
    this.scareFred.visible = false;
    this.scarePale.visible = false;
    this.scareNurse.visible = false;
    this.scareSludge.visible = false;
    this.scareBurnt.visible = false;
    this.scareMutant.visible = false;
    this.scareMaw.visible = false;
    this.scareFace.visible = false;
    this.scareBug.visible = false;
    this.blackout.visible = false;
    scare.hunter.body.show(true);
    for (const hunter of this.hunters) {
      if (hunter.target?.actor !== 'player') continue;
      hunter.target = null;
      hunter.memory = 0;
    }
    this.monsterRest = REST_AFTER_CATCH;
    this.drawStatic(0, false);
    if (this.puzzleMode) {
      this.puzzles.restart();
      this.startRun();
      return;
    }
    this.events.teleport = { spot: this.lobbySpot.clone(), facing: 0 };
  }

  startRun() {
    const team = this.puzzles.team;
    const start = team ? this.farSpot(this.puzzles.spawn, MONSTER_FAR) : this.center(...this.map.starts.ape);
    this.ape.body.place(start, Math.PI);
    Object.assign(this.ape, { goal: null, target: null, memory: 0, think: 0 });
    this.events.teleport = { spot: this.puzzles.spawn.clone(), facing: this.puzzles.spawnFacing };
    this.bots.forEach((entry, index) => {
      entry.job = null;
      if (team && index < TEAM_SIZE) {
        this.spawnTeammate(entry);
        return;
      }
      entry.bot.root.visible = false;
      entry.bot.alive = false;
      entry.state = 'off';
    });
  }

  farSpot(from, distance) {
    const cells = [];
    let farthest = null;
    for (let row = 0; row < this.map.rows; row++) {
      for (let column = 0; column < this.map.columns; column++) {
        if (this.kind(row, column) !== '.') continue;
        const spot = this.center(row, column);
        const gap = spot.distanceTo(from);
        if (gap >= distance) cells.push(spot);
        if (!farthest || gap > farthest.distanceTo(from)) farthest = spot;
      }
    }
    return cells.length ? cells[Math.floor(Math.random() * cells.length)] : farthest;
  }

  spawnTeammate(entry) {
    entry.bot.spawn(this.puzzles.teamSpot(entry.index));
    entry.bot.gun.group.visible = false;
    entry.state = 'team';
    entry.job = null;
    entry.path = null;
    entry.stuck = 0;
  }

  catchBot(hunter, entry) {
    entry.bot.alive = false;
    if (this.mauler) {
      this.mauler.grab(entry.bot, hunter.body, GRIPS[hunter.kind] ?? GRIP);
      hunter.feeding = FEED_TIME;
    } else entry.bot.root.visible = false;
    entry.state = 'dead';
    entry.timer = BOT_RESPAWN;
    if (this.puzzleMode) {
      this.puzzles.dropJob(entry, entry.job, entry.bot.position.clone());
      entry.job = null;
      entry.timer = TEAM_RESPAWN;
    }
    this.sound.thud(entry.bot.position, 1);
    hunter.target = null;
    hunter.memory = 0;
    hunter.think = 0;
  }

  runBots(dt, maxSpeed) {
    if (!this.botsOn || this.puzzleMode) return;
    const threats = this.hunters.filter((hunter) => this.awake(hunter) && hunter.home);
    for (const entry of this.bots) {
      const { bot } = entry;
      if (entry.state === 'dead') {
        entry.timer -= dt;
        if (entry.timer <= 0) this.spawnBot(entry);
        continue;
      }
      entry.timer -= dt;
      const threat = threats.find((hunter) => bot.position.distanceTo(hunter.body.position) < BOT_SCARE_RANGE);
      const danger = Boolean(threat) && !this.inLobby(bot.position);
      const fleeField = threat?.home;
      if (entry.state === 'waiting') {
        bot.desired.set(0, 0, 0);
        if (entry.timer <= 0) {
          entry.state = 'roaming';
          entry.goal = this.randomCell();
        }
      } else if (danger && fleeField) {
        bot.speed = maxSpeed * BOT_FLEE_SHARE;
        const { row, column } = this.cellOf(bot.position);
        let best = null;
        let bestScore = -1;
        for (const [dr, dc] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const r = row + dr;
          const c = column + dc;
          if (!this.open(r, c, true)) continue;
          const kind = this.kind(r, c);
          const score = kind === 'L' || kind === 'D' ? 999 : fleeField[r * this.map.columns + c];
          if (score > bestScore) {
            bestScore = score;
            best = this.center(r, c);
          }
        }
        if (best) bot.steer(best);
        if (this.inLobby(bot.position)) {
          entry.state = 'waiting';
          entry.timer = 3 + Math.random() * 4;
        }
      } else {
        bot.speed = BOT_WANDER_SPEED;
        if (!entry.goal || bot.position.distanceTo(entry.goal) < 1.2 || entry.timer < -20) {
          entry.goal = this.randomCell();
          entry.timer = 0;
          entry.path = null;
        }
        if (!entry.path || entry.pathTimer <= 0) {
          entry.path = this.field(entry.goal, true);
          entry.pathTimer = 1;
        }
        entry.pathTimer -= dt;
        const direction = this.heading(bot.position, entry.goal, entry.path, true);
        bot.desired.copy(direction);
      }
      bot.move(dt, this.world);
      const flat = Math.hypot(bot.velocity.x, bot.velocity.z);
      if (flat > 0.3) {
        bot.yaw = Math.atan2(-bot.velocity.x, -bot.velocity.z);
        bot.root.rotation.y = bot.yaw;
      }
      bot.animate(dt);
    }
  }

  runTeam(dt, maxSpeed) {
    const puzzles = this.puzzles;
    const ape = this.ape;
    for (const entry of this.bots.slice(0, TEAM_SIZE)) {
      const { bot } = entry;
      if (entry.state === 'dead') {
        entry.timer -= dt;
        if (entry.timer <= 0) this.spawnTeammate(entry);
        continue;
      }
      const danger = this.awake(ape) && ape.home && bot.position.distanceTo(ape.body.position) < BOT_SCARE_RANGE;
      let facing = null;
      if (danger) {
        puzzles.dropJob(entry, entry.job, bot.position.clone());
        entry.job = null;
        bot.speed = maxSpeed * BOT_FLEE_SHARE;
        const { row, column } = this.cellOf(bot.position);
        let best = null;
        let bestScore = -1;
        for (const [dr, dc] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
          if (!this.open(row + dr, column + dc, false)) continue;
          const score = ape.home[(row + dr) * this.map.columns + column + dc];
          if (score > bestScore) {
            bestScore = score;
            best = this.center(row + dr, column + dc);
          }
        }
        if (best) bot.steer(best);
      } else {
        if (entry.job && !puzzles.stillWanted(entry, entry.job)) {
          puzzles.dropJob(entry, entry.job, bot.position.clone());
          entry.job = null;
        }
        if (!entry.job) {
          entry.job = puzzles.jobFor(entry, bot.position);
          entry.path = null;
          entry.stuck = 0;
          entry.best = Infinity;
        }
        bot.speed = TEAM_SPEED;
        const job = entry.job;
        if (!job) bot.desired.set(0, 0, 0);
        else if (Math.hypot(job.spot.x - bot.position.x, job.spot.z - bot.position.z) > TEAM_ARRIVE) {
          if (!entry.path || entry.pathTimer <= 0) {
            entry.approach = this.approach(job.spot);
            entry.path = this.field(entry.approach, false);
            entry.pathTimer = 1;
          }
          entry.pathTimer -= dt;
          const gap = Math.hypot(job.spot.x - bot.position.x, job.spot.z - bot.position.z);
          const { row, column } = this.cellOf(bot.position);
          if (this.open(row, column, false)) entry.lastOpen = this.center(row, column);
          if (entry.backing > 0) {
            entry.backing -= dt;
            bot.steer(entry.lastOpen);
          } else bot.steer(gap < TEAM_DIRECT && this.reachable(bot.position, job.spot) ? job.spot : this.nextCell(bot.position, entry.path, job.spot));
          if (gap < (entry.best ?? Infinity) - 0.5) {
            entry.best = gap;
            entry.stuck = 0;
          } else entry.stuck += dt;
          if (entry.stuck > TEAM_STUCK) {
            puzzles.dropJob(entry, job, bot.position.clone());
            entry.job = null;
            entry.backing = TEAM_BACK_OFF;
          }
        } else {
          bot.desired.set(0, 0, 0);
          facing = job.task?.group.position ?? job.box?.group.position ?? null;
          this.arrive(entry, dt);
        }
      }
      const carried = entry.job?.fuse;
      if (carried?.holder === 'bot') {
        carried.group.position.copy(bot.root.localToWorld(CARRY_SPOT.clone()));
        carried.group.quaternion.copy(bot.root.quaternion);
      }
      bot.move(dt, this.world);
      const flat = Math.hypot(bot.velocity.x, bot.velocity.z);
      if (facing) bot.yaw = Math.atan2(-(facing.x - bot.position.x), -(facing.z - bot.position.z));
      else if (flat > 0.3) bot.yaw = Math.atan2(-bot.velocity.x, -bot.velocity.z);
      bot.root.rotation.y = bot.yaw;
      bot.animate(dt);
    }
  }

  reachable(from, spot) {
    const start = from.clone().setY(CENTER_LINE);
    const step = spot.clone().setY(CENTER_LINE).sub(start);
    step.setLength(Math.max(0, step.length() - TEAM_ARRIVE * 0.8));
    return !this.world.sweep(start, step, TEAM_BODY, this.teamHit).hit;
  }

  nextCell(position, distances, spot) {
    const { row, column } = this.cellOf(position);
    const here = distances[row * this.map.columns + column];
    if (here === 0) return spot;
    let best = null;
    let bestDistance = here < 0 ? Infinity : here;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (!this.open(row + dr, column + dc, false)) continue;
      const distance = distances[(row + dr) * this.map.columns + column + dc];
      if (distance >= 0 && distance < bestDistance) {
        bestDistance = distance;
        best = this.center(row + dr, column + dc);
      }
    }
    return best ?? spot;
  }

  approach(spot) {
    const { row, column } = this.cellOf(spot);
    if (this.open(row, column, false)) return spot;
    let best = spot;
    let bestGap = Infinity;
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (!this.open(row + dr, column + dc, false)) continue;
      const center = this.center(row + dr, column + dc);
      const gap = center.distanceTo(spot);
      if (gap < bestGap) {
        bestGap = gap;
        best = center;
      }
    }
    return best;
  }

  arrive(entry, dt) {
    const puzzles = this.puzzles;
    const job = entry.job;
    if (job.kind === 'fetch') {
      puzzles.pickUp(job.fuse);
      entry.job = puzzles.deliverJob(entry, job.fuse, entry.bot.position);
      if (!entry.job) puzzles.dropJob(entry, job, entry.bot.position.clone());
      entry.path = null;
      return;
    }
    if (job.kind === 'deliver') {
      if (!puzzles.deliver(job.fuse, job.box)) puzzles.dropJob(entry, job, entry.bot.position.clone());
      entry.job = null;
      return;
    }
    puzzles.botWork(job, dt);
  }
}
