import { Vector3, Quaternion } from 'three';
import { REST_CURL } from './avatar.js';

const X_AXIS = new Vector3(1, 0, 0);
const Z_AXIS = new Vector3(0, 0, 1);
const MODEL_FROM_GRIP = new Quaternion().setFromAxisAngle(X_AXIS, -Math.PI / 2);
const PALM_FROM_WRIST = [
  new Quaternion().setFromAxisAngle(Z_AXIS, -Math.PI / 2),
  new Quaternion().setFromAxisAngle(Z_AXIS, Math.PI / 2),
];
const PALM_OFFSET = new Vector3(0, 0, -0.06);

function clamp01(value) {
  return Math.min(1, Math.max(0, value));
}

function reachCurl(joints, tip, base, open, closed) {
  const from = joints[base];
  const to = joints[tip];
  if (!from || !to || !from.visible || !to.visible) return 0;
  return clamp01((open - from.position.distanceTo(to.position)) / (open - closed));
}

function makeState() {
  return {
    local: new Vector3(),
    turn: new Quaternion(),
    aim: new Quaternion(),
    squeeze: 0,
    trigger: 0,
    thumb: false,
    menu: false,
    back: false,
    stickX: 0,
    curl: { ...REST_CURL },
    tracked: false,
  };
}

export class Inputs {
  constructor(renderer, rig) {
    this.slots = [null, null];
    this.states = [makeState(), makeState()];
    for (let i = 0; i < 2; i++) {
      const grip = renderer.xr.getControllerGrip(i);
      const ray = renderer.xr.getController(i);
      const hand = renderer.xr.getHand(i);
      rig.add(grip, ray, hand);
      grip.addEventListener('connected', (event) => {
        const side = event.data.handedness === 'left' ? 0 : 1;
        this.slots[side] = { grip, ray, hand, source: event.data };
      });
      grip.addEventListener('disconnected', () => {
        for (let side = 0; side < 2; side++) if (this.slots[side]?.grip === grip) this.slots[side] = null;
      });
    }
  }

  read() {
    return this.slots.map((slot, side) => {
      const state = this.states[side];
      if (!slot) return null;
      const tracked = slot.source.hand ? this.readHand(slot, side, state) : this.readController(slot, state, side);
      return tracked ? state : null;
    });
  }

  readController(slot, state, side) {
    const { grip, ray, source } = slot;
    if (!grip.visible) return false;
    state.local.copy(grip.position);
    state.turn.copy(grip.quaternion).multiply(MODEL_FROM_GRIP);
    state.aim.copy(ray.visible ? ray.quaternion : grip.quaternion);
    const buttons = source.gamepad?.buttons || [];
    const amount = (index, resting) => {
      const button = buttons[index];
      if (!button) return 0;
      return Math.max(button.value, button.pressed ? 1 : 0, button.touched ? resting : 0);
    };
    state.squeeze = buttons[1]?.value ?? 0;
    state.trigger = buttons[0]?.value ?? 0;
    state.thumb = Boolean(buttons[4]?.pressed || (side === 1 && buttons[5]?.pressed));
    state.menu = side === 0 && Boolean(buttons[5]?.pressed);
    state.back = side === 1 && Boolean(buttons[5]?.pressed);
    state.stickX = source.gamepad?.axes[2] ?? 0;
    state.curl.thumb = Math.max(REST_CURL.thumb, amount(3, 0.45), amount(4, 0.45), amount(5, 0.45));
    state.curl.index = Math.max(REST_CURL.index, amount(0, 0.3));
    state.curl.grip = Math.max(REST_CURL.grip, amount(1, 0.3));
    return true;
  }

  readHand(slot, side, state) {
    const { grip, hand } = slot;
    const { joints } = hand;
    const wrist = joints.wrist;
    if (grip.visible) {
      state.local.copy(grip.position);
      state.turn.copy(grip.quaternion);
    } else if (wrist?.visible) {
      state.turn.copy(wrist.quaternion).multiply(PALM_FROM_WRIST[side]);
      state.local.copy(PALM_OFFSET).applyQuaternion(wrist.quaternion).add(wrist.position);
    } else {
      return false;
    }
    state.aim.copy(state.turn);
    const index = reachCurl(joints, 'index-finger-tip', 'wrist', 0.165, 0.085);
    const middle = reachCurl(joints, 'middle-finger-tip', 'wrist', 0.175, 0.08);
    const ring = reachCurl(joints, 'ring-finger-tip', 'wrist', 0.165, 0.075);
    const thumb = reachCurl(joints, 'thumb-tip', 'index-finger-phalanx-proximal', 0.075, 0.025);
    state.trigger = index;
    state.squeeze = (middle + ring) / 2;
    state.thumb = false;
    state.menu = false;
    state.back = false;
    state.stickX = 0;
    state.curl.thumb = thumb;
    state.curl.index = index;
    state.curl.grip = state.squeeze;
    return true;
  }

  pulse(side, intensity, ms) {
    this.slots[side]?.source.gamepad?.hapticActuators?.[0]?.pulse(intensity, ms);
  }
}
