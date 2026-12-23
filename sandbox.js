import * as CANNON from 'cannon-es';
import {
  Group, Mesh, PlaneGeometry, BoxGeometry, ConeGeometry, BufferAttribute, BufferGeometry, Line, LineBasicMaterial,
  MeshLambertMaterial, MeshBasicMaterial, InstancedMesh, Object3D, CanvasTexture, SRGBColorSpace, Color,
  Quaternion, Raycaster, SphereGeometry, Vector3,
} from 'three';
import { BoxCollider, makeHit } from './physics.js';
import { ModelApe, PaleApe, SludgeApe, DiamondFred, Nurse, Butcher, Mutation } from './creature.js';
import { MawCreature } from './mimic.js';
import { Angel } from './angel.js';
import { Crawler } from './crawler.js';
import { VOICES, VOICE_REACH, VOICE_REACHES, VOICE_FADE_IN, GRIP, GRIPS, FEED_TIME, IDLE_PACE } from './monster.js';
import { MAX_BOTS } from './match.js';
import { bouncy, ball, brick, pin } from './toys.js';
import { makeRocket, makeRideRocket, makePaintGun, makeWrench, makePipe, makeGrenade, makeKnife, makeLauncher } from './gadgets.js';

const ORIGIN = new Vector3(2400, 0, 0);
const FIELD = 220;
const EDGE = FIELD / 2 - 3;
const FENCE_HEIGHT = 1.1;
const SPAWN_RING = 6;
const AHEAD = 2.4;
const SPREAD = 0.6;
const MONSTER_LIMIT = 16;
const THINK = 0.25;
const SIGHT = 70;
const CATCH = 1.35;
const ANGEL_CATCH = 1.2;
const ANGEL_SPEED = 8;
const ANGEL_VIEW = Math.cos(0.95);
const WANDER = 30;
const MONSTER_TEAM = 'monsters';
const PLAYER_TEAM = 'you';
const KILL_DAMAGE = 999;
const PLAYER_PAUSE = 3;
const PANEL_WIDTH = 0.36;
const PANEL_HEIGHT = 0.27;
const PANEL_LIFT = 0.17;
const LASER_REACH = 1.6;
const PICK_TRIGGER = 0.75;
const CANVAS_WIDTH = 1024;
const CANVAS_HEIGHT = 768;
const TAB_WIDTH = 250;
const HEADER = 92;
const ROW = 72;
const NOTE_TIME = 2.5;
const LYING = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2);
const UP = new Vector3(0, 1, 0);

const MONSTERS = {
  ape: { name: 'MONSTER 1', make: (scene) => new ModelApe(scene), height: 1.9, health: 300, pace: 0.8 },
  pale: { name: 'PALE APE', make: (scene) => new PaleApe(scene), height: 2.1, health: 260, pace: 0.8 },
  sludge: { name: 'SLUDGE', make: (scene) => new SludgeApe(scene), height: 2.1, health: 340, pace: 0.65 },
  chainsaw: { name: 'CHAINSAW BUTCHER', make: (scene) => new Butcher(scene), height: 2, health: 320, pace: 0.8 },
  nurse: { name: 'NURSE', make: (scene) => new Nurse(scene), height: 1.9, health: 240, pace: 0.8 },
  mutation: { name: 'MUTATION', make: (scene) => new Mutation(scene), height: 2.2, health: 420, pace: 0.85 },
  mimic: { name: 'MIMIC', make: (scene) => new MawCreature(scene), height: 1.9, health: 260, pace: 0.8 },
  crawler: { name: 'CRAWLER', make: (scene) => new Crawler(scene), height: 0.9, health: 180, pace: 0.95 },
  angel: { name: 'ANGEL', make: (scene) => new Angel(scene), height: 1.6, health: 500, pace: 0 },
  fred: { name: 'DIAMONDFRED', make: (scene) => new DiamondFred(scene), height: 3.3, health: 650, pace: 0.75 },
};

function grassField() {
  const geometry = new PlaneGeometry(FIELD, FIELD, FIELD / 2, FIELD / 2);
  geometry.rotateX(-Math.PI / 2);
  const colors = [];
  const tint = new Color();
  let seed = 11;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < geometry.attributes.position.count; i++) {
    tint.set(random() < 0.5 ? 0x6d8f3f : 0x56762f).offsetHSL(0, 0, (random() - 0.5) * 0.04);
    colors.push(tint.r, tint.g, tint.b);
  }
  geometry.setAttribute('color', new BufferAttribute(new Float32Array(colors), 3));
  const ground = new Mesh(geometry, new MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  const tufts = new InstancedMesh(new ConeGeometry(0.07, 0.22, 4), new MeshLambertMaterial({ color: 0x56762f, flatShading: true }), 1400);
  const holder = new Object3D();
  for (let i = 0; i < tufts.count; i++) {
    holder.position.set((random() - 0.5) * (FIELD - 4), 0.1, (random() - 0.5) * (FIELD - 4));
    holder.rotation.y = random() * Math.PI;
    holder.scale.setScalar(0.7 + random() * 0.6);
    holder.updateMatrix();
    tufts.setMatrixAt(i, holder.matrix);
  }
  return { ground, tufts, random };
}

export class Sandbox {
  constructor({ scene, world, sound, toys, armory, match, mauler, desk }) {
    this.scene = scene;
    this.world = world;
    this.sound = sound;
    this.toys = toys;
    this.armory = armory;
    this.match = match;
    this.mauler = mauler;
    this.desk = desk;
    this.active = false;
    this.built = false;
    this.godMode = false;
    this.monsters = [];
    this.items = [];
    this.marks = new Map();
    this.clips = {};
    this.note = '';
    this.noteTimer = 0;
    this.tab = 0;
    this.hover = -1;
    this.menuHeld = false;
    this.wristOpen = false;
    this.screenOpen = false;
    this.pickHeld = false;
    this.ray = makeHit();
    this.pointer = new Raycaster();
    this.tabs = this.buildTabs();
    this.buildScreenMenu();
  }

  buildTabs() {
    const gun = (kind, name) => ({ name, action: () => this.spawnGun(kind, name) });
    const toy = (name, make) => ({ name, action: () => this.spawnToy(name, make) });
    const monster = (kind) => ({ name: MONSTERS[kind].name, action: () => this.spawnMonster(kind) });
    return [
      {
        name: 'WEAPONS',
        entries: [
          gun('pistol', 'PISTOL'), gun('shotgun', 'SHOTGUN'), gun('rifle', 'RIFLE'),
          { name: 'BOW', action: () => this.spawnBow() },
          toy('ROCKET LAUNCHER', (box) => makeLauncher(box)), toy('PAINT GUN', (box) => makePaintGun(box)),
          toy('GRENADE', (box) => makeGrenade(box)), toy('THROWING KNIFE', (box) => makeKnife(box)),
          toy('ROCKET', (box) => makeRocket(box)), toy('RIDE ROCKET', (box) => makeRideRocket(box)),
          toy('WRENCH', () => makeWrench()), toy('PIPE', () => makePipe()),
        ],
      },
      {
        name: 'ITEMS',
        entries: [
          toy('BALL', () => ({ name: 'ball', mesh: ball(0.07, 0xd23b2b), shape: new CANNON.Sphere(0.07), mass: 0.3, material: bouncy, sound: 'ball' })),
          toy('BASKETBALL', () => ({ name: 'basketball', mesh: ball(0.11, 0xe2762a, true), shape: new CANNON.Sphere(0.11), mass: 0.6, material: bouncy, sound: 'ball', grabRadius: 0.16 })),
          toy('BOWLING BALL', () => ({ name: 'bowling ball', mesh: ball(0.11, 0x2b2f52), shape: new CANNON.Sphere(0.11), mass: 6, sound: 'heavy', grabRadius: 0.16 })),
          toy('BOWLING PIN', () => ({ name: 'pin', mesh: pin(), shape: new CANNON.Cylinder(0.032, 0.045, 0.38, 10), mass: 1.4, sound: 'pin', grabRadius: 0.12 })),
          toy('CUBE', () => ({ name: 'cube', mesh: brick(0.1, 0.1, 0.1, 0x8a4fd6), shape: new CANNON.Box(new CANNON.Vec3(0.05, 0.05, 0.05)), mass: 0.4 })),
          toy('BIG CRATE', () => ({ name: 'crate', mesh: brick(0.6, 0.6, 0.6, 0x9b7447), shape: new CANNON.Box(new CANNON.Vec3(0.3, 0.3, 0.3)), mass: 8, sound: 'heavy', grabRadius: 0.4 })),
          toy('PLANK', () => ({ name: 'block', mesh: brick(0.078, 0.048, 0.9, 0xc99a5b), shape: new CANNON.Box(new CANNON.Vec3(0.039, 0.024, 0.45)), mass: 0.8, grabRadius: 0.1 })),
        ],
      },
      {
        name: 'ROBOTS',
        entries: [
          { name: 'ROBOT', action: () => this.spawnRobot(false) },
          { name: 'FRIENDLY ROBOT', action: () => this.spawnRobot(true) },
          { name: 'REMOVE ROBOTS', action: () => this.clearRobots() },
        ],
      },
      {
        name: 'MONSTERS',
        entries: [...Object.keys(MONSTERS).map(monster), { name: 'REMOVE MONSTERS', action: () => this.clearMonsters() }],
      },
      {
        name: 'WORLD',
        entries: [
          { name: 'GOD MODE', toggle: () => this.godMode, action: () => this.setGod(!this.godMode) },
          { name: 'REMOVE ITEMS', action: () => this.clearItems() },
          { name: 'REMOVE EVERYTHING', action: () => this.clearAll() },
          { name: 'LEAVE SANDBOX', action: () => { this.wantsLeave = true; } },
        ],
      },
    ];
  }

  build() {
    this.built = true;
    this.group = new Group();
    this.group.position.copy(ORIGIN);
    this.group.visible = false;
    this.scene.add(this.group);
    const { ground, tufts, random } = grassField();
    this.group.add(ground, tufts);
    this.colliders = [new BoxCollider(ORIGIN.clone().setY(-1), new Vector3(FIELD, 2, FIELD), new Quaternion(), 'grass')];
    const wood = new MeshLambertMaterial({ color: 0x8a6a44, flatShading: true });
    const dark = new MeshLambertMaterial({ color: 0x5e4630, flatShading: true });
    const posts = [];
    const rails = [];
    const half = FIELD / 2 - 1;
    for (let step = -half; step <= half; step += 3) {
      for (const [x, z] of [[step, -half], [step, half], [-half, step], [half, step]]) {
        const post = new BoxGeometry(0.16, FENCE_HEIGHT + random() * 0.15, 0.16);
        post.translate(x, FENCE_HEIGHT / 2, z);
        posts.push(post);
      }
    }
    for (const [x, z, width, depth] of [[0, -half, FIELD - 2, 0.08], [0, half, FIELD - 2, 0.08], [-half, 0, 0.08, FIELD - 2], [half, 0, 0.08, FIELD - 2]]) {
      for (const y of [0.45, 0.9]) {
        const rail = new BoxGeometry(width, 0.12, depth);
        rail.translate(x, y, z);
        rails.push(rail);
      }
      this.colliders.push(new BoxCollider(ORIGIN.clone().add(new Vector3(x, 2, z)), new Vector3(Math.max(width, 0.4), 4, Math.max(depth, 0.4)), new Quaternion(), 'wood'));
    }
    for (const geometry of posts) this.group.add(new Mesh(geometry, dark));
    for (const geometry of rails) this.group.add(new Mesh(geometry, wood));
    this.spots = [];
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      this.spots.push(ORIGIN.clone().add(new Vector3(Math.sin(angle) * SPAWN_RING * 2, 0, Math.cos(angle) * SPAWN_RING * 2)));
    }
    this.buildWrist();
  }

  enter() {
    if (!this.built) this.build();
    this.active = true;
    this.group.visible = true;
    this.wantsLeave = false;
    for (const collider of this.colliders) {
      this.world.add(collider);
      this.toys.addStatic(collider);
    }
    this.armory.setDeathmatch(true, 'none');
    this.match.startSandbox(this.spots);
    this.match.actors.push(...this.monsters);
    this.match.godMode = this.godMode;
    this.match.onMonsterHurt = (monster, amount, attacker) => this.hurtMonster(monster, amount, attacker);
    this.bowHome = this.toys.bow.home.position.clone();
    this.bowDocked = this.toys.bow.home.docked;
    return { spot: ORIGIN.clone().add(new Vector3(0, 0, SPAWN_RING)), facing: 0 };
  }

  leave() {
    if (!this.active) return;
    this.clearAll(true);
    this.active = false;
    this.group.visible = false;
    this.closeMenus();
    for (const collider of this.colliders) {
      this.world.remove(collider);
      this.toys.dropStatic(collider);
    }
    this.toys.bow.home.position.copy(this.bowHome);
    this.toys.bow.home.docked = this.bowDocked;
    if (this.toys.bow.heldBy === -1) this.toys.home(this.toys.bow);
    this.match.stop();
    this.match.godMode = false;
    this.armory.setDeathmatch(false);
  }

  spawnSpot() {
    return this.spots[Math.floor(Math.random() * this.spots.length)].clone();
  }

  ahead(distance = AHEAD) {
    const spot = this.head.clone().addScaledVector(this.forward, distance);
    spot.x += (Math.random() - 0.5) * SPREAD;
    spot.z += (Math.random() - 0.5) * SPREAD;
    spot.x = Math.max(ORIGIN.x - EDGE, Math.min(ORIGIN.x + EDGE, spot.x));
    spot.z = Math.max(ORIGIN.z - EDGE, Math.min(ORIGIN.z + EDGE, spot.z));
    return spot.setY(0);
  }

  facingYaw() {
    return Math.atan2(-this.forward.x, -this.forward.z);
  }

  tell(text) {
    this.note = text;
    this.noteTimer = NOTE_TIME;
    this.drawWrist();
    this.drawScreen();
  }

  spawnGun(kind, name) {
    const spot = this.ahead(1.2);
    this.armory.dropAhead(kind, spot, this.facingYaw());
    this.armory.guns.find((gun) => gun.kind === kind).group.visible = true;
    this.tell(`${name} IS ON THE GRASS IN FRONT OF YOU`);
  }

  spawnBow() {
    const spot = this.ahead(1.2).setY(1.1);
    const { bow } = this.toys;
    if (bow.heldBy >= 0) this.toys.release(bow.heldBy, false);
    bow.home.position.copy(spot);
    bow.home.docked = true;
    this.toys.home(bow);
    this.tell('BOW IS HANGING IN FRONT OF YOU');
  }

  spawnToy(name, make) {
    const spec = make(this.toys);
    const spot = this.ahead(1.4).setY(0.5 + (spec.standHeight ?? 0));
    const long = ['ROCKET', 'RIDE ROCKET', 'ROCKET LAUNCHER', 'PAINT GUN', 'WRENCH', 'PIPE'].includes(name);
    const item = this.toys.add({ ...spec, position: spot, quaternion: long ? LYING : new Quaternion(), tag: 'sandbox', docked: false });
    item.home.docked = false;
    item.body.wakeUp();
    this.items.push(item);
    this.tell(`${name} DROPPED IN FRONT OF YOU`);
  }

  spawnRobot(friendly) {
    const bot = this.match.addSandboxBot(this.ahead(3), friendly ? PLAYER_TEAM : null, this.facingYaw() + Math.PI);
    if (!bot) {
      this.tell(`ALL ${MAX_BOTS} ROBOTS ARE ALREADY OUT`);
      return;
    }
    if (friendly) this.markFriend(bot);
    this.tell(friendly ? `${bot.name} IS ON YOUR SIDE` : `${bot.name} WILL FIGHT EVERYONE`);
  }

  markFriend(bot) {
    let mark = this.marks.get(bot);
    if (!mark) {
      mark = new Mesh(new ConeGeometry(0.08, 0.16, 4), new MeshBasicMaterial({ color: 0x3fae55 }));
      mark.rotation.x = Math.PI;
      this.scene.add(mark);
      this.marks.set(bot, mark);
    }
    mark.visible = true;
  }

  spawnMonster(kind) {
    if (this.monsters.filter((monster) => monster.alive).length >= MONSTER_LIMIT) {
      this.tell(`${MONSTER_LIMIT} MONSTERS IS THE LIMIT`);
      return;
    }
    const spec = MONSTERS[kind];
    let monster = this.monsters.find((candidate) => !candidate.alive && candidate.kind === kind);
    if (!monster) {
      monster = this.makeMonster(kind, spec);
      this.monsters.push(monster);
      this.match.actors.push(monster);
    }
    monster.alive = true;
    monster.health = spec.health;
    monster.target = null;
    monster.think = 0;
    monster.feeding = 0;
    monster.goal = null;
    monster.body.growth = 1;
    monster.body.place(this.ahead(6), this.facingYaw() + Math.PI);
    monster.body.show(true);
    this.tell(`${spec.name} IS LOOSE`);
  }

  makeMonster(kind, spec) {
    const body = spec.make(this.scene);
    const monster = {
      kind, body, spec, name: spec.name, isMonster: true, team: MONSTER_TEAM, alive: false, health: spec.health, maxHealth: spec.health,
      kills: 0, deaths: 0, fxTime: 0, leaping: false, grounded: true, voice: null, engine: null,
      get position() { return body.position; },
      get velocity() { return body.velocity; },
      chest: (target) => target.copy(body.position).setY(body.position.y + spec.height * 0.62),
      rayHit: (origin, direction, limit) => this.rayCapsule(body.position, spec.height, origin, direction, limit),
    };
    return monster;
  }

  rayCapsule(base, height, origin, direction, limit) {
    const radius = 0.5;
    const ox = origin.x - base.x;
    const oz = origin.z - base.z;
    const a = direction.x * direction.x + direction.z * direction.z;
    if (a < 1e-8) return null;
    const b = ox * direction.x + oz * direction.z;
    const c = ox * ox + oz * oz - radius * radius;
    if (c <= 0) return origin.y >= base.y && origin.y <= base.y + height ? 0 : null;
    const disc = b * b - a * c;
    if (disc < 0) return null;
    const t = (-b - Math.sqrt(disc)) / a;
    if (t < 0 || t > limit) return null;
    const y = origin.y + direction.y * t - base.y;
    return y >= 0 && y <= height ? t : null;
  }

  hurtMonster(monster, amount, attacker) {
    if (!monster.alive) return;
    monster.health -= amount;
    if (monster.kind === 'angel') this.sound.clink(monster.chest(new Vector3()), 0.6);
    if (attacker && !monster.target) monster.target = attacker;
    if (monster.health > 0) return;
    this.killMonster(monster, attacker);
  }

  killMonster(monster, attacker) {
    monster.alive = false;
    monster.deaths += 1;
    if (attacker && attacker !== monster) attacker.kills += 1;
    const chest = monster.chest(new Vector3());
    this.toys.effects.explosion(chest);
    this.toys.effects.spark(chest, 20, 5);
    this.sound.thud(chest, 1);
    this.mauler.puddle(monster.body.position.clone(), 0.9, monster.kind === 'angel' ? 0x8f8a80 : 0x4a0d0d);
    monster.body.show(false);
    this.stopVoice(monster);
    this.match.announce(attacker ? `${attacker.name} > ${monster.name}` : `${monster.name} DIED`);
  }

  stopVoice(monster) {
    if (monster.voice && this.sound.context) this.sound.stopLoop(monster.voice);
    if (monster.engine && this.sound.context) this.sound.stopLoop(monster.engine);
    monster.voice = null;
    monster.engine = null;
  }

  loopFor(path, position, reach) {
    if (!this.clips[path]) {
      this.clips[path] = { clip: null };
      this.sound.loadClip(path).then((clip) => { this.clips[path].clip = clip; });
    }
    const { clip } = this.clips[path];
    return clip ? this.sound.startLoop(clip, position, reach, VOICE_FADE_IN) : null;
  }

  setGod(on) {
    this.godMode = on;
    this.match.godMode = on;
    if (on) this.match.player.health = this.match.player.maxHealth;
    this.tell(on ? 'GOD MODE ON: NOTHING CAN HURT YOU' : 'GOD MODE OFF');
  }

  clearRobots(quiet) {
    this.match.clearSandboxBots();
    for (const mark of this.marks.values()) mark.visible = false;
    if (!quiet) this.tell('ROBOTS REMOVED');
  }

  clearMonsters(quiet) {
    for (const monster of this.monsters) {
      monster.alive = false;
      monster.body.show(false);
      this.stopVoice(monster);
    }
    if (!quiet) this.tell('MONSTERS REMOVED');
  }

  clearItems(quiet) {
    for (const item of this.items) if (this.toys.items.includes(item)) this.toys.discard(item);
    this.items.length = 0;
    this.armory.setDeathmatch(true, 'none');
    const { bow } = this.toys;
    if (bow.heldBy >= 0) this.toys.release(bow.heldBy, false);
    bow.home.position.copy(this.bowHome);
    bow.home.docked = this.bowDocked;
    this.toys.home(bow);
    if (!quiet) this.tell('ITEMS REMOVED');
  }

  clearAll(quiet) {
    this.clearRobots(true);
    this.clearMonsters(true);
    this.clearItems(true);
    this.mauler.clear();
    if (!quiet) this.tell('EVERYTHING REMOVED');
  }

  pickTarget(monster) {
    let best = null;
    let bestDistance = SIGHT;
    for (const actor of this.match.actors) {
      if (!actor.alive || actor.team === MONSTER_TEAM || actor.isMonster) continue;
      const distance = Math.hypot(actor.position.x - monster.body.position.x, actor.position.z - monster.body.position.z) * (actor === monster.target ? 0.8 : 1);
      if (distance < bestDistance) {
        best = actor;
        bestDistance = distance;
      }
    }
    return best;
  }

  seenByPlayer(monster) {
    if (!this.match.player.alive) return false;
    const chest = monster.chest(new Vector3());
    const to = chest.clone().sub(this.head);
    const distance = to.length();
    if (distance > SIGHT || to.divideScalar(distance).dot(this.view) < ANGEL_VIEW) return false;
    return !this.world.raycast(this.head, to, distance, this.ray).hit;
  }

  runMonster(monster, dt, maxSpeed) {
    const { body, spec } = monster;
    if (monster.feeding > 0) {
      monster.feeding -= dt;
      body.walkArms?.(dt, 0);
      if (monster.kind !== 'angel') body.pose(1);
      return;
    }
    monster.think -= dt;
    if (monster.think <= 0) {
      monster.think = THINK;
      monster.target = this.pickTarget(monster);
    }
    if (!monster.target?.alive && (!monster.goal || body.position.distanceTo(monster.goal) < 2)) {
      monster.goal = body.position.clone().add(new Vector3((Math.random() - 0.5) * WANDER * 2, 0, (Math.random() - 0.5) * WANDER * 2));
      monster.goal.x = Math.max(ORIGIN.x - EDGE, Math.min(ORIGIN.x + EDGE, monster.goal.x));
      monster.goal.z = Math.max(ORIGIN.z - EDGE, Math.min(ORIGIN.z + EDGE, monster.goal.z));
    }
    const target = monster.target?.alive ? monster.target : null;
    const goal = target ? target.position : monster.goal;
    const to = goal.clone().sub(body.position).setY(0);
    const distance = to.length();
    const direction = distance > 1e-3 ? to.divideScalar(distance) : new Vector3();
    if (monster.kind === 'angel') {
      const seen = this.seenByPlayer(monster);
      monster.moving = !seen;
      if (seen) {
        body.velocity.set(0, 0, 0);
        body.pose(distance < 4 ? 'claw' : distance < 11 ? 'reach' : 'weep');
        return;
      }
      body.walk(dt, this.world, direction, target ? ANGEL_SPEED : ANGEL_SPEED * IDLE_PACE);
      body.face(goal);
      body.pose(distance < 4 ? 'claw' : 'reach');
    } else {
      const speed = maxSpeed * spec.pace * (target ? 1 : IDLE_PACE);
      const actual = body.walk(dt, this.world, direction, speed);
      body.walkArms(dt, actual);
      body.pose(target && distance < 5 ? 1 : 0.2);
      if (monster.kind === 'chainsaw') body.sawOn = Boolean(target);
    }
    if (!target || distance > (monster.kind === 'angel' ? ANGEL_CATCH : CATCH)) return;
    if (target === this.match.player) {
      if (this.godMode) return;
      this.match.damage(target, KILL_DAMAGE, monster, null, 'torso');
      monster.target = null;
      monster.feeding = PLAYER_PAUSE;
      return;
    }
    this.match.maul(target, monster);
    this.mauler.grab(target, body, GRIPS[monster.kind] ?? GRIP);
    this.marks.get(target)?.position.set(0, -50, 0);
    monster.feeding = FEED_TIME;
    monster.target = null;
  }

  voices() {
    if (!this.sound.context) return;
    for (const monster of this.monsters) {
      if (!monster.alive) continue;
      if (!monster.voice) monster.voice = this.loopFor(VOICES[monster.kind], monster.body.position, VOICE_REACHES[monster.kind] ?? VOICE_REACH);
      if (monster.kind === 'chainsaw' && !monster.engine) monster.engine = this.loopFor(VOICES.engine, monster.body.position, VOICE_REACH);
      const point = monster.body.position.clone().setY(1.8);
      if (monster.voice) this.sound.moveLoop(monster.voice, point);
      if (monster.voice && monster.kind === 'angel') this.sound.setLoopLevel(monster.voice, monster.moving ? 1 : 0);
      if (monster.engine) {
        this.sound.moveLoop(monster.engine, point);
        this.sound.setLoopLevel(monster.engine, monster.body.sawOn ? 1 : 0);
        if (monster.voice) this.sound.setLoopLevel(monster.voice, monster.body.sawOn ? 0 : 1);
      }
    }
  }

  update(dt, { head, turn, hands, states, maxSpeed, vr }) {
    if (!this.active) return { leave: false, hands };
    this.head = head.clone();
    this.view = new Vector3(0, 0, -1).applyQuaternion(turn);
    this.forward = this.view.clone().setY(0);
    if (this.forward.lengthSq() < 1e-4) this.forward.set(0, 0, -1);
    this.forward.normalize();
    this.noteTimer -= dt;
    if (this.noteTimer <= 0 && this.note) {
      this.note = '';
      this.drawWrist();
      this.drawScreen();
    }
    for (const monster of this.monsters) if (monster.alive) this.runMonster(monster, dt, maxSpeed);
    this.voices();
    for (const [bot, mark] of this.marks) {
      if (!mark.visible) continue;
      if (!bot.alive || bot.team !== PLAYER_TEAM) {
        mark.visible = bot.alive && bot.team === PLAYER_TEAM;
        if (!mark.visible) continue;
      }
      mark.position.copy(bot.position).setY(bot.position.y + 1.45 + Math.sin(performance.now() / 300) * 0.04);
    }
    let shown = hands;
    if (vr) shown = this.runWrist(hands, states, head);
    else this.runScreenKeys();
    const leave = this.wantsLeave;
    this.wantsLeave = false;
    return { leave, hands: shown };
  }

  buildWrist() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = CANVAS_WIDTH;
    this.canvas.height = CANVAS_HEIGHT;
    this.texture = new CanvasTexture(this.canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.panel = new Mesh(new PlaneGeometry(PANEL_WIDTH, PANEL_HEIGHT), new MeshBasicMaterial({ map: this.texture, transparent: true, opacity: 0.96 }));
    this.panel.visible = false;
    this.panel.renderOrder = 5;
    this.scene.add(this.panel);
    const line = new BufferGeometry().setFromPoints([new Vector3(), new Vector3(0, 0, -1)]);
    this.laser = new Line(line, new LineBasicMaterial({ color: 0xf2c230 }));
    this.laser.visible = false;
    this.scene.add(this.laser);
    this.dot = new Mesh(new SphereGeometry(0.006, 8, 6), new MeshBasicMaterial({ color: 0xf2c230 }));
    this.dot.visible = false;
    this.scene.add(this.dot);
    document.fonts?.ready.then(() => this.drawWrist());
    this.drawWrist();
  }

  cells() {
    const cells = this.tabs.map((tab, index) => ({ x: 16, y: HEADER + index * (ROW + 8), w: TAB_WIDTH - 24, h: ROW, tab: index }));
    const entries = this.tabs[this.tab].entries;
    const left = TAB_WIDTH + 8;
    const width = (CANVAS_WIDTH - left - 24) / 2;
    const rowHeight = Math.min(ROW, (CANVAS_HEIGHT - HEADER - 20) / Math.ceil(entries.length / 2) - 8);
    entries.forEach((entry, index) => {
      cells.push({ x: left + (index % 2) * (width + 8), y: HEADER + Math.floor(index / 2) * (rowHeight + 8), w: width, h: rowHeight, entry });
    });
    return cells;
  }

  drawWrist() {
    if (!this.canvas) return;
    const context = this.canvas.getContext('2d');
    context.fillStyle = '#1f2a17';
    context.fillRect(0, 0, CANVAS_WIDTH, CANVAS_HEIGHT);
    context.fillStyle = '#f2c230';
    context.fillRect(0, 0, CANVAS_WIDTH, 8);
    context.font = '400 44px "Bowlby One", Impact, sans-serif';
    context.textBaseline = 'middle';
    context.fillStyle = '#f3efe2';
    context.fillText('SANDBOX', 20, 48);
    context.font = '600 26px Barlow, sans-serif';
    context.fillStyle = '#b9c2a6';
    context.fillText(this.note, 300, 50, CANVAS_WIDTH - 320);
    this.cells().forEach((cell, index) => {
      const on = cell.tab === this.tab || Boolean(cell.entry?.toggle?.());
      const hovered = index === this.hover;
      context.fillStyle = on ? '#f2c230' : hovered ? '#3d4c2e' : '#2b3820';
      context.fillRect(cell.x, cell.y, cell.w, cell.h);
      context.strokeStyle = hovered ? '#f3efe2' : '#4a573c';
      context.lineWidth = 3;
      context.strokeRect(cell.x + 1.5, cell.y + 1.5, cell.w - 3, cell.h - 3);
      context.fillStyle = on ? '#1f2a17' : '#f3efe2';
      context.font = `600 ${cell.tab === undefined ? 28 : 32}px Barlow, sans-serif`;
      const label = cell.entry ? cell.entry.name + (cell.entry.toggle ? (cell.entry.toggle() ? ': ON' : ': OFF') : '') : this.tabs[cell.tab].name;
      context.fillText(label, cell.x + 16, cell.y + cell.h / 2 + 1, cell.w - 28);
    });
    this.texture.needsUpdate = true;
  }

  choose(cell) {
    if (cell.tab !== undefined) {
      this.tab = cell.tab;
      this.sound.beep();
    } else {
      cell.entry.action();
      this.sound.beep();
    }
    this.drawWrist();
    this.drawScreen();
  }

  runWrist(hands, states, head) {
    const held = Boolean(states[0]?.menu);
    this.wristOpen = held && Boolean(hands[0]);
    this.panel.visible = this.wristOpen;
    this.laser.visible = false;
    this.dot.visible = false;
    if (!this.wristOpen) {
      this.pickHeld = false;
      if (this.hover !== -1) {
        this.hover = -1;
        this.drawWrist();
      }
      return hands;
    }
    this.panel.position.copy(hands[0].position).addScaledVector(UP, PANEL_LIFT);
    this.panel.lookAt(head);
    this.panel.updateMatrixWorld(true);
    const right = hands[1];
    let hover = -1;
    if (right) {
      const direction = new Vector3(0, 0, -1).applyQuaternion(right.turn);
      this.pointer.set(right.position, direction);
      this.pointer.far = LASER_REACH;
      const hit = this.pointer.intersectObject(this.panel)[0];
      const end = hit ? hit.point : right.position.clone().addScaledVector(direction, LASER_REACH * 0.4);
      const positions = this.laser.geometry.attributes.position;
      positions.setXYZ(0, right.position.x, right.position.y, right.position.z);
      positions.setXYZ(1, end.x, end.y, end.z);
      positions.needsUpdate = true;
      this.laser.geometry.computeBoundingSphere();
      this.laser.visible = true;
      if (hit) {
        this.dot.position.copy(hit.point);
        this.dot.visible = true;
        const x = hit.uv.x * CANVAS_WIDTH;
        const y = (1 - hit.uv.y) * CANVAS_HEIGHT;
        hover = this.cells().findIndex((cell) => x >= cell.x && x <= cell.x + cell.w && y >= cell.y && y <= cell.y + cell.h);
      }
      const pressed = right.trigger > PICK_TRIGGER;
      if (pressed && !this.pickHeld && hover >= 0) this.choose(this.cells()[hover]);
      this.pickHeld = pressed;
    }
    if (hover !== this.hover) {
      this.hover = hover;
      this.drawWrist();
    }
    return right ? [hands[0], { ...right, trigger: 0 }] : hands;
  }

  buildScreenMenu() {
    this.screen = document.createElement('div');
    this.screen.id = 'sandbox';
    this.screen.hidden = true;
    const top = document.createElement('div');
    top.className = 'top';
    const title = document.createElement('h2');
    title.textContent = 'Sandbox';
    this.screenNote = document.createElement('p');
    top.append(title, this.screenNote);
    this.screenTabs = document.createElement('nav');
    this.screenGrid = document.createElement('div');
    this.screenGrid.className = 'grid';
    this.screen.append(top, this.screenTabs, this.screenGrid);
    document.body.appendChild(this.screen);
    this.drawScreen();
  }

  drawScreen() {
    if (!this.screenTabs) return;
    this.screenNote.textContent = this.note;
    this.screenTabs.replaceChildren(...this.tabs.map((tab, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = tab.name;
      button.className = index === this.tab ? 'on' : '';
      button.addEventListener('click', () => {
        this.tab = index;
        this.sound.beep();
        this.drawScreen();
        this.drawWrist();
      });
      return button;
    }));
    this.screenGrid.replaceChildren(...this.tabs[this.tab].entries.map((entry) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = entry.name + (entry.toggle ? (entry.toggle() ? ': ON' : ': OFF') : '');
      if (entry.toggle?.()) button.className = 'on';
      button.addEventListener('click', () => {
        entry.action();
        this.sound.beep();
        this.drawScreen();
        this.drawWrist();
      });
      return button;
    }));
  }

  runScreenKeys() {
    const toggle = this.desk.tapped('Tab');
    const close = this.desk.tapped('Escape');
    if (toggle) this.setScreen(!this.screenOpen);
    else if (close && this.screenOpen) this.setScreen(false);
  }

  setScreen(open) {
    this.screenOpen = open;
    this.screen.hidden = !open;
    this.desk.setCursor(open);
    if (!open) this.desk.lock();
  }

  closeMenus() {
    if (this.screenOpen) this.setScreen(false);
    this.wristOpen = false;
    if (this.panel) this.panel.visible = false;
    if (this.laser) this.laser.visible = false;
    if (this.dot) this.dot.visible = false;
  }

  respawnPoint() {
    return { spot: this.spawnSpot(), facing: Math.random() * Math.PI * 2 };
  }
}
