import {
  Mesh, BoxGeometry, SphereGeometry, PlaneGeometry, CylinderGeometry, MeshBasicMaterial, MeshLambertMaterial,
  CanvasTexture, BackSide, SRGBColorSpace, Vector3, Quaternion,
} from 'three';
import { makeHit } from './physics.js';
import { Bot } from './bots.js';

const GRAVITY = 9.8;
const RESPAWN_DELAY = 3;
const BOTS = [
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
    this.health = 100;
    this.alive = true;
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
  constructor({ scene, world, sound, level, armory, camera, wrist }) {
    this.scene = scene;
    this.world = world;
    this.sound = sound;
    this.armory = armory;
    this.parkour = level.parkour;
    this.spawns = level.spawns.filter((spot) => world.overlap(spot.clone().add(new Vector3(0, 0.35, 0)), 0.32, new Vector3()) <= 0);
    this.allBots = BOTS.map(({ name, color }) => new Bot(scene, name, color));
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
    this.events = { died: false, respawn: null, hurt: false };

    this.tracers = [];
    const tracerShape = new CylinderGeometry(0.004, 0.004, 1, 4);
    tracerShape.translate(0, 0.5, 0);
    const tracerMaterial = new MeshBasicMaterial({ color: 0xffe2a0, transparent: true, opacity: 0.8, depthWrite: false });
    for (let i = 0; i < 16; i++) {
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

    this.hudCanvas = document.createElement('canvas');
    this.hudCanvas.width = 256;
    this.hudCanvas.height = 128;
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
  }

  get botDamage() {
    return this.skill.damage;
  }

  configure({ bots, difficulty }) {
    this.skill = DIFFICULTY[difficulty];
    if (bots === this.bots.length) return;
    for (const bot of this.allBots.slice(bots)) {
      bot.alive = false;
      bot.root.visible = false;
    }
    const joining = this.allBots.slice(this.bots.length, bots);
    this.bots = this.allBots.slice(0, bots);
    this.actors = [this.player, ...this.bots];
    if (this.active) for (const bot of joining) bot.spawn(this.farSpot());
  }

  toggle(head) {
    if (this.active) this.stop();
    else this.start(head);
  }

  start(head) {
    this.active = true;
    this.player.follow(head);
    for (const actor of this.actors) {
      actor.kills = 0;
      actor.deaths = 0;
    }
    this.player.health = 100;
    this.player.alive = true;
    for (const bot of this.bots) bot.spawn(this.farSpot());
    this.hud.visible = true;
    this.strap.visible = true;
    this.announce('DEATHMATCH');
    this.sound.chime(true);
  }

  stop() {
    this.active = false;
    for (const bot of this.allBots) {
      bot.alive = false;
      bot.root.visible = false;
    }
    for (const chunk of this.debris) this.scene.remove(chunk.mesh);
    this.debris.length = 0;
    this.player.alive = true;
    this.player.health = 100;
    this.overlay.visible = false;
    this.hud.visible = false;
    this.strap.visible = false;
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
      if (actor === bot || !actor.alive) continue;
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
      if (actor === shooter || !actor.alive) continue;
      const t = actor.rayHit(origin, direction, limit);
      if (t !== null) {
        limit = t;
        struck = actor;
      }
    }
    const end = origin.clone().addScaledVector(direction, limit);
    if (shooter !== this.player) {
      this.tracer(origin, end);
      this.sound.shotAt(origin);
      if (!struck && wall.hit) this.armory.strike(wall, true);
    }
    if (struck) {
      this.damage(struck, damage, shooter, end);
      return end;
    }
    return null;
  }

  probe(origin, direction, limit) {
    let nearest = null;
    for (const actor of this.actors) {
      if (actor === this.player || !actor.alive) continue;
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

  damage(actor, amount, attacker, point) {
    if (!actor.alive) return;
    actor.health -= amount;
    if (actor === this.player) {
      actor.sinceHurt = 0;
      this.hurtFlash = 0.35;
      this.sound.hurt();
      this.events.hurt = true;
    } else {
      actor.flash = 0.08;
      if (attacker === this.player) this.sound.clink(point, 0.8);
    }
    if (actor.health <= 0) this.kill(actor, attacker);
  }

  kill(actor, attacker) {
    if (!actor.alive) return;
    actor.alive = false;
    actor.health = 0;
    actor.deaths += 1;
    actor.respawnTimer = RESPAWN_DELAY;
    if (attacker && attacker !== actor) attacker.kills += 1;
    this.announce(attacker ? `${attacker.name} > ${actor.name}` : `${actor.name} FELL`);
    if (attacker === this.player) this.sound.chime(true);
    if (actor === this.player) {
      this.events.died = true;
      return;
    }
    actor.root.visible = false;
    this.sound.thud(actor.chest(new Vector3()), 1);
    this.burst(actor);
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

  update(dt, head) {
    this.events.died = false;
    this.events.respawn = null;
    this.events.hurt = false;
    if (!this.active) return this.events;
    const { player } = this;

    if (player.alive) {
      player.follow(head);
      player.sinceHurt += dt;
      if (player.sinceHurt > 4) player.health = Math.min(100, player.health + 15 * dt);
    } else {
      player.respawnTimer -= dt;
      if (player.respawnTimer <= 0) {
        player.alive = true;
        player.health = 100;
        this.events.respawn = this.farSpot();
      }
    }

    for (const bot of this.bots) {
      if (bot.alive) {
        bot.update(dt, this);
      } else {
        bot.respawnTimer -= dt;
        if (bot.respawnTimer <= 0) bot.spawn(this.farSpot());
      }
    }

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
      material.opacity = this.hurtFlash * 1.2 + (player.health < 35 ? 0.12 : 0);
    }
    this.overlay.visible = material.opacity > 0.01;
    this.drawHud();
    return this.events;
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
      const cast = this.world.sweep(chunk.mesh.position, step, 0.045, chunk.hit);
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
    const feed = this.feedTimer > 0 ? this.feed : '';
    const key = `${Math.ceil(player.health)}|${player.kills}|${player.deaths}|${rank}|${feed}|${player.alive}`;
    if (key === this.hudKey) return;
    this.hudKey = key;
    const context = this.hudCanvas.getContext('2d');
    context.fillStyle = '#0d140e';
    context.fillRect(0, 0, 256, 128);
    context.textBaseline = 'top';
    context.font = `bold 26px ${FONT}`;
    context.fillStyle = '#cfe8c4';
    context.fillText(player.alive ? 'HP' : 'DEAD', 10, 10);
    const health = Math.max(0, player.health) / 100;
    context.fillStyle = '#26332a';
    context.fillRect(76, 12, 168, 24);
    context.fillStyle = health > 0.35 ? '#6ee068' : '#ff5a4a';
    context.fillRect(76, 12, 168 * health, 24);
    context.fillStyle = '#cfe8c4';
    context.fillText(`K ${player.kills}  D ${player.deaths}  #${rank}`, 10, 50);
    context.font = `bold 22px ${FONT}`;
    context.fillStyle = '#f2c230';
    context.fillText(feed, 10, 92);
    this.hudTexture.needsUpdate = true;
  }
}
