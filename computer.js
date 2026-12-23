import {
  Group, Mesh, BoxGeometry, PlaneGeometry, MeshLambertMaterial, MeshBasicMaterial, CanvasTexture,
  Box3, Vector3, Quaternion, SRGBColorSpace,
} from 'three';
import { BoxCollider } from './physics.js';
import { HATS, ANTENNAS, EYE_COLORS, EYE_SHAPES, HAT_TINTS, TIP_MODES } from './cosmetics.js';
import { DIFFICULTY, MAX_BOTS } from './match.js';

const STORAGE_KEY = 'canopy-look';
const OLD_COLOR_KEY = 'canopy-color';
const CHANNELS = [
  { name: 'RED', key: 'r', ink: '#ff5a4a' },
  { name: 'GREEN', key: 'g', ink: '#6ee068' },
  { name: 'BLUE', key: 'b', ink: '#5aa8ff' },
];
const PAGES = [
  { name: 'COLOR' },
  { name: 'HAT', list: HATS.map((hat) => hat.name), key: 'hat', options: HAT_TINTS, optionKey: 'hatTint', optionTitle: 'HAT COLOR' },
  { name: 'ANTENNA', list: ANTENNAS.map((antenna) => antenna.name), key: 'antenna', options: TIP_MODES, optionKey: 'tip', optionTitle: 'TIP LIGHT' },
  { name: 'EYES', list: EYE_COLORS.map((eye) => eye.name), key: 'eyes', options: EYE_SHAPES, optionKey: 'eyeShape', optionTitle: 'SHAPE' },
  { name: 'MATCH' },
  { name: 'SPEED' },
];
const MATCH_PAGE = 4;
const SPEED_PAGE = 5;
const DEFAULT_LOOK = { r: 5, g: 5, b: 5, hat: 0, hatTint: 0, antenna: 1, tip: 0, eyes: 0, eyeShape: 0, difficulty: 1, bots: 5, speed: 3 };
const LIMITS = {
  r: 10, g: 10, b: 10, hat: HATS.length, hatTint: 3, antenna: ANTENNAS.length, tip: 3, eyes: EYE_COLORS.length, eyeShape: 3,
  difficulty: DIFFICULTY.length, bots: MAX_BOTS + 1, speed: 10,
};

export function speedLimit(digit) {
  return digit === 0 ? Infinity : 3.5 + digit;
}
const SCREEN_BG = '#0d140e';
const SCREEN_INK = '#cfe8c4';
const SCREEN_DIM = '#5f7559';
const FONT = '"Courier New", monospace';

function readStored(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

function loadLook() {
  const saved = readStored(STORAGE_KEY) || readStored(OLD_COLOR_KEY) || {};
  const look = { ...DEFAULT_LOOK };
  for (const [key, limit] of Object.entries(LIMITS)) {
    const value = saved[key];
    if (Number.isInteger(value) && value >= 0 && value < limit) look[key] = value;
  }
  if (look.bots < 1) look.bots = DEFAULT_LOOK.bots;
  return look;
}

function saveLook(look) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(look));
  } catch {
    return false;
  }
  return true;
}

function labelTexture(text, wide) {
  const canvas = document.createElement('canvas');
  canvas.width = wide ? 368 : 128;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  context.fillStyle = '#d8dcd6';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#1b201a';
  context.font = `bold ${wide ? (text.length > 6 ? 50 : 58) : 70}px ${FONT}`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(text, canvas.width / 2, canvas.height / 2 + 4);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export class Computer {
  constructor(scene, world, position, { onLook, onToggleMatch, matchRunning, onDodgeball, onVolleyball, onBoss, onBossTwo, onChess, onMonster, onTag, onSandbox }) {
    this.onLook = onLook;
    this.onVolleyball = onVolleyball;
    this.onBoss = onBoss;
    this.onBossTwo = onBossTwo;
    this.onChess = onChess;
    this.onMonster = onMonster;
    this.onTag = onTag;
    this.onSandbox = onSandbox;
    this.onDodgeball = onDodgeball;
    this.onToggleMatch = onToggleMatch;
    this.matchRunning = matchRunning;
    this.look = loadLook();
    this.page = 0;
    this.channel = 0;
    this.saved = true;
    this.root = new Group();
    this.root.position.copy(position);
    scene.add(this.root);

    const wood = new MeshLambertMaterial({ color: 0x8a5d36, flatShading: true });
    const casing = new MeshLambertMaterial({ color: 0x3b403c, flatShading: true });
    const keySide = new MeshLambertMaterial({ color: 0xa9aea6 });

    const solid = (material, surface, x, y, z, width, height, depth) => {
      const mesh = new Mesh(new BoxGeometry(width, height, depth), material);
      mesh.position.set(x, y, z);
      this.root.add(mesh);
      world.add(new BoxCollider(mesh.position.clone().add(position), new Vector3(width, height, depth), new Quaternion(), surface));
      return mesh;
    };

    solid(wood, 'wood', 0, 0.46, 0, 1.5, 0.08, 0.62);
    for (const [x, z] of [[-0.68, -0.24], [0.68, -0.24], [-0.68, 0.24], [0.68, 0.24]]) {
      solid(wood, 'wood', x, 0.21, z, 0.08, 0.42, 0.08);
    }
    solid(casing, 'metal', 0, 0.62, -0.22, 0.1, 0.24, 0.08);
    solid(casing, 'metal', 0, 1.06, -0.22, 1.26, 0.68, 0.08);

    this.canvas = document.createElement('canvas');
    this.canvas.width = 1024;
    this.canvas.height = 512;
    this.screenTexture = new CanvasTexture(this.canvas);
    this.screenTexture.colorSpace = SRGBColorSpace;
    const screen = new Mesh(new PlaneGeometry(1.16, 0.58), new MeshBasicMaterial({ map: this.screenTexture }));
    screen.position.set(0, 1.06, -0.176);
    this.root.add(screen);

    this.buttons = [];
    const addButton = (label, x, z, width, action) => {
      const top = new MeshBasicMaterial({ map: labelTexture(label, width > 0.12) });
      const materials = [keySide, keySide, top, keySide, keySide, keySide];
      const mesh = new Mesh(new BoxGeometry(width, 0.03, 0.09), materials);
      mesh.position.set(x, 0.514, z);
      this.root.add(mesh);
      const bounds = new Box3(
        new Vector3(x - width / 2, 0.5, z - 0.045).add(position),
        new Vector3(x + width / 2, 0.529, z + 0.045).add(position),
      );
      this.buttons.push({ mesh, bounds, action, held: false, cooldown: 0 });
    };

    const pageKeys = [[-0.56, -0.04], [-0.56, 0.08], [0.56, -0.04], [0.56, 0.08], [-0.56, 0.19], [0.56, 0.19]];
    PAGES.forEach((page, index) => {
      const [x, z] = pageKeys[index];
      addButton(page.name, x, z, 0.17, () => { this.page = index; });
    });
    addButton('DODGEBALL', -0.56, -0.15, 0.17, () => this.onDodgeball());
    addButton('VOLLEYBALL', 0.56, -0.15, 0.17, () => this.onVolleyball());
    addButton('BOSS', -0.3, -0.15, 0.2, () => this.onBoss());
    addButton('CHESS', 0, -0.15, 0.18, () => this.onChess());
    addButton('BOSS 2', 0.3, -0.15, 0.2, () => this.onBossTwo());
    addButton('MONSTER', -0.39, 0.19, 0.15, () => this.onMonster());
    addButton('TAG', 0.39, 0.19, 0.15, () => this.onTag());
    addButton('SANDBOX', -0.39, 0.08, 0.15, () => this.onSandbox());
    [0, 1, 2].forEach((option) => {
      addButton(`OPTION ${option + 1}`, -0.3 + option * 0.3, -0.04, 0.26, () => this.pickOption(option));
    });
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].forEach((digit, index) => {
      const row = Math.floor(index / 5);
      const column = index % 5;
      addButton(String(digit), -0.26 + column * 0.13, 0.08 + row * 0.11, 0.1, () => this.pickDigit(digit));
    });

    this.draw();
    this.onLook(this.look);
  }

  pickOption(option) {
    const page = PAGES[this.page];
    if (this.page === MATCH_PAGE) {
      this.change('difficulty', option);
      return;
    }
    if (this.page === SPEED_PAGE) return;
    if (!page.list) {
      this.channel = option;
      return;
    }
    this.change(page.optionKey, option);
  }

  pickDigit(digit) {
    const page = PAGES[this.page];
    if (this.page === MATCH_PAGE) {
      if (digit === 0) this.onToggleMatch();
      else this.change('bots', digit);
      return;
    }
    if (this.page === SPEED_PAGE) {
      this.change('speed', digit);
      return;
    }
    this.change(page.list ? page.key : CHANNELS[this.channel].key, digit);
  }

  change(key, value) {
    this.look[key] = value;
    this.saved = saveLook(this.look);
    this.onLook(this.look);
  }

  update(dt, tips, radius) {
    let pressed = -1;
    for (const button of this.buttons) {
      button.cooldown = Math.max(0, button.cooldown - dt);
      let touching = -1;
      for (let i = 0; i < tips.length; i++) {
        if (tips[i] && button.bounds.distanceToPoint(tips[i]) < radius) touching = i;
      }
      if (touching >= 0 && !button.held && button.cooldown === 0) {
        button.action();
        button.cooldown = 0.2;
        pressed = touching;
        this.draw();
      }
      button.held = touching >= 0;
      button.mesh.position.y = button.held ? 0.5 : 0.514;
    }
    return pressed;
  }

  draw() {
    const context = this.canvas.getContext('2d');
    const { width, height } = this.canvas;
    context.fillStyle = SCREEN_BG;
    context.fillRect(0, 0, width, height);
    context.textBaseline = 'top';
    context.fillStyle = SCREEN_INK;
    context.font = `bold 54px ${FONT}`;
    context.fillText('CanopyOS', 48, 30);

    context.font = `bold 26px ${FONT}`;
    let tabX = 340;
    PAGES.forEach((page, index) => {
      const active = index === this.page;
      const tabWidth = context.measureText(page.name).width + 24;
      context.fillStyle = active ? SCREEN_INK : '#1c2a1e';
      context.fillRect(tabX, 40, tabWidth, 40);
      context.fillStyle = active ? SCREEN_BG : SCREEN_DIM;
      context.fillText(page.name, tabX + 12, 48);
      tabX += tabWidth + 10;
    });
    context.fillStyle = SCREEN_INK;
    context.fillRect(48, 100, width - 96, 4);

    if (this.page === MATCH_PAGE) this.drawMatch(context);
    else if (this.page === SPEED_PAGE) this.drawSpeed(context);
    else if (PAGES[this.page].list) this.drawList(context, PAGES[this.page]);
    else this.drawColor(context);

    if (!this.saved) {
      context.fillStyle = '#e0a040';
      context.font = `bold 26px ${FONT}`;
      context.fillText('THIS BROWSER CANNOT SAVE YOUR LOOK', 48, 470);
    }
    this.screenTexture.needsUpdate = true;
  }

  drawColor(context) {
    const { look } = this;
    context.font = `bold 40px ${FONT}`;
    CHANNELS.forEach((channel, index) => {
      const y = 150 + index * 72;
      const value = look[channel.key];
      const active = index === this.channel;
      context.fillStyle = active ? SCREEN_INK : SCREEN_DIM;
      context.fillText(`${active ? '>' : ' '} OPTION ${index + 1}  ${channel.name.padEnd(5)}  ${value}`, 48, y);
      context.fillStyle = '#26332a';
      context.fillRect(640, y + 6, 180, 30);
      context.fillStyle = channel.ink;
      context.fillRect(640, y + 6, (180 * value) / 9, 30);
    });
    context.fillStyle = SCREEN_INK;
    context.fillRect(852, 144, 124, 212);
    context.fillStyle = `rgb(${Math.round((look.r / 9) * 255)}, ${Math.round((look.g / 9) * 255)}, ${Math.round((look.b / 9) * 255)})`;
    context.fillRect(858, 150, 112, 200);
  }

  drawMatch(context) {
    const { look } = this;
    context.font = `bold 30px ${FONT}`;
    context.fillStyle = SCREEN_INK;
    context.fillText('DIFFICULTY', 48, 126);
    DIFFICULTY.forEach((level, index) => {
      const y = 176 + index * 56;
      const active = index === look.difficulty;
      if (active) {
        context.fillStyle = SCREEN_INK;
        context.fillRect(40, y - 6, 300, 44);
      }
      context.fillStyle = active ? SCREEN_BG : SCREEN_DIM;
      context.fillText(`OPTION ${index + 1}  ${level.name}`, 48, y);
    });
    context.fillStyle = SCREEN_INK;
    context.fillText('BOTS', 420, 126);
    context.font = `bold 120px ${FONT}`;
    context.fillText(String(look.bots), 420, 170);
    context.font = `bold 26px ${FONT}`;
    context.fillStyle = SCREEN_DIM;
    context.fillText('1-9', 520, 230);
    const running = this.matchRunning();
    context.font = `bold 30px ${FONT}`;
    context.fillStyle = running ? '#6ee068' : SCREEN_DIM;
    context.fillText(running ? 'MATCH RUNNING' : 'NO MATCH', 680, 126);
    context.fillStyle = SCREEN_INK;
    context.fillText(running ? '0  STOP' : '0  START', 680, 176);
  }

  drawSpeed(context) {
    const digit = this.look.speed;
    const limit = speedLimit(digit);
    context.font = `bold 30px ${FONT}`;
    context.fillStyle = SCREEN_INK;
    context.fillText('TOP SPEED', 48, 126);
    context.font = `bold 120px ${FONT}`;
    context.fillText(limit === Infinity ? 'NONE' : limit.toFixed(1), 48, 170);
    context.font = `bold 30px ${FONT}`;
    context.fillStyle = SCREEN_DIM;
    context.fillText(limit === Infinity ? '' : 'M/S', 400, 250);
    context.fillText('1-9  SLOW TO FAST', 48, 320);
    context.fillText('0    NO LIMIT', 48, 366);
    context.fillText('3    NORMAL', 48, 412);
    for (let i = 0; i < 10; i++) {
      const lit = digit === 0 || (i + 1 <= digit);
      context.fillStyle = lit ? (i < 6 ? '#6ee068' : '#f2c230') : '#26332a';
      context.fillRect(620 + i * 34, 300 - i * 14, 26, 40 + i * 14);
    }
  }

  drawList(context, page) {
    const current = this.look[page.key];
    context.font = `bold 32px ${FONT}`;
    page.list.forEach((name, index) => {
      const column = index < 5 ? 0 : 1;
      const x = 48 + column * 340;
      const y = 126 + (index % 5) * 52;
      const active = index === current;
      if (active) {
        context.fillStyle = SCREEN_INK;
        context.fillRect(x - 8, y - 6, 320, 46);
      }
      context.fillStyle = active ? SCREEN_BG : SCREEN_DIM;
      context.fillText(`${index}  ${name}`, x, y);
    });
    const option = this.look[page.optionKey];
    context.font = `bold 28px ${FONT}`;
    context.fillStyle = SCREEN_INK;
    context.fillText(page.optionTitle, 740, 126);
    page.options.forEach((name, index) => {
      const y = 178 + index * 56;
      const active = index === option;
      if (active) {
        context.fillStyle = SCREEN_INK;
        context.fillRect(732, y - 6, 252, 44);
      }
      context.fillStyle = active ? SCREEN_BG : SCREEN_DIM;
      context.fillText(`${index + 1} ${name}`, 740, y);
    });
  }
}
