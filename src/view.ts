import * as THREE from 'three';
import { MAP, DX, DY, TPS, FIXTURES, TARGET, newGame, step, jetOn, itemOf } from './sim.js';
import type { State, Cmd, Ev, Kind } from './sim.js';

const $ = (id: string) => document.getElementById(id)!;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const S = 2, H = 2.3;
let s: State = newGame();

// ---------- textures, painted in code ----------
function paint(size: number, draw: (c: CanvasRenderingContext2D, n: number) => void) {
  const k = document.createElement('canvas'); k.width = k.height = size;
  draw(k.getContext('2d')!, size);
  const t = new THREE.CanvasTexture(k); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const grime = (c: CanvasRenderingContext2D, n: number, count: number) => {
  for (let i = 0; i < count; i++) { c.fillStyle = rnd() > .5 ? 'rgba(0,0,0,.07)' : 'rgba(255,220,170,.045)'; const r = rnd() * n * .09; c.beginPath(); c.ellipse(rnd() * n, rnd() * n, r, r * (1 + rnd() * 2), 0, 0, 7); c.fill(); }
};
const rivet = (c: CanvasRenderingContext2D, x: number, y: number, r: number) => {
  c.fillStyle = 'rgba(0,0,0,.5)'; c.beginPath(); c.arc(x + 2, y + 3, r, 0, 7); c.fill();
  const g = c.createRadialGradient(x - r * .4, y - r * .4, 1, x, y, r); g.addColorStop(0, '#f6d592'); g.addColorStop(1, '#7c5426'); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
};
const wallTex = paint(512, (c, n) => {
  c.fillStyle = '#3f6660'; c.fillRect(0, 0, n, n); grime(c, n, 240);
  c.fillStyle = '#5b2a22'; c.fillRect(0, n * .66, n, n * .34);
  for (let x = 0; x < 4; x++) { c.strokeStyle = 'rgba(0,0,0,.45)'; c.lineWidth = 5; c.strokeRect(x * 128 + 14, n * .71, 100, n * .22); c.strokeStyle = 'rgba(255,190,130,.16)'; c.lineWidth = 2; c.strokeRect(x * 128 + 18, n * .715, 92, n * .21); }
  for (const y of [0, n * .62]) { const g = c.createLinearGradient(0, y, 0, y + 34); g.addColorStop(0, '#d8a557'); g.addColorStop(.5, '#a87434'); g.addColorStop(1, '#5e3c18'); c.fillStyle = g; c.fillRect(0, y, n, 34); for (let i = 0; i < 8; i++) rivet(c, 32 + i * 64, y + 17, 7); }
  c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = 4; c.beginPath(); c.moveTo(256, 34); c.lineTo(256, n * .62); c.stroke();
  for (let y = 70; y < 300; y += 46) { rivet(c, 240, y, 5); rivet(c, 272, y, 5); }
  c.fillStyle = 'rgba(170,215,190,.1)'; for (let i = 0; i < 14; i++) c.fillRect(rnd() * n, 34, 3 + rnd() * 9, 40 + rnd() * 160);
});
const floorTex = paint(512, (c, n) => {
  for (let i = 0; i < 6; i++) { c.fillStyle = ['#54402f', '#4a3829', '#5d4733'][i % 3]; c.fillRect(0, i * n / 6, n, n / 6); c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(0, i * n / 6, n, 4); }
  c.strokeStyle = 'rgba(0,0,0,.16)'; c.lineWidth = 2; for (let i = 0; i < 70; i++) { const y = rnd() * n; c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(170, y + 6, 340, y - 6, n, y); c.stroke(); }
  c.strokeStyle = '#8a6130'; c.lineWidth = 14; c.strokeRect(0, 0, n, n); for (const p of [[22, 22], [490, 22], [22, 490], [490, 490]]) rivet(c, p[0], p[1], 9); grime(c, n, 90);
});
const dialTex = paint(512, (c, n) => {
  c.fillStyle = '#efe3c6'; c.fillRect(0, 0, n, n); c.translate(256, 256);
  const A = (v: number) => Math.PI * (.75 + v / 9 * 1.5);
  c.strokeStyle = '#b3301f'; c.lineWidth = 46; c.beginPath(); c.arc(0, 0, 172, A(TARGET - .4), A(TARGET + .4)); c.stroke();
  c.fillStyle = c.strokeStyle = '#2a1c10'; c.font = '600 46px Georgia'; c.textAlign = 'center'; c.textBaseline = 'middle';
  for (let v = 0; v <= 9; v++) { const a = A(v); c.lineWidth = 7; c.beginPath(); c.moveTo(Math.cos(a) * 200, Math.sin(a) * 200); c.lineTo(Math.cos(a) * 228, Math.sin(a) * 228); c.stroke(); c.fillText(String(v), Math.cos(a) * 146, Math.sin(a) * 146); }
});

// ---------- materials ----------
const std = (color: number, metalness: number, roughness: number, extra: object = {}) => new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
const M = {
  wall: std(0xffffff, .15, .72, { map: wallTex, bumpMap: wallTex, bumpScale: 1.6 }),
  floor: std(0xffffff, .05, .8, { map: floorTex, bumpMap: floorTex, bumpScale: 1.2 }),
  ceil: std(0x6a5038, .1, .95), brass: std(0xc8923f, .72, .34), copper: std(0xb8613a, .72, .38),
  iron: std(0x4b4d4e, .6, .55), dark: std(0x1c1613, .4, .8), red: std(0x9c2f20, .3, .5),
  glass: new THREE.MeshStandardMaterial({ color: 0xffdf9e, emissive: 0xc98a3a, emissiveIntensity: .5, depthWrite: false, transparent: true, opacity: .3, roughness: .08, metalness: .1 }),
  glow: new THREE.MeshBasicMaterial({ color: 0xffd48a, toneMapped: false, fog: false }), fire: new THREE.MeshBasicMaterial({ color: 0x120a06 }),
};
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x15100c); scene.fog = new THREE.FogExp2(0x2a1d13, .05);
const cam = new THREE.PerspectiveCamera(74, 1.6, .05, 40); cam.rotation.order = 'YXZ'; scene.add(cam);
const gl = new THREE.WebGLRenderer({ canvas: $('view') as HTMLCanvasElement, antialias: true });
gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.25;
scene.add(new THREE.HemisphereLight(0xe6d2ae, 0x5a3f2a, 1.9));

type Mat = THREE.Material;
const add = (p: THREE.Object3D, g: THREE.BufferGeometry, m: Mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); p.add(o); return o; };
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const cyl = (r: number, h: number, n = 20, r2 = r) => new THREE.CylinderGeometry(r, r2, h, n);
const ring = (r: number, t: number) => new THREE.TorusGeometry(r, t, 10, 32);
function gearGeo(r: number, teeth: number) {
  const p = new THREE.Shape(); const n = teeth * 4;
  for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2, q = i % 4 < 2 ? r : r * .84; if (i) p.lineTo(Math.cos(a) * q, Math.sin(a) * q); else p.moveTo(q, 0); }
  for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283, h = new THREE.Path(); h.absarc(Math.cos(a) * r * .48, Math.sin(a) * r * .48, r * .17, 0, 6.283); p.holes.push(h); }
  return new THREE.ExtrudeGeometry(p, { depth: .06, bevelSize: .01, bevelThickness: .01, bevelSegments: 1 });
}
const at = (x: number, y: number) => MAP[y]?.[x] ?? '#';
/** A group mounted on a wall: +z points into the room. */
function mount(x: number, y: number, d: number, h: number) { const g = new THREE.Group(); g.position.set(x * S + DX[d] * .97, h, y * S + DY[d] * .97); g.rotation.y = -d * Math.PI / 2; scene.add(g); return g; }

// ---------- build the level ----------
const spinning: { o: THREE.Object3D; v: number; steam: boolean }[] = [];
const jets: { x: number; o: THREE.Group }[] = [];
const wallG = new THREE.PlaneGeometry(S, H), tileG = new THREE.PlaneGeometry(S, S);
MAP.forEach((row, y) => [...row].forEach((c, x) => {
  if (c === '#') return;
  if (c !== 'P') add(scene, tileG, M.floor, x * S, 0, y * S, -Math.PI / 2);
  else { for (let d = 0; d < 4; d++) add(scene, new THREE.PlaneGeometry(S, 4), M.dark, x * S + DX[d], -2, y * S + DY[d], 0, -d * Math.PI / 2); add(scene, box(S, .1, .1), M.brass, x * S, .02, y * S - .95); add(scene, box(S, .1, .1), M.brass, x * S, .02, y * S + .95); }
  add(scene, tileG, M.ceil, x * S, H, y * S, Math.PI / 2);
  add(scene, box(S, .13, .2), M.iron, x * S, H - .07, y * S);
  for (let d = 0; d < 4; d++) if (at(x + DX[d], y + DY[d]) === '#') {
    add(scene, wallG, M.wall, x * S + DX[d], H / 2, y * S + DY[d], 0, -d * Math.PI / 2);
    const g = mount(x, y, d, 0);
    add(g, cyl(.055, S, 12), M.copper, 0, H - .28, .06, 0, 0, Math.PI / 2);
    add(g, cyl(.03, S, 10), M.brass, 0, H - .42, .04, 0, 0, Math.PI / 2);
    if ((x + y) % 2) add(g, cyl(.085, .12, 12), M.brass, 0, H - .28, .06, 0, 0, Math.PI / 2);
  }
  if (c === 'J') { const o = new THREE.Group(); o.position.set(x * S, 0, y * S); add(o, ring(.3, .05), M.brass, 0, .04, 0, Math.PI / 2); scene.add(o); jets.push({ x, o }); }
}));

const lampAt = (x: number, y: number, d: number) => {
  const g = mount(x, y, d, 1.45); add(g, cyl(.09, .06), M.brass, 0, -.2, .03, Math.PI / 2); add(g, cyl(.02, .24, 8), M.brass, 0, -.2, .13, Math.PI / 2);
  add(g, cyl(.07, .05), M.brass, 0, -.17, .24); add(g, new THREE.SphereGeometry(.12, 16, 12), M.glass, 0, -.03, .24); add(g, new THREE.SphereGeometry(.05, 10, 8), M.glow, 0, -.05, .24);
  const l = new THREE.PointLight(0xffb45e, 7, 9, 1.6); l.position.set(0, 0, .4); g.add(l); return l;
};
const lamps = [lampAt(1, 1, 0), lampAt(5, 4, 1), lampAt(3, 6, 1), lampAt(7, 2, 3), lampAt(8, 5, 2), lampAt(8, 7, 0), lampAt(11, 9, 1)];

const gears = (x: number, y: number, d: number, list: [number, number, number, number, THREE.Material][], steam: boolean) => {
  const g = mount(x, y, d, 1.2);
  list.forEach(([gx, gy, r, dir, m], i) => { const o = add(g, gearGeo(r, Math.round(r * 40)), m, gx, gy, .03 + i * .035); add(o, cyl(.05, .1), M.iron, 0, 0, .06, Math.PI / 2); spinning.push({ o, v: dir / r * .12, steam }); });
};
gears(1, 2, 3, [[-.35, .1, .42, 1, M.brass], [.28, -.12, .28, -1, M.copper], [.2, .42, .2, 1, M.iron]], false);
gears(2, 1, 0, [[.1, .1, .4, 1, M.copper], [-.48, -.15, .24, -1, M.brass]], false);
gears(4, 1, 0, [[-.05, .05, .44, -1, M.brass], [.55, .25, .2, 1, M.iron]], false);
gears(11, 1, 1, [[0, .1, .5, 1, M.brass], [-.6, -.1, .22, -1, M.copper]], true);
gears(7, 1, 0, [[0, 0, .46, 1, M.copper], [.6, .2, .24, -1, M.brass]], true);
gears(7, 9, 3, [[0, 0, .5, 1, M.brass]], true);

// The great lamp
{
  const g = new THREE.Group(); g.position.set(3 * S, 0, 1 * S); scene.add(g);
  add(g, cyl(.62, .2, 8, .72), M.iron, 0, .1); add(g, cyl(.4, .34, 24, .56), M.brass, 0, .36);
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; add(g, cyl(.025, 1.25, 8), M.brass, Math.cos(a) * .55, 1.15, Math.sin(a) * .55); }
  for (let i = 0; i < 7; i++) add(g, ring(.28 + Math.sin(i / 6 * Math.PI) * .2, .045), M.glass, 0, .68 + i * .155, 0, Math.PI / 2);
  add(g, cyl(.06, .5), M.copper, 0, .8); const core = add(g, new THREE.SphereGeometry(.1, 16, 12), M.glow, 0, 1.12); core.scale.y = 1.5;
  add(g, cyl(.3, .22, 24, .62), M.brass, 0, 1.88); const l = new THREE.PointLight(0xffd79a, 5, 7, 1.5); l.position.set(0, 1.2, .75); g.add(l);
}
// Return chute
{ const g = mount(1, 4, 3, .55); add(g, cyl(.3, .3, 24), M.copper, 0, 0, .1, Math.PI / 2); add(g, cyl(.23, .32, 24), M.dark, 0, 0, .1, Math.PI / 2); }

function doorAt(x: number, y: number, ew: boolean) {
  const f = new THREE.Group(); f.position.set(x * S, 0, y * S); if (ew) f.rotation.y = Math.PI / 2; scene.add(f);
  for (const q of [-.93, .93]) add(f, box(.16, H, .34), M.brass, q, H / 2); add(f, box(S, .26, .34), M.brass, 0, H - .13);
  const o = new THREE.Group(); f.add(o);
  for (let i = -3; i <= 3; i++) add(o, cyl(.04, 2.05, 10), M.iron, i * .23, 1.02);
  for (const h of [.35, 1.7]) add(o, box(1.7, .12, .1), M.copper, 0, h);
  const w = add(o, gearGeo(.42, 16), M.brass, 0, 1.03, .03); return { o, w };
}
const gate = doorAt(6, 3, true), door = doorAt(9, 6, false);

const plate = new THREE.Group(); plate.position.set(3 * S, 0, 8 * S); scene.add(plate);
add(plate, cyl(.72, .1, 32), M.brass, 0, .1); add(plate, ring(.6, .04), M.red, 0, .16, 0, Math.PI / 2);
const lift = new THREE.Group(); lift.position.set(9 * S, 0, 9 * S); scene.add(lift);
add(lift, cyl(.88, .08, 32), M.brass, 0, .05); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + .39; if (Math.sin(a) > -.7) add(lift, cyl(.03, 1.1, 8), M.brass, Math.cos(a) * .82, .6, Math.sin(a) * .82); }
add(lift, new THREE.TorusGeometry(.82, .04, 8, 32, 4.5), M.copper, 0, 1.15, 0, Math.PI / 2, 0, -.67);

// ---------- fixtures ----------
const clickable: THREE.Object3D[] = [];
const fx = Object.fromEntries(FIXTURES.map(f => { const g = mount(f.x, f.y, f.dir, 1.1); g.userData.cmd = { c: 'fixture', id: f.id }; clickable.push(g); return [f.id, g]; })) as Record<string, THREE.Group>;
add(fx.fire, box(1.5, 1.5, .3), M.iron, 0, -.3, .12); add(fx.fire, cyl(.62, 1.5, 32), M.copper, 0, .55, .05, 0, 0, Math.PI / 2);
for (const q of [-.5, 0, .5]) add(fx.fire, ring(.63, .03), M.brass, q, .55, .05, 0, Math.PI / 2);
add(fx.fire, box(.8, .56, .06), M.brass, 0, -.4, .28); add(fx.fire, box(.64, .4, .07), M.fire, 0, -.4, .29); for (let i = -2; i <= 2; i++) add(fx.fire, box(.04, .42, .04), M.iron, i * .13, -.4, .34);
const fireL = new THREE.PointLight(0xff7a2c, 0, 9, 1.5); fireL.position.set(0, -.3, .7); fx.fire.add(fireL);
add(fx.gauge, cyl(.52, .14, 40), M.brass, 0, .1, .08, Math.PI / 2);
add(fx.gauge, new THREE.CircleGeometry(.45, 40), new THREE.MeshStandardMaterial({ map: dialTex, roughness: .5, emissive: 0xffffff, emissiveMap: dialTex, emissiveIntensity: .18 }), 0, .1, .16);
const needle = new THREE.Group(); needle.position.set(0, .1, .18); fx.gauge.add(needle); add(needle, box(.36, .03, .015), M.dark, .13); add(needle, cyl(.05, .04), M.brass, 0, 0, 0, Math.PI / 2);
const wheels = (['valveA', 'valveB'] as const).map((id, i) => {
  add(fx[id], cyl(.1, .3), M.copper, 0, 0, .12, Math.PI / 2); const w = new THREE.Group(); w.position.z = .28; fx[id].add(w);
  add(w, ring(.34, .045), M.red); for (let k = 0; k < 2; k++) add(w, box(.66, .06, .04), M.red, 0, 0, 0, 0, 0, k * Math.PI / 2); add(w, new THREE.SphereGeometry(.07), M.brass, 0, .34);
  add(fx[id], box(.42, .2, .04), M.brass, 0, .56, .03); for (let k = 0; k <= i; k++) add(fx[id], new THREE.SphereGeometry(.045), M.dark, (k - i / 2) * .16, .56, .06); return w;
});

// ---------- items ----------
const models: Record<Kind, () => THREE.Group> = {
  lantern() { const g = new THREE.Group(); add(g, cyl(.14, .06), M.brass, 0, .05); add(g, cyl(.1, .24), M.glass, 0, .2); add(g, new THREE.SphereGeometry(.05), M.glow, 0, .18); add(g, cyl(.05, .1, 20, .14), M.brass, 0, .37); add(g, ring(.09, .015), M.brass, 0, .5); return g; },
  ballast() { const g = new THREE.Group(); add(g, cyl(.18, .34, 24, .23), M.iron, 0, .18); add(g, cyl(.235, .06, 24), M.red, 0, .1); add(g, ring(.09, .03), M.iron, 0, .43); return g; },
  coal() { const g = new THREE.Group(); add(g, box(.42, .2, .26), std(0x2b2724, .2, .5), 0, .11); add(g, box(.44, .05, .28), M.copper, 0, .11); return g; },
};
const itemM = s.items.map(i => { const g = models[i.kind](); g.scale.setScalar(1.25); g.userData.cmd = { c: 'grab', id: i.id }; scene.add(g); clickable.push(g); const l = new THREE.PointLight(0xffc27a, i.kind === 'lantern' ? 1.6 : .7, 2.4, 1.4); l.position.y = .7; g.add(l); return g; });
const carry = new THREE.PointLight(0xffd6a0, 0, 13, 1.25); carry.position.set(.3, -.1, .1); cam.add(carry);

// ---------- steam ----------
const puffT = paint(64, c => { const g = c.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(255,244,228,.9)'); g.addColorStop(1, 'rgba(255,244,228,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
const puffs = jets.flatMap(j => Array.from({ length: 9 }, (_, i) => { const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffT, transparent: true, depthWrite: false, opacity: 0 })); j.o.add(p); return { p, x: j.x, f: i / 9 }; }));

// ---------- sound, synthesised ----------
let ac: AudioContext | null = null, muted = false;
function tone(f: number, len: number, vol: number, type: OscillatorType = 'triangle', to = f) { if (!ac || muted) return; const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(ac.destination); o.start(); o.stop(t + len); }
function hiss(len: number, vol: number, f: number) { if (!ac || muted) return; const n = ac.sampleRate * len | 0, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n); const q = ac.createBufferSource(), l = ac.createBiquadFilter(), g = ac.createGain(); q.buffer = b; l.type = 'bandpass'; l.frequency.value = f; g.gain.value = vol; q.connect(l).connect(g).connect(ac.destination); q.start(); }
const sfx: Record<Ev, () => void> = {
  step: () => { hiss(.09, .3, 240); tone(95, .08, .1); }, bump: () => tone(70, .14, .22), turn: () => hiss(.06, .07, 700), grab: () => tone(520, .09, .08, 'triangle', 760),
  drop: () => tone(170, .12, .14), throw: () => hiss(.22, .16, 900), land: () => { tone(230, .2, .13, 'square', 120); hiss(.1, .2, 500); }, clank: () => { tone(330, .6, .18, 'triangle', 300); tone(497, .5, .1); },
  gate: () => { for (let i = 0; i < 9; i++) setTimeout(() => tone(140 + i * 9, .07, .11, 'square'), i * 150); }, valve: () => { tone(260, .16, .08, 'sawtooth', 190); hiss(.35, .1, 2600); },
  fire: () => { hiss(1.4, .4, 320); tone(60, 1, .2); }, vent: () => { hiss(1.3, .35, 3200); tone(1250, .9, .07, 'sine', 1500); }, burn: () => hiss(.8, .5, 1800), win: () => [196, 247, 294, 392].forEach((f, i) => setTimeout(() => tone(f, 1.2, .13), i * 190)),
};

// ---------- input ----------
let queue: Cmd[] = []; const moving = (c: Cmd) => c.c === 'move' || c.c === 'turn';
const push = (c: Cmd) => { ac ??= new AudioContext(); if (ac.state === 'suspended') ac.resume(); if (queue.length < 2) queue.push(c); };
const KEYS: Record<string, Cmd> = { w: { c: 'move', rel: 0 }, d: { c: 'move', rel: 1 }, s: { c: 'move', rel: 2 }, a: { c: 'move', rel: 3 }, q: { c: 'turn', by: -1 }, e: { c: 'turn', by: 1 }, arrowup: { c: 'move', rel: 0 }, arrowdown: { c: 'move', rel: 2 }, arrowleft: { c: 'turn', by: -1 }, arrowright: { c: 'turn', by: 1 }, ' ': { c: 'use' }, f: { c: 'throw' }, r: { c: 'drop' }, 1: { c: 'slot', i: 0 }, 2: { c: 'slot', i: 1 }, 3: { c: 'slot', i: 2 } };
addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return; const k = KEYS[e.key.toLowerCase()]; if (!k || (e.key === ' ' && e.target instanceof HTMLButtonElement)) return; e.preventDefault(); if (!e.repeat || moving(k)) push(k); });
document.querySelectorAll<HTMLButtonElement>('[data-k]').forEach(b => b.addEventListener('click', () => push(KEYS[b.dataset.k!])));
$('mute').addEventListener('click', () => { muted = !muted; $('mute').textContent = muted ? 'Sound off' : 'Sound on'; });
const restart = () => { s = newGame(); queue = []; $('end').hidden = true; snap = true; };
$('restart').addEventListener('click', restart); $('again').addEventListener('click', restart);
const ray = new THREE.Raycaster();
const hit = (e: MouseEvent) => { const r = gl.domElement.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), cam); let o: THREE.Object3D | null = ray.intersectObjects(clickable.filter(q => q.visible))[0]?.object ?? null; while (o && !o.userData.cmd) o = o.parent; return o?.userData.cmd as Cmd | undefined; };
gl.domElement.addEventListener('click', e => { const c = hit(e); if (c) push(c); });
gl.domElement.addEventListener('pointermove', e => { gl.domElement.style.cursor = hit(e) ? 'pointer' : 'default'; });

// ---------- panel ----------
const ICON: Record<Kind, string> = {
  lantern: '<path d="M14 34h20v4H14zM17 18h14v14H17zM19 12h10l4 5H15z" fill="#c8923f"/><circle cx="24" cy="25" r="4" fill="#ffd98f"/>',
  ballast: '<circle cx="24" cy="12" r="4" fill="none" stroke="#a9a59c" stroke-width="3"/><path d="M16 17h16l4 21H12z" fill="#85827b"/><path d="M13 31h22v4H12.500z" fill="#b3402c"/>',
  coal: '<path d="M8 20h32v16H8z" fill="#14100e" stroke="#6b5b4e" stroke-width="2"/><path d="M8 26h32v4H8z" fill="#b8613a"/>',
};
const NAME: Record<Kind, string> = { lantern: 'Shutter lamp', ballast: 'Iron ballast', coal: 'Coal brick' };
let drawn = '';
function panel() {
  const key = [s.hand, s.bag, s.msg, s.health, s.dir].join('|'); if (key === drawn) return; drawn = key;
  const slot = (id: number, empty: string) => { const it = itemOf(s, id); return it ? `<svg viewBox="0 0 48 48" aria-hidden="true">${ICON[it.kind]}</svg><span>${NAME[it.kind]}</span>` : `<span class="e">${empty}</span>`; };
  $('hand').innerHTML = slot(s.hand, 'Empty hand'); s.bag.forEach((b, i) => { $('bag' + i).innerHTML = slot(b, 'Satchel ' + (i + 1)); });
  $('msg').textContent = s.msg; $('health').setAttribute('aria-label', `Health ${s.health} of 3`); [...$('health').children].forEach((v, i) => v.classList.toggle('on', i < s.health));
  $('rose').style.transform = `rotate(${-s.dir * 90}deg)`; $('face').textContent = 'Facing ' + ['north', 'east', 'south', 'west'][s.dir];
}

// ---------- loop ----------
let last = performance.now(), acc = 0, yaw = 0, snap = true, shake = 0; const pos = new THREE.Vector3();
function frame(now: number) {
  const dt = Math.min(.1, (now - last) / 1000); last = now; acc += dt;
  while (acc >= 1 / TPS) {
    acc -= 1 / TPS; const go: Cmd[] = []; if (queue.length && !(s.cool > 0 && moving(queue[0]))) go.push(queue.shift()!);
    step(s, go); for (const e of s.ev) { sfx[e](); if (e === 'burn' || e === 'bump') shake = calm ? 0 : e === 'burn' ? .12 : .035; if (e === 'win') setTimeout(() => { if (s.won) { $('end').hidden = false; $('again').focus(); } }, 1900); }
  }
  const t = now / 1000, k = snap || calm ? 1 : 1 - Math.exp(-dt * 14); snap = false;
  let dy = -s.dir * Math.PI / 2 - yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); yaw += dy * k;
  pos.lerp(new THREE.Vector3(s.x * S, 0, s.y * S), k); shake *= Math.exp(-dt * 9);
  const sink = s.won ? Math.min(3, (pos.y, sinkT += dt) * 1) : (sinkT = 0);
  cam.position.set(pos.x + Math.sin(yaw) * .62 + Math.sin(t * 60) * shake, 1.2 - sink, pos.z + Math.cos(yaw) * .62); cam.rotation.set(-.07, yaw, 0); lift.position.y = -sink;
  const has = [s.hand, ...s.bag].some(i => itemOf(s, i)?.kind === 'lantern'); carry.intensity += ((has ? 9 : 1.2) - carry.intensity) * .1;
  lamps.forEach((l, i) => { l.intensity = 15 + (calm ? 0 : Math.sin(t * 9 + i * 2) * .3 + Math.sin(t * 23 + i) * .2); });
  for (const g of spinning) if (!calm && (!g.steam || s.lit)) g.o.rotation.z += g.v * dt * 3;
  gate.o.position.y = -s.gate * 2.15; door.o.position.y = -s.door * 2.15; gate.w.rotation.z = s.gate * 6; door.w.rotation.z = s.door * 6;
  plate.position.y += ((s.gateOpen ? -.09 : 0) - plate.position.y) * .1;
  needle.rotation.z = -Math.PI * (.75 + (s.pressure + (s.lit && !calm ? Math.sin(t * 17) * .04 : 0)) / 9 * 1.5);
  [s.a, s.b].forEach((v, i) => { const want = -v * Math.PI / 2; wheels[i].rotation.z += (want - wheels[i].rotation.z) * .2; });
  M.fire.color.set(s.lit ? 0xff8a34 : 0x120a06); fireL.intensity = s.lit ? 10 + (calm ? 0 : Math.sin(t * 13) * 1.5) : .5;
  s.items.forEach((i, n) => { const g = itemM[n]; g.visible = i.where === 'floor' || i.where === 'air'; const f = i.where === 'air' && i.left > 0 ? i.t / 4 : 0; g.position.set((i.x + DX[i.dir] * f) * S, i.where === 'air' ? .9 : at(i.x, i.y) === 'T' ? .15 : 0, (i.y + DY[i.dir] * f) * S); g.rotation.x = i.where === 'air' ? t * 9 : 0; });
  for (const q of puffs) { const on = jetOn(s, q.x), f = (t * 1.5 + q.f) % 1, m = q.p.material; m.opacity += ((on ? .62 * (1 - f) : s.lit && f < .15 ? .15 : 0) - m.opacity) * .25; q.p.position.set(Math.sin(q.f * 40) * .16 * f, f * 2.1, Math.cos(q.f * 31) * .16 * f); q.p.scale.setScalar(.35 + f * .9); }
  panel(); gl.render(scene, cam); requestAnimationFrame(frame);
}
let sinkT = 0;
const ro = new ResizeObserver(() => { const b = $('stage'), w = b.clientWidth, h = b.clientHeight; gl.setPixelRatio(Math.min(devicePixelRatio, 1.75)); gl.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h * 1.1 ? 86 : 72; cam.updateProjectionMatrix(); }); ro.observe($('stage'));
const w = window as any;
w.claude?.hot?.snapshot(() => s);
const boot = (d: any) => { if (d?.items && d.bag) s = d; Object.defineProperty(w, 'fathom', { get: () => s }); $('load').remove(); requestAnimationFrame(frame); };
w.claude?.hot?.ready ? w.claude.hot.ready(boot) : boot(w.claude?.hot?.data);
