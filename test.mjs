import assert from 'node:assert';
import { newGame, step, jetOn, tide, itemOf, DX, DY, WADE } from './public/sim.js';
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
walk([9, 8]); walk(...EAST); assert(s.won, 'reached the way out'); assert.equal(s.health, 3);

// ---- Nothing needed can be lost ----
s = newGame(1); s.bag[0] = -1; Object.assign(s, { x: 6, y: 1, dir: 2, hand: 0 }); act({ c: 'throw' }); wait(30);
assert.deepEqual([kind('lantern').where, kind('lantern').x, kind('lantern').y], ['floor', 6, 2], 'the well takes only the float');
console.log('all playthrough checks passed');
