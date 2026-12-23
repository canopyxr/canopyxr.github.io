const LOOK_SPEED = 0.006;
const STICK_RANGE = 52;
const PITCH_LIMIT = 1.45;

const KEYS = [
  { label: 'JUMP', code: 'Space', area: 'pad' },
  { label: 'THROW', code: 'KeyQ', area: 'pad' },
  { label: 'RELOAD', code: 'KeyR', area: 'pad' },
  { label: 'GRENADE', code: 'KeyE', area: 'pad' },
  { label: 'MATCH', code: 'KeyB', area: 'modes' },
  { label: 'LEAVE', code: 'KeyX', area: 'modes' },
  { label: 'SERVE', code: 'KeyC', area: 'modes' },
  { label: 'ROCKET', code: 'KeyF', area: 'modes' },
  { label: 'MENU', code: 'Tab', area: 'modes' },
];

export function prefersTouch() {
  return window.matchMedia('(hover: none) and (pointer: coarse)').matches;
}

export class TouchControls {
  constructor(desk, root) {
    this.desk = desk;
    this.root = root;
    this.lookPointer = null;
    this.stickPointer = null;
    this.look = root.querySelector('.look');
    this.stick = root.querySelector('.stick');
    this.knob = root.querySelector('.knob');
    this.pad = root.querySelector('.pad');
    this.modes = root.querySelector('.modes');
    this.buildButtons();
    this.bindLook();
    this.bindStick();
    this.bindReset();
  }

  bindReset() {
    const releaseAll = () => {
      this.releaseStick();
      this.releaseLook();
      for (const element of this.root.querySelectorAll('button.down')) element.dispatchEvent(new Event('pointercancel'));
    };
    window.addEventListener('touchend', (event) => {
      if (event.touches.length === 0) releaseAll();
    });
    window.addEventListener('touchcancel', (event) => {
      if (event.touches.length === 0) releaseAll();
    });
    window.addEventListener('blur', releaseAll);
    document.addEventListener('visibilitychange', releaseAll);
  }

  releaseStick() {
    this.stickPointer = null;
    this.knob.style.transform = '';
    this.desk.stick.set(0, 0);
  }

  releaseLook() {
    this.lookPointer = null;
    this.desk.cursorDown = false;
  }

  show(on) {
    this.root.hidden = !on;
    document.body.classList.toggle('touching', on);
  }

  seat(on) {
    this.root.classList.toggle('seated', on);
  }

  button(label, area) {
    const element = document.createElement('button');
    element.type = 'button';
    element.textContent = label;
    (area === 'modes' ? this.modes : this.pad).append(element);
    return element;
  }

  press(element, down, up) {
    element.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      element.setPointerCapture(event.pointerId);
      element.classList.add('down');
      down();
    });
    const release = () => {
      if (!element.classList.contains('down')) return;
      element.classList.remove('down');
      up?.();
    };
    element.addEventListener('pointerup', release);
    element.addEventListener('pointercancel', release);
    element.addEventListener('lostpointercapture', release);
  }

  buildButtons() {
    const { desk } = this;
    const use = this.button('USE', 'pad');
    use.classList.add('big');
    this.press(use, () => {
      desk.leftDown = true;
      desk.leftClicks += 1;
    }, () => {
      desk.leftDown = false;
    });
    const grab = this.button('GRAB', 'pad');
    grab.classList.add('big');
    this.press(grab, () => {
      desk.rightClicks += 1;
    });
    const run = this.button('RUN', 'pad');
    this.press(run, () => {
      desk.running = !desk.running;
      run.classList.toggle('on', desk.running);
    });
    for (const key of KEYS) {
      const element = this.button(key.label, key.area);
      this.press(element, () => {
        if (!desk.keys.has(key.code)) desk.taps.add(key.code);
        desk.keys.add(key.code);
      }, () => {
        desk.keys.delete(key.code);
      });
    }
  }

  bindLook() {
    const { desk, look } = this;
    const aimCursor = (event) => {
      const bounds = desk.element.getBoundingClientRect();
      desk.mouse.set(((event.clientX - bounds.left) / bounds.width) * 2 - 1, -((event.clientY - bounds.top) / bounds.height) * 2 + 1);
    };
    look.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      look.setPointerCapture(event.pointerId);
      this.lookPointer = { id: event.pointerId, x: event.clientX, y: event.clientY };
      if (desk.cursor) {
        aimCursor(event);
        desk.cursorDown = true;
      }
    });
    look.addEventListener('pointermove', (event) => {
      const pointer = this.lookPointer;
      if (!pointer || pointer.id !== event.pointerId) return;
      if (desk.cursor) {
        aimCursor(event);
        return;
      }
      desk.yawDelta -= (event.clientX - pointer.x) * LOOK_SPEED;
      desk.pitch = Math.max(-PITCH_LIMIT, Math.min(PITCH_LIMIT, desk.pitch - (event.clientY - pointer.y) * LOOK_SPEED));
      pointer.x = event.clientX;
      pointer.y = event.clientY;
    });
    const release = (event) => {
      if (this.lookPointer?.id === event.pointerId) this.releaseLook();
    };
    look.addEventListener('pointerup', release);
    look.addEventListener('pointercancel', release);
    look.addEventListener('lostpointercapture', release);
  }

  bindStick() {
    const { desk, stick, knob } = this;
    const steer = (event) => {
      const bounds = stick.getBoundingClientRect();
      let dx = event.clientX - (bounds.left + bounds.width / 2);
      let dy = event.clientY - (bounds.top + bounds.height / 2);
      const length = Math.hypot(dx, dy);
      if (length > STICK_RANGE) {
        dx *= STICK_RANGE / length;
        dy *= STICK_RANGE / length;
      }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      desk.stick.set(dx / STICK_RANGE, dy / STICK_RANGE);
    };
    stick.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      stick.setPointerCapture(event.pointerId);
      this.stickPointer = event.pointerId;
      steer(event);
    });
    stick.addEventListener('pointermove', (event) => {
      if (event.pointerId === this.stickPointer) steer(event);
    });
    const release = (event) => {
      if (event.pointerId === this.stickPointer) this.releaseStick();
    };
    stick.addEventListener('pointerup', release);
    stick.addEventListener('pointercancel', release);
    stick.addEventListener('lostpointercapture', release);
  }
}
