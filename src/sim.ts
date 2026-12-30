// Fathomlight simulation: pure and deterministic. No DOM, no rendering, no clock.
import { LEVELS } from './levels.js';
import type { Kind, FixtureId } from './levels.js';
export const TPS = 20;
export const DX = [0, 1, 0, -1];
export const DY = [-1, 0, 1, 0];
export const SAVE_VERSION = 5;

export interface Item { id: number; kind: Kind; x: number; y: number; where: 'floor' | 'carried' | 'air' | 'chute' | 'used' | 'well'; dir: number; left: number; t: number }
export type Cmd =
  | { c: 'move'; rel: 0 | 1 | 2 | 3 } | { c: 'turn'; by: 1 | -1 }
  | { c: 'use' } | { c: 'fixture'; id: FixtureId } | { c: 'grab'; id: number }
  | { c: 'throw' } | { c: 'drop' } | { c: 'slot'; i: number } | { c: 'lamp' } | { c: 'pitch' } | { c: 'wave' } | { c: 'sound' } | { c: 'pulse' };
export type Ev = 'step' | 'wade' | 'bump' | 'turn' | 'grab' | 'drop' | 'throw' | 'land' | 'clank' | 'gate' | 'valve' | 'fire' | 'vent' | 'burn' | 'swept' | 'splash' | 'tick' | 'lever' | 'lift' | 'level' | 'win' | 'lamp' | 'swing' | 'hit' | 'skid' | 'snarl' | 'bitten' | 'feed' | 'prowl' | 'slain' | 'drink' | 'note' | 'tune' | 'shove' | 'crumble' | 'shatter' | 'hush' | 'crash' | 'bell';
export type Mode = 'wander' | 'search' | 'hunt' | 'lured' | 'bite' | 'rest' | 'feed' | 'dead';
export interface Foe { x: number; y: number; dir: number; hp: number; mode: Mode; t: number; seenX: number; seenY: number; way: number }

export const WEIGHT: Record<Kind, number> = { lantern: 1, coal: 1, ballast: 3, cork: 1, cog: 1, hook: 1, key: 1, tonic: 1, resonator: 1, clapper: 1, reed: 1 };
export const TARGET = 7;
const CHUTE = { x: 1, y: 4 };

// ---- the tide ----
export const TIDE_PERIOD = 20 * TPS;
export const HOLD = 12 * TPS;
/** Below WADE you can step into a channel. Above SWEEP it carries you out. */
export const WADE = 0.2, SWEEP = 0.32;
const WADE_COOL = 14;

// ---- the Lanternjaw ----
export const FOE_HP = 6, FEED = 5 * TPS, WINDUP = 12;
/** How far it notices you, in tiles walked, with the lamp open and with it shuttered. */
export const SEE_LIGHT = 9, SEE_DARK = 1, SEE_BAIT = 14;
const PACE: Partial<Record<Mode, number>> = { wander: 14, search: 11, hunt: 8, lured: 8 };

// ---- resonance ----
// Pitch picks the material: 0 low moves stone, 1 middle moves water, 2 high moves glass.
// Waveform picks the action: 0 sine calms, 1 square pushes, 2 sawtooth cuts.
export interface Block { x: number; y: number; sunk: boolean }
// Pulse picks the delivery: 0 burst sounds now, 1 hold carries twice as far and is heard everywhere,
// 2 echo waits, then sounds from where you stood.
export interface Echo { x: number; y: number; dir: number; t: number; p: number; w: number }
export const STILL = 8 * TPS, REACH = 4, FAR = 8, ECHO = 4 * TPS, HEAR = 12, LULL = 6 * TPS;
const PULSE = ['burst', 'hold', 'echo'];
const PITCH = ['low', 'middle', 'high'], WAVE = ['sine', 'square', 'sawtooth'];
const cutAt = (s: State, x: number, y: number) => s.cut.includes(x + ',' + y);
const blockAt = (s: State, x: number, y: number) => s.blocks.find(b => !b.sunk && b.x === x && b.y === y);
const pit = (s: State, x: number, y: number) => cellAt(s, x, y) === 'P' && !s.blocks.some(b => b.sunk && b.x === x && b.y === y);
const tuned = (s: State) => s.items.some(i => i.kind === 'resonator' && i.where === 'carried');

const initial = () => ({
  v: SAVE_VERSION, tick: 0, level: 0, x: 0, y: 0, dir: 0, dryX: 0, dryY: 0, cool: 0, health: 3,
  hand: -1, bag: [-1, -1, -1], items: [] as Item[],
  gate: 0, door: 0, gateOpen: false, doorOpen: false,
  lit: false, a: 0, b: 0, pressure: 0, steady: 0,
  phase: 0, hold: 0, cogFitted: false, sawTide: false,
  lampOpen: true, swing: 0, foe: null as Foe | null,
  pitch: 0, wave: 0, ring: 0, still: 0, bellRung: false, blocks: [] as Block[], cut: [] as string[],
  pulse: 0, pulseOn: false, echo: null as Echo | null, shut: 0, latch: false, chime: false, notP: 0, notW: 0, notH: false,
  leaving: 0, won: false, msg: '', ev: [] as Ev[],
});
export type State = ReturnType<typeof initial>;

export function newGame(level = 0): State { const s = initial(); if (level) giveLamp(s);
  if (level >= 4) { s.items.push({ id: 30, kind: 'resonator', x: 0, y: 0, where: 'carried', dir: 0, left: 0, t: 0 }); s.bag[1] = 30; }
  enter(s, level); return s; }
/** Accept a save from this version or an older one, or return null. */
export function revive(d: any): State | null {
  if (!d || !(d.v >= 2 && d.v <= SAVE_VERSION) || !Array.isArray(d.items) || !LEVELS[d.level] || d.won) return null;
  return { ...initial(), ...d, v: SAVE_VERSION };
}
function giveLamp(s: State) { s.items.push({ id: 0, kind: 'lantern', x: 0, y: 0, where: 'carried', dir: 0, left: 0, t: 0 }); s.bag[0] = 0; }
function enter(s: State, n: number) {
  const L = LEVELS[n], keep = new Set([s.hand, ...s.bag]);
  s.items = s.items.filter(i => keep.has(i.id));
  for (const i of L.items) s.items.push({ ...i, where: 'floor', dir: 0, left: 0, t: 0 });
  Object.assign(s, { level: n, ...L.start, dryX: L.start.x, dryY: L.start.y, cool: 0, health: 3, gate: 0, door: 0, gateOpen: false, doorOpen: false, lit: false, a: 0, b: 0, pressure: 0, steady: 0, phase: TIDE_PERIOD * .72, hold: 0, cogFitted: false, sawTide: false, swing: 0, leaving: 0, msg: L.intro });
  Object.assign(s, { ring: 0, still: 0, bellRung: false, echo: null, shut: 0, latch: false, chime: false, cut: [], blocks: L.map.flatMap((row, y) => [...row].flatMap((c, x) => c === 'B' ? [{ x, y, sunk: false }] : [])) });
  s.foe = L.foe ? { x: L.foe.x, y: L.foe.y, dir: L.foe.dir, hp: FOE_HP, mode: 'wander', t: 0, seenX: -1, seenY: -1, way: 0 } : null;
  // Down here the lamp is needed, so anyone who left theirs behind finds a spare.
  if (n === 4 && !s.items.some(i => i.kind === 'resonator')) s.items.push({ id: 30, kind: 'resonator', x: L.start.x - 1, y: L.start.y - 1, where: 'floor', dir: 0, left: 0, t: 0 });
  if (L.foe && !L.foe.kind && !keep.has(0)) s.items.push({ id: 0, kind: 'lantern', x: L.start.x, y: L.start.y - 1, where: 'floor', dir: 0, left: 0, t: 0 });
}

export const cellAt = (s: State, x: number, y: number) => LEVELS[s.level].map[y]?.[x] ?? '#';
export function solid(s: State, x: number, y: number) {
  const c = cellAt(s, x, y);
  return c === '#' || c === 'O' || c === 'W' || (c === 'G' && s.gate < 1) || ((c === 'D' || c === 'K') && s.door < 1)
    || c === 'Q' || c === 'H' || (c === 'S' && s.shut < 1) || (c === 'C' && !cutAt(s, x, y)) || !!blockAt(s, x, y);
}
export const hasTide = (s: State) => LEVELS[s.level].map.some(r => r.includes('~'));
/** Water height, 0 at dead low tide to 1 at high. */
export const tide = (s: State) => .5 - .5 * Math.cos(s.phase / TIDE_PERIOD * Math.PI * 2);
export const rising = (s: State) => s.phase < TIDE_PERIOD / 2;
/** Jets fire in a wave across the row, each on for 1.5 s of every 4 s. */
export const jetOn = (s: State, x: number) => s.lit && (s.tick + x * 12) % 80 < 30;
export const itemOf = (s: State, id: number) => s.items.find(i => i.id === id);
const foeAt = (s: State, x: number, y: number) => !!s.foe && s.foe.hp > 0 && s.foe.x === x && s.foe.y === y;
const lampLit = (s: State) => s.lampOpen && itemOf(s, 0)?.where === 'carried';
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
  if (s.level === 4) {
    if (s.chime) return 'The south door of the big room is open. Go, and keep two tiles clear of the Hark.';
    if (!s.pulseOn) return 'Pick up the reed in the first room, and read the brass plate beside it.';
    if (!cutAt(s, 6, 2)) return 'The corner plate lifts the shutter only while you stand on it. Tune a low sawtooth, set the pulse to echo, sound it beside the shutter facing east, then get onto the plate before it goes off.';
    return 'The Hark comes to noise, but it only finds you by touch, so keep two tiles away. In the big room, face east along the row of shafts: the far glass chime wants a high sine, and only a held note carries that far.';
  }
  if (s.level === 3) {
    if (s.bellRung) return 'The bell opened the door east of it. Go through.';
    if (!tuned(s)) return 'Take the resonator from the north side of the first room, and read the chart on the west wall.';
    if (!s.blocks.some(b => b.sunk)) return 'Stone answers the low pitch, and one shape of sound pushes. Face the block from the corridor and try each shape.';
    if (has('clapper')) return 'Water answers the middle pitch, and the gentlest shape calms it. Still the falling water, then carry the clapper south to the bell.';
    if (!cutAt(s, 15, 3)) return 'The east wall of the big room is cracked. Low pitch again, but a push is not enough. Try the sharpest shape.';
    if (!cutAt(s, 17, 3)) return 'Glass answers the high pitch, and the sharp shape cuts.';
    return 'Take the clapper out of the open case.';
  }
  if (s.foe) {
    if (s.doorOpen) return 'The east door is open. The stair is just beyond it.';
    if (has('key')) return 'Hold the key in your hand, face the locked door at the east end of the south hall, and use it.';
    if (s.foe.hp <= 0) return 'The way is clear. Search the north-east room for a key.';
    if (!has('hook')) return 'It comes to light. Shutter the lamp and it can barely find you. There is something useful in the north-west room.';
    return 'Its shell turns a blade from the front. Leave the open lamp on the floor as bait, step back, and strike while it feeds. Or slip past in the dark to the north-east room.';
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
  if (s.foe?.mode === 'feed' && foeAt(s, it.x, it.y)) { s.msg = 'It has that clamped in its jaw.'; return; }
  if (cellAt(s, it.x, it.y) === 'Q' && !cutAt(s, it.x, it.y)) { s.msg = 'It is sealed behind thick glass.'; return; }
  if (cellAt(s, it.x, it.y) === '~' && tide(s) > SWEEP) { s.msg = 'It is under the water. Wait for the tide to fall.'; return; }
  if (it.kind === 'reed') { it.where = 'used'; s.pulseOn = true; s.ev.push('grab'); s.msg = 'A third reed. It clicks into the resonator by itself, and a new slide appears: pulse.'; return; }
  if (s.hand >= 0) {
    const free = s.bag.indexOf(-1);
    if (free < 0) { s.msg = 'Your hands and satchel are full.'; return; }
    s.bag[free] = s.hand;
  }
  s.hand = it.id; it.where = 'carried'; s.ev.push('grab');
  s.msg = {
    lantern: 'A shutter lamp, still warm.', ballast: 'Iron ballast. Heavy enough to hold something down.', coal: 'A pressed coal brick, stamped with an anchor.',
    cork: 'A cork float in copper bands. It wants to rise.', cog: 'A brass cog with a square hole. It has been filed to fit something.',
    hook: 'A boathook, long and sharp. It needs a soft place to land.', key: 'The keeper\u2019s key, with a wave cut into its bow.', tonic: 'Brine tonic. Hold it and use it to heal.',
    resonator: 'A brass resonator. It sets a pitch and a shape of sound, then throws the note ahead of you.', clapper: 'An iron bell clapper, heavy as a ham.', reed: '',
  }[it.kind];
}

function fixture(s: State, id: FixtureId) {
  const f = LEVELS[s.level].fixtures.find(q => q.id === id);
  if (!f) return;
  if (f.x !== s.x || f.y !== s.y || f.dir !== s.dir) { s.msg = 'Stand right in front of it first.'; return; }
  const h = itemOf(s, s.hand);
  if (id === 'plaque') s.msg = 'A brass plate. BURST sounds now. HOLD carries twice as far, and everything hears it. ECHO waits four seconds, then sounds from where you stood.';
  else if (id === 'chart') s.msg = 'A founder\u2019s chart. LOW moves stone, MIDDLE moves water, HIGH moves glass. Below are three shapes of wave, with no words.';
  else if (id === 'bell') {
    if (s.bellRung) s.msg = 'The great bell is still humming.';
    else if (h?.kind === 'clapper') { h.where = 'used'; s.hand = -1; s.bellRung = true; s.doorOpen = true; s.ev.push('bell', 'gate'); s.msg = 'You hang the clapper and let it swing. The note fills the foundry, and a door answers it.'; }
    else s.msg = 'A great bell with no clapper. It could not ring if you begged it.';
  }
  else if (id === 'gauge') s.msg = s.lit ? 'The needle should rest in the red band.' : 'The needle is dead. No fire, no steam.';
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
  else if (pit(s, h.x, h.y) || (c === 'T' && WEIGHT[h.kind] < 3)) {
    h.where = 'chute'; s.msg = c === 'P' ? 'It drops into the shaft and rattles away through a pipe.' : 'Too light. The scale tips it into the shaft.';
  } else s.ev.push(c === 'T' ? 'clank' : c === '~' ? 'splash' : 'land');
}
function hurt(s: State, ev: Ev, msg: string) {
  s.health--; s.cool = 8; s.ev.push(ev); s.msg = msg;
  if (s.health <= 0) { const b = s.level === 0 ? { x: 9, y: 5 } : LEVELS[s.level].start; s.health = 3; if (s.foe && s.foe.hp > 0) { const L = LEVELS[s.level].foe!; Object.assign(s.foe, { x: L.x, y: L.y, dir: L.dir, mode: 'wander', t: 0, seenX: -1, way: 0 }); }
    s.x = s.dryX = b.x; s.y = s.dryY = b.y; s.msg = 'You come to somewhere dry, battered but breathing.'; }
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
  if (s.swing > 0) s.swing--;
  if (s.ring > 0) s.ring--;
  if (s.still > 0 && --s.still === 0) {
    s.ev.push('crash'); s.msg = 'The water lets go and crashes down again.';
    if (cellAt(s, s.x, s.y) === 'F') { s.x = s.dryX; s.y = s.dryY; s.cool = 8; s.msg = 'The water crashes down and washes you back out of it.'; }
  }
  for (const k of cmds) {
    if (k.c === 'turn') { s.dir = (s.dir + k.by + 4) % 4; s.ev.push('turn'); }
    else if (k.c === 'move') {
      if (s.cool > 0) continue;
      const d = (s.dir + k.rel) % 4, nx = s.x + DX[d], ny = s.y + DY[d], c = cellAt(s, nx, ny);
      if (c === 'W') { s.msg = 'A narrow well. A switch hangs above the water, out of reach of the highest tide.'; s.ev.push('bump'); }
      else if (foeAt(s, nx, ny)) s.ev.push('bump');
      else if (solid(s, nx, ny)) { s.ev.push('bump'); if (c === 'K') s.msg = 'Locked. The plate is engraved with a wave.'; }
      else if (pit(s, nx, ny)) { s.msg = 'An open shaft. Too wide to cross, but not too wide to throw across.'; s.ev.push('bump'); }
      else if (c === 'F' && s.still <= 0) { s.msg = 'A sheet of falling water, heavy as a wall. It throws you back.'; s.ev.push('bump'); }
      else if (c === '~' && cellAt(s, s.x, s.y) !== '~' && tide(s) > WADE) { s.msg = 'Too deep to wade. Wait for the tide to fall.'; s.ev.push('bump'); }
      else { const wet = c === '~' || cellAt(s, s.x, s.y) === '~'; s.x = nx; s.y = ny; s.cool = wet ? WADE_COOL : 4; s.ev.push(wet ? 'wade' : 'step'); }
    } else if (k.c === 'grab') { const it = itemOf(s, k.id); if (it) grab(s, it); }
    else if (k.c === 'fixture') fixture(s, k.id);
    else if (k.c === 'throw') release(s, true);
    else if (k.c === 'drop') release(s, false);
    else if (k.c === 'slot') { const t = s.bag[k.i]; s.bag[k.i] = s.hand; s.hand = t; }
    else if (k.c === 'pitch' || k.c === 'wave') {
      if (!tuned(s)) continue;
      if (k.c === 'pitch') s.pitch = (s.pitch + 1) % 3; else s.wave = (s.wave + 1) % 3;
      s.ev.push('tune'); s.msg = `The resonator is set to a ${PITCH[s.pitch]} ${WAVE[s.wave]}.`;
    }
    else if (k.c === 'pulse') {
      if (!tuned(s) || !s.pulseOn) continue;
      s.pulse = (s.pulse + 1) % 3; s.ev.push('tune'); s.msg = `Pulse: ${PULSE[s.pulse]}.`;
    }
    else if (k.c === 'sound') sound(s);
    else if (k.c === 'lamp') {
      if (itemOf(s, 0)?.where !== 'carried') s.msg = 'You are not carrying a lamp.';
      else { s.lampOpen = !s.lampOpen; s.ev.push('lamp'); s.msg = s.lampOpen ? 'The shutter opens. You can see, and be seen.' : 'The shutter closes. You keep to the dark.'; }
    }
    else {
      const held = itemOf(s, s.hand);
      const a = ahead(s), f = LEVELS[s.level].fixtures.find(q => q.x === s.x && q.y === s.y && q.dir === s.dir);
      const it = s.items.find(i => i.where === 'floor' && ((i.x === s.x && i.y === s.y) || (i.x === a.x && i.y === a.y)));
      if (foeAt(s, a.x, a.y)) strike(s, held);
      else if (f) fixture(s, f.id);
      else if (cellAt(s, a.x, a.y) === 'K' && !s.doorOpen) {
        if (held?.kind === 'key') { held.where = 'used'; s.hand = -1; s.doorOpen = true; s.ev.push('gate'); s.msg = 'The key turns, and the door sinks into the floor.'; }
        else s.msg = 'Locked. It wants a key in your hand.';
      }
      else if (cellAt(s, a.x, a.y) === 'W' && itemOf(s, s.hand)?.kind === 'cork') release(s, false);
      else if (it) grab(s, it);
      else if (held?.kind === 'tonic') {
        if (s.health >= 3) s.msg = 'You are not hurt. Save it.';
        else { held.where = 'used'; s.hand = -1; s.health = 3; s.ev.push('drink'); s.msg = 'It tastes of rust and lemons. You feel whole again.'; }
      } else s.msg = 'Nothing here to use.';
    }
  }
  for (const h of s.items) {
    if (h.where === 'air' && ++h.t >= 4) {
      h.t = 0;
      const nx = h.x + DX[h.dir], ny = h.y + DY[h.dir], well = cellAt(s, nx, ny) === 'W' && h.kind === 'cork';
      if (h.left > 0 && (well || !solid(s, nx, ny))) { h.x = nx; h.y = ny; h.left = well ? 0 : h.left - 1; } else h.left = 0;
      if (h.left === 0) land(s, h);
    } else if (h.where === 'chute' && ++h.t >= 24) {
      const out = s.level === 0 ? CHUTE : LEVELS[s.level].start;
      h.where = 'floor'; h.x = out.x; h.y = out.y; s.ev.push('land'); s.msg = s.level === 0 ? 'Something clatters out of the return chute in the lamp room.' : 'It rattles through a pipe and drops out back where you came in.';
    }
  }
  if (s.echo && --s.echo.t <= 0) { const e = s.echo; s.echo = null; emit(s, e.x, e.y, e.dir, e.p, e.w, false); }
  const pressed = cellAt(s, s.x, s.y) === 'U';
  if (pressed && s.shut === 0 && !s.latch) { s.ev.push('lever'); s.msg = 'The plate sinks under you. To the east, a shutter rattles up.'; }
  s.shut = Math.max(0, Math.min(1, s.shut + (pressed || s.latch ? .1 : -.1)));
  if (s.level === 0) boiler(s); else if (hasTide(s)) tides(s);
  if (s.foe) prowl(s, s.foe);
  if (s.gateOpen) s.gate = Math.min(1, s.gate + 1 / 30);
  if (s.doorOpen) s.door = Math.min(1, s.door + 1 / 30);

  const c = cellAt(s, s.x, s.y);
  if (c !== '~' && c !== 'F') { s.dryX = s.x; s.dryY = s.y; }
  if (c === 'L') { s.leaving = 1; s.ev.push('lift'); s.msg = 'The lift drops toward the sound of water.'; }
  if (c === 'X' && s.level < LEVELS.length - 1) { s.leaving = 1; s.ev.push('lift'); s.msg = ['', 'Dry stone, and a stair going down into the dark.', 'Another stair, and the smell of hot metal below.', 'The stair winds down into a silence you can feel.'][s.level] ?? ''; }
  else if (c === 'X') { s.won = true; s.ev.push('win'); s.msg = 'Beyond the door, a stair drops out of sight. The lighthouse goes deeper yet.'; }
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

/** Tiles walked from a start tile to everywhere reachable. */
function distances(s: State, x: number, y: number) {
  const d = new Map<string, number>([[x + ',' + y, 0]]), q: [number, number][] = [[x, y]];
  for (let i = 0; i < q.length; i++) { const [cx, cy] = q[i], n = d.get(cx + ',' + cy)! + 1; for (let k = 0; k < 4; k++) { const nx = cx + DX[k], ny = cy + DY[k], key = nx + ',' + ny; if (!d.has(key) && !solid(s, nx, ny)) { d.set(key, n); q.push([nx, ny]); } } }
  return (px: number, py: number) => d.get(px + ',' + py) ?? 99;
}
function strike(s: State, held: Item | undefined) {
  const f = s.foe!;
  if (s.swing > 0) return;
  if (held?.kind !== 'hook') { s.msg = 'Not with that. Its shell is thick copper.'; return; }
  s.swing = 20; s.ev.push('swing');
  if (f.mode !== 'feed' && f.dir !== s.dir) { s.ev.push('skid'); s.msg = 'The hook skids off its shell. Strike from behind, or while it feeds.'; return; }
  f.hp -= 2; s.ev.push('hit'); s.msg = 'The hook bites deep between the plates.';
  if (f.hp <= 0) { f.mode = 'dead'; f.t = 0; s.ev.push('slain'); s.msg = 'The Lanternjaw folds its legs and goes still. Its glow fades.'; }
}
function prowl(s: State, f: Foe) {
  f.t++;
  if (f.hp <= 0) return;
  const lamp = itemOf(s, 0);
  if (f.mode === 'feed') {
    if (f.t >= FEED) { s.lampOpen = false; f.mode = 'wander'; f.t = 0; f.seenX = -1; s.ev.push('lamp'); s.msg = 'It snaps the lamp shut and loses interest.'; }
    return;
  }
  if (f.mode === 'bite') {
    if (f.t < WINDUP) return;
    f.mode = 'rest'; f.t = 0;
    if (s.x === f.x + DX[f.dir] && s.y === f.y + DY[f.dir]) hurt(s, 'bitten', 'The jaw slams shut on you. Get clear, or give it something brighter to chase.');
    return;
  }
  if (f.mode === 'rest') { if (f.t < 24) return; f.mode = 'wander'; f.t = 0; }

  const from = distances(s, f.x, f.y), near = from(s.x, s.y), L = LEVELS[s.level].foe!, hark = L.kind === 'hark';
  let tx: number, ty: number, mode: Mode;
  if (!hark && lamp?.where === 'floor' && s.lampOpen && from(lamp.x, lamp.y) <= SEE_BAIT) { mode = 'lured'; tx = lamp.x; ty = lamp.y; f.seenX = -1; }
  else if (near <= (hark ? 1 : lampLit(s) ? SEE_LIGHT : SEE_DARK)) { mode = 'hunt'; tx = f.seenX = s.x; ty = f.seenY = s.y; }
  else if (f.seenX >= 0 && (f.x !== f.seenX || f.y !== f.seenY)) { mode = 'search'; tx = f.seenX; ty = f.seenY; }
  else if (f.seenX >= 0) { f.seenX = -1; f.mode = 'rest'; f.t = -40; return; }
  else { mode = 'wander'; if (f.x === L.patrol[f.way][0] && f.y === L.patrol[f.way][1]) f.way = (f.way + 1) % L.patrol.length; [tx, ty] = L.patrol[f.way]; }
  if (mode === 'hunt' && f.mode !== 'hunt') { s.ev.push('snarl'); s.msg = hark ? 'The Hark has found you by touch!' : lampLit(s) ? 'A copper jaw swings toward your light.' : 'It has bumped into you in the dark!'; }
  f.mode = mode;
  if (mode === 'lured' && f.x === tx && f.y === ty) { f.mode = 'feed'; f.t = 0; s.ev.push('feed'); s.msg = 'It clamps down on the lamp and gulps at the light. Now!'; return; }

  const to = distances(s, tx, ty), here = to(f.x, f.y), d = [f.dir, 0, 1, 2, 3].find(k => to(f.x + DX[k], f.y + DY[k]) < here);
  if (d === undefined) return;
  const nx = f.x + DX[d], ny = f.y + DY[d];
  if (nx === s.x && ny === s.y) { f.dir = d; f.mode = 'bite'; f.t = 0; s.ev.push('snarl'); return; }
  if (f.t >= PACE[mode]!) { f.dir = d; f.x = nx; f.y = ny; f.t = 0; if (near < 9) s.ev.push('prowl'); }
}

/** Sound the resonator. An echo is stored and goes off later; anything else goes off now. */
function sound(s: State) {
  if (!tuned(s)) { s.msg = 'You have nothing to make a note with.'; return; }
  if (s.ring > 0) return;
  s.ring = 14;
  const pulse = s.pulseOn ? s.pulse : 0;
  if (pulse === 2) {
    if (s.echo) { s.msg = 'The resonator is still holding the last echo.'; return; }
    s.echo = { x: s.x, y: s.y, dir: s.dir, t: ECHO, p: s.pitch, w: s.wave }; s.ev.push('tune');
    s.msg = 'The resonator swallows the note. In four seconds it will sound from this spot, facing this way.'; return;
  }
  emit(s, s.x, s.y, s.dir, s.pitch, s.wave, pulse === 1);
}
function emit(s: State, ox: number, oy: number, dir: number, p: number, w: number, held: boolean) {
  Object.assign(s, { notP: p, notW: w, notH: held }); s.ev.push('note');
  travel(s, ox, oy, dir, p, w, held);
  hear(s, ox, oy, held ? 99 : HEAR);
}
/** A creature that can walk to a noise within range goes to look. */
function hear(s: State, x: number, y: number, range: number) {
  const f = s.foe;
  if (!f || f.hp <= 0 || f.mode === 'feed') return;
  if (distances(s, f.x, f.y)(x, y) <= range) { f.seenX = x; f.seenY = y; s.ev.push('prowl'); }
}
/** The note flies ahead from its origin. The first thing it meets answers, or does not. */
function travel(s: State, ox: number, oy: number, dir: number, p: number, w: number, held: boolean) {
  const reach = held ? FAR : REACH;
  let x = ox, y = oy;
  for (let i = 0; i < FAR; i++) {
    x += DX[dir]; y += DY[dir];
    const c = cellAt(s, x, y), b = blockAt(s, x, y), wall = c === 'C' && !cutAt(s, x, y), foe = foeAt(s, x, y);
    if (i >= reach) {
      if (foe || b || wall || 'FQH'.includes(c)) { s.msg = 'The note fades before it gets there. It needs more staying power.'; return; }
      if (solid(s, x, y)) break;
      continue;
    }
    if (foe) {
      if (w === 0) { s.foe!.mode = 'rest'; s.foe!.t = 24 - LULL; s.ev.push('hush'); s.msg = 'The gentle note washes over it. It sways, soothed, for a few breaths.'; }
      else s.msg = 'The note breaks over its shell, and it turns toward the sound.';
      return;
    }
    if (b || wall) {
      if (p !== 0) s.msg = 'The note passes over the stone without touching it.';
      else if (w === 0) s.msg = 'The stone hums, deep and content. Right pitch, but too gentle a shape.';
      else if (b && w === 1) { while (shove(s, b, dir) && held) { /* a held note keeps pushing */ } }
      else if (b) s.msg = 'The note scores a bright line across the block, but it is far too thick to cut.';
      else if (w === 1) s.msg = 'The wall shudders and the crack spreads a finger wider. It wants something sharper.';
      else {
        s.cut.push(x + ',' + y); s.ev.push('crumble'); s.msg = 'The crack races to the ceiling and the wall drops in a heap.';
        if (LEVELS[s.level].map.some(r => r.includes('S'))) { s.latch = true; s.msg += ' The shock snaps the shutter\u2019s chain, and it stays up.'; }
      }
      return;
    }
    if (c === 'F') {
      if (s.still > 0) s.msg = 'The water is already standing still.';
      else if (p !== 1) s.msg = 'The falling water takes no notice.';
      else if (w === 0) { s.still = held ? STILL * 2 : STILL; s.ev.push('hush'); s.msg = 'The water slows, then hangs in the air like a bead curtain. It will not wait long.'; }
      else if (w === 1) s.msg = 'The curtain bulges away from you and slaps straight back.';
      else s.msg = 'The note slices a gap in the water, and it heals at once.';
      return;
    }
    if (c === 'Q') {
      if (cutAt(s, x, y)) s.msg = 'The case is already open.';
      else if (p !== 2) s.msg = 'The glass does not so much as tremble.';
      else if (w === 0) s.msg = 'The glass sings the note back to you, sweetly, and stays whole.';
      else if (w === 1) s.msg = 'The pane rattles hard in its frame, and holds.';
      else { s.cut.push(x + ',' + y); s.ev.push('shatter'); s.msg = 'A clean line runs round the pane, and it drops out in one piece.'; }
      return;
    }
    if (c === 'H') {
      if (s.chime) s.msg = 'The chime is still singing.';
      else if (p !== 2) s.msg = 'Far off, the glass chime hangs silent.';
      else if (w !== 0) s.msg = 'The chime spits the note back, harsh and wrong. It wants to sing, not to be struck.';
      else { s.chime = true; s.doorOpen = true; s.ev.push('bell', 'gate'); s.msg = 'Across the gulf, the glass chime takes up your note and sings it back. A door grinds open to the south.'; }
      return;
    }
    if (c === 'S' && s.shut < 1) { s.msg = 'The note rings off a steel shutter.'; return; }
    if (solid(s, x, y)) { s.msg = 'The note dies against the wall.'; return; }
  }
  s.msg = 'The note rolls away down the passage and fades.';
}
/** Push a block one tile. Returns true if it can be pushed again. */
function shove(s: State, b: Block, dir: number) {
  const nx = b.x + DX[dir], ny = b.y + DY[dir], c = cellAt(s, nx, ny);
  if (pit(s, nx, ny)) { b.x = nx; b.y = ny; b.sunk = true; s.ev.push('shove', 'clank'); s.msg = 'The block grinds forward, tips, and drops into the shaft. Its top sits level with the floor.'; return false; }
  if (solid(s, nx, ny) || 'F~XLU'.includes(c) || (nx === s.x && ny === s.y)) { if (!s.ev.includes('shove')) s.msg = 'The block shudders, but there is nowhere for it to go.'; return false; }
  b.x = nx; b.y = ny; s.ev.push('shove'); s.msg = 'The block grinds away from you.'; return true;
}
