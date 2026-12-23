import { Mesh, CircleGeometry, SphereGeometry, MeshLambertMaterial, MeshBasicMaterial, Quaternion, Vector3 } from 'three';
import { makeHit } from './physics.js';

const HOLD_TIME = 0.75;
const HOLD_REACH = 0.85;
const SHAKE = 0.09;
const GRAVITY = 9.8;
const PIECE_LIFE = 9;
const SINK_TIME = 1.5;
const PUDDLE_LIFE = 14;
const PUDDLE_GROW = 0.6;
const DROPS = 14;
const DROP_PUDDLE = 0.35;
const DROP_LIFE = 1.6;
const SPARK_GAP = 0.08;
const UP = new Vector3(0, 1, 0);
const LIMBS = ['head', 'armL', 'armR', 'legs'];

export class Mauler {
  constructor({ scene, world, sound }) {
    this.scene = scene;
    this.world = world;
    this.sound = sound;
    this.effects = null;
    this.held = [];
    this.pieces = [];
    this.drops = [];
    this.puddles = [];
    this.oil = new MeshLambertMaterial({ color: 0x161412 });
    this.puddleShape = new CircleGeometry(1, 20);
    this.puddleShape.rotateX(-Math.PI / 2);
    this.dropShape = new SphereGeometry(0.035, 6, 5);
  }

  grab(bot, monster, grip = 1.15) {
    if (this.held.some((entry) => entry.bot === bot)) return;
    bot.root.visible = true;
    this.held.push({ bot, monster, grip, clock: 0, spark: 0, start: bot.position.clone() });
    this.sound.punch(bot.position.clone().setY(bot.position.y + 1), 1);
  }

  holding(monster) {
    return this.held.some((entry) => entry.monster === monster);
  }

  update(dt) {
    for (let i = this.held.length - 1; i >= 0; i--) {
      const entry = this.held[i];
      entry.clock += dt;
      const { bot, monster } = entry;
      const forward = new Vector3(-Math.sin(monster.yaw), 0, -Math.cos(monster.yaw));
      const front = monster.position.clone().addScaledVector(forward, HOLD_REACH * (monster.size ?? 1) / 0.82).setY(entry.start.y + entry.grip - 0.9);
      const lift = Math.min(1, entry.clock / (HOLD_TIME * 0.4));
      bot.position.lerpVectors(entry.start, front, lift);
      bot.position.x += (Math.random() - 0.5) * SHAKE * lift;
      bot.position.z += (Math.random() - 0.5) * SHAKE * lift;
      bot.root.rotation.set((Math.random() - 0.5) * 0.5 * lift, monster.yaw + Math.PI, (Math.random() - 0.5) * 0.6 * lift);
      entry.spark -= dt;
      if (entry.spark <= 0 && lift >= 1) {
        entry.spark = SPARK_GAP;
        this.effects?.spark(bot.position.clone().setY(bot.position.y + 1.1), 5, 3);
        this.sound.clink(bot.position.clone().setY(bot.position.y + 1), 0.5);
      }
      if (entry.clock >= HOLD_TIME) {
        this.held.splice(i, 1);
        this.rip(bot, monster);
      }
    }
    this.stepPieces(dt);
    this.stepDrops(dt);
    this.stepPuddles(dt);
  }

  rip(bot, monster) {
    bot.root.updateMatrixWorld(true);
    const chest = bot.position.clone().setY(bot.position.y + 1.05);
    const away = chest.clone().sub(monster.position).setY(0);
    if (away.lengthSq() < 1e-6) away.set(0, 0, 1);
    away.normalize();
    const across = new Vector3(away.z, 0, -away.x);
    const flings = {
      head: away.clone().multiplyScalar(2).add(new Vector3(0, 6.5, 0)),
      armL: across.clone().multiplyScalar(-4.5).addScaledVector(away, 1.5).add(new Vector3(0, 3, 0)),
      armR: across.clone().multiplyScalar(4.5).addScaledVector(away, 1.5).add(new Vector3(0, 3, 0)),
      legs: away.clone().multiplyScalar(2.5).add(new Vector3(0, 1.5, 0)),
    };
    for (const name of LIMBS) {
      const group = bot.groups[name];
      if (!group?.visible || !bot.parts[name]?.attached) continue;
      this.fling(group, flings[name]);
      group.visible = false;
    }
    this.fling(bot.groups.torso, away.clone().multiplyScalar(3.5).add(new Vector3(0, 2.5, 0)));
    bot.root.visible = false;
    this.effects?.spark(chest, 30, 6);
    this.effects?.pop(chest);
    this.sound.pop(chest);
    this.sound.thud(chest, 1);
    for (let i = 0; i < DROPS; i++) {
      const mesh = new Mesh(this.dropShape, this.oil);
      mesh.position.copy(chest);
      this.scene.add(mesh);
      const velocity = new Vector3(Math.random() - 0.5, Math.random() * 0.9 + 0.3, Math.random() - 0.5).multiplyScalar(6).addScaledVector(away, 1.5);
      this.drops.push({ mesh, velocity, life: DROP_LIFE });
    }
    this.puddle(bot.position.clone(), 0.42);
  }

  fling(object, velocity) {
    object.updateMatrixWorld(true);
    const at = object.getWorldPosition(new Vector3());
    const turn = object.getWorldQuaternion(new Quaternion());
    const scale = object.getWorldScale(new Vector3());
    const copy = object.clone();
    copy.visible = true;
    copy.position.copy(at);
    copy.quaternion.copy(turn);
    copy.scale.copy(scale);
    this.scene.add(copy);
    this.pieces.push({
      mesh: copy,
      velocity: velocity.clone(),
      spin: new Vector3(Math.random() * 14 - 7, Math.random() * 14 - 7, Math.random() * 14 - 7),
      life: PIECE_LIFE,
      hit: makeHit(),
      trail: 0,
    });
  }

  stepPieces(dt) {
    for (let i = this.pieces.length - 1; i >= 0; i--) {
      const piece = this.pieces[i];
      piece.life -= dt;
      if (piece.life <= 0) {
        this.scene.remove(piece.mesh);
        this.pieces.splice(i, 1);
        continue;
      }
      if (piece.life < SINK_TIME) {
        piece.mesh.position.y -= dt * 0.25;
        continue;
      }
      piece.velocity.y -= GRAVITY * dt;
      const cast = this.world.sweep(piece.mesh.position, piece.velocity.clone().multiplyScalar(dt), 0.08, piece.hit);
      piece.mesh.position.copy(cast.position);
      if (cast.hit) {
        const speed = piece.velocity.length();
        piece.velocity.addScaledVector(cast.normal, -1.4 * piece.velocity.dot(cast.normal)).multiplyScalar(0.45);
        piece.spin.multiplyScalar(0.45);
        if (speed > 2.5) this.sound.clink(piece.mesh.position, Math.min(0.6, speed / 10));
      }
      piece.trail -= dt;
      if (piece.trail <= 0 && piece.velocity.lengthSq() > 4) {
        piece.trail = 0.06;
        this.effects?.smoke(piece.mesh.position.clone(), new Vector3(0, 0.3, 0), 0.05, 0.6, 0x2a2826);
      }
      if (piece.spin.lengthSq() > 1e-4) piece.mesh.quaternion.premultiply(new Quaternion().setFromAxisAngle(piece.spin.clone().normalize(), piece.spin.length() * dt));
    }
  }

  stepDrops(dt) {
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const drop = this.drops[i];
      drop.life -= dt;
      drop.velocity.y -= GRAVITY * dt;
      drop.mesh.position.addScaledVector(drop.velocity, dt);
      const floor = this.world.raycast(drop.mesh.position.clone().add(new Vector3(0, 0.3, 0)), new Vector3(0, -1, 0), 0.35, makeHit());
      if (floor.hit || drop.life <= 0) {
        if (floor.hit && Math.random() < DROP_PUDDLE) this.puddle(floor.position, 0.07 + Math.random() * 0.07);
        this.scene.remove(drop.mesh);
        this.drops.splice(i, 1);
      }
    }
  }

  puddle(point, size, color = 0x2b2219) {
    const floor = this.world.raycast(point.clone().add(new Vector3(0, 0.5, 0)), new Vector3(0, -1, 0), 2, makeHit());
    const mesh = new Mesh(this.puddleShape, new MeshBasicMaterial({ color, transparent: true, opacity: 0.7, depthWrite: false }));
    mesh.position.copy(floor.hit ? floor.position : point).addScaledVector(UP, 0.012 + this.puddles.length % 7 * 0.001);
    mesh.scale.setScalar(0.01);
    mesh.renderOrder = 2;
    this.scene.add(mesh);
    this.puddles.push({ mesh, size, clock: 0 });
  }

  stepPuddles(dt) {
    for (let i = this.puddles.length - 1; i >= 0; i--) {
      const puddle = this.puddles[i];
      puddle.clock += dt;
      puddle.mesh.scale.setScalar(puddle.size * Math.min(1, 0.15 + puddle.clock / PUDDLE_GROW));
      const fade = PUDDLE_LIFE - puddle.clock;
      if (fade < 2) puddle.mesh.material.opacity = Math.max(0, fade / 2) * 0.7;
      if (fade <= 0) {
        this.scene.remove(puddle.mesh);
        puddle.mesh.material.dispose();
        this.puddles.splice(i, 1);
      }
    }
  }

  clear() {
    for (const entry of this.held) entry.bot.root.visible = false;
    this.held.length = 0;
    for (const list of [this.pieces, this.drops, this.puddles]) {
      for (const item of list) this.scene.remove(item.mesh);
      list.length = 0;
    }
  }
}
