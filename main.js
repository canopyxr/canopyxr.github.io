import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, HemisphereLight, DirectionalLight, Color, Fog,
  Vector3, Quaternion,
} from 'three';
import { PhysicsWorld } from './physics.js';
import { Locomotion } from './locomotion.js';
import { Avatar, HIDDEN_IN_FIRST_PERSON, REST_CURL } from './avatar.js';
import { buildLevel, SKY } from './level.js';
import { Computer } from './computer.js';
import { Sound } from './sound.js';
import { Armory } from './weapons.js';
import { Vines } from './vines.js';
import { Inputs } from './input.js';
import { Deathmatch } from './match.js';

const UP = new Vector3(0, 1, 0);
const SNAP_TURN = Math.PI / 4;
const UNDERWATER = 0x1f5f73;
const HOLD_VINE = { thumb: 0.9, index: 1, grip: 1 };

const stage = document.getElementById('stage');
const enterButton = document.getElementById('enter');
const statusLine = document.getElementById('status');

const renderer = new WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(stage.clientWidth, stage.clientHeight);
renderer.xr.enabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
stage.appendChild(renderer.domElement);

const scene = new Scene();
const sky = new Color(SKY);
scene.background = sky.clone();
scene.fog = new Fog(SKY, 28, 75);
scene.add(new HemisphereLight(0xf4f1e0, 0x4b5a32, 1.6));
const sun = new DirectionalLight(0xfff1d6, 1.8);
sun.position.set(12, 20, 8);
scene.add(sun);

const world = new PhysicsWorld();
const level = buildLevel(scene, world);

const rig = new Group();
scene.add(rig);
const camera = new PerspectiveCamera(70, stage.clientWidth / stage.clientHeight, 0.03, 200);
rig.add(camera);

const avatar = new Avatar();
scene.add(avatar.root);

const locomotion = new Locomotion(world);
locomotion.water = level.pool;
const sound = new Sound(level.perches);
const armory = new Armory(scene, world, sound, level.rackSlots);
const vines = new Vines(scene, level.vines);
const inputs = new Inputs(renderer, rig);
const match = new Deathmatch({ scene, world, sound, level, armory, camera, wrist: avatar.arms[0].hand.group });
const computer = new Computer(scene, world, new Vector3(-2.6, 0, 0.9), {
  onLook: (look) => {
    avatar.applyLook(look);
    match.configure(look);
  },
  onToggleMatch: () => toggleMatch(),
  matchRunning: () => match.active,
});
armory.hitScan = (origin, direction, range, damage) => (match.active ? match.shoot(origin, direction, match.player, damage, range) : null);
armory.probe = (origin, direction, limit) => (match.active ? match.probe(origin, direction, limit) : null);

const headLocal = new Vector3();
const headTurn = new Quaternion();
const headWorld = new Vector3();
const headWorldTurn = new Quaternion();
const rigTurn = new Quaternion();
const earForward = new Vector3();
const earUp = new Vector3();
const pouchWorld = new Vector3();
const aimTurns = [new Quaternion(), new Quaternion()];
const handWorldTurns = [new Quaternion(), new Quaternion()];
const handShown = [new Vector3(), new Vector3()];
const fingertips = [new Vector3(), new Vector3()];
const restingHands = [new Vector3(-0.26, 0.82, -0.12), new Vector3(0.26, 0.82, -0.12)];
const shownCurls = [REST_CURL, REST_CURL];
const noHands = [null, null];
const lastTap = [0, 0];
const lastSwish = [0, 0];
let lastBoing = 0;
let snapArmed = true;
let menuHeld = false;
let started = false;
let previousTime = 0;
let underwater = false;

function placeAtSpawn(handsLocal, spot = level.spawn, facing = level.spawnYaw) {
  const yaw = facing - avatar.facing(headTurn);
  const offset = new Vector3(headLocal.x, 0, headLocal.z).applyAxisAngle(UP, yaw);
  locomotion.reset(spot.clone().sub(offset), yaw, headLocal, handsLocal);
}

function pistolAhead(spot, facing) {
  const ahead = new Vector3(-Math.sin(facing), 0, -Math.cos(facing));
  armory.dropAhead('pistol', spot.clone().addScaledVector(ahead, 0.6), facing);
}

function toggleMatch() {
  match.toggle(headWorld);
  armory.setDeathmatch(match.active);
  if (match.active) pistolAhead(headWorld, avatar.facing(headWorldTurn));
  computer.draw();
}

function spawnInMatch(handsLocal, spot) {
  const facing = Math.atan2(spot.x, spot.z);
  placeAtSpawn(handsLocal, spot, facing);
  pistolAhead(spot, facing);
}

function snapTurn(state, handsLocal) {
  if (!state) return;
  if (Math.abs(state.stickX) < 0.3) snapArmed = true;
  if (snapArmed && Math.abs(state.stickX) > 0.7) {
    snapArmed = false;
    locomotion.turn(-Math.sign(state.stickX) * SNAP_TURN, headLocal, handsLocal);
  }
}

function playMovementSounds(time) {
  for (let side = 0; side < 2; side++) {
    if (locomotion.landed[side] && time - lastTap[side] > 90) {
      lastTap[side] = time;
      inputs.pulse(side, 0.35, 35);
      sound.tap(locomotion.surfaces[side], side);
    }
    if (locomotion.paddles[side] > 1.2 && time - lastSwish[side] > 250) {
      lastSwish[side] = time;
      sound.swish(locomotion.hands[side], Math.min(1, locomotion.paddles[side] / 3));
    }
  }
  if (locomotion.bounced && time - lastBoing > 300) {
    lastBoing = time;
    sound.boing(locomotion.bounced);
  }
  if (locomotion.splashed) sound.splash(headWorld, locomotion.splashed);
}

function handInputs(states) {
  avatar.pouchPoint(pouchWorld);
  return states.map((state, side) => {
    if (!state) return null;
    aimTurns[side].copy(rigTurn).multiply(state.aim);
    return {
      position: locomotion.hands[side],
      turn: aimTurns[side],
      squeeze: state.squeeze,
      trigger: state.trigger,
      thumb: state.thumb,
      pouch: pouchWorld,
    };
  });
}

function showAvatar(dt, states, poses, anchors) {
  for (let side = 0; side < 2; side++) {
    const state = states[side];
    const pose = poses[side];
    let curl = state ? state.curl : REST_CURL;
    if (pose) {
      handShown[side].copy(pose.position || locomotion.hands[side]);
      handWorldTurns[side].copy(pose.turn);
      curl = pose.curl;
    } else if (state) {
      handShown[side].copy(anchors[side] || locomotion.hands[side]);
      handWorldTurns[side].copy(rigTurn).multiply(state.turn);
      if (anchors[side]) curl = HOLD_VINE;
    } else {
      locomotion.toWorld(restingHands[side], handShown[side]);
      handWorldTurns[side].copy(headWorldTurn);
    }
    shownCurls[side] = curl;
  }
  avatar.showPouchAmmo(armory.heldKind());
  avatar.update(dt, headWorld, headWorldTurn, handShown, handWorldTurns, shownCurls);
  earForward.set(0, 0, -1).applyQuaternion(headWorldTurn);
  earUp.set(0, 1, 0).applyQuaternion(headWorldTurn);
  sound.listen(headWorld, earForward, earUp);
}

function setUnderwater(below) {
  if (below === underwater) return;
  underwater = below;
  if (below) {
    scene.background.set(UNDERWATER);
    scene.fog.color.set(UNDERWATER);
    scene.fog.near = 0.3;
    scene.fog.far = 7;
  } else {
    scene.background.copy(sky);
    scene.fog.color.copy(sky);
    scene.fog.near = 28;
    scene.fog.far = 75;
  }
}

function stepVR(dt, frame, time) {
  const pose = frame.getViewerPose(renderer.xr.getReferenceSpace());
  if (!pose) return;
  const { position, orientation } = pose.transform;
  headLocal.set(position.x, position.y, position.z);
  headTurn.set(orientation.x, orientation.y, orientation.z, orientation.w);
  const states = inputs.read();
  const handsLocal = states.map((state) => (state ? state.local : null));

  if (!started) {
    placeAtSpawn(handsLocal);
    started = true;
  }
  const alive = !match.active || match.player.alive;
  if (alive) {
    snapTurn(states[1], handsLocal);
    locomotion.anchors = vines.anchors;
    locomotion.update(dt, headLocal, handsLocal);
    if (locomotion.rig.y < -20) placeAtSpawn(handsLocal);
  }

  rig.position.copy(locomotion.rig);
  rig.rotation.set(0, locomotion.yaw, 0);
  rigTurn.setFromAxisAngle(UP, locomotion.yaw);
  locomotion.toWorld(headLocal, headWorld);
  headWorldTurn.copy(rigTurn).multiply(headTurn);
  if (alive) playMovementSounds(time);

  const hands = alive ? handInputs(states) : noHands;
  const poses = armory.update(dt, hands);
  for (const { side, intensity, ms } of armory.haptics) inputs.pulse(side, intensity, ms);
  const anchors = vines.update(dt, hands, [!armory.held[0], !armory.held[1]], locomotion.velocity);

  const menu = Boolean(states[0]?.menu);
  if (menu && !menuHeld) toggleMatch();
  menuHeld = menu;
  const events = match.update(dt, headWorld);
  if (events.died) armory.releaseAll();
  if (events.hurt) {
    inputs.pulse(0, 0.6, 80);
    inputs.pulse(1, 0.6, 80);
  }
  if (events.respawn) spawnInMatch(handsLocal, events.respawn);
  avatar.root.visible = !match.active || match.player.alive;
  showAvatar(dt, states, poses, anchors);
  setUnderwater(locomotion.headUnderwater);

  const tips = handsLocal.map((hand, side) => (hand ? avatar.fingertip(side, fingertips[side]) : null));
  const pressedBy = computer.update(dt, tips, 0.012);
  if (pressedBy >= 0) {
    inputs.pulse(pressedBy, 0.5, 25);
    sound.click();
  }
}

function stepPreview(dt, time) {
  headLocal.set(0, 1.55, 0);
  headTurn.setFromAxisAngle(UP, Math.sin(time / 1400) * 0.5);
  if (!started) {
    placeAtSpawn(restingHands);
    started = true;
  }
  locomotion.update(dt, headLocal, restingHands);
  armory.update(dt, noHands);
  vines.update(dt, noHands, noHands, locomotion.velocity);
  rigTurn.setFromAxisAngle(UP, locomotion.yaw);
  locomotion.toWorld(headLocal, headWorld);
  headWorldTurn.copy(rigTurn).multiply(headTurn);
  for (let side = 0; side < 2; side++) handWorldTurns[side].copy(headWorldTurn);
  avatar.showPouchAmmo(null);
  avatar.update(dt, headWorld, headWorldTurn, locomotion.hands, handWorldTurns, [REST_CURL, REST_CURL]);

  const angle = time / 9000;
  rig.position.set(0, 0, 0);
  rig.rotation.set(0, 0, 0);
  camera.position.set(Math.sin(angle) * 7.5, 2.6, 3.4 + Math.cos(angle) * 7.5);
  camera.lookAt(headWorld.x, headWorld.y - 0.3, headWorld.z - 1);
}

renderer.setAnimationLoop((time, frame) => {
  const dt = Math.min(0.033, Math.max(0.001, (time - previousTime) / 1000));
  previousTime = time;
  if (renderer.xr.isPresenting && frame) stepVR(dt, frame, time);
  else stepPreview(dt, time);
  renderer.render(scene, camera);
});

function onResize() {
  if (renderer.xr.isPresenting) return;
  camera.aspect = stage.clientWidth / stage.clientHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(stage.clientWidth, stage.clientHeight);
}
window.addEventListener('resize', onResize);

async function enterVR() {
  sound.start();
  enterButton.disabled = true;
  let session;
  try {
    session = await navigator.xr.requestSession('immersive-vr', {
      optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking'],
    });
  } catch (error) {
    statusLine.textContent = error.name === 'SecurityError'
      ? 'This viewer blocks VR. Open the page by itself in the Quest browser.'
      : `VR could not start: ${error.message}`;
    enterButton.disabled = false;
    return;
  }
  camera.layers.disable(HIDDEN_IN_FIRST_PERSON);
  started = false;
  session.addEventListener('end', () => {
    started = false;
    sound.pause();
    setUnderwater(false);
    camera.layers.enable(HIDDEN_IN_FIRST_PERSON);
    enterButton.disabled = false;
    onResize();
  });
  await renderer.xr.setSession(session);
  statusLine.textContent = '';
}

async function checkSupport() {
  camera.layers.enable(HIDDEN_IN_FIRST_PERSON);
  if (!navigator.xr) {
    statusLine.textContent = 'Open this page in the Quest browser to play.';
    return;
  }
  const supported = await navigator.xr.isSessionSupported('immersive-vr').catch(() => false);
  if (!supported) {
    statusLine.textContent = 'No VR headset found. Open this page in the Quest browser to play.';
    return;
  }
  statusLine.textContent = 'Headset found. Put it on and press Enter VR.';
  enterButton.disabled = false;
  enterButton.addEventListener('click', enterVR);
}

checkSupport();
