import {
  Group, Mesh, BoxGeometry, CylinderGeometry, IcosahedronGeometry, TorusGeometry, PlaneGeometry, MeshLambertMaterial,
  MeshBasicMaterial, CanvasTexture, SRGBColorSpace, DoubleSide, Vector3,
} from 'three';
import { BoxCollider, CylinderCollider, PhysicsWorld, makeHit } from './physics.js';
import { Bot } from './bots.js';
import { Scoreboard } from './games.js';
import { buildSportsHall, courtLine, HALL } from './dodge.js';

export const VOLLEY = new Vector3(0, 0, 400);
const LOBBY = new Vector3(0, 0, -300);
const COURT_HALF_WIDTH = 6.5;
const COURT_HALF_LENGTH = 11;
const NET_BOTTOM = 0.8;
const NET_TOP = 1.8;
const BLOCK_ZONE = 0.9;
const ARM_REACH = 0.07;
const BLOCK_CHANCE = 0.45;
const EASY_PACE = 0.6;
const DIVE_HEIGHT = 0.35;
const DIVE_RANGE = 4.5;
const DIVE_TIME = 0.45;
const DIVE_RECOVER = 0.6;
const DIVE_SPEED = 9;
const DIVE_REACH = 1.05;
const BOT_SPEED = 2.4;
const RUN_SPEED = BOT_SPEED * 1.6;
const RADIUS = 0.11;
const GRAVITY = 9.8;
const HAND_REACH = 0.12;
const BOT_REACH = 0.85;
const SET_TO = 15;
const FONT = '"Courier New", monospace';
const ROLES = ['setter', 'striker', 'libero'];
const ORDER = ['libero', 'setter', 'striker'];
const SIGN = { blue: 1, red: -1 };
const COLORS = { blue: [0x2f6fd0, 0x1fb5b5, 0x5aa8ff], red: [0xc0472e, 0xe0607e, 0xe2762a] };

function lambert(color) {
  return new MeshLambertMaterial({ color, flatShading: true });
}

function other(team) {
  return team === 'blue' ? 'red' : 'blue';
}

function labelTexture(text, size, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  context.fillStyle = height > 200 ? '#26292c' : '#0d0d0d';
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

function netTexture(width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = 2048;
  canvas.height = Math.round((2048 * height) / width);
  const context = canvas.getContext('2d');
  context.strokeStyle = '#1b1d1f';
  context.lineWidth = 3;
  const cell = canvas.width / (width / 0.1);
  for (let x = 0; x <= canvas.width; x += cell) {
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, canvas.height);
    context.stroke();
  }
  for (let y = 0; y <= canvas.height; y += cell) {
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(canvas.width, y);
    context.stroke();
  }
  return new CanvasTexture(canvas);
}

function arc(from, to, apex) {
  const top = Math.max(apex, from.y + 0.2, to.y + 0.2);
  const up = Math.sqrt(2 * GRAVITY * (top - from.y));
  const time = up / GRAVITY + Math.sqrt((2 * (top - to.y)) / GRAVITY);
  return new Vector3((to.x - from.x) / time, up, (to.z - from.z) / time);
}

function line(from, to, speed) {
  const time = Math.max(0.15, from.distanceTo(to) / speed);
  return new Vector3((to.x - from.x) / time, (to.y - from.y) / time + 0.5 * GRAVITY * time, (to.z - from.z) / time);
}

export class Volleyball {
  constructor({ scene, world, sound }) {
    this.scene = scene;
    this.world = world;
    this.sound = sound;
    this.ballWorld = new PhysicsWorld();
    this.mode = 'off';
    this.pace = 1;
    this.events = { teleport: null };
    this.score = { blue: 0, red: 0 };
    this.message = '';
    this.hit = makeHit();
    this.buildLobby();
    this.buildCourt();
    this.ball = this.buildBall();
    this.velocity = new Vector3();
    this.bots = [];
    for (const team of ['blue', 'red']) {
      const count = team === 'blue' ? 2 : 3;
      for (let i = 0; i < count; i++) {
        const bot = new Bot(scene, `${team.toUpperCase()} ${i + 1}`, COLORS[team][i]);
        bot.root.rotation.order = 'YXZ';
        this.bots.push({ bot, team, role: null, dive: 0, recover: 0, diveDirection: new Vector3() });
      }
    }
    this.player = { team: 'blue', role: null };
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
    this.questions = {
      role: labelTexture('Choose your position', 64, 1024, 160),
      level: labelTexture('Choose your difficulty', 64, 1024, 160),
    };
    this.question = new Mesh(new PlaneGeometry(3.2, 0.5), new MeshBasicMaterial({ map: this.questions.role }));
    this.question.position.set(0, 2.25, -2.99);
    room.add(this.question);
    const makeButton = (label, x, value) => {
      const face = new MeshBasicMaterial({ map: labelTexture(label, 110, 512, 256) });
      const edge = new MeshBasicMaterial({ color: 0x3a3d40 });
      const button = new Mesh(new BoxGeometry(0.7, 0.35, 0.1), [edge, edge, edge, edge, face, edge]);
      button.position.set(x, 1.35, -2.95);
      room.add(button);
      return { value, button, center: button.position.clone().add(LOBBY), rest: -2.95 };
    };
    this.choices = {
      role: ROLES.map((role, index) => makeButton(role[0].toUpperCase() + role.slice(1), (index - 1) * 0.9, role)),
      level: [makeButton('Easy', -0.45, 'easy'), makeButton('Hard', 0.45, 'hard')],
    };
    this.showStage('role');
  }

  showStage(stage) {
    this.stage = stage;
    this.question.material.map = this.questions[stage];
    for (const [name, buttons] of Object.entries(this.choices)) {
      for (const choice of buttons) choice.button.visible = name === stage;
    }
    this.pressLock = true;
  }

  buildCourt() {
    const both = (collider) => {
      this.world.add(collider);
      this.ballWorld.add(collider);
    };
    buildSportsHall(this.scene, VOLLEY, both);
    this.world.add(new BoxCollider(new Vector3(VOLLEY.x, HALL.height / 2, VOLLEY.z), new Vector3(HALL.width * 2, HALL.height, 0.1), undefined, 'rock'));
    this.ballWorld.add(new BoxCollider(new Vector3(VOLLEY.x, (NET_BOTTOM + NET_TOP) / 2, VOLLEY.z), new Vector3(COURT_HALF_WIDTH * 2 + 1, NET_TOP - NET_BOTTOM, 0.04), undefined, 'net'));
    const pole = lambert(0x3a3d40);
    for (const side of [-1, 1]) {
      const x = VOLLEY.x + side * (COURT_HALF_WIDTH + 0.5);
      const mesh = new Mesh(new CylinderGeometry(0.05, 0.05, NET_TOP + 0.1, 10), pole);
      mesh.position.set(x, (NET_TOP + 0.1) / 2, VOLLEY.z);
      this.scene.add(mesh);
      both(new CylinderCollider(x, VOLLEY.z, 0, NET_TOP + 0.1, 0.05, 'metal'));
    }
    const netWidth = COURT_HALF_WIDTH * 2 + 1;
    const net = new Mesh(new PlaneGeometry(netWidth, NET_TOP - NET_BOTTOM), new MeshBasicMaterial({ map: netTexture(netWidth, NET_TOP - NET_BOTTOM), transparent: true, alphaTest: 0.3, side: DoubleSide }));
    net.position.set(VOLLEY.x, (NET_BOTTOM + NET_TOP) / 2, VOLLEY.z);
    const band = new Mesh(new BoxGeometry(netWidth, 0.06, 0.02), lambert(0xf4f2ec));
    band.position.set(VOLLEY.x, NET_TOP - 0.03, VOLLEY.z);
    this.scene.add(net, band);
    const white = 0xf4f2ec;
    courtLine(this.scene, VOLLEY, 0, 0, COURT_HALF_WIDTH * 2, 0.06, white);
    for (const side of [-1, 1]) {
      courtLine(this.scene, VOLLEY, side * COURT_HALF_WIDTH, 0, 0.06, COURT_HALF_LENGTH * 2, white);
      courtLine(this.scene, VOLLEY, 0, side * COURT_HALF_LENGTH, COURT_HALF_WIDTH * 2 + 0.06, 0.06, white);
      courtLine(this.scene, VOLLEY, 0, side * 3, COURT_HALF_WIDTH * 2, 0.05, 0xf2c230);
    }
    this.board = new Scoreboard(2.4, 1.1);
    this.board.mesh.position.set(VOLLEY.x, 3.4, VOLLEY.z - HALL.length + 0.03);
    this.scene.add(this.board.mesh);
  }

  buildBall() {
    const group = new Group();
    group.add(new Mesh(new IcosahedronGeometry(RADIUS, 2), lambert(0xf4f2ec)));
    const tilts = [[0, 0], [Math.PI / 2, 0], [0, Math.PI / 2]];
    const colors = [0xf2c230, 0x2f6fd0, 0xf2c230];
    tilts.forEach(([x, y], index) => {
      const band = new Mesh(new TorusGeometry(RADIUS * 1.005, 0.012, 4, 24), lambert(colors[index]));
      band.rotation.set(x, y, 0);
      group.add(band);
    });
    group.visible = false;
    this.scene.add(group);
    return group;
  }

  openLobby() {
    this.stopCourt();
    this.mode = 'lobby';
    this.showStage('role');
    this.events.teleport = { spot: new Vector3(LOBBY.x, 0, LOBBY.z + 1.2), facing: 0 };
  }

  leave() {
    this.stopCourt();
    this.mode = 'off';
  }

  stopCourt() {
    for (const entry of this.bots) {
      entry.bot.alive = false;
      entry.bot.root.visible = false;
    }
    this.ball.visible = false;
  }

  start(role) {
    this.mode = 'court';
    this.player.role = role;
    const left = ROLES.filter((name) => name !== role);
    let blue = 0;
    let red = 0;
    for (const entry of this.bots) {
      entry.role = entry.team === 'blue' ? left[blue++] : ROLES[red++];
      entry.bot.spawn(this.home(entry.team, entry.role));
      entry.bot.gun.group.visible = false;
      for (const ear of entry.bot.earRockets) ear.visible = false;
    }
    this.score = { blue: 0, red: 0 };
    this.server = 'red';
    this.events.teleport = { spot: this.home('blue', role).setY(0), facing: 0 };
    this.sound.chime(true);
    this.newRally();
  }

  home(team, role) {
    const sign = SIGN[team];
    const spots = { setter: [0.6 * sign, 1.4], striker: [-2.6, 1.7], libero: [0.5 * sign, 7.5] };
    const [x, z] = spots[role];
    return new Vector3(VOLLEY.x + x, 0, VOLLEY.z + z * sign);
  }

  contact(team, role) {
    const sign = SIGN[team];
    if (role === 'setter') return new Vector3(VOLLEY.x + 0.6 * sign, 1.8, VOLLEY.z + 1.3 * sign);
    const height = team === 'blue' && this.player.role === 'striker' ? 2.0 : 2.25;
    return new Vector3(VOLLEY.x - 2.6, height, VOLLEY.z + 0.9 * sign);
  }

  newRally() {
    this.state = 'serve';
    this.timer = 1.4;
    this.touches = { blue: 0, red: 0 };
    this.last = null;
    this.message = '';
    for (const entry of this.bots) {
      entry.bot.position.copy(this.home(entry.team, entry.role));
      entry.bot.velocity.set(0, 0, 0);
      entry.dive = 0;
      entry.recover = 0;
      entry.bot.root.rotation.x = 0;
    }
    this.velocity.set(0, 0, 0);
    this.ball.visible = true;
    if (this.server === 'blue') {
      this.serverEntry = this.player;
      this.state = 'toss';
      this.timer = 1.6;
      const spot = new Vector3(VOLLEY.x + 1.5, 0, VOLLEY.z + COURT_HALF_LENGTH + 0.5);
      this.tossFrom = spot.clone().add(new Vector3(-0.25, 1.35, -0.45));
      this.ball.position.copy(this.tossFrom);
      this.events.teleport = { spot, facing: 0 };
      return;
    }
    this.serveWith(this.server);
  }

  serveWith(team) {
    const serving = this.bots.find((entry) => entry.team === team && entry.role === 'libero')
      || this.bots.find((entry) => entry.team === team);
    this.serverEntry = serving;
    this.state = 'serve';
    this.timer = 1.4;
    const sign = SIGN[team];
    serving.bot.position.set(VOLLEY.x + (Math.random() - 0.5) * 4, 0, VOLLEY.z + sign * (COURT_HALF_LENGTH + 0.4));
    this.ball.position.copy(serving.bot.position).add(new Vector3(0, 1.6, -sign * 0.3));
    this.velocity.set(0, 0, 0);
  }

  handOffServe() {
    this.serveWith('blue');
    this.events.teleport = { spot: this.home('blue', this.player.role), facing: 0 };
    this.sound.click();
  }

  toss(dt, hands, handVelocities) {
    if (this.timer > 0) {
      this.timer -= dt;
      this.ball.position.copy(this.tossFrom);
      if (this.timer <= 0) this.velocity.set(0, 3.4, 0);
      return;
    }
    const step = dt * this.pace;
    this.velocity.y -= GRAVITY * step;
    this.ball.position.addScaledVector(this.velocity, step);
    if (this.ball.position.y < 0.5) {
      this.timer = 1;
      this.velocity.set(0, 0, 0);
      return;
    }
    for (let side = 0; side < 2; side++) {
      const hand = hands[side];
      if (!hand || hand.distanceTo(this.ball.position) > RADIUS + HAND_REACH) continue;
      const swing = handVelocities[side];
      if (swing.length() < 2) {
        const target = new Vector3(VOLLEY.x + (Math.random() - 0.5) * 8, RADIUS, VOLLEY.z - (3 + Math.random() * 6.5));
        this.velocity.copy(arc(this.ball.position, target, 4.4));
      } else {
        this.velocity.copy(swing).setLength(Math.min(18, Math.max(8, swing.length() * 1.6)));
      }
      this.touch(this.player, 'blue');
      this.touches.blue = 0;
      this.serveLive = true;
      this.state = 'play';
      this.sound.thud(this.ball.position, 0.8);
      return;
    }
  }

  serve() {
    const sign = SIGN[this.server];
    const target = new Vector3(VOLLEY.x + (Math.random() - 0.5) * 8, RADIUS, VOLLEY.z - sign * (3 + Math.random() * 6.5));
    this.velocity.copy(arc(this.ball.position, target, 4.6));
    this.touch(this.serverEntry, this.server);
    this.touches[this.server] = 0;
    this.serveLive = true;
    this.state = 'play';
    this.sound.thud(this.ball.position, 0.6);
  }

  touch(who, team) {
    if (this.last?.team !== team) {
      this.touches[team] = 0;
      if (this.last) this.serveLive = false;
    }
    this.touches[team] += 1;
    this.last = { who, team };
    if (this.touches[team] > 3) this.point(other(team), 'FOUR TOUCHES');
  }

  roleAction(role, team, handVelocity) {
    const sign = SIGN[team];
    const from = this.ball.position;
    if (role === 'libero') {
      this.velocity.copy(arc(from, this.contact(team, 'setter'), 4.2));
      return;
    }
    if (role === 'setter') {
      this.velocity.copy(arc(from, this.contact(team, 'striker'), 3.9));
      return;
    }
    if (handVelocity) {
      const speed = handVelocity.length();
      if (speed < 2) {
        this.velocity.set(handVelocity.x, Math.max(3, handVelocity.y + 3), handVelocity.z).setLength(5);
      } else {
        this.velocity.copy(handVelocity).setLength(Math.min(22, Math.max(7, speed * 1.5)));
      }
      return;
    }
    const target = new Vector3(VOLLEY.x + (Math.random() - 0.5) * 9, RADIUS, VOLLEY.z - sign * (2 + Math.random() * 7.5));
    this.velocity.copy(line(from, target, 14));
    if (this.velocity.y > 1) this.velocity.copy(arc(from, target, from.y + 0.5));
  }

  side(z) {
    return z > VOLLEY.z ? 'blue' : 'red';
  }

  predict(height) {
    const position = this.ball.position.clone();
    const velocity = this.velocity.clone();
    for (let i = 0; i < 300; i++) {
      velocity.y -= GRAVITY / 60;
      position.addScaledVector(velocity, 1 / 60);
      if (velocity.y < 0 && position.y <= height) return position;
    }
    return position;
  }

  nextRole(team) {
    if (this.last?.team !== team) return 'libero';
    return ORDER[Math.min(2, this.touches[team])];
  }

  timeToHeight(height) {
    const { y } = this.ball.position;
    const vy = this.velocity.y;
    const disc = vy * vy + 2 * GRAVITY * (y - height);
    if (disc < 0) return Infinity;
    const t = (vy + Math.sqrt(disc)) / GRAVITY;
    return t >= 0 ? t : Infinity;
  }

  nearNet() {
    return Math.abs(this.ball.position.z - VOLLEY.z) < BLOCK_ZONE && this.ball.position.y > NET_TOP - 0.3;
  }

  block(team, who) {
    const sign = SIGN[team];
    this.velocity.z = -sign * Math.max(2.5, Math.abs(this.velocity.z) * 0.45);
    this.velocity.y = Math.max(-1.5, this.velocity.y * 0.3);
    this.velocity.x = this.velocity.x * 0.5 + (Math.random() - 0.5) * 1.2;
    this.ball.position.z = VOLLEY.z - sign * Math.max(0.15, Math.abs(this.ball.position.z - VOLLEY.z) * 0.3);
    this.last = { who, team, block: true };
    this.touches[team] = 0;
    this.serveLive = false;
    this.sound.thud(this.ball.position, 0.9);
  }

  playerBlock(hands, head) {
    if (this.last?.team === 'blue' || this.velocity.z <= 0 || !this.nearNet()) return false;
    const shoulder = head.clone().setY(head.y - 0.3);
    for (const hand of hands) {
      if (!hand) continue;
      const arm = hand.clone().sub(shoulder);
      const along = Math.min(1, Math.max(0, this.ball.position.clone().sub(shoulder).dot(arm) / arm.lengthSq()));
      const closest = shoulder.clone().addScaledVector(arm, along);
      const reach = along > 0.85 ? RADIUS + HAND_REACH : RADIUS + ARM_REACH;
      if (closest.distanceTo(this.ball.position) > reach) continue;
      this.block('blue', this.player);
      return true;
    }
    return false;
  }

  botBlock(entry) {
    const { bot, team } = entry;
    if (!entry.willBlock || this.last?.team === team || bot.grounded || !this.nearNet()) return false;
    const toward = this.velocity.z * SIGN[team] > 0;
    if (!toward) return false;
    const reach = bot.position.clone().setY(bot.position.y + 2.15);
    if (reach.distanceTo(this.ball.position) > 0.7) return false;
    this.block(team, entry);
    return true;
  }

  playerTouch(hands, handVelocities) {
    if (this.last?.who === this.player && !this.last.block) return;
    for (let side = 0; side < 2; side++) {
      const hand = hands[side];
      if (!hand || hand.distanceTo(this.ball.position) > RADIUS + HAND_REACH) continue;
      if (this.side(this.ball.position.z) !== 'blue') return;
      this.touch(this.player, 'blue');
      if (this.state !== 'play') return;
      this.roleAction(this.player.role, 'blue', this.player.role === 'striker' ? handVelocities[side].clone() : null);
      this.sound.thud(this.ball.position, 0.7);
      return;
    }
  }

  botThink(entry, dt) {
    const { bot, team, role } = entry;
    const ballSide = this.side(this.ball.position.z);
    const incoming = this.state === 'play' && (ballSide === team || this.side(this.predict(1).z) === team);
    let goal = this.home(team, role);
    const wanted = incoming ? this.nextRole(team) : null;
    const playerHasIt = wanted === this.player.role && team === 'blue';
    if (incoming && wanted === role && !playerHasIt) {
      if (role === 'libero') goal = this.predict(0.9).setY(0);
      else goal = this.contact(team, role).setY(0).add(new Vector3(0, 0, SIGN[team] * (role === 'striker' ? 0.45 : 0.15)));
    }
    const sign = SIGN[team];
    const rival = other(team);
    const attack = this.state === 'play' && ballSide === rival && this.last?.team === rival && this.touches[rival] >= 2;
    if (role === 'striker' && attack) goal = new Vector3(this.ball.position.x, 0, VOLLEY.z + sign * 0.45);
    goal.x = Math.max(VOLLEY.x - COURT_HALF_WIDTH + 0.3, Math.min(VOLLEY.x + COURT_HALF_WIDTH - 0.3, goal.x));
    goal.z = VOLLEY.z + sign * Math.max(0.5, Math.min(COURT_HALF_LENGTH - 0.3, (goal.z - VOLLEY.z) * sign));
    if (bot.steer(goal) < 0.15) bot.desired.set(0, 0, 0);
    const chasing = role === 'libero' && incoming && wanted === 'libero' && !playerHasIt;
    if (chasing) {
      bot.desired.multiplyScalar(1.6);
      if (team === 'blue') this.maybeDive(entry);
    }
    const diving = this.steerDive(entry, dt);
    const to = this.ball.position.clone().sub(bot.position);
    if (!diving) bot.yaw = Math.atan2(-to.x, -to.z);
    bot.root.rotation.y = bot.yaw;
    if (role === 'striker' && attack && bot.grounded && Math.abs(to.x) < 1.2 && Math.abs(this.ball.position.z - VOLLEY.z) < 1.8
      && this.timeToHeight(this.contact(rival, 'striker').y) / this.pace < 0.3) {
      entry.willBlock = Math.random() < BLOCK_CHANCE;
      bot.velocity.y = 4.2;
      bot.grounded = false;
      bot.leaping = true;
    }
    if (incoming && role === 'striker' && wanted === 'striker' && bot.grounded && this.velocity.y < 1.5) {
      const reachTop = bot.position.clone().setY(bot.position.y + 2.2);
      if (Math.hypot(to.x, to.z) < 1.4 && this.ball.position.y > this.contact(team, 'striker').y - 0.3 && this.ball.position.y - reachTop.y < 1.2) {
        bot.velocity.y = 4.2;
        bot.grounded = false;
        bot.leaping = true;
      }
    }
    bot.move(dt, this.world);
    bot.aim.rotation.x = -1.2;
    bot.animate(dt);
    if (this.state === 'play' && role === 'striker' && this.botBlock(entry)) return;
    if (!incoming || ballSide !== team || (this.last?.who === entry && !this.last.block) || playerHasIt) return;
    if (this.serveLive && this.last?.team === team) return;
    const reachHeight = bot.grounded ? (role === 'libero' ? 0.9 : 1.9) : 2.3;
    const reach = bot.position.clone().setY(bot.position.y + reachHeight);
    let reachLimit = BOT_REACH;
    if (entry.dive > 0) {
      reach.copy(bot.position).addScaledVector(entry.diveDirection, 0.55).setY(0.3);
      reachLimit = DIVE_REACH;
    }
    if (this.ball.position.distanceTo(reach) > reachLimit) return;
    this.touch(entry, team);
    if (this.state !== 'play') return;
    this.roleAction(role, team, null);
    this.sound.thud(this.ball.position, 0.6);
  }

  maybeDive(entry) {
    const { bot } = entry;
    if (entry.dive > 0 || entry.recover > 0 || !bot.grounded) return;
    const landing = this.predict(DIVE_HEIGHT);
    const flat = landing.clone().sub(bot.position).setY(0);
    const distance = flat.length();
    const time = this.timeToHeight(DIVE_HEIGHT) / this.pace;
    if (distance < 0.7 || distance > DIVE_RANGE || time > 0.9) return;
    if (distance / RUN_SPEED < time) return;
    entry.dive = DIVE_TIME;
    entry.diveSpeed = Math.min(DIVE_SPEED, distance / Math.max(0.2, time) + 0.5);
    entry.diveDirection.copy(flat).divideScalar(distance);
    bot.yaw = Math.atan2(-flat.x, -flat.z);
    bot.velocity.y = 1.6;
    bot.grounded = false;
    this.sound.swish(bot.position, 0.6);
  }

  steerDive(entry, dt) {
    const { bot } = entry;
    if (entry.dive > 0) {
      entry.dive -= dt;
      bot.desired.copy(entry.diveDirection).multiplyScalar(entry.diveSpeed / BOT_SPEED);
      bot.velocity.x = entry.diveDirection.x * entry.diveSpeed;
      bot.velocity.z = entry.diveDirection.z * entry.diveSpeed;
      bot.root.rotation.x = Math.max(-1.35, bot.root.rotation.x - dt * 9);
      if (entry.dive <= 0) {
        entry.recover = DIVE_RECOVER;
        this.sound.thud(bot.position, 0.7);
      }
      return true;
    }
    if (entry.recover > 0) {
      entry.recover -= dt;
      bot.desired.set(0, 0, 0);
      bot.root.rotation.x = Math.min(0, bot.root.rotation.x + dt * 2.6);
      return true;
    }
    bot.root.rotation.x = 0;
    return false;
  }

  stepBall(dt) {
    const steps = 3;
    const h = (dt * this.pace) / steps;
    for (let i = 0; i < steps && this.state === 'play'; i++) {
      this.velocity.y -= GRAVITY * h;
      const before = this.ball.position.clone();
      const cast = this.ballWorld.sweep(before, this.velocity.clone().multiplyScalar(h), RADIUS, this.hit);
      this.ball.position.copy(cast.position);
      if (!cast.hit) continue;
      const { normal, surface } = cast;
      if (surface === 'net' || surface === 'metal') {
        this.velocity.addScaledVector(normal, -1.6 * this.velocity.dot(normal)).multiplyScalar(0.6);
        this.sound.thud(this.ball.position, 0.3);
        continue;
      }
      if (normal.y > 0.7 && this.ball.position.y < 0.3) {
        this.landed();
        return;
      }
      this.point(other(this.last ? this.last.team : this.server), 'OUT');
      return;
    }
    if (this.state === 'play') this.ball.rotation.x += this.velocity.length() * dt * 3;
  }

  landed() {
    const { x, z } = this.ball.position;
    const inside = Math.abs(x - VOLLEY.x) <= COURT_HALF_WIDTH + RADIUS && Math.abs(z - VOLLEY.z) <= COURT_HALF_LENGTH + RADIUS;
    this.sound.thud(this.ball.position, 1);
    if (inside) this.point(other(this.side(z)), this.side(z) === 'blue' ? 'BALL DOWN' : 'KILL');
    else this.point(other(this.last ? this.last.team : this.server), 'OUT');
  }

  point(team, reason) {
    if (this.state === 'point') return;
    this.score[team] += 1;
    this.server = team;
    this.state = 'point';
    this.timer = 2.2;
    this.message = `${reason}  ${team.toUpperCase()} POINT`;
    this.sound.chime(team === 'blue');
    if (this.score[team] >= SET_TO) {
      this.message = `${team.toUpperCase()} WINS THE SET`;
      this.timer = 4;
      this.setOver = true;
    }
  }

  pressChoices(hands) {
    let touching = false;
    for (const choice of this.choices[this.stage]) {
      const pressed = hands.some((hand) => hand && Math.abs(hand.x - choice.center.x) < 0.38 && Math.abs(hand.y - choice.center.y) < 0.2 && hand.z - choice.center.z < 0.1);
      choice.button.position.z = choice.rest - (pressed ? 0.04 : 0);
      if (!pressed) continue;
      touching = true;
      if (this.pressLock) continue;
      this.sound.click();
      if (this.stage === 'role') {
        this.chosenRole = choice.value;
        this.showStage('level');
      } else {
        this.pace = choice.value === 'easy' ? EASY_PACE : 1;
        this.start(this.chosenRole);
      }
      return;
    }
    if (!touching) this.pressLock = false;
  }

  update(dt, hands, handVelocities, swapPressed = false, head = null) {
    const swap = swapPressed && !this.swapHeld;
    this.swapHeld = swapPressed;
    if (this.mode === 'lobby') {
      this.pressChoices(hands);
      return this.events;
    }
    if (this.mode !== 'court') return this.events;
    if (this.state === 'serve') {
      this.timer -= dt;
      if (this.timer <= 0) this.serve();
    } else if (this.state === 'toss') {
      if (swap) this.handOffServe();
      else this.toss(dt, hands, handVelocities);
    } else if (this.state === 'point') {
      this.timer -= dt;
      if (this.timer <= 0) {
        if (this.setOver) {
          this.setOver = false;
          this.score = { blue: 0, red: 0 };
        }
        this.newRally();
      }
    } else {
      if (!head || !this.playerBlock(hands, head)) this.playerTouch(hands, handVelocities);
      this.stepBall(dt);
    }
    for (const entry of this.bots) this.botThink(entry, dt);
    this.board.show(this.message || `YOU: ${this.player.role.toUpperCase()}`, `${this.score.blue} - ${this.score.red}`, 'BLUE        RED');
    return this.events;
  }
}
