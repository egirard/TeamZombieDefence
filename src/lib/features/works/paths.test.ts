import { beforeEach, describe, expect, it } from 'vitest';
import { advanceTo } from '$lib/game/sim';
import { battle, resetSequence } from '$lib/game/test-fixtures';
import type { GameState, WorkState } from '$lib/game/state';
import { turn } from './rings';
/** Corner `sector` of the circle 220 + 70 x `ring` units from the hole that starts due right of it, on whole units. */
const corner = (ring: number, sector: number) => {
  const p = turn({ x: 1020 + 70 * ring, y: 450 }, sector);
  return { x: Math.round(p.x), y: Math.round(p.y) };
};
import { BERTH, CELL, centreOf, cutOff, distances, DOOR, openSquares, RUBBLE_TICKS, squareAt, stepWorks, wayPoint, waysOver, wayTo } from './paths';

beforeEach(resetSequence);

const wall = (id: string, ax: number, ay: number, bx: number, by: number, doneAt = 0): WorkState => ({ id, seat: 'bottom-1', kind: 'wall', ax, ay, bx, by, startedAt: 0, doneAt, health: 5 });
// A triangle round the hole at (800, 450), each side 190 units.
const ring = (doneAt = 0) => [wall('w1', 705, 505, 895, 505, doneAt), wall('w2', 800, 340, 705, 505, doneAt), wall('w3', 895, 505, 800, 340, doneAt)];
const quiet = (extra: Partial<GameState>): GameState => ({ ...battle(1234, ['bottom-1', 'left-1']), nextEmergence: Infinity, ...extra });

describe('cutOff', () => {
  const hqs = battle(1234, ['bottom-1', 'left-1']).hqs;
  it('is nobody on an open field or behind a single wall', () => {
    expect(cutOff([], hqs)).toEqual([]);
    expect(cutOff([wall('w1', 700, 500, 900, 500)], hqs)).toEqual([]);
  });
  it('is every headquarters when the hole is walled in', () => {
    expect(cutOff(ring(), hqs).map((h) => h.seat)).toEqual(['bottom-1', 'left-1']);
  });
  it('is nobody while one side of the ring is missing, or has a gap a zombie can pass', () => {
    expect(cutOff(ring().slice(0, 2), hqs)).toEqual([]);
    // The third side stops 60 units short of the corner: a gap wider than twice the clearance.
    expect(cutOff([...ring().slice(0, 2), wall('w3', 895, 505, 830, 392)], hqs)).toEqual([]);
  });
  it('counts a gap narrower than a zombie as closed', () => {
    // The third side stops 20 units short of the corner.
    expect(cutOff([...ring().slice(0, 2), wall('w3', 895, 505, 810, 357)], hqs)).toHaveLength(2);
  });
  it('is the one headquarters fenced in against the edge of the field, and not the other', () => {
    // The left headquarters is at (150, 450): a box round it from the edge and back.
    const box = [wall('a', 0, 330, 190, 330), wall('b', 190, 330, 290, 450), wall('c', 290, 450, 190, 570), wall('d', 190, 570, 0, 570)];
    expect(cutOff(box, hqs).map((h) => h.seat)).toEqual(['left-1']);
    expect(cutOff(box.slice(0, 3), hqs)).toEqual([]);
  });
  it('ignores a fallen headquarters', () => {
    expect(cutOff(ring(), hqs.map((h) => ({ ...h, health: 0 })))).toEqual([]);
  });
});

describe('a wall that seals the zombies off', () => {
  it('crumbles on the tick it is finished and leaves rubble; the walls before it stand', () => {
    const start = quiet({ works: [...ring().slice(0, 2), wall('w3', 895, 505, 800, 340, 50)] });
    expect(advanceTo(start, 49).works).toHaveLength(3);
    const s = advanceTo(start, 50);
    expect(s.works.map((w) => w.id)).toEqual(['w1', 'w2']);
    expect(s.rubble).toEqual([{ id: 'w3', seat: 'bottom-1', ax: 895, ay: 505, bx: 800, by: 340, at: 50 }]);
  });
  it('is the earlier-started one when two finish the ring on the same tick', () => {
    const s = advanceTo(quiet({ works: ring(30).map((w, i) => (i === 0 ? { ...w, doneAt: 0 } : w)) }), 30);
    expect(s.works.map((w) => w.id)).toEqual(['w1', 'w3']);
    expect(s.rubble.map((r) => r.id)).toEqual(['w2']);
  });
  it('stands when it seals nothing', () => {
    const s = advanceTo(quiet({ works: [wall('w1', 705, 505, 895, 505, 20)] }), 20);
    expect(s.works).toHaveLength(1);
    expect(s.rubble).toEqual([]);
  });
  it('has its rubble cleared away after 100 ticks', () => {
    const start = quiet({ tick: 0, rubble: [{ id: 'w3', seat: 'bottom-1', ax: 895, ay: 505, bx: 800, by: 340, at: 50 }] });
    expect(advanceTo(start, 50 + RUBBLE_TICKS - 1).rubble).toHaveLength(1);
    expect(advanceTo(start, 50 + RUBBLE_TICKS).rubble).toEqual([]);
  });
  it('changes nothing on a tick when no wall is finished', () => {
    const s = { ...quiet({ works: ring().slice(0, 2) }), tick: 7 };
    expect(stepWorks(s)).toBe(s);
  });
});

/** A stretch of wall on the rings, standing. */
const stretch = (ring: number, sector: number): WorkState => {
  const a = corner(ring, sector);
  const b = corner(ring, sector + 1);
  return wall(`r${ring}-${sector}`, a.x, a.y, b.x, b.y);
};
const round = (ring: number, open: number[] = []) => Array.from({ length: 24 }, (_, j) => j).filter((j) => !open.includes(j)).map((j) => stretch(ring, j));

describe('openSquares', () => {
  const across = wall('w1', 600, 300, 600, 500);
  it('cuts the field into squares of 5 units; one can be walked if its centre is on the field and a berth of 24 from every wall', () => {
    expect([CELL, BERTH]).toEqual([5, 24]);
    expect(centreOf(squareAt({ x: 601, y: 399 }))).toEqual({ x: 602.5, y: 397.5 });
    const open = openSquares([across]);
    expect(open[squareAt({ x: 577.5, y: 400 })]).toBe(0);
    expect(open[squareAt({ x: 572.5, y: 400 })]).toBe(1);
    expect(open[squareAt({ x: 627.5, y: 400 })]).toBe(1);
    // Round its end as well: 24 units from the end itself.
    expect(open[squareAt({ x: 602.5, y: 522.5 })]).toBe(0);
    expect(open[squareAt({ x: 602.5, y: 527.5 })]).toBe(1);
  });
  it('leaves the squares at the very edge of the field out', () => {
    const open = openSquares([]);
    expect(open[squareAt({ x: 7.5, y: 400 })]).toBe(0);
    expect(open[squareAt({ x: 12.5, y: 400 })]).toBe(1);
    expect(open[squareAt({ x: 800, y: 892.5 })]).toBe(0);
  });
  it('opens the squares within reach of a crossing of that wall, and of no other', () => {
    const open = openSquares([across, wall('w2', 700, 300, 700, 500)], [{ wall: 'w1', x: 600, y: 400 }], 30);
    expect(open[squareAt({ x: 602.5, y: 402.5 })]).toBe(1);
    expect(open[squareAt({ x: 602.5, y: 427.5 })]).toBe(1);
    expect(open[squareAt({ x: 602.5, y: 432.5 })]).toBe(0);
    expect(open[squareAt({ x: 702.5, y: 402.5 })]).toBe(0);
  });
});

describe('distances', () => {
  it('are measured by the squares, 5 for one beside and 7 for one cornerwise; none where no way leads', () => {
    const open = openSquares(round(0));
    const from = squareAt({ x: 802.5, y: 452.5 });
    const dist = distances(open, [from]);
    expect(dist[from]).toBe(0);
    expect(dist[squareAt({ x: 852.5, y: 452.5 })]).toBe(50);
    expect(dist[squareAt({ x: 852.5, y: 502.5 })]).toBe(70);
    expect(dist[squareAt({ x: 852.5, y: 462.5 })]).toBe(54);
    // Outside the closed ring, and in the wall itself.
    expect(dist[squareAt({ x: 1100, y: 450 })]).toBe(Infinity);
    expect(dist[squareAt({ x: 1017.5, y: 480 })]).toBe(Infinity);
  });
  it('go round a wall', () => {
    const open = openSquares([wall('w1', 600, 300, 600, 500)]);
    const dist = distances(open, [squareAt({ x: 552.5, y: 402.5 })]);
    // Straight across would be 100; round the nearer end it is well over 200.
    expect(dist[squareAt({ x: 652.5, y: 402.5 })]).toBeGreaterThan(250);
    expect(dist[squareAt({ x: 652.5, y: 402.5 })]).toBeLessThan(320);
  });
});

describe('the rings and the sealed-works rule', () => {
  const hqs = battle(1234, ['bottom-1', 'top-1', 'left-1', 'right-1']).hqs;
  it('a closed ring cuts every headquarters off', () => {
    expect(cutOff(round(0), hqs)).toHaveLength(4);
  });
  it('a ring with one stretch open cuts nobody off, whichever stretch it is', () => {
    for (let gap = 0; gap < 24; gap++) expect(cutOff(round(0, [gap]), hqs)).toEqual([]);
  });
  it('two rings with a stretch open in each leave the way between them', () => {
    expect(cutOff([...round(0, [3]), ...round(1, [15])], hqs)).toEqual([]);
  });
  it('the stretch that closes a ring crumbles as it is finished', () => {
    const last = { ...stretch(0, 5), id: 'w9', doneAt: 10 };
    const s = advanceTo(quiet({ works: [...round(0, [5]), last] }), 10);
    expect(s.works).toHaveLength(23);
    expect(s.rubble.map((r) => r.id)).toEqual(['w9']);
  });
});

describe('ways', () => {
  const hq = { x: 223, y: 750 };
  it('are worked out once for the same walls and crossings, and again when they change', () => {
    const walls = [wall('w1', 163, 650, 263, 650)];
    const ways = waysOver(walls);
    expect(waysOver([{ ...walls[0] }])).toBe(ways);
    expect(wayTo(ways, hq)).toBe(wayTo(ways, hq));
    expect(waysOver(walls, [{ wall: 'w1', x: 200, y: 650 }], 30)).not.toBe(ways);
    expect(waysOver([wall('w1', 163, 650, 264, 650)])).not.toBe(ways);
  });
  it('wayPoint is a point down the way that can be walked straight to: round the end of a wall, not through it', () => {
    const ways = waysOver([wall('w1', 163, 650, 263, 650)]);
    const dist = wayTo(ways, hq);
    const from = { x: 223, y: 600 };
    const aim = wayPoint(ways, dist, from)!;
    // Nearer the headquarters by the way, on this side of the wall still, and towards its nearer end.
    expect(dist[squareAt(aim)]).toBeLessThan(dist[squareAt(from)]);
    expect(aim.y).toBeLessThan(650 - 19);
    expect(aim.x).toBeGreaterThan(223);
    // From beside the end the aim is past the wall.
    expect(wayPoint(ways, dist, { x: 290, y: 640 })!.y).toBeGreaterThan(650);
  });
  it('wayPoint is nothing at the door of the headquarters, and nothing where no way leads', () => {
    const ways = waysOver([wall('w1', 163, 650, 263, 650)]);
    expect(DOOR).toBe(62);
    expect(wayPoint(ways, wayTo(ways, hq), { x: 223, y: 700 })).toBeNull();
    const shut = waysOver(round(0));
    expect(wayPoint(shut, wayTo(shut, hq), { x: 800, y: 450 })).toBeNull();
  });
  it('wayPoint leads one standing against a wall first to the nearest square that can be walked', () => {
    const ways = waysOver([wall('w1', 163, 650, 263, 650)]);
    const aim = wayPoint(ways, wayTo(ways, hq), { x: 223, y: 631 })!;
    expect(ways.open[squareAt({ x: 223, y: 631 })]).toBe(0);
    expect(ways.open[squareAt(aim)]).toBe(1);
    expect(Math.hypot(aim.x - 223, aim.y - 631)).toBeLessThan(20);
  });
});
