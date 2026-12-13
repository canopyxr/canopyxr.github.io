import * as CANNON from 'cannon-es';
import {
  Group, Mesh, BoxGeometry, CylinderGeometry, ConeGeometry, PlaneGeometry, MeshLambertMaterial, MeshBasicMaterial,
  CanvasTexture, SRGBColorSpace, Vector3, Quaternion, Matrix4,
} from 'three';
import { BoxCollider } from './physics.js';

const WIDTH = 2.2;
const HEIGHT = 1.1;
const CENTER_Y = 1.5;
const FRAME = 0.04;
const DEPTH = 0.05;
const FACE = DEPTH / 2 + 0.002;
const PIXELS_X = 1024;
const PIXELS_Y = 512;
const PAPER = '#f4f3ee';
const INK = [0x1d1f22, 0xd23b2b, 0x2f6fd0, 0x2f9e4f];
const MARKER_WIDTH = 5;
const ERASER_WIDTH = 46;
const PRESS_DEPTH = 0.12;
const TOUCH_GAP = 0.008;
const TRAY_Y = CENTER_Y - HEIGHT / 2 - FRAME / 2 - 0.035;
const LEG_X = WIDTH / 2 - 0.15;
const UP = new Vector3(0, 1, 0);
const LYING = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2);
const MARKER_TIP = new Vector3(0, 0.082, 0);
const ERASER_FACE = new Vector3(0, -0.024, 0);
const GRIP_TILT = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -1.25);
const ERASER_GRIP = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2);

function lambert(color) {
  return new MeshLambertMaterial({ color, flatShading: true });
}

function piece(parent, material, w, h, d, x, y, z) {
  const mesh = new Mesh(new BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function cssColor(hex) {
  return `#${hex.toString(16).padStart(6, '0')}`;
}

function buildMarker(color) {
  const group = new Group();
  const ink = lambert(color);
  const barrel = new Mesh(new CylinderGeometry(0.012, 0.012, 0.12, 10), lambert(0xe8e6df));
  group.add(barrel);
  const cap = new Mesh(new CylinderGeometry(0.0125, 0.0125, 0.03, 10), ink);
  cap.position.y = -0.055;
  group.add(cap);
  const band = new Mesh(new CylinderGeometry(0.0128, 0.0128, 0.012, 10), ink);
  band.position.y = 0.025;
  group.add(band);
  const tip = new Mesh(new ConeGeometry(0.008, 0.022, 8), ink);
  tip.position.y = 0.071;
  group.add(tip);
  return group;
}

function buildEraser() {
  const group = new Group();
  piece(group, lambert(0x2c3034), 0.13, 0.03, 0.055, 0, 0.006, 0);
  piece(group, lambert(0x9a9c98), 0.126, 0.014, 0.052, 0, -0.016, 0);
  return group;
}

export class Whiteboard {
  constructor(scene, world, toys, { position, yaw }) {
    this.toys = toys;
    this.root = new Group();
    this.root.position.copy(position);
    this.root.rotation.y = yaw;
    scene.add(this.root);
    this.turn = new Quaternion().setFromAxisAngle(UP, yaw);
    this.canvas = document.createElement('canvas');
    this.canvas.width = PIXELS_X;
    this.canvas.height = PIXELS_Y;
    this.context = this.canvas.getContext('2d');
    this.context.lineCap = 'round';
    this.context.lineJoin = 'round';
    this.texture = new CanvasTexture(this.canvas);
    this.texture.colorSpace = SRGBColorSpace;
    this.wipe();
    this.build(world);
    this.root.updateMatrixWorld(true);
    this.inverse = new Matrix4().copy(this.root.matrixWorld).invert();
    this.addTools();
    toys.addButton(this.toWorld(new Vector3(LEG_X + 0.03, 0.86, 0.19)), () => this.clear());
  }

  build(world) {
    const frame = lambert(0x9aa0a4);
    const dark = lambert(0x4a4f54);
    const board = this.root;
    piece(board, lambert(0xdedcd5), WIDTH, HEIGHT, DEPTH, 0, CENTER_Y, 0);
    const face = new Mesh(new PlaneGeometry(WIDTH, HEIGHT), new MeshBasicMaterial({ map: this.texture }));
    face.position.set(0, CENTER_Y, FACE);
    board.add(face);
    piece(board, frame, WIDTH + FRAME * 2, FRAME, DEPTH + 0.01, 0, CENTER_Y + HEIGHT / 2 + FRAME / 2, 0);
    piece(board, frame, WIDTH + FRAME * 2, FRAME, DEPTH + 0.01, 0, CENTER_Y - HEIGHT / 2 - FRAME / 2, 0);
    piece(board, frame, FRAME, HEIGHT, DEPTH + 0.01, -WIDTH / 2 - FRAME / 2, CENTER_Y, 0);
    piece(board, frame, FRAME, HEIGHT, DEPTH + 0.01, WIDTH / 2 + FRAME / 2, CENTER_Y, 0);
    piece(board, frame, 1.7, 0.012, 0.1, 0, TRAY_Y, 0.075);
    piece(board, frame, 1.7, 0.03, 0.01, 0, TRAY_Y + 0.015, 0.12);
    const legHeight = CENTER_Y - HEIGHT / 2;
    for (const x of [-LEG_X, LEG_X]) {
      piece(board, dark, 0.05, legHeight, 0.05, x, legHeight / 2, -0.05);
      piece(board, dark, 0.06, 0.05, 0.7, x, 0.025, -0.05);
    }
    piece(board, dark, 0.05, 0.86, 0.05, LEG_X + 0.03, 0.43, 0.19);
    piece(board, frame, 0.2, 0.02, 0.2, LEG_X + 0.03, 0.85, 0.19);

    const colliders = [
      [new Vector3(0, CENTER_Y, 0), new Vector3(WIDTH + FRAME * 2, HEIGHT + FRAME * 2, DEPTH + 0.01)],
      [new Vector3(0, TRAY_Y, 0.075), new Vector3(1.7, 0.012, 0.1)],
      [new Vector3(0, TRAY_Y + 0.015, 0.12), new Vector3(1.7, 0.03, 0.01)],
      [new Vector3(LEG_X + 0.03, 0.43, 0.19), new Vector3(0.2, 0.86, 0.2)],
      ...[-LEG_X, LEG_X].map((x) => [new Vector3(x, legHeight / 2, -0.05), new Vector3(0.06, legHeight, 0.7)]),
    ];
    for (const [center, size] of colliders) {
      const collider = world.add(new BoxCollider(this.toWorld(center), size, this.turn, 'wood'));
      this.toys.addStatic(collider);
    }
  }

  addTools() {
    const turn = this.turn.clone().multiply(LYING);
    INK.forEach((color, index) => {
      this.toys.add({
        name: 'marker',
        mesh: buildMarker(color),
        shape: new CANNON.Cylinder(0.013, 0.013, 0.16, 8),
        mass: 0.05,
        position: this.toWorld(new Vector3(-0.7 + index * 0.18, TRAY_Y + 0.019, 0.07)),
        quaternion: turn,
        hold: 'fixed',
        grip: { offset: new Vector3(-0.033, 0, -0.03), turn: GRIP_TILT },
        grabRadius: 0.1,
        behavior: this.tool(MARKER_TIP, cssColor(color), MARKER_WIDTH),
        docked: true,
        respawnAfter: 40,
        tag: 'board',
        sound: 'plastic',
      });
    });
    this.toys.add({
      name: 'eraser',
      mesh: buildEraser(),
      shape: new CANNON.Box(new CANNON.Vec3(0.065, 0.023, 0.028)),
      mass: 0.08,
      position: this.toWorld(new Vector3(0.6, TRAY_Y + 0.03, 0.07)),
      quaternion: this.turn.clone(),
      hold: 'fixed',
      grip: { offset: new Vector3(-0.03, 0, -0.045), turn: ERASER_GRIP },
      grabRadius: 0.11,
      behavior: this.tool(ERASER_FACE, PAPER, ERASER_WIDTH),
      docked: true,
      respawnAfter: 40,
      tag: 'board',
      sound: 'light',
    });
  }

  tool(tip, color, width) {
    const board = this;
    return {
      tip,
      last: null,
      whileHeld(item, hand, side) {
        item.mesh.updateMatrixWorld();
        const point = board.pixel(tip.clone().applyMatrix4(item.mesh.matrixWorld));
        if (!point) {
          this.last = null;
          return undefined;
        }
        if (!this.last) board.toys.haptic(side, 0.15, 12);
        board.stroke(this.last || point, point, color, width);
        this.last = point;
        return undefined;
      },
      release() {
        this.last = null;
      },
    };
  }

  toWorld(local) {
    return local.clone().applyQuaternion(this.turn).add(this.root.position);
  }

  pixel(worldPoint) {
    const local = worldPoint.clone().applyMatrix4(this.inverse);
    const gap = local.z - FACE;
    if (gap > TOUCH_GAP || gap < -PRESS_DEPTH) return null;
    const x = local.x / WIDTH + 0.5;
    const y = 0.5 - (local.y - CENTER_Y) / HEIGHT;
    if (x < 0 || x > 1 || y < 0 || y > 1) return null;
    return { x: x * PIXELS_X, y: y * PIXELS_Y };
  }

  hit(origin, direction, reach) {
    const normal = new Vector3(0, 0, 1).applyQuaternion(this.turn);
    const facePoint = this.toWorld(new Vector3(0, CENTER_Y, FACE));
    const facing = direction.dot(normal);
    if (facing > -0.05) return null;
    const distance = facePoint.clone().sub(origin).dot(normal) / facing;
    if (distance < 0 || distance > reach) return null;
    const point = origin.clone().addScaledVector(direction, distance);
    return this.pixel(point) ? { point, normal } : null;
  }

  stroke(from, to, color, width) {
    const { context } = this;
    context.strokeStyle = color;
    context.lineWidth = width;
    context.beginPath();
    context.moveTo(from.x, from.y);
    context.lineTo(to.x + (from === to ? 0.01 : 0), to.y);
    context.stroke();
    this.texture.needsUpdate = true;
  }

  wipe() {
    this.context.fillStyle = PAPER;
    this.context.fillRect(0, 0, PIXELS_X, PIXELS_Y);
    this.texture.needsUpdate = true;
  }

  clear() {
    this.wipe();
    this.toys.reset('board');
  }
}
