import { Vector3, Quaternion } from 'three';

const local = new Vector3();
const closest = new Vector3();
const probe = new Vector3();
const free = new Vector3();

export class BoxCollider {
  constructor(center, size, rotation = new Quaternion(), surface = 'rock') {
    this.surface = surface;
    this.center = center.clone();
    this.half = size.clone().multiplyScalar(0.5);
    this.rotation = rotation.clone();
    this.inverse = rotation.clone().invert();
    this.reach = this.half.length();
  }

  closestPoint(point, target) {
    local.copy(point).sub(this.center).applyQuaternion(this.inverse);
    const h = this.half;
    const inside = Math.abs(local.x) < h.x && Math.abs(local.y) < h.y && Math.abs(local.z) < h.z;
    if (inside) {
      const dx = h.x - Math.abs(local.x);
      const dy = h.y - Math.abs(local.y);
      const dz = h.z - Math.abs(local.z);
      if (dx <= dy && dx <= dz) local.x = Math.sign(local.x || 1) * h.x;
      else if (dy <= dz) local.y = Math.sign(local.y || 1) * h.y;
      else local.z = Math.sign(local.z || 1) * h.z;
    } else {
      local.x = Math.min(h.x, Math.max(-h.x, local.x));
      local.y = Math.min(h.y, Math.max(-h.y, local.y));
      local.z = Math.min(h.z, Math.max(-h.z, local.z));
    }
    target.copy(local).applyQuaternion(this.rotation).add(this.center);
    return inside;
  }

  raycast(origin, direction, limit, normal) {
    local.copy(origin).sub(this.center).applyQuaternion(this.inverse);
    probe.copy(direction).applyQuaternion(this.inverse);
    let near = -Infinity;
    let far = Infinity;
    let axis = -1;
    let sign = 1;
    const half = [this.half.x, this.half.y, this.half.z];
    const start = [local.x, local.y, local.z];
    const step = [probe.x, probe.y, probe.z];
    for (let i = 0; i < 3; i++) {
      if (Math.abs(step[i]) < 1e-9) {
        if (Math.abs(start[i]) > half[i]) return null;
        continue;
      }
      let a = (-half[i] - start[i]) / step[i];
      let b = (half[i] - start[i]) / step[i];
      if (a > b) [a, b] = [b, a];
      if (a > near) {
        near = a;
        axis = i;
        sign = -Math.sign(step[i]);
      }
      far = Math.min(far, b);
      if (near > far) return null;
    }
    if (near < 0 || near > limit || axis < 0) return null;
    normal.set(0, 0, 0).setComponent(axis, sign).applyQuaternion(this.rotation);
    return near;
  }
}

export class CylinderCollider {
  constructor(x, z, bottom, top, radius, surface = 'wood') {
    this.surface = surface;
    this.center = new Vector3(x, (bottom + top) / 2, z);
    this.bottom = bottom;
    this.top = top;
    this.radius = radius;
    this.reach = Math.hypot(radius, (top - bottom) / 2);
  }

  closestPoint(point, target) {
    const dx = point.x - this.center.x;
    const dz = point.z - this.center.z;
    const radial = Math.hypot(dx, dz);
    const inside = radial < this.radius && point.y > this.bottom && point.y < this.top;
    let scale = radial > this.radius ? this.radius / radial : 1;
    let y = Math.min(this.top, Math.max(this.bottom, point.y));
    if (inside) {
      const side = this.radius - radial;
      const up = this.top - point.y;
      const down = point.y - this.bottom;
      if (side <= up && side <= down) {
        if (radial < 1e-6) {
          target.set(this.center.x + this.radius, point.y, this.center.z);
          return true;
        }
        scale = this.radius / radial;
      } else {
        y = up <= down ? this.top : this.bottom;
      }
    }
    target.set(this.center.x + dx * scale, y, this.center.z + dz * scale);
    return inside;
  }

  raycast(origin, direction, limit, normal) {
    let best = null;
    const dx = origin.x - this.center.x;
    const dz = origin.z - this.center.z;
    const a = direction.x * direction.x + direction.z * direction.z;
    if (a > 1e-9) {
      const b = 2 * (dx * direction.x + dz * direction.z);
      const c = dx * dx + dz * dz - this.radius * this.radius;
      const disc = b * b - 4 * a * c;
      if (disc >= 0) {
        const t = (-b - Math.sqrt(disc)) / (2 * a);
        const y = origin.y + direction.y * t;
        if (t >= 0 && t <= limit && y >= this.bottom && y <= this.top) {
          best = t;
          normal.set(dx + direction.x * t, 0, dz + direction.z * t).normalize();
        }
      }
    }
    for (const [height, facing] of [[this.top, 1], [this.bottom, -1]]) {
      if (Math.abs(direction.y) < 1e-9 || Math.sign(direction.y) === facing) continue;
      const t = (height - origin.y) / direction.y;
      if (t < 0 || t > limit || (best !== null && t >= best)) continue;
      const x = dx + direction.x * t;
      const z = dz + direction.z * t;
      if (x * x + z * z <= this.radius * this.radius) {
        best = t;
        normal.set(0, facing, 0);
      }
    }
    return best;
  }
}

export class PhysicsWorld {
  constructor() {
    this.colliders = [];
  }

  add(collider) {
    this.colliders.push(collider);
    return collider;
  }

  remove(collider) {
    const index = this.colliders.indexOf(collider);
    if (index >= 0) this.colliders.splice(index, 1);
  }

  overlap(point, radius, normal, passGhosts = false) {
    let deepest = 0;
    this.touched = null;
    for (const collider of this.colliders) {
      if (passGhosts && collider.ghost) continue;
      const limit = collider.reach + radius;
      if (point.distanceToSquared(collider.center) > limit * limit) continue;
      const inside = collider.closestPoint(point, closest);
      const distance = point.distanceTo(closest);
      let depth;
      if (inside) {
        depth = radius + distance;
        if (depth > deepest && distance > 1e-9) normal.copy(closest).sub(point).divideScalar(distance);
      } else {
        depth = radius - distance;
        if (depth > deepest && distance > 1e-9) normal.copy(point).sub(closest).divideScalar(distance);
      }
      if (depth > deepest) {
        deepest = depth;
        this.touched = collider;
      }
    }
    return deepest;
  }

  pushOut(point, radius, passGhosts = false) {
    const normal = new Vector3();
    let moved = false;
    for (let i = 0; i < 4; i++) {
      const depth = this.overlap(point, radius, normal, passGhosts);
      if (depth <= 0) break;
      point.addScaledVector(normal, depth + 1e-4);
      moved = true;
    }
    return moved;
  }

  sweep(start, move, radius, hit, passGhosts = false) {
    hit.position.copy(start);
    this.pushOut(hit.position, radius, passGhosts);
    const origin = probe.copy(hit.position);
    const length = move.length();
    hit.hit = false;
    if (length < 1e-7) return hit;
    const steps = Math.min(64, Math.ceil(length / (radius * 0.5)));
    let freeT = 0;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      free.copy(origin).addScaledVector(move, t);
      if (this.overlap(free, radius, hit.normal, passGhosts) > 0) {
        let low = freeT;
        let high = t;
        for (let j = 0; j < 10; j++) {
          const mid = (low + high) / 2;
          free.copy(origin).addScaledVector(move, mid);
          if (this.overlap(free, radius, hit.normal, passGhosts) > 0) high = mid;
          else low = mid;
        }
        free.copy(origin).addScaledVector(move, high);
        this.overlap(free, radius, hit.normal, passGhosts);
        hit.surface = this.touched ? this.touched.surface : 'rock';
        hit.collider = this.touched;
        hit.position.copy(origin).addScaledVector(move, low);
        hit.fraction = low;
        hit.hit = true;
        return hit;
      }
      freeT = t;
    }
    hit.position.copy(origin).add(move);
    hit.fraction = 1;
    return hit;
  }

  raycast(origin, direction, limit, hit) {
    const normal = new Vector3();
    hit.hit = false;
    let best = limit;
    for (const collider of this.colliders) {
      if (collider.ghost) continue;
      const t = collider.raycast(origin, direction, best, normal);
      if (t !== null && t < best) {
        best = t;
        hit.hit = true;
        hit.normal.copy(normal);
        hit.surface = collider.surface;
        hit.collider = collider;
      }
    }
    if (!hit.hit) hit.collider = null;
    hit.position.copy(origin).addScaledVector(direction, best);
    hit.fraction = best;
    return hit;
  }
}

export function makeHit() {
  return { hit: false, position: new Vector3(), normal: new Vector3(), fraction: 1, surface: 'rock', collider: null };
}
