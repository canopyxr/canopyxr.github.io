import { Group, Mesh, CylinderGeometry, MeshLambertMaterial, MeshBasicMaterial, SpotLight, Object3D } from 'three';

const BEAM_ANGLE = 0.5;
const BEAM_SOFTNESS = 0.7;
const BEAM_REACH = 26;
const BEAM_DECAY = 1.6;
const BEAM_POWER = 40;

export class Flashlight {
  constructor(scene) {
    this.group = new Group();
    this.group.visible = false;
    scene.add(this.group);
    const body = new MeshLambertMaterial({ color: 0x1d1f21 });
    const grip = new MeshLambertMaterial({ color: 0x3a3d40 });
    const tube = new Mesh(new CylinderGeometry(0.018, 0.018, 0.16, 12), body);
    tube.rotation.x = Math.PI / 2;
    tube.position.z = 0.02;
    this.group.add(tube);
    const head = new Mesh(new CylinderGeometry(0.03, 0.02, 0.05, 14), grip);
    head.rotation.x = Math.PI / 2;
    head.position.z = -0.08;
    this.group.add(head);
    const lens = new Mesh(new CylinderGeometry(0.027, 0.027, 0.004, 14), new MeshBasicMaterial({ color: 0xfff4d6 }));
    lens.rotation.x = Math.PI / 2;
    lens.position.z = -0.106;
    this.group.add(lens);
    this.beam = new SpotLight(0xfff1d8, BEAM_POWER, BEAM_REACH, BEAM_ANGLE, BEAM_SOFTNESS, BEAM_DECAY);
    this.beam.position.set(0, 0, -0.1);
    this.target = new Object3D();
    this.target.position.set(0, 0, -5);
    this.group.add(this.beam, this.target);
    this.beam.target = this.target;
    this.beam.visible = false;
  }

  set on(value) {
    this.group.visible = value;
    this.beam.visible = value;
  }

  hold(position, turn) {
    this.group.position.copy(position);
    this.group.quaternion.copy(turn);
  }

  aimFrom(head, turn, offset) {
    this.hold(head.clone().add(offset.clone().applyQuaternion(turn)), turn);
  }
}
