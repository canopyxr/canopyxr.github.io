import {
  Group, Mesh, BoxGeometry, DodecahedronGeometry, PlaneGeometry, MeshLambertMaterial, MeshBasicMaterial,
  CanvasTexture, SRGBColorSpace, RepeatWrapping, Vector3, Quaternion,
} from 'three';
import { BoxCollider, makeHit } from './physics.js';
import { Locomotion, settings } from './locomotion.js';
import { Avatar } from './avatar.js';
import { labelTexture } from './craft.js';
import { BOTS } from './match.js';

const ORIGIN = new Vector3(900, 0, 0);
const CANYON_LENGTH = 190;
const SEGMENT = 12;
const WALL_THICKNESS = 8;
const TEXTURE_SPAN = 6;
const ARCHES = [-62, 0, 62];
const ARCH_HEIGHT = 12;
const ROPE_LENGTH = 7.6;
const ROBOT_COUNT = 7;
const HEAD_HEIGHT = 0.85;
const GROUND_LIFT = 0.2;
const TAG_REACH = 0.42;
const CHEST_DROP = 0.4;
const NO_TAG_BACK = 2;
const TAG_ROUND = 120;
const INFECTION_ROUND = 180;
const ANNOUNCE_TIME = 3;
const BREAK_TIME = 6;
const IT_COLOR = 0xd8251c;
const ROBOT_BODY = { drop: settings.bodyDrop, radius: settings.bodyRadius };
const TURN_RATE = 4;
const LOOK_AHEAD = 7;
const REPLAN = 0.3;
const SWING_CHASE = 3.0;
const SWING_FLEE = 2.8;
const SWING_WANDER = 1.7;
const FLEE_RANGE = 22;
const LUNGE_RANGE = 1.8;
const HOP_UP = 4.5;
const HOP_FORWARD = 2.5;
const HOP_COOLDOWN = 1;
const STUCK_TIME = 2;
const FALL_LIMIT = -15;
const SPAWN_RING = 5;
const UP = new Vector3(0, 1, 0);
const PALM_DOWN = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
const ROBOT_CURLS = [0.6, 0.6];

function seeded(seed) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

function canvasTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  draw(canvas.getContext('2d'), width, height);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  return texture;
}

function strataTexture() {
  const random = seeded(41);
  const bands = ['#c8774a', '#b8653c', '#d89662', '#a9583a', '#cf8656', '#e0a774', '#b06340'];
  return canvasTexture(256, 256, (context, width, height) => {
    let y = 0;
    while (y < height) {
      const band = 6 + Math.floor(random() * 22);
      context.fillStyle = bands[Math.floor(random() * bands.length)];
      context.fillRect(0, y, width, band);
      y += band;
    }
    for (let i = 0; i < 2600; i++) {
      const shade = random() < 0.5 ? 'rgba(60,25,10,0.12)' : 'rgba(255,230,190,0.1)';
      context.fillStyle = shade;
      context.fillRect(random() * width, random() * height, 1 + random() * 3, 1 + random() * 2);
    }
  });
}

function sandTexture() {
  const random = seeded(77);
  return canvasTexture(256, 256, (context, width, height) => {
    context.fillStyle = '#d9b07a';
    context.fillRect(0, 0, width, height);
    for (let i = 0; i < 5000; i++) {
      context.fillStyle = random() < 0.5 ? 'rgba(120,80,40,0.16)' : 'rgba(255,240,210,0.16)';
      context.fillRect(random() * width, random() * height, 1 + random() * 2, 1 + random() * 2);
    }
  });
}

function rockGeometry(width, height, depth) {
  const geometry = new BoxGeometry(width, height, depth);
  const uv = geometry.attributes.uv;
  const faces = [[depth, height], [depth, height], [width, depth], [width, depth], [width, height], [width, height]];
  faces.forEach(([u, v], face) => {
    for (let k = 0; k < 4; k++) {
      const index = face * 4 + k;
      uv.setXY(index, (uv.getX(index) * u) / TEXTURE_SPAN, (uv.getY(index) * v) / TEXTURE_SPAN);
    }
  });
  return geometry;
}

function width(z) {
  return 26 + 8 * Math.sin(z * 0.035) + 4 * Math.sin(z * 0.11 + 1);
}

function middle(z) {
  return 9 * Math.sin(z * 0.02);
}

function yawTurn(yaw) {
  return new Quaternion().setFromAxisAngle(UP, yaw);
}

class Runner {
  constructor(scene, world, entry) {
    this.name = entry.name;
    this.color = entry.color;
    this.avatar = new Avatar();
    const copies = new Map();
    this.avatar.root.traverse((node) => {
      node.layers.set(0);
      if (!node.isMesh) return;
      if (!copies.has(node.material)) copies.set(node.material, node.material.clone());
      node.material = copies.get(node.material);
    });
    this.paint = this.avatar.head.children[0].material;
    this.eyeGlow = this.avatar.eyes[0].children[0]?.material ?? this.avatar.eyes[0].material;
    this.avatar.eyes.forEach((set, index) => { set.visible = index === 0; });
    this.avatar.antenna.visible = false;
    this.avatar.root.visible = false;
    scene.add(this.avatar.root);
    this.loco = new Locomotion(world);
    this.headLocal = new Vector3(0, HEAD_HEIGHT, 0);
    this.handsLocal = [new Vector3(-0.3, GROUND_LIFT, -0.25), new Vector3(0.3, GROUND_LIFT, -0.25)];
    this.handTurns = [new Quaternion(), new Quaternion()];
    this.headTurn = new Quaternion();
    this.phase = Math.random();
    this.goalYaw = 0;
    this.plan = 0;
    this.hop = 0;
    this.stuck = 0;
    this.it = false;
    this.graceFrom = null;
    this.grace = 0;
  }

  get head() {
    return this.loco.head;
  }

  get hands() {
    return this.loco.hands;
  }

  spawn(spot, yaw) {
    this.loco.reset(spot, yaw, this.headLocal, this.handsLocal);
    this.goalYaw = yaw;
    this.avatar.hasYaw = false;
    this.avatar.root.visible = true;
  }

  paintFor(it) {
    this.paint.color.set(it ? IT_COLOR : this.color);
    this.eyeGlow.color.set(it ? 0xffe14a : 0xff2414);
  }

  gait(dt, swing) {
    if (swing <= 0) {
      this.handsLocal[0].set(-0.3, GROUND_LIFT, -0.25);
      this.handsLocal[1].set(0.3, GROUND_LIFT, -0.25);
      return;
    }
    this.phase += dt * swing;
    this.handsLocal.forEach((hand, side) => {
      const phase = (this.phase + side * 0.5) % 1;
      const stroke = phase < 0.3;
      const p = stroke ? phase / 0.3 : (phase - 0.3) / 0.7;
      const z = stroke ? -0.5 + p * 0.9 : 0.4 - p * 0.9;
      const y = stroke ? 0.05 - p * 0.35 : -0.3 * (1 - p) ** 4 + 0.05 * p + Math.sin(p * Math.PI) * 0.5;
      hand.set(side ? 0.3 : -0.3, y + GROUND_LIFT, z);
    });
  }

  toLocal(point) {
    return point.clone().sub(this.loco.rig).applyAxisAngle(UP, -this.loco.yaw);
  }

  clearance(world, yaw, hit) {
    const direction = new Vector3(-Math.sin(yaw), 0, -Math.cos(yaw));
    const origin = this.loco.rig.clone().setY(this.loco.rig.y + 1.0);
    const cast = world.raycast(origin, direction, LOOK_AHEAD, hit);
    return cast.hit ? cast.fraction : LOOK_AHEAD;
  }

  steer(dt, world, want, hit) {
    this.plan -= dt;
    if (this.plan <= 0 && want.lengthSq() > 1e-6) {
      this.plan = REPLAN;
      const base = Math.atan2(-want.x, -want.z);
      let best = base;
      let bestScore = -Infinity;
      for (let i = -4; i <= 4; i++) {
        const yaw = base + i * 0.45;
        const score = Math.cos(yaw - base) + (this.clearance(world, yaw, hit) / LOOK_AHEAD) * 1.2;
        if (score > bestScore) {
          bestScore = score;
          best = yaw;
        }
      }
      this.goalYaw = best;
    }
    const turn = Math.atan2(Math.sin(this.goalYaw - this.loco.yaw), Math.cos(this.goalYaw - this.loco.yaw));
    this.loco.yaw += Math.sign(turn) * Math.min(Math.abs(turn), TURN_RATE * dt);
  }

  tryHop(dt, world, hit) {
    this.hop -= dt;
    const grounded = this.loco.touching[0] || this.loco.touching[1];
    if (!grounded || this.hop > 0) return;
    const forward = new Vector3(-Math.sin(this.loco.yaw), 0, -Math.cos(this.loco.yaw));
    const low = world.raycast(this.loco.rig.clone().setY(this.loco.rig.y + 0.5), forward, 1.4, hit);
    const speed = Math.hypot(this.loco.velocity.x, this.loco.velocity.z);
    this.stuck = speed < 0.6 ? this.stuck + dt : 0;
    if (!low.hit && this.stuck < STUCK_TIME) return;
    this.loco.velocity.addScaledVector(UP, HOP_UP).addScaledVector(forward, HOP_FORWARD);
    this.hop = HOP_COOLDOWN;
    if (this.stuck >= STUCK_TIME) {
      this.goalYaw += Math.PI * (0.5 + Math.random());
      this.stuck = 0;
    }
  }

  move(dt, world, want, swing, reachFor, hit) {
    this.steer(dt, world, want, hit);
    this.gait(dt, swing);
    if (reachFor) {
      const local = this.toLocal(reachFor);
      if (local.length() < LUNGE_RANGE) this.handsLocal[1].copy(local);
    }
    this.tryHop(dt, world, hit);
    this.loco.update(dt, this.headLocal, this.handsLocal);
    this.headTurn.copy(yawTurn(this.loco.yaw));
    for (let side = 0; side < 2; side++) this.handTurns[side].copy(this.headTurn).multiply(PALM_DOWN);
    this.avatar.update(dt, this.loco.head, this.headTurn, this.loco.hands, this.handTurns, ROBOT_CURLS);
  }
}

export class TagGame {
  constructor(scene, world, sound, vines) {
    this.scene = scene;
    this.world = world;
    this.sound = sound;
    this.vines = vines;
    this.active = false;
    this.built = false;
    this.events = {};
    this.hit = makeHit();
  }

  build() {
    this.built = true;
    this.group = new Group();
    this.group.visible = false;
    this.scene.add(this.group);
    this.colliders = [];
    const random = seeded(19);
    const rock = new MeshLambertMaterial({ map: strataTexture() });
    const sand = sandTexture();
    sand.repeat.set(18, 40);
    const floor = new MeshLambertMaterial({ map: sand });
    const add = (center, size, yaw = 0, material = rock) => {
      const mesh = new Mesh(rockGeometry(size.x, size.y, size.z), material);
      const spot = center.clone().add(ORIGIN);
      mesh.position.copy(spot);
      mesh.rotation.y = yaw;
      this.group.add(mesh);
      this.colliders.push(new BoxCollider(spot, size, yawTurn(yaw), 'rock'));
      return mesh;
    };
    const ground = new Mesh(new PlaneGeometry(110, CANYON_LENGTH + 30), floor);
    ground.rotation.x = -Math.PI / 2;
    ground.position.copy(ORIGIN);
    this.group.add(ground);
    this.colliders.push(new BoxCollider(ORIGIN.clone().setY(-0.5), new Vector3(110, 1, CANYON_LENGTH + 30), yawTurn(0), 'grass'));
    const half = CANYON_LENGTH / 2;
    for (let z = -half; z <= half; z += SEGMENT) {
      for (const side of [-1, 1]) {
        const tall = 16 + random() * 7;
        const x = middle(z) + side * (width(z) / 2 + WALL_THICKNESS / 2);
        add(new Vector3(x, tall / 2, z), new Vector3(WALL_THICKNESS, tall, SEGMENT + 2), (random() - 0.5) * 0.16);
        const lump = 3 + random() * 6;
        add(new Vector3(x - side * (WALL_THICKNESS / 2 + 0.8), lump / 2, z + (random() - 0.5) * 6), new Vector3(2.4, lump, 3 + random() * 4), (random() - 0.5) * 0.5);
        if (random() < 0.6) {
          const ledge = 2.5 + random() * 4;
          add(new Vector3(x - side * (WALL_THICKNESS / 2 + 1), ledge, z + (random() - 0.5) * 4), new Vector3(2.2, 0.8, 4 + random() * 3), (random() - 0.5) * 0.2);
        }
      }
    }
    for (const end of [-1, 1]) add(new Vector3(0, 12, end * (half + SEGMENT / 2 + 2)), new Vector3(100, 24, WALL_THICKNESS), 0);
    const ropes = [];
    for (const z of ARCHES) {
      const span = width(z) + WALL_THICKNESS * 2;
      add(new Vector3(middle(z), ARCH_HEIGHT, z), new Vector3(span, 2.6, 5), 0);
      add(new Vector3(middle(z), ARCH_HEIGHT - 1.8, z), new Vector3(span * 0.7, 1.2, 4), 0);
      for (const share of [-0.33, -0.11, 0.11, 0.33]) {
        const anchor = new Vector3(middle(z) + share * width(z), ARCH_HEIGHT - 2.5, z + (random() - 0.5) * 2).add(ORIGIN);
        ropes.push({ anchor, length: ROPE_LENGTH });
      }
      add(new Vector3(middle(z) - width(z) * 0.2, 1.4, z + 5), new Vector3(3, 2.8, 3), random());
      add(new Vector3(middle(z) + width(z) * 0.24, 1.0, z - 5), new Vector3(3.5, 2.0, 3), random());
    }
    this.vines.add(ropes);
    const mesas = [[-82, 0.1, 5, 4.5], [-40, -0.25, 6, 3], [-24, 0.2, 4, 5.5], [-14, -0.1, 3, 1.6], [22, 0.25, 5, 3.5], [34, -0.2, 7, 2.2], [44, 0.1, 3, 6], [82, -0.15, 6, 4]];
    for (const [z, share, size, tall] of mesas) {
      add(new Vector3(middle(z) + share * width(z), tall / 2, z), new Vector3(size, tall, size * (0.8 + random() * 0.4)), random() * Math.PI);
      add(new Vector3(middle(z) + share * width(z) + size * 0.7, tall * 0.3, z + size * 0.3), new Vector3(size * 0.5, tall * 0.6, size * 0.5), random() * Math.PI);
    }
    const boulder = new MeshLambertMaterial({ color: 0xa8603c, flatShading: true });
    for (let i = 0; i < 24; i++) {
      const z = (random() - 0.5) * (CANYON_LENGTH - 10);
      const radius = 0.4 + random() * 0.9;
      const spot = new Vector3(middle(z) + (random() - 0.5) * width(z) * 0.8, radius * 0.6, z).add(ORIGIN);
      const stone = new Mesh(new DodecahedronGeometry(radius, 0), boulder);
      stone.position.copy(spot);
      stone.rotation.set(random() * 3, random() * 3, random() * 3);
      this.group.add(stone);
      this.colliders.push(new BoxCollider(spot, new Vector3(radius * 1.5, radius * 1.2, radius * 1.5), yawTurn(0), 'rock'));
    }
    this.runners = BOTS.slice(0, ROBOT_COUNT).map((entry) => new Runner(this.scene, this.world, entry));
    this.hud = new Group();
    this.scene.add(this.hud);
    this.status = this.label(0.5, 0.075, 0.19, -0.8);
    this.banner = this.label(0.7, 0.16, 0.02, -0.75);
    this.hud.visible = false;
  }

  label(planeWidth, planeHeight, y, z) {
    const mesh = new Mesh(new PlaneGeometry(planeWidth, planeHeight), new MeshBasicMaterial({ map: labelTexture(' ', 60, 1024, 150), transparent: true, depthTest: false }));
    mesh.position.set(0, y, z);
    mesh.renderOrder = 1001;
    mesh.userData.text = '';
    this.hud.add(mesh);
    return mesh;
  }

  write(mesh, text, size) {
    mesh.visible = Boolean(text);
    if (!text || mesh.userData.text === text) return;
    mesh.userData.text = text;
    mesh.material.map.dispose();
    mesh.material.map = labelTexture(text, size, 1024, size === 60 ? 150 : 230, 'rgba(10,10,10,0.55)');
    mesh.material.needsUpdate = true;
  }

  enter(rule) {
    if (!this.built) this.build();
    this.rule = rule;
    this.active = true;
    this.group.visible = true;
    this.hud.visible = true;
    for (const collider of this.colliders) this.world.add(collider);
    this.player = { name: 'YOU', isPlayer: true, it: false, graceFrom: null, grace: 0, head: new Vector3(), hands: [new Vector3(), new Vector3()] };
    this.everyone = [this.player, ...this.runners];
    this.startRound();
  }

  leave() {
    if (!this.active) return;
    this.active = false;
    this.group.visible = false;
    this.hud.visible = false;
    for (const collider of this.colliders) this.world.remove(collider);
    for (const runner of this.runners) runner.avatar.root.visible = false;
    this.events.tint = null;
  }

  spawnPoint() {
    return ORIGIN.clone();
  }

  startRound() {
    const center = this.spawnPoint();
    this.runners.forEach((runner, index) => {
      const angle = (index / this.runners.length) * Math.PI * 2;
      const spot = center.clone().add(new Vector3(Math.sin(angle) * SPAWN_RING, 0, Math.cos(angle) * SPAWN_RING));
      runner.spawn(spot, angle);
    });
    for (const someone of this.everyone) {
      someone.it = false;
      someone.graceFrom = null;
      someone.grace = 0;
    }
    const first = this.everyone[Math.floor(Math.random() * this.everyone.length)];
    first.it = true;
    this.stage = 'announce';
    this.clock = 0;
    this.timeLeft = this.rule === 'tag' ? TAG_ROUND : INFECTION_ROUND;
    this.lastStanding = null;
    const youFirst = first === this.player;
    const verb = this.rule === 'tag' ? 'IS IT' : 'IS INFECTED';
    this.headline = youFirst ? (this.rule === 'tag' ? 'YOU ARE IT' : 'YOU ARE INFECTED') : `${first.name} ${verb} - RUN`;
    this.events.teleport = { spot: center.clone().add(new Vector3(0, 0, 1.5)), facing: 0 };
    this.refreshPaint();
    this.sound.chime(true);
  }

  refreshPaint() {
    for (const runner of this.runners) runner.paintFor(runner.it);
    this.events.tint = this.player.it ? IT_COLOR : null;
  }

  tagged(tagger, target) {
    if (this.rule === 'tag') {
      tagger.it = false;
      target.it = true;
      target.graceFrom = tagger;
      target.grace = NO_TAG_BACK;
      this.headline = target === this.player ? 'YOU ARE IT' : `${target.name} IS IT`;
    } else {
      target.it = true;
      this.headline = target === this.player ? 'YOU GOT INFECTED' : `${target.name} GOT INFECTED`;
      const free = this.everyone.filter((someone) => !someone.it);
      if (free.length === 1) this.lastStanding = free[0];
      if (!free.length) this.endRound(`${this.lastStanding?.name ?? target.name} LASTED LONGEST`);
    }
    this.bannerTime = 1.6;
    this.refreshPaint();
    this.sound.ding(target.head.clone(), true);
  }

  endRound(text) {
    this.stage = 'over';
    this.clock = 0;
    this.headline = text;
    this.sound.buzzer();
  }

  checkTags() {
    for (const tagger of this.everyone) {
      if (!tagger.it) continue;
      for (const target of this.everyone) {
        if (target === tagger || target.it) continue;
        if (tagger.graceFrom === target && tagger.grace > 0) continue;
        const chest = target.head.clone().setY(target.head.y - CHEST_DROP);
        const touch = tagger.hands.some((hand) => hand && (hand.distanceTo(target.head) < TAG_REACH || hand.distanceTo(chest) < TAG_REACH));
        if (!touch) continue;
        this.tagged(tagger, target);
        if (this.rule === 'tag') return;
      }
    }
  }

  think(dt, runner) {
    const others = this.everyone.filter((someone) => someone !== runner);
    const position = runner.loco.rig;
    if (runner.it) {
      const prey = others.filter((someone) => !someone.it && !(runner.graceFrom === someone && runner.grace > 0));
      if (!prey.length) return { want: new Vector3(), swing: 0, reach: null };
      prey.sort((a, b) => a.head.distanceTo(position) - b.head.distanceTo(position));
      const target = prey[0].head;
      return { want: target.clone().sub(position).setY(0).normalize(), swing: SWING_CHASE, reach: target };
    }
    const hunters = others.filter((someone) => someone.it);
    hunters.sort((a, b) => a.head.distanceTo(position) - b.head.distanceTo(position));
    const threat = hunters[0];
    if (threat && threat.head.distanceTo(position) < FLEE_RANGE) {
      return { want: position.clone().sub(threat.head).setY(0).normalize(), swing: SWING_FLEE, reach: null };
    }
    runner.wander ??= Math.random() * Math.PI * 2;
    runner.wander += (Math.random() - 0.5) * dt;
    const home = ORIGIN.clone().sub(position).setY(0);
    const drift = new Vector3(-Math.sin(runner.wander), 0, -Math.cos(runner.wander)).addScaledVector(home, 0.01);
    return { want: drift.normalize(), swing: SWING_WANDER, reach: null };
  }

  update(dt, { head, turn, hands }) {
    const out = this.events;
    this.events = {};
    if (!this.active) return out;
    this.clock += dt;
    this.player.head.copy(head);
    this.player.hands = hands.map((hand) => hand?.position ?? null);
    for (const someone of this.everyone) someone.grace = Math.max(0, someone.grace - dt);
    const savedBody = { drop: settings.bodyDrop, radius: settings.bodyRadius, lift: settings.liftShare };
    settings.bodyDrop = ROBOT_BODY.drop;
    settings.bodyRadius = ROBOT_BODY.radius;
    settings.liftShare = 1;
    for (const runner of this.runners) {
      const plan = this.stage === 'playing' ? this.think(dt, runner) : { want: new Vector3(), swing: 0, reach: null };
      runner.move(dt, this.world, plan.want, plan.swing, plan.reach, this.hit);
      if (runner.loco.rig.y < FALL_LIMIT) runner.spawn(this.spawnPoint(), 0);
    }
    settings.bodyDrop = savedBody.drop;
    settings.bodyRadius = savedBody.radius;
    settings.liftShare = savedBody.lift;
    if (this.stage === 'announce' && this.clock > ANNOUNCE_TIME) {
      this.stage = 'playing';
      this.clock = 0;
      this.bannerTime = 0;
    }
    if (this.stage === 'playing') {
      this.timeLeft -= dt;
      this.bannerTime = Math.max(0, (this.bannerTime ?? 0) - dt);
      this.checkTags();
      if (this.stage === 'playing' && this.timeLeft <= 0) {
        if (this.rule === 'tag') {
          const it = this.everyone.find((someone) => someone.it);
          this.endRound(it === this.player ? 'TIME - YOU WERE IT' : `TIME - ${it.name} WAS IT`);
        } else this.endRound('TIME - SURVIVORS WIN');
      }
    }
    if (this.stage === 'over' && this.clock > BREAK_TIME) this.startRound();
    this.showHud(head, turn);
    return out;
  }

  showHud(head, turn) {
    this.hud.position.copy(head);
    this.hud.quaternion.copy(turn);
    const seconds = Math.max(0, Math.ceil(this.timeLeft));
    const clock = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
    const infected = this.everyone.filter((someone) => someone.it).length;
    let status;
    if (this.rule === 'tag') {
      const it = this.everyone.find((someone) => someone.it);
      status = `${it === this.player ? 'YOU ARE IT' : `${it.name} IS IT`}   ${clock}`;
    } else status = `${this.player.it ? 'YOU ARE INFECTED' : 'SURVIVE'}   INFECTED ${infected}/${this.everyone.length}   ${clock}`;
    this.write(this.status, this.stage === 'over' ? '' : status, 60);
    const showBanner = this.stage !== 'playing' || this.bannerTime > 0;
    this.write(this.banner, showBanner ? this.headline : '', 90);
  }
}
