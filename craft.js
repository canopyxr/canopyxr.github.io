import { Mesh, CylinderGeometry, MeshLambertMaterial, CanvasTexture, SRGBColorSpace, Vector3 } from 'three';

const FONT = '"Courier New", monospace';
const UP = new Vector3(0, 1, 0);

export function lambert(color) {
  return new MeshLambertMaterial({ color, flatShading: true });
}

export function piece(parent, geometry, material, x, y, z) {
  const mesh = new Mesh(geometry, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

export function labelTexture(text, size, width, height, background = '#0d0d0d') {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  context.fillStyle = background;
  context.fillRect(0, 0, width, height);
  context.fillStyle = '#f4f2ec';
  context.font = `bold ${size}px ${FONT}`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(text, width / 2, height / 2, width - 24);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function span(mesh, from, to) {
  const direction = to.clone().sub(from);
  const length = Math.max(direction.length(), 1e-4);
  mesh.position.copy(from);
  mesh.scale.set(1, length, 1);
  mesh.quaternion.setFromUnitVectors(UP, direction.divideScalar(length));
}

export function limb(scene, material, radius) {
  const geometry = new CylinderGeometry(radius, radius, 1, 6);
  geometry.translate(0, 0.5, 0);
  const mesh = new Mesh(geometry, material);
  scene.add(mesh);
  return mesh;
}
