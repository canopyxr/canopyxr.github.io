import {
  Group, Mesh, LatheGeometry, SphereGeometry, ConeGeometry, CylinderGeometry, BoxGeometry, ExtrudeGeometry, Shape,
  MeshLambertMaterial, MeshBasicMaterial, CanvasTexture, SRGBColorSpace, RepeatWrapping, Vector2, Vector3, Matrix4,
} from 'three';
import { piece, span } from './craft.js';
import { makeHit } from './physics.js';
import { sweepWalk, MONSTER_SIZE } from './creature.js';

const SHOULDER = new Vector3(0.2, 1.5, -0.01);

const POSES = {
  weep: {
    left: { elbow: new Vector3(0.17, 1.28, -0.2), hand: new Vector3(0.05, 1.7, -0.15), palm: new Vector3(0, 0, 1) },
    right: { elbow: new Vector3(0.17, 1.27, -0.21), hand: new Vector3(0.04, 1.68, -0.16), palm: new Vector3(0, 0, 1) },
    head: [-0.35, 0], wings: 0, snarl: false,
  },
  reach: {
    left: { elbow: new Vector3(0.24, 1.42, -0.3), hand: new Vector3(0.2, 1.4, -0.6), palm: new Vector3(0, -1, 0) },
    right: { elbow: new Vector3(0.25, 1.36, -0.28), hand: new Vector3(0.24, 1.26, -0.58), palm: new Vector3(0, -1, 0) },
    head: [0.05, 0.12], wings: 0.45, snarl: true,
  },
  claw: {
    left: { elbow: new Vector3(0.22, 1.3, -0.3), hand: new Vector3(0.14, 1.22, -0.6), palm: new Vector3(0, -1, 0) },
    right: { elbow: new Vector3(0.3, 1.78, -0.12), hand: new Vector3(0.3, 2.02, -0.36), palm: new Vector3(0, 0, -1) },
    head: [0.12, -0.28], wings: 1, snarl: true,
  },
};

function stoneTexture(seed) {
  let state = seed;
  const random = () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const context = canvas.getContext('2d');
  context.fillStyle = '#8e908a';
  context.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 5000; i++) {
    const shade = 110 + random() * 60;
    context.fillStyle = `rgba(${shade}, ${shade + 2}, ${shade - 4}, 0.35)`;
    context.fillRect(random() * 512, random() * 512, 1 + random() * 3, 1 + random() * 3);
  }
  for (let i = 0; i < 26; i++) {
    const x = random() * 512;
    const y = random() * 512;
    const size = 20 + random() * 60;
    const grime = context.createRadialGradient(x, y, 0, x, y, size);
    grime.addColorStop(0, 'rgba(60, 60, 54, 0.35)');
    grime.addColorStop(1, 'rgba(60, 60, 54, 0)');
    context.fillStyle = grime;
    context.fillRect(x - size, y - size, size * 2, size * 2);
  }
  for (let i = 0; i < 12; i++) {
    const x = random() * 512;
    const y = random() * 512;
    const size = 12 + random() * 34;
    const moss = context.createRadialGradient(x, y, 0, x, y, size);
    moss.addColorStop(0, 'rgba(78, 104, 52, 0.85)');
    moss.addColorStop(0.6, 'rgba(84, 110, 58, 0.5)');
    moss.addColorStop(1, 'rgba(84, 110, 58, 0)');
    context.fillStyle = moss;
    context.fillRect(x - size, y - size, size * 2, size * 2);
  }
  context.strokeStyle = 'rgba(34, 34, 30, 0.8)';
  for (let i = 0; i < 14; i++) {
    context.lineWidth = 1 + random() * 1.5;
    context.beginPath();
    let x = random() * 512;
    let y = random() * 512;
    context.moveTo(x, y);
    for (let step = 0; step < 6; step++) {
      x += (random() - 0.5) * 60;
      y += random() * 40;
      context.lineTo(x, y);
    }
    context.stroke();
  }
  return canvas;
}

export function stoneSkin() {
  const canvas = stoneTexture(17);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const bump = new CanvasTexture(canvas);
  for (const texture of [map, bump]) {
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
  }
  return {
    stone: new MeshLambertMaterial({ map, bumpMap: bump, bumpScale: 2 }),
    hollow: new MeshBasicMaterial({ color: 0x141412 }),
    tooth: new MeshLambertMaterial({ color: 0xb9b8ae }),
  };
}

function lathe(points, segments, folds, depth, top) {
  const geometry = new LatheGeometry(points.map(([r, y]) => new Vector2(r, y)), segments);
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const angle = Math.atan2(z, x);
    const fade = Math.max(0, 1 - y / top);
    const push = 1 + depth * fade * Math.sin(angle * folds + Math.sin(y * 7) * 0.8);
    position.setXYZ(i, x * push, y, z * push);
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function buildAngelHead(skin) {
  const head = new Group();
  piece(head, new SphereGeometry(0.11, 20, 16), skin.stone, 0, 0, 0).scale.set(0.9, 1.08, 1);
  piece(head, new SphereGeometry(0.118, 20, 16), skin.stone, 0, 0.025, 0.03).scale.set(1, 1.02, 0.95);
  for (const side of [-1, 1]) {
    piece(head, new SphereGeometry(0.06, 12, 10), skin.stone, side * 0.085, -0.06, 0.04).scale.set(0.5, 1.6, 0.8);
    piece(head, new SphereGeometry(0.022, 10, 8), skin.hollow, side * 0.036, 0.02, -0.094).scale.set(1.3, 0.8, 0.5);
  }
  const nose = piece(head, new ConeGeometry(0.016, 0.05, 6), skin.stone, 0, -0.005, -0.104);
  nose.rotation.x = -0.4;
  const closed = piece(head, new BoxGeometry(0.035, 0.005, 0.01), skin.hollow, 0, -0.055, -0.098);
  const open = new Group();
  open.position.set(0, -0.06, -0.09);
  head.add(open);
  piece(open, new SphereGeometry(0.04, 14, 10), skin.hollow, 0, 0, 0).scale.set(1.1, 1, 0.45);
  for (let i = 0; i < 6; i++) {
    const x = -0.03 + i * 0.012;
    const upper = piece(open, new ConeGeometry(0.006, 0.026, 5), skin.tooth, x, 0.028, -0.012);
    upper.rotation.x = Math.PI;
    piece(open, new ConeGeometry(0.006, 0.022, 5), skin.tooth, x, -0.028, -0.012);
  }
  return { head, closed, open };
}

function wingShape() {
  const shape = new Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(0.08, 0.32, 0.32, 0.42, 0.42, 0.22);
  shape.bezierCurveTo(0.46, -0.2, 0.36, -0.9, 0.16, -1.36);
  shape.bezierCurveTo(0.12, -1.0, 0.06, -0.6, 0, -0.3);
  shape.lineTo(0, 0);
  return shape;
}

export class Angel {
  constructor(scene) {
    const skin = stoneSkin();
    this.skin = skin;
    this.root = new Group();
    this.root.visible = false;
    this.root.scale.setScalar(MONSTER_SIZE);
    scene.add(this.root);
    this.position = this.root.position;
    this.velocity = new Vector3();
    this.yaw = 0;
    this.hit = makeHit();
    this.second = makeHit();

    const robe = new Mesh(lathe([[0.37, 0], [0.35, 0.12], [0.3, 0.42], [0.24, 0.72], [0.19, 0.98], [0.17, 1.08]], 40, 9, 0.09, 1.1), skin.stone);
    this.root.add(robe);
    const torso = new Mesh(lathe([[0.17, 1.04], [0.19, 1.2], [0.205, 1.36], [0.185, 1.48], [0.12, 1.56], [0.05, 1.61]], 28, 5, 0.03, 1.6), skin.stone);
    torso.scale.z = 0.78;
    this.root.add(torso);
    piece(this.root, new CylinderGeometry(0.045, 0.05, 0.1, 10), skin.stone, 0, 1.63, 0);
    const { head, closed, open } = buildAngelHead(skin);
    head.position.set(0, 1.73, -0.01);
    this.root.add(head);
    this.head = head;
    this.mouth = { closed, open };

    const shape = wingShape();
    this.wings = [-1, 1].map((side) => {
      const wing = new Group();
      wing.position.set(side * 0.1, 1.52, 0.12);
      this.root.add(wing);
      for (const [scale, depth, offset] of [[1, 0.045, 0], [0.82, 0.04, 0.03], [0.62, 0.035, 0.06]]) {
        const layer = new Mesh(new ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2, curveSegments: 18 }), skin.stone);
        layer.scale.set(side * scale, scale, 1);
        layer.position.set(0, -offset * 2, offset);
        wing.add(layer);
      }
      return { side, wing };
    });

    this.arms = [-1, 1].map((side) => {
      const upper = new Mesh(new CylinderGeometry(0.042, 0.05, 1, 10).translate(0, 0.5, 0), skin.stone);
      const fore = new Mesh(new CylinderGeometry(0.032, 0.05, 1, 10).translate(0, 0.5, 0), skin.stone);
      const elbow = piece(this.root, new SphereGeometry(0.046, 10, 8), skin.stone, 0, 0, 0);
      this.root.add(upper, fore);
      const hand = new Group();
      this.root.add(hand);
      piece(hand, new BoxGeometry(0.075, 0.085, 0.028), skin.stone, 0, -0.04, 0);
      for (let i = 0; i < 4; i++) {
        piece(hand, new CylinderGeometry(0.008, 0.009, 0.075, 6), skin.stone, -0.027 + i * 0.018, -0.12 + Math.abs(i - 1.5) * 0.008, 0);
      }
      const thumb = piece(hand, new CylinderGeometry(0.009, 0.01, 0.06, 6), skin.stone, side * -0.045, -0.05, -0.012);
      thumb.rotation.z = side * 0.6;
      return { side, upper, fore, elbow, hand };
    });
    this.pose('weep');
  }

  pose(name) {
    const pose = POSES[name];
    this.current = name;
    for (const arm of this.arms) {
      const flip = new Vector3(arm.side, 1, 1);
      const spec = arm.side < 0 ? pose.left : pose.right;
      const shoulder = SHOULDER.clone().multiply(flip);
      const elbow = spec.elbow.clone().multiply(flip);
      const hand = spec.hand.clone().multiply(flip);
      span(arm.upper, shoulder, elbow);
      span(arm.fore, elbow, hand);
      arm.elbow.position.copy(elbow);
      arm.hand.position.copy(hand);
      const down = hand.clone().sub(elbow).normalize();
      const facing = spec.palm.clone().multiply(flip);
      facing.addScaledVector(down, -facing.dot(down)).normalize();
      const up = down.clone().negate();
      const across = new Vector3().crossVectors(up, facing);
      arm.hand.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(across, up, facing));
    }
    this.head.rotation.set(pose.head[0], 0, pose.head[1]);
    for (const { side, wing } of this.wings) wing.rotation.set(0, side * (0.3 + pose.wings * 0.7), -side * pose.wings * 0.25);
    this.mouth.closed.visible = !pose.snarl;
    this.mouth.open.visible = pose.snarl;
  }

  show(visible) {
    this.root.visible = visible;
  }

  place(point, yaw) {
    this.position.copy(point);
    this.velocity.set(0, 0, 0);
    this.yaw = yaw;
    this.root.rotation.y = yaw;
    this.show(true);
  }

  walk(dt, world, direction, speed) {
    return sweepWalk(this, dt, world, direction, speed);
  }

  face(point) {
    this.yaw = Math.atan2(-(point.x - this.position.x), -(point.z - this.position.z));
    this.root.rotation.y = this.yaw;
  }
}
