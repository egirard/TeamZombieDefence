import { beforeEach, describe, expect, it } from 'vitest';
import { advanceTo } from '$lib/game/sim';
import type { DefenderState, GameState, GeneralState, WorkState, ZombieState } from '$lib/game/state';
import { battle, resetSequence } from '$lib/game/test-fixtures';
import { turn } from '$features/works/rings';
/** Corner `sector` of the circle 220 + 70 x `ring` units from the hole that starts due right of it, on whole units. */
const corner = (ring: number, sector: number) => {
  const p = turn({ x: 1020 + 70 * ring, y: 450 }, sector);
  return { x: Math.round(p.x), y: Math.round(p.y) };
};
import { WALL } from '$features/works/rules';

beforeEach(resetSequence);

const zombie = (id: string, x: number, y: number, extra: Partial<ZombieState> = {}): ZombieState => ({
  id, kind: 'shambler', x, y, dx: 1, dy: 0, legEnds: 99999, mood: 'wander', health: 2, born: 99999, strikesAt: 0, heldUntil: 0, ...extra
});
const wall = (id: string, ax: number, ay: number, bx: number, by: number, extra: Partial<WorkState> = {}): WorkState => ({ id, seat: 'bottom-1', kind: 'wall', ax, ay, bx, by, startedAt: 0, doneAt: 0, health: 5, ...extra });
const stretch = (ring: number, sector: number): WorkState => {
  const a = corner(ring, sector);
  const b = corner(ring, sector + 1);
  return wall(`r${ring}-${sector}`, a.x, a.y, b.x, b.y);
};
const round = (ring: number, open: number[] = []) => Array.from({ length: 24 }, (_, j) => j).filter((j) => !open.includes(j)).map((j) => stretch(ring, j));
const field = (zombies: ZombieState[], works: WorkState[], extra: Partial<GameState> = {}): GameState => ({ ...battle(), nextEmergence: Infinity, generals: [], zombies, works, ...extra });
/** How near the zombie comes to the line of any of the walls. */
const nearest = (z: { x: number; y: number }, walls: WorkState[]) =>
  Math.min(...walls.map((w) => {
    const vx = w.bx - w.ax;
    const vy = w.by - w.ay;
    const t = Math.min(1, Math.max(0, ((z.x - w.ax) * vx + (z.y - w.ay) * vy) / (vx * vx + vy * vy)));
    return Math.hypot(z.x - (w.ax + vx * t), z.y - (w.ay + vy * t));
  }));

describe('zombies find their way', () => {
  it('a hungry zombie inside a ring with one stretch open walks out by it and on to the headquarters', () => {
    // The bottom headquarters is at (223, 750); the ring is open on the far side of the hole, at stretch 0.
    const walls = round(0, [0]);
    let s = field([zombie('z1', 760, 450, { born: -1000 })], walls);
    let least = Infinity;
    let through = false;
    for (let t = 1; t <= 1500 && s.phase === 'playing' && s.zombies[0].mood !== 'attack'; t++) {
      s = advanceTo(s, t);
      const z = s.zombies[0];
      least = Math.min(least, nearest(z, walls));
      // Out between the two corners of the open stretch, and nowhere else.
      if (Math.abs(Math.hypot(z.x - 800, z.y - 450) - 218) < 2) through ||= z.x > 1000 && z.y > 440 && z.y < 515;
    }
    expect(through).toBe(true);
    expect(least).toBeGreaterThanOrEqual(WALL.clearance - 1e-6);
    expect(s.zombies[0]).toMatchObject({ mood: 'attack' });
    expect(Math.hypot(s.zombies[0].x - 223, s.zombies[0].y - 750)).toBeCloseTo(45 + 12, 6);
  });

  it('walks the way between two rings, out of the inner one and round to the gap of the outer', () => {
    const walls = [...round(0, [0]), ...round(1, [12])];
    const s = advanceTo(field([zombie('z1', 760, 450, { born: -1000 })], walls), 1400);
    expect(s.zombies[0].mood).toBe('attack');
  });

  it('marches straight, as ever, while no wall stands: one going up changes nothing', () => {
    const rising = round(0, [0]).map((w) => ({ ...w, doneAt: 99999 }));
    const plain = advanceTo(field([zombie('z1', 760, 450, { born: -1000 })], []), 200);
    const beside = advanceTo(field([zombie('z1', 760, 450, { born: -1000 })], rising), 200);
    expect(beside.zombies).toEqual(plain.zombies);
    expect(plain.zombies[0].mood).toBe('hunt');
  });

  it('climbs a ladder that stands on its way: out of a closed ring where a ladder zombie holds one', () => {
    const walls = round(0);
    // A ladder zombie in place at the wall towards the bottom headquarters, on the inside.
    const foot = { x: (corner(0, 8).x + corner(0, 9).x) / 2, y: (corner(0, 8).y + corner(0, 9).y) / 2 };
    const at = { x: foot.x + ((800 - foot.x) / 218) * 20, y: foot.y + ((450 - foot.y) / 218) * 20 };
    const holder = zombie('z0', at.x, at.y, { kind: 'ladder', mood: 'attack' });
    const s = advanceTo(field([holder, zombie('z1', 800, 450, { born: -1000 })], walls), 900);
    expect(s.zombies.find((z) => z.id === 'z1')!.mood).toBe('attack');
    // Without the ladder it has no way, and stands against the wall inside.
    const shut = advanceTo(field([zombie('z1', 800, 450, { born: -1000 })], walls), 900);
    expect(Math.hypot(shut.zombies[0].x - 800, shut.zombies[0].y - 450)).toBeLessThan(220);
  });
});

describe('a wall hides what is behind it', () => {
  const across = wall('w1', 650, 200, 650, 400);
  const general = (x: number, y: number): GeneralState => ({ seat: 'bottom-1', x, y, tx: x, ty: y, strikesAt: 0, outUntil: 0 });
  const defender = (kind: DefenderState['kind'], x: number, y: number): DefenderState => ({ id: 'd1', seat: 'bottom-1', kind, px: x, py: y, x, y, strikesAt: 0, quarry: null, health: 2, supply: 12, ...(kind === 'ditcher' ? { sx: x, sy: y, turned: 0, lap: 0, doing: 'stretch' as const } : {}) });
  const mood = (s: GameState) => advanceTo(s, 1).zombies[0].mood;
  const bare = (zombies: ZombieState[], works: WorkState[], extra: Partial<GameState> = {}) => field(zombies, works, { hqs: [], ...extra });

  it('a zombie does not go for a general behind a wall, and does for one beside it', () => {
    expect(mood(bare([zombie('z1', 680, 300)], [], { generals: [general(620, 300)] }))).toBe('approach');
    expect(mood(bare([zombie('z1', 680, 300)], [across], { generals: [general(620, 300)] }))).toBe('wander');
    expect(mood(bare([zombie('z1', 680, 300)], [across], { generals: [general(720, 300)] }))).toBe('approach');
    // A wall still going up hides nothing.
    expect(mood(bare([zombie('z1', 680, 300)], [{ ...across, doneAt: 99 }], { generals: [general(620, 300)] }))).toBe('approach');
  });
  it('nor for a builder behind one', () => {
    // The stretch he is at work on, so slow that he all but stands at its start.
    const far = wall('w9', 620, 300, 620, 200, { kind: 'ditch', doneAt: 99999 });
    const digger = { ...defender('ditcher', 620, 300), quarry: 'w9' };
    expect(mood(bare([zombie('z1', 680, 300)], [far], { defenders: [digger] }))).toBe('approach');
    expect(mood(bare([zombie('z1', 680, 300)], [far, across], { defenders: [digger] }))).toBe('wander');
  });
  it('a brute does not go for a defender behind one; the others run from him all the same', () => {
    const sentry = defender('sentry', 620, 300);
    // Out of the sentry's own circle of 150 units round his post, so that he stands still.
    const post = { ...sentry, px: 620, py: 100 };
    expect(mood(bare([zombie('z1', 680, 300, { kind: 'brute' })], [], { defenders: [post] }))).toBe('approach');
    expect(mood(bare([zombie('z1', 680, 300, { kind: 'brute' })], [across], { defenders: [post] }))).toBe('wander');
    // A shambler runs from one within 60 units, wall or no wall.
    expect(mood(bare([zombie('z1', 680, 300)], [across], { defenders: [{ ...post, x: 630 }] }))).toBe('flee');
  });
  it('a digger zombie does not make for a ditch behind one', () => {
    const ditch = wall('w2', 600, 250, 600, 350, { kind: 'ditch' });
    expect(mood(bare([zombie('z1', 680, 300, { kind: 'digger' })], [ditch]))).toBe('approach');
    expect(mood(bare([zombie('z1', 680, 300, { kind: 'digger' })], [ditch, across]))).toBe('wander');
  });
  it('a headquarters is noticed through a wall: the way leads round', () => {
    const s = field([zombie('z1', 223, 620)], [wall('w1', 163, 650, 263, 650)]);
    expect(mood(s)).toBe('approach');
  });
});

describe('a field full of walls', () => {
  it('steps quickly: two rings of wall and a horde of sixty for three hundred ticks in well under a second', () => {
    const walls = [...round(0, [0]), ...round(1, [12])];
    const horde = Array.from({ length: 60 }, (_, i) => zombie(`z${i}`, 770 + (i % 10) * 6, 435 + Math.floor(i / 10) * 6, { born: -1000 }));
    const start = { ...field(horde, walls, { hqs: battle(1234, ['bottom-1', 'top-1', 'left-1', 'right-1']).hqs }) };
    const open = { ...start, works: [] };
    /** The quicker of two goes, in milliseconds: this measures the work, whatever else the machine is doing. */
    const timed = (from: GameState) => {
      let best = Infinity;
      for (let go = 0; go < 2; go++) {
        const before = performance.now();
        advanceTo(from, 300);
        best = Math.min(best, performance.now() - before);
      }
      return best;
    };
    // Once through each, so that what is timed is the stepping and not the loading of the code or the working out of the ways.
    advanceTo(start, 5);
    advanceTo(open, 5);
    const plain = timed(open);
    const walled = timed(start);
    // Half a second on a machine with nothing else to do (it takes about a tenth); on a busy one, no more than a dozen times the same horde on an open field.
    expect(walled).toBeLessThan(Math.max(500, plain * 12));
    const s = advanceTo(start, 300);
    expect(s.zombies).toHaveLength(60);
    expect(s.zombies.every((z) => z.mood === 'hunt')).toBe(true);
  });
});
