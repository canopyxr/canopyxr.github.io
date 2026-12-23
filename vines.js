import {
  Group, Mesh, CylinderGeometry, IcosahedronGeometry, MeshLambertMaterial, Vector3, Quaternion,
} from 'three';

const GRAVITY = 9.8;
const UP = new Vector3(0, 1, 0);
const ropeMaterial = new MeshLambertMaterial({ color: 0x4f6a2a, flatShading: true });
const leafMaterial = new MeshLambertMaterial({ color: 0x5c8a34, flatShading: true });

class Vine {
  constructor(scene, anchor, length) {
    this.anchor = anchor.clone();
    this.length = length;
    this.bob = anchor.clone().addScaledVector(UP, -length);
    this.velocity = new Vector3();
    this.riders = 0;
    this.group = new Group();
    const ropeShape = new CylinderGeometry(0.018, 0.022, 1, 6);
    ropeShape.translate(0, -0.5, 0);
    this.rope = new Mesh(ropeShape, ropeMaterial);
    this.group.add(this.rope);
    this.leaves = [];
    for (let i = 0; i < 6; i++) {
      const leaf = new Mesh(new IcosahedronGeometry(0.045, 0), leafMaterial);
      leaf.scale.set(1.4, 0.5, 1);
      leaf.userData.along = 0.15 + i * 0.13;
      leaf.userData.side = i % 2 ? 1 : -1;
      this.group.add(leaf);
      this.leaves.push(leaf);
    }
    this.group.position.copy(this.anchor);
    scene.add(this.group);
    this.direction = new Vector3();
    this.turn = new Quaternion();
  }

  step(dt) {
    this.velocity.y -= GRAVITY * dt;
    this.bob.addScaledVector(this.velocity, dt);
    this.direction.copy(this.bob).sub(this.anchor).normalize();
    this.bob.copy(this.anchor).addScaledVector(this.direction, this.length);
    this.velocity.addScaledVector(this.direction, -this.velocity.dot(this.direction));
    this.velocity.multiplyScalar(Math.exp(-(this.riders ? 0.08 : 0.6) * dt));

    this.turn.setFromUnitVectors(UP, this.direction.clone().negate());
    this.rope.quaternion.copy(this.turn);
    this.rope.scale.set(1, this.length, 1);
    for (const leaf of this.leaves) {
      leaf.position.copy(this.direction).multiplyScalar(this.length * leaf.userData.along);
      leaf.position.x += leaf.userData.side * 0.022;
      leaf.quaternion.copy(this.turn);
    }
  }

  pointAt(along, target) {
    return target.copy(this.anchor).addScaledVector(this.direction, along);
  }

  closest(point) {
    const span = this.bob.clone().sub(this.anchor);
    const along = Math.min(this.length, Math.max(0.4, point.clone().sub(this.anchor).dot(span) / this.length));
    const nearest = this.pointAt(along, new Vector3());
    return { along, distance: nearest.distanceTo(point) };
  }
}

export class Vines {
  constructor(scene, specs) {
    this.scene = scene;
    this.vines = specs.map(({ anchor, length }) => new Vine(scene, anchor, length));
    this.grips = [null, null];
    this.wasGrip = [false, false];
    this.anchors = [null, null];
    for (const vine of this.vines) vine.step(0);
  }

  add(specs) {
    for (const { anchor, length } of specs) {
      const vine = new Vine(this.scene, anchor, length);
      vine.step(0);
      this.vines.push(vine);
    }
  }

  update(dt, hands, free, carry) {
    for (let side = 0; side < 2; side++) {
      const hand = hands[side];
      const gripping = hand ? (this.wasGrip[side] ? hand.squeeze > 0.4 : hand.squeeze > 0.6) : false;
      if (gripping && !this.wasGrip[side] && free[side]) this.tryGrab(side, hand.position, carry);
      if (!gripping && this.grips[side]) {
        this.grips[side].vine.riders -= 1;
        this.grips[side] = null;
      }
      this.wasGrip[side] = gripping;
    }
    for (const vine of this.vines) vine.step(dt);
    for (let side = 0; side < 2; side++) {
      const grip = this.grips[side];
      this.anchors[side] = grip ? grip.vine.pointAt(grip.along, grip.point) : null;
    }
    return this.anchors;
  }

  tryGrab(side, position, carry) {
    let best = null;
    for (const vine of this.vines) {
      const { along, distance } = vine.closest(position);
      if (distance < 0.13 && (!best || distance < best.distance)) best = { vine, along, distance };
    }
    if (!best) return;
    if (best.vine.riders === 0) {
      const span = best.vine.bob.clone().sub(best.vine.anchor).normalize();
      best.vine.velocity.copy(carry).addScaledVector(span, -carry.dot(span));
    }
    best.vine.riders += 1;
    this.grips[side] = { vine: best.vine, along: best.along, point: new Vector3() };
  }

  holding(side) {
    return Boolean(this.grips[side]);
  }
}
