import { Vector2, Vector3, Quaternion, Euler } from 'three';

const LOOK_SPEED = 0.0022;
const KEY_TURN = 2.2;
const PITCH_LIMIT = 1.45;
const WALK = 3.6;
export const RUN = 6;
const JUMP = 7;
const JAB_TIME = 0.22;
const STICK_DEAD = 0.12;
const MAX_MOVE = 200;
const EDGE = 0.06;
const REST = [new Vector3(-0.2, -0.27, -0.3), new Vector3(0.2, -0.24, -0.36)];
const OPEN = { thumb: 0.3, index: 0.3, grip: 0.3 };
const FIST = { thumb: 1, index: 1, grip: 1 };
const POINT = { thumb: 0.8, index: 0, grip: 1 };
const GRIP_TURN = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);

export class DeskControls {
  constructor(element) {
    this.element = element;
    this.active = false;
    this.free = false;
    this.cursor = false;
    this.cursorDown = false;
    this.mouse = new Vector2();
    this.touch = false;
    this.stick = new Vector2();
    this.running = false;
    this.outside = true;
    this.pointerX = 0.5;
    this.onChange = null;
    this.pitch = 0;
    this.yawDelta = 0;
    this.keys = new Set();
    this.taps = new Set();
    this.leftDown = false;
    this.leftClicks = 0;
    this.rightClicks = 0;
    this.grip = false;
    this.jab = 0;
    this.jabTarget = new Vector3();
    this.jabCurl = FIST;
    this.reachTarget = null;
    this.headTurn = new Quaternion();
    this.states = [0, 1].map(() => ({
      local: new Vector3(), turn: new Quaternion(), aim: new Quaternion(), squeeze: 0, trigger: 0,
      thumb: false, menu: false, back: false, special: false, stickX: 0, curl: OPEN,
    }));
    document.addEventListener('keydown', (event) => {
      if (!this.engaged) return;
      if (this.free && event.code === 'Escape') {
        this.setFree(false);
        return;
      }
      if (!this.keys.has(event.code)) this.taps.add(event.code);
      this.keys.add(event.code);
      if (event.code === 'Space' || event.code === 'Tab' || event.code.startsWith('Arrow')) event.preventDefault();
    });
    document.addEventListener('keyup', (event) => this.keys.delete(event.code));
    document.addEventListener('mousemove', (event) => {
      if (!this.engaged) return;
      if (this.cursor) {
        const bounds = this.element.getBoundingClientRect();
        this.mouse.set(((event.clientX - bounds.left) / bounds.width) * 2 - 1, -((event.clientY - bounds.top) / bounds.height) * 2 + 1);
        return;
      }
      if (this.free) {
        const bounds = this.element.getBoundingClientRect();
        this.pointerX = (event.clientX - bounds.left) / bounds.width;
        if (this.outside) {
          this.outside = false;
          return;
        }
      }
      if (Math.abs(event.movementX) > MAX_MOVE || Math.abs(event.movementY) > MAX_MOVE) return;
      this.yawDelta -= event.movementX * LOOK_SPEED;
      this.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, this.pitch - event.movementY * LOOK_SPEED));
    });
    document.addEventListener('pointerlockerror', () => this.setFree(true));
    document.documentElement.addEventListener('mouseleave', () => {
      this.outside = true;
      this.pointerX = 0.5;
    });
    element.addEventListener('mousedown', (event) => {
      if (this.cursor) {
        if (event.button === 0) this.cursorDown = true;
        return;
      }
      if (!this.engaged) {
        if (this.active) this.lock();
        return;
      }
      if (event.button === 0) {
        this.leftDown = true;
        this.leftClicks += 1;
      }
      if (event.button === 2) this.rightClicks += 1;
    });
    document.addEventListener('mouseup', (event) => {
      if (event.button === 0) {
        this.leftDown = false;
        this.cursorDown = false;
      }
    });
    element.addEventListener('contextmenu', (event) => event.preventDefault());
  }

  get locked() {
    return this.touch || document.pointerLockElement === this.element;
  }

  get engaged() {
    return this.locked || this.free || this.cursor;
  }

  setCursor(on) {
    if (this.cursor === on) return;
    this.cursor = on;
    this.cursorDown = false;
    this.leftDown = false;
    if (on && this.locked) document.exitPointerLock();
    if (on) this.setFree(false);
    this.onChange?.();
  }

  setFree(free) {
    if (this.free === free) return;
    this.free = free;
    this.outside = true;
    this.onChange?.();
  }

  lock() {
    if (this.touch) return;
    let request;
    try {
      request = this.element.requestPointerLock({ unadjustedMovement: true });
    } catch {
      this.setFree(true);
      return;
    }
    request?.catch?.((error) => {
      if (error?.name !== 'NotSupportedError') {
        this.setFree(true);
        return;
      }
      this.element.requestPointerLock()?.catch?.(() => this.setFree(true));
    });
  }

  tapped(code) {
    const hit = this.taps.has(code);
    this.taps.delete(code);
    return hit;
  }

  takeYaw() {
    const delta = this.yawDelta;
    this.yawDelta = 0;
    return delta;
  }

  takeClicks() {
    const clicks = { left: this.leftClicks, right: this.rightClicks };
    this.leftClicks = 0;
    this.rightClicks = 0;
    return clicks;
  }

  look(headLocal, dt) {
    let turn = (this.keys.has('ArrowLeft') ? 1 : 0) - (this.keys.has('ArrowRight') ? 1 : 0);
    if (this.free && !this.outside) {
      if (this.pointerX < EDGE) turn += 1;
      if (this.pointerX > 1 - EDGE) turn -= 1;
    }
    const tilt = (this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('ArrowDown') ? 1 : 0);
    this.yawDelta += turn * KEY_TURN * dt;
    this.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, this.pitch + tilt * KEY_TURN * dt));
    headLocal.set(0, 1.6, 0);
    this.headTurn.setFromEuler(new Euler(this.pitch, 0, 0, 'YXZ'));
    return this.headTurn;
  }

  walk(yaw, grounded, velocity) {
    const forward = (this.keys.has('KeyW') ? 1 : 0) - (this.keys.has('KeyS') ? 1 : 0);
    const strafe = (this.keys.has('KeyD') ? 1 : 0) - (this.keys.has('KeyA') ? 1 : 0);
    const sprint = this.running || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const speed = sprint ? RUN : WALK;
    const tilt = Math.min(1, this.stick.length());
    let move;
    if (tilt > STICK_DEAD) {
      move = new Vector3(this.stick.x, 0, this.stick.y).normalize().multiplyScalar(speed * tilt);
    } else {
      move = new Vector3(strafe, 0, -forward);
      if (move.lengthSq() > 0) move.normalize().multiplyScalar(speed);
    }
    move.applyAxisAngle(new Vector3(0, 1, 0), yaw);
    const blend = grounded ? 1 : 0.08;
    velocity.x += (move.x - velocity.x) * blend;
    velocity.z += (move.z - velocity.z) * blend;
    if (grounded && this.tapped('Space')) velocity.y = JUMP;
    else this.taps.delete('Space');
  }

  startJab(target, curl) {
    this.jab = JAB_TIME;
    this.jabTarget.copy(target);
    this.jabCurl = curl;
  }

  reach(target) {
    this.reachTarget = target ? target.clone() : null;
  }

  hands(dt, headLocal, held) {
    const [left, right] = this.states;
    for (const side of [0, 1]) {
      const state = this.states[side];
      state.local.copy(REST[side]).applyQuaternion(this.headTurn).add(headLocal);
      state.aim.copy(this.headTurn);
      state.turn.copy(this.headTurn).multiply(GRIP_TURN);
      state.squeeze = 0;
      state.trigger = 0;
      state.curl = OPEN;
    }
    if (this.jab > 0) {
      this.jab = Math.max(0, this.jab - dt);
      const phase = 1 - this.jab / JAB_TIME;
      const amount = Math.sin(phase * Math.PI);
      right.local.lerp(this.jabTarget, amount);
      right.curl = this.jabCurl;
    }
    if (this.reachTarget) {
      right.local.copy(this.reachTarget);
      this.reachTarget = null;
    }
    right.squeeze = this.grip ? 1 : 0;
    right.trigger = this.leftDown && held ? 1 : 0;
    if (this.grip) right.curl = FIST;
    right.back = this.keys.has('KeyX');
    left.thumb = this.keys.has('KeyC');
    left.menu = this.keys.has('KeyB');
    left.special = this.keys.has('KeyF');
    return this.states;
  }
}

export { POINT, FIST };
