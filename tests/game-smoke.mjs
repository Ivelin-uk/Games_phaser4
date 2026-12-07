import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { LEVELS } from '../dist/games/moss-and-spark/levels.js';
import { cleanNearbySpots, moveCleaner } from '../dist/games/tidy-bot/tidy-logic.js';

// Exercise the real, pinned Phaser 4.2.1 Group implementation without needing
// WebGL or a browser. Only its unused sprite factory and action helpers are
// replaced; Group, EventEmitter, configuration helpers and native Set are real.
const vendor = await readFile(new URL('../dist/vendor/phaser.min.js', import.meta.url), 'utf8');
assert(vendor.endsWith('i(85454)})());'), 'Update the smoke-test vendor hook when upgrading Phaser.');
const vendorContext = { module: { exports: {} }, exports: {} };
vm.runInNewContext(vendor.replace(/i\(85454\)\}\)\(\)\);$/, '({load:i,modules:t})})());'), vendorContext);
const { load, modules } = vendorContext.module.exports;
modules[68287] = module => { module.exports = class UnusedSpriteFactory {}; };
modules[61061] = module => { module.exports = {}; };
const Group = load(26479);
const enemies = new Group({});
assert.equal(typeof enemies.children.iterate, 'undefined', 'The regression requires Phaser 4 native Set storage.');

const element = () => ({
  classList: { add() {}, remove() {}, toggle() {}, contains() { return true; } },
  addEventListener() {}, setAttribute() {}, focus() {}, textContent: '', innerHTML: '',
});
const elements = new Map();
const document = {
  getElementById(id) { if (!elements.has(id)) elements.set(id, element()); return elements.get(id); },
  querySelector() { return element(); }, querySelectorAll() { return []; },
  body: element(), documentElement: element(), addEventListener() {},
};
const context = {
  document, window: { addEventListener() {} }, navigator: { maxTouchPoints: 0 },
  matchMedia() { return { matches: false }; }, localStorage: { getItem() { return null; } },
  setTimeout() {}, clearTimeout() {}, requestAnimationFrame() {}, innerWidth: 1440, innerHeight: 900,
  LEVELS, console,
  Phaser: {
    Scene: class {}, Game: class { scale = { setGameSize() {} }; },
    AUTO: 0, Scale: { FIT: 1, CENTER_BOTH: 1 },
    Math: { Linear: (a, b, t) => a + (b - a) * t, Clamp: (n, a, b) => Math.min(b, Math.max(a, n)) },
    Input: { Keyboard: { JustDown(key) { const pressed = Boolean(key.justDown); key.justDown = false; return pressed; } } },
  },
};
const source = await readFile(new URL('../dist/games/moss-and-spark/game.js', import.meta.url), 'utf8');
vm.runInNewContext(source.replace(/^import .*$/gm, '') + '\nglobalThis.smoke = { ForestScene, state };', context);
const { ForestScene, state } = context.smoke;
const body = {
  blocked: { down: true }, touching: { down: false }, velocity: { x: 0, y: 0 },
  setAllowGravity(allowed) { this.allowGravity = allowed; },
};
const player = {
  x: 180, y: 726, body,
  setVelocityX(x) { body.velocity.x = x; return this; },
  setVelocityY(y) { body.velocity.y = y; return this; },
  setFlipX(value) { this.flipX = value; return this; },
  setAngle(value) { this.angle = value; return this; },
  setX(value) { this.x = value; return this; },
};
const route = { min: 400, max: 500, speed: 58 };
const enemy = {
  active: true, x: route.max, body: { velocity: { x: route.speed } },
  getData() { return route; }, on() {},
  setVelocityX(x) { this.body.velocity.x = x; },
  setFlipX(value) { this.flipX = value; },
};
enemies.add(enemy);
const forest = Object.assign(Object.create(ForestScene.prototype), {
  level: LEVELS[0], levelIndex: 0, player, enemyGroup: enemies, movers: [], lanterns: [],
  lastGround: -1000, jumps: 0, jumpQueued: -1000, dashUntil: 0, dashReady: true,
  facing: 1, lastHUD: 0, lastTrail: 0, jumpHeld: false, tutorials: new Set(),
  keys: Object.fromEntries(['left', 'right', 'a', 'd', 'jump', 'up', 'w', 'dash', 'x'].map(key => [key, { isDown: false }])),
  burst() {},
});

state.mode = 'playing';
assert.doesNotThrow(() => forest.update(1000, 16), 'The first playing frame must complete against the real Phaser Group API.');
assert(state.elapsed > 0, 'The game clock must advance.');
assert.equal(enemy.body.velocity.x, -58, 'Enemy patrol must reverse at its right boundary.');
assert.equal(enemy.flipX, true, 'Enemy must face its new patrol direction.');
forest.keys.right.isDown = true;
forest.update(1016, 16);
assert(body.velocity.x > 0, 'Holding right must move the player.');
forest.keys.jump.isDown = true;
forest.keys.jump.justDown = true;
forest.update(1032, 16);
assert.equal(body.velocity.y, -620, 'A grounded jump must launch the player.');
assert.equal(forest.jumps, 1);
state.mode = 'paused';
const pausedTime = state.elapsed;
forest.update(1048, 16);
assert.equal(state.elapsed, pausedTime, 'Paused frames must not advance the run clock.');
console.log('PASS: first playing frame, Phaser 4 enemy patrol, player movement/jump, pause guard.');

const shelves = [{ x: 0, z: 0, width: 1.6, depth: 1.4 }];
const blockedMove = moveCleaner({ x: -1.3, z: 0 }, { x: 1, z: 0 }, .2, shelves);
assert.equal(blockedMove.x, -1.3, 'Shelves must block the cleaning machine.');
const openFloorMove = moveCleaner({ x: 8, z: 8 }, { x: 1, z: 0 }, .2, []);
assert(openFloorMove.x > 8, 'The cleaner must be able to move across the expanded open floor.');
const spots = [{ x: 0, z: 0, cleaned: false }, { x: 2, z: 0, cleaned: false }];
assert.equal(cleanNearbySpots({ x: 0, z: 0 }, spots), 1, 'Driving over a dirty spot must clean it.');
assert.equal(spots[0].cleaned, true);
assert.equal(spots[1].cleaned, false);
assert.equal(cleanNearbySpots({ x: 0, z: 0 }, spots), 0, 'A cleaned spot must not pay twice.');
console.log('PASS: 3D cleaner movement, shelf collision, and one-time spot cleaning.');
