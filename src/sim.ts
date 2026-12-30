// Fathomlight simulation: pure and deterministic. No DOM, no rendering, no clock.
export const TPS = 20;
export const MAP = [
  '#############',
  '#..O..#.....#',
  '#.....#.....#',
  '#.....G.....#',
  '#.....#.....#',
  '###.###.....#',
  '###.#####D###',
  '###P###.....#',
  '###T###JJJJJ#',
  '#######..L..#',
  '#############',
];
export const DX = [0, 1, 0, -1];
export const DY = [-1, 0, 1, 0];

export type Kind = 'lantern' | 'ballast' | 'coal';
export interface Item { id: number; kind: Kind; x: number; y: number; where: 'floor' | 'carried' | 'air' | 'chute' | 'burnt'; dir: number; left: number; t: number }
export type FixtureId = 'fire' | 'valveA' | 'valveB' | 'gauge';
export interface Fixture { id: FixtureId; x: number; y: number; dir: number }
export type Cmd =
  | { c: 'move'; rel: 0 | 1 | 2 | 3 } | { c: 'turn'; by: 1 | -1 }
  | { c: 'use' } | { c: 'fixture'; id: FixtureId } | { c: 'grab'; id: number }
  | { c: 'throw' } | { c: 'drop' } | { c: 'slot'; i: number };
export type Ev = 'step' | 'bump' | 'turn' | 'grab' | 'drop' | 'throw' | 'land' | 'clank' | 'gate' | 'valve' | 'fire' | 'vent' | 'burn' | 'win';

export const FIXTURES: Fixture[] = [
  { id: 'fire', x: 9, y: 1, dir: 0 },
  { id: 'gauge', x: 11, y: 3, dir: 1 },
  { id: 'valveA', x: 11, y: 2, dir: 1 },
  { id: 'valveB', x: 11, y: 4, dir: 1 },
];
export const WEIGHT: Record<Kind, number> = { lantern: 1, coal: 1, ballast: 3 };
export const TARGET = 7;
const CHUTE = { x: 1, y: 4 };

export function newGame() {
  const item = (id: number, kind: Kind, x: number, y: number): Item => ({ id, kind, x, y, where: 'floor', dir: 0, left: 0, t: 0 });
  return {
    tick: 0, x: 3, y: 4, dir: 0, cool: 0, health: 3,
    hand: -1, bag: [-1, -1, -1],
    items: [item(0, 'lantern', 2, 2), item(1, 'ballast', 5, 1), item(2, 'coal', 7, 4)],
    gate: 0, door: 0, gateOpen: false, doorOpen: false,
    lit: false, a: 0, b: 0, pressure: 0, steady: 0, won: false,
    msg: 'The great lamp is cold. Somewhere below, water is moving.', ev: [] as Ev[],
  };
}
export type State = ReturnType<typeof newGame>;

const cell = (x: number, y: number) => MAP[y]?.[x] ?? '#';
export function solid(s: State, x: number, y: number) {
  const c = cell(x, y);
  return c === '#' || c === 'O' || (c === 'G' && s.gate < 1) || (c === 'D' && s.door < 1);
}
/** Jets fire in a wave across the row, each on for 1.5 s of every 4 s. */
export const jetOn = (s: State, x: number) => s.lit && (s.tick + x * 12) % 80 < 30;
export const itemOf = (s: State, id: number) => s.items.find(i => i.id === id);

function grab(s: State, it: Item) {
  const ax = s.x + DX[s.dir], ay = s.y + DY[s.dir];
  const near = (it.x === s.x && it.y === s.y) || (it.x === ax && it.y === ay);
  if (it.where !== 'floor' || !near) { s.msg = 'Too far away to reach.'; return; }
  if (s.hand >= 0) {
    const free = s.bag.indexOf(-1);
    if (free < 0) { s.msg = 'Your hands and satchel are full.'; return; }
    s.bag[free] = s.hand;
  }
  s.hand = it.id; it.where = 'carried'; s.ev.push('grab');
  s.msg = { lantern: 'A shutter lamp, still warm.', ballast: 'Iron ballast. Heavy enough to hold something down.', coal: 'A pressed coal brick, stamped with an anchor.' }[it.kind];
}

function fixture(s: State, id: FixtureId) {
  const f = FIXTURES.find(q => q.id === id)!;
  if (f.x !== s.x || f.y !== s.y || f.dir !== s.dir) { s.msg = 'Stand right in front of it first.'; return; }
  if (id === 'gauge') { s.msg = s.lit ? 'The needle should rest in the red band.' : 'The needle is dead. No fire, no steam.'; return; }
  if (id === 'fire') {
    const h = itemOf(s, s.hand);
    if (s.lit) s.msg = 'The firebox roars.';
    else if (h?.kind === 'coal') { h.where = 'burnt'; s.hand = -1; s.lit = true; s.ev.push('fire'); s.msg = 'The coal catches. Pipes knock awake all around you.'; }
    else s.msg = 'An empty firebox. A pilot flame waits for fuel in your hand.';
    return;
  }
  if (id === 'valveA') s.a = (s.a + 1) % 4; else s.b = (s.b + 1) % 4;
  s.ev.push('valve');
  s.msg = s.lit ? 'The wheel turns, and the needle answers.' : 'The wheel turns freely. Nothing pushes back.';
}

function release(s: State, thrown: boolean) {
  const h = itemOf(s, s.hand);
  if (!h) { s.msg = 'Your hand is empty.'; return; }
  s.hand = -1; h.x = s.x; h.y = s.y; h.dir = s.dir; h.t = 0;
  h.where = 'air'; h.left = thrown ? 3 : 0;
  s.ev.push(thrown ? 'throw' : 'drop');
  if (!thrown) land(s, h);
}

function land(s: State, h: Item) {
  h.where = 'floor'; h.t = 0;
  const c = cell(h.x, h.y);
  if (c === 'P' || (c === 'T' && WEIGHT[h.kind] < 3)) {
    h.where = 'chute';
    s.msg = c === 'P' ? 'It drops into the shaft and rattles away through a pipe.' : 'Too light. The scale tips it into the shaft.';
  } else s.ev.push(c === 'T' ? 'clank' : 'land');
}

export function step(s: State, cmds: Cmd[]) {
  s.ev = [];
  s.tick++;
  if (s.cool > 0) s.cool--;
  if (!s.won) for (const k of cmds) {
    if (k.c === 'turn') { s.dir = (s.dir + k.by + 4) % 4; s.ev.push('turn'); }
    else if (k.c === 'move') {
      const d = (s.dir + k.rel) % 4, nx = s.x + DX[d], ny = s.y + DY[d];
      if (solid(s, nx, ny)) s.ev.push('bump');
      else if (cell(nx, ny) === 'P') { s.msg = 'An open shaft. Too wide to cross, but not too wide to throw across.'; s.ev.push('bump'); }
      else { s.x = nx; s.y = ny; s.cool = 4; s.ev.push('step'); }
    } else if (k.c === 'grab') { const it = itemOf(s, k.id); if (it) grab(s, it); }
    else if (k.c === 'fixture') fixture(s, k.id);
    else if (k.c === 'throw') release(s, true);
    else if (k.c === 'drop') release(s, false);
    else if (k.c === 'slot') { const t = s.bag[k.i]; s.bag[k.i] = s.hand; s.hand = t; }
    else if (k.c === 'use') {
      const f = FIXTURES.find(q => q.x === s.x && q.y === s.y && q.dir === s.dir);
      const it = s.items.find(i => i.where === 'floor' && ((i.x === s.x && i.y === s.y) || (i.x === s.x + DX[s.dir] && i.y === s.y + DY[s.dir])));
      if (f) fixture(s, f.id); else if (it) grab(s, it); else s.msg = 'Nothing here to use.';
    }
  }
  for (const h of s.items) {
    if (h.where === 'air' && ++h.t >= 4) {
      h.t = 0;
      const nx = h.x + DX[h.dir], ny = h.y + DY[h.dir];
      if (h.left > 0 && !solid(s, nx, ny)) { h.x = nx; h.y = ny; h.left--; } else h.left = 0;
      if (h.left === 0) land(s, h);
    } else if (h.where === 'chute' && ++h.t >= 24) {
      h.where = 'floor'; h.x = CHUTE.x; h.y = CHUTE.y; s.ev.push('land');
      s.msg = 'Something clatters out of the return chute in the lamp room.';
    }
  }
  const held = s.items.some(i => i.where === 'floor' && cell(i.x, i.y) === 'T');
  if (held && !s.gateOpen) { s.gateOpen = true; s.ev.push('gate'); s.msg = 'The scale sinks. In the lamp room, a gate winds itself open.'; }
  if (s.gateOpen) s.gate = Math.min(1, s.gate + 1 / 30);

  const want = s.lit ? s.a + s.b * 2 : 0;
  s.pressure += (want - s.pressure) * 0.08;
  if (s.pressure > 8.6) { s.a = 0; s.b = 0; s.ev.push('vent'); s.msg = 'The safety valve shrieks and both wheels spin back to zero.'; }
  s.steady = s.lit && want === TARGET && Math.abs(s.pressure - TARGET) < 0.2 ? s.steady + 1 : 0;
  if (s.steady > 15 && !s.doorOpen) { s.doorOpen = true; s.ev.push('gate'); s.msg = 'Steady pressure. The south door unlocks with a long sigh.'; }
  if (s.doorOpen) s.door = Math.min(1, s.door + 1 / 30);

  if (cell(s.x, s.y) === 'J' && jetOn(s, s.x)) {
    s.health--; s.y = 7; s.cool = 8; s.ev.push('burn'); s.msg = 'Steam! It throws you back. Wait for the jet to drop.';
    if (s.health <= 0) { s.health = 3; s.x = 9; s.y = 5; s.msg = 'You come to by the boiler, scalded but breathing.'; }
  }
  if (cell(s.x, s.y) === 'L' && !s.won) { s.won = true; s.ev.push('win'); s.msg = 'The lift drops toward the Keeper\u2019s Quarters.'; }
}
