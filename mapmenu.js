import { Group, Mesh, BoxGeometry, PlaneGeometry, MeshBasicMaterial, Vector3 } from 'three';
import { BoxCollider } from './physics.js';
import { labelTexture } from './craft.js';
import { MAPS } from './maps.js';

const ROOM = new Vector3(-300, 0, -320);
const BUTTON_SPACING = 0.9;

export class MapMenu {
  constructor({ scene, world, sound }) {
    this.sound = sound;
    this.active = false;
    this.events = {};
    this.pressLock = true;
    this.room = new Group();
    this.room.position.copy(ROOM);
    this.room.visible = false;
    scene.add(this.room);
    const black = new MeshBasicMaterial({ color: 0x0a0a0a });
    const wall = (x, y, z, w, h, d) => {
      const mesh = new Mesh(new BoxGeometry(w, h, d), black);
      mesh.position.set(x, y, z);
      this.room.add(mesh);
      world.add(new BoxCollider(mesh.position.clone().add(ROOM), new Vector3(w, h, d), undefined, 'rock'));
    };
    wall(0, -0.5, 0, 6, 1, 6);
    wall(0, 4.15, 0, 6, 0.3, 6);
    wall(-3.15, 2, 0, 0.3, 4, 6);
    wall(3.15, 2, 0, 0.3, 4, 6);
    wall(0, 2, -3.15, 6, 4, 0.3);
    wall(0, 2, 3.15, 6, 4, 0.3);
    const edge = new MeshBasicMaterial({ color: 0x3a3d40 });
    this.pages = {};
    const addPage = (page, title, options) => {
      const heading = new Mesh(new PlaneGeometry(3.2, 0.45), new MeshBasicMaterial({ map: labelTexture(title, 64, 1024, 144) }));
      heading.position.set(0, 2.35, -2.99);
      this.room.add(heading);
      const choices = options.map(([value, label], index) => {
        const face = new MeshBasicMaterial({ map: labelTexture(label, 80, 512, 256, '#26292c') });
        const button = new Mesh(new BoxGeometry(0.7, 0.32, 0.08), [edge, edge, edge, edge, face, edge]);
        button.position.set((index - (options.length - 1) / 2) * BUTTON_SPACING, 1.7, -2.95);
        this.room.add(button);
        return { value, button, center: button.position.clone().add(ROOM), rest: -2.95 };
      });
      this.pages[page] = { heading, choices };
    };
    addPage('mode', 'Choose a mode', [['hunt', 'HUNT'], ['puzzles', 'PUZZLES']]);
    addPage('team', 'Play puzzles', [['solo', 'SOLO'], ['team', 'WITH TEAMMATES']]);
    addPage('tag', 'Choose a game', [['tag', 'TAG'], ['infection', 'INFECTION']]);
    addPage('map', 'Choose your map', Object.entries(MAPS).map(([key, map]) => [key, map.name]));
    addPage('lights', 'Lights?', [[false, 'NORMAL'], [true, 'LIGHTS OUT']]);
    this.showPage('mode');
  }

  showPage(name) {
    for (const [key, page] of Object.entries(this.pages)) {
      page.heading.visible = key === name;
      for (const choice of page.choices) choice.button.visible = key === name;
    }
    this.page = name;
    this.choices = this.pages[name].choices;
    this.pressLock = true;
  }

  open(page = 'mode') {
    this.active = true;
    this.room.visible = true;
    this.showPage(page);
    this.events.teleport = { spot: new Vector3(ROOM.x, 0, ROOM.z + 1.2), facing: 0 };
  }

  leave() {
    this.active = false;
    this.room.visible = false;
  }

  update(points) {
    const out = this.events;
    this.events = {};
    if (!this.active) return out;
    let touching = false;
    for (const choice of this.choices) {
      const pressed = points.some((point) => point && Math.abs(point.x - choice.center.x) < 0.35 && Math.abs(point.y - choice.center.y) < 0.16 && point.z - choice.center.z < 0.09);
      choice.button.position.z = choice.rest - (pressed ? 0.03 : 0);
      if (!pressed) continue;
      touching = true;
      if (this.pressLock) continue;
      this.sound.click();
      if (this.page === 'tag') {
        out.chosen = { tag: choice.value };
        return out;
      }
      if (this.page === 'mode') {
        this.mode = choice.value;
        this.team = false;
        this.showPage(this.mode === 'puzzles' ? 'team' : 'map');
        return out;
      }
      if (this.page === 'team') {
        this.team = choice.value === 'team';
        this.showPage('map');
        return out;
      }
      if (this.page === 'map') {
        this.map = choice.value;
        this.showPage('lights');
        return out;
      }
      out.chosen = { map: this.map, dark: choice.value, puzzles: this.mode === 'puzzles', team: this.team };
      return out;
    }
    if (!touching) this.pressLock = false;
    return out;
  }
}
