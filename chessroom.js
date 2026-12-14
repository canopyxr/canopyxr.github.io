import * as CANNON from 'cannon-es';
import {
  Group, Mesh, BoxGeometry, CylinderGeometry, SphereGeometry, ConeGeometry, PlaneGeometry, CircleGeometry, MeshLambertMaterial,
  MeshBasicMaterial, CanvasTexture, SRGBColorSpace, Vector3, Quaternion, Matrix4, BufferGeometry, BufferAttribute,
} from 'three';
import { Chess } from './lib/chess.js';
import { BoxCollider } from './physics.js';
import { Bot, buildBody } from './bots.js';
import { BOTS } from './match.js';
import { Scoreboard } from './games.js';
import { solid } from './toys.js';

const HALL = new Vector3(0, 0, 600);
const LOBBY = new Vector3(0, 0, -600);
export const ELOS = [100, 200, 400, 600, 800, 1000, 1250, 1500, 1750, 2000, 2200, 2400, 2600, 2800, 3000, 3200];
const MINUTES = [30, 10, 5, 3, 1];
const ENGINE_MIN = 1320;
const ENGINE_MAX = 3190;
const SQUARE = 0.06;
const STAGE = { width: 7, depth: 5, height: 0.45 };
const TABLE_TOP = STAGE.height + 0.76;
const BOARD_CENTER = new Vector3(HALL.x, TABLE_TOP + 0.012, HALL.z);
const BOARD_TOP = BOARD_CENTER.y + 0.01;
const PLAYER_SPOT = new Vector3(HALL.x, STAGE.height, HALL.z + 0.62);
const SEAT_TOP = STAGE.height + 0.46;
const PICK_REACH = 0.07;
const SNAP_TIME = 0.25;
const KNOCK_REACH = 0.034;
const KNOCK_FRICTION = 7;
const TIP_SPEED = 9;
const PIECE_GAP = 0.045;
const BOARD_EDGE = new Vector3(SQUARE * 4 + 0.012, 0, SQUARE * 4 + 0.012);
const TABLE_SURFACE = -0.012;
const TRAY_DEPTH = 0.3;
const TRAY_START = 0.4;
const TRAY_STEP = 0.052;
const END_DELAY = 5;
const THINK_DELAY = 0.5;
const CROWD_ROWS = 3;
const CROWD_PER_ROW = 8;
const FONT = '"Courier New", monospace';
const HEIGHTS = { p: 0.058, r: 0.064, n: 0.068, b: 0.074, q: 0.082, k: 0.09 };
const UP = new Vector3(0, 1, 0);

function lambert(color) {
  return new MeshLambertMaterial({ color, flatShading: true });
}

function piece(parent, geometry, material, x, y, z) {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function formatClock(seconds) {
  if (seconds >= 20) {
    const whole = Math.ceil(seconds);
    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
  }
  return `0:${String(Math.floor(seconds)).padStart(2, '0')}.${Math.floor((seconds % 1) * 10)}`;
}

function labelTexture(text, size, width, height, background = '#0d0d0d') {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  context.fillStyle = background;
  context.fillRect(0, 0, width, height);
  context.fillStyle = '#f4f2ec';
  context.font = `bold ${size}px ${FONT}`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(text, width / 2, height / 2);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function span(mesh, from, to) {
  const direction = to.clone().sub(from);
  const length = Math.max(direction.length(), 1e-4);
  mesh.position.copy(from);
  mesh.scale.set(1, length, 1);
  mesh.quaternion.setFromUnitVectors(UP, direction.divideScalar(length));
}

function limb(scene, material, radius) {
  const geometry = new CylinderGeometry(radius, radius, 1, 6);
  geometry.translate(0, 0.5, 0);
  const mesh = new Mesh(geometry, material);
  scene.add(mesh);
  return mesh;
}

function buildPieceModel(type, material) {
  const group = new Group();
  const height = HEIGHTS[type];
  const foot = type === 'p' ? 0.8 : 1;
  piece(group, new CylinderGeometry(0.019 * foot, 0.022 * foot, 0.008, 14), material, 0, 0.004, 0);
  if (type === 'p') {
    piece(group, new CylinderGeometry(0.0055, 0.0115, height - 0.017, 12), material, 0, 0.007 + (height - 0.017) / 2, 0);
    piece(group, new CylinderGeometry(0.009, 0.009, 0.0035, 12), material, 0, height - 0.0175, 0);
    piece(group, new SphereGeometry(0.0085, 12, 8), material, 0, height - 0.0085, 0);
    return group;
  }
  piece(group, new CylinderGeometry(0.011, 0.017, height * 0.62, 12), material, 0, 0.008 + height * 0.31, 0);
  if (type === 'r') {
    piece(group, new CylinderGeometry(0.016, 0.014, 0.014, 12), material, 0, height - 0.012, 0);
    for (let i = 0; i < 4; i++) {
      const angle = (i / 4) * Math.PI * 2;
      piece(group, new BoxGeometry(0.008, 0.008, 0.008), material, Math.cos(angle) * 0.011, height - 0.002, Math.sin(angle) * 0.011);
    }
  } else if (type === 'n') {
    const head = piece(group, new BoxGeometry(0.016, 0.03, 0.03), material, 0, height - 0.016, 0.004);
    head.rotation.x = -0.45;
    const snout = piece(group, new BoxGeometry(0.014, 0.012, 0.02), material, 0, height - 0.02, -0.014);
    snout.rotation.x = 0.2;
  } else if (type === 'b') {
    const mitre = piece(group, new SphereGeometry(0.012, 12, 8), material, 0, height - 0.016, 0);
    mitre.scale.y = 1.4;
    piece(group, new SphereGeometry(0.004, 8, 6), material, 0, height - 0.002, 0);
  } else if (type === 'q') {
    piece(group, new ConeGeometry(0.016, 0.018, 12), material, 0, height - 0.014, 0).rotation.x = Math.PI;
    piece(group, new SphereGeometry(0.006, 8, 6), material, 0, height - 0.002, 0);
  } else {
    piece(group, new CylinderGeometry(0.016, 0.012, 0.014, 12), material, 0, height - 0.022, 0);
    piece(group, new BoxGeometry(0.004, 0.016, 0.004), material, 0, height - 0.006, 0);
    piece(group, new BoxGeometry(0.012, 0.004, 0.004), material, 0, height - 0.006, 0);
  }
  return group;
}

const SHOULDERS = [new Vector3(-0.16, 0.86, 0.02), new Vector3(0.16, 0.86, 0.02)];
const sharedMaterials = new Map();

function weld(meshes, origin) {
  const byMaterial = new Map();
  for (const mesh of meshes) {
    const key = `${mesh.material.type}${mesh.material.color.getHex()}`;
    if (!sharedMaterials.has(key)) sharedMaterials.set(key, mesh.material);
    const geometry = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
    geometry.applyMatrix4(mesh.matrixWorld.clone().premultiply(new Matrix4().makeTranslation(-origin.x, -origin.y, -origin.z)));
    if (!byMaterial.has(key)) byMaterial.set(key, []);
    byMaterial.get(key).push(geometry);
  }
  const group = new Group();
  group.position.copy(origin);
  for (const [key, geometries] of byMaterial) {
    const merged = new BufferGeometry();
    for (const name of ['position', 'normal']) {
      const total = geometries.reduce((sum, geometry) => sum + geometry.attributes[name].array.length, 0);
      const array = new Float32Array(total);
      let at = 0;
      for (const geometry of geometries) {
        array.set(geometry.attributes[name].array, at);
        at += geometry.attributes[name].array.length;
      }
      merged.setAttribute(name, new BufferAttribute(array, 3));
    }
    merged.computeBoundingSphere();
    group.add(new Mesh(merged, sharedMaterials.get(key)));
    for (const geometry of geometries) geometry.dispose();
  }
  return group;
}

function buildFan(color) {
  const body = buildBody(color);
  body.gun.group.visible = false;
  for (const rocket of body.extraRockets) rocket.visible = false;
  body.root.updateMatrixWorld(true);
  const parts = { body: [], armL: [], armR: [] };
  body.root.traverseVisible((object) => {
    if (!object.isMesh) return;
    let owner = 'body';
    for (let node = object; node; node = node.parent) {
      if (node === body.groups.armL) owner = 'armL';
      if (node === body.groups.armR) owner = 'armR';
    }
    parts[owner].push(object);
  });
  const group = weld(parts.body, new Vector3());
  const arms = ['armL', 'armR'].map((name, index) => {
    const pivot = weld(parts[name], SHOULDERS[index]);
    group.add(pivot);
    return pivot;
  });
  return { group, arms };
}

export class ChessRoom {
  constructor({ scene, world, sound, toys }) {
    this.scene = scene;
    this.world = world;
    this.sound = sound;
    this.toys = toys;
    this.mode = 'off';
    this.events = { teleport: null, finished: false };
    this.engine = null;
    this.searchId = 0;
    this.pieces = [];
    this.bodies = [];
    this.held = [null, null];
    this.triggerWas = [false, false];
    this.gripWas = [false, false];
    this.pointerWas = false;
    this.selected = null;
    this.animations = [];
    this.botMove = null;
    this.thinkTimer = 0;
    this.endTimer = 0;
    this.result = null;
    this.searching = false;
    this.pendingSearch = 0;
    this.dragging = null;
    this.grabbed = null;
    this.botKing = null;
    this.facepalm = 0;
    this.materials = { w: lambert(0xeeeae0), b: lambert(0x2a2a2e) };
    this.buildLobby();
    this.buildHall();
    this.buildClock();
    this.buildPromotionMenu();
    this.buildOpponent();
    this.buildCrowd();
  }

  get active() {
    return this.mode !== 'off';
  }

  buildLobby() {
    const black = new MeshBasicMaterial({ color: 0x0a0a0a });
    const room = new Group();
    room.position.copy(LOBBY);
    this.scene.add(room);
    const wall = (x, y, z, w, h, d) => {
      const mesh = new Mesh(new BoxGeometry(w, h, d), black);
      mesh.position.set(x, y, z);
      room.add(mesh);
      this.world.add(new BoxCollider(mesh.position.clone().add(LOBBY), new Vector3(w, h, d), undefined, 'rock'));
    };
    wall(0, -0.5, 0, 6, 1, 6);
    wall(0, 4.15, 0, 6, 0.3, 6);
    wall(-3.15, 2, 0, 0.3, 4, 6);
    wall(3.15, 2, 0, 0.3, 4, 6);
    wall(0, 2, -3.15, 6, 4, 0.3);
    wall(0, 2, 3.15, 6, 4, 0.3);
    const edge = new MeshBasicMaterial({ color: 0x3a3d40 });
    this.lobbyPages = {};
    const addPage = (name, title, values, columns, label) => {
      const heading = new Mesh(new PlaneGeometry(3.2, 0.45), new MeshBasicMaterial({ map: labelTexture(title, 64, 1024, 144) }));
      heading.position.set(0, 2.35, -2.99);
      room.add(heading);
      const choices = values.map((value, index) => {
        const column = index % columns;
        const row = Math.floor(index / columns);
        const face = new MeshBasicMaterial({ map: labelTexture(label(value), 100, 512, 256, '#26292c') });
        const button = new Mesh(new BoxGeometry(0.5, 0.24, 0.08), [edge, edge, edge, edge, face, edge]);
        button.position.set((column - (columns - 1) / 2) * 0.62, 1.8 - row * 0.34, -2.95);
        room.add(button);
        return { page: name, value, button, center: button.position.clone().add(LOBBY), rest: -2.95 };
      });
      this.lobbyPages[name] = { heading, choices };
    };
    addPage('elo', 'Choose the bot elo', ELOS, 4, String);
    addPage('timing', 'Play with a clock?', ['none', 'clock'], 2, (value) => (value === 'none' ? 'NO TIME' : 'TIME'));
    addPage('minutes', 'Choose your time', MINUTES, 5, (value) => `${value} MIN`);
    this.showLobbyPage('elo');
  }

  showLobbyPage(name) {
    for (const [key, page] of Object.entries(this.lobbyPages)) {
      page.heading.visible = key === name;
      for (const choice of page.choices) choice.button.visible = key === name;
    }
    this.choices = this.lobbyPages[name].choices;
    this.pressLock = true;
  }

  buildClock() {
    const clock = new Group();
    clock.position.set(-0.37, TABLE_SURFACE, 0);
    clock.rotation.y = -0.5;
    clock.visible = false;
    this.board.add(clock);
    this.clockBody = piece(clock, new BoxGeometry(0.09, 0.07, 0.2), lambert(0x5a3a22), 0, 0.035, 0);
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 160;
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    const holder = new Group();
    holder.position.set(0.0455, 0.036, 0);
    holder.rotation.y = Math.PI / 2;
    clock.add(holder);
    holder.add(new Mesh(new PlaneGeometry(0.18, 0.056), new MeshBasicMaterial({ map: texture })));
    const plunger = lambert(0x2c3034);
    this.clockButtons = [1, -1].map((side) => piece(clock, new BoxGeometry(0.035, 0.016, 0.04), plunger, 0, 0.078, side * 0.055));
    this.clockGroup = clock;
    this.clockFace = { canvas, texture, key: '' };
  }

  drawClock() {
    const clock = this.clock;
    const bot = this.botColor();
    const key = `${formatClock(clock.left[this.playerColor])}|${formatClock(clock.left[bot])}|${clock.running}|${this.bot.name}`;
    const face = this.clockFace;
    this.clockButtons[0].position.y = clock.running === this.playerColor ? 0.078 : 0.072;
    this.clockButtons[1].position.y = clock.running === bot ? 0.078 : 0.072;
    if (key === face.key) return;
    face.key = key;
    const context = face.canvas.getContext('2d');
    context.fillStyle = '#0d0d0d';
    context.fillRect(0, 0, 512, 160);
    context.fillStyle = '#3a3d40';
    context.fillRect(254, 12, 4, 136);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    [[this.playerColor, 'YOU', 128], [bot, this.bot.name, 384]].forEach(([color, name, x]) => {
      const running = clock.running === color;
      context.fillStyle = running ? '#f2c230' : '#7d8178';
      context.font = `bold 26px ${FONT}`;
      context.fillText(name, x, 34);
      context.font = `bold 70px ${FONT}`;
      context.fillText(formatClock(clock.left[color]), x, 100);
    });
    face.texture.needsUpdate = true;
  }

  botColor() {
    return this.playerColor === 'w' ? 'b' : 'w';
  }

  pressClock(color) {
    const clock = this.clock;
    if (!clock || this.result || clock.running !== color || this.game.turn() === color) return false;
    clock.running = color === 'w' ? 'b' : 'w';
    this.sound.click();
    this.showStatus();
    return true;
  }

  runClock(dt, hands) {
    const clock = this.clock;
    clock.left[clock.running] = Math.max(0, clock.left[clock.running] - dt);
    if (clock.left[clock.running] === 0) {
      this.flagged = clock.running;
      this.finish();
      return;
    }
    if (!this.pointerOnly) {
      const button = this.clockButtons[0].getWorldPosition(new Vector3()).add(new Vector3(0, 0.008, 0));
      const touching = hands.some((hand) => hand && hand.position.distanceTo(button) < 0.035);
      if (touching && !this.clockTouched) this.pressClock(this.playerColor);
      this.clockTouched = touching;
    }
    this.drawClock();
  }

  botPace() {
    if (!this.clock) return 1;
    if (this.clock.left[this.botColor()] < 15 || this.clock.total <= 60) return 2.6;
    if (this.clock.total <= 180) return 2;
    if (this.clock.total <= 300) return 1.5;
    return 1;
  }

  buildPromotionMenu() {
    const menu = new Group();
    menu.position.copy(BOARD_CENTER).add(new Vector3(0, 0.22, 0.16));
    menu.rotation.x = -0.6;
    menu.visible = false;
    this.scene.add(menu);
    const title = new Mesh(new PlaneGeometry(0.3, 0.05), new MeshBasicMaterial({ map: labelTexture('PROMOTE TO', 56, 600, 100) }));
    title.position.y = 0.065;
    menu.add(title);
    const edge = new MeshBasicMaterial({ color: 0x3a3d40 });
    this.promotionChoices = [['q', 'QUEEN'], ['r', 'ROOK'], ['n', 'KNIGHT'], ['b', 'BISHOP']].map(([type, label], index) => {
      const face = new MeshBasicMaterial({ map: labelTexture(label, 64, 384, 210, '#26292c') });
      const button = new Mesh(new BoxGeometry(0.11, 0.06, 0.02), [edge, edge, edge, edge, face, edge]);
      button.position.x = (index - 1.5) * 0.125;
      menu.add(button);
      return { type, button };
    });
    this.promotionMenu = menu;
    this.promoting = null;
    this.pointerOnly = false;
  }

  openPromotion(entry, to, victim) {
    this.promoting = { entry, from: entry.square, to, victim, armed: 0.3 };
    entry.mesh.position.copy(this.settle(entry, to, this.pieceOn(to)));
    this.promotionMenu.visible = true;
    this.sound.mechanism(1, 'dry');
  }

  choosePromotion(type) {
    const { entry, from, to } = this.promoting;
    this.promoting = null;
    this.promotionMenu.visible = false;
    const move = this.game.move({ from, to, promotion: type });
    this.applyMove(move, entry, false);
    this.standUp();
  }

  pressPromotion(dt, hands) {
    this.promoting.armed -= dt;
    if (this.promoting.armed > 0 || this.pointerOnly) return;
    this.promotionMenu.updateMatrixWorld(true);
    for (const hand of hands) {
      if (!hand) continue;
      for (const { type, button } of this.promotionChoices) {
        const point = button.worldToLocal(hand.position.clone());
        if (Math.abs(point.x) < 0.055 && Math.abs(point.y) < 0.03 && Math.abs(point.z) < 0.04) {
          this.choosePromotion(type);
          return;
        }
      }
    }
  }

  buildHall() {
    const add = (mesh) => {
      this.scene.add(mesh);
      return mesh;
    };
    const solidBox = (center, size, material, surface = 'wood', ghost = false) => {
      if (material) {
        const mesh = add(new Mesh(new BoxGeometry(size.x, size.y, size.z), material));
        mesh.position.copy(center);
      }
      const collider = this.world.add(new BoxCollider(center, size, new Quaternion(), surface));
      if (ghost) collider.ghost = true;
      else this.toys.addStatic(collider);
      return collider;
    };
    solidBox(HALL.clone().add(new Vector3(0, -0.5, 0)), new Vector3(40, 1, 30), lambert(0x3b2f2a), 'wood');
    solidBox(HALL.clone().add(new Vector3(0, STAGE.height / 2, 0)), new Vector3(STAGE.width, STAGE.height, STAGE.depth), lambert(0x6e2a24), 'wood');
    const rim = add(new Mesh(new BoxGeometry(STAGE.width + 0.1, 0.06, STAGE.depth + 0.1), lambert(0x2c3034)));
    rim.position.copy(HALL).setY(STAGE.height - 0.02);
    for (const [x, z, w, d] of [[0, -STAGE.depth / 2, STAGE.width, 0.2], [0, STAGE.depth / 2, STAGE.width, 0.2], [-STAGE.width / 2, 0, 0.2, STAGE.depth], [STAGE.width / 2, 0, 0.2, STAGE.depth]]) {
      solidBox(HALL.clone().add(new Vector3(x, 20, z)), new Vector3(w, 40, d), null, 'rock', true);
    }
    const wood = lambert(0x7a5230);
    const tableCenter = HALL.clone().setY(TABLE_TOP - 0.02);
    solidBox(tableCenter, new Vector3(0.9, 0.04, 0.7), wood);
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const leg = add(new Mesh(new BoxGeometry(0.05, TABLE_TOP - STAGE.height - 0.04, 0.05), wood));
        leg.position.set(HALL.x + sx * 0.4, (TABLE_TOP + STAGE.height - 0.04) / 2, HALL.z + sz * 0.3);
      }
    }
    const board = new Group();
    board.position.copy(BOARD_CENTER);
    this.scene.add(board);
    this.board = board;
    piece(board, new BoxGeometry(SQUARE * 8 + 0.04, 0.02, SQUARE * 8 + 0.04), lambert(0x4a3020), 0, -0.002, 0);
    const light = lambert(0xe8d3a8);
    const dark = lambert(0x8a5a36);
    const tile = new BoxGeometry(SQUARE, 0.004, SQUARE);
    for (let file = 0; file < 8; file++) {
      for (let rank = 0; rank < 8; rank++) piece(board, tile, (file + rank) % 2 ? light : dark, (file - 3.5) * SQUARE, 0.008, (3.5 - rank) * SQUARE);
    }
    this.tiles = board;
    this.markers = [];
    const markerGeometry = new CircleGeometry(0.012, 16);
    markerGeometry.rotateX(-Math.PI / 2);
    const markerMaterial = new MeshBasicMaterial({ color: 0x3fd65a, transparent: true, opacity: 0.8 });
    for (let i = 0; i < 28; i++) {
      const marker = new Mesh(markerGeometry, markerMaterial);
      marker.visible = false;
      board.add(marker);
      this.markers.push(marker);
    }
    const chairWood = lambert(0x4a3020);
    for (const side of [-1, 1]) {
      const chair = new Group();
      chair.position.copy(HALL).add(new Vector3(0, STAGE.height, side * 0.72));
      piece(chair, new BoxGeometry(0.42, 0.05, 0.4), chairWood, 0, 0.44, 0);
      piece(chair, new BoxGeometry(0.42, 0.5, 0.05), chairWood, 0, 0.7, side * 0.2);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) piece(chair, new BoxGeometry(0.04, 0.42, 0.04), chairWood, sx * 0.18, 0.21, sz * 0.17);
      this.scene.add(chair);
    }
    this.sign = new Scoreboard(2.4, 0.7);
    this.sign.mesh.position.copy(HALL).add(new Vector3(0, 2.6, -STAGE.depth / 2 + 0.2));
    this.scene.add(this.sign.mesh);
    const bleacher = lambert(0x3a3d40);
    for (let row = 0; row < CROWD_ROWS; row++) {
      const step = add(new Mesh(new BoxGeometry(1.2, 0.35 + row * 0.35, 12), bleacher));
      step.position.copy(HALL).add(new Vector3(-STAGE.width / 2 - 2 - row * 1.2, (0.35 + row * 0.35) / 2, 0));
      this.toys.addStatic(this.world.add(new BoxCollider(step.position.clone(), new Vector3(1.2, 0.35 + row * 0.35, 12), new Quaternion(), 'rock')));
    }
  }

  buildOpponent() {
    const bot = new Bot(this.scene, 'BOT', BOTS[0].color);
    bot.root.visible = false;
    bot.gun.group.visible = false;
    bot.groups.armR.visible = false;
    bot.groups.armL.visible = false;
    this.bot = bot;
    this.botShell = lambert(BOTS[0].color);
    const joint = lambert(0x2c3034);
    this.botArms = [0, 1].map(() => ({
      upper: limb(this.scene, this.botShell, 0.022),
      elbow: piece(this.scene, new SphereGeometry(0.026, 8, 6), joint, 0, 0, 0),
      fore: limb(this.scene, joint, 0.019),
      fist: piece(this.scene, new BoxGeometry(0.04, 0.05, 0.055), this.botShell, 0, 0, 0),
      hand: new Vector3(),
    }));
    this.armParts = this.botArms.flatMap((arm) => [arm.upper, arm.elbow, arm.fore, arm.fist]);
    for (const part of this.armParts) part.visible = false;
  }

  buildCrowd() {
    this.crowd = [];
    for (let row = 0; row < CROWD_ROWS; row++) {
      for (let seat = 0; seat < CROWD_PER_ROW; seat++) {
        const fan = buildFan(BOTS[(row * 3 + seat) % BOTS.length].color);
        const base = HALL.clone().add(new Vector3(-STAGE.width / 2 - 2 - row * 1.2, 0.35 + row * 0.35, -5 + seat * 1.4 + (row % 2) * 0.4));
        fan.group.position.copy(base);
        fan.group.rotation.y = -Math.PI / 2;
        this.scene.add(fan.group);
        this.crowd.push({ ...fan, base, phase: Math.random() * 10, hype: 0 });
      }
    }
    this.crowdCenter = this.crowd.reduce((sum, fan) => sum.add(fan.base), new Vector3()).divideScalar(this.crowd.length).add(new Vector3(0, 1, 0));
  }

  openLobby() {
    this.clearGame();
    this.mode = 'lobby';
    this.showLobbyPage('elo');
    this.events.teleport = { spot: new Vector3(LOBBY.x, 0, LOBBY.z + 1.2), facing: 0 };
  }

  leave() {
    this.clearGame();
    this.mode = 'off';
  }

  ensureEngine() {
    if (this.engine) return;
    this.engine = new Worker('lib/stockfish-19-lite-single.js');
    this.engine.onmessage = (event) => this.engineLine(String(event.data));
    this.engine.postMessage('uci');
  }

  configureEngine(elo) {
    const engine = this.engine;
    engine.postMessage('ucinewgame');
    if (elo >= ENGINE_MIN && elo < ELOS[ELOS.length - 1]) {
      engine.postMessage('setoption name Skill Level value 20');
      engine.postMessage('setoption name UCI_LimitStrength value true');
      engine.postMessage(`setoption name UCI_Elo value ${Math.min(ENGINE_MAX, elo)}`);
    } else if (elo >= ENGINE_MIN) {
      engine.postMessage('setoption name UCI_LimitStrength value false');
      engine.postMessage('setoption name Skill Level value 20');
    } else {
      engine.postMessage('setoption name UCI_LimitStrength value false');
      engine.postMessage('setoption name Skill Level value 0');
    }
    engine.postMessage('isready');
  }

  start(elo, seconds = 0) {
    this.clearGame();
    this.ensureEngine();
    this.mode = 'game';
    this.elo = elo;
    this.game = new Chess();
    this.playerColor = Math.random() < 0.5 ? 'w' : 'b';
    this.configureEngine(elo);
    this.result = null;
    this.endTimer = 0;
    this.thinkTimer = THINK_DELAY + 0.6;
    this.buildPieces();
    this.seatBot();
    if (seconds) {
      this.clock = { total: seconds, left: { w: seconds, b: seconds }, running: 'w' };
      this.clockGroup.visible = true;
      this.clockFace.key = '';
      this.drawClock();
    }
    this.events.teleport = { spot: PLAYER_SPOT.clone(), facing: 0 };
    this.showStatus();
    this.hypeCrowd(1.5);
  }

  clearGame() {
    this.searchId += 1;
    this.engine?.postMessage('stop');
    for (const entry of this.pieces) entry.mesh.removeFromParent();
    for (const body of this.bodies) this.toys.physics.removeBody(body.body);
    this.pieces = [];
    this.bodies = [];
    this.held = [null, null];
    this.selected = null;
    this.promoting = null;
    this.promotionMenu.visible = false;
    this.clock = null;
    this.flagged = null;
    this.clockGroup.visible = false;
    this.animations = [];
    this.botMove = null;
    this.result = null;
    this.searching = false;
    this.dragging = null;
    this.grabbed = null;
    this.botKing = null;
    this.hideMarkers();
    this.bot.root.visible = false;
    for (const part of this.armParts) part.visible = false;
  }

  local(square) {
    const file = square.charCodeAt(0) - 97;
    const rank = Number(square[1]) - 1;
    const flip = this.playerColor === 'w' ? 1 : -1;
    return new Vector3((file - 3.5) * SQUARE * flip, 0.01, (3.5 - rank) * SQUARE * flip);
  }

  squareAt(localPoint) {
    const flip = this.playerColor === 'w' ? 1 : -1;
    const file = Math.round(localPoint.x / (SQUARE * flip) + 3.5);
    const rank = Math.round(3.5 - localPoint.z / (SQUARE * flip));
    if (file < 0 || file > 7 || rank < 0 || rank > 7) return null;
    return `${String.fromCharCode(97 + file)}${rank + 1}`;
  }

  buildPieces() {
    for (const row of this.game.board()) {
      for (const cell of row) {
        if (!cell) continue;
        this.addPiece(cell.type, cell.color, cell.square);
      }
    }
  }

  addPiece(type, color, square) {
    const mesh = buildPieceModel(type, this.materials[color]);
    mesh.position.copy(this.local(square));
    if (type === 'n') mesh.rotation.y = color === this.playerColor ? 0 : Math.PI;
    this.board.add(mesh);
    const entry = { type, color, square, mesh, height: HEIGHTS[type], rest: mesh.quaternion.clone(), home: mesh.position.clone() };
    this.pieces.push(entry);
    return entry;
  }

  pieceOn(square) {
    return this.pieces.find((entry) => entry.square === square && !entry.captured);
  }

  seatBot() {
    const { bot } = this;
    bot.root.visible = true;
    bot.position.copy(HALL).add(new Vector3(0, SEAT_TOP - 0.5 + 0.03, -0.72));
    bot.yaw = Math.PI;
    bot.root.rotation.set(0, Math.PI, 0);
    bot.groups.head.rotation.set(0, 0, 0);
    for (const leg of bot.legs) {
      leg.thigh.rotation.x = 1.45;
      leg.knee.rotation.x = -1.45;
    }
    bot.aim.rotation.x = 0;
    const pick = BOTS[Math.floor(Math.random() * BOTS.length)];
    bot.name = pick.name;
    for (const material of Object.values(bot.materials)) material.color.setHex(pick.color);
    this.botShell.color.setHex(pick.color);
    for (const part of this.armParts) part.visible = true;
    this.restHands();
    this.poseArms();
  }

  restHands() {
    const [left, right] = this.botArms;
    this.leftRest = HALL.clone().add(new Vector3(0.22, TABLE_TOP + 0.03, -0.3));
    left.hand.copy(this.leftRest);
    right.hand.copy(HALL).add(new Vector3(-0.22, TABLE_TOP + 0.03, -0.3));
    this.bot.groups.head.rotation.set(0, 0, 0);
    this.pondering = 0;
    this.thinkPose = 0;
  }

  ponder(dt) {
    const thinking = !this.result && !this.botMove && this.game.turn() !== this.playerColor;
    this.pondering = Math.max(0, Math.min(1, this.pondering + (thinking ? dt * 2.5 : -dt * 4)));
    this.thinkPose = this.pondering * this.pondering * (3 - 2 * this.pondering);
    const chin = this.bot.head(new Vector3()).add(new Vector3(0.01, -0.11, 0.14));
    this.botArms[0].hand.lerpVectors(this.leftRest, chin, this.thinkPose);
  }

  poseArms() {
    const { bot } = this;
    bot.root.updateMatrixWorld(true);
    this.botArms.forEach((arm, index) => {
      const side = index === 0 ? -1 : 1;
      const shoulder = bot.aim.localToWorld(new Vector3(side * 0.16, 0, 0.02));
      const elbow = shoulder.clone().add(arm.hand).multiplyScalar(0.5).add(new Vector3(0, -0.05, 0)).add(shoulder.clone().sub(bot.position).setY(0).normalize().multiplyScalar(0.05));
      if (index === 0 && this.thinkPose > 0) {
        const propped = HALL.clone().add(new Vector3(0.05, TABLE_TOP + 0.03, -0.33));
        elbow.lerp(propped, this.thinkPose);
      }
      span(arm.upper, shoulder, elbow);
      span(arm.fore, elbow, arm.hand);
      arm.elbow.position.copy(elbow);
      arm.fist.position.copy(arm.hand);
    });
  }

  toWorld(localPoint) {
    return this.board.localToWorld(localPoint.clone());
  }

  showStatus(text) {
    const side = this.playerColor === 'w' ? 'WHITE' : 'BLACK';
    let big = text;
    if (!big && this.game.turn() === this.playerColor) big = 'YOUR MOVE';
    else if (!big && this.clock && this.clock.running === this.playerColor) big = 'PRESS YOUR CLOCK';
    else if (!big) big = `${this.bot.name} THINKING`;
    let note = this.game.inCheck() && !this.result ? 'CHECK' : '';
    if (this.flagged) note = 'ON TIME';
    this.sign.show(`${this.bot.name} ELO ${this.elo}  -  YOU PLAY ${side}`, big, note, Boolean(this.result));
  }

  update(dt, hands, velocities) {
    this.events.finished = false;
    this.animateCrowd(dt);
    if (this.mode === 'lobby') {
      this.pressChoices(hands.map((hand) => hand && hand.position));
      return this.events;
    }
    if (this.mode !== 'game') return this.events;
    this.runAnimations(dt);
    this.tumble(dt);
    if (this.result) {
      this.celebrate(dt, hands, velocities);
      this.endTimer -= dt;
      if (this.endTimer <= 0) this.events.finished = true;
      return this.events;
    }
    if (this.clock) {
      this.runClock(dt, hands);
      if (this.result) return this.events;
    }
    this.playBot(dt);
    this.ponder(dt);
    if (this.promoting) this.pressPromotion(dt, hands);
    this.handleHands(hands);
    this.poseArms();
    return this.events;
  }

  pressChoices(points) {
    let touching = false;
    for (const choice of this.choices) {
      const pressed = points.some((point) => point && Math.abs(point.x - choice.center.x) < 0.25 && Math.abs(point.y - choice.center.y) < 0.12 && point.z - choice.center.z < 0.09);
      choice.button.position.z = choice.rest - (pressed ? 0.03 : 0);
      if (!pressed) continue;
      touching = true;
      if (this.pressLock) continue;
      this.pick(choice);
      return;
    }
    if (!touching) this.pressLock = false;
  }

  pick(choice) {
    this.sound.click();
    if (choice.page === 'elo') {
      this.chosenElo = choice.value;
      this.showLobbyPage('timing');
    } else if (choice.page === 'timing' && choice.value === 'clock') {
      this.showLobbyPage('minutes');
    } else {
      this.start(this.chosenElo, choice.page === 'minutes' ? choice.value * 60 : 0);
    }
  }

  cast(origin, direction, meshes) {
    let best = null;
    let bestDistance = Infinity;
    for (const mesh of meshes) {
      const inverse = mesh.matrixWorld.clone().invert();
      const localOrigin = origin.clone().applyMatrix4(inverse);
      const localDirection = origin.clone().add(direction).applyMatrix4(inverse).sub(localOrigin).normalize();
      const { width, height, depth } = mesh.geometry.parameters;
      const min = new Vector3(-width / 2, -height / 2, -depth / 2);
      const max = new Vector3(width / 2, height / 2, depth / 2);
      let near = -Infinity;
      let far = Infinity;
      let missed = false;
      for (const axis of ['x', 'y', 'z']) {
        if (Math.abs(localDirection[axis]) < 1e-8) {
          if (localOrigin[axis] < min[axis] || localOrigin[axis] > max[axis]) missed = true;
          continue;
        }
        const a = (min[axis] - localOrigin[axis]) / localDirection[axis];
        const b = (max[axis] - localOrigin[axis]) / localDirection[axis];
        near = Math.max(near, Math.min(a, b));
        far = Math.min(far, Math.max(a, b));
      }
      if (missed || near > far || far < 0) continue;
      if (near < bestDistance) {
        bestDistance = near;
        best = mesh;
      }
    }
    return best;
  }

  yourTurn() {
    return !this.result && !this.promoting && (!this.botMove || this.botMove.placed) && this.game.turn() === this.playerColor && !this.animations.some((entry) => entry.blocking);
  }

  handleHands(hands) {
    for (let side = 0; side < 2; side++) {
      const hand = hands[side];
      const pressed = Boolean(hand) && hand.trigger > (this.triggerWas[side] ? 0.4 : 0.6);
      if (pressed && !this.triggerWas[side]) this.grabPiece(side, hand.position);
      if (!pressed && this.triggerWas[side]) this.dropPiece(side);
      this.triggerWas[side] = pressed;
      const held = this.held[side];
      if (held && hand) {
        const position = held.entry.mesh.position;
        held.last.copy(position);
        position.copy(this.board.worldToLocal(hand.position.clone().add(held.offset)));
        this.knockInto(held);
      }
    }
  }

  victims(entry) {
    const squares = new Map();
    for (const move of this.game.moves({ square: entry.square, verbose: true })) {
      if (!move.captured) continue;
      const square = move.flags.includes('e') ? `${move.to[0]}${move.from[1]}` : move.to;
      const victim = this.pieceOn(square);
      if (victim) squares.set(victim, move.to);
    }
    return squares;
  }

  knockInto(held) {
    const position = held.entry.mesh.position;
    for (const victim of this.pieces) {
      if (victim.knocked || victim.captured || victim.color === this.playerColor) continue;
      const offset = victim.mesh.position.clone().sub(position);
      if (position.y > victim.mesh.position.y + victim.height) continue;
      offset.y = 0;
      if (offset.length() > KNOCK_REACH) continue;
      const push = position.clone().sub(held.last).setY(0);
      const speed = Math.min(1.2, Math.max(0.35, push.length() * 72));
      const direction = offset.lengthSq() > 1e-6 ? offset.normalize() : push.normalize();
      this.knock(victim, direction, speed);
    }
  }

  knock(victim, direction, speed) {
    if (direction.lengthSq() < 1e-6) direction.set(1, 0, 0);
    victim.knocked = {
      velocity: direction.clone().multiplyScalar(speed),
      axis: new Vector3().crossVectors(UP, direction).normalize(),
      angle: 0,
      base: victim.mesh.position.y,
    };
    this.sound.thud(this.toWorld(victim.mesh.position.clone()), 0.18);
  }

  tumble(dt) {
    for (const entry of this.pieces) {
      const knocked = entry.knocked;
      if (!knocked || knocked.frozen) continue;
      const { mesh } = entry;
      knocked.angle = Math.min(Math.PI / 2, knocked.angle + TIP_SPEED * dt);
      const ahead = mesh.position.clone().addScaledVector(knocked.velocity, dt);
      const top = ahead.clone().addScaledVector(knocked.velocity.clone().setY(0).normalize(), entry.height * Math.sin(knocked.angle));
      const blocked = this.pieces.some((other) => other !== entry && !other.captured && !this.held.some((held) => held && held.entry === other)
        && [ahead, top].some((point) => Math.hypot(point.x - other.mesh.position.x, point.z - other.mesh.position.z) < 0.03));
      if (blocked) knocked.velocity.set(0, 0, 0);
      else mesh.position.copy(ahead);
      knocked.velocity.multiplyScalar(Math.exp(-KNOCK_FRICTION * dt));
      mesh.position.x = Math.max(-BOARD_EDGE.x, Math.min(BOARD_EDGE.x, mesh.position.x));
      mesh.position.z = Math.max(-BOARD_EDGE.z, Math.min(BOARD_EDGE.z, mesh.position.z));
      mesh.position.y = knocked.base + (entry.type === 'p' ? 0.0165 : 0.019) * Math.sin(knocked.angle);
      mesh.quaternion.setFromAxisAngle(knocked.axis, knocked.angle).multiply(entry.rest);
    }
  }

  standUp() {
    for (const entry of this.pieces) {
      if (!entry.knocked || entry.captured || entry === this.promoting?.victim) continue;
      entry.knocked = null;
      this.slide(entry, entry.home, SNAP_TIME, false);
    }
  }

  settle(entry, square, ignore = null) {
    const center = this.local(square);
    const spot = this.squareAt(entry.mesh.position) === square ? entry.mesh.position.clone().setY(center.y) : center.clone();
    for (const other of this.pieces) {
      if (other === entry || other === ignore || other.captured) continue;
      const away = spot.clone().sub(other.home).setY(0);
      const gap = away.length();
      if (gap >= PIECE_GAP) continue;
      if (gap < 1e-4) away.set(center.x - other.home.x, 0, center.z - other.home.z);
      if (away.lengthSq() < 1e-8) away.set(1, 0, 0);
      spot.addScaledVector(away.normalize(), PIECE_GAP - gap);
    }
    return spot;
  }

  grabPiece(side, point) {
    if (!this.yourTurn() || this.held[1 - side]) return;
    let best = null;
    let bestDistance = PICK_REACH;
    for (const entry of this.pieces) {
      if (entry.captured || entry.color !== this.playerColor) continue;
      const center = this.toWorld(entry.mesh.position.clone().add(new Vector3(0, entry.height * 0.6, 0)));
      const distance = center.distanceTo(point);
      if (distance < bestDistance) {
        best = entry;
        bestDistance = distance;
      }
    }
    if (!best) return;
    const base = this.toWorld(best.mesh.position.clone());
    this.held[side] = { entry: best, offset: base.sub(point), last: best.mesh.position.clone(), victims: this.victims(best) };
    this.sound.mechanism(side, 'dry');
  }

  dropPiece(side) {
    const held = this.held[side];
    if (!held) return;
    this.held[side] = null;
    this.hideMarkers();
    const to = this.squareAt(held.entry.mesh.position);
    const taking = [...held.victims].find(([, square]) => square === to);
    if (taking && !taking[0].knocked) {
      const direction = taking[0].mesh.position.clone().sub(this.local(held.entry.square)).setY(0).normalize();
      this.knock(taking[0], direction, 0.6);
    }
    this.tryMove(held.entry, to, taking?.[0]);
    this.standUp();
  }

  tryMove(entry, to, victim = null) {
    const legal = to && to !== entry.square && this.game.moves({ square: entry.square, verbose: true }).find((move) => move.to === to);
    if (!legal) {
      this.slide(entry, entry.home, SNAP_TIME, false);
      if (to && to !== entry.square) this.sound.mechanism(1, 'dry');
      return false;
    }
    if (legal.promotion) {
      this.openPromotion(entry, to, victim);
      return true;
    }
    const move = this.game.move({ from: entry.square, to });
    this.applyMove(move, entry, false);
    return true;
  }

  applyMove(move, entry, byBot) {
    const target = this.local(move.to);
    if (move.captured) {
      const capturedSquare = move.flags.includes('e') ? `${move.to[0]}${move.from[1]}` : move.to;
      const victim = this.pieceOn(capturedSquare);
      if (victim && victim !== entry) this.capture(victim);
    }
    if (byBot) entry.home.copy(target);
    else {
      entry.home.copy(this.settle(entry, move.to));
      entry.mesh.position.copy(entry.home);
    }
    entry.square = move.to;
    if (move.flags.includes('k') || move.flags.includes('q')) {
      const rank = move.from[1];
      const [rookFrom, rookTo] = move.flags.includes('k') ? [`h${rank}`, `f${rank}`] : [`a${rank}`, `d${rank}`];
      const rook = this.pieceOn(rookFrom);
      if (rook) {
        rook.square = rookTo;
        this.slide(rook, this.local(rookTo), 0.45, true, byBot ? 0.75 : 0.05);
      }
    }
    if (move.promotion) {
      entry.mesh.removeFromParent();
      const queen = this.addPiece(move.promotion, entry.color, move.to);
      queen.home.copy(entry.home);
      queen.mesh.position.copy(entry.home);
      this.pieces.splice(this.pieces.indexOf(entry), 1);
      if (byBot) queen.mesh.visible = false;
      entry.promotedTo = queen;
    }
    if (move.captured) {
      this.sound.capture(this.toWorld(target));
      this.hypeCrowd(2.5);
    } else {
      this.sound.thud(this.toWorld(target), 0.25);
    }
    this.showStatus();
    if (this.game.isGameOver()) this.finish();
    else if (this.game.inCheck()) this.sound.check();
    else if (!byBot) this.thinkTimer = THINK_DELAY;
  }

  capture(victim) {
    const wait = victim.knocked ? 0.6 : 0;
    victim.captured = true;
    victim.square = null;
    const count = this.pieces.filter((entry) => entry.captured && entry.color === victim.color).length - 1;
    const mine = victim.color !== this.playerColor ? 1 : -1;
    const spot = new Vector3(mine * (TRAY_START - count * TRAY_STEP), TABLE_SURFACE, mine * TRAY_DEPTH);
    this.slide(victim, spot, 0.45, true, wait);
  }

  slide(entry, to, time, hop, delay = 0) {
    this.animations.push({ entry, to: to.clone(), time, clock: -delay, hop, blocking: hop });
    entry.home.copy(to);
  }

  runAnimations(dt) {
    for (const animation of [...this.animations]) {
      animation.clock += dt;
      if (animation.clock < 0) continue;
      const { entry } = animation;
      if (!animation.from) {
        animation.from = entry.mesh.position.clone();
        animation.turn = entry.mesh.quaternion.clone();
        if (entry.knocked) entry.knocked.frozen = true;
      }
      const t = Math.min(1, animation.clock / animation.time);
      entry.mesh.position.lerpVectors(animation.from, animation.to, t);
      entry.mesh.quaternion.slerpQuaternions(animation.turn, entry.rest, t);
      if (animation.hop) entry.mesh.position.y += Math.sin(t * Math.PI) * 0.08;
      if (t >= 1) this.animations.splice(this.animations.indexOf(animation), 1);
    }
  }

  showTargets(square) {
    this.hideMarkers();
    const moves = this.game.moves({ square, verbose: true });
    moves.forEach((move, index) => {
      const marker = this.markers[index];
      if (!marker) return;
      marker.position.copy(this.local(move.to)).setY(0.0105);
      marker.visible = true;
    });
  }

  hideMarkers() {
    for (const marker of this.markers) marker.visible = false;
  }

  playBot(dt) {
    if (this.botMove) {
      this.stepBotMove(dt);
      if (this.botMove) return;
    }
    if (this.game.turn() === this.playerColor || this.animations.some((entry) => entry.blocking)) return;
    if (this.clock && this.clock.running === this.playerColor) return;
    if (this.searching) return;
    this.thinkTimer -= dt * this.botPace();
    if (this.thinkTimer > 0) return;
    this.searching = true;
    this.searchId += 1;
    this.pendingSearch = this.searchId;
    this.engine.postMessage(`position fen ${this.game.fen()}`);
    let movetime = Math.min(1500, 300 + this.elo * 0.35);
    if (this.clock) movetime = Math.min(movetime, Math.max(80, (this.clock.left[this.botColor()] * 1000) / 35));
    this.engine.postMessage(`go movetime ${Math.round(movetime)}`);
  }

  engineLine(line) {
    if (!line.startsWith('bestmove')) return;
    if (!this.searching || this.pendingSearch !== this.searchId || this.mode !== 'game' || this.result) {
      this.searching = false;
      return;
    }
    this.searching = false;
    const best = line.split(' ')[1];
    let move = null;
    const moves = this.game.moves({ verbose: true });
    if (Math.random() < this.blunderChance()) move = moves[Math.floor(Math.random() * moves.length)];
    else move = moves.find((candidate) => candidate.from === best.slice(0, 2) && candidate.to === best.slice(2, 4) && (!candidate.promotion || candidate.promotion === (best[4] || 'q')));
    if (!move) move = moves[0];
    this.beginBotMove(move);
  }

  blunderChance() {
    if (this.elo >= ENGINE_MIN) return 0;
    return Math.min(0.85, ((ENGINE_MIN - this.elo) / ENGINE_MIN) * 0.95);
  }

  beginBotMove(move) {
    const entry = this.pieceOn(move.from);
    const from = this.toWorld(this.local(move.from));
    const to = this.toWorld(this.local(move.to));
    const lift = new Vector3(0, entry.height + 0.04, 0);
    const right = this.botArms[1];
    const rest = right.hand.clone();
    const steps = [
      { to: from.clone().add(lift).add(new Vector3(0, 0.06, 0)), time: 0.45 },
      { to: from.clone().add(new Vector3(0, entry.height * 0.8, 0)), time: 0.2, grab: true },
      { to: from.clone().add(lift), time: 0.2, carry: true },
      { to: to.clone().add(lift), time: 0.45, carry: true },
      { to: to.clone().add(new Vector3(0, entry.height * 0.8, 0)), time: 0.2, carry: true, place: true },
    ];
    if (this.clock) {
      this.clockGroup.updateMatrixWorld(true);
      const button = this.clockButtons[1].getWorldPosition(new Vector3());
      steps.push({ to: button.clone().add(new Vector3(0, 0.07, 0)), time: 0.3 }, { to: button.clone().add(new Vector3(0, 0.012, 0)), time: 0.1, press: true });
    }
    steps.push({ to: rest, time: 0.45 });
    const pace = this.botPace();
    for (const step of steps) step.time /= pace;
    this.botMove = { move, entry, steps, index: 0, clock: 0, start: right.hand.clone() };
  }

  stepBotMove(dt) {
    const plan = this.botMove;
    const step = plan.steps[plan.index];
    plan.clock += dt;
    const t = Math.min(1, plan.clock / step.time);
    const eased = t * t * (3 - 2 * t);
    const hand = this.botArms[1].hand;
    hand.lerpVectors(plan.start, step.to, eased);
    if (step.carry) {
      const base = hand.clone().sub(new Vector3(0, plan.entry.height * 0.8, 0));
      plan.entry.mesh.position.copy(this.board.worldToLocal(base));
    }
    if (t < 1) return;
    plan.index += 1;
    plan.clock = 0;
    plan.start = hand.clone();
    if (step.press) this.pressClock(this.botColor());
    if (step.place) {
      plan.placed = true;
      const move = this.game.move({ from: plan.move.from, to: plan.move.to, promotion: plan.move.promotion || undefined });
      plan.entry.mesh.position.copy(this.local(move.to));
      this.applyMove(move, plan.entry, true);
      if (plan.entry.promotedTo) plan.entry.promotedTo.mesh.visible = true;
    }
    if (plan.index >= plan.steps.length) this.botMove = null;
  }

  finish() {
    this.hideMarkers();
    let winner = null;
    if (this.flagged) winner = this.flagged === 'w' ? 'b' : 'w';
    else if (this.game.isCheckmate()) winner = this.game.turn() === 'w' ? 'b' : 'w';
    if (winner === this.playerColor) this.result = 'win';
    else if (winner) this.result = 'loss';
    else this.result = 'draw';
    this.endTimer = END_DELAY;
    const titles = { win: 'YOU WIN', loss: `${this.bot.name} WINS`, draw: 'DRAW' };
    this.showStatus(titles[this.result]);
    this.sound.chime(this.result !== 'loss');
    this.hypeCrowd(this.result === 'win' ? 5 : 2);
    if (this.result === 'win') this.startCelebration();
  }

  startCelebration() {
    this.facepalm = 0;
    for (const entry of this.pieces) {
      if (entry.captured) continue;
      const world = this.toWorld(entry.mesh.position.clone());
      this.scene.attach(entry.mesh);
      const shape = new CANNON.Cylinder(0.02, 0.022, entry.height, 8);
      const body = new CANNON.Body({ mass: 0.05, material: solid, linearDamping: 0.05, angularDamping: 0.1 });
      body.addShape(shape, new CANNON.Vec3(0, entry.height / 2, 0));
      body.position.set(world.x, world.y, world.z);
      body.allowSleep = true;
      this.toys.physics.addBody(body);
      this.bodies.push({ body, entry });
    }
    this.botKing = this.bodies.find(({ entry }) => entry.type === 'k' && entry.color !== this.playerColor);
  }

  celebrate(dt, hands, velocities) {
    for (const { body, entry } of this.bodies) {
      if (this.grabbed?.entry === entry) continue;
      entry.mesh.position.set(body.position.x, body.position.y, body.position.z);
      entry.mesh.quaternion.set(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w);
    }
    if (this.result !== 'win') {
      this.poseArms();
      return;
    }
    this.facepalm = Math.min(1, this.facepalm + dt * 2);
    const face = this.bot.head(new Vector3()).add(new Vector3(0.01, 0.01, 0.14));
    this.botArms[0].hand.lerpVectors(this.leftRest, face, this.facepalm * this.facepalm * (3 - 2 * this.facepalm));
    this.thinkPose = this.facepalm;
    this.poseArms();
    for (let side = 0; side < 2; side++) {
      const hand = hands[side];
      const gripping = Boolean(hand) && (hand.squeeze > 0.6 || hand.trigger > 0.6);
      if (gripping && !this.gripWas[side] && this.botKing && !this.grabbed) {
        const king = this.botKing.body.position;
        if (hand.position.distanceTo(new Vector3(king.x, king.y + 0.04, king.z)) < 0.1) this.grabbed = { ...this.botKing, side };
      }
      if (this.grabbed?.side === side) {
        if (gripping) {
          this.grabbed.body.position.set(hand.position.x, hand.position.y - 0.04, hand.position.z);
          this.grabbed.body.velocity.set(0, 0, 0);
          this.grabbed.entry.mesh.position.copy(hand.position).y -= 0.04;
        } else {
          const velocity = velocities[side] || new Vector3();
          this.grabbed.body.velocity.set(velocity.x * 1.4, velocity.y * 1.4, velocity.z * 1.4);
          this.grabbed.body.wakeUp();
          this.grabbed = null;
          this.cheer();
        }
      }
      this.gripWas[side] = gripping;
    }
  }

  cheer() {
    this.hypeCrowd(6);
    this.sound.chime(true);
  }

  hypeCrowd(level) {
    for (const fan of this.crowd) fan.hype = Math.max(fan.hype, level);
    this.sound.crowd(this.crowdCenter, Math.min(1, 0.25 + level * 0.13), 1.2 + level * 0.45);
  }

  pointerGame(origin, direction, down, up) {
    if (this.clock && down && !this.result) {
      this.clockGroup.updateMatrixWorld(true);
      if (this.cast(origin, direction, [this.clockButtons[0], this.clockBody])) {
        this.pressClock(this.playerColor);
        return;
      }
    }
    if (this.promoting) {
      if (!down || this.promoting.armed > 0) return;
      this.promotionMenu.updateMatrixWorld(true);
      const hit = this.cast(origin, direction, this.promotionChoices.map((choice) => choice.button));
      const choice = this.promotionChoices.find((entry) => entry.button === hit);
      if (choice) this.choosePromotion(choice.type);
      return;
    }
    const plane = (BOARD_TOP - origin.y) / direction.y;
    if (!(plane > 0)) return;
    const point = origin.clone().addScaledVector(direction, plane);
    if (this.result === 'win') {
      if (!down) return;
      const king = this.botKing;
      if (king && new Vector3(king.body.position.x, king.body.position.y, king.body.position.z).distanceTo(point) < 0.06) {
        const toward = this.crowd[Math.floor(this.crowd.length / 2)].base.clone().add(new Vector3(0, 1, 0)).sub(point);
        const flat = Math.hypot(toward.x, toward.z);
        const time = 1.1;
        king.body.velocity.set(toward.x / time, (toward.y + 0.5 * 9.8 * time * time) / time, toward.z / time);
        king.body.angularVelocity.set(6, 2, 4);
        king.body.wakeUp();
        if (flat > 0) this.cheer();
        return;
      }
      for (const { body } of this.bodies) {
        const away = new Vector3(body.position.x - point.x, 0, body.position.z - point.z);
        const distance = away.length();
        if (distance > 0.3) continue;
        away.normalize().multiplyScalar(3 * (1 - distance / 0.3) + 1);
        body.velocity.set(away.x, 1.2, away.z);
        body.angularVelocity.set(Math.random() * 8, 0, Math.random() * 8);
        body.wakeUp();
      }
      this.sound.punch(point, 0.6);
      return;
    }
    const local = this.board.worldToLocal(point.clone());
    if (this.dragging) this.dragging.mesh.position.set(local.x, 0.04, local.z);
    if (down) {
      const square = this.squareAt(local);
      const own = square && this.pieceOn(square);
      if (this.selected && (!own || own.color !== this.playerColor)) {
        this.tryMove(this.selected, square);
        this.selected = null;
        this.hideMarkers();
      } else if (own && own.color === this.playerColor && this.yourTurn()) {
        this.selected = own;
        this.dragging = own;
        this.showTargets(own.square);
      }
    }
    if (up && this.dragging) {
      const square = this.squareAt(local);
      const entry = this.dragging;
      this.dragging = null;
      if (square && square !== entry.square) {
        this.tryMove(entry, square);
        this.selected = null;
        this.hideMarkers();
      } else {
        entry.mesh.position.copy(entry.home);
      }
    }
  }

  deskView() {
    return { position: BOARD_CENTER.clone().add(new Vector3(0, 0.66, 0.52)), pitch: -0.92 };
  }

  animateCrowd(dt) {
    for (const fan of this.crowd) {
      fan.phase += dt * (3 + fan.hype * 1.5);
      fan.hype = Math.max(0, fan.hype - dt * 0.4);
      const excitement = Math.min(1, 0.25 + fan.hype * 0.3);
      const bounce = Math.max(0, Math.sin(fan.phase * 1.3)) * 0.08 * excitement;
      fan.group.position.copy(fan.base).setY(fan.base.y + bounce);
      fan.arms.forEach((arm, index) => {
        const wave = Math.sin(fan.phase + index * 1.7);
        arm.rotation.x = 0.4 + excitement * (1.5 + wave * 0.5);
        arm.rotation.z = (index === 0 ? 1 : -1) * excitement * 0.35;
      });
    }
  }
}

