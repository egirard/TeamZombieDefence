import { describe, expect, it } from 'vitest';
import { railAlong } from '$features/hq/placement';
import { seatsFor } from '$lib/tabletop/seats';
import { homeOf, panelAt, panelShifts, railOf, type Placed, type Rect, type Screen } from './placement';

// A 1920 by 1080 screen: rails 486 long and 115 deep, a panel reaching 400 in from the edge, a headquarters box 144 wide reaching 246 in.
const screen: Screen = { w: 1920, h: 1080, rail: 486, depth: 115, reach: 400, home: { half: 72, reach: 246 }, gap: 12 };
const placed = (layout: Parameters<typeof seatsFor>[0]): Placed[] => seatsFor(layout).map((seat) => ({ id: seat.id, edge: seat.edge, along: railAlong(seat) }));
const four = placed({ bottom: 1, top: 1, left: 1, right: 1 });
const six = placed({ bottom: 2, top: 2, left: 1, right: 1 });
const only = (all: Placed[], ...ids: string[]) => all.filter((s) => ids.includes(s.id));
const meets = (a: Rect, b: Rect) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

describe('where a seat\'s things lie', () => {
  const bottom = four.find((s) => s.id === 'bottom-1')!;
  const left = four.find((s) => s.id === 'left-1')!;
  it('its rail along its edge, its headquarters box in front of it, and its panel beyond the rail', () => {
    expect(railOf(left, screen)).toEqual({ x0: 0, x1: 115, y0: 297, y1: 783 });
    expect(homeOf(left, screen)).toEqual({ x0: 0, x1: 246, y0: 468, y1: 612 });
    expect(panelAt(left, screen, 0)).toEqual({ x0: 115, x1: 400, y0: 297, y1: 783 });
    expect(panelAt(left, screen, -100)).toEqual({ x0: 115, x1: 400, y0: 197, y1: 683 });
    const rail = railOf(bottom, screen);
    expect([Math.round(rail.x0), Math.round(rail.x1), rail.y0, rail.y1]).toEqual([25, 511, 965, 1080]);
  });
});

describe('panelShifts', () => {
  it('leaves a panel in front of its rail when the seat plays alone', () => {
    for (const s of four) expect(panelShifts([s], screen)).toEqual({ [s.id]: 0 });
  });

  it('leaves them there when the seats taken are far apart: bottom and top, or bottom and right', () => {
    expect(panelShifts(only(four, 'bottom-1', 'top-1'), screen)).toEqual({ 'bottom-1': 0, 'top-1': 0 });
    expect(panelShifts(only(four, 'bottom-1', 'right-1'), screen)).toEqual({ 'bottom-1': 0, 'right-1': 0 });
  });

  it('moves the bottom and left seats\' panels apart, where unmoved they would lie on each other at the corner they share', () => {
    expect(meets(panelAt(four[0], screen, 0), panelAt(only(four, 'left-1')[0], screen, 0))).toBe(true);
    // The bottom panel moves right, off the end of the left seat's rail; the left panel moves up, off the bottom panel.
    expect(panelShifts(only(four, 'bottom-1', 'left-1'), screen)).toEqual({ 'bottom-1': 102, 'left-1': -115 });
  });

  it('does the same at the opposite corner, the other way round', () => {
    expect(panelShifts(only(four, 'top-1', 'right-1'), screen)).toEqual({ 'top-1': -102, 'right-1': 115 });
    expect(panelShifts(four, screen)).toEqual({ 'bottom-1': 102, 'left-1': -115, 'top-1': -102, 'right-1': 115 });
  });

  it('puts every panel clear of every other seat\'s rail, headquarters and panel, on the screen and in front of its own rail, at a table of four and of six', () => {
    for (const all of [four, six]) {
      const shifts = panelShifts(all, screen);
      for (const s of all) {
        const panel = panelAt(s, screen, shifts[s.id]);
        for (const other of all) {
          if (other.id === s.id) continue;
          expect(meets(panel, railOf(other, screen)), `${s.id} over the rail of ${other.id}`).toBe(false);
          expect(meets(panel, homeOf(other, screen)), `${s.id} over the headquarters of ${other.id}`).toBe(false);
          expect(meets(panel, panelAt(other, screen, shifts[other.id])), `${s.id} over the panel of ${other.id}`).toBe(false);
        }
        expect(panel.x0).toBeGreaterThanOrEqual(0);
        expect(panel.y0).toBeGreaterThanOrEqual(0);
        expect(panel.x1).toBeLessThanOrEqual(1920);
        expect(panel.y1).toBeLessThanOrEqual(1080);
        // Still in front of part of its own rail.
        expect(Math.abs(shifts[s.id]), `${s.id} in front of its own rail`).toBeLessThan(screen.rail);
      }
    }
  });

  it('keeps a panel over its own headquarters at a table of four', () => {
    const shifts = panelShifts(four, screen);
    for (const s of four) {
      const panel = panelAt(s, screen, shifts[s.id]);
      const home = homeOf(s, screen);
      const [low, high, mid] = s.edge === 'bottom' || s.edge === 'top' ? [panel.x0, panel.x1, (home.x0 + home.x1) / 2] : [panel.y0, panel.y1, (home.y0 + home.y1) / 2];
      expect(low).toBeLessThanOrEqual(mid);
      expect(high).toBeGreaterThanOrEqual(mid);
    }
  });

  it('at a table of six, where both corners beside a short edge are taken, leaves the short-edge panels and moves the four in the corners along their edges', () => {
    expect(panelShifts(six, screen)).toEqual({ 'left-1': 0, 'right-1': 0, 'bottom-1': 387, 'top-2': 387, 'bottom-2': -387, 'top-1': -387 });
  });

  it('leaves a panel where it was when no move would clear it', () => {
    const tight: Screen = { ...screen, w: 700, h: 700 };
    expect(panelShifts(only(four, 'bottom-1', 'left-1'), tight)['bottom-1']).toBe(0);
  });
});
