import * as THREE from 'three';
import { DX, DY, TPS, TARGET, TIDE_PERIOD, HOLD, WADE, WINDUP, revive, newGame, step, jetOn, itemOf, tide, rising, hasTide, hint } from './sim.js';
import { LEVELS } from './levels.js';
import type { State, Cmd, Ev, Mode } from './sim.js';
import type { Kind, Fixture } from './levels.js';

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
const clockTex = paint(512, (c, n) => {
  c.fillStyle = '#efe3c6'; c.fillRect(0, 0, n, n); c.translate(256, 256);
  // the hand points straight down at low tide and straight up at high
  c.fillStyle = '#2f7f86'; c.beginPath(); c.arc(0, 0, 236, Math.PI * .5 + Math.PI * .3, Math.PI * .5 - Math.PI * .3); c.arc(0, 0, 176, Math.PI * .2, Math.PI * .8, true); c.fill();
  c.fillStyle = '#d9a441'; c.beginPath(); c.arc(0, 0, 236, Math.PI * .2, Math.PI * .8); c.arc(0, 0, 176, Math.PI * .8, Math.PI * .2, true); c.fill();
  c.fillStyle = '#2a1c10'; c.font = '700 54px Georgia'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('HIGH', 0, -128); c.fillText('LOW', 0, 132);
  c.strokeStyle = '#2a1c10'; for (let i = 0; i < 20; i++) { const a = i / 20 * 6.2832; c.lineWidth = i % 5 ? 5 : 11; c.beginPath(); c.moveTo(Math.cos(a) * 206, Math.sin(a) * 206); c.lineTo(Math.cos(a) * 234, Math.sin(a) * 234); c.stroke(); }
});
const brickTex = paint(256, (c, n) => {
  c.fillStyle = '#20302c'; c.fillRect(0, 0, n, n);
  for (let y = 0; y < 4; y++) for (let x = -1; x < 4; x++) { c.fillStyle = ['#46584f', '#3b4d47', '#52604f'][(x + y * 2 + 3) % 3]; c.fillRect(x * 72 + (y % 2) * 36 + 3, y * 64 + 3, 66, 58); }
  c.fillStyle = 'rgba(80,120,60,.35)'; for (let i = 0; i < 26; i++) c.fillRect(rnd() * n, n * .3 + rnd() * n * .4, 5 + rnd() * 18, 20 + rnd() * 70); grime(c, n, 40);
});
const rippleTex = paint(256, (c, n) => { c.fillStyle = '#777'; c.fillRect(0, 0, n, n); for (let i = 0; i < 70; i++) { c.strokeStyle = rnd() > .5 ? 'rgba(255,255,255,.35)' : 'rgba(0,0,0,.3)'; c.lineWidth = 2 + rnd() * 4; const y = rnd() * n, x = rnd() * n; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + 26, y + (rnd() - .5) * 26, x + 52, y); c.stroke(); } });
rippleTex.wrapS = rippleTex.wrapT = THREE.RepeatWrapping;
const stoneTex = paint(256, (c, n) => { c.fillStyle = '#74786f'; c.fillRect(0, 0, n, n); grime(c, n, 130); c.strokeStyle = 'rgba(0,0,0,.4)'; c.lineWidth = 8; c.strokeRect(5, 5, n - 10, n - 10); });
const crackTex = paint(256, (c, n) => {
  c.fillStyle = '#74786f'; c.fillRect(0, 0, n, n); grime(c, n, 130); c.strokeStyle = '#0c0b0a'; c.lineJoin = 'round';
  c.lineWidth = 8; c.beginPath(); c.moveTo(150, 0); for (const [x, y] of [[120, 50], [160, 95], [110, 140], [140, 190], [100, 256]]) c.lineTo(x, y); c.stroke();
  c.lineWidth = 4; c.beginPath(); c.moveTo(160, 95); c.lineTo(215, 120); c.lineTo(240, 170); c.moveTo(110, 140); c.lineTo(50, 160); c.lineTo(30, 210); c.stroke();
});
const fallTex = paint(128, (c, n) => { for (let i = 0; i < 70; i++) { c.fillStyle = `rgba(215,250,250,${.15 + rnd() * .5})`; c.fillRect(rnd() * n, rnd() * n, 2 + rnd() * 4, 20 + rnd() * 60); } });
fallTex.wrapS = fallTex.wrapT = THREE.RepeatWrapping;
const chartTex = paint(512, c => {
  c.fillStyle = '#efe3c6'; c.fillRect(0, 0, 512, 512); c.fillStyle = '#2a1c10'; c.font = '700 44px Georgia'; c.textBaseline = 'middle';
  [['LOW', 'STONE'], ['MIDDLE', 'WATER'], ['HIGH', 'GLASS']].forEach(([a, b], i) => { c.textAlign = 'left'; c.fillText(a, 40, 76 + i * 84); c.textAlign = 'right'; c.fillText(b, 472, 76 + i * 84); c.fillRect(236, 74 + i * 84, 50, 4); });
  c.strokeStyle = '#b3301f'; c.lineWidth = 8; c.lineJoin = 'round'; c.beginPath(); c.moveTo(40, 410);
  for (let x = 5; x <= 110; x += 5) c.lineTo(40 + x, 410 - Math.sin(x / 110 * Math.PI * 2) * 40);
  c.moveTo(200, 450); c.lineTo(200, 370); c.lineTo(255, 370); c.lineTo(255, 450); c.lineTo(310, 450); c.lineTo(310, 370);
  c.moveTo(360, 450); c.lineTo(415, 370); c.lineTo(415, 450); c.lineTo(470, 370); c.lineTo(470, 450); c.stroke();
});
const plaqueTex = paint(512, c => {
  c.fillStyle = '#b98432'; c.fillRect(0, 0, 512, 512); c.fillStyle = '#2a1c10'; c.font = '700 58px Georgia'; c.textBaseline = 'middle'; c.textAlign = 'center';
  ['BURST', 'HOLD', 'ECHO'].forEach((w, i) => c.fillText(w, 256, 110 + i * 150)); c.fillRect(120, 182, 272, 5); c.fillRect(120, 332, 272, 5);
});

// ---------- materials ----------
const std = (color: number, metalness: number, roughness: number, extra: object = {}) => new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
const M = {
  wall: std(0xffffff, .15, .72, { map: wallTex, bumpMap: wallTex, bumpScale: 1.6 }),
  floor: std(0xffffff, .05, .8, { map: floorTex, bumpMap: floorTex, bumpScale: 1.2 }),
  ceil: std(0x6a5038, .1, .95), brass: std(0xc8923f, .72, .34), copper: std(0xb8613a, .72, .38),
  iron: std(0x4b4d4e, .6, .55), dark: std(0x1c1613, .4, .8), red: std(0x9c2f20, .3, .5),
  glass: new THREE.MeshStandardMaterial({ color: 0xffdf9e, emissive: 0xc98a3a, emissiveIntensity: .5, depthWrite: false, transparent: true, opacity: .3, roughness: .08, metalness: .1 }),
  glow: new THREE.MeshBasicMaterial({ color: 0xffd48a, toneMapped: false, fog: false }), brick: std(0xffffff, .05, .75, { map: brickTex, bumpMap: brickTex, bumpScale: 1.5 }), cork: std(0xb98a55, 0, .95), stone: std(0xffffff, .05, .85, { map: stoneTex, bumpMap: stoneTex, bumpScale: 2 }), cracked: std(0xffffff, .05, .85, { map: crackTex }), bell: std(0xd9a441, .8, .3, { side: THREE.DoubleSide }),
  fall: new THREE.MeshBasicMaterial({ map: fallTex, color: 0xa8f0ee, transparent: true, opacity: .85, side: THREE.DoubleSide, depthWrite: false }), ember: new THREE.MeshBasicMaterial({ color: 0xff8a34, toneMapped: false }), shell: std(0x7d5136, .65, .42), flesh: std(0x2c4440, .1, .6), bone: std(0xd9cda8, .1, .5), throat: new THREE.MeshBasicMaterial({ color: 0x6ff0d2, toneMapped: false }), sea: new THREE.MeshBasicMaterial({ color: 0x2b7f80 }),
  water: new THREE.MeshStandardMaterial({ color: 0x2c8f92, emissive: 0x0d4a50, emissiveIntensity: .7, transparent: true, opacity: .8, roughness: .16, metalness: .25, bumpMap: rippleTex, bumpScale: 3 }),
  fire: new THREE.MeshBasicMaterial({ color: 0x120a06 }),
};
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x15100c); scene.fog = new THREE.FogExp2(0x2a1d13, .05);
const cam = new THREE.PerspectiveCamera(74, 1.6, .05, 40); cam.rotation.order = 'YXZ'; scene.add(cam);
const gl = new THREE.WebGLRenderer({ canvas: $('view') as HTMLCanvasElement, antialias: true });
gl.toneMapping = THREE.ACESFilmicToneMapping; gl.toneMappingExposure = 1.25;
const sky = new THREE.HemisphereLight(0xe6d2ae, 0x5a3f2a, 1.9); scene.add(sky);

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
let world = new THREE.Group();
const at = (x: number, y: number) => LEVELS[s.level].map[y]?.[x] ?? '#';
/** A group mounted on a wall: +z points into the room. */
function mount(x: number, y: number, d: number, h: number) { const g = new THREE.Group(); g.position.set(x * S + DX[d] * .97, h, y * S + DY[d] * .97); g.rotation.y = -d * Math.PI / 2; world.add(g); return g; }

// ---------- build a level ----------
type Built = {
  spinning: { o: THREE.Object3D; v: number; steam: boolean }[]; puffs: { p: THREE.Sprite; x: number; f: number }[]; lamps: THREE.PointLight[];
  clickable: THREE.Object3D[]; items: Map<number, THREE.Group>; water: THREE.Mesh[]; hands: THREE.Object3D[]; wheels: THREE.Object3D[];
  gate?: Leaf; door?: Leaf; plate?: THREE.Group; lift?: THREE.Group; needle?: THREE.Object3D; fireL?: THREE.PointLight; cog?: THREE.Object3D; lever?: THREE.Object3D; foe?: Beast; bulb?: THREE.PointLight; shutters: THREE.Object3D[]; pad?: THREE.Object3D; chime?: { mat: THREE.MeshStandardMaterial; light: THREE.PointLight }; blocks: THREE.Mesh[]; cracks: Map<string, THREE.Object3D>; panes: Map<string, THREE.Object3D>; bell?: THREE.Group; clapper?: THREE.Group;
};
type Beast = { g: THREE.Group; jaw: THREE.Group; legs: THREE.Group[]; light: THREE.PointLight; yaw: number };
type Leaf = { o: THREE.Group; w: THREE.Mesh };
let B: Built;
const BED = -.9, waterY = () => -.84 + tide(s) * .76;

const puffT = paint(64, c => { const g = c.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, 'rgba(255,244,228,.9)'); g.addColorStop(1, 'rgba(255,244,228,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
const models: Record<Kind, () => THREE.Group> = {
  lantern() { const g = new THREE.Group(); add(g, cyl(.14, .06), M.brass, 0, .05); add(g, cyl(.1, .24), M.glass, 0, .2); add(g, new THREE.SphereGeometry(.05), M.glow, 0, .18); add(g, cyl(.05, .1, 20, .14), M.brass, 0, .37); add(g, ring(.09, .015), M.brass, 0, .5); return g; },
  ballast() { const g = new THREE.Group(); add(g, cyl(.18, .34, 24, .23), M.iron, 0, .18); add(g, cyl(.235, .06, 24), M.red, 0, .1); add(g, ring(.09, .03), M.iron, 0, .43); return g; },
  coal() { const g = new THREE.Group(); add(g, box(.42, .2, .26), std(0x2b2724, .2, .5), 0, .11); add(g, box(.44, .05, .28), M.copper, 0, .11); return g; },
  cork() { const g = new THREE.Group(); add(g, cyl(.22, .32, 20), M.cork, 0, .17); for (const h of [.07, .27]) add(g, cyl(.228, .04, 20), M.copper, 0, h); add(g, cyl(.02, .22, 8), M.brass, 0, .42); add(g, new THREE.SphereGeometry(.045), M.red, 0, .54); return g; },
  reed() { const g = new THREE.Group(); add(g, box(.05, .34, .05), M.copper, 0, .2); add(g, box(.16, .05, .12), M.brass, 0, .04); return g; },
  resonator() { const g = new THREE.Group(); add(g, box(.3, .16, .2), M.cork, 0, .1); add(g, cyl(.13, .26, 16, .04), M.brass, .27, .12, 0, 0, 0, -Math.PI / 2); for (let i = 0; i < 3; i++) add(g, box(.03, .1 + i * .05, .03), M.copper, -.09 + i * .08, .22 + i * .025); return g; },
  clapper() { const g = new THREE.Group(); add(g, cyl(.025, .5, 8), M.iron, 0, .1, 0, 0, 0, Math.PI / 2); add(g, new THREE.SphereGeometry(.1, 14, 10), M.iron, .28, .1); add(g, ring(.05, .015), M.brass, -.28, .1); return g; },
  hook() { const g = new THREE.Group(); const p = new THREE.Group(); p.position.y = .08; p.rotation.y = .7; g.add(p); add(p, cyl(.028, 1.15, 10), M.cork, 0, 0, 0, 0, 0, Math.PI / 2); add(p, new THREE.ConeGeometry(.045, .24, 10), M.brass, .68, 0, 0, 0, 0, -Math.PI / 2); add(p, new THREE.TorusGeometry(.1, .022, 8, 16, 3.6), M.brass, .52, 0, .1, Math.PI / 2, 0, -1.2); return g; },
  key() { const g = new THREE.Group(); add(g, ring(.11, .03), M.brass, -.2, .06, 0, Math.PI / 2); add(g, cyl(.024, .42, 10), M.brass, .1, .06, 0, 0, 0, Math.PI / 2); for (const q of [.2, .29]) add(g, box(.04, .04, .13), M.brass, q, .06, .07); return g; },
  tonic() { const g = new THREE.Group(); add(g, cyl(.11, .26, 16), std(0x2f8f7c, .1, .15, { emissive: 0x0f5a4a, emissiveIntensity: .8 }), 0, .14); add(g, cyl(.04, .12, 12), M.glass, 0, .32); add(g, cyl(.05, .06, 12), M.cork, 0, .4); add(g, cyl(.115, .1, 16), M.bone, 0, .15); return g; },
  cog() { const g = new THREE.Group(); add(g, gearGeo(.24, 12), M.brass, 0, .1, 0, -1.1); return g; },
};

const bellGeo = (k: number) => new THREE.LatheGeometry([[.04, .5], [.2, .46], [.27, .25], [.32, -.05], [.44, -.36], [.5, -.42]].map(([r, y]) => new THREE.Vector2(r * k, y * k)), 28);
function build() {
  scene.remove(world); world.traverse(o => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
  world = new THREE.Group(); scene.add(world);
  const L = LEVELS[s.level], wet = hasTide(s), dark = s.level === 2;
  B = { spinning: [], puffs: [], lamps: [], clickable: [], items: new Map(), water: [], hands: [], wheels: [], blocks: [], cracks: new Map(), panes: new Map(), shutters: [] };
  sky.color.set(wet ? 0xbfe0d2 : 0xe6d2ae); (scene.fog as THREE.FogExp2).color.set(wet ? 0x14241f : 0x2a1d13); (scene.background as THREE.Color).set(wet ? 0x0f1a17 : 0x15100c);
  sky.intensity = dark ? .42 : 1.9; if (dark) { (scene.fog as THREE.FogExp2).color.set(0x0b0d0d); (scene.background as THREE.Color).set(0x080909); }
  const wallG = new THREE.PlaneGeometry(S, H), tileG = new THREE.PlaneGeometry(S, S), sideG = new THREE.PlaneGeometry(S, .9);

  L.map.forEach((row, y) => [...row].forEach((c, x) => {
    if (c === '#') return;
    if (c === '~') {
      add(world, tileG, M.brick, x * S, BED, y * S, -Math.PI / 2);
      B.water.push(add(world, tileG, M.water, x * S, 0, y * S, -Math.PI / 2));
      for (let d = 0; d < 4; d++) if (at(x + DX[d], y + DY[d]) !== '~') {
        add(world, sideG, M.brick, x * S + DX[d], -.45, y * S + DY[d], 0, -d * Math.PI / 2);
        if (at(x + DX[d], y + DY[d]) !== '#') { const g = mount(x, y, d, 0); add(g, box(S, .07, .1), M.brass, 0, 0, 0); for (let i = 0; i < 3; i++) add(g, box(.7, .05, .09), M.iron, 0, -.22 - i * .22, .05); }
      }
    } else if (c === 'P') {
      for (let d = 0; d < 4; d++) add(world, new THREE.PlaneGeometry(S, 4), M.dark, x * S + DX[d], -2, y * S + DY[d], 0, -d * Math.PI / 2);
      for (const q of [-.95, .95]) add(world, box(S, .1, .1), M.brass, x * S, .02, y * S + q);
    } else add(world, tileG, M.floor, x * S, 0, y * S, -Math.PI / 2);
    add(world, tileG, M.ceil, x * S, H, y * S, Math.PI / 2); add(world, box(S, .13, .2), M.iron, x * S, H - .07, y * S);
    for (let d = 0; d < 4; d++) if (at(x + DX[d], y + DY[d]) === '#') {
      add(world, wallG, M.wall, x * S + DX[d], H / 2, y * S + DY[d], 0, -d * Math.PI / 2);
      const g = mount(x, y, d, 0);
      add(g, cyl(.055, S, 12), M.copper, 0, H - .28, .06, 0, 0, Math.PI / 2); add(g, cyl(.03, S, 10), M.brass, 0, H - .42, .04, 0, 0, Math.PI / 2);
      if ((x + y) % 2) add(g, cyl(.085, .12, 12), M.brass, 0, H - .28, .06, 0, 0, Math.PI / 2);
    }
    if (c === 'J') {
      const o = new THREE.Group(); o.position.set(x * S, 0, y * S); add(o, ring(.3, .05), M.brass, 0, .04, 0, Math.PI / 2); world.add(o);
      for (let i = 0; i < 9; i++) { const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: puffT, transparent: true, depthWrite: false, opacity: 0 })); o.add(p); B.puffs.push({ p, x, f: i / 9 }); }
    }
    if (c === 'O') greatLamp(x, y);
    if (c === 'G') B.gate = leaf(x, y, at(x, y - 1) === '#');
    if (c === 'S') { const ew = at(x, y - 1) === '#'; for (const q of [-.93, .93]) add(world, box(ew ? .3 : .16, H, ew ? .16 : .3), M.brass, x * S + (ew ? 0 : q), H / 2, y * S + (ew ? q : 0)); const o = add(world, box(ew ? .14 : S, H, ew ? S : .14), M.iron, x * S, H / 2, y * S); for (let i = 0; i < 5; i++) add(o, box(ew ? .17 : S, .05, ew ? S : .17), M.dark, 0, -.9 + i * .45); B.shutters.push(o); }
    if (c === 'U') { add(world, ring(.78, .04), M.brass, x * S, .03, y * S, Math.PI / 2); B.pad = add(world, cyl(.72, .1, 32), M.red, x * S, .06, y * S); }
    if (c === 'H') {
      const mat = new THREE.MeshStandardMaterial({ color: 0xcfeeff, emissive: 0x6fd8ff, emissiveIntensity: .3, transparent: true, opacity: .75, roughness: .1 });
      add(world, cyl(.5, .05, 24), M.brass, x * S, H - .2, y * S); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283, h = .7 + (i % 3) * .28; add(world, cyl(.07, h, 12), mat, x * S + Math.cos(a) * .36, H - .25 - h / 2, y * S + Math.sin(a) * .36); }
      const light = new THREE.PointLight(0x8fe4ff, 2, 9, 1.3); light.position.set(x * S - .8, 1.3, y * S); world.add(light); B.chime = { mat, light };
    }
    if (c === 'C') B.cracks.set(x + ',' + y, add(world, box(S, H, S), M.cracked, x * S, H / 2, y * S));
    if (c === 'Q') { add(world, cyl(.34, .6, 8, .42), M.iron, x * S, .3, y * S); add(world, cyl(.46, .06, 8), M.brass, x * S, .63, y * S); const o = add(world, box(.86, .8, .86), M.glass, x * S, 1.06, y * S); add(o, box(.9, .04, .9), M.brass, 0, .42); B.panes.set(x + ',' + y, o); }
    if (c === 'F') { const ns = at(x - 1, y) === '#'; for (const q of [-.3, 0, .3]) add(world, new THREE.PlaneGeometry(S, H), M.fall, x * S + (ns ? 0 : q), H / 2, y * S + (ns ? q : 0), 0, ns ? 0 : Math.PI / 2); add(world, box(ns ? S : .8, .12, ns ? .8 : S), M.brass, x * S, H - .06, y * S); }
    if (c === 'K') { B.door = leaf(x, y, at(x, y - 1) === '#'); B.door.o.userData.cmd = { c: 'use' }; B.clickable.push(B.door.o); }
    if (c === 'D') B.door = leaf(x, y, at(x, y - 1) === '#');
    if (c === 'T') { const g = B.plate = new THREE.Group(); g.position.set(x * S, 0, y * S); world.add(g); add(g, cyl(.72, .1, 32), M.brass, 0, .1); add(g, ring(.6, .04), M.red, 0, .16, 0, Math.PI / 2); }
    if (c === 'L') B.lift = cage(x, y);
    if (c === 'W') {
      const g = new THREE.Group(); g.position.set(x * S, 0, y * S); world.add(g);
      add(g, new THREE.CylinderGeometry(.72, .78, .62, 32, 1, true), M.copper, 0, .31); add(g, new THREE.CylinderGeometry(.62, .62, .62, 32, 1, true), std(0x1c1613, .4, .8, { side: THREE.BackSide }), 0, .31); add(g, ring(.68, .06), M.brass, 0, .62, 0, Math.PI / 2);
      const w = add(g, new THREE.CircleGeometry(.62, 32), M.water, 0, .1, 0, -Math.PI / 2); w.userData.well = true; B.water.push(w);
      for (const q of [-.66, .66]) add(g, cyl(.035, 1.75, 10), M.brass, q, .87, 0); add(g, box(1.4, .08, .1), M.brass, 0, 1.74); add(g, cyl(.02, .3, 8), M.iron, 0, 1.57); add(g, cyl(.16, .05, 20), M.red, 0, 1.42);
    }
    if (c === 'X') { for (let i = 0; i < 4; i++) add(world, box(1.7, .3, .42), M.iron, x * S, -.1 - i * .2, y * S - .62 + i * .42); add(world, box(1.8, .02, 1.8), M.dark, x * S, .012, y * S); add(world, ring(.8, .05), M.brass, x * S, .05, y * S, Math.PI / 2); const l = new THREE.PointLight(0xffc27a, 7, 7, 1.4); l.position.set(x * S, 1.2, y * S); world.add(l); }
  }));

  for (const b of s.blocks) B.blocks.push(add(world, box(1.8, 1.7, 1.8), M.stone, b.x * S, b.sunk ? -.84 : .85, b.y * S));
  if (dark) {
    ([[2, 10, 2], [13, 6, 0]] as [number, number, number][]).forEach(q => lampAt(...q));
    for (const [x, y, d] of [[1, 8, 3], [6, 1, 0], [11, 1, 0], [6, 10, 2], [11, 10, 2], [14, 3, 1], [1, 3, 3]]) porthole(x, y, d);
    for (const [x, y, d] of [[4, 6, 0], [2, 1, 0], [9, 1, 0], [9, 10, 2], [13, 1, 0]]) shelf(x, y, d);
    gears(4, 9, 1, [[0, 0, .4, 1, M.brass]]); gears(8, 6, 0, []); B.foe = beast(); cage(L.start.x, L.start.y, true);
  } else if (s.level === 4) {
    ([[1, 1, 3], [3, 1, 0], [2, 4, 2], [5, 2, 0], [7, 1, 0], [11, 1, 0], [7, 5, 2], [11, 5, 2], [11, 4, 1], [14, 3, 0]] as [number, number, number][]).forEach(q => lampAt(...q));
    gears(3, 3, 1, [[0, 0, .4, 1, M.brass]], true); gears(9, 1, 0, [[-.1, 0, .44, 1, M.copper], [.5, .2, .22, -1, M.brass]], true);
    B.foe = beast(true); cage(L.start.x, L.start.y, true);
  } else if (s.level === 3) {
    ([[1, 1, 0], [3, 3, 2], [7, 2, 0], [10, 1, 0], [14, 5, 2], [16, 2, 0], [12, 7, 3], [10, 9, 3], [14, 11, 1]] as [number, number, number][]).forEach(q => lampAt(...q));
    gears(3, 1, 1, [[0, 0, .4, 1, M.brass]]); gears(12, 1, 0, [[-.1, 0, .44, 1, M.copper], [.5, .2, .22, -1, M.brass]]); gears(10, 11, 2, [[0, 0, .46, -1, M.brass]]);
    for (const [x, y, d] of [[11, 1, 0], [13, 1, 0], [14, 9, 0], [10, 10, 3]]) { const g = mount(x, y, d, 1.75); add(g, box(.08, .08, .4), M.iron, 0, .2, .2); add(g, bellGeo(.5), M.bell, 0, -.08, .36); }
    const f = mount(10, 3, 3, .8); add(f, box(1.3, 1.3, .3), M.iron, 0, 0, .12); add(f, box(.8, .6, .08), M.ember, 0, -.1, .26); const l = new THREE.PointLight(0xff6a2a, 9, 8, 1.4); l.position.set(0, 0, .8); f.add(l);
    cage(L.start.x, L.start.y, true);
  } else if (!wet) {
    ([[1, 1, 0], [5, 4, 1], [3, 6, 1], [7, 2, 3], [8, 5, 2], [8, 7, 0], [11, 9, 1]] as [number, number, number][]).forEach(q => lampAt(...q));
    gears(1, 2, 3, [[-.35, .1, .42, 1, M.brass], [.28, -.12, .28, -1, M.copper], [.2, .42, .2, 1, M.iron]]); gears(2, 1, 0, [[.1, .1, .4, 1, M.copper], [-.48, -.15, .24, -1, M.brass]]); gears(4, 1, 0, [[-.05, .05, .44, -1, M.brass], [.55, .25, .2, 1, M.iron]]);
    gears(11, 1, 1, [[0, .1, .5, 1, M.brass], [-.6, -.1, .22, -1, M.copper]], true); gears(7, 1, 0, [[0, 0, .46, 1, M.copper], [.6, .2, .24, -1, M.brass]], true); gears(7, 9, 3, [[0, 0, .5, 1, M.brass]], true);
    const g = mount(1, 4, 3, .55); add(g, cyl(.3, .3, 24), M.copper, 0, 0, .1, Math.PI / 2); add(g, cyl(.23, .32, 24), M.dark, 0, 0, .1, Math.PI / 2);
  } else {
    ([[5, 7, 0], [9, 10, 1], [8, 1, 1], [13, 1, 0], [13, 8, 0], [16, 10, 1], [11, 11, 3]] as [number, number, number][]).forEach(q => lampAt(...q));
    gears(5, 9, 3, [[0, .1, .5, 1, M.brass], [.62, -.1, .24, -1, M.copper]]); gears(8, 7, 0, [[.1, .05, .34, 1, M.copper]]); gears(7, 1, 0, [[-.1, 0, .46, -1, M.brass], [.52, .2, .22, 1, M.iron]]); gears(12, 3, 2, [[0, 0, .46, 1, M.copper]]); gears(13, 12, 1, [[0, 0, .5, 1, M.brass]]);
    clockFace(mount(5, 2, 3, 1.25), .5);
    B.lift = cage(L.start.x, L.start.y, true);
  }
  L.fixtures.forEach(fixtureAt);
  for (const i of s.items) {
    const g = models[i.kind](); g.scale.setScalar(1.25); g.userData.cmd = { c: 'grab', id: i.id }; world.add(g); B.clickable.push(g); B.items.set(i.id, g);
    if (i.id >= 0) { const l = new THREE.PointLight(0xffc27a, i.kind === 'lantern' ? 1.6 : .8, 2.4, 1.4); l.position.y = .7; g.add(l); if (i.kind === 'lantern') B.bulb = l; }
  }
}

function lampAt(x: number, y: number, d: number) {
  const g = mount(x, y, d, 1.45); add(g, cyl(.09, .06), M.brass, 0, -.2, .03, Math.PI / 2); add(g, cyl(.02, .24, 8), M.brass, 0, -.2, .13, Math.PI / 2);
  add(g, cyl(.07, .05), M.brass, 0, -.17, .24); add(g, new THREE.SphereGeometry(.12, 16, 12), M.glass, 0, -.03, .24); add(g, new THREE.SphereGeometry(.05, 10, 8), M.glow, 0, -.05, .24);
  const l = new THREE.PointLight(0xffb45e, 15, 9, 1.6); l.position.set(0, 0, .4); g.add(l); B.lamps.push(l);
}
function gears(x: number, y: number, d: number, list: [number, number, number, number, Mat][], steam = false) {
  const g = mount(x, y, d, 1.2);
  list.forEach(([gx, gy, r, dir, m], i) => { const o = add(g, gearGeo(r, Math.round(r * 40)), m, gx, gy, .03 + i * .035); add(o, cyl(.05, .1), M.iron, 0, 0, .06, Math.PI / 2); B.spinning.push({ o, v: dir / r * .12, steam }); });
}
function greatLamp(x: number, y: number) {
  const g = new THREE.Group(); g.position.set(x * S, 0, y * S); world.add(g);
  add(g, cyl(.62, .2, 8, .72), M.iron, 0, .1); add(g, cyl(.4, .34, 24, .56), M.brass, 0, .36);
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; add(g, cyl(.025, 1.25, 8), M.brass, Math.cos(a) * .55, 1.15, Math.sin(a) * .55); }
  for (let i = 0; i < 7; i++) add(g, ring(.28 + Math.sin(i / 6 * Math.PI) * .2, .045), M.glass, 0, .68 + i * .155, 0, Math.PI / 2);
  add(g, cyl(.06, .5), M.copper, 0, .8); add(g, new THREE.SphereGeometry(.1, 16, 12), M.glow, 0, 1.12).scale.y = 1.5;
  add(g, cyl(.3, .22, 24, .62), M.brass, 0, 1.88); const l = new THREE.PointLight(0xffd79a, 5, 7, 1.5); l.position.set(0, 1.2, .75); g.add(l);
}
function leaf(x: number, y: number, ew: boolean): Leaf {
  const f = new THREE.Group(); f.position.set(x * S, 0, y * S); if (ew) f.rotation.y = Math.PI / 2; world.add(f);
  for (const q of [-.93, .93]) add(f, box(.16, H, .34), M.brass, q, H / 2); add(f, box(S, .26, .34), M.brass, 0, H - .13);
  const o = new THREE.Group(); f.add(o);
  for (let i = -3; i <= 3; i++) add(o, cyl(.04, 2.05, 10), M.iron, i * .23, 1.02); for (const h of [.35, 1.7]) add(o, box(1.7, .12, .1), M.copper, 0, h);
  return { o, w: add(o, gearGeo(.42, 16), M.brass, 0, 1.03, .03) };
}
function cage(x: number, y: number, floorOnly = false) {
  const g = new THREE.Group(); g.position.set(x * S, 0, y * S); world.add(g); add(g, cyl(.88, .08, 32), M.brass, 0, floorOnly ? .01 : .05); if (floorOnly) return g;
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + .39; if (Math.sin(a) > -.7) add(g, cyl(.03, 1.1, 8), M.brass, Math.cos(a) * .82, .6, Math.sin(a) * .82); }
  add(g, new THREE.TorusGeometry(.82, .04, 8, 32, 4.5), M.copper, 0, 1.15, 0, Math.PI / 2, 0, -.67); return g;
}
function clockFace(g: THREE.Group, r: number) {
  add(g, cyl(r * 1.14, .14, 48), M.brass, 0, 0, .07, Math.PI / 2);
  add(g, new THREE.CircleGeometry(r, 48), new THREE.MeshStandardMaterial({ map: clockTex, roughness: .5, emissive: 0xffffff, emissiveMap: clockTex, emissiveIntensity: .28 }), 0, 0, .15);
  const h = new THREE.Group(); h.position.z = .17; g.add(h); add(h, box(.05, r * .84, .015), M.dark, 0, -r * .36); add(h, cyl(.06, .05), M.brass, 0, 0, 0, Math.PI / 2); B.hands.push(h);
}
function fixtureAt(f: Fixture) {
  const g = mount(f.x, f.y, f.dir, f.id === 'clock' ? 1.32 : 1.1); g.userData.cmd = { c: 'fixture', id: f.id }; B.clickable.push(g);
  if (f.id === 'fire') {
    // The drum overhangs the firebox: end caps flush with the firebox sides share a plane and flicker.
    add(g, box(1.5, 1.5, .3), M.iron, 0, -.3, .12); add(g, cyl(.62, 1.62, 32), M.copper, 0, .55, .05, 0, 0, Math.PI / 2); for (const q of [-.5, 0, .5]) add(g, ring(.63, .03), M.brass, q, .55, .05, 0, Math.PI / 2);
    add(g, box(.8, .56, .06), M.brass, 0, -.4, .28); add(g, box(.64, .4, .07), M.fire, 0, -.4, .29); for (let i = -2; i <= 2; i++) add(g, box(.04, .42, .04), M.iron, i * .13, -.4, .34);
    B.fireL = new THREE.PointLight(0xff7a2c, 0, 9, 1.5); B.fireL.position.set(0, -.3, .7); g.add(B.fireL);
  } else if (f.id === 'gauge') {
    add(g, cyl(.52, .14, 40), M.brass, 0, .1, .08, Math.PI / 2); add(g, new THREE.CircleGeometry(.45, 40), new THREE.MeshStandardMaterial({ map: dialTex, roughness: .5, emissive: 0xffffff, emissiveMap: dialTex, emissiveIntensity: .18 }), 0, .1, .16);
    const n = B.needle = new THREE.Group(); n.position.set(0, .1, .18); g.add(n); add(n, box(.36, .03, .015), M.dark, .13); add(n, cyl(.05, .04), M.brass, 0, 0, 0, Math.PI / 2);
  } else if (f.id === 'bell') {
    add(g, box(.12, .12, .8), M.iron, 0, 1, .4); const b = B.bell = new THREE.Group(); b.position.set(0, .95, .62); g.add(b);
    add(b, bellGeo(1.05), M.bell, 0, -.55); add(b, ring(.06, .02), M.iron, 0, -.02);
    const k = B.clapper = new THREE.Group(); b.add(k); add(k, cyl(.02, .7, 8), M.iron, 0, -.5); add(k, new THREE.SphereGeometry(.09, 12, 10), M.iron, 0, -.88); k.visible = false;
  } else if (f.id === 'plaque') {
    add(g, box(1.1, .8, .05), M.brass, 0, .2, .025); add(g, new THREE.PlaneGeometry(1, .7), new THREE.MeshStandardMaterial({ map: plaqueTex, roughness: .5, metalness: .5 }), 0, .2, .055);
  } else if (f.id === 'chart') {
    add(g, box(1, 1, .04), M.brass, 0, .2, .02); add(g, new THREE.PlaneGeometry(.9, .9), new THREE.MeshStandardMaterial({ map: chartTex, roughness: .7, emissive: 0xffffff, emissiveMap: chartTex, emissiveIntensity: .22 }), 0, .2, .045);
  } else if (f.id === 'clock') {
    clockFace(g, .6);
    add(g, box(.9, .34, .12), M.iron, 0, -.86, .06); add(g, cyl(.13, .05, 24), M.dark, -.2, -.86, .13, Math.PI / 2);
    B.cog = add(g, gearGeo(.17, 10), M.brass, -.2, -.86, .14); B.cog.visible = false;
    const l = B.lever = new THREE.Group(); l.position.set(.24, -.86, .16); g.add(l); add(l, cyl(.025, .42, 10), M.brass, 0, .2); add(l, new THREE.SphereGeometry(.06, 14, 10), M.red, 0, .42); add(l, cyl(.05, .06), M.brass, 0, 0, 0, Math.PI / 2);
  } else {
    const i = f.id === 'valveB' ? 1 : 0; add(g, cyl(.1, .3), M.copper, 0, 0, .12, Math.PI / 2); const w = new THREE.Group(); w.position.z = .28; g.add(w);
    add(w, ring(.34, .045), M.red); for (let k = 0; k < 2; k++) add(w, box(.66, .06, .04), M.red, 0, 0, 0, 0, 0, k * Math.PI / 2); add(w, new THREE.SphereGeometry(.07), M.brass, 0, .34);
    add(g, box(.42, .2, .04), M.brass, 0, .56, .03); for (let k = 0; k <= i; k++) add(g, new THREE.SphereGeometry(.045), M.dark, (k - i / 2) * .16, .56, .06); B.wheels[i] = w;
  }
}
function porthole(x: number, y: number, d: number) {
  const g = mount(x, y, d, 1.35); add(g, ring(.3, .06), M.brass, 0, 0, .04); add(g, new THREE.CircleGeometry(.29, 32), M.sea, 0, 0, .03); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; add(g, new THREE.SphereGeometry(.025, 8, 6), M.brass, Math.cos(a) * .3, Math.sin(a) * .3, .1); }
  const l = new THREE.PointLight(0x4fc4bd, 2.2, 5, 1.4); l.position.z = .6; g.add(l);
}
function shelf(x: number, y: number, d: number) {
  const g = mount(x, y, d, 0); add(g, box(1.5, 1.7, .06), M.dark, 0, .85, .03);
  for (let r = 0; r < 4; r++) { add(g, box(1.5, .05, .28), M.cork, 0, .08 + r * .5, .14); if (r < 3) for (let i = 0; i < 9; i++) if (rnd() > .2) { const h = .24 + rnd() * .14; add(g, box(.1, h, .18), [M.red, M.copper, M.flesh, M.bone][rnd() * 4 | 0], -.62 + i * .155, .1 + r * .5 + h / 2, .13, 0, 0, (rnd() - .5) * .12); } }
}
/** The Lanternjaw: a crab-legged thing that grew into a cracked copper pressure shell. It faces -z. */
function beast(hark = false): Beast {
  const g = new THREE.Group(); world.add(g); g.userData.cmd = { c: 'use' }; B.clickable.push(g);
  const dome = add(g, new THREE.SphereGeometry(.6, 28, 14, 0, 6.2832, 0, Math.PI / 2), M.shell, 0, .78); dome.scale.set(1, 1.05, 1.15);
  const lip = add(g, ring(.6, .06), M.brass, 0, .78, 0, Math.PI / 2); lip.scale.y = 1.15;
  for (let i = 0; i < 3; i++) add(g, new THREE.TorusGeometry(.61, .028, 8, 24, Math.PI), M.brass, 0, .78, (i - 1) * .3).scale.setScalar(i === 1 ? 1.05 : .9);
  add(g, new THREE.SphereGeometry(.5, 20, 12), M.flesh, 0, .74, .06).scale.set(1, .5, 1.1);
  if (hark) for (const q of [-1, 1]) add(g, new THREE.CylinderGeometry(.34, .05, .6, 18, 1, true), M.bell, q * .56, 1.32, -.05, 0, 0, q * -.85);
  if (!hark) for (const q of [-.27, .27]) { add(g, ring(.1, .03), M.brass, q, 1.1, -.56, -.5); add(g, new THREE.SphereGeometry(.085, 14, 10), M.dark, q, 1.1, -.54); add(g, new THREE.SphereGeometry(.03, 8, 6), M.throat, q, 1.11, -.62); }
  add(g, new THREE.SphereGeometry(.2, 16, 12), M.throat, 0, .7, -.36);
  for (let i = 0; i < 7; i++) { const a = (i - 3) * .3; add(g, new THREE.ConeGeometry(.045, .2, 6), M.bone, Math.sin(a) * .56, .7, -Math.cos(a) * .64, Math.PI); }
  const jaw = new THREE.Group(); jaw.position.set(0, .66, .1); g.add(jaw);
  const pan = add(jaw, new THREE.SphereGeometry(.56, 24, 10, 0, 6.2832, Math.PI / 2, Math.PI / 2), M.shell, 0, 0, -.1); pan.scale.set(1, .5, 1.2);
  for (let i = 0; i < 8; i++) { const a = (i - 3.5) * .28; add(jaw, new THREE.ConeGeometry(.05, .24, 6), M.bone, Math.sin(a) * .52, .1, -.1 - Math.cos(a) * .62); }
  const legs = Array.from({ length: 6 }, (_, i) => { const side = i % 2 ? 1 : -1, l = new THREE.Group(); l.position.set(side * .48, .66, ((i >> 1) - 1) * .38 + .08); g.add(l); add(l, cyl(.05, .46, 8), M.flesh, side * .17, .06, 0, 0, 0, side * -1.1); add(l, cyl(.045, .78, 8, .015), M.shell, side * .42, -.28, 0, 0, 0, Math.PI + side * -.16); return l; });
  const light = new THREE.PointLight(hark ? 0xffb060 : 0x6ff0d2, 3, 5, 1.4); light.position.set(0, .8, -.9); g.add(light);
  const f = s.foe!; g.position.set(f.x * S, 0, f.y * S); return { g, jaw, legs, light, yaw: -f.dir * Math.PI / 2 };
}
const pulseMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, toneMapped: false, fog: false, depthTest: false }), pulse = add(cam, ring(.3, .012), pulseMat, 0, -.05, -1.5);
let pulseT = 9, bellT = 9;
const echoRing = add(scene, ring(.5, .035), new THREE.MeshBasicMaterial({ color: 0xffe0a0, toneMapped: false, fog: false }), 0, .07, 0, Math.PI / 2); echoRing.visible = false;
const carry = new THREE.PointLight(0xffd6a0, 0, 13, 1.25); carry.position.set(.3, -.1, .1); cam.add(carry);

// ---------- sound, synthesised ----------
let ac: AudioContext | null = null, muted = false;
function tone(f: number, len: number, vol: number, type: OscillatorType = 'triangle', to = f) { if (!ac || muted) return; const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime; o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(g).connect(ac.destination); o.start(); o.stop(t + len); }
function hiss(len: number, vol: number, f: number) { if (!ac || muted) return; const n = ac.sampleRate * len | 0, b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n); const q = ac.createBufferSource(), l = ac.createBiquadFilter(), g = ac.createGain(); q.buffer = b; l.type = 'bandpass'; l.frequency.value = f; g.gain.value = vol; q.connect(l).connect(g).connect(ac.destination); q.start(); }
const SHAPE: OscillatorType[] = ['sine', 'square', 'sawtooth'];
const sfx: Record<Ev, () => void> = {
  step: () => { hiss(.09, .3, 240); tone(95, .08, .1); }, bump: () => tone(70, .14, .22), turn: () => hiss(.06, .07, 700), grab: () => tone(520, .09, .08, 'triangle', 760),
  drop: () => tone(170, .12, .14), throw: () => hiss(.22, .16, 900), land: () => { tone(230, .2, .13, 'square', 120); hiss(.1, .2, 500); }, clank: () => { tone(330, .6, .18, 'triangle', 300); tone(497, .5, .1); },
  wade: () => { hiss(.4, .3, 620); tone(120, .2, .06, 'sine', 80); }, splash: () => { hiss(.5, .35, 900); tone(240, .25, .1, 'sine', 90); }, swept: () => { hiss(1.5, .6, 480); tone(90, .9, .2, 'sine', 45); },
  tick: () => tone(s.hold > 0 ? 1500 : 1050, .035, .045, 'square'), lever: () => { tone(180, .3, .16, 'square', 120); tone(420, .4, .1); hiss(.2, .2, 1400); },
  lift: () => { tone(110, 2, .15, 'sawtooth', 50); hiss(2, .15, 300); }, level: () => tone(196, 1, .12),
  lamp: () => { tone(620, .06, .1, 'square', 420); hiss(.08, .15, 2200); }, swing: () => hiss(.18, .2, 1100), hit: () => { tone(150, .25, .25, 'sawtooth', 70); hiss(.2, .35, 500); }, skid: () => { tone(880, .3, .12, 'triangle', 760); tone(1320, .2, .06); },
  snarl: () => { tone(95, .55, .22, 'sawtooth', 60); hiss(.5, .25, 380); }, bitten: () => { tone(70, .4, .3, 'square', 40); hiss(.3, .5, 900); }, feed: () => { for (let i = 0; i < 6; i++) setTimeout(() => { tone(130, .12, .12, 'sawtooth', 80); hiss(.1, .2, 700); }, i * 620); },
  prowl: () => { hiss(.06, .14, 1500); setTimeout(() => hiss(.05, .1, 1700), 90); }, slain: () => { tone(140, 1.8, .25, 'sawtooth', 32); hiss(1.6, .3, 300); }, drink: () => [330, 440, 550].forEach((f, i) => setTimeout(() => tone(f, .2, .1), i * 110)),
  note: () => tone([110, 330, 990][s.notP], s.notH ? 1.9 : .7, [.16, .06, .07][s.notW], SHAPE[s.notW]), tune: () => tone([110, 330, 990][s.pitch], .12, .04, SHAPE[s.wave]),
  shove: () => { hiss(.7, .4, 160); tone(60, .6, .2, 'sawtooth', 45); }, crumble: () => { hiss(1.2, .55, 300); tone(80, .8, .2, 'square', 35); }, shatter: () => { hiss(.5, .4, 5200); [2100, 2900, 3700].forEach((f, i) => setTimeout(() => tone(f, .25, .05), i * 50)); },
  hush: () => tone(330, 1.2, .08, 'sine', 320), crash: () => hiss(.9, .5, 700), bell: () => { for (const [f, v] of [[220, .22], [440, .1], [554, .06], [660, .05]]) tone(f, 3.5, v, 'sine'); },
  gate: () => { for (let i = 0; i < 9; i++) setTimeout(() => tone(140 + i * 9, .07, .11, 'square'), i * 150); }, valve: () => { tone(260, .16, .08, 'sawtooth', 190); hiss(.35, .1, 2600); },
  fire: () => { hiss(1.4, .4, 320); tone(60, 1, .2); }, vent: () => { hiss(1.3, .35, 3200); tone(1250, .9, .07, 'sine', 1500); }, burn: () => hiss(.8, .5, 1800), win: () => [196, 247, 294, 392].forEach((f, i) => setTimeout(() => tone(f, 1.2, .13), i * 190)),
};

// ---------- saving, in this browser only ----------
const KEY = 'fathomlight-save';
const load = (): State | null => { try { return revive(JSON.parse(localStorage.getItem(KEY) || 'null')); } catch { return null; } };
const save = () => { try { if (s.won) localStorage.removeItem(KEY); else localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* the game works without saves */ } };

// ---------- input ----------
let queue: Cmd[] = [], playing = false; const moving = (c: Cmd) => c.c === 'move';
const wake = () => { ac ??= new AudioContext(); if (ac.state === 'suspended') ac.resume(); };
const push = (c: Cmd) => { if (!playing) return; wake(); if (queue.length < 2) queue.push(c); };
const KEYS: Record<string, Cmd> = { w: { c: 'move', rel: 0 }, d: { c: 'move', rel: 1 }, s: { c: 'move', rel: 2 }, a: { c: 'move', rel: 3 }, q: { c: 'turn', by: -1 }, e: { c: 'turn', by: 1 }, arrowup: { c: 'move', rel: 0 }, arrowdown: { c: 'move', rel: 2 }, arrowleft: { c: 'turn', by: -1 }, arrowright: { c: 'turn', by: 1 }, ' ': { c: 'use' }, f: { c: 'throw' }, r: { c: 'drop' }, l: { c: 'lamp' }, z: { c: 'pitch' }, x: { c: 'wave' }, c: { c: 'sound' }, v: { c: 'pulse' }, 1: { c: 'slot', i: 0 }, 2: { c: 'slot', i: 1 }, 3: { c: 'slot', i: 2 } };
addEventListener('keydown', e => {
  if (e.ctrlKey || e.metaKey || e.altKey) return; const key = e.key.toLowerCase();
  if (key === 'h' && playing) return showHint(); if (key === 'escape' && playing) return menu();
  const k = KEYS[key]; if (!k || !playing) return; e.preventDefault(); if (!e.repeat || (moving(k) && !queue.length)) push(k);
});
// Hold a movement button to keep walking. Pointer capture is avoided so a slide off the button stops it.
document.querySelectorAll<HTMLButtonElement>('[data-k]').forEach(b => {
  const k = KEYS[b.dataset.k!]; let t = 0; const stop = () => { clearInterval(t); t = 0; };
  b.addEventListener('click', () => { push(k); b.blur(); });
  if (moving(k)) { b.addEventListener('pointerdown', () => { stop(); t = window.setInterval(() => { if (!queue.length) push(k); }, 260); }); for (const e of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(e, stop); }
});
const ray = new THREE.Raycaster();
const hit = (e: MouseEvent) => { const r = gl.domElement.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), cam); let o: THREE.Object3D | null = ray.intersectObjects(B.clickable.filter(q => q.visible))[0]?.object ?? null; while (o && !o.userData.cmd) o = o.parent; return o?.userData.cmd as Cmd | undefined; };
gl.domElement.addEventListener('click', e => { const c = hit(e); if (c) push(c); });
gl.domElement.addEventListener('pointermove', e => { gl.domElement.style.cursor = playing && hit(e) ? 'pointer' : 'default'; });

// ---------- menus ----------
const showHint = () => { s.msg = 'Hint: ' + hint(s); };
$('hint').addEventListener('click', () => { if (playing) showHint(); });
$('mute').addEventListener('click', () => { muted = !muted; $('mute').textContent = muted ? 'Sound off' : 'Sound on'; });
$('menu').addEventListener('click', () => playing ? menu() : undefined);
function menu() { save(); playing = false; queue = []; $('continue').hidden = !load(); $('title').hidden = false; $('end').hidden = true; ($('continue').hidden ? $('new') : $('continue')).focus(); }
function play(next: State) { s = next; queue = []; snap = true; build(); $('title').hidden = $('end').hidden = true; playing = true; wake(); (document.activeElement as HTMLElement)?.blur(); }
$('continue').addEventListener('click', () => play(load() ?? newGame()));
$('new').addEventListener('click', () => play(newGame())); $('again').addEventListener('click', () => play(newGame()));
$('skip1').addEventListener('click', () => play(newGame(1))); $('skip2').addEventListener('click', () => play(newGame(2))); $('skip3').addEventListener('click', () => play(newGame(3))); $('skip4').addEventListener('click', () => play(newGame(4)));
function finish() { const t = Math.round(s.tick / TPS); $('time').textContent = `${Math.floor(t / 60)} min ${t % 60} s`; save(); setTimeout(() => { if (s.won) { playing = false; $('end').hidden = false; $('again').focus(); } }, 1200); }

// ---------- panel ----------
const ICON: Record<Kind, string> = {
  lantern: '<path d="M14 34h20v4H14zM17 18h14v14H17zM19 12h10l4 5H15z" fill="#c8923f"/><circle cx="24" cy="25" r="4" fill="#ffd98f"/>',
  ballast: '<circle cx="24" cy="12" r="4" fill="none" stroke="#a9a59c" stroke-width="3"/><path d="M16 17h16l4 21H12z" fill="#85827b"/><path d="M13 31h22v4H12.500z" fill="#b3402c"/>',
  coal: '<path d="M8 20h32v16H8z" fill="#14100e" stroke="#6b5b4e" stroke-width="2"/><path d="M8 26h32v4H8z" fill="#b8613a"/>',
  cork: '<path d="M13 18h22v22H13z" fill="#b98a55"/><path d="M12 21h24v4H12zM12 33h24v4H12z" fill="#b8613a"/><path d="M23 9h2v9h-2z" fill="#c8923f"/><circle cx="24" cy="8" r="4" fill="#b3402c"/>',
  hook: '<path d="M8 38L34 12l3 3L11 41z" fill="#b98a55"/><path d="M33 11l9-5-5 9zM30 17c5 6 11 4 11-1l-3 0c0 3-3 3-5-1z" fill="#e0b060"/>',
  key: '<circle cx="15" cy="24" r="7" fill="none" stroke="#e0b060" stroke-width="4"/><path d="M22 22h19v10h-4v-6h-4v5h-4v-5h-7z" fill="#e0b060"/>',
  tonic: '<path d="M20 8h8v5h-8z" fill="#b98a55"/><path d="M21 13h6v6l6 6v15H15V25l6-6z" fill="#3fa38c"/><path d="M15 28h18v7H15z" fill="#efe3c6"/>',
  resonator: '<path d="M6 18h20v14H6z" fill="#b98a55"/><path d="M26 22l16-8v22l-16-8z" fill="#e0b060"/><path d="M10 8h3v10h-3zM16 5h3v13h-3zM22 2h3v16h-3z" fill="#b8613a"/>',
  clapper: '<path d="M10 12l3-3 17 17-3 3z" fill="#85827b"/><circle cx="33" cy="32" r="8" fill="#a9a59c"/><circle cx="10" cy="10" r="4" fill="none" stroke="#e0b060" stroke-width="3"/>',
  reed: '<path d="M22 6h4v30h-4z" fill="#b8613a"/>',
  cog: '<circle cx="24" cy="24" r="14" fill="none" stroke="#c8923f" stroke-width="7" stroke-dasharray="7.330 7.330"/><circle cx="24" cy="24" r="9" fill="none" stroke="#c8923f" stroke-width="7"/>',
};
const NAME: Record<Kind, string> = { lantern: 'Shutter lamp', ballast: 'Iron ballast', coal: 'Coal brick', cork: 'Cork float', cog: 'Brass cog', hook: 'Boathook', key: 'Keeper\u2019s key', tonic: 'Brine tonic', resonator: 'Resonator', clapper: 'Bell clapper', reed: 'Reed' };
const MOOD: Record<Mode, string> = { wander: 'It wanders', search: 'It is searching', hunt: 'It is hunting you', lured: 'It is after the lamp', bite: 'It is about to bite', rest: 'It is recovering', feed: 'It is feeding: strike', dead: 'It is dead' };
const GLYPH = ['M2 10q6.500-16 13 0t13 0', 'M2 16V4h9v12h9V4h8', 'M2 16L14 4v12L26 4v12'], PITCHES = ['low', 'middle', 'high'];
let drawn = '';
function panel() {
  if (hasTide(s)) {
    const h = tide(s), safe = h <= WADE;
    $('fill').style.width = h * 100 + '%'; $('tide').classList.toggle('safe', safe);
    $('tword').textContent = s.hold > 0 ? `Held, ${Math.ceil(s.hold / TPS)} s` : safe ? 'Low: safe to wade' : rising(s) ? 'Rising' : 'Falling';
  }
  if (s.foe) {
    const seen = !['wander', 'dead'].includes(s.foe.mode); $('foe').classList.toggle('seen', seen && s.foe.mode !== 'feed');
    $('foe').textContent = MOOD[s.foe.mode];
  }
  const res = s.items.some(i => i.kind === 'resonator' && i.where === 'carried');
  const key = [res, s.pulse, s.pulseOn, s.pitch, s.wave, s.lampOpen, !!s.foe, s.level, s.hand, s.bag, s.msg, s.health, s.dir].join('|'); if (key === drawn) return; drawn = key;
  $('tide').hidden = !hasTide(s); $('foe').hidden = !s.foe; $('reso').hidden = !res; $('pitch').textContent = 'Pitch: ' + PITCHES[s.pitch];
  $('wave').innerHTML = `Shape: <svg viewBox="0 0 30 20" aria-hidden="true"><path d="${GLYPH[s.wave]}"/></svg>`; $('wave').setAttribute('aria-label', 'Shape: ' + SHAPE[s.wave]); $('pulse').hidden = !s.pulseOn; $('pulse').textContent = 'Pulse: ' + ['burst', 'hold', 'echo'][s.pulse]; $('lamp').textContent = s.lampOpen ? 'Shut lamp' : 'Open lamp'; $('where').textContent = LEVELS[s.level].name;
  const slot = (id: number, empty: string) => { const it = itemOf(s, id); return it ? `<svg viewBox="0 0 48 48" aria-hidden="true">${ICON[it.kind]}</svg><span>${NAME[it.kind]}${it.kind === 'lantern' && !s.lampOpen ? ' (shut)' : ''}</span>` : `<span class="e">${empty}</span>`; };
  $('hand').innerHTML = slot(s.hand, 'Empty hand'); s.bag.forEach((b, i) => { $('bag' + i).innerHTML = slot(b, 'Satchel ' + (i + 1)); });
  $('msg').textContent = s.msg; $('health').setAttribute('aria-label', `Health ${s.health} of 3`); [...$('health').children].forEach((v, i) => v.classList.toggle('on', i < s.health));
  $('rose').style.transform = `rotate(${-s.dir * 90}deg)`; $('face').textContent = 'Facing ' + ['north', 'east', 'south', 'west'][s.dir];
}

// ---------- loop ----------
let last = performance.now(), acc = 0, yaw = 0, snap = true, shake = 0, sink = 0, eye = 1.2; const pos = new THREE.Vector3();
const ease = (from: number, to: number, k: number) => from + (to - from) * k;
function tickSim() {
  const go: Cmd[] = []; if (queue.length && !(s.cool > 0 && moving(queue[0]))) go.push(queue.shift()!);
  step(s, go);
  for (const e of s.ev) {
    sfx[e](); if (e === 'burn' || e === 'swept' || e === 'bitten') shake = calm ? 0 : .12; if (e === 'bump') shake = calm ? 0 : .035;
    if (e === 'level') { queue = []; snap = true; build(); save(); $('fade').classList.remove('on'); }
    if (e === 'lift') { queue = []; setTimeout(() => $('fade').classList.toggle('on', s.leaving > 0), 1100); }
    if (e === 'win') finish(); if (e === 'note') pulseT = 0; if (e === 'bell') bellT = 0;
  }
  if (s.tick % 60 === 0 && !s.leaving) save();
}
function frame(now: number) {
  const dt = Math.min(.1, (now - last) / 1000); last = now;
  if (playing) { acc += dt; while (acc >= 1 / TPS) { acc -= 1 / TPS; tickSim(); } }
  const t = now / 1000, wet = at(s.x, s.y) === '~', k = snap || calm ? 1 : 1 - Math.exp(-dt * (wet ? 5.500 : 14));
  let dy = -s.dir * Math.PI / 2 - yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); yaw += dy * (snap || calm ? 1 : 1 - Math.exp(-dt * 14));
  pos.lerp(new THREE.Vector3(s.x * S, 0, s.y * S), k); eye = ease(eye, wet ? .72 : 1.2, k); shake *= Math.exp(-dt * 9); snap = false;
  sink = s.leaving && B.lift && s.level === 0 ? Math.min(3, s.leaving / TPS * 1.2) : 0;
  const bob = wet && !calm ? Math.sin(t * 2.2) * .02 : 0;
  cam.position.set(pos.x + Math.sin(yaw) * .62 + Math.sin(t * 60) * shake, eye + bob - sink, pos.z + Math.cos(yaw) * .62); cam.rotation.set(-.07, yaw, 0);
  if (B.lift) B.lift.position.y = -sink;
  const has = s.lampOpen && [s.hand, ...s.bag].some(i => itemOf(s, i)?.kind === 'lantern'); carry.intensity = ease(carry.intensity, has ? (s.foe ? 14 : 9) : 1.2, .1);
  if (B.bulb) B.bulb.intensity = !s.foe ? 1.6 : s.lampOpen ? 7 : .15; if (B.bulb) B.bulb.distance = s.foe ? 7 : 2.4;
  B.lamps.forEach((l, i) => { l.intensity = 15 + (calm ? 0 : Math.sin(t * 9 + i * 2) * .5 + Math.sin(t * 23 + i) * .3); });
  const run = s.hold > 0 ? 0 : 1; for (const g of B.spinning) if (!calm && (!g.steam || s.lit)) g.o.rotation.z += g.v * dt * 3 * run;
  for (const [l, v] of [[B.gate, s.gate], [B.door, s.door]] as const) if (l) { l.o.position.y = -v * 2.15; l.w.rotation.z = v * 6; }
  if (B.plate) B.plate.position.y = ease(B.plate.position.y, s.gateOpen ? -.09 : 0, .1);
  if (B.needle) B.needle.rotation.z = -Math.PI * (.75 + (s.pressure + (s.lit && !calm ? Math.sin(t * 17) * .04 : 0)) / 9 * 1.5);
  B.wheels.forEach((w, i) => { w.rotation.z = ease(w.rotation.z, -(i ? s.b : s.a) * Math.PI / 2, .2); });
  M.fire.color.set(s.lit ? 0xff8a34 : 0x120a06); if (B.fireL) B.fireL.intensity = s.lit ? 10 + (calm ? 0 : Math.sin(t * 13) * 1.5) : .5;
  const wy = waterY(); for (const w of B.water) w.position.y = w.userData.well ? .14 + tide(s) * .4 : wy;
  if (!calm) rippleTex.offset.set(t * .03, t * .045);
  for (const h of B.hands) h.rotation.z = -s.phase / TIDE_PERIOD * Math.PI * 2;
  if (B.cog) { B.cog.visible = s.cogFitted; B.cog.rotation.z = s.phase / TIDE_PERIOD * 12; }
  if (B.lever) B.lever.rotation.z = ease(B.lever.rotation.z, s.hold > 0 ? -1.2 + (1 - s.hold / HOLD) * .9 : s.cogFitted ? .3 : -2.7, .2);
  for (const i of s.items) {
    const g = B.items.get(i.id); if (!g) continue; g.visible = i.where === 'floor' || i.where === 'air' || i.where === 'well';
    const f = i.where === 'air' && i.left > 0 ? i.t / 4 : 0, c = at(i.x, i.y);
    const y = i.where === 'air' ? .9 : i.where === 'well' ? .02 + tide(s) * .62 : c === '~' ? (i.kind === 'cork' ? Math.max(BED, wy - .12) : BED) : c === 'T' ? .15 : c === 'Q' ? .66 : 0;
    g.position.set((i.x + DX[i.dir] * f) * S, y, (i.y + DY[i.dir] * f) * S); g.rotation.x = i.where === 'air' ? t * 9 : 0;
  }
  if (B.foe && s.foe) {
    const f = s.foe, b = B.foe, dead = f.hp <= 0, go = ['wander', 'search', 'hunt', 'lured'].includes(f.mode), m = calm ? 1 : 1 - Math.exp(-dt * 7);
    b.g.position.x = ease(b.g.position.x, f.x * S, m); b.g.position.z = ease(b.g.position.z, f.y * S, m); b.g.position.y = ease(b.g.position.y, dead ? -.42 : 0, .06);
    let q = -f.dir * Math.PI / 2 - b.yaw; q = Math.atan2(Math.sin(q), Math.cos(q)); b.yaw += q * m; b.g.rotation.set(0, b.yaw, ease(b.g.rotation.z, dead ? .22 : 0, .06));
    const lunge = f.mode === 'rest' && f.t < 6 ? .45 : f.mode === 'bite' ? -.15 * f.t / WINDUP : 0; b.g.translateZ(-lunge * (calm ? 0 : 1));
    const gape = dead ? .5 : f.mode === 'bite' ? .15 + .6 * f.t / WINDUP : f.mode === 'feed' ? .3 + (calm ? 0 : Math.sin(t * 9) * .22) : f.mode === 'hunt' ? .3 : .12; b.jaw.rotation.x = ease(b.jaw.rotation.x, -gape, .35);
    b.legs.forEach((l, i) => { l.rotation.y = go && !calm ? Math.sin(t * (f.mode === 'wander' ? 7 : 13) + i * 2.1) * .3 : 0; });
    b.light.intensity = ease(b.light.intensity, dead ? 0 : f.mode === 'hunt' || f.mode === 'bite' ? 7 : f.mode === 'feed' ? 9 : 3, .1);
  }
  for (const o of B.shutters) o.position.y = H / 2 + s.shut * (H - .3);
  if (B.pad) B.pad.position.y = ease(B.pad.position.y, at(s.x, s.y) === 'U' ? -.02 : .06, .2);
  if (B.chime) { B.chime.mat.emissiveIntensity = ease(B.chime.mat.emissiveIntensity, s.chime ? 2.4 + (calm ? 0 : Math.sin(t * 14) * .5) : .3, .08); B.chime.light.intensity = ease(B.chime.light.intensity, s.chime ? 10 : 2, .08); }
  echoRing.visible = !!s.echo; if (s.echo) { echoRing.position.set(s.echo.x * S, .07, s.echo.y * S); echoRing.scale.setScalar(calm ? 1 : .6 + (s.echo.t % 20) / 40); }
  B.blocks.forEach((m, i) => { const b = s.blocks[i]; if (!b) return; m.position.x = ease(m.position.x, b.x * S, calm ? 1 : .18); m.position.z = ease(m.position.z, b.y * S, calm ? 1 : .18); m.position.y = ease(m.position.y, b.sunk ? -.84 : .85, calm ? 1 : .14); });
  for (const [k, o] of B.cracks) o.visible = !s.cut.includes(k); for (const [k, o] of B.panes) o.visible = !s.cut.includes(k);
  M.fall.opacity = ease(M.fall.opacity, s.still > 0 ? .16 : .85, .1); if (s.still <= 0 && !calm) fallTex.offset.y = t * 1.6 % 1;
  if (B.bell && B.clapper) { bellT += dt; B.clapper.visible = s.bellRung; B.bell.rotation.x = s.bellRung && !calm ? Math.sin(bellT * 5) * .22 * Math.exp(-bellT * .5) : 0; }
  pulseT += dt * 1.6; pulse.visible = !calm && pulseT < 1; if (pulse.visible) { pulse.scale.setScalar(.4 + pulseT * 4); pulseMat.opacity = 1 - pulseT; pulseMat.color.set([0xffb060, 0x6fe0e0, 0xf4f4ff][s.pitch]); }
  for (const q of B.puffs) { const on = jetOn(s, q.x), f = (t * 1.5 + q.f) % 1, m = q.p.material; m.opacity += ((on ? .62 * (1 - f) : s.lit && f < .15 ? .15 : 0) - m.opacity) * .25; q.p.position.set(Math.sin(q.f * 40) * .16 * f, f * 2.1, Math.cos(q.f * 31) * .16 * f); q.p.scale.setScalar(.35 + f * .9); }
  panel(); gl.render(scene, cam); requestAnimationFrame(frame);
}
const ro = new ResizeObserver(() => { const b = $('stage'), w = b.clientWidth, h = b.clientHeight; if (!w || !h) return; gl.setPixelRatio(Math.min(devicePixelRatio, 1.75)); gl.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h * 1.1 ? 86 : 72; cam.updateProjectionMatrix(); }); ro.observe($('stage'));
addEventListener('pagehide', () => { if (playing) save(); });
const w = window as any;
w.claude?.hot?.snapshot(() => playing ? s : {});
const boot = (d: any) => { build(); $('load').remove(); Object.defineProperty(w, 'fathom', { get: () => s }); requestAnimationFrame(frame); const kept = revive(d); if (kept) { play(kept); } else { playing = true; menu0(); } };
const menu0 = () => { playing = false; $('continue').hidden = !load(); $('title').hidden = false; };
w.claude?.hot?.ready ? w.claude.hot.ready(boot) : boot(w.claude?.hot?.data);
