import { beforeEach, describe, expect, it } from 'vitest';
import { advanceTo } from '$lib/game/sim';
import { reduce } from '$lib/game/reduce';
import type { GameState, WorkState, ZombieState } from '$lib/game/state';
import { battle, created, resetSequence } from '$lib/game/test-fixtures';
import { pitAt, pits, segmentDistance } from '$features/works/rules';

beforeEach(resetSequence);

const zombie = (id: string, x: number, y: number, extra: Partial<ZombieState> = {}): ZombieState => ({
  id, kind: 'shambler', x, y, dx: 1, dy: 0, legEnds: 9999, mood: 'wander', health: 2, born: 99999, strikesAt: 0, heldUntil: 0, ...extra
});
const ditch = (id: string, ax: number, ay: number, bx: number, by: number, extra: Partial<WorkState> = {}): WorkState => ({
  id, seat: 'bottom-1', kind: 'ditch', ax, ay, bx, by, startedAt: 0, doneAt: 0, health: 3, ...extra
});
/** A battle with the hole silenced and only the given zombies and works on the field. */
const field = (zombies: ZombieState[], works: WorkState[], extra: Partial<GameState> = {}): GameState => ({
  ...battle(), nextEmergence: Infinity, generals: [], hqs: [], zombies, works, ...extra
});
const p = (x: number, y: number) => ({ x, y });

describe('segmentDistance', () => {
  it('is 0 where two segments cross, and otherwise the least distance from an end of one to the other', () => {
    expect(segmentDistance(p(0, 0), p(10, 0), p(5, -5), p(5, 5))).toBe(0);
    expect(segmentDistance(p(0, 0), p(10, 0), p(10, 0), p(20, 5))).toBe(0);
    expect(segmentDistance(p(0, 0), p(10, 0), p(13, 4), p(30, 4))).toBe(5);
    expect(segmentDistance(p(0, 0), p(10, 0), p(0, 7), p(10, 7))).toBe(7);
  });
});

describe('pits', () => {
  const a = ditch('w1', 300, 300, 400, 300);
  const b = ditch('w2', 400, 300, 480, 340);
  const c = ditch('w3', 480, 340, 480, 440);
  const apart = ditch('w4', 300, 370, 400, 370);

  it('are the ditches: each dug part is in a pit, and a wall is none', () => {
    const wall: WorkState = { ...ditch('w9', 0, 0, 50, 0), kind: 'wall' };
    expect(pits([a, wall], 0).map((d) => d.work.id)).toEqual(['w1']);
  });
  it('join where they touch: stretches dug corner to corner are one pit all the way along', () => {
    expect(pits([a, b, c], 0).map((d) => d.pit)).toEqual([0, 0, 0]);
    // The first and the last touch only through the one between them.
    expect(pits([a, c], 0).map((d) => d.pit)).toEqual([0, 1]);
    expect(pits([a, c, b], 0).map((d) => d.pit)).toEqual([0, 0, 0]);
  });
  it('stay apart when their lines are more than 14 units from each other, as two circles 70 units apart are', () => {
    expect(pits([a, apart], 0).map((d) => d.pit)).toEqual([0, 1]);
    expect(pits([a, ditch('w5', 300, 314, 400, 314)], 0).map((d) => d.pit)).toEqual([0, 0]);
    expect(pits([a, ditch('w5', 300, 315, 400, 315)], 0).map((d) => d.pit)).toEqual([0, 1]);
  });
  it('join where one crosses another', () => {
    expect(pits([a, ditch('w6', 350, 200, 350, 400)], 0).map((d) => d.pit)).toEqual([0, 0]);
  });
  it('reach as far as a stretch is dug: one being dug joins the next only when it gets there', () => {
    const digging = ditch('w7', 500, 300, 400, 300, { startedAt: 0, doneAt: 50 });
    expect(pits([a, digging], 0).map((d) => d.work.id)).toEqual(['w1']);
    expect(pits([a, digging], 42).map((d) => d.pit)).toEqual([0, 1]);
    expect(pits([a, digging], 43).map((d) => d.pit)).toEqual([0, 0]);
  });
  it('hold a zombie within 14 units of a dug line', () => {
    const dug = pits([a, apart], 0);
    expect(pitAt(p(350, 314), dug)?.work.id).toBe('w1');
    expect(pitAt(p(350, 315), dug)).toBeNull();
    expect(pitAt(p(350, 360), dug)?.pit).toBe(1);
    expect(pitAt(p(350, 360), dug, 0)).toBeNull();
  });
});

describe('a zombie in a pit', () => {
  const long = ditch('w1', 300, 300, 500, 300);

  it('is caught on the tick it finds itself in one, and stays in it', () => {
    let s = advanceTo(field([zombie('a', 284, 300)], [long]), 1);
    expect(s.zombies[0]).toMatchObject({ mood: 'wander', x: 285.2 });
    expect(s.zombies[0].fell).toBeUndefined();
    s = advanceTo(s, 3);
    expect(s.zombies[0]).toMatchObject({ mood: 'trapped', fell: 3 });
    for (let t = 4; t <= 900; t += 7) {
      s = advanceTo(s, t);
      expect(pitAt(s.zombies[0], pits(s.works, s.tick))).not.toBeNull();
      expect(s.zombies[0].mood).toBe('trapped');
    }
  });
  it('wanders the length of the pit, one way or the other along it, at the pace of a zombie in a ditch', () => {
    let s = advanceTo(field([zombie('a', 400, 300)], [long]), 1);
    const first = s.zombies[0];
    expect(Math.abs(first.dx)).toBe(1);
    expect(first.dy).toBeCloseTo(0, 12);
    expect(Math.abs(first.x - 400)).toBeCloseTo(0.48, 9);
    expect(first.legEnds).toBeGreaterThanOrEqual(41);
    expect(first.legEnds).toBeLessThanOrEqual(121);
    const xs: number[] = [];
    for (let t = 2; t <= 3000; t++) {
      s = advanceTo(s, t);
      xs.push(s.zombies[0].x);
    }
    expect(Math.min(...xs)).toBeLessThan(330);
    expect(Math.max(...xs)).toBeGreaterThan(470);
    expect(Math.min(...xs)).toBeGreaterThanOrEqual(286);
    expect(Math.max(...xs)).toBeLessThanOrEqual(514);
  });
  it('wanders round the corner into a stretch that joins it, and not into a ditch that does not', () => {
    const bend = ditch('w2', 500, 300, 500, 450);
    const other = ditch('w3', 300, 370, 470, 370);
    let s = field([zombie('a', 480, 300)], [long, bend, other]);
    let turned = false;
    for (let t = 1; t <= 4000; t++) {
      s = advanceTo(s, t);
      const z = s.zombies[0];
      if (z.y > 330) turned = true;
      // Never in the pit that lies apart: the bend is 14 units either side of x = 500, and that one ends 30 units short of it.
      expect(z.x < 485.9 && z.y > 314.1).toBe(false);
    }
    expect(turned).toBe(true);
  });
  it('does nothing else: it does not go for a headquarters it notices, nor run from a fighter', () => {
    const s0 = battle();
    const by = ditch('w1', 150, 650, 300, 650);
    const guard = { id: 'd1', seat: 'bottom-1' as const, kind: 'archer' as const, px: 223, py: 610, x: 223, y: 610, strikesAt: 99999, quarry: 'nobody', health: 2, supply: 20 };
    const s = advanceTo(field([zombie('a', 223, 650)], [by], { hqs: s0.hqs, defenders: [guard] }), 30);
    expect(s.zombies[0].mood).toBe('trapped');
    expect(s.zombies[0].y).toBe(650);
    expect(s.hqs[0].health).toBe(20);
  });
  it('is free again when the ditch is filled in under it', () => {
    let s = advanceTo(field([zombie('a', 400, 300)], [long]), 5);
    expect(s.zombies[0].fell).toBe(1);
    s = advanceTo({ ...s, works: [] }, 6);
    expect(s.zombies[0].mood).toBe('wander');
    expect(s.zombies[0].fell).toBeUndefined();
  });
  it('is not caught if it is a digger: it stands in the ditch to fill it', () => {
    const s = advanceTo(field([zombie('a', 400, 300, { kind: 'digger' })], [long]), 21);
    expect(s.zombies[0]).toMatchObject({ mood: 'attack' });
    expect(s.zombies[0].fell).toBeUndefined();
    expect(s.works[0].health).toBe(2);
  });
});

describe('getting out of a pit', () => {
  const long = ditch('w1', 300, 300, 500, 300);
  const still = { dx: 0, dy: 0, mood: 'trapped' as const, legEnds: 99999 };

  it('takes another zombie to stand on: one that fell into the same pit before it, within reach of its body and the other\'s', () => {
    // 24 units is two shamblers' bodies.
    const s = advanceTo(field([zombie('a', 400, 300, { ...still, fell: 1 }), zombie('b', 424, 300, { ...still, fell: 5 })], [long], { tick: 10 }), 11);
    expect(s.zombies[0]).toMatchObject({ mood: 'trapped', fell: 1 });
    expect(s.zombies[0].climbed).toBeUndefined();
    expect(s.zombies[1]).toMatchObject({ climbed: true, fell: 5 });
    expect(s.zombies[1].mood).not.toBe('trapped');
  });
  it('does not happen out of reach', () => {
    const s = advanceTo(field([zombie('a', 400, 300, { ...still, fell: 1 }), zombie('b', 425, 300, { ...still, fell: 5 })], [long], { tick: 10 }), 11);
    expect(s.zombies.map((z) => z.climbed)).toEqual([undefined, undefined]);
  });
  it('leaves the one stood on in the pit: of two that fell on the same tick, the one that came out of the hole first', () => {
    const s = advanceTo(field([zombie('a', 400, 300), zombie('b', 420, 300)], [long]), 2);
    expect(s.zombies[0]).toMatchObject({ mood: 'trapped', fell: 1 });
    expect(s.zombies[1]).toMatchObject({ climbed: true, fell: 1 });
  });
  it('lets the climber walk out as it pleases, still at a ditch\'s pace, and it is on open ground again once it is out', () => {
    let s = field([zombie('a', 400, 300, { ...still, fell: 1 }), zombie('b', 410, 300, { ...still, fell: 5 })], [long], { tick: 10 });
    s = advanceTo(s, 12);
    expect(s.zombies[1]).toMatchObject({ climbed: true, mood: 'wander' });
    const before = s.zombies[1];
    s = advanceTo(s, 13);
    expect(Math.hypot(s.zombies[1].x - before.x, s.zombies[1].y - before.y)).toBeCloseTo(0.48, 9);
    // It wanders where it will, and sooner or later that is out of the pit: there it is a zombie on open ground.
    let out = false;
    for (let t = 14; t <= 600 && !out; t++) {
      s = advanceTo(s, t);
      const z = s.zombies[1];
      if (Math.abs(z.y - 300) > 14.5 || z.x < 285.5 || z.x > 514.5) {
        out = true;
        expect(advanceTo(s, t + 1).zombies[1].fell).toBeUndefined();
        expect(advanceTo(s, t + 1).zombies[1].climbed).toBeUndefined();
      }
    }
    expect(out).toBe(true);
    expect(s.zombies[0].mood).toBe('trapped');
  });
  it('is not helped by a zombie in another pit, however near, nor by one that is climbing out itself', () => {
    const apart = ditch('w2', 300, 329, 500, 329);
    const two = advanceTo(field([zombie('a', 400, 314, { ...still, fell: 1 }), zombie('b', 400, 315, { ...still, fell: 5 })], [long, apart], { tick: 10 }), 11);
    expect(two.zombies.map((z) => z.climbed)).toEqual([undefined, undefined]);
    const leaving = advanceTo(field([zombie('a', 400, 300, { ...still, fell: 1, climbed: true }), zombie('b', 410, 300, { ...still, fell: 5 })], [long], { tick: 10 }), 11);
    expect(leaving.zombies[1].climbed).toBeUndefined();
  });
  it('works along a joined pit: a zombie in one stretch stands on one in the next', () => {
    const bend = ditch('w2', 500, 300, 500, 450);
    const s = advanceTo(field([zombie('a', 495, 300, { ...still, fell: 1 }), zombie('b', 500, 318, { ...still, fell: 5 })], [long, bend], { tick: 10 }), 11);
    expect(s.zombies[1].climbed).toBe(true);
  });
});

describe('a battle with shallow ditches', () => {
  it('is asked for when the game is created, and for nothing else', () => {
    expect(battle().shallow).toBe(false);
    expect(battle(1234, ['bottom-1'], { pits: 'off' }).shallow).toBe(true);
    expect(reduce([created('ABCDE', undefined, { pits: 'on' })]).diagnostics).toHaveLength(1);
  });
  it('has ditches that slow zombies and catch none', () => {
    const s = advanceTo(field([zombie('a', 400, 300, { dx: 0, dy: 1 })], [ditch('w1', 300, 300, 500, 300)], { shallow: true }), 60);
    expect(s.zombies[0].mood).toBe('wander');
    expect(s.zombies[0].fell).toBeUndefined();
    expect(s.zombies[0].y).toBeGreaterThan(314);
  });
});
