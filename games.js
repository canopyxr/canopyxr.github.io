import {
  Group, Mesh, BoxGeometry, CylinderGeometry, PlaneGeometry, MeshBasicMaterial, MeshLambertMaterial, CanvasTexture,
  SRGBColorSpace, Vector3,
} from 'three';

const FONT = '"Courier New", monospace';
const INK = '#cfe8c4';
const DIM = '#5f7559';
const GOLD = '#f2c230';
const RANGE_ROUND = 45;
const HOOP_ROUND = 60;
const TARGET_RADIUS = 0.3;
const TARGET_ARM = 0.32;
const BULLSEYE = 0.1;

function readBest(key) {
  try {
    return Number(localStorage.getItem(key)) || 0;
  } catch {
    return 0;
  }
}

function writeBest(key, value) {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    return false;
  }
  return true;
}

export class Scoreboard {
  constructor(width, height) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 512;
    this.canvas.height = Math.round((512 * height) / width);
    this.texture = new CanvasTexture(this.canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.mesh = new Mesh(new PlaneGeometry(width, height), new MeshBasicMaterial({ map: this.texture }));
    this.key = '';
  }

  show(title, big, note, highlight = false) {
    const key = `${title}|${big}|${note}|${highlight}`;
    if (key === this.key) return;
    this.key = key;
    const context = this.canvas.getContext('2d');
    const { width, height } = this.canvas;
    context.fillStyle = '#0d140e';
    context.fillRect(0, 0, width, height);
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillStyle = DIM;
    context.font = `bold ${Math.round(height * 0.16)}px ${FONT}`;
    context.fillText(title, width / 2, height * 0.18);
    context.fillStyle = highlight ? GOLD : INK;
    context.font = `bold ${Math.round(height * 0.38)}px ${FONT}`;
    context.fillText(big, width / 2, height * 0.52);
    context.fillStyle = DIM;
    context.font = `bold ${Math.round(height * 0.13)}px ${FONT}`;
    context.fillText(note, width / 2, height * 0.85);
    this.texture.needsUpdate = true;
  }
}

function ringTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  const rings = ['#f4f2ec', '#1b1d1f', '#2f7de0', '#d23b2b', '#f2c230'];
  rings.forEach((color, index) => {
    context.fillStyle = color;
    context.beginPath();
    context.arc(128, 128, 128 - index * 25.6, 0, Math.PI * 2);
    context.fill();
  });
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export class ShootingRange {
  constructor(scene, props, sound) {
    this.sound = sound;
    this.best = readBest('canopy-range-best');
    this.score = 0;
    this.clock = 0;
    this.running = false;
    this.finished = false;
    this.newBest = false;
    this.spawnTimer = 0;
    const face = new MeshBasicMaterial({ map: ringTexture() });
    const edge = new MeshLambertMaterial({ color: 0xc3c8ca, flatShading: true });
    const metal = new MeshLambertMaterial({ color: 0x3a3d40, flatShading: true });
    this.targets = props.targets.map(({ base, height }) => {
      const pivotHeight = height - TARGET_ARM;
      const post = new Mesh(new CylinderGeometry(0.035, 0.04, pivotHeight, 8), metal);
      post.position.set(base.x, pivotHeight / 2, base.z);
      const pivot = new Group();
      pivot.position.set(base.x, pivotHeight, base.z);
      const disk = new Group();
      disk.position.y = TARGET_ARM;
      const plate = new Mesh(new CylinderGeometry(TARGET_RADIUS, TARGET_RADIUS, 0.025, 28), [edge, face, edge]);
      plate.rotation.x = Math.PI / 2;
      const arm = new Mesh(new BoxGeometry(0.04, TARGET_ARM - TARGET_RADIUS + 0.02, 0.02), metal);
      arm.position.y = -TARGET_RADIUS - (TARGET_ARM - TARGET_RADIUS) / 2 + 0.01;
      arm.position.z = -0.024;
      disk.add(plate, arm);
      pivot.add(disk);
      const hinge = new Mesh(new CylinderGeometry(0.03, 0.03, 0.1, 10), metal);
      hinge.rotation.z = Math.PI / 2;
      hinge.position.set(base.x, pivotHeight, base.z);
      scene.add(post, pivot, hinge);
      return { pivot, disk, raised: 1, goal: 1, timer: 0 };
    });

    this.board = new Scoreboard(1.1, 0.6);
    const holder = new Group();
    holder.position.copy(props.board.position);
    holder.rotation.y = props.board.yaw;
    const backing = new Mesh(new BoxGeometry(1.2, 0.7, 0.06), metal);
    this.board.mesh.position.z = 0.031;
    holder.add(backing, this.board.mesh);
    scene.add(holder);
    this.drawIdle();
  }

  drawIdle() {
    if (this.finished) this.board.show(this.newBest ? 'NEW BEST' : 'FINAL SCORE', String(this.score), `BEST ${this.best}`, this.newBest);
    else this.board.show('SHOOTING RANGE', 'READY', `BEST ${this.best}`);
  }

  start() {
    this.running = true;
    this.finished = false;
    this.score = 0;
    this.clock = RANGE_ROUND;
    this.spawnTimer = 1;
    for (const target of this.targets) target.goal = 0;
    this.sound.chime(true);
  }

  finish() {
    this.running = false;
    this.finished = true;
    this.newBest = this.score > this.best;
    if (this.newBest) {
      this.best = this.score;
      writeBest('canopy-range-best', this.best);
    }
    for (const target of this.targets) target.goal = 1;
    this.sound.buzzer();
    this.drawIdle();
  }

  hit(origin, direction, limit) {
    let best = null;
    const center = new Vector3();
    for (const target of this.targets) {
      if (target.raised < 0.9) continue;
      target.disk.getWorldPosition(center);
      if (Math.abs(direction.z) < 1e-6) continue;
      const t = (center.z + 0.013 - origin.z) / direction.z;
      if (t < 0 || t > limit || (best && t > best.distance)) continue;
      const point = origin.clone().addScaledVector(direction, t);
      const ring = point.distanceTo(center);
      if (ring > TARGET_RADIUS) continue;
      best = { distance: t, parent: target.disk, target, ring, point };
    }
    return best;
  }

  register(hit) {
    const { target, ring, point } = hit;
    const bullseye = ring < BULLSEYE;
    this.sound.ding(point, bullseye);
    target.goal = 0;
    target.timer = this.running ? 0 : 2;
    if (this.running) this.score += bullseye ? 2 : 1;
  }

  target(origin, direction, limit) {
    const found = this.hit(origin, direction, limit);
    if (found) this.register(found);
    return found;
  }

  update(dt) {
    if (this.running) {
      this.clock -= dt;
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnTimer = 0.9 + Math.random() * 0.6;
        const down = this.targets.filter((target) => target.goal === 0 && target.raised < 0.05);
        if (down.length) {
          const target = down[Math.floor(Math.random() * down.length)];
          target.goal = 1;
          target.timer = 2.4;
        }
      }
      if (this.clock <= 0) this.finish();
      else this.board.show('SCORE', String(this.score), `TIME ${Math.ceil(this.clock)}`);
    }
    for (const target of this.targets) {
      if (target.timer > 0) {
        target.timer -= dt;
        if (target.timer <= 0) target.goal = this.running ? 0 : 1;
      }
      const speed = target.goal > target.raised ? 5 : 7;
      target.raised += Math.sign(target.goal - target.raised) * Math.min(Math.abs(target.goal - target.raised), speed * dt);
      target.pivot.rotation.x = -(1 - target.raised) * (Math.PI / 2);
    }
  }
}

export class HoopChallenge {
  constructor(scene, props, sound) {
    this.sound = sound;
    this.best = readBest('canopy-hoop-best');
    this.score = 0;
    this.clock = 0;
    this.running = false;
    this.finished = false;
    this.newBest = false;
    this.board = new Scoreboard(0.58, 0.26);
    this.board.mesh.position.copy(props.panel).add(new Vector3(-0.002, 0, 0));
    this.board.mesh.rotation.y = -Math.PI / 2;
    scene.add(this.board.mesh);
    this.drawIdle();
  }

  drawIdle() {
    if (this.finished) this.board.show(this.newBest ? 'NEW BEST' : 'BASKETS', String(this.score), `BEST ${this.best}`, this.newBest);
    else this.board.show('HOOPS', String(this.score), `BEST ${this.best}`);
  }

  start() {
    this.running = true;
    this.finished = false;
    this.score = 0;
    this.clock = HOOP_ROUND;
    this.sound.chime(true);
  }

  basket() {
    if (!this.running && this.finished) {
      this.finished = false;
      this.score = 0;
    }
    this.score += 1;
    if (!this.running) this.drawIdle();
  }

  update(dt) {
    if (!this.running) return;
    this.clock -= dt;
    if (this.clock > 0) {
      this.board.show(`TIME ${Math.ceil(this.clock)}`, String(this.score), `BEST ${this.best}`);
      return;
    }
    this.running = false;
    this.finished = true;
    this.newBest = this.score > this.best;
    if (this.newBest) {
      this.best = this.score;
      writeBest('canopy-hoop-best', this.best);
    }
    this.sound.buzzer();
    this.drawIdle();
  }
}

const FRAMES = 10;

function frameMarks(rolls) {
  const marks = [];
  for (let frame = 0, index = 0; frame < FRAMES && index < rolls.length; frame++) {
    const first = rolls[index];
    if (frame < FRAMES - 1) {
      if (first === 10) {
        marks.push(['X']);
        index += 1;
        continue;
      }
      const second = rolls[index + 1];
      marks.push([first === 0 ? '-' : String(first), second === undefined ? '' : (first + second === 10 ? '/' : (second === 0 ? '-' : String(second)))]);
      index += 2;
      continue;
    }
    const last = rolls.slice(index);
    marks.push(last.map((pins, roll) => {
      if (pins === 10 && (roll === 0 || last[roll - 1] === 10 || (roll === 2 && last[0] + last[1] === 10))) return 'X';
      if (roll > 0 && last[roll - 1] !== 10 && last[roll - 1] + pins === 10 && !(roll === 2 && last[0] + last[1] === 10 && last[0] !== 10)) return '/';
      return pins === 0 ? '-' : String(pins);
    }));
    index = rolls.length;
  }
  return marks;
}

export function bowlingTotals(rolls) {
  const totals = [];
  let total = 0;
  let index = 0;
  for (let frame = 0; frame < FRAMES; frame++) {
    const first = rolls[index];
    if (first === undefined) break;
    if (first === 10) {
      if (rolls[index + 2] === undefined) break;
      total += 10 + rolls[index + 1] + rolls[index + 2];
      index += 1;
    } else {
      const second = rolls[index + 1];
      if (second === undefined) break;
      if (first + second === 10) {
        if (rolls[index + 2] === undefined) break;
        total += 10 + rolls[index + 2];
      } else {
        total += first + second;
      }
      index += 2;
    }
    totals.push(total);
  }
  return totals;
}

export class Bowling {
  constructor(scene, toys, props, sound) {
    this.toys = toys;
    this.sound = sound;
    this.foul = props.foul;
    this.pins = toys.items.filter((item) => item.name === 'pin');
    this.ball = toys.items.find((item) => item.name === 'bowling ball');
    this.best = readBest('canopy-bowling-best');
    this.canvas = document.createElement('canvas');
    this.canvas.width = 1024;
    this.canvas.height = 400;
    this.texture = new CanvasTexture(this.canvas);
    this.texture.colorSpace = SRGBColorSpace;
    const board = new Mesh(new PlaneGeometry(1.76, 0.68), new MeshBasicMaterial({ map: this.texture }));
    board.position.copy(props.board);
    board.rotation.y = Math.PI / 2;
    scene.add(board);
    this.newGame();
  }

  newGame() {
    this.rolls = [];
    this.frameRoll = 0;
    this.state = 'ready';
    this.timer = 0;
    this.over = false;
    this.resetPins();
    this.toys.home(this.ball);
    this.draw();
  }

  resetPins() {
    for (const pin of this.pins) this.toys.home(pin);
    this.standingBefore = this.pins.length;
  }

  standing() {
    return this.pins.filter((pin) => {
      if (pin.hidden) return false;
      const up = new Vector3(0, 1, 0).applyQuaternion(pin.mesh.quaternion).y;
      const moved = Math.hypot(pin.mesh.position.x - pin.home.position.x, pin.mesh.position.z - pin.home.position.z);
      return up > 0.8 && moved < 0.12;
    });
  }

  frameIndex() {
    let index = 0;
    let frame = 0;
    while (frame < FRAMES - 1 && index < this.rolls.length) {
      if (this.rolls[index] !== 10 && this.rolls[index + 1] === undefined) break;
      index += this.rolls[index] === 10 ? 1 : 2;
      frame += 1;
    }
    return { frame, start: index };
  }

  update(dt) {
    if (this.over) return;
    const { ball } = this;
    const speed = ball.body.velocity.length();
    if (this.state === 'ready') {
      if (ball.heldBy === -1 && ball.mesh.position.x < this.foul && speed > 1) {
        this.state = 'rolling';
        this.timer = 0;
      }
      return;
    }
    this.timer += dt;
    const settled = (this.timer > 3 && speed < 0.3) || this.timer > 7 || ball.mesh.position.y < -1;
    if (!settled) return;
    const up = this.standing();
    const before = this.frameIndex();
    const knocked = Math.max(0, this.standingBefore - up.length);
    this.rolls.push(knocked);
    this.sound.chime(knocked >= 5);
    let fresh;
    if (before.frame < FRAMES - 1) {
      fresh = this.frameIndex().frame > before.frame;
    } else {
      const inFrame = this.rolls.slice(before.start);
      if (inFrame.length === 3 || (inFrame.length === 2 && inFrame[0] + inFrame[1] < 10)) {
        this.toys.home(this.ball);
        this.finish();
        return;
      }
      fresh = up.length === 0;
    }
    if (fresh) {
      this.resetPins();
    } else {
      for (const pin of this.pins) if (!up.includes(pin) && !pin.hidden) this.toys.hide(pin);
      this.standingBefore = up.length;
    }
    this.toys.home(this.ball);
    this.state = 'ready';
    this.draw();
  }

  finish() {
    this.over = true;
    const totals = bowlingTotals(this.rolls);
    const score = totals[totals.length - 1] || 0;
    if (score > this.best) {
      this.best = score;
      writeBest('canopy-bowling-best', score);
    }
    this.sound.buzzer();
    this.draw();
  }

  draw() {
    const context = this.canvas.getContext('2d');
    const { width, height } = this.canvas;
    context.fillStyle = '#0d140e';
    context.fillRect(0, 0, width, height);
    const marks = frameMarks(this.rolls);
    const totals = bowlingTotals(this.rolls);
    const cell = (width - 40) / FRAMES;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    for (let frame = 0; frame < FRAMES; frame++) {
      const x = 20 + frame * cell;
      context.strokeStyle = DIM;
      context.lineWidth = 3;
      context.strokeRect(x, 90, cell, 170);
      context.fillStyle = DIM;
      context.font = `bold 24px ${FONT}`;
      context.fillText(String(frame + 1), x + cell / 2, 70);
      context.fillStyle = INK;
      context.font = `bold 34px ${FONT}`;
      (marks[frame] || []).forEach((mark, roll, list) => {
        context.fillText(mark, x + cell * ((roll + 1) / (list.length + 1)), 130);
      });
      if (totals[frame] !== undefined) {
        context.font = `bold 40px ${FONT}`;
        context.fillText(String(totals[frame]), x + cell / 2, 210);
      }
    }
    const total = totals[totals.length - 1] || 0;
    context.font = `bold 34px ${FONT}`;
    context.fillStyle = this.over ? GOLD : INK;
    context.textAlign = 'left';
    context.fillText(this.over ? `FINAL ${total}` : `TOTAL ${total}`, 24, 330);
    context.fillStyle = DIM;
    context.textAlign = 'right';
    context.fillText(`BEST ${this.best}`, width - 24, 330);
    this.texture.needsUpdate = true;
  }
}
