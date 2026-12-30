import assert from 'node:assert';
import { revive, newGame, step, jetOn, tide, itemOf, DX, DY, WADE } from './public/sim.js';
let s;
const act = c => { step(s, [c]); for (let i = 0; i < 40 && s.cool > 0; i++) step(s, []); };
const use = () => act({ c: 'use' }), wait = n => { for (let i = 0; i < n; i++) step(s, []); };
const face = d => { while (s.dir !== d) act({ c: 'turn', by: 1 }); };
/** Walk in straight lines through the given tiles without turning. Returns false if anything stops us. */
const walk = (...tiles) => {
  for (const [x, y] of tiles) for (let i = 0; s.x !== x || s.y !== y; i++) {
    if (i > 20) return false;
    const d = [0, 1, 2, 3].find(d => DX[d] === Math.sign(x - s.x) && DY[d] === (x === s.x ? Math.sign(y - s.y) : 0));
    const bx = s.x, by = s.y; act({ c: 'move', rel: (d - s.dir + 4) % 4 });
    if (s.x !== bx + DX[d] || s.y !== by + DY[d]) return false;
  }
  return true;
};
const until = (f, why) => { for (let i = 0; i < 2000; i++) { if (f()) return; step(s, []); } assert.fail('timed out: ' + why); };
const freshLow = () => { until(() => tide(s) > .5, 'high tide'); until(() => tide(s) <= WADE, 'low tide'); };
const kind = k => s.items.find(i => i.kind === k);

// ---- Level 1: start to lift ----
s = newGame();
assert(walk([2, 4], [2, 2])); use(); assert.equal(kind('lantern').where, 'carried');
assert(walk([5, 2], [5, 1])); use(); assert.equal(itemOf(s, s.hand).kind, 'ballast');
assert(walk([5, 4], [3, 4], [3, 6])); assert(!walk([3, 7]), 'the shaft blocks the way');
face(2); act({ c: 'throw' }); until(() => s.gate === 1, 'gate');
assert(walk([3, 3], [7, 3], [7, 4])); use(); assert.equal(itemOf(s, s.hand).kind, 'coal');
assert(walk([9, 4], [9, 1])); face(0); use(); assert(s.lit);
assert(walk([11, 1], [11, 2])); face(1); use();
assert(walk([11, 4])); use(); use(); use(); until(() => s.door === 1, 'steam door');
assert(walk([9, 4], [9, 7])); until(() => jetOn(s, 9), 'jet on'); until(() => !jetOn(s, 9), 'jet off'); walk([9, 9]);
until(() => s.level === 1, 'lift'); assert.equal(kind('lantern').where, 'carried', 'the lamp comes along');

// ---- Level 2: the Tide Stair ----
until(() => tide(s) > .5, 'high'); walk([8, 7], [7, 7]); assert(!walk([7, 6]), 'deep water blocks entry'); assert.equal(s.health, 3);
freshLow(); assert(walk([7, 2])); assert(walk([5, 2], [5, 1])); use(); assert.equal(kind('cork').where, 'carried');
assert(walk([5, 2], [6, 2])); face(2); use(); assert.equal(kind('cork').where, 'well'); until(() => s.gate === 1, 'float gate');
assert(walk([14, 2], [14, 1])); use(); assert.equal(kind('cog').where, 'carried');
assert(walk([14, 2], [7, 2], [7, 3])); freshLow(); assert(walk([7, 7], [9, 7])); assert.equal(s.health, 3);
const before = structuredClone(s), EAST = [[16, 8], [16, 10], [12, 10], [12, 12]];

// One natural low tide is not long enough for the east channel...
walk([9, 8]); freshLow(); assert(!walk(...EAST)); assert(!s.won && s.health < 3, 'swept back');
// ...but holding the tide is.
s = before; face(0); use(); assert(s.cogFitted); freshLow(); use(); assert(s.hold > 0);
const h = tide(s); wait(10); assert.equal(tide(s), h, 'the tide holds still');
walk([9, 8]); walk(...EAST); assert.equal(s.health, 3); until(() => s.level === 2, 'stair down'); assert.equal(kind('lantern').where, 'carried');

// ---- Nothing needed can be lost ----
s = newGame(1); s.bag[0] = -1; Object.assign(s, { x: 6, y: 1, dir: 2, hand: 0 }); act({ c: 'throw' }); wait(30);
assert.deepEqual([kind('lantern').where, kind('lantern').x, kind('lantern').y], ['floor', 6, 2], 'the well takes only the float');

// ---- Level 3: the Lanternjaw ----
const lamp = () => act({ c: 'lamp' }), slot = i => act({ c: 'slot', i }), far = () => until(() => s.foe.y < 5 && s.foe.x > 7, 'it wanders off');
s = newGame(2); Object.assign(s, { x: 8, y: 8, dir: 0 }); Object.assign(s.foe, { x: 8, y: 1 });
until(() => s.foe.mode === 'hunt', 'light draws it'); until(() => s.health < 3, 'it bites');
s = newGame(2); lamp(); Object.assign(s, { x: 1, y: 6 }); wait(1500); assert.equal(s.health, 3, 'a shuttered lamp keeps you hidden');

// Bait it, strike while it feeds, take the key and leave
s = newGame(2); lamp(); assert(walk([2, 8], [3, 8], [3, 3], [1, 3], [1, 1])); use(); assert.equal(itemOf(s, s.hand).kind, 'hook');
s.foe.mode = 'rest'; s.foe.t = 23; Object.assign(s.foe, { x: 8, y: 4 }); assert(walk([1, 3], [3, 3])); face(1); act({ c: 'slot', i: 0 }); lamp(); act({ c: 'drop' }); act({ c: 'slot', i: 0 }); walk([2, 3]);
until(() => s.foe.mode === 'feed', 'it takes the bait'); for (let i = 0; i < 3; i++) { use(); wait(20); } assert.equal(s.foe.hp, 0, 'three clean strikes: ' + s.foe.hp + s.msg);
walk([3, 3]); use(); assert.equal(kind('lantern').where, 'carried', 'the lamp comes back');
assert(walk([6, 3], [6, 4], [11, 4], [11, 2], [14, 2], [14, 1])); use(); const k = kind('key'); if (s.hand !== k.id) slot(s.bag.indexOf(k.id));
assert(walk([14, 2], [11, 2], [11, 4], [8, 4], [8, 8], [11, 8])); face(1); use(); until(() => s.door === 1, 'key door'); walk([14, 8]); until(() => s.level === 3, 'stair to the foundry');

// ---- Level 4: resonance ----
const tune = (p, w) => { while (s.pitch !== p) act({ c: 'pitch' }); while (s.wave !== w) act({ c: 'wave' }); };
const sing = () => { act({ c: 'sound' }); wait(16); };
act({ c: 'pitch' }); assert.equal(s.pitch, 0, 'no resonator, no tuning');
assert(walk([2, 2])); use(); assert.equal(kind('resonator').where, 'carried');
assert(walk([5, 2])); face(1); tune(0, 0); sing(); tune(1, 1); sing(); tune(0, 2); sing(); assert.equal(s.blocks[0].x, 6, 'only a low square pushes stone');
tune(0, 1); sing(); assert.equal(s.blocks[0].x, 7); sing(); assert(s.blocks[0].sunk, 'the block fills the shaft');
assert(walk([14, 2], [14, 3])); assert(!walk([15, 3])); face(1); sing(); assert.equal(s.cut.length, 0, 'a push will not break the wall');
tune(0, 2); sing(); assert(walk([16, 3])); face(1); use(); assert.equal(kind('clapper').where, 'floor', 'sealed behind glass');
tune(2, 1); sing(); assert.equal(s.cut.length, 1); tune(2, 2); sing(); use(); assert.equal(kind('clapper').where, 'carried');
assert(walk([12, 3], [12, 5])); assert(!walk([12, 6]), 'falling water blocks the way'); face(2); tune(1, 2); sing(); assert.equal(s.still, 0);
tune(1, 0); sing(); assert(s.still > 0); assert(walk([12, 11])); face(2); use(); assert(s.bellRung); until(() => s.door === 1, 'bell door');
assert(walk([12, 10], [16, 10])); until(() => s.level === 4, 'stair to the Quiet');

// ---- Level 5: pulse, and a creature that hears ----
const pulse = n => { while (s.pulse !== n) act({ c: 'pulse' }); };
act({ c: 'pulse' }); assert.equal(s.pulse, 0, 'no pulse control before the reed');
assert(walk([3, 2], [2, 2])); face(0); use(); assert(s.pulseOn); assert.equal(kind('reed').where, 'used');
assert(walk([3, 2])); assert(!walk([4, 2]), 'the shutter is down'); face(1); tune(0, 2); pulse(1); sing(); assert.equal(s.cut.length, 0, 'the shutter stops a note');
assert(walk([3, 4], [1, 4])); wait(12); assert.equal(s.shut, 1, 'the plate lifts the shutter'); assert(walk([2, 4])); wait(12); assert.equal(s.shut, 0, 'and only while you stand on it');
assert(walk([3, 4], [3, 2])); face(1); pulse(2); sing(); assert(s.echo); assert.equal(s.cut.length, 0); assert(walk([3, 4], [1, 4]));
until(() => s.cut.length === 1, 'the echo breaks the wall'); assert(s.latch); assert.equal(s.foe.seenX, 3, 'and the Hark hears it');
until(() => s.foe.x === 3 && s.foe.y === 2, 'it comes to the noise'); until(() => s.foe.x >= 7, 'then wanders back'); assert.equal(s.health, 3, 'two tiles away is safe');
Object.assign(s.foe, { x: 10, y: 5, mode: 'rest', t: -400, seenX: -1 }); assert(walk([3, 4], [3, 2], [7, 2], [7, 3], [9, 3])); face(1);
tune(2, 0); pulse(0); sing(); assert(!s.chime, 'a burst falls short'); assert(s.msg.includes('staying power'));
tune(2, 2); pulse(1); sing(); assert(!s.chime, 'the chime will not be cut'); tune(2, 0); sing(); assert(s.chime); assert.equal(s.foe.seenX, 9);
until(() => s.door === 1, 'chime door'); assert(walk([9, 7])); assert(s.won);

// A sine soothes it; a held push slides a block all the way
s = newGame(4); Object.assign(s, { x: 8, y: 3, dir: 1 }); Object.assign(s.foe, { x: 10, y: 3, mode: 'wander', t: 0 }); tune(0, 0); sing(); assert(s.foe.mode === 'rest' && s.foe.t < 0, 'lulled');
wait(60); assert.equal(s.health, 3);
s = newGame(3); s.pulseOn = true; s.items.find(i => i.kind === 'resonator').where = 'carried'; Object.assign(s, { x: 4, y: 2, dir: 1 }); tune(0, 1); pulse(1); sing(); assert(s.blocks[0].sunk, 'slid into the shaft in one note');
s = newGame(3); Object.assign(s, { x: 12, y: 5, still: 30 }); wait(1); assert(walk([12, 6])); wait(40); assert.deepEqual([s.x, s.y, s.health], [12, 5, 3], 'the water washes you back unhurt');

// Its shell holds from the front, and a feed always ends
s = newGame(2); s.items.find(i => i.kind === 'hook').where = 'carried'; s.hand = 20; s.lampOpen = false; Object.assign(s, { x: 8, y: 8, dir: 0 }); Object.assign(s.foe, { x: 8, y: 7, dir: 2, mode: 'rest', t: 0 }); use(); assert.equal(s.foe.hp, 6);
s = newGame(2); const lp = kind('lantern'); s.bag[0] = -1; Object.assign(lp, { where: 'floor', x: 8, y: 8 }); until(() => s.foe.mode === 'feed', 'feed'); until(() => s.foe.mode === 'wander', 'feed ends'); assert(!s.lampOpen);

// Saves from the last version still load
const old = JSON.parse(JSON.stringify(newGame(1))); old.v = 2; delete old.foe; delete old.lampOpen; delete old.swing; s = revive(old); assert.equal(s.lampOpen, true); assert.equal(s.foe, null); step(s, []);
assert.equal(revive({ v: 1 }), null); assert.equal(revive(null), null);
console.log('all playthrough checks passed');
