const PANNERS = 24;
const SCREAM_CLIP = 'lib/jumpscare.mp3';
const SCREAM_LEVEL = 0.8;

export class Sound {
  constructor(perches) {
    this.perches = perches;
    this.context = null;
    this.nextBird = 0;
  }

  start() {
    if (this.context) {
      this.context.resume();
      return;
    }
    const context = new AudioContext();
    this.context = context;
    this.master = context.createGain();
    this.master.gain.value = 0.9;
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -6;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.002;
    limiter.release.value = 0.15;
    this.master.connect(limiter).connect(context.destination);
    this.panners = Array.from({ length: PANNERS }, () => {
      const panner = new PannerNode(context, { panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 1.5, rolloffFactor: 1 });
      panner.connect(this.master);
      return panner;
    });
    this.nextPanner = 0;

    const length = context.sampleRate * 2;
    this.noise = context.createBuffer(1, length, context.sampleRate);
    const samples = this.noise.getChannelData(0);
    for (let i = 0; i < length; i++) samples[i] = Math.random() * 2 - 1;

    this.startWind();
    this.nextBird = context.currentTime + 2;
    this.loadClip(SCREAM_CLIP).then((clip) => { this.screamClip = clip; });
  }

  pause() {
    if (this.context) this.context.suspend();
  }

  startWind() {
    const context = this.context;
    const source = context.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 380;
    const gain = context.createGain();
    gain.gain.value = 0.05;

    const sweep = context.createOscillator();
    sweep.frequency.value = 0.07;
    const sweepDepth = context.createGain();
    sweepDepth.gain.value = 180;
    sweep.connect(sweepDepth).connect(filter.frequency);

    const swell = context.createOscillator();
    swell.frequency.value = 0.11;
    const swellDepth = context.createGain();
    swellDepth.gain.value = 0.025;
    swell.connect(swellDepth).connect(gain.gain);

    source.connect(filter).connect(gain).connect(this.master);
    source.start();
    sweep.start();
    swell.start();
  }

  listen(position, forward, up) {
    if (!this.context) return;
    const { listener, currentTime } = this.context;
    this.ear = position;
    if (listener.positionX) {
      listener.positionX.setValueAtTime(position.x, currentTime);
      listener.positionY.setValueAtTime(position.y, currentTime);
      listener.positionZ.setValueAtTime(position.z, currentTime);
      listener.forwardX.setValueAtTime(forward.x, currentTime);
      listener.forwardY.setValueAtTime(forward.y, currentTime);
      listener.forwardZ.setValueAtTime(forward.z, currentTime);
      listener.upX.setValueAtTime(up.x, currentTime);
      listener.upY.setValueAtTime(up.y, currentTime);
      listener.upZ.setValueAtTime(up.z, currentTime);
    } else {
      listener.setPosition(position.x, position.y, position.z);
      listener.setOrientation(forward.x, forward.y, forward.z, up.x, up.y, up.z);
    }
    if (this.context.currentTime > this.nextBird) {
      this.bird();
      this.nextBird = this.context.currentTime + 4 + Math.random() * 9;
    }
  }

  bird() {
    const context = this.context;
    const perch = this.perches[Math.floor(Math.random() * this.perches.length)];
    const panner = new PannerNode(context, {
      panningModel: 'HRTF', distanceModel: 'inverse', refDistance: 4, rolloffFactor: 1,
      positionX: perch.x, positionY: perch.y, positionZ: perch.z,
    });
    panner.connect(this.master);
    const base = 2300 + Math.random() * 1500;
    const notes = 2 + Math.floor(Math.random() * 4);
    let time = context.currentTime;
    for (let i = 0; i < notes; i++) {
      const tone = context.createOscillator();
      tone.type = 'sine';
      const pitch = base * (0.85 + Math.random() * 0.35);
      tone.frequency.setValueAtTime(pitch, time);
      tone.frequency.exponentialRampToValueAtTime(pitch * (1.2 + Math.random() * 0.3), time + 0.06);
      tone.frequency.exponentialRampToValueAtTime(pitch * 0.9, time + 0.11);
      const gain = context.createGain();
      gain.gain.setValueAtTime(0.0001, time);
      gain.gain.exponentialRampToValueAtTime(0.2, time + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.12);
      tone.connect(gain).connect(panner);
      tone.start(time);
      tone.stop(time + 0.13);
      time += 0.13 + Math.random() * 0.08;
    }
  }

  burst(time, pan, { frequency, type, q = 1, level, decay, rate = 1 }) {
    const context = this.context;
    const source = context.createBufferSource();
    source.buffer = this.noise;
    source.playbackRate.value = rate;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = q;
    const gain = context.createGain();
    gain.gain.setValueAtTime(level, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + decay);
    source.connect(filter).connect(gain).connect(pan);
    source.start(time, Math.random() * 1.5);
    source.stop(time + decay + 0.02);
  }

  ring(time, pan, frequency, level, decay, type = 'sine', drop = 1) {
    const context = this.context;
    const tone = context.createOscillator();
    tone.type = type;
    tone.frequency.setValueAtTime(frequency, time);
    if (drop !== 1) tone.frequency.exponentialRampToValueAtTime(frequency * drop, time + decay);
    const gain = context.createGain();
    gain.gain.setValueAtTime(level, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + decay);
    tone.connect(gain).connect(pan);
    tone.start(time);
    tone.stop(time + decay + 0.02);
  }

  tap(surface, side) {
    if (!this.context) return;
    const context = this.context;
    const time = context.currentTime;
    const pan = context.createStereoPanner();
    pan.pan.value = side === 0 ? -0.45 : 0.45;
    pan.connect(this.master);
    const vary = 0.9 + Math.random() * 0.2;

    if (surface === 'grass') {
      this.burst(time, pan, { frequency: 420 * vary, type: 'lowpass', level: 1.8, decay: 0.09 });
      this.burst(time, pan, { frequency: 3200 * vary, type: 'bandpass', q: 0.7, level: 0.2, decay: 0.07 });
      this.ring(time, pan, 85 * vary, 0.12, 0.08, 'sine', 0.7);
    } else if (surface === 'wood') {
      this.ring(time, pan, 190 * vary, 0.35, 0.13, 'triangle', 0.8);
      this.ring(time, pan, 430 * vary, 0.16, 0.08, 'sine', 0.9);
      this.burst(time, pan, { frequency: 1400 * vary, type: 'bandpass', q: 3, level: 0.25, decay: 0.03 });
    } else if (surface === 'metal') {
      this.ring(time, pan, 880 * vary, 0.08, 0.35);
      this.ring(time, pan, 1370 * vary, 0.05, 0.25);
      this.burst(time, pan, { frequency: 3000, type: 'highpass', level: 0.12, decay: 0.02 });
    } else {
      this.burst(time, pan, { frequency: 2600 * vary, type: 'bandpass', q: 2.5, level: 0.5, decay: 0.045 });
      this.ring(time, pan, 110 * vary, 0.3, 0.06, 'sine', 0.6);
    }
  }

  click() {
    if (!this.context) return;
    const time = this.context.currentTime;
    this.ring(time, this.master, 1400, 0.06, 0.05, 'square');
  }

  side(side) {
    const pan = this.context.createStereoPanner();
    pan.pan.value = side === 0 ? -0.35 : 0.35;
    pan.connect(this.master);
    return pan;
  }

  at(position) {
    const panner = this.panners[this.nextPanner];
    this.nextPanner = (this.nextPanner + 1) % PANNERS;
    const time = this.context.currentTime;
    panner.positionX.setValueAtTime(position.x, time);
    panner.positionY.setValueAtTime(position.y, time);
    panner.positionZ.setValueAtTime(position.z, time);
    return panner;
  }

  shot(kind, side) {
    if (!this.context) return;
    const time = this.context.currentTime;
    const out = this.side(side);
    if (kind === 'shotgun') {
      this.burst(time, out, { frequency: 4000, type: 'highpass', level: 0.6, decay: 0.04 });
      this.burst(time, out, { frequency: 600, type: 'lowpass', level: 2.4, decay: 0.35, rate: 0.45 });
      this.burst(time + 0.015, out, { frequency: 1200, type: 'bandpass', q: 0.7, level: 0.4, decay: 0.7, rate: 0.4 });
      this.ring(time, out, 52, 0.8, 0.3, 'sine', 0.5);
      return;
    }
    if (kind === 'rifle') {
      this.burst(time, out, { frequency: 6000, type: 'highpass', level: 0.8, decay: 0.025 });
      this.burst(time, out, { frequency: 1300, type: 'lowpass', level: 1.6, decay: 0.15, rate: 0.7 });
      this.burst(time + 0.008, out, { frequency: 2400, type: 'bandpass', q: 0.9, level: 0.3, decay: 0.35, rate: 0.6 });
      this.ring(time, out, 85, 0.5, 0.12, 'sine', 0.5);
      return;
    }
    this.burst(time, out, { frequency: 5000, type: 'highpass', level: 0.6, decay: 0.03 });
    this.burst(time, out, { frequency: 900, type: 'lowpass', level: 1.8, decay: 0.22, rate: 0.6 });
    this.burst(time + 0.01, out, { frequency: 1800, type: 'bandpass', q: 0.8, level: 0.35, decay: 0.5, rate: 0.5 });
    this.ring(time, out, 70, 0.6, 0.18, 'sine', 0.5);
  }

  mechanism(side, kind) {
    if (!this.context) return;
    const time = this.context.currentTime;
    const out = this.side(side);
    const snap = (delay, frequency, level) => {
      this.burst(time + delay, out, { frequency, type: 'bandpass', q: 4, level, decay: 0.025 });
      this.ring(time + delay, out, frequency * 0.5, level * 0.25, 0.04, 'square', 0.9);
    };
    if (kind === 'dry') snap(0, 3200, 0.35);
    if (kind === 'magOut') {
      snap(0, 2400, 0.4);
      this.burst(time + 0.02, out, { frequency: 1200, type: 'bandpass', q: 1.5, level: 0.25, decay: 0.12 });
    }
    if (kind === 'magIn') {
      this.burst(time, out, { frequency: 900, type: 'bandpass', q: 1.5, level: 0.3, decay: 0.06 });
      snap(0.05, 2000, 0.6);
    }
    if (kind === 'slideBack') {
      this.burst(time, out, { frequency: 2600, type: 'bandpass', q: 1.2, level: 0.25, decay: 0.08 });
      snap(0.07, 2800, 0.45);
    }
    if (kind === 'slideForward') {
      this.burst(time, out, { frequency: 2200, type: 'bandpass', q: 1.2, level: 0.2, decay: 0.05 });
      snap(0.04, 1900, 0.7);
    }
    if (kind === 'handleBack') {
      this.burst(time, out, { frequency: 1800, type: 'bandpass', q: 1.2, level: 0.3, decay: 0.1 });
      snap(0.09, 2300, 0.5);
    }
    if (kind === 'handleForward') {
      this.burst(time, out, { frequency: 1500, type: 'bandpass', q: 1.2, level: 0.25, decay: 0.05 });
      snap(0.035, 1500, 0.8);
    }
    if (kind === 'pumpBack') {
      this.burst(time, out, { frequency: 1100, type: 'bandpass', q: 1, level: 0.45, decay: 0.09 });
      snap(0.06, 1700, 0.6);
    }
    if (kind === 'pumpForward') {
      this.burst(time, out, { frequency: 1300, type: 'bandpass', q: 1, level: 0.4, decay: 0.07 });
      snap(0.05, 1300, 0.8);
    }
    if (kind === 'shellIn') {
      this.burst(time, out, { frequency: 800, type: 'bandpass', q: 1.5, level: 0.35, decay: 0.05 });
      snap(0.03, 2600, 0.35);
    }
  }

  impact(surface, position) {
    if (!this.context) return;
    const time = this.context.currentTime;
    const out = this.at(position);
    if (surface === 'grass') {
      this.burst(time, out, { frequency: 600, type: 'lowpass', level: 2.2, decay: 0.12 });
    } else if (surface === 'wood') {
      this.burst(time, out, { frequency: 1500, type: 'bandpass', q: 2, level: 1.2, decay: 0.05 });
      this.ring(time, out, 240, 0.5, 0.12, 'triangle', 0.7);
    } else if (surface === 'metal') {
      this.ring(time, out, 1900, 0.3, 0.4);
      this.ring(time, out, 2700, 0.2, 0.3);
    } else {
      this.burst(time, out, { frequency: 3500, type: 'bandpass', q: 2, level: 1.4, decay: 0.05 });
      this.burst(time, out, { frequency: 7000, type: 'highpass', level: 0.4, decay: 0.15 });
    }
  }

  clink(position, strength) {
    if (!this.context) return;
    const time = this.context.currentTime;
    const out = this.at(position);
    const pitch = 4200 + Math.random() * 1800;
    this.ring(time, out, pitch, 0.12 * strength, 0.12);
    this.ring(time, out, pitch * 1.5, 0.06 * strength, 0.08);
  }

  thud(position, strength) {
    if (!this.context) return;
    const time = this.context.currentTime;
    const out = this.at(position);
    this.burst(time, out, { frequency: 700, type: 'lowpass', level: 1.2 * strength, decay: 0.08 });
    this.ring(time, out, 160, 0.25 * strength, 0.06, 'triangle', 0.7);
  }

  boing(position) {
    if (!this.context) return;
    const time = this.context.currentTime;
    const out = this.at(position);
    const tone = this.context.createOscillator();
    tone.type = 'triangle';
    tone.frequency.setValueAtTime(140, time);
    tone.frequency.exponentialRampToValueAtTime(520, time + 0.18);
    tone.frequency.exponentialRampToValueAtTime(380, time + 0.35);
    const wobble = this.context.createOscillator();
    wobble.frequency.value = 18;
    const depth = this.context.createGain();
    depth.gain.value = 30;
    wobble.connect(depth).connect(tone.frequency);
    const gain = this.context.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(0.4, time + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.4);
    tone.connect(gain).connect(out);
    tone.start(time);
    wobble.start(time);
    tone.stop(time + 0.42);
    wobble.stop(time + 0.42);
  }

  splash(position, strength) {
    if (!this.context) return;
    const time = this.context.currentTime;
    const out = this.at(position);
    this.burst(time, out, { frequency: 900, type: 'lowpass', level: 1.6 * strength, decay: 0.25, rate: 0.7 });
    this.burst(time + 0.03, out, { frequency: 3500, type: 'bandpass', q: 0.6, level: 0.5 * strength, decay: 0.35 });
  }

  swish(position, strength) {
    if (!this.context) return;
    const time = this.context.currentTime;
    this.burst(time, this.at(position), { frequency: 700, type: 'bandpass', q: 0.8, level: 0.6 * strength, decay: 0.18, rate: 0.5 });
  }

  shotAt(position) {
    if (!this.context) return;
    const time = this.context.currentTime;
    const out = this.at(position);
    this.burst(time, out, { frequency: 5000, type: 'highpass', level: 0.5, decay: 0.03 });
    this.burst(time, out, { frequency: 900, type: 'lowpass', level: 1.6, decay: 0.2, rate: 0.6 });
    this.ring(time, out, 75, 0.4, 0.15, 'sine', 0.5);
  }

  hurt() {
    if (!this.context) return;
    const time = this.context.currentTime;
    this.burst(time, this.master, { frequency: 500, type: 'lowpass', level: 1.4, decay: 0.12 });
    this.ring(time, this.master, 120, 0.35, 0.18, 'square', 0.5);
  }

  chime(rising) {
    if (!this.context) return;
    const time = this.context.currentTime;
    const notes = rising ? [660, 880] : [880, 520];
    notes.forEach((pitch, index) => this.ring(time + index * 0.09, this.master, pitch, 0.12, 0.18, 'triangle'));
  }
  async loadClip(url) {
    if (!this.context) return null;
    const response = await fetch(url);
    return this.context.decodeAudioData(await response.arrayBuffer());
  }

  startLoop(clip, position, reach, fadeIn) {
    const context = this.context;
    const source = context.createBufferSource();
    source.buffer = clip;
    source.loop = true;
    source.loopStart = 0.05;
    source.loopEnd = clip.duration - 0.05;
    const panner = new PannerNode(context, { panningModel: 'HRTF', distanceModel: 'linear', refDistance: 1, maxDistance: reach, rolloffFactor: 1 });
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, context.currentTime);
    gain.gain.linearRampToValueAtTime(1, context.currentTime + fadeIn);
    source.connect(gain).connect(panner).connect(this.master);
    source.start(context.currentTime, 0.05);
    const loop = { source, panner, gain };
    this.moveLoop(loop, position);
    return loop;
  }

  moveLoop(loop, position) {
    const time = this.context.currentTime;
    loop.panner.positionX.setTargetAtTime(position.x, time, 0.05);
    loop.panner.positionY.setTargetAtTime(position.y, time, 0.05);
    loop.panner.positionZ.setTargetAtTime(position.z, time, 0.05);
  }

  setLoopLevel(loop, level) {
    loop.gain.gain.setTargetAtTime(level, this.context.currentTime, 0.04);
  }

  stopLoop(loop) {
    loop.source.stop();
    loop.panner.disconnect();
  }

  ping(position, closeness) {
    if (!this.context) return;
    const time = this.context.currentTime;
    const out = this.at(position);
    const pitch = 700 + closeness * 700;
    this.ring(time, out, pitch, 0.12 + closeness * 0.1, 0.12, 'sine');
    this.ring(time, out, pitch * 2, 0.03, 0.08, 'sine');
  }

  scream() {
    if (!this.context) return;
    const context = this.context;
    const time = context.currentTime;
    if (this.screamClip) {
      const source = context.createBufferSource();
      source.buffer = this.screamClip;
      const level = context.createGain();
      level.gain.value = SCREAM_LEVEL;
      source.connect(level).connect(this.master);
      source.start(time);
      return;
    }
    const shaper = context.createWaveShaper();
    const curve = new Float32Array(1024);
    for (let i = 0; i < curve.length; i++) {
      const x = (i / (curve.length - 1)) * 2 - 1;
      curve[i] = Math.tanh(x * 6);
    }
    shaper.curve = curve;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(0.9, time + 0.03);
    gain.gain.setValueAtTime(0.9, time + 0.9);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 1.5);
    shaper.connect(gain).connect(this.master);
    for (const [pitch, detune] of [[520, 0], [523, 12], [780, -9], [1040, 7]]) {
      const tone = context.createOscillator();
      tone.type = 'sawtooth';
      tone.detune.value = detune;
      tone.frequency.setValueAtTime(pitch * 0.7, time);
      tone.frequency.exponentialRampToValueAtTime(pitch * 1.35, time + 0.12);
      tone.frequency.exponentialRampToValueAtTime(pitch * 0.55, time + 1.5);
      const wobble = context.createOscillator();
      wobble.frequency.value = 23 + Math.random() * 8;
      const depth = context.createGain();
      depth.gain.value = pitch * 0.06;
      wobble.connect(depth).connect(tone.frequency);
      tone.connect(shaper);
      tone.start(time);
      wobble.start(time);
      tone.stop(time + 1.55);
      wobble.stop(time + 1.55);
    }
    this.burst(time, this.master, { frequency: 2400, type: 'bandpass', q: 0.6, level: 1.4, decay: 1.2 });
    this.burst(time, this.master, { frequency: 120, type: 'lowpass', level: 2.2, decay: 0.6 });
  }

  capture(position) {
    if (!this.context) return;
    const time = this.context.currentTime;
    const out = this.at(position);
    this.burst(time, out, { frequency: 2600, type: 'bandpass', q: 2.5, level: 1.3, decay: 0.045 });
    this.ring(time, out, 520, 0.3, 0.07, 'triangle', 0.75);
    this.burst(time + 0.07, out, { frequency: 900, type: 'lowpass', level: 0.7, decay: 0.07 });
  }

  check() {
    if (!this.context) return;
    const time = this.context.currentTime;
    for (const [pitch, delay] of [[784, 0], [1175, 0.11]]) {
      this.ring(time + delay, this.master, pitch, 0.07, 0.22, 'square');
      this.ring(time + delay, this.master, pitch * 2, 0.04, 0.15);
    }
  }

  crowd(position, strength, duration) {
    if (!this.context) return;
    const context = this.context;
    if (!this.crowdPanner) {
      this.crowdPanner = new PannerNode(context, { panningModel: 'equalpower', distanceModel: 'inverse', refDistance: 4, rolloffFactor: 1 });
      this.crowdPanner.connect(this.master);
    }
    const out = this.crowdPanner;
    const time = context.currentTime;
    out.positionX.setValueAtTime(position.x, time);
    out.positionY.setValueAtTime(position.y, time);
    out.positionZ.setValueAtTime(position.z, time);
    const roar = context.createBufferSource();
    roar.buffer = this.noise;
    roar.loop = true;
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 950;
    band.Q.value = 0.8;
    const level = 0.5 * strength;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.exponentialRampToValueAtTime(level, time + 0.35);
    gain.gain.setValueAtTime(level, time + duration * 0.6);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration);
    const sway = context.createOscillator();
    sway.frequency.value = 3.3;
    const swayDepth = context.createGain();
    swayDepth.gain.value = level * 0.25;
    sway.connect(swayDepth).connect(gain.gain);
    roar.connect(band).connect(gain).connect(out);
    roar.start(time, Math.random());
    roar.stop(time + duration + 0.05);
    sway.start(time);
    sway.stop(time + duration + 0.05);
    const claps = Math.round(duration * 14 * strength);
    for (let i = 0; i < claps; i++) {
      const at = time + Math.random() * duration * 0.85;
      this.burst(at, out, { frequency: 1500 + Math.random() * 1200, type: 'bandpass', q: 1.4, level: (0.5 + Math.random() * 0.5) * strength, decay: 0.035 });
    }
    const whistles = Math.round(strength * 3);
    for (let i = 0; i < whistles; i++) {
      this.ring(time + 0.2 + Math.random() * duration * 0.5, out, 900 + Math.random() * 500, 0.06 * strength, 0.35, 'sine', 1.6);
    }
  }

  toyHit(kind, position, strength) {
    if (!this.context) return;
    const time = this.context.currentTime;
    const out = this.at(position);
    const vary = 0.9 + Math.random() * 0.2;
    if (kind === 'ball') {
      this.ring(time, out, 180 * vary, 0.35 * strength, 0.1, 'sine', 0.6);
      this.burst(time, out, { frequency: 900, type: 'lowpass', level: 0.6 * strength, decay: 0.05 });
    } else if (kind === 'heavy') {
      this.ring(time, out, 70 * vary, 0.6 * strength, 0.2, 'sine', 0.7);
      this.burst(time, out, { frequency: 400, type: 'lowpass', level: 1.6 * strength, decay: 0.15 });
    } else if (kind === 'pin') {
      this.ring(time, out, 620 * vary, 0.25 * strength, 0.12, 'triangle', 0.85);
      this.burst(time, out, { frequency: 2200, type: 'bandpass', q: 2, level: 0.7 * strength, decay: 0.06 });
    } else if (kind === 'metal') {
      this.ring(time, out, 1500 * vary, 0.15 * strength, 0.35);
      this.ring(time, out, 2350 * vary, 0.1 * strength, 0.25);
    } else if (kind === 'plastic') {
      this.burst(time, out, { frequency: 2800 * vary, type: 'bandpass', q: 1.5, level: 0.7 * strength, decay: 0.04 });
    } else {
      this.ring(time, out, 300 * vary, 0.25 * strength, 0.07, 'triangle', 0.8);
      this.burst(time, out, { frequency: 1500 * vary, type: 'bandpass', q: 2, level: 0.6 * strength, decay: 0.04 });
    }
  }

  beep() {
    if (!this.context) return;
    const time = this.context.currentTime;
    this.ring(time, this.master, 990, 0.08, 0.09, 'square');
    this.ring(time + 0.1, this.master, 1320, 0.08, 0.12, 'square');
  }

  basket(position) {
    if (!this.context) return;
    const time = this.context.currentTime;
    this.burst(time, this.at(position), { frequency: 1800, type: 'bandpass', q: 0.6, level: 0.9, decay: 0.3, rate: 0.7 });
  }

  boom(position) {
    if (!this.context) return;
    const time = this.context.currentTime;
    const out = this.at(position);
    this.burst(time, out, { frequency: 5000, type: 'highpass', level: 0.8, decay: 0.05 });
    this.burst(time, out, { frequency: 500, type: 'lowpass', level: 3, decay: 0.7, rate: 0.35 });
    this.ring(time, out, 60, 0.9, 0.5, 'sine', 0.4);
  }

  bigBoom(position) {
    if (!this.context) return;
    const time = this.context.currentTime;
    const out = this.at(position);
    const near = this.ear ? 1 / (1 + this.ear.distanceTo(position) / 14) : 0.5;
    this.burst(time, out, { frequency: 6000, type: 'highpass', level: 1.4, decay: 0.09 });
    this.burst(time, out, { frequency: 320, type: 'lowpass', level: 6, decay: 1.6, rate: 0.25 });
    this.burst(time, this.master, { frequency: 110, type: 'lowpass', level: 5 * near, decay: 1.3, rate: 0.2 });
    this.ring(time, this.master, 46, 1.8 * near, 1.5, 'sine', 0.45);
    this.ring(time, out, 95, 1.1, 0.9, 'triangle', 0.35);
  }

  paintShot(position) {
    if (!this.context) return;
    const time = this.context.currentTime;
    this.burst(time, this.at(position), { frequency: 1200, type: 'bandpass', q: 1, level: 0.6, decay: 0.07, rate: 0.6 });
  }

  splat(position) {
    if (!this.context) return;
    const time = this.context.currentTime;
    const out = this.at(position);
    this.burst(time, out, { frequency: 900, type: 'lowpass', level: 1.2, decay: 0.08 });
    this.ring(time, out, 240, 0.12, 0.05, 'sine', 0.5);
  }

  heal(position) {
    if (!this.context) return;
    const time = this.context.currentTime;
    const out = this.at(position);
    [523, 659, 784].forEach((pitch, index) => this.ring(time + index * 0.07, out, pitch, 0.12, 0.2, 'triangle'));
  }

  twang(position, strength) {
    if (!this.context) return;
    const time = this.context.currentTime;
    const out = this.at(position);
    this.ring(time, out, 140 + strength * 60, 0.35 * (0.4 + strength), 0.25, 'triangle', 0.8);
    this.burst(time, out, { frequency: 1800, type: 'bandpass', q: 1.2, level: 0.5 * (0.4 + strength), decay: 0.08 });
  }

  thunk(position, strength) {
    if (!this.context) return;
    const time = this.context.currentTime;
    const out = this.at(position);
    this.ring(time, out, 210, 0.3 * strength + 0.1, 0.09, 'triangle', 0.6);
    this.burst(time, out, { frequency: 1200, type: 'bandpass', q: 2, level: 0.6 * strength + 0.2, decay: 0.04 });
  }

  ding(position, big) {
    if (!this.context) return;
    const time = this.context.currentTime;
    const out = this.at(position);
    this.ring(time, out, big ? 1760 : 1320, 0.2, 0.5);
    this.ring(time, out, big ? 2640 : 1980, 0.08, 0.35);
  }

  rumble(duration) {
    if (!this.context) return;
    const time = this.context.currentTime;
    this.ring(time, this.master, 55, 0.25, duration, 'sawtooth', 0.9);
    this.burst(time, this.master, { frequency: 160, type: 'lowpass', level: 0.6, decay: Math.min(duration, 1.2) });
  }

  buzzer() {
    if (!this.context) return;
    const time = this.context.currentTime;
    this.ring(time, this.master, 220, 0.12, 0.6, 'square', 0.98);
    this.ring(time, this.master, 233, 0.1, 0.6, 'square', 0.98);
  }

  spoof(position) {
    if (!this.context) return;
    const time = this.context.currentTime;
    const out = this.at(position);
    this.burst(time, out, { frequency: 700, type: 'lowpass', level: 1.6, decay: 0.35, rate: 0.4 });
    this.ring(time, out, 320, 0.2, 0.25, 'sine', 0.4);
  }

  punch(position, strength) {
    if (!this.context) return;
    const time = this.context.currentTime;
    const out = this.at(position);
    this.ring(time, out, 110, 0.5 * strength, 0.12, 'triangle', 0.6);
    this.ring(time, out, 1700 + Math.random() * 500, 0.12 * strength, 0.15);
    this.burst(time, out, { frequency: 1400, type: 'bandpass', q: 1.5, level: 0.9 * strength, decay: 0.05 });
  }

  pop(position) {
    if (!this.context) return;
    const time = this.context.currentTime;
    const out = this.at(position);
    this.burst(time, out, { frequency: 3000, type: 'highpass', level: 1, decay: 0.1 });
    this.burst(time, out, { frequency: 800, type: 'lowpass', level: 2, decay: 0.25, rate: 0.5 });
    this.ring(time, out, 900, 0.3, 0.25, 'square', 0.3);
  }

  laserCharge(position, duration) {
    if (!this.context) return;
    const context = this.context;
    const time = context.currentTime;
    const out = this.at(position);
    const gain = context.createGain();
    gain.gain.setValueAtTime(0.05, time);
    gain.gain.exponentialRampToValueAtTime(0.9, time + duration);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + duration + 0.15);
    gain.connect(out);
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(600, time);
    filter.frequency.exponentialRampToValueAtTime(5000, time + duration);
    filter.connect(gain);
    for (const [type, start, end] of [['sawtooth', 120, 1300], ['square', 182, 1950]]) {
      const tone = context.createOscillator();
      tone.type = type;
      tone.frequency.setValueAtTime(start, time);
      tone.frequency.exponentialRampToValueAtTime(end, time + duration);
      tone.connect(filter);
      tone.start(time);
      tone.stop(time + duration + 0.2);
    }
    const flutter = context.createOscillator();
    flutter.frequency.setValueAtTime(6, time);
    flutter.frequency.linearRampToValueAtTime(28, time + duration);
    const depth = context.createGain();
    depth.gain.value = 0.25;
    flutter.connect(depth).connect(gain.gain);
    flutter.start(time);
    flutter.stop(time + duration + 0.2);
  }

  laserHum(context, out) {
    const now = context.currentTime;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.5, now + 0.05);
    gain.connect(out);
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 1.2;
    filter.connect(gain);
    const tones = [['sawtooth', 110], ['square', 221], ['sawtooth', 1650]].map(([type, frequency]) => {
      const tone = context.createOscillator();
      tone.type = type;
      tone.frequency.value = frequency;
      tone.connect(filter);
      tone.start(now);
      return tone;
    });
    tones[0].onended = () => out.disconnect();
    return {
      move(point) {
        const time = context.currentTime;
        out.positionX.setValueAtTime(point.x, time);
        out.positionY.setValueAtTime(point.y, time);
        out.positionZ.setValueAtTime(point.z, time);
      },
      stop() {
        const time = context.currentTime;
        gain.gain.setTargetAtTime(0, time, 0.03);
        for (const tone of tones) tone.stop(time + 0.2);
      },
    };
  }

  whistle(context, out) {
    const now = context.currentTime;
    const gain = context.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.55, now + 0.25);
    gain.connect(out);
    const tone = context.createOscillator();
    tone.type = 'sine';
    tone.frequency.setValueAtTime(2300, now);
    tone.frequency.exponentialRampToValueAtTime(650, now + 2.6);
    const wobble = context.createOscillator();
    wobble.frequency.value = 7;
    const wobbleDepth = context.createGain();
    wobbleDepth.gain.value = 25;
    wobble.connect(wobbleDepth).connect(tone.frequency);
    tone.connect(gain);
    const air = context.createBufferSource();
    air.buffer = this.noise;
    air.loop = true;
    const band = context.createBiquadFilter();
    band.type = 'bandpass';
    band.Q.value = 6;
    band.frequency.setValueAtTime(3000, now);
    band.frequency.exponentialRampToValueAtTime(900, now + 2.6);
    const airLevel = context.createGain();
    airLevel.gain.value = 0.9;
    air.connect(band).connect(airLevel).connect(gain);
    tone.start(now);
    wobble.start(now);
    air.start(now, Math.random());
    tone.onended = () => out.disconnect();
    return {
      move(point) {
        const time = context.currentTime;
        out.positionX.setValueAtTime(point.x, time);
        out.positionY.setValueAtTime(point.y, time);
        out.positionZ.setValueAtTime(point.z, time);
      },
      stop() {
        const time = context.currentTime;
        gain.gain.setTargetAtTime(0, time, 0.02);
        tone.stop(time + 0.15);
        wobble.stop(time + 0.15);
        air.stop(time + 0.15);
      },
    };
  }

  loop(kind, position) {
    if (!this.context) return { move() {}, stop() {} };
    const context = this.context;
    const out = new PannerNode(context, {
      panningModel: 'equalpower', distanceModel: 'inverse', refDistance: 1.5, rolloffFactor: 1,
      positionX: position.x, positionY: position.y, positionZ: position.z,
    });
    out.connect(this.master);
    if (kind === 'whistle') return this.whistle(context, out);
    if (kind === 'laser') return this.laserHum(context, out);
    const gain = context.createGain();
    gain.gain.value = 0;
    gain.connect(out);
    const noise = context.createBufferSource();
    noise.onended = () => out.disconnect();
    noise.buffer = this.noise;
    noise.loop = true;
    const filter = context.createBiquadFilter();
    filter.type = kind === 'fuse' ? 'highpass' : 'bandpass';
    filter.frequency.value = kind === 'fuse' ? 4500 : 900;
    filter.Q.value = 0.6;
    const level = context.createGain();
    level.gain.value = kind === 'fuse' ? 0.25 : 1.4;
    noise.connect(filter).connect(level).connect(gain);
    const now = context.currentTime;
    gain.gain.setTargetAtTime(1, now, 0.03);
    noise.start(now, Math.random());
    return {
      move(point) {
        const time = context.currentTime;
        out.positionX.setValueAtTime(point.x, time);
        out.positionY.setValueAtTime(point.y, time);
        out.positionZ.setValueAtTime(point.z, time);
      },
      stop() {
        const time = context.currentTime;
        gain.gain.setTargetAtTime(0, time, 0.03);
        noise.stop(time + 0.2);
      },
    };
  }

}
