import {
  WebGLRenderer, Scene, PerspectiveCamera, Group, HemisphereLight, DirectionalLight, Color, Fog,
  Vector3, Quaternion, Euler, Raycaster,
} from 'three';
import { PhysicsWorld, makeHit } from './physics.js';
import { Locomotion, settings } from './locomotion.js';
import { Avatar, HIDDEN_IN_FIRST_PERSON, REST_CURL } from './avatar.js';
import { buildLevel, SKY } from './level.js';
import { Computer, speedLimit } from './computer.js';
import { Sound } from './sound.js';
import { Armory } from './weapons.js';
import { Vines } from './vines.js';
import { Inputs } from './input.js';
import { Deathmatch } from './match.js';
import { ToyBox } from './toys.js';
import { ShootingRange, HoopChallenge, Bowling } from './games.js';
import { Crates } from './crates.js';
import { Whiteboard } from './whiteboard.js';
import { Destruction } from './destruction.js';
import { ChessRoom } from './chessroom.js';
import { Lab } from './monster.js';
import { MapMenu } from './mapmenu.js';
import { TagGame } from './tag.js';
import { MAPS } from './maps.js';
import { Dodgeball } from './dodge.js';
import { Volleyball } from './volleyball.js';
import { DeskControls, POINT, FIST, RUN } from './pc.js';
import { Sandbox } from './sandbox.js';
import { Mauler } from './wreck.js';
import { TouchControls, prefersTouch } from './touch.js';

const UP = new Vector3(0, 1, 0);
const SNAP_TURN = Math.PI / 4;
const UNDERWATER = 0x1f5f73;
const LAB_HAZE = 0x1b1d1c;
const LAB_TOP_SPEED = 10;
const MONSTER_LIFT = 0.5;
const MONSTER_FAST_LIFT = 0.3;
const GROUND_BOUNCE = 0x4b5a32;
const LAB_BOUNCE = 0x9a9d98;
const SKY_POWER = 1.6;
const SUN_POWER = 1.8;
const DARK_SKY = 0.004;
const PITCH_BLACK = 0x000000;
const HOLD_VINE = { thumb: 0.9, index: 1, grip: 1 };
const HOLD_BOT = { thumb: 0.9, index: 1, grip: 1 };

const stage = document.getElementById('stage');
const enterButton = document.getElementById('enter');
const statusLine = document.getElementById('status');
const pcButton = document.getElementById('pc');
const mobileButton = document.getElementById('mobile');
const crosshair = document.getElementById('crosshair');
const footer = document.querySelector('footer');
const DOWN = new Vector3(0, -1, 0);
const THROW_SPEED = 13;
const GRAB_REACH = 2.5;
const POKE_REACH = 1.4;
const KEY_REACH = 2.2;
const SEATED_HANDS = new Vector3(0.26, 0.85, -0.05);
const BOARD_REACH = 1.4;
const KNOCK_TIME = 0.6;
const TRIGGER_TOYS = ['rocket', 'purple rocket', 'paint gun', 'launcher'];
const DESK_BODY = { drop: 0.76, radius: 0.3 };

const renderer = new WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(stage.clientWidth, stage.clientHeight);
renderer.xr.enabled = true;
renderer.localClippingEnabled = true;
renderer.xr.setReferenceSpaceType('local-floor');
stage.appendChild(renderer.domElement);

const scene = new Scene();
const sky = new Color(SKY);
scene.background = sky.clone();
scene.fog = new Fog(SKY, 28, 75);
const skyLight = new HemisphereLight(0xf4f1e0, GROUND_BOUNCE, SKY_POWER);
scene.add(skyLight);
const sun = new DirectionalLight(0xfff1d6, SUN_POWER);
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
const VR_BODY = { drop: settings.bodyDrop, radius: settings.bodyRadius };
locomotion.water = level.pool;
const sound = new Sound(level.perches);
const armory = new Armory(scene, world, sound, level.rackSlots);
const vines = new Vines(scene, level.vines);
const inputs = new Inputs(renderer, rig);
const healthPanel = document.getElementById('health');
const match = new Deathmatch({ scene, world, sound, level, armory, camera, wrist: avatar.arms[0].hand.group, hudCanvas: healthPanel });
const computer = new Computer(scene, world, new Vector3(-2.6, 0, 0.9), {
  onLook: (look) => {
    avatar.applyLook(look);
    match.configure(look);
    settings.maxJumpSpeed = speedLimit(look.speed);
  },
  onToggleMatch: () => toggleMatch(),
  onDodgeball: () => enterDodge(),
  onVolleyball: () => enterVolleyball(),
  onBoss: () => enterBoss('walker'),
  onBossTwo: () => enterBoss('flyer'),
  onChess: () => enterChess(),
  onMonster: () => openMapMenu(),
  onTag: () => openMapMenu('tag'),
  onSandbox: () => enterSandbox(),
  matchRunning: () => match.active,
});
const toys = new ToyBox({ scene, world, sound, props: level.props });
match.effects = toys.effects;
toys.hooks.strike = (item, speed) => match.hitByToy(item, speed);
toys.hooks.paint = (origin, direction, limit) => match.paintProbe(origin, direction, limit);
toys.hooks.blast = (center, radius, owner, damage) => {
  match.explode(center, radius, owner, damage);
  crates.blast(center, radius);
  if (headWorld.distanceTo(center) < radius + 1) {
    inputs.pulse(0, 0.8, 120);
    inputs.pulse(1, 0.8, 120);
  }
};
const crates = new Crates(scene, world, toys, sound, level.props.crates);
const whiteboard = new Whiteboard(scene, world, toys, level.props.whiteboard);
const destruction = new Destruction({ scene, world, toys, pieces: level.pieces });
let breakSound = 0;
destruction.onBreak = (point, color, loud, quiet) => {
  if (!quiet) toys.effects.explosion(point);
  else toys.effects.pop(point);
  match.scrap(point, [color], quiet ? 1 : 3, 0.16);
  if (loud && breakSound <= 0) {
    sound.boom(point);
    breakSound = 0.15;
  }
};
match.destruction = destruction;
const chess = new ChessRoom({ scene, world, sound, toys });
const labs = Object.fromEntries(Object.entries(MAPS).map(([key, map]) => [key, new Lab({ scene, world, sound, map })]));
let lab = labs.lab;
const mapMenu = new MapMenu({ scene, world, sound });
const tag = new TagGame(scene, world, sound, vines);
crates.onSmash = (center) => {
  armory.clearMarks(center, 0.9);
  toys.effects.clearNear(center, 0.9);
  toys.archery.clearNear(center, 1.2);
};
match.onWall = (hit, damage) => crates.hit(hit.collider, damage, hit.position);
match.onStomp = (center, radius) => {
  crates.blast(center, radius);
  toys.shove(center, radius, 7);
  if (headWorld.distanceTo(center) < radius + 2) {
    inputs.pulse(0, 1, 200);
    inputs.pulse(1, 1, 200);
  }
};
match.onSmash = (center, radius) => {
  crates.blast(center, radius);
  toys.shove(center, radius, 3);
};
const bowling = new Bowling(scene, toys, level.props.lane, sound);
toys.buttons[1].action = () => bowling.newGame();
const dodge = new Dodgeball({ scene, world, toys, sound });
const volleyball = new Volleyball({ scene, world, sound });
const wallProbe = makeHit();
const shootingRange = new ShootingRange(scene, level.props.range, sound);
const hoop = new HoopChallenge(scene, level.props.hoop, sound);
toys.addButton(level.props.range.button, () => shootingRange.start());
toys.addButton(level.props.hoop.button, () => hoop.start());
toys.hooks.target = (origin, direction, limit) => shootingRange.target(origin, direction, limit);
toys.hooks.pierce = (origin, direction, limit, damage, owner) => match.pierce(origin, direction, limit, damage, owner);
toys.hooks.basket = () => hoop.basket();
match.toys = toys;
match.clean = (group) => {
  toys.effects.clearFrom(group);
  toys.archery.clearFrom(group);
  toys.releaseEmbedded(group);
};
armory.hitScan = (origin, direction, range, damage) => {
  const target = shootingRange.hit(origin, direction, range);
  const struck = match.active ? match.shoot(origin, direction, match.player, damage, target ? target.distance : range) : null;
  if (struck) return struck;
  if (!target) {
    const wall = world.raycast(origin, direction, range + 0.01, wallProbe);
    if (wall.hit) crates.hit(wall.collider, damage, wall.position);
    return null;
  }
  shootingRange.register(target);
  return target.point;
};
armory.probe = (origin, direction, limit) => {
  const target = shootingRange.hit(origin, direction, limit);
  const reach = target ? target.distance : limit;
  const bot = match.active ? match.probe(origin, direction, reach) : null;
  return bot ?? (target ? target.distance : null);
};

const headLocal = new Vector3();
const headTurn = new Quaternion();
const headWorld = new Vector3();
const headWorldTurn = new Quaternion();
const rigTurn = new Quaternion();
const earForward = new Vector3();
const earUp = new Vector3();
const pouchWorlds = [new Vector3(), new Vector3()];
const chestWorld = new Vector3();
const aimTurns = [new Quaternion(), new Quaternion()];
const palmTurns = [new Quaternion(), new Quaternion()];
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
let underwater = 'open';
let backHeld = false;
let rideHeld = false;
let quitHeld = false;
let knockTimer = 0;
let cursorHeld = false;
let lastHandsLocal = [null, null];
let swingVelocities = null;
const desk = new DeskControls(stage);
const touchControls = new TouchControls(desk, document.getElementById('touch'));
const mauler = new Mauler({ scene, world, sound });
mauler.effects = toys.effects;
for (const each of Object.values(labs)) each.mauler = mauler;
const sandbox = new Sandbox({ scene, world, sound, toys, armory, match, mauler, desk });
const pointer = new Raycaster();

function placeAtSpawn(handsLocal, spot = sandbox.active ? sandbox.spawnSpot() : level.spawn, facing = sandbox.active ? 0 : level.spawnYaw) {
  const yaw = facing - avatar.facing(headTurn);
  const offset = new Vector3(headLocal.x, 0, headLocal.z).applyAxisAngle(UP, yaw);
  locomotion.reset(spot.clone().sub(offset), yaw, headLocal, handsLocal);
}

function pistolAhead(spot, facing) {
  const ahead = new Vector3(-Math.sin(facing), 0, -Math.cos(facing));
  armory.dropAhead('pistol', spot.clone().addScaledVector(ahead, 0.6), facing);
}

function toggleMatch() {
  if (sandbox.active) {
    sandbox.leave();
    placeAtSpawn(lastHandsLocal);
  }
  if (match.bossMode) {
    leaveBoss();
    return;
  }
  match.toggle(headWorld);
  armory.setDeathmatch(match.active);
  if (match.active) pistolAhead(headWorld, avatar.facing(headWorldTurn));
  computer.draw();
}

function enterDodge() {
  sandbox.leave();
  tag.leave();
  chess.leave();
  lab.leave();
  mapMenu.leave();
  if (match.bossMode) leaveBoss();
  if (match.active) toggleMatch();
  armory.releaseAll();
  toys.releaseAll();
  dodge.start();
}

function enterVolleyball() {
  sandbox.leave();
  tag.leave();
  chess.leave();
  lab.leave();
  mapMenu.leave();
  if (match.bossMode) leaveBoss();
  if (match.active) toggleMatch();
  armory.releaseAll();
  toys.releaseAll();
  volleyball.openLobby();
}

function enterChess() {
  sandbox.leave();
  tag.leave();
  lab.leave();
  mapMenu.leave();
  if (match.bossMode) leaveBoss();
  if (match.active) toggleMatch();
  dodge.stop();
  volleyball.leave();
  armory.releaseAll();
  toys.releaseAll();
  chess.openLobby();
}

function openMapMenu(page = 'mode') {
  sandbox.leave();
  tag.leave();
  chess.leave();
  desk.setCursor(false);
  if (match.bossMode) leaveBoss();
  if (match.active) toggleMatch();
  dodge.stop();
  volleyball.leave();
  lab.leave();
  armory.releaseAll();
  toys.releaseAll();
  mapMenu.open(page);
}

function enterSandbox() {
  tag.leave();
  mapMenu.leave();
  lab.leave();
  chess.leave();
  desk.setCursor(false);
  if (match.bossMode) leaveBoss();
  if (match.active) toggleMatch();
  dodge.stop();
  volleyball.leave();
  armory.releaseAll();
  toys.releaseAll();
  const { spot, facing } = sandbox.enter();
  placeAtSpawn(lastHandsLocal, spot, facing);
  computer.draw();
}

function enterTag(rule) {
  sandbox.leave();
  mapMenu.leave();
  lab.leave();
  chess.leave();
  desk.setCursor(false);
  if (match.bossMode) leaveBoss();
  if (match.active) toggleMatch();
  dodge.stop();
  volleyball.leave();
  armory.releaseAll();
  toys.releaseAll();
  tag.enter(rule);
}

function enterLab(key = 'lab', dark = false, puzzles = false, team = false) {
  sandbox.leave();
  tag.leave();
  mapMenu.leave();
  lab.leave();
  lab = labs[key];
  chess.leave();
  desk.setCursor(false);
  if (match.bossMode) leaveBoss();
  if (match.active) toggleMatch();
  dodge.stop();
  volleyball.leave();
  armory.releaseAll();
  toys.releaseAll();
  lab.enter(dark, puzzles, team);
}

function leaveDodge() {
  sandbox.leave();
  tag.leave();
  avatar.tint(null);
  dodge.stop();
  volleyball.leave();
  chess.leave();
  lab.leave();
  mapMenu.leave();
  desk.setCursor(false);
  toys.releaseAll();
  placeAtSpawn(lastHandsLocal);
}

function clearSpot(spot, radius, height) {
  return world.overlap(spot.clone().setY(spot.y + height), radius, new Vector3()) <= 0;
}

function enterBoss(variant) {
  sandbox.leave();
  tag.leave();
  chess.leave();
  lab.leave();
  mapMenu.leave();
  desk.setCursor(false);
  if (dodge.active || volleyball.active) {
    dodge.stop();
    volleyball.leave();
  }
  if (match.active) toggleMatch();
  armory.releaseAll();
  toys.releaseAll();
  armory.setDeathmatch(true, 'rifle');
  destruction.restore();
  const start = level.spawn.clone();
  const bossSpot = level.props.bossSpot.clone();
  const facing = Math.atan2(-(bossSpot.x - start.x), -(bossSpot.z - start.z));
  const back = new Vector3(Math.sin(facing), 0, Math.cos(facing));
  const across = new Vector3(back.z, 0, -back.x);
  const allySpots = [[-1.6, 0.6], [1.6, 0.6], [-2.6, 1.8], [2.6, 1.8], [0, 2.2], [-3.6, 3.0], [3.6, 3.0], [-1.3, 3.4], [1.3, 3.4]].map(([side, behind]) => {
    const spot = start.clone().addScaledVector(across, side).addScaledVector(back, behind);
    return clearSpot(spot, 0.32, 0.35) ? spot : match.randomSpot();
  });
  placeAtSpawn(lastHandsLocal, start, facing);
  locomotion.toWorld(headLocal, headWorld);
  match.startBoss(headWorld, start, allySpots, bossSpot, variant);
  armory.dropAhead('rifle', start.clone().addScaledVector(back, -0.6), facing);
  computer.draw();
}

function leaveBoss() {
  match.stop();
  destruction.restore();
  armory.setDeathmatch(false);
  toys.releaseAll();
  placeAtSpawn(lastHandsLocal);
  computer.draw();
}

function rifleAhead() {
  const facing = avatar.facing(headWorldTurn);
  const ahead = new Vector3(-Math.sin(facing), 0, -Math.cos(facing));
  armory.dropAhead('rifle', headWorld.clone().setY(locomotion.rig.y).addScaledVector(ahead, 0.6), facing);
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
  avatar.pouchPoint(0, pouchWorlds[0]);
  avatar.pouchPoint(1, pouchWorlds[1]);
  avatar.chestPoint(chestWorld);
  return states.map((state, side) => {
    if (!state) return null;
    aimTurns[side].copy(rigTurn).multiply(state.aim);
    palmTurns[side].copy(rigTurn).multiply(state.turn);
    return {
      position: locomotion.hands[side],
      turn: aimTurns[side],
      palm: palmTurns[side],
      squeeze: state.squeeze,
      trigger: state.trigger,
      thumb: state.thumb,
      pouch: pouchWorlds[0],
      pouches: pouchWorlds,
      chest: chestWorld,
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
  const bowSide = toys.archery.bowSide();
  const left = bowSide === 1 ? 'arrow' : (toys.pouchOpen ? 'rocket' : armory.heldKind());
  avatar.showPouchAmmo(left, bowSide === 0 ? 'arrow' : null);
  avatar.update(dt, headWorld, headWorldTurn, handShown, handWorldTurns, shownCurls);
  earForward.set(0, 0, -1).applyQuaternion(headWorldTurn);
  earUp.set(0, 1, 0).applyQuaternion(headWorldTurn);
  sound.listen(headWorld, earForward, earUp);
}

function handleToys(dt, hands) {
  const armoryHands = hands.map((hand, side) => (toys.busy(side) || match.carried[side] ? null : hand));
  const gunPoses = armory.update(dt, armoryHands);
  for (const { side, intensity, ms } of armory.haptics) inputs.pulse(side, intensity, ms);
  toys.pouchOpen = !armory.heldKind() && !armory.held[0] && !armory.held[1];
  toys.gearOpen = !dodge.active && !volleyball.active && !chess.active && !lab.active && !mapMenu.active && !tag.active;
  avatar.vest.visible = !chess.active;
  const toyPoses = toys.update(dt, hands, [!armory.held[0] && !match.carried[0], !armory.held[1] && !match.carried[1]], headWorld);
  for (const { side, intensity, ms } of toys.haptics) inputs.pulse(side, intensity, ms);

  const poses = [null, null];
  for (let side = 0; side < 2; side++) {
    const hand = hands[side];
    poses[side] = gunPoses[side] || toyPoses[side];
    if (!hand) continue;
    const velocity = toys.handVelocity[side];
    if (toys.missed[side] && match.grabBot(side, hand.position)) inputs.pulse(side, 0.5, 40);
    if (match.carried[side]) {
      if (hand.squeeze < 0.4) match.dropBot(side, velocity);
      else if (match.carry(side, hand.position, velocity)) poses[side] = { turn: hand.palm, curl: HOLD_BOT };
      continue;
    }
    const tool = toys.heldItem(side);
    let strength = 0;
    if (tool?.behavior?.melee) {
      const { tip, tipVelocity, melee } = tool.behavior;
      strength = match.punch(tip, tipVelocity, side, melee.multiplier, melee.radius);
    } else if (!tool && !armory.held[side]) {
      strength = match.punch(hand.position, velocity, side);
    }
    if (strength > 0) inputs.pulse(side, 0.4 + strength * 0.6, 60);
  }
  return poses;
}

function setUnderwater(below) {
  const air = below ? 'water' : lab.active ? (lab.dark ? 'dark' : `lab ${lab.map.name}`) : 'open';
  if (air === underwater) return;
  underwater = air;
  if (air === 'water') {
    scene.background.set(UNDERWATER);
    scene.fog.color.set(UNDERWATER);
    scene.fog.near = 0.3;
    scene.fog.far = 7;
  } else if (air === 'dark') {
    scene.background.set(PITCH_BLACK);
    scene.fog.color.set(PITCH_BLACK);
    scene.fog.near = 2;
    scene.fog.far = 24;
  } else if (air.startsWith('lab')) {
    scene.background.set(lab.map.hazeColor ?? LAB_HAZE);
    scene.fog.color.set(lab.map.hazeColor ?? LAB_HAZE);
    [scene.fog.near, scene.fog.far] = lab.map.haze ?? [6, 38];
  } else {
    scene.background.copy(sky);
    scene.fog.color.copy(sky);
    scene.fog.near = 28;
    scene.fog.far = 75;
  }
  skyLight.groundColor.setHex(air === 'lab' || air === 'dark' ? LAB_BOUNCE : GROUND_BOUNCE);
  skyLight.intensity = air === 'dark' ? DARK_SKY : SKY_POWER;
  sun.intensity = air === 'dark' ? 0 : SUN_POWER;
}

function stepVR(dt, frame, time) {
  const pose = frame.getViewerPose(renderer.xr.getReferenceSpace());
  if (!pose) return;
  const { position, orientation } = pose.transform;
  headLocal.set(position.x, position.y, position.z);
  headTurn.set(orientation.x, orientation.y, orientation.z, orientation.w);
  const states = inputs.read();
  const handsLocal = states.map((state) => (state ? state.local : null));
  lastHandsLocal = handsLocal;

  if (!started) {
    placeAtSpawn(handsLocal);
    started = true;
  }
  const alive = !match.active || match.player.alive;
  if (alive) {
    snapTurn(states[1], handsLocal);
    locomotion.anchors = vines.anchors;
    settings.liftShare = lab.active ? MONSTER_LIFT : 1;
    settings.fastLift = lab.active ? MONSTER_FAST_LIFT : 1;
    locomotion.update(dt, headLocal, handsLocal);
    settings.liftShare = 1;
    settings.fastLift = 1;
    if (locomotion.rig.y < -20) placeAtSpawn(handsLocal);
  }

  play(dt, time, states, handsLocal, alive);
}

function play(dt, time, states, handsLocal, alive) {
  rig.position.copy(locomotion.rig);
  rig.rotation.set(0, locomotion.yaw, 0);
  rigTurn.setFromAxisAngle(UP, locomotion.yaw);
  locomotion.toWorld(headLocal, headWorld);
  headWorldTurn.copy(rigTurn).multiply(headTurn);
  if (alive) playMovementSounds(time);

  const maxSpeed = desk.active ? RUN : Math.min(settings.maxJumpSpeed, LAB_TOP_SPEED);
  const sandboxed = sandbox.update(dt, { head: headWorld, turn: headWorldTurn, hands: alive ? handInputs(states) : noHands, states, maxSpeed, vr: !desk.active });
  const hands = sandboxed.hands;
  const poses = handleToys(dt, hands);
  locomotion.thrust.copy(toys.thrust);
  const free = [0, 1].map((side) => !armory.held[side] && !toys.busy(side) && !match.carried[side]);
  const anchors = vines.update(dt, hands, free, locomotion.velocity);

  const menu = Boolean(states[0]?.menu);
  if (menu && !menuHeld && !dodge.active && !volleyball.active && !chess.active && !lab.active && !tag.active && !match.bossMode && !sandbox.active) toggleMatch();
  menuHeld = menu;
  const ride = match.bossMode && Boolean(desk.active ? states[0]?.special : states[0]?.menu);
  if (ride && !rideHeld && alive && hands[0]) toys.giveRide(0, hands[0], desk.active);
  rideHeld = ride;
  const quit = match.bossMode && Boolean(desk.active ? states[1]?.back : states[0]?.thumb && !armory.gunIn(0));
  if (quit && !quitHeld) leaveBoss();
  quitHeld = quit;
  const back = Boolean(states[1]?.back);
  if (back && !backHeld && (dodge.active || volleyball.active || chess.active || lab.active || mapMenu.active || tag.active || sandbox.active)) leaveDodge();
  if (sandboxed.leave) leaveDodge();
  backHeld = back;
  const court = dodge.update(dt, headWorld);
  if (court.teleport) {
    placeAtSpawn(handsLocal, court.teleport.spot, court.teleport.facing);
    court.teleport = null;
  }
  const gym = volleyball.update(dt, hands.map((hand) => hand && hand.position), swingVelocities || toys.handVelocity, Boolean(states[0]?.thumb), headWorld);
  swingVelocities = null;
  if (gym.teleport) {
    placeAtSpawn(handsLocal, gym.teleport.spot, gym.teleport.facing);
    gym.teleport = null;
  }
  chess.pointerOnly = desk.active;
  const table = chess.update(dt, hands, toys.handVelocity);
  if (table.teleport) {
    placeAtSpawn(handsLocal, table.teleport.spot, table.teleport.facing);
    table.teleport = null;
  }
  if (table.finished) leaveDodge();
  const picked = mapMenu.update(hands.map((hand) => hand && hand.position));
  if (picked.teleport) placeAtSpawn(handsLocal, picked.teleport.spot, picked.teleport.facing);
  if (picked.chosen?.tag) enterTag(picked.chosen.tag);
  else if (picked.chosen) enterLab(picked.chosen.map, picked.chosen.dark, picked.chosen.puzzles, picked.chosen.team);
  const view = desk.active ? { fov: camera.fov, aspect: camera.aspect } : null;
  const labEvents = lab.update(dt, { rig: locomotion.rig, head: headWorld, turn: headWorldTurn, hands, maxSpeed, vrButtons: !desk.active, view });
  if (labEvents.teleport) placeAtSpawn(handsLocal, labEvents.teleport.spot, labEvents.teleport.facing);
  if (labEvents.finished) leaveDodge();
  const tagEvents = tag.update(dt, { head: headWorld, turn: headWorldTurn, hands });
  if (tagEvents.teleport) placeAtSpawn(handsLocal, tagEvents.teleport.spot, tagEvents.teleport.facing);
  if (tagEvents.tint !== undefined) avatar.tint(tagEvents.tint);
  crates.update(dt, headWorld);
  mauler.update(dt);
  destruction.update();
  breakSound -= dt;
  bowling.update(dt);
  const events = match.update(dt, headWorld, hands.map((hand) => hand && hand.position));
  shootingRange.update(dt);
  hoop.update(dt);
  if (events.died) {
    armory.releaseAll();
    toys.releaseAll();
    match.dropBot(0, locomotion.velocity);
    match.dropBot(1, locomotion.velocity);
  }
  if (events.hurt) {
    inputs.pulse(0, 0.6, 80);
    inputs.pulse(1, 0.6, 80);
  }
  if (events.respawn && sandbox.active) placeAtSpawn(handsLocal, events.respawn, Math.random() * Math.PI * 2);
  else if (events.respawn) spawnInMatch(handsLocal, events.respawn);
  if (events.revived) rifleAhead();
  if (events.knock) {
    locomotion.velocity.add(events.knock);
    knockTimer = KNOCK_TIME;
  }
  const finished = events.finished;
  match.clearEvents();
  if (finished) leaveBoss();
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

function toLocal(point) {
  return point.clone().sub(locomotion.rig).applyAxisAngle(UP, -locomotion.yaw);
}

function aimAlong(origin, forward, point, reach, spread) {
  const offset = point.clone().sub(origin);
  const along = offset.dot(forward);
  if (along < 0 || along > reach) return Infinity;
  const aside = offset.addScaledVector(forward, -along).length();
  return aside > spread + along * 0.12 ? Infinity : along + aside * 3;
}

function grabTarget(forward) {
  let best = null;
  let bestScore = Infinity;
  const item = toys.nearestLoose(headWorld, forward, GRAB_REACH, 0.2);
  if (item) {
    best = item.mesh.position;
    bestScore = aimAlong(headWorld, forward, best, GRAB_REACH, 0.2);
  }
  for (const gun of armory.guns) {
    if (gun.holder >= 0 || !gun.group.visible) continue;
    const score = aimAlong(headWorld, forward, gun.group.position, GRAB_REACH, 0.2);
    if (score < bestScore) {
      best = gun.group.position;
      bestScore = score;
    }
  }
  return best;
}

function pokePoint(forward) {
  pointer.set(headWorld, forward);
  pointer.near = 0.3;
  pointer.far = KEY_REACH;
  const keys = pointer.intersectObjects(computer.buttons.map((button) => button.mesh), false);
  if (keys.length) {
    const button = computer.buttons.find((entry) => entry.mesh === keys[0].object);
    button.action();
    computer.draw();
    sound.click();
    return null;
  }
  pointer.far = POKE_REACH;
  const hits = pointer.intersectObjects(scene.children, true).filter((hit) => !avatar.root.getObjectById(hit.object.id));
  return hits.length ? hits[0].point : headWorld.clone().addScaledVector(forward, 0.7);
}

function leftClick(forward, gun, toy) {
  if (gun) return;
  if (toy) {
    if (toy.name === 'bow') toys.archery.shoot(headWorld.clone().addScaledVector(forward, 0.6), forward);
    else if (toy.behavior?.melee) desk.startJab(toLocal(headWorld.clone().addScaledVector(forward, 0.75)), FIST);
    return;
  }
  if (volleyball.mode === 'court' && volleyball.ball.visible && volleyball.ball.position.distanceTo(headWorld) < 2.2) {
    desk.reach(toLocal(volleyball.ball.position));
    swingVelocities = [new Vector3(), forward.clone().multiplyScalar(11)];
    return;
  }
  const loose = toys.nearestLoose(headWorld, forward, 1.6, 0.3);
  if (loose && loose.mesh.position.distanceTo(headWorld) < 1.8) {
    toys.punchToy(loose, forward.clone().multiplyScalar(12).add(new Vector3(0, 1.5, 0)));
    desk.startJab(toLocal(loose.mesh.position), FIST);
    return;
  }
  const point = pokePoint(forward);
  if (!point) return;
  const near = point.distanceTo(headWorld) < POKE_REACH - 0.01;
  desk.startJab(toLocal(near ? point.addScaledVector(forward, -0.03) : point), near ? POINT : FIST);
}

function reachBoard(forward, toy) {
  const contact = whiteboard.hit(headWorld, forward, BOARD_REACH);
  if (!contact) return;
  const tip = toy.behavior.tip.clone().applyQuaternion(toy.holdTurn).add(toy.holdOffset).applyQuaternion(headWorldTurn);
  desk.reach(toLocal(contact.point.addScaledVector(contact.normal, -0.004).sub(tip)));
}

function deskActions(dt) {
  const forward = new Vector3(0, 0, -1).applyQuaternion(headWorldTurn);
  const clicks = desk.takeClicks();
  if (lab.active && lab.puzzleMode) {
    const used = lab.puzzles.deskUse(dt, headWorld, forward, desk.leftDown, clicks.left);
    if (used?.hold) desk.reach(toLocal(used.point));
    else if (used) desk.startJab(toLocal(used.point), POINT);
    if (used) clicks.left = 0;
  }
  const gun = armory.gunIn(1);
  const toy = toys.heldItem(1);
  if (clicks.right) {
    if (desk.grip) {
      desk.grip = false;
    } else {
      const target = grabTarget(forward);
      if (target) {
        desk.grip = true;
        desk.reach(toLocal(target));
      }
    }
  }
  if (desk.tapped('KeyQ') && desk.grip) {
    if (toy) toys.throwOverride[1] = forward.clone().multiplyScalar(THROW_SPEED).add(new Vector3(0, 1.5, 0));
    desk.grip = false;
  }
  if (desk.tapped('KeyR')) {
    if (lab.active) lab.toggleRadar(1);
    else if (!armory.quickReload(1) && toy?.name === 'launcher') toy.behavior.reload();
  }
  if (desk.tapped('KeyE') && toys.gearOpen) {
    const from = headWorld.clone().addScaledVector(forward, 0.45).add(new Vector3(0, -0.15, 0));
    toys.throwGrenade(from, forward.clone().multiplyScalar(12).add(new Vector3(0, 2.5, 0)));
  }
  for (let i = 0; i < clicks.left; i++) leftClick(forward, gun, toy);
  if (desk.leftDown && toy?.tag === 'board') reachBoard(forward, toy);
  return Boolean(gun || (toy && TRIGGER_TOYS.includes(toy.name)));
}

function stepChessDesk(dt, time) {
  desk.setCursor(true);
  const view = chess.deskView();
  headLocal.set(0, 1.6, 0);
  headTurn.setFromEuler(new Euler(view.pitch, 0, 0, 'YXZ'));
  locomotion.rig.copy(view.position).y -= 1.6;
  locomotion.yaw = 0;
  locomotion.velocity.set(0, 0, 0);
  rig.position.copy(locomotion.rig);
  rig.rotation.set(0, 0, 0);
  rigTurn.identity();
  locomotion.toWorld(headLocal, headWorld);
  headWorldTurn.copy(headTurn);
  camera.position.copy(headLocal);
  camera.quaternion.copy(headTurn);
  rig.updateMatrixWorld(true);
  pointer.setFromCamera(desk.mouse, camera);
  const press = desk.cursorDown && !cursorHeld;
  const release = !desk.cursorDown && cursorHeld;
  cursorHeld = desk.cursorDown;
  chess.pointerGame(pointer.ray.origin, pointer.ray.direction, press, release);
  const states = desk.hands(dt, headLocal, false);
  states.forEach((state, side) => state.local.set(side === 0 ? -SEATED_HANDS.x : SEATED_HANDS.x, SEATED_HANDS.y, SEATED_HANDS.z));
  for (let side = 0; side < 2; side++) locomotion.toWorld(states[side].local, locomotion.hands[side]);
  const handsLocal = states.map((state) => state.local);
  lastHandsLocal = handsLocal;
  play(dt, time, states, handsLocal, true);
  camera.position.copy(headLocal);
  camera.quaternion.copy(headTurn);
}

function stepPC(dt, time) {
  if (chess.mode === 'game') {
    stepChessDesk(dt, time);
    return;
  }
  desk.setCursor(sandbox.screenOpen);
  headTurn.copy(desk.look(headLocal, dt));
  if (!started) {
    placeAtSpawn([null, null]);
    started = true;
  }
  const alive = !match.active || match.player.alive;
  locomotion.yaw += desk.takeYaw();
  if (alive) {
    locomotion.toWorld(headLocal, headWorld);
    const grounded = world.raycast(headWorld, DOWN, headLocal.y + 0.08, wallProbe).hit;
    knockTimer -= dt;
    if (knockTimer <= 0) desk.walk(locomotion.yaw, grounded && locomotion.thrust.lengthSq() === 0, locomotion.velocity);
    locomotion.update(dt, headLocal, [null, null]);
    if (locomotion.rig.y < -20) placeAtSpawn([null, null]);
  }
  rig.position.copy(locomotion.rig);
  rig.rotation.set(0, locomotion.yaw, 0);
  rigTurn.setFromAxisAngle(UP, locomotion.yaw);
  locomotion.toWorld(headLocal, headWorld);
  headWorldTurn.copy(rigTurn).multiply(headTurn);
  const triggerHeld = alive && deskActions(dt);
  const states = desk.hands(dt, headLocal, triggerHeld);
  for (let side = 0; side < 2; side++) locomotion.toWorld(states[side].local, locomotion.hands[side]);
  const handsLocal = states.map((state) => state.local);
  lastHandsLocal = handsLocal;
  play(dt, time, states, handsLocal, alive);
  camera.position.copy(headLocal);
  camera.quaternion.copy(headTurn);
}

function startPC() {
  sound.start();
  if (!desk.active) {
    desk.active = true;
    started = false;
    armory.steady = true;
    settings.bodyDrop = DESK_BODY.drop;
    settings.bodyRadius = DESK_BODY.radius;
    locomotion.slideBody = true;
    camera.layers.disable(HIDDEN_IN_FIRST_PERSON);
  }
  desk.lock();
}

function deskChanged() {
  const engaged = desk.engaged;
  footer.hidden = engaged;
  stage.style.cursor = desk.cursor ? 'default' : (engaged ? 'none' : '');
  crosshair.hidden = !engaged || desk.cursor;
  touchControls.seat(desk.cursor);
  if (!engaged && desk.active) {
    desk.leftDown = false;
    desk.keys.clear();
    sound.pause();
  } else if (engaged && desk.active) {
    sound.start();
  }
}

desk.onChange = deskChanged;
document.addEventListener('pointerlockchange', deskChanged);
pcButton.addEventListener('click', startPC);
mobileButton.addEventListener('click', () => {
  desk.touch = true;
  startPC();
  touchControls.show(true);
  deskChanged();
});
const screenName = prefersTouch() ? 'mobile' : 'PC';
if (prefersTouch()) {
  pcButton.hidden = true;
  mobileButton.hidden = false;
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
  toys.update(dt, noHands, noHands, null);
  vines.update(dt, noHands, noHands, locomotion.velocity);
  rigTurn.setFromAxisAngle(UP, locomotion.yaw);
  locomotion.toWorld(headLocal, headWorld);
  headWorldTurn.copy(rigTurn).multiply(headTurn);
  for (let side = 0; side < 2; side++) handWorldTurns[side].copy(headWorldTurn);
  avatar.showPouchAmmo(null, null);
  shootingRange.update(dt);
  hoop.update(dt);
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
  else if (desk.active) {
    if (desk.engaged) stepPC(dt, time);
  } else stepPreview(dt, time);
  healthPanel.hidden = renderer.xr.isPresenting || !desk.active || !match.hud.visible;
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
  if (document.pointerLockElement) document.exitPointerLock();
  desk.active = false;
  desk.touch = false;
  touchControls.show(false);
  armory.steady = false;
  settings.bodyDrop = VR_BODY.drop;
  settings.bodyRadius = VR_BODY.radius;
  locomotion.slideBody = false;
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
    statusLine.textContent = `Open this page in the Quest browser to play in VR, or try it on ${screenName}.`;
    return;
  }
  const supported = await navigator.xr.isSessionSupported('immersive-vr').catch(() => false);
  if (!supported) {
    statusLine.textContent = `No VR headset found. Open this page in the Quest browser, or try it on ${screenName}.`;
    return;
  }
  statusLine.textContent = 'Headset found. Put it on and press Enter VR.';
  enterButton.disabled = false;
  enterButton.addEventListener('click', enterVR);
}

checkSupport();
