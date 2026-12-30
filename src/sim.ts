// Fathomlight simulation: pure and deterministic. No DOM, no rendering, no clock.
import { LEVELS } from './levels.js';
import type { Kind, FixtureId } from './levels.js';
export const TPS = 20;
export const DX = [0, 1, 0, -1];
export const DY = [-1, 0, 1, 0];
export const SAVE_VERSION = 2;

export interface Item { id: number; kind: Kind; x: number; y: number; where: 'floor' | 'carried' | 'air' | 'chute' | 'used' | 'well'; dir: number; left: number; t: number }
export type Cmd =
  | { c: 'move'; rel: 0 | 1 | 2 | 3 } | { c: 'turn'; by: 1 | -1 }
  | { c: 'use' } | { c: 'fixture'; id: FixtureId } | { c: 'grab'; id: number }
  | { c: 'throw' } | { c: 'drop' } | { c: 'slot'; i: number };
export type Ev = 'step' | 'wade' | 'bump' | 'turn' | 'grab' | 'drop' | 'throw' | 'land' | 'clank' | 'gate' | 'valve' | 'fire' | 'vent' | 'burn' | 'swept' | 'splash' | 'tick' | 'lever' | 'lift' | 'level' | 'win';

export const WEIGHT: Record<Kind, number> = { lantern: 1, coal: 1, ballast: 3, cork: 1, cog: 1 };
export const TARGET = 7;
const CHUTE = { x: 1, y: 4 };

// ---- the tide ----
export const TIDE_PERIOD = 20 * TPS;
export const HOLD = 12 * TPS;
/** Below WADE you can step into a channel. Above SWEEP it carries you out. */
export const WADE = 0.2, SWEEP = 0.32;
const WADE_COOL = 14;

const initial = () => ({
  v: SAVE_VERSION, tick: 0, level: 0, x: 0, y: 0, dir: 0, dryX: 0, dryY: 0, cool: 0, health: 3,
  hand: -1, bag: [-1, -1, -1], items: [] as Item[],
  gate: 0, door: 0, gateOpen: false, doorOpen: false,
  lit: false, a: 0, b: 0, pressure: 0, steady: 0,
  phase: 0, hold: 0, cogFitted: false, sawTide: false,
  leaving: 0, won: false, msg: '', ev: [] as Ev[],
});
export type State = ReturnType<typeof initial>;

export function newGame(level = 0): State { const s = initial(); enter(s, level); if (level) giveLamp(s); return s; }
function giveLamp(s: State) { s.items.push({ id: 0, kind: 'lantern', x: 0, y: 0, where: 'carried', dir: 0, left: 0, t: 0 }); s.bag[0] = 0; }
function enter(s: State, n: number) {
  const L = LEVELS[n], keep = new Set([s.hand, ...s.bag]);
  s.items = s.items.filter(i => keep.has(i.id));
  for (const i of L.items) s.items.push({ ...i, where: 'floor', dir: 0, left: 0, t: 0 });
  Object.assign(s, { level: n, ...L.start, dryX: L.start.x, dryY: L.start.y, cool: 0, health: 3, gate: 0, door: 0, gateOpen: false, doorOpen: false, lit: false, a: 0, b: 0, pressure: 0, steady: 0, phase: TIDE_PERIOD * .72, hold: 0, cogFitted: false, sawTide: false, leaving: 0, msg: L.intro });
}

export const cellAt = (s: State, x: number, y: number) => LEVELS[s.level].map[y]?.[x] ?? '#';
export function solid(s: State, x: number, y: number) {
  const c = cellAt(s, x, y);
  return c === '#' || c === 'O' || c === 'W' || (c === 'G' && s.gate < 1) || (c === 'D' && s.door < 1);
}
export const hasTide = (s: State) => LEVELS[s.level].map.some(r => r.includes('~'));
/** Water height, 0 at dead low tide to 1 at high. */
export const tide = (s: State) => .5 - .5 * Math.cos(s.phase / TIDE_PERIOD * Math.PI * 2);
export const rising = (s: State) => s.phase < TIDE_PERIOD / 2;
/** Jets fire in a wave across the row, each on for 1.5 s of every 4 s. */
export const jetOn = (s: State, x: number) => s.lit && (s.tick + x * 12) % 80 < 30;
export const itemOf = (s: State, id: number) => s.items.find(i => i.id === id);
const ahead = (s: State) => ({ x: s.x + DX[s.dir], y: s.y + DY[s.dir] });

/** A nudge for whatever the player still has to do. */
export function hint(s: State): string {
  const has = (k: Kind) => s.items.some(i => i.kind === k && i.where === 'carried');
  if (s.level === 0) {
    if (!s.gateOpen) return has('ballast') ? 'South of the lamp is a shaft with a scale beyond it. Face it and throw the ballast.' : 'Find something heavy in the lamp room and pick it up.';
    if (!s.lit) return has('coal') ? 'Hold the coal in your hand, face the firebox and use it.' : 'The gate on the east side is open. The boiler beyond it needs fuel.';
    if (!s.doorOpen) return 'One pip adds one, two pips add two. Turn both valves until the needle rests in the red band at 7.';
    return 'Go through the south door. Watch one jet, and step through just after it drops.';
  }
  if (!s.gateOpen) {
    if (s.items.some(i => i.where === 'well')) return 'The float is in the well. Wait for high tide to lift it.';
    if (has('cork')) return 'North, beside the locked gate, is a well with a switch above it. Put the cork float in, then let the water do the lifting.';
    return 'Wait for the tide to fall, then wade the short north channel and search the room beyond.';
  }
  if (!s.cogFitted) return has('cog') ? 'Take the cog back to the tide clock. Hold it in your hand and use the clock.' : 'The north gate is open. Something the clock is missing lies beyond it.';
  return 'The east channel is too long for one low tide. Use the clock at low water to hold the tide for 12 seconds, then go.';
}

function grab(s: State, it: Item) {
  const a = ahead(s), near = (it.x === s.x && it.y === s.y) || (it.x === a.x && it.y === a.y);
  if (it.where !== 'floor' || !near) { s.msg = 'Too far away to reach.'; return; }
  if (cellAt(s, it.x, it.y) === '~' && tide(s) > SWEEP) { s.msg = 'It is under the water. Wait for the tide to fall.'; return; }
  if (s.hand >= 0) {
    const free = s.bag.indexOf(-1);
    if (free < 0) { s.msg = 'Your hands and satchel are full.'; return; }
    s.bag[free] = s.hand;
  }
  s.hand = it.id; it.where = 'carried'; s.ev.push('grab');
  s.msg = {
    lantern: 'A shutter lamp, still warm.', ballast: 'Iron ballast. Heavy enough to hold something down.', coal: 'A pressed coal brick, stamped with an anchor.',
    cork: 'A cork float in copper bands. It wants to rise.', cog: 'A brass cog with a square hole. It has been filed to fit something.',
  }[it.kind];
}

function fixture(s: State, id: FixtureId) {
  const f = LEVELS[s.level].fixtures.find(q => q.id === id);
  if (!f) return;
  if (f.x !== s.x || f.y !== s.y || f.dir !== s.dir) { s.msg = 'Stand right in front of it first.'; return; }
  const h = itemOf(s, s.hand);
  if (id === 'gauge') s.msg = s.lit ? 'The needle should rest in the red band.' : 'The needle is dead. No fire, no steam.';
  else if (id === 'fire') {
    if (s.lit) s.msg = 'The firebox roars.';
    else if (h?.kind === 'coal') { h.where = 'used'; s.hand = -1; s.lit = true; s.ev.push('fire'); s.msg = 'The coal catches. Pipes knock awake all around you.'; }
    else s.msg = 'An empty firebox. A pilot flame waits for fuel in your hand.';
  } else if (id === 'clock') {
    if (!s.cogFitted) {
      if (h?.kind === 'cog') { h.where = 'used'; s.hand = -1; s.cogFitted = true; s.ev.push('lever'); s.msg = 'The cog drops into place. The brake lever can now hold the tide still.'; }
      else s.msg = 'The hand shows the tide: low at the bottom, high at the top. The brake lever hangs loose, missing a cog.';
    } else if (s.hold > 0) s.msg = 'The brake is already straining.';
    else { s.hold = HOLD; s.ev.push('lever'); s.msg = tide(s) <= WADE ? 'The clock stops at low water. It will not hold for long. Go!' : 'The clock stops, but the water stays high. The brake will slip in a moment.'; }
  } else {
    if (id === 'valveA') s.a = (s.a + 1) % 4; else s.b = (s.b + 1) % 4;
    s.ev.push('valve'); s.msg = s.lit ? 'The wheel turns, and the needle answers.' : 'The wheel turns freely. Nothing pushes back.';
  }
}

function intoWell(s: State, h: Item, x: number, y: number) { h.where = 'well'; h.x = x; h.y = y; s.ev.push('splash'); s.msg = 'The float bobs in the well, just short of the switch above it.'; }
function release(s: State, thrown: boolean) {
  const h = itemOf(s, s.hand);
  if (!h) { s.msg = 'Your hand is empty.'; return; }
  const a = ahead(s); s.hand = -1;
  if (!thrown && h.kind === 'cork' && cellAt(s, a.x, a.y) === 'W') { intoWell(s, h, a.x, a.y); return; }
  h.x = s.x; h.y = s.y; h.dir = s.dir; h.t = 0; h.where = 'air'; h.left = thrown ? 3 : 0;
  s.ev.push(thrown ? 'throw' : 'drop');
  if (!thrown) land(s, h);
}
function land(s: State, h: Item) {
  h.where = 'floor'; h.t = 0;
  const c = cellAt(s, h.x, h.y);
  if (c === 'W') intoWell(s, h, h.x, h.y);
  else if (c === 'P' || (c === 'T' && WEIGHT[h.kind] < 3)) {
    h.where = 'chute'; s.msg = c === 'P' ? 'It drops into the shaft and rattles away through a pipe.' : 'Too light. The scale tips it into the shaft.';
  } else s.ev.push(c === 'T' ? 'clank' : c === '~' ? 'splash' : 'land');
}
function hurt(s: State, ev: Ev, msg: string) {
  s.health--; s.cool = 8; s.ev.push(ev); s.msg = msg;
  if (s.health <= 0) { const b = s.level === 0 ? { x: 9, y: 5 } : LEVELS[s.level].start; s.health = 3; s.x = s.dryX = b.x; s.y = s.dryY = b.y; s.msg = 'You come to somewhere dry, battered but breathing.'; }
}

export function step(s: State, cmds: Cmd[]) {
  s.ev = [];
  if (s.won) return;
  s.tick++;
  if (s.leaving) {
    if (++s.leaving > 44) { enter(s, s.level + 1); s.ev.push('level'); }
    return;
  }
  if (s.cool > 0) s.cool--;
  for (const k of cmds) {
    if (k.c === 'turn') { s.dir = (s.dir + k.by + 4) % 4; s.ev.push('turn'); }
    else if (k.c === 'move') {
      if (s.cool > 0) continue;
      const d = (s.dir + k.rel) % 4, nx = s.x + DX[d], ny = s.y + DY[d], c = cellAt(s, nx, ny);
      if (c === 'W') { s.msg = 'A narrow well. A switch hangs above the water, out of reach of the highest tide.'; s.ev.push('bump'); }
      else if (solid(s, nx, ny)) s.ev.push('bump');
      else if (c === 'P') { s.msg = 'An open shaft. Too wide to cross, but not too wide to throw across.'; s.ev.push('bump'); }
      else if (c === '~' && cellAt(s, s.x, s.y) !== '~' && tide(s) > WADE) { s.msg = 'Too deep to wade. Wait for the tide to fall.'; s.ev.push('bump'); }
      else { const wet = c === '~' || cellAt(s, s.x, s.y) === '~'; s.x = nx; s.y = ny; s.cool = wet ? WADE_COOL : 4; s.ev.push(wet ? 'wade' : 'step'); }
    } else if (k.c === 'grab') { const it = itemOf(s, k.id); if (it) grab(s, it); }
    else if (k.c === 'fixture') fixture(s, k.id);
    else if (k.c === 'throw') release(s, true);
    else if (k.c === 'drop') release(s, false);
    else if (k.c === 'slot') { const t = s.bag[k.i]; s.bag[k.i] = s.hand; s.hand = t; }
    else {
      const a = ahead(s), f = LEVELS[s.level].fixtures.find(q => q.x === s.x && q.y === s.y && q.dir === s.dir);
      const it = s.items.find(i => i.where === 'floor' && ((i.x === s.x && i.y === s.y) || (i.x === a.x && i.y === a.y)));
      if (f) fixture(s, f.id);
      else if (cellAt(s, a.x, a.y) === 'W' && itemOf(s, s.hand)?.kind === 'cork') release(s, false);
      else if (it) grab(s, it); else s.msg = 'Nothing here to use.';
    }
  }
  for (const h of s.items) {
    if (h.where === 'air' && ++h.t >= 4) {
      h.t = 0;
      const nx = h.x + DX[h.dir], ny = h.y + DY[h.dir], well = cellAt(s, nx, ny) === 'W' && h.kind === 'cork';
      if (h.left > 0 && (well || !solid(s, nx, ny))) { h.x = nx; h.y = ny; h.left = well ? 0 : h.left - 1; } else h.left = 0;
      if (h.left === 0) land(s, h);
    } else if (h.where === 'chute' && ++h.t >= 24) {
      h.where = 'floor'; h.x = CHUTE.x; h.y = CHUTE.y; s.ev.push('land'); s.msg = 'Something clatters out of the return chute in the lamp room.';
    }
  }
  if (s.level === 0) boiler(s); else tides(s);
  if (s.gateOpen) s.gate = Math.min(1, s.gate + 1 / 30);
  if (s.doorOpen) s.door = Math.min(1, s.door + 1 / 30);

  const c = cellAt(s, s.x, s.y);
  if (c !== '~') { s.dryX = s.x; s.dryY = s.y; }
  if (c === 'L') { s.leaving = 1; s.ev.push('lift'); s.msg = 'The lift drops toward the sound of water.'; }
  if (c === 'X') { s.won = true; s.ev.push('win'); s.msg = 'Dry stone, and a stair going down.'; }
}

function boiler(s: State) {
  if (!s.gateOpen && s.items.some(i => i.where === 'floor' && cellAt(s, i.x, i.y) === 'T')) { s.gateOpen = true; s.ev.push('gate'); s.msg = 'The scale sinks. In the lamp room, a gate winds itself open.'; }
  const want = s.lit ? s.a + s.b * 2 : 0;
  s.pressure += (want - s.pressure) * 0.08;
  if (s.pressure > 8.6) { s.a = 0; s.b = 0; s.ev.push('vent'); s.msg = 'The safety valve shrieks and both wheels spin back to zero.'; }
  s.steady = s.lit && want === TARGET && Math.abs(s.pressure - TARGET) < 0.2 ? s.steady + 1 : 0;
  if (s.steady > 15 && !s.doorOpen) { s.doorOpen = true; s.ev.push('gate'); s.msg = 'Steady pressure. The south door unlocks with a long sigh.'; }
  if (cellAt(s, s.x, s.y) === 'J' && jetOn(s, s.x)) { s.y = 7; hurt(s, 'burn', 'Steam! It throws you back. Wait for the jet to drop.'); }
}
function tides(s: State) {
  if (s.hold > 0) { if (--s.hold === 0) { s.ev.push('lever'); s.msg = 'The brake slips. The clock is running again.'; } }
  else s.phase = (s.phase + 1) % TIDE_PERIOD;
  if (s.tick % (s.hold > 0 ? 5 : 20) === 0) s.ev.push('tick');
  const h = tide(s);
  if (!s.sawTide && h <= WADE) { s.sawTide = true; s.msg = 'The channels have drained. You could wade now.'; }
  if (!s.gateOpen && h > .85 && s.items.some(i => i.where === 'well')) { s.gateOpen = true; s.ev.push('gate'); s.msg = 'The float rises and strikes the switch. The gate beside the well winds open.'; }
  if (cellAt(s, s.x, s.y) === '~' && h > SWEEP) { s.x = s.dryX; s.y = s.dryY; hurt(s, 'swept', 'The tide takes your feet and throws you back where you came in.'); }
}
