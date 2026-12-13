import * as CANNON from 'cannon-es';
import {
  Group, Mesh, BoxGeometry, CylinderGeometry, Vector3, Quaternion,
} from 'three';
import { BoxCollider, CylinderCollider } from './physics.js';
import { solid } from './toys.js';

const CELL_TARGET = 40;
const MIN_CELL = 0.4;
const GROUND = 0.2;
const TOUCH = 0.05;
const SETTLE_RANGE = 16;
const CASCADE = 6;
const DENSITY = 120;
const FX_PER_SMASH = 3;
const UP = new Vector3(0, 1, 0);
const NEIGHBORS = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

function toVec(v) {
  return new CANNON.Vec3(v.x, v.y, v.z);
}

function toQuat(q) {
  return new CANNON.Quaternion(q.x, q.y, q.z, q.w);
}

export class Destruction {
  constructor({ scene, world, toys, level, pieces }) {
    this.scene = scene;
    this.world = world;
    this.toys = toys;
    this.level = level;
    this.pieces = pieces;
    this.extra = [];
    this.falling = [];
    this.byCollider = new Map();
    for (const piece of pieces) this.track(piece);
    this.onBreak = null;
    this.dirty = false;
  }

  track(piece) {
    piece.state = 'intact';
    piece.home = { position: piece.mesh.position.clone(), quaternion: piece.mesh.quaternion.clone(), parent: piece.mesh.parent };
    piece.decor = piece.decor || [];
    for (const item of piece.decor) {
      item.home = { position: item.mesh.position.clone(), quaternion: item.mesh.quaternion.clone(), parent: item.mesh.parent };
    }
    this.byCollider.set(piece.collider, piece);
  }

  isBreakable(collider) {
    const piece = this.byCollider.get(collider);
    if (piece) return true;
    return Boolean(collider?.cell);
  }

  addCollider(collider) {
    this.world.add(collider);
    this.toys.addStatic(collider);
  }

  dropCollider(collider) {
    this.world.remove(collider);
    this.toys.dropStatic(collider);
  }

  smash(spheres, push) {
    const fx = [];
    const touched = [];
    for (const piece of [...this.pieces, ...this.extra]) {
      if (piece.state === 'intact') {
        if (!spheres.some((sphere) => this.reaches(piece.collider, sphere))) continue;
        if (piece.kind === 'cylinder') this.cut(piece, spheres, push, fx);
        else this.fracture(piece);
        touched.push(piece);
      }
      if (piece.state === 'fractured') {
        for (const cell of piece.cells) {
          if (!cell.alive || !spheres.some((sphere) => this.reaches(cell.collider, sphere))) continue;
          this.removeCell(cell, fx);
          if (!touched.includes(piece)) touched.push(piece);
        }
      }
    }
    if (!touched.length) return;
    this.reportFx(fx);
    this.settle(spheres[0].center, push);
  }

  reaches(collider, sphere) {
    if (sphere.center.distanceTo(collider.center) > collider.reach + sphere.radius) return false;
    const closest = new Vector3();
    const inside = collider.closestPoint(sphere.center, closest);
    return inside || closest.distanceTo(sphere.center) < sphere.radius;
  }

  reportFx(fx) {
    if (!this.onBreak) return;
    fx.slice(0, FX_PER_SMASH).forEach((entry, index) => this.onBreak(entry.point, entry.color, index === 0));
    for (const entry of fx.slice(FX_PER_SMASH)) this.onBreak(entry.point, entry.color, false, true);
  }

  fracture(piece) {
    const { collider, mesh } = piece;
    const size = collider.half.clone().multiplyScalar(2);
    const cell = Math.max(MIN_CELL, Math.cbrt((size.x * size.y * size.z) / CELL_TARGET));
    const counts = [size.x, size.y, size.z].map((length) => Math.max(1, Math.round(length / cell)));
    const cellSize = new Vector3(size.x / counts[0], size.y / counts[1], size.z / counts[2]);
    const geometry = new BoxGeometry(cellSize.x, cellSize.y, cellSize.z);
    piece.cells = [];
    piece.grid = new Map();
    piece.counts = counts;
    piece.cellGeometry = geometry;
    for (let i = 0; i < counts[0]; i++) {
      for (let j = 0; j < counts[1]; j++) {
        for (let k = 0; k < counts[2]; k++) {
          const local = new Vector3(
            -size.x / 2 + (i + 0.5) * cellSize.x,
            -size.y / 2 + (j + 0.5) * cellSize.y,
            -size.z / 2 + (k + 0.5) * cellSize.z,
          );
          const center = local.applyQuaternion(collider.rotation).add(collider.center);
          const cellMesh = new Mesh(geometry, mesh.material);
          cellMesh.position.copy(center);
          cellMesh.quaternion.copy(collider.rotation);
          this.scene.add(cellMesh);
          const cellCollider = new BoxCollider(center, cellSize, collider.rotation, collider.surface);
          cellCollider.cell = true;
          this.addCollider(cellCollider);
          const entry = { piece, index: [i, j, k], mesh: cellMesh, collider: cellCollider, alive: true };
          piece.cells.push(entry);
          piece.grid.set(`${i},${j},${k}`, entry);
        }
      }
    }
    mesh.visible = false;
    for (const item of piece.decor) item.mesh.visible = false;
    this.dropCollider(collider);
    piece.state = 'fractured';
  }

  removeCell(cell, fx) {
    cell.alive = false;
    this.dropCollider(cell.collider);
    this.scene.remove(cell.mesh);
    fx.push({ point: cell.collider.center.clone(), color: cell.mesh.material.color.getHex() });
  }

  cut(piece, spheres, push, fx) {
    const { collider, mesh } = piece;
    let low = Infinity;
    let high = -Infinity;
    for (const sphere of spheres) {
      if (!this.reaches(collider, sphere)) continue;
      low = Math.min(low, sphere.center.y - sphere.radius);
      high = Math.max(high, sphere.center.y + sphere.radius);
    }
    low = Math.max(collider.bottom, low);
    high = Math.min(collider.top, high);
    const { x, z } = collider.center;
    this.dropCollider(collider);
    mesh.visible = false;
    piece.state = 'gone';
    const color = mesh.material.color.getHex();
    for (let y = low + 0.4; y < high; y += 0.9) fx.push({ point: new Vector3(x, y, z), color });
    if (low - collider.bottom > 0.15) {
      const stump = this.segment(piece, collider.bottom, low);
      stump.parentPiece = piece;
      this.extra.push(stump);
      this.byCollider.set(stump.collider, stump);
      this.addCollider(stump.collider);
    }
    if (collider.top - high > 0.15) {
      const top = this.segment(piece, high, collider.top);
      this.scene.add(top.mesh);
      const group = new Group();
      group.position.copy(top.collider.center);
      this.scene.add(group);
      group.attach(top.mesh);
      for (const item of piece.decor) {
        if (item.mesh.position.y < high) continue;
        group.attach(item.mesh);
        item.carried = true;
      }
      const shape = new CANNON.Cylinder(collider.radius, collider.radius, collider.top - high, 10);
      const body = this.makeBody(group.position, new Quaternion(), [{ shape, offset: new CANNON.Vec3() }], Math.PI * collider.radius * collider.radius * (collider.top - high));
      this.tip(body, push, collider.top - high);
      this.falling.push({ body, object: group, owned: [top.mesh], piece: top });
    }
  }

  segment(piece, bottom, top) {
    const { collider, mesh } = piece;
    const outer = mesh.geometry.parameters.radiusBottom;
    const geometry = new CylinderGeometry(outer * 0.97, outer, top - bottom, mesh.geometry.parameters.radialSegments);
    const part = new Mesh(geometry, mesh.material);
    part.position.set(collider.center.x, (top + bottom) / 2, collider.center.z);
    this.scene.add(part);
    const partCollider = new CylinderCollider(collider.center.x, collider.center.z, bottom, top, collider.radius, collider.surface);
    const result = { kind: 'cylinder', mesh: part, collider: partCollider, decor: [], state: 'intact', owned: true };
    result.home = { position: part.position.clone(), quaternion: part.quaternion.clone(), parent: this.scene };
    return result;
  }

  makeBody(position, quaternion, shapes, volume) {
    const body = new CANNON.Body({ mass: Math.min(4000, Math.max(20, volume * DENSITY)), material: solid, linearDamping: 0.05, angularDamping: 0.2 });
    for (const { shape, offset, orientation } of shapes) body.addShape(shape, offset, orientation);
    body.position.copy(toVec(position));
    body.quaternion.copy(toQuat(quaternion));
    this.toys.physics.addBody(body);
    return body;
  }

  tip(body, push, height) {
    const direction = push ? push.clone().setY(0) : new Vector3(1, 0, 0);
    if (direction.lengthSq() < 1e-4) direction.set(1, 0, 0);
    direction.normalize();
    body.velocity.set(direction.x * 2.5, 0.5, direction.z * 2.5);
    const axis = new Vector3().crossVectors(UP, direction).normalize();
    const spin = 1.2 / Math.max(1, height * 0.25);
    body.angularVelocity.set(axis.x * spin, axis.y * spin, axis.z * spin);
  }

  settle(center, push) {
    for (let round = 0; round < CASCADE; round++) {
      let changed = false;
      for (const piece of [...this.pieces, ...this.extra]) {
        if (piece.collider.center.distanceTo(center) > SETTLE_RANGE + piece.collider.reach) continue;
        if (piece.state === 'intact' && this.loose(piece)) {
          this.dropPiece(piece, push);
          changed = true;
        } else if (piece.state === 'fractured' && this.dropLooseCells(piece, push)) {
          changed = true;
        }
      }
      if (!changed) break;
    }
  }

  loose(piece) {
    if (piece.restsOn) return !piece.restsOn.some((base) => base.state === 'intact' || (base.state === 'fractured' && base.cells.some((cell) => cell.alive)));
    return this.bottom(piece.collider) > GROUND && !this.supported(piece.collider, new Set([piece.collider]));
  }

  bottom(collider) {
    if (collider.bottom !== undefined) return collider.bottom;
    let lowest = Infinity;
    for (const corner of this.corners(collider)) lowest = Math.min(lowest, corner.y);
    return lowest;
  }

  corners(collider) {
    const points = [];
    const { half } = collider;
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        for (const sz of [-1, 1]) points.push(new Vector3(sx * half.x, sy * half.y, sz * half.z).applyQuaternion(collider.rotation).add(collider.center));
      }
    }
    return points;
  }

  probes(collider) {
    if (collider.bottom !== undefined) {
      const { x, z } = collider.center;
      const points = [new Vector3(x, collider.bottom - TOUCH, z), new Vector3(x, collider.top + TOUCH, z)];
      for (let a = 0; a < 6; a++) {
        const angle = (a / 6) * Math.PI * 2;
        for (const y of [collider.bottom + 0.1, collider.center.y, collider.top - 0.1]) {
          points.push(new Vector3(x + Math.cos(angle) * (collider.radius + TOUCH), y, z + Math.sin(angle) * (collider.radius + TOUCH)));
        }
      }
      return points;
    }
    const points = [];
    const { half } = collider;
    for (const axis of [0, 1, 2]) {
      for (const sign of [-1, 1]) {
        for (const u of [-0.8, 0, 0.8]) {
          for (const v of [-0.8, 0, 0.8]) {
            const local = new Vector3();
            const others = [0, 1, 2].filter((other) => other !== axis);
            local.setComponent(axis, sign * (half.getComponent(axis) + TOUCH));
            local.setComponent(others[0], u * half.getComponent(others[0]));
            local.setComponent(others[1], v * half.getComponent(others[1]));
            points.push(local.applyQuaternion(collider.rotation).add(collider.center));
          }
        }
      }
    }
    return points;
  }

  supported(collider, own) {
    const closest = new Vector3();
    const nearby = this.world.colliders.filter((other) => !own.has(other) && !other.ghost
      && other.center.distanceTo(collider.center) < other.reach + collider.reach + TOUCH * 2);
    if (!nearby.length) return false;
    for (const point of this.probes(collider)) {
      if (point.y <= GROUND) return true;
      for (const other of nearby) {
        if (point.distanceTo(other.center) > other.reach + 0.02) continue;
        const inside = other.closestPoint(point, closest);
        if (inside || closest.distanceTo(point) < 0.01) return true;
      }
    }
    return false;
  }

  dropPiece(piece, push) {
    const { collider, mesh } = piece;
    this.dropCollider(collider);
    piece.state = 'falling';
    const group = new Group();
    group.position.copy(collider.center);
    if (collider.rotation) group.quaternion.copy(collider.rotation);
    this.scene.add(group);
    group.attach(mesh);
    for (const item of piece.decor) {
      group.attach(item.mesh);
      item.carried = true;
    }
    let shape;
    let volume;
    if (collider.bottom !== undefined) {
      shape = new CANNON.Cylinder(collider.radius, collider.radius, collider.top - collider.bottom, 10);
      volume = Math.PI * collider.radius * collider.radius * (collider.top - collider.bottom);
    } else {
      shape = new CANNON.Box(toVec(collider.half));
      volume = collider.half.x * collider.half.y * collider.half.z * 8;
    }
    const body = this.makeBody(group.position, group.quaternion, [{ shape, offset: new CANNON.Vec3() }], volume);
    this.tip(body, push, collider.top !== undefined ? collider.top - collider.bottom : collider.half.y * 2);
    this.falling.push({ body, object: group, owned: [], piece });
  }

  dropLooseCells(piece, push) {
    const seen = new Set();
    let dropped = false;
    for (const start of piece.cells) {
      if (!start.alive || seen.has(start)) continue;
      const component = [];
      const queue = [start];
      seen.add(start);
      while (queue.length) {
        const cell = queue.pop();
        component.push(cell);
        const [i, j, k] = cell.index;
        for (const [di, dj, dk] of NEIGHBORS) {
          const next = piece.grid.get(`${i + di},${j + dj},${k + dk}`);
          if (next && next.alive && !seen.has(next)) {
            seen.add(next);
            queue.push(next);
          }
        }
      }
      const own = new Set(component.map((cell) => cell.collider));
      const grounded = component.some((cell) => this.bottom(cell.collider) <= GROUND);
      if (grounded || component.some((cell) => this.supported(cell.collider, own))) continue;
      this.dropCells(piece, component, push);
      dropped = true;
    }
    return dropped;
  }

  dropCells(piece, component, push) {
    const center = new Vector3();
    for (const cell of component) center.add(cell.collider.center);
    center.divideScalar(component.length);
    const group = new Group();
    group.position.copy(center);
    this.scene.add(group);
    const shapes = [];
    const half = component[0].collider.half;
    for (const cell of component) {
      cell.alive = false;
      cell.falling = true;
      this.dropCollider(cell.collider);
      group.attach(cell.mesh);
      shapes.push({ shape: new CANNON.Box(toVec(half)), offset: toVec(cell.collider.center.clone().sub(center)), orientation: toQuat(cell.collider.rotation) });
    }
    const body = this.makeBody(center, new Quaternion(), shapes, half.x * half.y * half.z * 8 * component.length);
    this.tip(body, push, 1);
    this.falling.push({ body, object: group, owned: component.map((cell) => cell.mesh), piece });
  }

  update() {
    for (const entry of this.falling) {
      const { body, object } = entry;
      object.position.set(body.position.x, body.position.y, body.position.z);
      object.quaternion.set(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w);
    }
  }

  restore() {
    for (const entry of this.falling) {
      this.toys.physics.removeBody(entry.body);
      for (const mesh of entry.owned) mesh.removeFromParent();
    }
    for (const piece of this.pieces) {
      if (piece.state === 'fractured' || piece.cells) {
        for (const cell of piece.cells || []) {
          if (cell.alive) this.dropCollider(cell.collider);
          cell.mesh.removeFromParent();
        }
        piece.cellGeometry?.dispose();
        piece.cells = null;
        piece.grid = null;
      }
      if (piece.state !== 'intact') this.addCollider(piece.collider);
      const { mesh, home } = piece;
      home.parent.add(mesh);
      mesh.position.copy(home.position);
      mesh.quaternion.copy(home.quaternion);
      mesh.visible = true;
      for (const item of piece.decor) {
        item.home.parent.add(item.mesh);
        item.mesh.position.copy(item.home.position);
        item.mesh.quaternion.copy(item.home.quaternion);
        item.mesh.visible = true;
        item.carried = false;
      }
      piece.state = 'intact';
    }
    for (const piece of this.extra) {
      if (piece.state === 'intact') this.dropCollider(piece.collider);
      for (const cell of piece.cells || []) {
        if (cell.alive) this.dropCollider(cell.collider);
        cell.mesh.removeFromParent();
      }
      piece.mesh.removeFromParent();
      piece.mesh.geometry.dispose();
      this.byCollider.delete(piece.collider);
    }
    for (const entry of this.falling) {
      if (entry.object.parent === this.scene) this.scene.remove(entry.object);
    }
    this.extra.length = 0;
    this.falling.length = 0;
  }
}
