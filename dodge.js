import * as CANNON from 'cannon-es';
import {
  Group, Mesh, BoxGeometry, IcosahedronGeometry, TorusGeometry, MeshLambertMaterial, MeshBasicMaterial, Vector3,
} from 'three';
import { BoxCollider } from './physics.js';
import { Bot } from './bots.js';
import { bouncy } from './toys.js';
import { Scoreboard } from './games.js';

export const COURT = new Vector3(0, 0, 300);
export const HALL = { width: 7.2, length: 9, height: 5 };
const HALF_WIDTH = 5;
const HALF_LENGTH = 8;
const HALL_WIDTH = HALL.width;
const HALL_LENGTH = HALL.length;
const HEIGHT = HALL.height;
const BALL_RADIUS = 0.1;
const GRAVITY = 9.8;
const ROUND_PAUSE = 4;
const TEAMS = {
  blue: { sign: 1, colors: [0x2f6fd0, 0x1fb5b5] },
  red: { sign: -1, colors: [0xc0472e, 0xe0607e, 0xe2762a] },
};
const BALL_SPOTS = [-2.4, 0, 2.4];

function lambert(color) {
  return new MeshLambertMaterial({ color, flatShading: true });
}

function dodgeballMesh() {
  const group = new Group();
  group.add(new Mesh(new IcosahedronGeometry(BALL_RADIUS, 2), lambert(0xd8541e)));
  const band = new Mesh(new TorusGeometry(BALL_RADIUS * 1.005, 0.006, 4, 24), lambert(0xf4f2ec));
  group.add(band);
  return group;
}

export function buildSportsHall(scene, origin, addCollider) {
  const solid = (x, y, z, w, h, d, color, surface) => {
    const mesh = new Mesh(new BoxGeometry(w, h, d), lambert(color));
    mesh.position.set(origin.x + x, y, origin.z + z);
    scene.add(mesh);
    addCollider(new BoxCollider(mesh.position.clone(), new Vector3(w, h, d), undefined, surface));
    return mesh;
  };
  const wallColor = 0xd8dcd6;
  solid(0, -0.5, 0, HALL_WIDTH * 2 + 0.6, 1, HALL_LENGTH * 2 + 0.6, 0xc99a5b, 'wood');
  const ceiling = solid(0, HEIGHT + 0.15, 0, HALL_WIDTH * 2 + 0.6, 0.3, HALL_LENGTH * 2 + 0.6, 0x8e979c, 'rock');
  ceiling.material = new MeshBasicMaterial({ color: 0x7c8388 });
  for (const side of [-1, 1]) {
    solid(side * (HALL_WIDTH + 0.15), HEIGHT / 2, 0, 0.3, HEIGHT, HALL_LENGTH * 2, wallColor, 'rock');
    solid(0, HEIGHT / 2, side * (HALL_LENGTH + 0.15), HALL_WIDTH * 2 + 0.6, HEIGHT, 0.3, wallColor, 'rock');
    solid(side * (HALL_WIDTH + 0.005 - 0.6), 0.35, 0, 0.3, 0.7, 6, 0x6b4a2b, 'wood');
    const stripe = new Mesh(new BoxGeometry(HALL_WIDTH * 2, 0.6, 0.02), lambert(side > 0 ? 0x2f6fd0 : 0xc0472e));
    stripe.position.set(origin.x, 1.2, origin.z + side * (HALL_LENGTH - 0.01));
    scene.add(stripe);
  }
  for (const x of [-4, 0, 4]) {
    for (const z of [-5, 0, 5]) {
      const lamp = new Mesh(new BoxGeometry(1.2, 0.06, 0.3), new MeshBasicMaterial({ color: 0xfff6dc }));
      lamp.position.set(origin.x + x, HEIGHT - 0.03, origin.z + z);
      scene.add(lamp);
    }
  }
}

export function courtLine(scene, origin, x, z, w, d, color) {
  const mesh = new Mesh(new BoxGeometry(w, 0.004, d), new MeshBasicMaterial({ color }));
  mesh.position.set(origin.x + x, 0.002, origin.z + z);
  scene.add(mesh);
}

export class Dodgeball {
  constructor({ scene, world, toys, sound }) {
    this.scene = scene;
    this.world = world;
    this.toys = toys;
    this.sound = sound;
    this.active = false;
    this.events = { teleport: null };
    this.wins = { blue: 0, red: 0 };
    this.pause = 0;
    this.message = '';
    this.buildHall();
    this.board = new Scoreboard(2.4, 1.1);
    this.board.mesh.position.set(COURT.x, 3.4, COURT.z - HALL_LENGTH + 0.03);
    scene.add(this.board.mesh);

    this.bots = [];
    for (const [team, { colors }] of Object.entries(TEAMS)) {
      const count = team === 'blue' ? 2 : 3;
      for (let i = 0; i < count; i++) {
        const bot = new Bot(scene, team === 'blue' ? `BLUE ${i + 1}` : `RED ${i + 1}`, colors[i]);
        this.bots.push({ bot, team, ball: null, windup: 0, wander: null, dodge: 0, dodgeSide: 1, out: false });
      }
    }
    this.player = { team: 'blue', out: false };

    this.balls = BALL_SPOTS.flatMap((x) => [1, -1].map((side) => this.toys.add({
      name: 'dodgeball', mesh: dodgeballMesh(), shape: new CANNON.Sphere(BALL_RADIUS), mass: 0.35, material: bouncy,
      position: new Vector3(COURT.x + x, BALL_RADIUS, COURT.z + side * 1.2), tag: 'dodge', sound: 'ball', grabRadius: 0.16,
      behavior: this.ballBehavior(),
    })));
  }

  ballBehavior() {
    const game = this;
    return {
      live: false,
      team: null,
      reset() {
        this.live = false;
        this.team = null;
      },
      release(item) {
        if (!game.active || game.player.out) return;
        if (item.body.velocity.length() > 4) {
          this.live = true;
          this.team = 'blue';
        }
      },
      collide(item, speed, event) {
        if (event.body.type === CANNON.Body.STATIC) this.live = false;
      },
    };
  }

  buildHall() {
    buildSportsHall(this.scene, COURT, (collider) => {
      this.world.add(collider);
      this.toys.addStatic(collider);
    });
    this.world.add(new BoxCollider(new Vector3(COURT.x, HEIGHT / 2, COURT.z), new Vector3(HALL_WIDTH * 2, HEIGHT, 0.1), undefined, 'rock'));
    const line = (x, z, w, d, color) => courtLine(this.scene, COURT, x, z, w, d, color);
    line(0, 0, HALF_WIDTH * 2, 0.08, 0xd23b2b);
    for (const side of [-1, 1]) {
      line(side * HALF_WIDTH, 0, 0.06, HALF_LENGTH * 2, 0xf4f2ec);
      line(0, side * HALF_LENGTH, HALF_WIDTH * 2 + 0.06, 0.06, 0xf4f2ec);
    }
  }

  spawnSpot(team, index, count) {
    const sign = TEAMS[team].sign;
    const spread = count === 2 ? [-2.5, 2.5] : [-3, 0, 3];
    return new Vector3(COURT.x + spread[index], 0, COURT.z + sign * 5.5);
  }

  playerSpot() {
    return { spot: new Vector3(COURT.x, 0, COURT.z + 6.5), facing: 0 };
  }

  benchSpot() {
    return { spot: new Vector3(COURT.x + HALL_WIDTH - 1.3, 0, COURT.z + 3), facing: Math.PI / 2 };
  }

  start() {
    this.active = true;
    this.wins = { blue: 0, red: 0 };
    this.newRound();
  }

  stop() {
    this.active = false;
    for (const entry of this.bots) {
      this.dropBall(entry);
      entry.bot.alive = false;
      entry.bot.root.visible = false;
    }
    for (const ball of this.balls) this.toys.home(ball);
  }

  newRound() {
    this.pause = 0;
    this.message = '';
    this.player.out = false;
    for (const ball of this.balls) this.toys.home(ball);
    const counts = { blue: 0, red: 0 };
    for (const entry of this.bots) {
      const index = counts[entry.team]++;
      entry.bot.spawn(this.spawnSpot(entry.team, entry.team === 'blue' ? index : index, entry.team === 'blue' ? 2 : 3));
      entry.bot.gun.group.visible = false;
      for (const ear of entry.bot.earRockets) ear.visible = false;
      entry.bot.yaw = entry.team === 'blue' ? 0 : Math.PI;
      entry.ball = null;
      entry.out = false;
      entry.windup = 0;
      entry.wander = null;
      entry.dodge = 0;
    }
    this.events.teleport = this.playerSpot();
    this.sound.chime(true);
  }

  grip(entry) {
    const { bot } = entry;
    return {
      rocketGrip() {
        bot.root.updateMatrixWorld(true);
        const position = bot.aim.localToWorld(bot.fists[0].clone().add(new Vector3(0.02, 0.02, -0.11)));
        return { position, quaternion: bot.root.quaternion };
      },
    };
  }

  dropBall(entry) {
    if (entry.ball && entry.ball.carrier) this.toys.botDrop(entry.ball);
    entry.ball = null;
  }

  sideOf(position) {
    return position.z > COURT.z ? 'blue' : 'red';
  }

  enemies(team, head) {
    const list = [];
    for (const entry of this.bots) {
      if (entry.team !== team && !entry.out) list.push({ position: entry.bot.position, chest: entry.bot.chest(new Vector3()), velocity: entry.bot.velocity });
    }
    if (team === 'red' && !this.player.out) list.push({ position: head.clone().setY(head.y - 1.5), chest: head.clone().setY(head.y - 0.4), velocity: new Vector3() });
    return list;
  }

  freeBall(entry) {
    let best = null;
    let bestDistance = Infinity;
    for (const ball of this.balls) {
      if (ball.heldBy !== -1 || ball.behavior.live || ball.carrier) continue;
      if (this.sideOf(ball.mesh.position) !== entry.team || ball.body.velocity.length() > 3) continue;
      if (this.bots.some((other) => other !== entry && other.target === ball)) continue;
      const distance = ball.mesh.position.distanceTo(entry.bot.position);
      if (distance < bestDistance) {
        best = ball;
        bestDistance = distance;
      }
    }
    return best;
  }

  throwBall(entry, target) {
    const { bot } = entry;
    const ball = entry.ball;
    const from = this.grip(entry).rocketGrip().position;
    const speed = 10 + Math.random() * 3;
    const aim = target.chest.clone();
    const flight = aim.distanceTo(from) / speed;
    aim.addScaledVector(target.velocity, flight * 0.7);
    aim.add(new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.5));
    const direction = aim.sub(from);
    const velocity = direction.divideScalar(flight);
    velocity.y += 0.5 * GRAVITY * flight;
    this.toys.botDrop(ball);
    ball.body.position.set(from.x, from.y, from.z);
    ball.body.velocity.set(velocity.x, velocity.y, velocity.z);
    ball.behavior.live = true;
    ball.behavior.team = entry.team;
    entry.ball = null;
    entry.target = null;
    bot.groups.armL.position.z = -0.1;
    this.sound.swish(from, 0.8);
  }

  think(entry, dt, head) {
    const { bot, team } = entry;
    const sign = TEAMS[team].sign;
    bot.desired.set(0, 0, 0);
    const foes = this.enemies(team, head);
    let threat = null;
    for (const ball of this.balls) {
      const { live, team: thrownBy } = ball.behavior;
      if (!live || thrownBy === team) continue;
      const toBot = bot.position.clone().sub(ball.mesh.position).setY(0);
      const closing = new Vector3(ball.body.velocity.x, 0, ball.body.velocity.z).dot(toBot);
      if (toBot.length() < 4.5 && closing > 0) threat = ball;
    }
    if (threat && entry.dodge <= 0 && Math.random() < 0.6) {
      entry.dodge = 0.45;
      entry.dodgeSide = Math.random() < 0.5 ? -1 : 1;
    }
    if (entry.dodge > 0) {
      entry.dodge -= dt;
      bot.desired.set(entry.dodgeSide, 0, 0);
    } else if (!entry.ball) {
      const target = entry.target && entry.target.heldBy === -1 && !entry.target.behavior.live ? entry.target : this.freeBall(entry);
      entry.target = target;
      if (target) {
        if (bot.steer(target.mesh.position) < 0.55) {
          bot.desired.set(0, 0, 0);
          this.toys.botTake(target, this.grip(entry));
          entry.ball = target;
          entry.target = null;
          entry.windup = 0.45 + Math.random() * 0.7;
        }
      } else {
        if (!entry.wander || bot.steer(entry.wander) < 0.4) {
          entry.wander = new Vector3(COURT.x + (Math.random() - 0.5) * 8, 0, COURT.z + sign * (2.5 + Math.random() * 4.5));
        }
        bot.steer(entry.wander);
      }
    } else if (foes.length) {
      const foe = foes.reduce((best, candidate) => (candidate.position.distanceTo(bot.position) < best.position.distanceTo(bot.position) ? candidate : best));
      entry.windup -= dt;
      const to = foe.position.clone().sub(bot.position);
      bot.yaw = Math.atan2(-to.x, -to.z);
      if (entry.windup <= 0) this.throwBall(entry, foe);
    }
    if (!entry.ball && bot.desired.lengthSq() > 0.01) bot.yaw = Math.atan2(-bot.desired.x, -bot.desired.z);
    bot.root.rotation.y = bot.yaw;
    bot.move(dt, this.world);
    bot.position.x = Math.max(COURT.x - HALF_WIDTH + 0.3, Math.min(COURT.x + HALF_WIDTH - 0.3, bot.position.x));
    bot.groups.armL.position.z *= 0.85;
    bot.animate(dt);
  }

  hits(head) {
    for (const ball of this.balls) {
      const { live, team } = ball.behavior;
      if (!live) continue;
      const point = ball.mesh.position;
      for (const entry of this.bots) {
        if (entry.out || entry.team === team) continue;
        entry.bot.locate();
        if (!entry.bot.nearestPart(point, BALL_RADIUS)) continue;
        this.knockOut(entry, ball);
        break;
      }
      if (!ball.behavior.live || team === 'blue' || this.player.out) continue;
      const feet = head.clone().setY(head.y - 1.1);
      const along = Math.min(1, Math.max(0, (head.y - point.y) / 1.1));
      const core = head.clone().lerp(feet, along);
      if (point.distanceTo(head) < 0.27 || point.distanceTo(core) < 0.3) {
        ball.behavior.live = false;
        this.player.out = true;
        this.sound.hurt();
        this.events.teleport = this.benchSpot();
        this.message = 'YOU ARE OUT';
      }
    }
  }

  knockOut(entry, ball) {
    ball.behavior.live = false;
    ball.body.velocity.scale(-0.3, ball.body.velocity);
    entry.out = true;
    this.dropBall(entry);
    const where = entry.bot.chest(new Vector3());
    this.toys.effects.spark(where, 12, 3);
    for (let i = 0; i < 6; i++) {
      this.toys.effects.smoke(where.clone().add(new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.4)), new Vector3(0, 0.5, 0), 0.08, 0.9);
    }
    this.sound.pop(where);
    entry.bot.alive = false;
    entry.bot.root.visible = false;
  }

  keepInPlay(ball) {
    const { position } = ball.mesh;
    if (position.y < -2 || Math.abs(position.z - COURT.z) > HALL_LENGTH + 1) {
      this.toys.home(ball);
      return;
    }
    if (ball.heldBy !== -1 || ball.carrier || ball.behavior.live || ball.body.velocity.length() > 0.5) return;
    const offX = Math.abs(position.x - COURT.x) > HALF_WIDTH - 0.4;
    const offZ = Math.abs(position.z - COURT.z) > HALF_LENGTH - 0.3;
    if (!offX && !offZ) return;
    const x = Math.max(COURT.x - HALF_WIDTH + 0.6, Math.min(COURT.x + HALF_WIDTH - 0.6, position.x));
    const z = COURT.z + Math.sign(position.z - COURT.z) * Math.min(HALF_LENGTH - 0.6, Math.abs(position.z - COURT.z));
    ball.body.position.set(x, BALL_RADIUS + 0.4, z);
    ball.body.velocity.set(0, 0, 0);
    ball.body.wakeUp();
  }

  update(dt, head) {
    if (!this.active) return this.events;
    if (this.pause > 0) {
      this.pause -= dt;
      if (this.pause <= 0) this.newRound();
    } else {
      for (const entry of this.bots) if (!entry.out) this.think(entry, dt, head);
      this.hits(head);
      for (const ball of this.balls) this.keepInPlay(ball);
      const blueLeft = this.bots.some((entry) => entry.team === 'blue' && !entry.out) || !this.player.out;
      const redLeft = this.bots.some((entry) => entry.team === 'red' && !entry.out);
      if (!blueLeft || !redLeft) {
        const winner = redLeft ? 'red' : 'blue';
        this.wins[winner] += 1;
        this.message = winner === 'blue' ? 'BLUE WINS' : 'RED WINS';
        this.pause = ROUND_PAUSE;
        this.sound.chime(winner === 'blue');
        for (const entry of this.bots) this.dropBall(entry);
      }
    }
    const blue = this.bots.filter((entry) => entry.team === 'blue' && !entry.out).length + (this.player.out ? 0 : 1);
    const red = this.bots.filter((entry) => entry.team === 'red' && !entry.out).length;
    this.board.show(this.message || 'DODGEBALL', `${this.wins.blue} - ${this.wins.red}`, `BLUE ${blue} LEFT   RED ${red} LEFT`);
    return this.events;
  }
}
