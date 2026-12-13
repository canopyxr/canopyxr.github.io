import {
  Group, Mesh, BoxGeometry, MeshLambertMaterial, Vector3, Quaternion,
} from 'three';
import { BoxCollider, makeHit } from './physics.js';

const SIZE = 1;
const HEALTH = 50;
const RESPAWN = 30;
const GRAVITY = 9.8;
const DOWN = new Vector3(0, -1, 0);

const wood = new MeshLambertMaterial({ color: 0xa8743f, flatShading: true });
const trim = new MeshLambertMaterial({ color: 0x7a5230, flatShading: true });

function buildCrate() {
  const group = new Group();
  group.add(new Mesh(new BoxGeometry(SIZE, SIZE, SIZE), wood));
  for (const [w, h, d, y] of [[1.02, 0.08, 1.02, 0.44], [1.02, 0.08, 1.02, -0.44]]) {
    const band = new Mesh(new BoxGeometry(w, h, d), trim);
    band.position.y = y;
    group.add(band);
  }
  for (const side of [-1, 1]) {
    const brace = new Mesh(new BoxGeometry(0.06, 1.15, 0.015), trim);
    brace.position.set(0, 0, side * 0.505);
    brace.rotation.z = Math.PI / 4;
    group.add(brace);
  }
  return group;
}

export class Crates {
  constructor(scene, world, toys, sound, spots) {
    this.scene = scene;
    this.world = world;
    this.toys = toys;
    this.sound = sound;
    this.debris = [];
    this.plank = new BoxGeometry(0.5, 0.06, 0.12);
    this.crates = spots.map(({ position, yaw }) => {
      const mesh = buildCrate();
      scene.add(mesh);
      const crate = { mesh, home: position.clone(), yaw, health: HEALTH, broken: false, timer: 0, falling: false, velocity: 0, collider: null, body: null };
      this.place(crate, position);
      return crate;
    });
    for (const crate of this.crates) {
      crate.below = this.crates.filter((other) => other !== crate && other.home.y < crate.home.y - 0.5
        && Math.hypot(other.home.x - crate.home.x, other.home.z - crate.home.z) < 0.9);
    }
  }

  place(crate, position) {
    if (crate.collider) this.world.remove(crate.collider);
    if (crate.body) this.toys.removeStatic(crate.body);
    const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), crate.yaw);
    crate.mesh.position.copy(position);
    crate.mesh.quaternion.copy(turn);
    crate.collider = this.world.add(new BoxCollider(position, new Vector3(SIZE, SIZE, SIZE), turn, 'wood'));
    crate.body = this.toys.addStatic(crate.collider);
  }

  owner(collider) {
    return this.crates.find((crate) => !crate.broken && crate.collider === collider) || null;
  }

  hit(collider, amount, point) {
    const crate = collider ? this.owner(collider) : null;
    if (!crate) return false;
    this.damage(crate, amount, point);
    return true;
  }

  damage(crate, amount, point) {
    crate.health -= amount;
    this.sound.thud(point || crate.mesh.position, 0.4);
    if (crate.health <= 0) this.smash(crate);
  }

  blast(center, radius) {
    for (const crate of this.crates) {
      if (crate.broken) continue;
      const distance = crate.mesh.position.distanceTo(center);
      if (distance < radius + 0.5) this.damage(crate, 90 * (1 - Math.max(0, distance - 0.5) / radius), crate.mesh.position);
    }
  }

  smash(crate) {
    crate.broken = true;
    crate.timer = RESPAWN;
    crate.mesh.visible = false;
    this.world.remove(crate.collider);
    this.toys.removeStatic(crate.body);
    crate.collider = null;
    crate.body = null;
    this.sound.thud(crate.mesh.position, 1);
    this.sound.impact('wood', crate.mesh.position);
    this.onSmash?.(crate.mesh.position.clone());
    for (let i = 0; i < 10; i++) {
      const mesh = new Mesh(this.plank, i % 3 ? wood : trim);
      mesh.position.copy(crate.mesh.position).add(new Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.7));
      mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      this.scene.add(mesh);
      this.debris.push({
        mesh,
        velocity: new Vector3(Math.random() * 4 - 2, Math.random() * 3 + 1, Math.random() * 4 - 2),
        spin: new Vector3(Math.random() * 8, Math.random() * 8, Math.random() * 8),
        life: 4,
        hit: makeHit(),
      });
    }
    for (const other of this.crates) {
      if (!other.broken && other.below.includes(crate)) {
        other.falling = true;
        other.velocity = 0;
      }
    }
  }

  restore(crate, player) {
    if (crate.below.some((other) => other.broken)) return;
    if (player && player.distanceTo(crate.home) < 1.4) return;
    crate.broken = false;
    crate.falling = false;
    crate.health = HEALTH;
    crate.mesh.visible = true;
    this.place(crate, crate.home);
    for (const other of this.crates) {
      if (other.broken || !other.below.includes(crate) || other.mesh.position.y > other.home.y - 0.01) continue;
      other.falling = false;
      this.place(other, other.home);
    }
  }

  update(dt, player) {
    for (const crate of this.crates) {
      if (crate.broken) {
        crate.timer -= dt;
        if (crate.timer <= 0) this.restore(crate, player);
      } else if (crate.falling) {
        this.fall(crate, dt);
      }
    }
    this.stepDebris(dt);
  }

  fall(crate, dt) {
    crate.falling = true;
    crate.velocity += GRAVITY * dt;
    const drop = crate.velocity * dt;
    const bottom = crate.mesh.position.clone().addScaledVector(DOWN, SIZE / 2 - 0.01);
    this.world.remove(crate.collider);
    const hit = this.world.raycast(bottom, DOWN, drop + 0.02, makeHit());
    this.world.add(crate.collider);
    const target = crate.mesh.position.clone();
    if (hit.hit) {
      target.y -= Math.max(0, hit.fraction - 0.01);
      crate.falling = false;
      crate.velocity = 0;
      this.sound.thud(target, 0.8);
    } else {
      target.y -= drop;
    }
    this.place(crate, target);
  }

  stepDebris(dt) {
    for (let i = this.debris.length - 1; i >= 0; i--) {
      const piece = this.debris[i];
      piece.life -= dt;
      if (piece.life <= 0) {
        this.scene.remove(piece.mesh);
        this.debris.splice(i, 1);
        continue;
      }
      piece.velocity.y -= GRAVITY * dt;
      const cast = this.world.sweep(piece.mesh.position, piece.velocity.clone().multiplyScalar(dt), 0.04, piece.hit);
      piece.mesh.position.copy(cast.position);
      if (cast.hit) {
        piece.velocity.addScaledVector(cast.normal, -1.4 * piece.velocity.dot(cast.normal)).multiplyScalar(0.5);
        piece.spin.multiplyScalar(0.5);
      }
      piece.mesh.rotation.x += piece.spin.x * dt;
      piece.mesh.rotation.y += piece.spin.y * dt;
    }
  }
}
