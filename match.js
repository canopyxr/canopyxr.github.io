import {
  Group, Mesh, BoxGeometry, SphereGeometry, PlaneGeometry, CylinderGeometry, MeshBasicMaterial, MeshLambertMaterial,
  CanvasTexture, BackSide, SRGBColorSpace, Vector3, Quaternion,
} from 'three';
import { makeHit } from './physics.js';
import { Bot } from './bots.js';
import { Boss, Drone, BOSS_HEALTH } from './boss.js';

const GRAVITY = 9.8;
const RESPAWN_DELAY = 3;
const PACK_HEAL = 50;
const PACK_RESPAWN = 20;
const REVIVE_TIME = 3;
const AUTO_REVIVE = 6;
const REVIVE_REACH = 1.5;
const TEAMS = { walker: { size: 5, launchers: 3 }, flyer: { size: 5, launchers: 3 } };
const HIT_FX_GAP = 0.12;
const DRONE_WAVE = 4;
const TEAM_HEALTH = 200;
const DRONE_WAVE_GAP = 2;
const DRONE_PHASE = BOSS_HEALTH / 4;
const RESULT_TIME = 6;
const HEAVY = 1.5;
const SHOT_SOUND_GAP = 0.03;
const SANDBOX_TEAM = 'you';
const MONSTER_REACH = 0.6;
export const BOTS = [
  { name: 'RUST', color: 0xc0472e },
  { name: 'BOLT', color: 0x2f6fd0 },
  { name: 'NOVA', color: 0x3fae55 },
  { name: 'GEAR', color: 0xd9a925 },
  { name: 'ZAP', color: 0x8a4fd6 },
  { name: 'FLUX', color: 0x1fb5b5 },
  { name: 'SPARK', color: 0xe0607e },
  { name: 'IRON', color: 0xe2762a },
  { name: 'VOLT', color: 0x9cc33a },
];
export const DIFFICULTY = [
  { name: 'EASY', interval: [0.8, 0.6], miss: [0.45, 0.05], damage: 8 },
  { name: 'NORMAL', interval: [0.45, 0.45], miss: [0.25, 0.03], damage: 12 },
  { name: 'HARD', interval: [0.3, 0.3], miss: [0.15, 0.018], damage: 16 },
];
export const MAX_BOTS = BOTS.length;
const UP = new Vector3(0, 1, 0);
const FONT = '"Courier New", monospace';

class PlayerActor {
  constructor() {
    this.name = 'YOU';
    this.color = 0x8e979c;
    this.head = new Vector3();
    this.position = new Vector3();
    this.maxHealth = 100;
    this.health = 100;
    this.alive = true;
    this.downed = false;
    this.team = null;
    this.reviveProgress = 0;
    this.downTimer = 0;
    this.reviver = null;
    this.kills = 0;
    this.deaths = 0;
    this.sinceHurt = 10;
    this.respawnTimer = 0;
  }

  follow(head) {
    this.head.copy(head);
    this.position.copy(head);
    this.position.y -= 0.85;
  }

  chest(target) {
    return target.copy(this.head).addScaledVector(UP, -0.38);
  }

  rayHit(origin, direction, limit) {
    let best = null;
    for (const [drop, radius] of [[0, 0.15], [0.38, 0.2]]) {
      const offset = origin.clone().sub(this.head);
      offset.y += drop;
      const along = offset.dot(direction);
      const disc = along * along - (offset.lengthSq() - radius * radius);
      if (disc < 0) continue;
      const t = -along - Math.sqrt(disc);
      if (t >= 0 && t <= limit && (best === null || t < best)) best = t;
    }
    return best;
  }
}

export class Deathmatch {
  constructor({ scene, world, sound, level, armory, camera, wrist, hudCanvas }) {
    this.scene = scene;
    this.world = world;
    this.sound = sound;
    this.armory = armory;
    this.parkour = level.parkour;
    this.spawns = level.spawns.filter((spot) => world.overlap(spot.clone().add(new Vector3(0, 0.35, 0)), 0.32, new Vector3()) <= 0);
    this.allBots = BOTS.map(({ name, color }) => new Bot(scene, name, color));
    this.boss = new Boss(scene);
    this.drones = [];
    this.wrecks = [];
    this.dronePool = [];
    this.droneTimer = 0;
    this.mode = 'deathmatch';
    this.botCount = 0;
    this.pads = level.props.pads;
    this.result = null;
    this.resultTimer = 0;
    this.revivingBot = null;
    this.lastShotSound = 0;
    this.player = new PlayerActor();
    this.skill = DIFFICULTY[1];
    this.bots = [];
    this.actors = [this.player];
    this.active = false;
    this.configure({ bots: 5, difficulty: 1 });
    this.ray = makeHit();
    this.hurtFlash = 0;
    this.feed = '';
    this.feedTimer = 0;
    this.events = { died: false, respawn: null, hurt: false, revived: false, knock: null, finished: false };
    this.effects = null;
    this.clean = null;
    this.toys = null;
    this.carried = [null, null];
    this.punched = [new Map(), new Map()];
    this.time = 0;

    this.tracers = [];
    const tracerShape = new CylinderGeometry(0.004, 0.004, 1, 4);
    tracerShape.translate(0, 0.5, 0);
    const tracerMaterial = new MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.8, depthWrite: false });
    for (let i = 0; i < 48; i++) {
      const tracer = new Mesh(tracerShape, tracerMaterial);
      tracer.visible = false;
      scene.add(tracer);
      this.tracers.push({ mesh: tracer, life: 0 });
    }
    this.nextTracer = 0;

    this.debris = [];
    this.debrisShape = new BoxGeometry(0.09, 0.09, 0.09);
    this.darkPart = new MeshLambertMaterial({ color: 0x2c3034, flatShading: true });

    this.overlay = new Mesh(
      new SphereGeometry(0.25, 16, 12),
      new MeshBasicMaterial({ color: 0x8a0e0e, side: BackSide, transparent: true, opacity: 0, depthTest: false, depthWrite: false }),
    );
    this.overlay.renderOrder = 999;
    this.overlay.visible = false;
    camera.add(this.overlay);

    this.hudCanvas = hudCanvas;
    this.hudTexture = new CanvasTexture(this.hudCanvas);
    this.hudTexture.colorSpace = SRGBColorSpace;
    this.hud = new Mesh(new PlaneGeometry(0.1, 0.05), new MeshBasicMaterial({ map: this.hudTexture }));
    this.hud.position.set(-0.031, 0.006, 0.01);
    this.hud.rotation.y = -Math.PI / 2;
    this.hud.visible = false;
    wrist.add(this.hud);
    const strap = new Mesh(new BoxGeometry(0.004, 0.056, 0.106), new MeshLambertMaterial({ color: 0x1b1d1f }));
    strap.position.set(-0.0285, 0.006, 0.01);
    strap.visible = false;
    wrist.add(strap);
    this.strap = strap;
    this.hudKey = '';

    const packShell = new MeshLambertMaterial({ color: 0x3fae55, flatShading: true });
    const packCross = new MeshLambertMaterial({ color: 0xf4f2ec, flatShading: true });
    this.packs = level.props.healthPacks.map((spot) => {
      const mesh = new Group();
      mesh.position.copy(spot);
      const body = new Mesh(new BoxGeometry(0.34, 0.2, 0.26), packShell);
      body.position.y = 0.1;
      mesh.add(body);
      for (const [w, d] of [[0.2, 0.06], [0.06, 0.2]]) {
        const bar = new Mesh(new BoxGeometry(w, 0.006, d), packCross);
        bar.position.y = 0.203;
        mesh.add(bar);
      }
      const handle = new Mesh(new BoxGeometry(0.12, 0.03, 0.02), packShell);
      handle.position.set(0, 0.215, 0.1);
      mesh.add(handle);
      mesh.visible = false;
      scene.add(mesh);
      return { mesh, timer: 0 };
    });
  }

  clearEvents() {
    this.events.died = false;
    this.events.respawn = null;
    this.events.hurt = false;
    this.events.revived = false;
    this.events.knock = null;
    this.events.finished = false;
  }

  get bossMode() {
    return this.active && this.mode === 'boss';
  }

  foes(a, b) {
    return a !== b && !(a.team && a.team === b.team);
  }

  nearestPack(position, range) {
    let best = null;
    let bestDistance = range;
    for (const pack of this.packs) {
      if (!pack.mesh.visible) continue;
      const distance = pack.mesh.position.distanceTo(position);
      if (distance < bestDistance) {
        best = pack;
        bestDistance = distance;
      }
    }
    return best;
  }

  nearestPad(position, range, direction = null) {
    let best = null;
    let bestDistance = range;
    for (const pad of this.pads) {
      const offset = pad.position.clone().sub(position).setY(0);
      const distance = offset.length();
      if (distance > bestDistance) continue;
      if (direction && distance > 0.5 && offset.divideScalar(distance).dot(direction) < 0.4) continue;
      best = pad;
      bestDistance = distance;
    }
    return best;
  }

  coverSpot(bot, threat) {
    const eye = threat.chest(new Vector3());
    let best = null;
    let bestDistance = 14;
    for (const collider of this.world.colliders) {
      const top = collider.top ?? collider.center.y + collider.half.y;
      const bottom = collider.bottom ?? collider.center.y - collider.half.y;
      if (top < 1.1 || bottom > 0.4) continue;
      const size = collider.radius ?? Math.max(collider.half.x, collider.half.z);
      if (size > 3) continue;
      const base = collider.center.clone().setY(0);
      if (base.distanceTo(bot.position) > bestDistance + size) continue;
      const away = base.clone().sub(threat.position).setY(0);
      if (away.lengthSq() < 1e-4) continue;
      const spot = base.addScaledVector(away.normalize(), size + 0.55);
      const distance = spot.distanceTo(bot.position);
      if (distance > bestDistance) continue;
      if (this.world.overlap(spot.clone().setY(0.4), 0.3, new Vector3()) > 0) continue;
      if (this.clearShot(eye, spot.clone().setY(0.9))) continue;
      best = spot;
      bestDistance = distance;
    }
    return best;
  }

  needsRevive(bot) {
    let best = null;
    let bestDistance = 30;
    for (const actor of [this.player, ...this.bots]) {
      if (!actor.downed || actor === bot) continue;
      if (actor.reviver && actor.reviver !== bot && actor.reviver.alive && actor.reviver.reviveTarget === actor) continue;
      if (this.boss.alive && this.boss.position.distanceTo(actor.position) < 3.5) continue;
      const distance = actor.position.distanceTo(bot.position);
      if (distance < bestDistance) {
        best = actor;
        bestDistance = distance;
      }
    }
    if (best) best.reviver = bot;
    return best;
  }

  reviveTick(helper, actor, dt) {
    if (!actor.downed) return;
    actor.reviveProgress += dt;
    if (actor.reviveProgress >= REVIVE_TIME) this.revivePartner(actor, helper);
  }

  revivePartner(actor, helper) {
    actor.downed = false;
    actor.alive = true;
    actor.reviveProgress = 0;
    actor.reviver = null;
    this.announce(helper === actor ? `${actor.name} IS BACK` : `${helper.name} > ${actor.name} UP`);
    this.sound.heal(actor.position.clone().setY(actor.position.y + 0.8));
    if (actor === this.player) {
      actor.health = actor.maxHealth / 2;
      actor.sinceHurt = 0;
      this.events.revived = true;
      return;
    }
    actor.standUp();
    actor.health = actor.maxHealth * 0.6;
  }

  refreshActors() {
    this.actors = [this.player, ...this.bots, this.boss, ...this.drones];
  }

  releaseDrones() {
    const boss = this.boss;
    for (let i = 0; i < DRONE_WAVE; i++) {
      const drone = this.dronePool.find((candidate) => !candidate.alive && !this.drones.includes(candidate) && !this.wrecks.includes(candidate)) || new Drone(this.scene);
      if (!this.dronePool.includes(drone)) this.dronePool.push(drone);
      const angle = (i / DRONE_WAVE) * Math.PI * 2 + Math.random();
      const out = new Vector3(Math.cos(angle), 0.4, Math.sin(angle));
      drone.spawn(boss.position.clone().add(new Vector3(0, 1.4, 0)).addScaledVector(out, 1.4), out.multiplyScalar(6));
      this.drones.push(drone);
    }
    this.refreshActors();
    this.sound.mechanism(0, 'pumpBack');
    this.announce('DRONES');
  }

  droneDown(drone, attacker) {
    if (attacker && attacker !== drone) attacker.kills += 1;
    this.effects?.pop(drone.chest(new Vector3()));
    this.sound.thud(drone.chest(new Vector3()), 0.6);
    drone.crash();
    this.drones.splice(this.drones.indexOf(drone), 1);
    this.wrecks.push(drone);
    this.refreshActors();
  }

  updateWrecks(dt) {
    for (const drone of [...this.wrecks]) {
      if (!drone.fall(dt, this)) continue;
      const center = drone.chest(new Vector3());
      this.effects?.explosion(center);
      this.sound.boom(center);
      this.scrap(center, [0x4a4f54, 0xb83224, 0x2c3034], 8, 0.1);
      drone.hide();
      this.wrecks.splice(this.wrecks.indexOf(drone), 1);
    }
  }

  updateDrones(dt) {
    const { boss } = this;
    if (boss.alive && boss.flying && boss.health < DRONE_PHASE && !this.drones.length) {
      this.droneTimer -= dt;
      if (this.droneTimer <= 0) {
        this.droneTimer = DRONE_WAVE_GAP;
        this.releaseDrones();
      }
    }
    for (const drone of [...this.drones]) drone.update(dt, this);
    this.updateWrecks(dt);
  }

  clearDrones() {
    for (const drone of [...this.drones, ...this.wrecks]) drone.hide();
    this.drones.length = 0;
    this.wrecks.length = 0;
    this.droneTimer = 0;
  }

  startBoss(head, start, allySpots, bossSpot, variant) {
    if (this.active) this.stop();
    this.clearDrones();
    this.mode = 'boss';
    this.active = true;
    this.result = null;
    this.player.follow(head);
    this.player.team = 'blue';
    this.player.maxHealth = TEAM_HEALTH;
    this.player.health = this.player.maxHealth;
    this.player.alive = true;
    this.player.downed = false;
    this.player.reviveProgress = 0;
    for (const bot of this.allBots) {
      bot.alive = false;
      bot.root.visible = false;
    }
    const team = TEAMS[variant];
    this.bots = this.allBots.slice(0, team.size);
    this.bots.forEach((bot, index) => {
      bot.team = 'blue';
      bot.maxHealth = TEAM_HEALTH;
      bot.arm(index < team.launchers ? 'launcher' : 'rifle');
      bot.setHeavy(true);
      bot.spawn(allySpots[index]);
      bot.yaw = Math.atan2(-(bossSpot.x - bot.position.x), -(bossSpot.z - bot.position.z));
    });
    this.boss.spawn(bossSpot, Math.atan2(-(start.x - bossSpot.x), -(start.z - bossSpot.z)), variant);
    this.refreshActors();
    for (const actor of this.actors) {
      actor.kills = 0;
      actor.deaths = 0;
    }
    this.hud.visible = true;
    this.strap.visible = true;
    for (const pack of this.packs) {
      pack.mesh.visible = true;
      pack.timer = 0;
    }
    this.announce('BOSS BATTLE');
    this.sound.chime(true);
  }

  finishBoss() {
    if (this.result) return;
    for (const drone of [...this.drones]) this.droneDown(drone, null);
    this.result = 'VICTORY';
    this.resultTimer = RESULT_TIME;
    this.announce(this.result);
    this.sound.chime(true);
  }

  stompAt(center, radius, boss) {
    this.effects?.explosion(center.clone().setY(center.y + 0.2));
    for (let i = 0; i < 18; i++) {
      const angle = (i / 18) * Math.PI * 2;
      const out = new Vector3(Math.cos(angle), 0.15, Math.sin(angle));
      this.effects?.smoke(center.clone().addScaledVector(out, 0.6).setY(0.15), out.multiplyScalar(4), 0.18, 0.8, 0xb9a88a);
    }
    this.sound.boom(center);
    this.onStomp?.(center, radius);
    for (const actor of this.actors) {
      if (!actor.alive || !this.foes(boss, actor)) continue;
      const offset = actor.position.clone().sub(center).setY(0);
      const distance = offset.length();
      if (distance > radius) continue;
      const falloff = 1 - distance / radius;
      const push = distance > 1e-3 ? offset.divideScalar(distance) : new Vector3(1, 0, 0);
      const knock = push.multiplyScalar(7 * falloff).setY(4.5 * falloff);
      if (actor === this.player) {
        this.knock(knock);
        this.damage(actor, 40 * falloff + 5, boss, null);
      } else {
        actor.velocity.add(knock);
        actor.leaping = true;
        actor.grounded = false;
        this.damage(actor, 55 * falloff + 5, boss, null, 'legs');
      }
    }
  }

  hitFx(actor, point) {
    if (this.time - actor.fxTime < HIT_FX_GAP) return;
    actor.fxTime = this.time;
    const spot = point ? point.clone() : actor.chest(new Vector3());
    if (!point) {
      const spread = actor.isBoss ? 1.2 : 0.25;
      spot.add(new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(spread));
    }
    this.effects?.pop(spot);
  }

  smash(spheres, push) {
    if (!this.destruction) return;
    this.destruction.smash(spheres, push);
    for (const sphere of spheres) this.onSmash?.(sphere.center, sphere.radius + 0.4);
  }

  breakable(collider) {
    return Boolean(collider && this.destruction?.isBreakable(collider));
  }

  knock(push) {
    if (this.events.knock) this.events.knock.add(push);
    else this.events.knock = push.clone();
  }

  scrap(center, colors, count, size) {
    const shape = new BoxGeometry(size, size, size);
    const materials = colors.map((color) => new MeshLambertMaterial({ color, flatShading: true }));
    for (let i = 0; i < count; i++) {
      const mesh = new Mesh(shape, materials[i % materials.length]);
      mesh.position.copy(center).add(new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(1.4));
      this.scene.add(mesh);
      this.debris.push({
        mesh,
        velocity: new Vector3(Math.random() * 8 - 4, Math.random() * 6 + 2, Math.random() * 8 - 4),
        spin: new Vector3(Math.random() * 10, Math.random() * 10, Math.random() * 10),
        life: 5,
        radius: size / 2,
        hit: makeHit(),
      });
    }
  }

  updatePacks(dt, hands) {
    for (const pack of this.packs) {
      if (!pack.mesh.visible) {
        pack.timer -= dt;
        if (pack.timer <= 0) pack.mesh.visible = true;
        continue;
      }
      pack.mesh.rotation.y += dt * 0.8;
      const center = pack.mesh.position.clone().add(new Vector3(0, 0.12, 0));
      let taker = null;
      const { player } = this;
      if (player.alive && player.health < player.maxHealth) {
        const near = Math.hypot(player.position.x - center.x, player.position.z - center.z) < 0.55 && player.position.y < center.y + 1.2;
        if (near || hands.some((hand) => hand && hand.distanceTo(center) < 0.25)) taker = player;
      }
      for (const bot of this.bots) {
        if (taker || !bot.alive || bot.health >= bot.maxHealth) continue;
        if (bot.position.distanceTo(pack.mesh.position) < 0.5) taker = bot;
      }
      if (!taker) continue;
      const heal = this.bossMode ? taker.maxHealth : PACK_HEAL;
      taker.health = Math.min(taker.maxHealth, taker.health + heal);
      pack.mesh.visible = false;
      pack.timer = PACK_RESPAWN;
      this.sound.heal(center);
      if (taker === player) this.announce(this.bossMode ? 'FULL HP' : `+${PACK_HEAL} HP`);
    }
  }

  revive(bot) {
    for (const part of Object.values(bot.parts)) this.clean?.(part.group);
    bot.spawn(this.farSpot());
  }

  get botDamage() {
    return this.skill.damage;
  }

  configure({ bots, difficulty }) {
    this.skill = DIFFICULTY[difficulty];
    this.botCount = bots;
    if (this.bossMode || this.mode === 'sandbox' || bots === this.bots.length) return;
    for (const bot of this.allBots.slice(bots)) {
      bot.alive = false;
      bot.root.visible = false;
    }
    const joining = this.allBots.slice(this.bots.length, bots);
    this.bots = this.allBots.slice(0, bots);
    this.actors = [this.player, ...this.bots];
    if (this.active) for (const bot of joining) this.revive(bot);
  }

  toggle(head) {
    if (this.active) this.stop();
    else this.start(head);
  }

  start(head) {
    this.mode = 'deathmatch';
    this.active = true;
    this.player.follow(head);
    for (const actor of this.actors) {
      actor.kills = 0;
      actor.deaths = 0;
    }
    this.player.health = this.player.maxHealth;
    this.player.alive = true;
    for (const bot of this.bots) this.revive(bot);
    this.hud.visible = true;
    this.strap.visible = true;
    for (const pack of this.packs) {
      pack.mesh.visible = true;
      pack.timer = 0;
    }
    this.announce('DEATHMATCH');
    this.sound.chime(true);
  }

  startSandbox(spots) {
    this.mode = 'sandbox';
    this.active = true;
    this.spawnsBefore = this.spawns;
    this.spawns = spots;
    this.player.team = SANDBOX_TEAM;
    this.player.health = this.player.maxHealth;
    this.player.alive = true;
    for (const bot of this.allBots) {
      bot.alive = false;
      bot.root.visible = false;
      bot.respawnTimer = 0;
    }
    this.bots = [];
    this.actors = [this.player];
    this.hud.visible = true;
    this.strap.visible = true;
    this.announce('SANDBOX');
  }

  addSandboxBot(spot, team, yaw) {
    const bot = this.allBots.find((candidate) => !this.bots.includes(candidate)) ?? this.bots.find((candidate) => !candidate.alive && candidate.respawnTimer <= 0);
    if (!bot) return null;
    if (!this.bots.includes(bot)) {
      this.bots.push(bot);
      this.actors.push(bot);
    }
    for (const part of Object.values(bot.parts)) this.clean?.(part.group);
    bot.spawn(spot);
    bot.yaw = yaw;
    bot.team = team;
    bot.kills = 0;
    bot.deaths = 0;
    return bot;
  }

  clearSandboxBots() {
    for (const bot of this.bots) {
      if (bot.alive) bot.letGoOfRocket();
      bot.alive = false;
      bot.root.visible = false;
      bot.respawnTimer = 0;
      bot.team = null;
    }
    this.carried = [null, null];
    for (const chunk of this.debris) this.scene.remove(chunk.mesh);
    this.debris.length = 0;
  }

  maul(bot, monster) {
    bot.alive = false;
    bot.health = 0;
    bot.deaths += 1;
    bot.respawnTimer = RESPAWN_DELAY;
    monster.kills += 1;
    bot.letGoOfRocket();
    if (bot.carriedBy >= 0) this.carried[bot.carriedBy] = null;
    bot.carriedBy = -1;
    this.announce(`${monster.name} > ${bot.name}`);
  }

  stop() {
    this.active = false;
    this.carried = [null, null];
    if (this.mode === 'sandbox') {
      this.mode = 'deathmatch';
      this.spawns = this.spawnsBefore;
      this.player.team = null;
      for (const bot of this.allBots) bot.team = null;
      this.bots = this.allBots.slice(0, this.botCount);
      this.actors = [this.player, ...this.bots];
    }
    if (this.mode === 'boss') {
      this.boss.hide();
      this.clearDrones();
      for (const bot of this.allBots) {
        bot.team = null;
        bot.maxHealth = 100;
        bot.arm('pistol');
        bot.setHeavy(false);
        bot.standUp();
        bot.downed = false;
      }
      this.player.team = null;
      this.player.maxHealth = 100;
      this.player.downed = false;
      this.mode = 'deathmatch';
      this.result = null;
      this.bots = this.allBots.slice(0, this.botCount);
      this.actors = [this.player, ...this.bots];
    }
    for (const bot of this.allBots) if (bot.alive) bot.letGoOfRocket();
    for (const bot of this.allBots) {
      bot.alive = false;
      bot.root.visible = false;
    }
    for (const chunk of this.debris) this.scene.remove(chunk.mesh);
    this.debris.length = 0;
    this.player.alive = true;
    this.player.health = this.player.maxHealth;
    this.overlay.visible = false;
    this.hud.visible = false;
    this.strap.visible = false;
    for (const pack of this.packs) pack.mesh.visible = false;
    this.sound.chime(false);
  }

  randomSpot() {
    return this.spawns[Math.floor(Math.random() * this.spawns.length)].clone();
  }

  farSpot() {
    let best = this.spawns[0];
    let bestScore = -1;
    for (const spot of this.spawns) {
      let nearest = Infinity;
      for (const actor of this.actors) {
        if (!actor.alive) continue;
        nearest = Math.min(nearest, Math.hypot(actor.position.x - spot.x, actor.position.z - spot.z));
      }
      const score = nearest + Math.random() * 6;
      if (score > bestScore) {
        bestScore = score;
        best = spot;
      }
    }
    return best.clone();
  }

  clearShot(from, to) {
    const direction = to.clone().sub(from);
    const distance = direction.length();
    const hit = this.world.raycast(from, direction.divideScalar(distance), distance, this.ray);
    return !hit.hit;
  }

  pickTarget(bot) {
    const eye = bot.point(1.0, new Vector3());
    let best = null;
    let bestScore = Infinity;
    let bestVisible = false;
    for (const actor of this.actors) {
      if (!actor.alive || !this.foes(bot, actor)) continue;
      const distance = actor.position.distanceTo(bot.position);
      if (distance > 40) continue;
      const visible = this.clearShot(eye, actor.chest(new Vector3()));
      const score = distance * (visible ? 1 : 2.5) * (actor === bot.target ? 0.8 : 1);
      if (score < bestScore) {
        best = actor;
        bestScore = score;
        bestVisible = visible;
      }
    }
    return { actor: best, visible: bestVisible };
  }

  shoot(origin, direction, shooter, damage, range = 80) {
    const wall = this.world.raycast(origin, direction, range, this.ray);
    let limit = wall.hit ? wall.fraction : range;
    let struck = null;
    for (const actor of this.actors) {
      if (!actor.alive || !this.foes(shooter, actor)) continue;
      const t = actor.rayHit(origin, direction, limit);
      if (t !== null) {
        limit = t;
        struck = actor;
      }
    }
    const end = origin.clone().addScaledVector(direction, limit);
    if (shooter !== this.player) {
      this.tracer(origin, end);
      if (this.time - this.lastShotSound >= SHOT_SOUND_GAP) {
        this.sound.shotAt(origin);
        this.lastShotSound = this.time;
      }
      if (!struck && wall.hit) {
        this.armory.strike(wall, true);
        this.onWall?.(wall, damage);
      }
    }
    if (struck) {
      this.damage(struck, damage, shooter, end, struck === this.player ? null : struck.struckPart);
      if (struck.isBoss && shooter === this.player) this.sound.clink(end, 0.6);
      return end;
    }
    return null;
  }

  probe(origin, direction, limit) {
    let nearest = null;
    for (const actor of this.actors) {
      if (!actor.alive || !this.foes(this.player, actor)) continue;
      const t = actor.rayHit(origin, direction, nearest ?? limit);
      if (t !== null) nearest = t;
    }
    return nearest;
  }

  tracer(from, to) {
    const slot = this.tracers[this.nextTracer];
    this.nextTracer = (this.nextTracer + 1) % this.tracers.length;
    const direction = to.clone().sub(from);
    const length = direction.length();
    slot.mesh.position.copy(from);
    slot.mesh.scale.set(1, length, 1);
    slot.mesh.quaternion.setFromUnitVectors(UP, direction.divideScalar(length));
    slot.mesh.visible = true;
    slot.life = 0.06;
  }

  damage(actor, amount, attacker, point, part = 'torso') {
    if (!actor.alive || this.result) return;
    if (actor === this.player && this.godMode) return;
    if (actor.isMonster) {
      this.hitFx(actor, point);
      this.onMonsterHurt?.(actor, amount, attacker);
      return;
    }
    if (actor !== this.player) this.hitFx(actor, point);
    if (actor.isDrone) {
      if (actor.hurt(attacker && attacker !== this.player ? amount * 0.5 : amount, part)) this.droneDown(actor, attacker);
      return;
    }
    if (actor.isBoss) {
      if (actor.hurt(attacker && attacker !== this.player ? amount * 0.5 : amount, part)) {
        if (attacker) attacker.kills += 1;
        this.finishBoss();
      }
      return;
    }
    if (actor === this.player) {
      actor.health -= amount;
      actor.sinceHurt = 0;
      this.hurtFlash = 0.35;
      this.sound.hurt();
      this.events.hurt = true;
      if (actor.health <= 0) this.kill(actor, attacker);
      return;
    }
    actor.flash = 0.08;
    actor.sinceHurt = 0;
    if (attacker === this.player && point) this.sound.clink(point, 0.8);
    const outcome = actor.hurt(part || 'torso', amount);
    if (outcome) this.dismember(actor, outcome, point);
    if (outcome === 'pop') {
      this.kill(actor, attacker, 'POPPED');
      return;
    }
    if (actor.health <= 0) this.kill(actor, attacker);
  }

  dismember(bot, outcome, point) {
    const part = { pop: 'head', disarm: 'armR', arm: 'armL', leg: 'legs' }[outcome];
    const where = bot.parts[part].world.clone();
    const away = point ? where.clone().sub(point).setY(0) : new Vector3();
    if (away.lengthSq() > 1e-6) away.normalize();
    this.effects?.spark(where, 14, 4);
    if (outcome === 'pop') {
      this.sound.pop(where);
      this.scatter(bot.groups.head, where, away.multiplyScalar(1.5).add(new Vector3(0, 4.5, 0)));
      return;
    }
    this.sound.thud(where, 0.7);
    if (outcome === 'leg') {
      this.scatter(bot.legs[0].knee, where.clone().setY(bot.position.y + 0.15), away.multiplyScalar(1.5).add(new Vector3(0, 1.5, 0)));
      return;
    }
    if (outcome === 'disarm') bot.gun.group.visible = false;
    this.scatter(bot.groups[part], where, away.multiplyScalar(2).add(new Vector3(0, 2, 0)));
  }

  scatter(object, at, velocity) {
    object.updateMatrixWorld(true);
    const copy = object.clone();
    copy.visible = true;
    const turn = object.getWorldQuaternion(new Quaternion());
    const origin = object.getWorldPosition(new Vector3());
    copy.position.copy(at);
    copy.quaternion.copy(turn);
    for (const child of copy.children) child.position.add(origin.clone().sub(at).applyQuaternion(turn.clone().invert()));
    this.scene.add(copy);
    this.debris.push({
      mesh: copy,
      velocity: velocity.clone(),
      spin: new Vector3(Math.random() * 8 - 4, Math.random() * 8 - 4, Math.random() * 8 - 4),
      life: RESPAWN_DELAY + 1,
      radius: 0.07,
      hit: makeHit(),
    });
  }

  reachable(bot, point, reach) {
    if (!bot.alive || bot.carriedBy >= 0 || point.distanceTo(bot.position) > 2) return null;
    bot.locate();
    return bot.nearestPart(point, reach);
  }

  punch(point, velocity, side, multiplier = 1, reach = 0.05) {
    if (!this.active || !this.player.alive) return 0;
    if (this.bossMode) return this.punchBoss(point, velocity, side, multiplier);
    for (const bot of this.bots) {
      const part = this.reachable(bot, point, reach);
      if (!part) continue;
      const speed = velocity.clone().sub(bot.velocity).length();
      const last = this.punched[side].get(bot) ?? -1;
      if (speed < 2 || this.time - last < 0.35) continue;
      this.punched[side].set(bot, this.time);
      const amount = Math.min(25, (speed - 1) * 10) * multiplier;
      const push = velocity.clone().setY(0);
      if (push.lengthSq() > 1e-6) bot.velocity.addScaledVector(push.normalize(), Math.min(3, speed * 0.35));
      this.sound.punch(point, Math.min(1, speed / 5));
      this.effects?.spark(point, 4, 2);
      this.damage(bot, amount, this.player, null, part.name);
      return Math.min(1, speed / 5);
    }
    for (const actor of this.actors) {
      if (!actor.isMonster || !actor.alive) continue;
      const base = actor.position;
      if (Math.hypot(point.x - base.x, point.z - base.z) > MONSTER_REACH || point.y < base.y || point.y > base.y + actor.spec.height) continue;
      const speed = velocity.length();
      const last = this.punched[side].get(actor) ?? -1;
      if (speed < 2 || this.time - last < 0.35) continue;
      this.punched[side].set(actor, this.time);
      this.sound.punch(point, Math.min(1, speed / 5));
      this.effects?.spark(point, 4, 2);
      this.damage(actor, Math.min(25, (speed - 1) * 10) * multiplier, this.player, point, 'torso');
      return Math.min(1, speed / 5);
    }
    return 0;
  }

  punchBoss(point, velocity, side, multiplier) {
    const { boss } = this;
    if (!boss.alive || point.distanceTo(boss.position) > 4 || !boss.touching(point, 0.05)) return 0;
    const speed = velocity.length();
    const last = this.punched[side].get(boss) ?? -1;
    if (speed < 2 || this.time - last < 0.35) return 0;
    this.punched[side].set(boss, this.time);
    this.sound.punch(point, Math.min(1, speed / 5));
    this.effects?.spark(point, 4, 2);
    this.damage(boss, Math.min(25, (speed - 1) * 10) * multiplier, this.player, point, 'torso');
    return Math.min(1, speed / 5);
  }

  punchedBy(bot, target) {
    const point = target.chest(new Vector3());
    this.sound.punch(point, 0.7);
    this.damage(target, 10, bot, null, 'torso');
  }

  slam(bot, speed, part) {
    const amount = (speed - 4) * 9;
    this.sound.thud(bot.chest(new Vector3()), Math.min(1, speed / 10));
    this.effects?.spark(bot.chest(new Vector3()), 6, 3);
    this.damage(bot, amount, bot.thrower, null, part);
  }

  explode(center, radius, owner, strength = 1) {
    if (!this.active) return;
    const source = owner || this.player;
    for (const actor of this.actors) {
      if (!actor.alive) continue;
      if (actor !== source && !this.foes(source, actor)) continue;
      if (actor.isBoss && source === actor) continue;
      const distance = actor.isBoss ? Math.max(0, actor.chest(new Vector3()).distanceTo(center) - 1) : actor.chest(new Vector3()).distanceTo(center);
      if (distance > radius) continue;
      const falloff = 1 - distance / radius;
      if (actor.isBoss) {
        this.damage(actor, 95 * falloff * strength, source, center, 'torso');
        continue;
      }
      if (actor !== this.player) {
        const push = actor.position.clone().sub(center).setY(0);
        if (push.lengthSq() > 1e-6) push.normalize();
        actor.velocity.addScaledVector(push, 6 * falloff * strength);
        actor.velocity.y += 4 * falloff * strength;
        actor.leaping = true;
        actor.grounded = false;
      } else if (strength >= HEAVY) {
        const push = actor.position.clone().sub(center).setY(0);
        if (push.lengthSq() > 1e-6) push.normalize();
        this.knock(push.multiplyScalar(15 * falloff).setY(8 * falloff));
      }
      const scale = source.isBoss ? (actor === this.player ? 0.6 : 0.45) : 1;
      this.damage(actor, (actor === this.player ? 60 : 95) * falloff * scale * strength, source, null, 'torso');
    }
  }

  hitByToy(item, speed) {
    if (!this.active) return false;
    const point = item.mesh.position;
    if (this.bossMode) {
      if (!this.boss.alive || !this.boss.touching(point, 0.08)) return false;
      const amount = item.behavior?.damage ?? Math.min(40, speed * item.body.mass * 3);
      this.sound.punch(point, Math.min(1, amount / 30));
      this.damage(this.boss, amount, this.player, point, 'torso');
      return this.boss.root;
    }
    for (const bot of this.bots) {
      const part = this.reachable(bot, point, 0.08);
      if (!part) continue;
      const amount = item.behavior?.damage ?? Math.min(40, speed * item.body.mass * 3);
      this.sound.punch(point, Math.min(1, amount / 30));
      const group = part.group;
      this.damage(bot, amount, this.player, null, part.name);
      return group;
    }
    return false;
  }

  pierce(origin, direction, limit, damage, owner = null) {
    if (!this.active) return null;
    const source = owner || this.player;
    let found = null;
    let hit = null;
    if (this.boss.alive && this.foes(source, this.boss)) {
      const t = this.boss.rayHit(origin, direction, limit);
      if (t !== null) {
        found = { distance: t, parent: this.boss.root };
        hit = { bot: this.boss, part: this.boss.struckPart };
      }
    }
    for (const drone of this.drones) {
      if (!drone.alive || !this.foes(source, drone)) continue;
      const t = drone.rayHit(origin, direction, found ? found.distance : limit);
      if (t !== null) {
        found = { distance: t, parent: drone.root };
        hit = { bot: drone, part: drone.struckPart };
      }
    }
    for (const bot of this.bots) {
      if (!bot.alive || !this.foes(source, bot)) continue;
      const t = bot.rayHit(origin, direction, found ? found.distance : limit);
      if (t !== null) {
        found = { distance: t, parent: bot.parts[bot.struckPart].group };
        hit = { bot, part: bot.struckPart };
      }
    }
    for (const actor of this.actors) {
      if (!actor.isMonster || !actor.alive || !this.foes(source, actor)) continue;
      const t = actor.rayHit(origin, direction, found ? found.distance : limit);
      if (t !== null) {
        found = { distance: t, parent: actor.body.root };
        hit = { bot: actor, part: 'torso' };
      }
    }
    if (hit && damage > 0) this.damage(hit.bot, damage, source, origin.clone().addScaledVector(direction, found.distance), hit.part);
    return found;
  }

  paintProbe(origin, direction, limit) {
    if (!this.active) return null;
    let found = null;
    if (this.boss.alive) {
      const t = this.boss.rayHit(origin, direction, limit);
      if (t !== null) found = { distance: t, parent: this.boss.root };
    }
    for (const bot of this.bots) {
      if (!bot.alive) continue;
      const t = bot.rayHit(origin, direction, found ? found.distance : limit);
      if (t !== null) found = { distance: t, parent: bot.parts[bot.struckPart].group };
    }
    return found;
  }

  grabBot(side, point) {
    if (!this.active || !this.player.alive) return false;
    for (const bot of this.bots) {
      if (!bot.alive || bot.carriedBy >= 0 || !this.foes(this.player, bot)) continue;
      if (bot.grabPoint(new Vector3()).distanceTo(point) > 0.35) continue;
      bot.carriedBy = side;
      bot.route = null;
      bot.leaping = true;
      this.carried[side] = bot;
      return true;
    }
    return false;
  }

  carry(side, point, velocity) {
    const bot = this.carried[side];
    if (!bot) return false;
    if (!bot.alive) {
      this.carried[side] = null;
      return false;
    }
    bot.position.copy(point).y -= 0.78;
    bot.velocity.copy(velocity);
    return true;
  }

  dropBot(side, velocity) {
    const bot = this.carried[side];
    if (!bot) return;
    this.carried[side] = null;
    bot.carriedBy = -1;
    bot.velocity.copy(velocity).multiplyScalar(1.2);
    bot.thrower = this.player;
    bot.leaping = true;
    bot.grounded = false;
  }

  kill(actor, attacker, how) {
    if (!actor.alive) return;
    if (this.bossMode) {
      this.downPartner(actor, attacker);
      return;
    }
    actor.alive = false;
    actor.health = 0;
    actor.deaths += 1;
    actor.respawnTimer = RESPAWN_DELAY;
    if (attacker && attacker !== actor) attacker.kills += 1;
    const verb = how ? ` ${how} ` : ' > ';
    this.announce(attacker ? `${attacker.name}${verb}${actor.name}` : `${actor.name} FELL`);
    if (attacker === this.player) this.sound.chime(true);
    if (actor === this.player) {
      this.events.died = true;
      return;
    }
    actor.letGoOfRocket();
    if (actor.carriedBy >= 0) this.carried[actor.carriedBy] = null;
    actor.carriedBy = -1;
    actor.root.visible = false;
    this.sound.thud(actor.chest(new Vector3()), 1);
    this.burst(actor);
  }

  downPartner(actor, attacker) {
    actor.alive = false;
    actor.downed = true;
    actor.health = 0;
    actor.deaths += 1;
    actor.reviveProgress = 0;
    actor.reviver = null;
    actor.downTimer = AUTO_REVIVE;
    if (attacker && attacker !== actor) attacker.kills += 1;
    this.announce(`${actor.name} IS DOWN`);
    if (actor === this.player) {
      this.events.died = true;
    } else {
      actor.letGoOfRocket();
      if (actor.carriedBy >= 0) this.carried[actor.carriedBy] = null;
      actor.carriedBy = -1;
      actor.lieDown(this.world);
      this.sound.thud(actor.chest(new Vector3()), 1);
    }
  }

  burst(bot) {
    const material = new MeshLambertMaterial({ color: bot.color, flatShading: true });
    const center = bot.chest(new Vector3());
    for (let i = 0; i < 9; i++) {
      const mesh = new Mesh(this.debrisShape, i % 3 ? material : this.darkPart);
      mesh.position.copy(center).add(new Vector3(Math.random() - 0.5, Math.random() * 0.8 - 0.4, Math.random() - 0.5).multiplyScalar(0.5));
      this.scene.add(mesh);
      this.debris.push({
        mesh,
        velocity: new Vector3(Math.random() * 4 - 2, Math.random() * 3 + 1, Math.random() * 4 - 2),
        spin: new Vector3(Math.random() * 10, Math.random() * 10, Math.random() * 10),
        life: RESPAWN_DELAY,
        hit: makeHit(),
      });
    }
  }

  announce(text) {
    this.feed = text;
    this.feedTimer = 3;
  }

  update(dt, head, hands = []) {
    if (!this.active) return this.events;
    this.time += dt;
    const { player } = this;
    if (this.bossMode) {
      this.updateBoss(dt, head, hands);
      return this.events;
    }

    if (player.alive) {
      player.follow(head);
      player.sinceHurt += dt;
      if (player.sinceHurt > 4) player.health = Math.min(player.maxHealth, player.health + 15 * dt);
    } else {
      player.respawnTimer -= dt;
      if (player.respawnTimer <= 0) {
        player.alive = true;
        player.health = player.maxHealth;
        this.events.respawn = this.farSpot();
      }
    }

    for (const bot of this.bots) {
      if (bot.alive) {
        bot.update(dt, this);
      } else {
        bot.respawnTimer -= dt;
        if (bot.respawnTimer <= 0 && this.mode !== 'sandbox') this.revive(bot);
      }
    }

    this.updatePacks(dt, hands);
    this.stepDebris(dt);
    for (const slot of this.tracers) {
      slot.life -= dt;
      slot.mesh.visible = slot.life > 0;
    }
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    this.feedTimer -= dt;
    const material = this.overlay.material;
    if (!player.alive) {
      material.color.set(0x3a0505);
      material.opacity = Math.min(0.88, 0.5 + (RESPAWN_DELAY - player.respawnTimer) * 0.4);
    } else {
      material.color.set(0x8a0e0e);
      material.opacity = this.hurtFlash * 1.2 + (player.health < player.maxHealth * 0.35 ? 0.12 : 0);
    }
    this.overlay.visible = material.opacity > 0.01;
    this.drawHud();
    return this.events;
  }

  updateBoss(dt, head, hands) {
    const { player } = this;
    if (player.alive) {
      player.follow(head);
      player.sinceHurt += dt;
      if (player.sinceHurt > 4) player.health = Math.min(player.maxHealth, player.health + 15 * dt);
    }
    const partners = [player, ...this.bots];
    const before = new Map(partners.map((actor) => [actor, actor.reviveProgress]));
    for (const bot of this.bots) {
      if (!bot.alive) continue;
      bot.update(dt, this);
      bot.sinceHurt += dt;
      if (bot.sinceHurt > 4) bot.health = Math.min(bot.maxHealth, bot.health + 10 * dt);
    }
    this.revivingBot = null;
    if (player.alive && !this.result) {
      for (const bot of this.bots) {
        if (!bot.downed) continue;
        if (Math.hypot(player.position.x - bot.position.x, player.position.z - bot.position.z) > REVIVE_REACH) continue;
        this.reviveTick(player, bot, dt);
        this.revivingBot = bot;
        break;
      }
    }
    for (const actor of partners) {
      if (!actor.downed) continue;
      if (actor.reviveProgress === before.get(actor)) actor.reviveProgress = Math.max(0, actor.reviveProgress - dt * 0.5);
      if (this.result) continue;
      actor.downTimer -= dt;
      if (actor.downTimer <= 0) this.revivePartner(actor, actor);
    }
    for (const bot of this.bots) bot.showDowned(dt);
    this.boss.update(dt, this);
    this.updateDrones(dt);
    if (this.result) {
      this.resultTimer -= dt;
      if (this.resultTimer <= 0) this.events.finished = true;
    }
    this.updatePacks(dt, hands);
    this.stepDebris(dt);
    for (const slot of this.tracers) {
      slot.life -= dt;
      slot.mesh.visible = slot.life > 0;
    }
    this.hurtFlash = Math.max(0, this.hurtFlash - dt);
    this.feedTimer -= dt;
    const material = this.overlay.material;
    if (!player.alive) {
      material.color.set(0x3a0505);
      material.opacity = 0.7 - Math.min(0.4, player.reviveProgress * 0.13);
    } else {
      material.color.set(0x8a0e0e);
      material.opacity = this.hurtFlash * 1.2 + (player.health < player.maxHealth * 0.35 ? 0.12 : 0);
    }
    this.overlay.visible = material.opacity > 0.01;
    this.drawHud();
  }

  stepDebris(dt) {
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const chunk = this.debris[i];
      chunk.life -= dt;
      if (chunk.life <= 0) {
        this.scene.remove(chunk.mesh);
        this.debris.splice(i, 1);
        continue;
      }
      chunk.velocity.y -= GRAVITY * dt;
      const step = chunk.velocity.clone().multiplyScalar(dt);
      const cast = this.world.sweep(chunk.mesh.position, step, chunk.radius ?? 0.045, chunk.hit);
      chunk.mesh.position.copy(cast.position);
      if (cast.hit) {
        chunk.velocity.addScaledVector(cast.normal, -1.4 * chunk.velocity.dot(cast.normal)).multiplyScalar(0.5);
        chunk.spin.multiplyScalar(0.5);
      }
      chunk.mesh.quaternion.multiply(new Quaternion().setFromAxisAngle(chunk.spin.clone().normalize(), chunk.spin.length() * dt));
    }
  }

  standings() {
    return [...this.actors].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths);
  }

  drawHud() {
    const { player } = this;
    const rank = this.standings().indexOf(player) + 1;
    let feed = this.feedTimer > 0 ? this.feed : '';
    if (this.bossMode && this.result) feed = this.result;
    else if (this.bossMode && this.revivingBot) feed = `REVIVE ${Math.floor((this.revivingBot.reviveProgress / REVIVE_TIME) * 100)}%`;
    else if (this.bossMode && player.downed) feed = player.reviveProgress > 0 ? `HELP ${Math.floor((player.reviveProgress / REVIVE_TIME) * 100)}%` : `UP IN ${Math.ceil(player.downTimer)}`;
    const line = this.bossMode ? `BOSS ${Math.ceil(Math.max(0, this.boss.health))}` : `K ${player.kills}  D ${player.deaths}  #${rank}`;
    const key = `${Math.ceil(player.health)}|${line}|${feed}|${player.alive}`;
    if (key === this.hudKey) return;
    this.hudKey = key;
    const context = this.hudCanvas.getContext('2d');
    context.fillStyle = '#0d140e';
    context.fillRect(0, 0, 256, 128);
    context.textBaseline = 'top';
    context.font = `bold 26px ${FONT}`;
    context.fillStyle = '#cfe8c4';
    context.fillText(player.alive ? 'HP' : (player.downed ? 'DOWN' : 'DEAD'), 10, 10);
    const health = Math.max(0, player.health) / player.maxHealth;
    context.fillStyle = '#26332a';
    context.fillRect(76, 12, 168, 24);
    context.fillStyle = health > 0.35 ? '#6ee068' : '#ff5a4a';
    context.fillRect(76, 12, 168 * health, 24);
    context.fillStyle = '#cfe8c4';
    context.fillText(line, 10, 50);
    context.font = `bold 22px ${FONT}`;
    context.fillStyle = '#f2c230';
    context.fillText(feed, 10, 92);
    this.hudTexture.needsUpdate = true;
  }
}
