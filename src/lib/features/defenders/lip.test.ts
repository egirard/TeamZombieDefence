import { beforeEach, describe, expect, it } from 'vitest';
import { advanceTo } from '$lib/game/sim';
import type { DefenderState, GameState, WorkState, ZombieState } from '$lib/game/state';
import { battle, resetSequence } from '$lib/game/test-fixtures';
import { LIP, LIP_REACH, lipBeside, pitAt, pits, wayToLip } from '$features/works/rules';

beforeEach(resetSequence);

const zombie = (id: string, x: number, y: number, extra: Partial<ZombieState> = {}): ZombieState => ({
  id, kind: 'shambler', x, y, dx: 1, dy: 0, legEnds: 99999, mood: 'wander', health: 2, born: 99999, strikesAt: 0, heldUntil: 0, ...extra
});
const sentry = (x: number, y: number, extra: Partial<DefenderState> = {}): DefenderState => ({
  id: 'd1', seat: 'bottom-1', kind: 'sentry', px: x, py: y, x, y, strikesAt: 0, quarry: null, health: 4, supply: 99, ...extra
});
const ditch = (id: string, ax: number, ay: number, bx: number, by: number): WorkState => ({ id, seat: 'bottom-1', kind: 'ditch', ax, ay, bx, by, startedAt: 0, doneAt: 0, health: 3 });
/** A battle with the hole silenced and only the given zombies, defenders and works on the field. */
const field = (zombies: ZombieState[], defenders: DefenderState[], works: WorkState[], extra: Partial<GameState> = {}): GameState => ({
  ...battle(), nextEmergence: Infinity, generals: [], hqs: [], zombies, defenders, works, ...extra
});
/** A ditch along y = 300 from x = 200 to x = 400: a zombie within 14 units of that line is in it. */
const trench = ditch('w1', 200, 300, 400, 300);
/** Every tick of a battle from 1 to `until`. */
const ticks = (s: GameState, until: number) => Array.from({ length: until }, (_, i) => (s = advanceTo(s, i + 1)));

describe('the lip of a pit', () => {
  it('is 2 units outside the edge, straight across from the zombie, on the side the sentry is on', () => {
    const dug = pits([trench], 1);
    expect(LIP).toBe(2);
    expect(lipBeside({ x: 300, y: 305 }, { x: 310, y: 400 }, dug[0], dug)).toEqual({ x: 300, y: 316 });
    expect(lipBeside({ x: 300, y: 305 }, { x: 310, y: 200 }, dug[0], dug)).toEqual({ x: 300, y: 284 });
    // Beyond the end of the trench it is across from the end.
    expect(lipBeside({ x: 410, y: 300 }, { x: 500, y: 350 }, dug[0], dug)).toEqual({ x: 400, y: 316 });
  });
  it('is within reach of a zombie anywhere across the trench: 30 units', () => {
    expect(LIP_REACH).toBe(30);
    expect(Math.hypot(0, 316 - 286)).toBeLessThanOrEqual(LIP_REACH);
  });
  it('is on the other side where his own side is in the pit, as inside a corner, and nowhere when both are', () => {
    // A second stretch runs alongside, below the first: the ground between them, 16 units below the first, is in it.
    const two = pits([trench, ditch('w2', 200, 324, 400, 324)], 1);
    expect(lipBeside({ x: 300, y: 300 }, { x: 300, y: 500 }, two[0], two)).toEqual({ x: 300, y: 284 });
    const three = pits([trench, ditch('w2', 200, 324, 400, 324), ditch('w3', 200, 276, 400, 276)], 1);
    expect(lipBeside({ x: 300, y: 300 }, { x: 300, y: 500 }, three[0], three)).toBeNull();
  });
  it('is come to along the lip: one nearer the line of the trench than the lip goes straight out first, and anyone else straight there', () => {
    const dug = pits([trench], 1);
    const spot = { x: 300, y: 316 };
    // Beyond the end of the trench, on its line: out to 16 units from the line before going along.
    expect(wayToLip({ x: 420, y: 300 }, spot, dug[0])).toEqual({ x: 420, y: 316 });
    // In the trench, on the lip's side.
    expect(wayToLip({ x: 350, y: 306 }, spot, dug[0])).toEqual({ x: 350, y: 316 });
    // Further out than the lip, or on the other side of the trench.
    expect(wayToLip({ x: 420, y: 380 }, spot, dug[0])).toEqual(spot);
    expect(wayToLip({ x: 350, y: 290 }, spot, dug[0])).toEqual(spot);
  });
});

describe('a sentry after a zombie caught in a pit', () => {
  it('goes to the lip across from it and never sets foot in the pit, where he used to walk in after it', () => {
    // He comes along the line of the trench, from beyond its end: the straight way to the zombie is down the trench.
    const start = field([zombie('z', 300, 300)], [sentry(420, 300)], [trench]);
    const dug = pits([trench], 1);
    const seen = ticks(start, 120);
    expect(seen.filter((s) => s.zombies.length).every((s) => pitAt(s.defenders[0], dug) === null)).toBe(true);
    expect(seen.filter((s) => s.zombies.length).length).toBeGreaterThan(60);
    const last = seen[seen.length - 1];
    // The zombie is struck down from the lip.
    expect(last.zombies).toEqual([]);
    expect(last.defeated).toBe(1);
    // In a battle with shallow ditches nothing is caught and he walks in as before.
    expect(ticks({ ...start, shallow: true }, 120).some((s) => pitAt(s.defenders[0], dug) !== null)).toBe(true);
  });
  it('stands 16 units from the line of the trench, on his side, and strikes from there every 5 ticks', () => {
    let s = advanceTo(field([zombie('z', 300, 290, { health: 99 })], [sentry(300, 380)], [trench]), 1);
    expect(s.zombies[0]).toMatchObject({ mood: 'trapped', fell: 1 });
    const seen = ticks(s, 60);
    const struck = seen.filter((t, i) => i > 0 && t.zombies[0].health < seen[i - 1].zombies[0].health).map((t) => t.tick);
    s = seen[seen.length - 1];
    expect(s.defenders[0].y).toBeCloseTo(316);
    // Straight across from it, but for the step it has taken since he moved.
    expect(Math.abs(s.defenders[0].x - s.zombies[0].x)).toBeLessThan(1);
    expect(struck.length).toBeGreaterThan(5);
    expect(struck.slice(1).every((t, i) => t - struck[i] === 5)).toBe(true);
    // The zombie is on the far side of the trench: further off than the 25 units he reaches on open ground.
    expect(Math.hypot(s.zombies[0].x - s.defenders[0].x, s.zombies[0].y - s.defenders[0].y)).toBeGreaterThan(25);
  });
  it('keeps beside it as it wanders the length of the pit', () => {
    const seen = ticks(field([zombie('z', 300, 300, { health: 999 })], [sentry(300, 380)], [trench]), 200);
    for (const s of seen.slice(40)) {
      expect(s.defenders[0].y).toBeCloseTo(316);
      expect(Math.abs(s.defenders[0].x - s.zombies[0].x)).toBeLessThan(1);
    }
    expect(new Set(seen.slice(40).map((s) => Math.round(s.zombies[0].x))).size).toBeGreaterThan(10);
  });
  it('is not struck by it: the caught zombie strikes nobody, and he keeps his health', () => {
    const s = advanceTo(field([zombie('z', 300, 300, { kind: 'brute', health: 999 })], [sentry(300, 380)], [trench]), 300);
    expect(s.defenders[0]).toMatchObject({ kind: 'sentry', health: 4 });
    expect(s.zombies[0].health).toBeLessThan(999);
  });
  it('treats one that has climbed onto another as a zombie on open ground: it is no longer caught', () => {
    const s = advanceTo(field([zombie('up', 300, 300, { dx: 0, dy: 0, fell: 1, climbed: true, health: 99 })], [sentry(460, 300)], [trench], { tick: 1 }), 3);
    // He takes the straight way at it, into the trench.
    expect(s.defenders[0].y).toBe(300);
  });
});

describe('a trooper after a zombie caught in a pit', () => {
  const trooper = (x: number, y: number, extra: Partial<DefenderState> = {}): DefenderState => ({
    id: 'd1', seat: 'bottom-1', kind: 'trooper', px: x, py: y, x, y, strikesAt: 0, quarry: null, health: 2, supply: 8, ...extra
  });
  it('keeps out of the pit as a sentry does: he comes along the lip and strikes it down from there', () => {
    const start = field([zombie('z', 300, 300)], [trooper(420, 300)], [trench]);
    const dug = pits([trench], 1);
    const seen = ticks(start, 120);
    const after = seen.filter((s) => s.zombies.length);
    expect(after.length).toBeGreaterThan(60);
    expect(after.every((s) => pitAt(s.defenders[0], dug) === null)).toBe(true);
    expect(seen[seen.length - 1]).toMatchObject({ zombies: [], defeated: 1 });
    // Two blows of his eight went on it.
    expect(seen[seen.length - 1].defenders[0]).toMatchObject({ kind: 'trooper', supply: 6, health: 2 });
    // In a battle with shallow ditches he marches into the ditch after it as before.
    expect(ticks({ ...start, shallow: true }, 120).some((s) => s.defenders.length > 0 && pitAt(s.defenders[0], dug) !== null)).toBe(true);
  });
  it('stands 16 units from the line of the trench and strikes every 5 ticks, at more than his 25 units on open ground', () => {
    const seen = ticks(field([zombie('z', 300, 290, { health: 99 })], [trooper(300, 380)], [trench]), 80);
    const struck = seen.filter((t, i) => i > 0 && t.zombies[0].health < seen[i - 1].zombies[0].health).map((t) => t.tick);
    // He has eight blows in him and leaves the field with the last.
    expect(struck).toHaveLength(8);
    expect(struck.slice(1).every((t, i) => t - struck[i] === 5)).toBe(true);
    const at = seen.find((s) => s.tick === struck[0])!;
    expect(at.defenders[0].y).toBeCloseTo(316);
    expect(Math.hypot(at.zombies[0].x - at.defenders[0].x, at.zombies[0].y - at.defenders[0].y)).toBeGreaterThan(25);
    expect(seen[seen.length - 1].defenders).toEqual([]);
  });
  it('marches into the trench after one that has climbed onto another: it is no longer caught', () => {
    const s = advanceTo(field([zombie('up', 300, 300, { dx: 0, dy: 0, fell: 1, climbed: true, health: 99 })], [trooper(460, 300)], [trench], { tick: 1 }), 3);
    expect(s.defenders[0].y).toBe(300);
  });
});
