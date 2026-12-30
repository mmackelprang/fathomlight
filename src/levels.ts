// Level data. One character per tile:
//   # wall          . floor        O the great lamp (solid)   P open shaft    T weighing scale
//   G gate          D steam door   J steam jet                L lift down     E arrival
//   ~ sunken channel, floods with the tide                    W float well    X stair down      K locked door
//   B stone block (pushable)   C cracked wall   F falling water   Q glass case
//   S shutter, up only while someone stands on a U plate       H glass chime
export type Kind = 'lantern' | 'ballast' | 'coal' | 'cork' | 'cog' | 'hook' | 'key' | 'tonic' | 'resonator' | 'clapper' | 'reed';
export type FixtureId = 'fire' | 'valveA' | 'valveB' | 'gauge' | 'clock' | 'bell' | 'chart' | 'plaque';
export interface Fixture { id: FixtureId; x: number; y: number; dir: number }
export interface Level {
  name: string; intro: string; map: string[];
  start: { x: number; y: number; dir: number };
  fixtures: Fixture[]; items: { id: number; kind: Kind; x: number; y: number }[];
  /** A Lanternjaw, and the tiles it wanders between when nothing is shining. */
  /** kind 'hark' is blind and comes to sound; the default Lanternjaw hunts by light. */
  foe?: { kind?: 'hark'; x: number; y: number; dir: number; patrol: [number, number][] };
}
export const LEVELS: Level[] = [
  {
    name: 'The Lamp Room', intro: 'The great lamp is cold. Somewhere below, water is moving.',
    map: [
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
    ],
    start: { x: 3, y: 4, dir: 0 },
    fixtures: [{ id: 'fire', x: 9, y: 1, dir: 0 }, { id: 'gauge', x: 11, y: 3, dir: 1 }, { id: 'valveA', x: 11, y: 2, dir: 1 }, { id: 'valveB', x: 11, y: 4, dir: 1 }],
    items: [{ id: 0, kind: 'lantern', x: 2, y: 2 }, { id: 1, kind: 'ballast', x: 5, y: 1 }, { id: 2, kind: 'coal', x: 7, y: 4 }],
  },
  {
    name: 'The Tide Stair', intro: 'A great clock ticks on the wall, and the channel breathes in time with it.',
    map: [
      '###################',
      '#####....###...####',
      '#####....G.....####',
      '#####.W..###...####',
      '#######~###########',
      '#######~###########',
      '#######~###########',
      '#####.....#########',
      '#####.....~~~~~~~##',
      '#####.....######~##',
      '#####...E.##~~~~~##',
      '###########...#####',
      '###########.X.#####',
      '###################',
    ],
    start: { x: 8, y: 10, dir: 0 },
    fixtures: [{ id: 'clock', x: 9, y: 7, dir: 0 }],
    items: [{ id: 10, kind: 'cork', x: 5, y: 1 }, { id: 11, kind: 'cog', x: 14, y: 1 }],
  },
  {
    name: 'The Keeper\u2019s Quarters', intro: 'The lamps are out down here. Something heavy shifts its feet in the dark.',
    map: [
      '################',
      '#....#......#..#',
      '#....#.#..#....#',
      '#......#..#.#..#',
      '#....#......#..#',
      '###.####.#######',
      '#....#......#..#',
      '#....#.#..#.#..#',
      '#...........K.X#',
      '#....#.#..#.#..#',
      '#....#......#..#',
      '################',
    ],
    start: { x: 2, y: 10, dir: 0 },
    fixtures: [],
    items: [{ id: 20, kind: 'hook', x: 1, y: 1 }, { id: 21, kind: 'key', x: 14, y: 1 }, { id: 22, kind: 'tonic', x: 1, y: 6 }],
    foe: { x: 11, y: 2, dir: 3, patrol: [[8, 4], [8, 8], [11, 6], [8, 1], [13, 2]] },
  },
  {
    name: 'The Bell Foundry', intro: 'Heat, and the smell of hot metal. Every surface here seems to be listening.',
    map: [
      '###################',
      '#...######.....####',
      '#.....B.P......#.##',
      '#...######.....C.Q#',
      '##########.....#.##',
      '##########.....####',
      '############F######',
      '############.######',
      '############.######',
      '##########.....####',
      '##########.....DX##',
      '##########.....####',
      '###################',
    ],
    start: { x: 2, y: 3, dir: 0 },
    fixtures: [{ id: 'chart', x: 1, y: 2, dir: 3 }, { id: 'bell', x: 12, y: 11, dir: 2 }],
    items: [{ id: 30, kind: 'resonator', x: 2, y: 1 }, { id: 31, kind: 'clapper', x: 17, y: 3 }],
  },
  {
    name: 'The Quiet', intro: 'No pipes knock down here. Something in the next room is waiting for the first sound.',
    map: [
      '###################',
      '#...###.....#######',
      '#...S.C.....#######',
      '#...###.....PPPPPH#',
      '#U..###.....#######',
      '#######.....#######',
      '#########D#########',
      '#########X#########',
      '###################',
    ],
    start: { x: 3, y: 4, dir: 0 },
    fixtures: [{ id: 'plaque', x: 1, y: 1, dir: 0 }],
    items: [{ id: 40, kind: 'reed', x: 2, y: 1 }],
    foe: { kind: 'hark', x: 10, y: 4, dir: 3, patrol: [[8, 4], [10, 4], [10, 1], [8, 1]] },
  },
];
