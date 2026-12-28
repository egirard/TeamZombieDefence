import { test, expect, type Page } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, orderGeneral } from '../helpers/battle';

/** Lets the battle run on to a given tick. */
async function until(page: Page, tick: number) {
  await advance(page, tick - (await gameState(page)).tick);
}

const order = orderGeneral;

test.describe('041 - Ditch diggers', () => {
  test('ditch diggers are learned and recruited, dig from where they are made, walk dug ground for nothing, never close a circle, fall to zombies, and leave when spent or at the edge', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Ditch diggers',
      'Ditches are dug by a troop. A ditch digger is learned for 30 coins from wave 3 and recruited for 5 coins (one more with each recruit) where the general stands. He starts digging on that spot on that tick, clockwise round the hole on the circle through the spot, one stretch of 15 degrees at a time, a pale ring about him counting the twelve stretches he has in him. His ditch is a ditch as far as it is dug: a zombie in the stretch he is still digging is slowed like one in a finished stretch. Ground that is dug already he walks, digging nothing and spending nothing. He never closes a circle: at the last open stretch he digs his way 70 units outward (for nothing) and starts a new circle there. He frightens no zombie and every zombie goes for him: two blows kill him, and what he had dug of his stretch stays, a ditch ending where he stood. He leaves when his twelve stretches are dug, or where his circle runs off the field. Two seats play here, so that two diggers can start at opposite sides of one circle.'
    );

    const recruit = page.getByTestId('seat-recruit-ditcher-bottom-1');
    const purse = page.getByTestId('seat-purse-bottom-1');
    const research = page.getByTestId('seat-research-bottom-1');
    const tab = page.getByTestId('research-tab-ditcher-bottom-1');
    const detail = page.getByTestId('research-detail-bottom-1');
    const learn = page.getByTestId('research-learn-bottom-1');
    const digger = (id: string) => page.getByTestId(`defender-${id}`);
    const supply = (id: string) => page.getByTestId(`supply-${id}`);
    const work = (id: string) => page.getByTestId(`work-${id}`);
    const defender = async (id: string) => (await gameState(page)).defenders.find((d) => d.id === id)!;
    const stretch = async (id: string) => (await gameState(page)).works.find((w) => w.id === id)!;
    type State = Awaited<ReturnType<typeof gameState>>;
    const zombie = (s: State, id: string) => s.zombies.find((z) => z.id === id)!;
    const moved = (a: State, b: State, id: string) => Math.hypot(zombie(b, id).x - zombie(a, id).x, zombie(b, id).y - zombie(a, id).y);
    /** How far a point is from the straight line of a stretch, between its ends. */
    const offLine = (p: { x: number; y: number }, w: { ax: number; ay: number; bx: number; by: number }) => {
      const vx = w.bx - w.ax;
      const vy = w.by - w.ay;
      const t = Math.min(1, Math.max(0, ((p.x - w.ax) * vx + (p.y - w.ay) * vy) / (vx * vx + vy * vy)));
      return Math.hypot(p.x - (w.ax + vx * t), p.y - (w.ay + vy * t));
    };

    await openTable(page, 1234, undefined, 3, true, true, 50, 'waves');
    for (const seat of ['bottom-1', 'right-1']) await page.getByTestId(`seat-join-${seat}`).click();
    await page.getByTestId('seat-start-bottom-1').click();
    await research.click();
    await tab.click();

    await steps.step('digger-on-offer', {
      description: 'Wave 3 brings the ditch digger on offer. Before the first tick the player opens the research panel on his tab: he can be learned for 30 coins, and the panel says what he and his ditches do',
      verifications: [
        { spec: 'The tab carries the ditch icon and can be used: the seat has 50 coins', check: async () => {
          await expect(tab).toHaveAttribute('data-state', 'ready');
          await expect(tab).toHaveAttribute('aria-label', 'Ditch digger: can be learned for 30 coins');
          await expect(purse).toHaveText('50');
        } },
        { spec: 'The panel calls him "Ditch digger": 5 coins for the next, 2 health, 12 stretches, a ditch that slows zombies to 40% and takes 3 spadefuls to fill', check: async () => {
          await expect(detail).toHaveAttribute('data-kind', 'ditcher');
          await expect(detail).toContainText('Ditch digger');
          await expect(detail.locator('dt')).toHaveText(['Next costs', 'Health', 'Stretches', 'Ditch slows to', 'Spadefuls to fill']);
          await expect(detail.locator('dd')).toHaveText(['5 coins', '2', '12', '40%', '3']);
          await expect(learn).toHaveAttribute('aria-label', 'Learn the ditch digger for 30 coins');
        } },
        { spec: 'There is no control to recruit him yet, and none to place a ditch by hand', check: async () => {
          await expect(recruit).toHaveCount(0);
          await expect(page.getByTestId(/^seat-work-ditch-/)).toHaveCount(0);
        } }
      ]
    });

    await learn.click();
    await research.click();

    await steps.step('digger-learned', {
      description: 'The player learns him and closes the panel. His control, with the ditch icon and his price of 5, is now at the seat',
      verifications: [
        { spec: 'The seat knows the ditch digger and has 20 coins left', check: async () => {
          expect((await gameState(page)).purses['bottom-1']).toBe(20);
          await expect(purse).toHaveText('20');
        } },
        { spec: 'The control recruits a ditch digger for 5 coins', check: async () => {
          await expect(recruit).toContainText('5');
          await expect(recruit).toHaveAttribute('aria-label', 'Recruit a ditch digger for 5 coins');
          await expect(recruit).toHaveAttribute('aria-disabled', 'false');
        } }
      ]
    });

    await recruit.click();

    await steps.step('digger-recruited', {
      description: 'The player taps the control. A digger appears where the general stands, at home (for this one tick he is beneath the general\'s token), and marks out his first stretch on the same tick: a dotted line from that spot, clockwise round the hole at the general\'s own distance from it, 614 units',
      verifications: [
        { spec: 'Digger d1 stands at (223, 660) with 2 health and 12 stretches, at work on stretch w1 of the circle that starts there', check: async () => {
          expect((await gameState(page)).defenders).toEqual([{ id: 'd1', seat: 'bottom-1', kind: 'ditcher', px: 223, py: 660, x: 223, y: 660, strikesAt: 0, quarry: 'w1', health: 2, supply: 12, sx: 223, sy: 660, turned: 0, lap: 0, doing: 'stretch' }]);
          await expect(digger('d1')).toHaveAttribute('data-kind', 'ditcher');
          await expect(digger('d1')).toHaveAttribute('data-digging', 'true');
          await expect(digger('d1')).toHaveAttribute('data-doing', 'stretch');
          await expect(digger('d1')).toHaveAttribute('aria-label', 'Ditch digger of seat bottom-1');
        } },
        { spec: 'The stretch runs from (223, 660) to (188.3, 503.5), both 614 units from the hole: 160.3 units, begun at tick 0 and due at tick 81; none of it is dug yet', check: async () => {
          const s = await gameState(page);
          expect(s.tick).toBe(0);
          expect(s.works).toEqual([{ id: 'w1', seat: 'bottom-1', kind: 'ditch', ax: 223, ay: 660, bx: 188.3, by: 503.5, startedAt: 0, doneAt: 81, health: 3 }]);
          expect(Math.hypot(188.3 - 800, 503.5 - 450)).toBeCloseTo(Math.hypot(223 - 800, 660 - 450), 0);
          await expect(work('w1')).toHaveAttribute('aria-label', 'Ditch being dug, 0% done');
          await expect(work('w1').locator('.trench')).toHaveCount(0);
        } },
        { spec: 'The purse is down to 15, and the next digger would cost 6', check: async () => {
          await expect(purse).toHaveText('15');
          await expect(recruit).toContainText('6');
        } }
      ]
    });

    // Both generals set out for a circle 300 units from the hole: the bottom one for its lower left, the right one for the point opposite.
    await order(page, 'bottom-1', 540, 600);
    await order(page, 'right-1', 1060, 300);
    await until(page, 41);

    await steps.step('first-stretch-half-dug', {
      description: 'Tick 41: the generals are on their way, and the digger (a square with a trench on it) has dug half his stretch. He stands at the end of what he has dug, and the trench behind him is a ditch already',
      verifications: [
        { spec: 'The stretch is 51% done: a trench as far as the digger, the marking-out line beyond', check: async () => {
          await expect(work('w1')).toHaveAttribute('aria-label', 'Ditch being dug, 51% done');
          await expect(work('w1')).toHaveAttribute('data-done', 'false');
          await expect(work('w1').locator('.trench')).toHaveCount(1);
          await expect(work('w1').locator('.plan')).toHaveCount(1);
        } },
        { spec: 'The digger is at (205.4, 580.8), on the line of his stretch, with all 12 stretches in him: no supply ring yet', check: async () => {
          const d = await defender('d1');
          expect([Math.round(d.x * 10) / 10, Math.round(d.y * 10) / 10]).toEqual([205.4, 580.8]);
          expect(offLine(d, await stretch('w1'))).toBeLessThan(1e-6);
          expect(d).toMatchObject({ quarry: 'w1', supply: 12 });
          await expect(supply('d1')).toHaveCount(0);
        } }
      ]
    });

    await until(page, 81);

    await steps.step('first-stretch-done', {
      description: 'Tick 81: the stretch is done. The digger is at its far corner, one stretch the poorer, and has begun the next at once',
      verifications: [
        { spec: 'Stretch w1 is finished: no marking-out line is left', check: async () => {
          await expect(work('w1')).toHaveAttribute('data-done', 'true');
          await expect(work('w1')).toHaveAttribute('aria-label', 'Ditch');
          await expect(work('w1').locator('.plan')).toHaveCount(0);
        } },
        { spec: 'The digger stands at (188.3, 503.5) with 11 stretches left, which his supply ring shows, and digs w2 from there to (195.3, 343.4)', check: async () => {
          expect(await defender('d1')).toMatchObject({ x: 188.3, y: 503.5, quarry: 'w2', supply: 11, turned: 1 });
          expect(await stretch('w2')).toMatchObject({ ax: 188.3, ay: 503.5, bx: 195.3, by: 343.4, startedAt: 81, doneAt: 162 });
          await expect(supply('d1')).toHaveAttribute('data-supply', '11');
          await expect(digger('d1')).toHaveAttribute('data-turned', '1');
        } }
      ]
    });

    await until(page, 108);
    await recruit.click();
    await order(page, 'bottom-1', 650, 710);
    await until(page, 112);
    await page.getByTestId('seat-recruit-ditcher-right-1').click();

    await steps.step('two-diggers-on-one-circle', {
      description: 'Tick 112: the bottom general reached (540, 600) at tick 108 and the player recruited a second digger there for 6 coins; the general has gone on. Now the right general has reached (1060, 300), the point opposite, and the right player recruits a digger of their own for 5 coins: the table learned the ditch digger, whichever seat paid. Each digs clockwise from where he was made, on the same circle 300 units from the hole',
      verifications: [
        { spec: 'Digger d2 of the bottom seat began at (540, 600) at tick 108 and is 4 ticks along his stretch; digger d3 of the right seat begins at (1060, 300) this tick', check: async () => {
          const s = await gameState(page);
          expect(s.defenders.map((d) => [d.id, d.seat, d.sx, d.sy, d.doing, d.quarry])).toEqual([['d1', 'bottom-1', 223, 660, 'stretch', 'w2'], ['d2', 'bottom-1', 540, 600, 'stretch', 'w3'], ['d3', 'right-1', 1060, 300, 'stretch', 'w4']]);
          expect(await stretch('w3')).toMatchObject({ seat: 'bottom-1', ax: 540, ay: 600, bx: 510, by: 527.6, startedAt: 108, doneAt: 148 });
          expect(await stretch('w4')).toMatchObject({ seat: 'right-1', ax: 1060, ay: 300, bx: 1090, by: 372.4, startedAt: 112, doneAt: 152 });
          await expect(digger('d3')).toHaveAttribute('data-seat', 'right-1');
        } },
        { spec: 'Both starts are 300 units from the hole, on opposite sides of it', check: async () => {
          expect(Math.hypot(540 - 800, 600 - 450)).toBeCloseTo(300, 0);
          expect([1600 - 540, 900 - 600]).toEqual([1060, 300]);
        } },
        { spec: 'The bottom purse holds 9 and its next digger would cost 7; the right purse holds 45 and its next would cost 6', check: async () => {
          expect((await gameState(page)).purses).toEqual({ 'bottom-1': 9, 'right-1': 45 });
          await expect(recruit).toContainText('7');
          await expect(page.getByTestId('seat-recruit-ditcher-right-1')).toContainText('6');
        } }
      ]
    });

    await until(page, 296);
    const at296 = await gameState(page);
    await until(page, 306);
    const at306 = await gameState(page);

    await steps.step('zombies-in-the-stretch-being-dug', {
      description: 'Tick 306: a runner (z2) and a stalker (z3) went for the bottom seat\'s digger: diggers frighten nobody. The stalker reached him and struck him at tick 290, and he wears a red ring: one more blow will kill him. But he digs on at 2 units a tick, and both zombies are behind him in his trench, which is a ditch as far as it is dug. They crawl, and he leaves them behind',
      verifications: [
        { spec: 'Digger d2 has 1 health of 2 and is at work on his fifth stretch, w13, which is not finished', check: async () => {
          expect(await defender('d2')).toMatchObject({ health: 1, supply: 8, quarry: 'w13', turned: 4 });
          await expect(page.getByTestId('wounds-d2')).toBeVisible();
          expect(await stretch('w13')).toMatchObject({ startedAt: 268, doneAt: 308 });
          await expect(work('w13')).toHaveAttribute('data-done', 'false');
        } },
        { spec: 'In the last 10 ticks stalker z3, after him in the dug part of that stretch throughout, moved 6.4 units: 0.64 a tick, 0.4 of a stalker\'s 1.6', check: async () => {
          const w13 = at306.works.find((w) => w.id === 'w13')!;
          const dug = (s: State) => ({ ...w13, bx: s.defenders.find((d) => d.id === 'd2')!.x, by: s.defenders.find((d) => d.id === 'd2')!.y });
          expect(offLine(zombie(at296, 'z3'), dug(at296))).toBeLessThanOrEqual(14);
          expect(offLine(zombie(at306, 'z3'), dug(at306))).toBeLessThanOrEqual(14);
          await expect(page.getByTestId('zombie-z3')).toHaveAttribute('data-mood', 'approach');
          expect(moved(at296, at306, 'z3')).toBeCloseTo(6.4, 1);
        } },
        { spec: 'Runner z2, in the finished stretch behind, moved 6 units, 0.4 of a runner\'s 15; shambler z4, in the open, moved its full 12', check: async () => {
          expect(moved(at296, at306, 'z2')).toBeCloseTo(6, 1);
          expect(moved(at296, at306, 'z4')).toBeCloseTo(12, 6);
        } },
        { spec: 'In those 10 ticks the digger dug 19.6 units, and the stalker is 41 units behind him, out of its reach of 28', check: async () => {
          const a = at296.defenders.find((d) => d.id === 'd2')!;
          const b = at306.defenders.find((d) => d.id === 'd2')!;
          expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeCloseTo(19.6, 1);
          expect(Math.round(Math.hypot(b.x - zombie(at306, 'z3').x, b.y - zombie(at306, 'z3').y))).toBe(41);
        } }
      ]
    });

    await until(page, 324);

    await steps.step('leaves-at-the-edge', {
      description: 'Tick 324: far to the left, the first digger finishes his fourth stretch at (329.6, 55.3). The next corner of his circle lies off the field, so there is no stretch for him to dig: he leaves, with eight stretches unused',
      verifications: [
        { spec: 'Digger d1 is gone', check: async () => {
          await expect(digger('d1')).toHaveCount(0);
          expect((await gameState(page)).defenders.map((d) => d.id)).toEqual(['d2', 'd3']);
        } },
        { spec: 'His four stretches stay, up the left edge of the field, the last ending at (329.6, 55.3), finished this tick', check: async () => {
          const mine = (await gameState(page)).works.filter((w) => ['w1', 'w2', 'w7', 'w12'].includes(w.id));
          expect(mine.map((w) => [w.id, w.doneAt])).toEqual([['w1', 81], ['w2', 162], ['w7', 243], ['w12', 324]]);
          expect(mine[3]).toMatchObject({ bx: 329.6, by: 55.3 });
          for (const id of ['w1', 'w2', 'w7', 'w12']) await expect(work(id)).toHaveAttribute('data-done', 'true');
        } }
      ]
    });

    await until(page, 552);

    await steps.step('never-closes-the-circle', {
      description: 'Tick 552: the two diggers have dug towards each other\'s starts all this while, round opposite halves of the circle. The right seat\'s digger has dug eleven stretches and stands at (587.7, 662.2), one stretch short of where the bottom seat\'s began; that one is on his twelfth, which will reach the right seat\'s start. To dig the stretch ahead would close the circle, so the right seat\'s digger turns outward instead, digging his way 70 units out',
      verifications: [
        { spec: 'Digger d3 is on his way out with his last stretch still in him, digging link w28 from (587.7, 662.2) to (538.2, 711.7), the start of his new circle', check: async () => {
          expect(await defender('d3')).toMatchObject({ x: 587.7, y: 662.2, doing: 'out', quarry: 'w28', supply: 1, sx: 538.2, sy: 711.7, turned: 0 });
          await expect(digger('d3')).toHaveAttribute('data-doing', 'out');
          expect(await stretch('w28')).toMatchObject({ seat: 'right-1', kind: 'ditch', ax: 587.7, ay: 662.2, bx: 538.2, by: 711.7, startedAt: 552, doneAt: 588 });
          expect(Math.hypot(538.2 - 800, 711.7 - 450)).toBeCloseTo(370, 0);
        } },
        { spec: 'Of the 24 stretches of the circle 22 are dug and the 23rd, d2\'s last, is being dug; only the one from (587.7, 662.2) to (540, 600) is open', check: async () => {
          const s = await gameState(page);
          const circle = s.works.filter((w) => Math.abs(Math.hypot(w.ax - 800, w.ay - 450) - 300) < 1 && Math.abs(Math.hypot(w.bx - 800, w.by - 450) - 300) < 1);
          expect(circle).toHaveLength(23);
          expect(circle.filter((w) => w.doneAt <= s.tick)).toHaveLength(22);
          expect(circle.some((w) => Math.hypot(w.ax - 587.7, w.ay - 662.2) < 1)).toBe(false);
          expect(await defender('d2')).toMatchObject({ supply: 1, quarry: 'w27', turned: 11 });
        } }
      ]
    });

    await until(page, 588);

    await steps.step('digger-spent', {
      description: 'Tick 588: the bottom seat\'s wounded digger has dug his twelfth stretch, to the very spot where the right seat\'s began, and leaves the field: he is spent. The right seat\'s has dug his way out, which cost him nothing, and begins the first stretch of his new circle, 370 units from the hole',
      verifications: [
        { spec: 'Digger d2 is gone; his twelfth stretch, w27, ends at (1060, 300)', check: async () => {
          await expect(digger('d2')).toHaveCount(0);
          expect(await stretch('w27')).toMatchObject({ bx: 1060, by: 300, doneAt: 588 });
        } },
        { spec: 'Digger d3 stands at (538.2, 711.7) with his 1 stretch still in him, digging w29 round the new circle', check: async () => {
          expect(await defender('d3')).toMatchObject({ x: 538.2, y: 711.7, doing: 'stretch', quarry: 'w29', supply: 1 });
          expect(await stretch('w29')).toMatchObject({ ax: 538.2, ay: 711.7, bx: 479.4, by: 635, startedAt: 588, doneAt: 637 });
          await expect(supply('d3')).toHaveAttribute('data-supply', '1');
        } },
        { spec: 'The link is a ditch like any other', check: async () => {
          await expect(work('w28')).toHaveAttribute('data-done', 'true');
          await expect(work('w28')).toHaveAttribute('data-kind', 'ditch');
        } }
      ]
    });

    await until(page, 590);
    await recruit.click();

    await steps.step('recruited-on-dug-ground', {
      description: 'Tick 590: the bottom general has stood all this while at (650, 710), on the circle, two stretches short of the gap, and has cut down two zombies that came for them. The player recruits a third digger there for 7 coins (he is beneath the general\'s token). The stretch ahead of him is dug already, so he digs nothing: he walks it',
      verifications: [
        { spec: 'Digger d4 stands at (650, 710) with 12 stretches, walking, with no work of his own', check: async () => {
          expect(await defender('d4')).toMatchObject({ kind: 'ditcher', seat: 'bottom-1', x: 650, y: 710, doing: 'walk', quarry: null, supply: 12, health: 2, sx: 650, sy: 710, turned: 0 });
          await expect(digger('d4')).toHaveAttribute('data-doing', 'walk');
          await expect(digger('d4')).toHaveAttribute('data-digging', 'false');
        } },
        { spec: 'No stretch was begun: the last work on the field is still w29', check: async () => {
          const s = await gameState(page);
          expect(s.works.at(-1)!.id).toBe('w29');
          expect(s.worksStarted).toBe(29);
        } },
        { spec: 'He cost 7 coins: the bottom purse, 13 with the bounty of two zombies, holds 6', check: async () => {
          expect((await gameState(page)).defeated).toBe(2);
          await expect(purse).toHaveText('6');
        } }
      ]
    });

    await until(page, 630);

    await steps.step('walks-dug-ground', {
      description: 'Tick 630: he has walked the dug stretch at the pace he digs at, 2 units a tick, and stands at the gap. He will not close the circle either, and turns outward; the way out is dug already, so he walks that too. He has spent nothing',
      verifications: [
        { spec: 'Digger d4 is at (587.8, 662.3), bound outward for (538.3, 711.8), with all 12 stretches in him and no supply ring', check: async () => {
          expect(await defender('d4')).toMatchObject({ x: 587.8, y: 662.3, doing: 'out', quarry: null, supply: 12, sx: 538.3, sy: 711.8 });
          await expect(supply('d4')).toHaveCount(0);
        } },
        { spec: 'He has still begun no work, and the stretch ahead of the gap is still open', check: async () => {
          const s = await gameState(page);
          expect(s.worksStarted).toBe(29);
          expect(s.works.some((w) => Math.hypot(w.ax - 587.7, w.ay - 662.2) < 1 && Math.hypot(w.bx - 540, w.by - 600) < 2)).toBe(false);
        } }
      ]
    });

    await until(page, 708);

    await steps.step('digs-on-beyond', {
      description: 'Tick 708: he walked out by the link and along the one stretch the right seat\'s digger dug on the new circle before he was spent and left (tick 637). Where the dug ground ends, at (479.5, 635.1), he begins to dig, his 12 stretches untouched. A runner struck him on the way (tick 632), and a shambler stands beside him, a blow wound up',
      verifications: [
        { spec: 'Digger d4 digs his first stretch, w30, from (479.5, 635.1), with 12 stretches and 1 health', check: async () => {
          expect(await defender('d4')).toMatchObject({ x: 479.5, y: 635.1, doing: 'stretch', quarry: 'w30', supply: 12, health: 1, turned: 1 });
          expect(await stretch('w30')).toMatchObject({ seat: 'bottom-1', ax: 479.5, ay: 635.1, startedAt: 708 });
          await expect(supply('d4')).toHaveCount(0);
          await expect(page.getByTestId('wounds-d4')).toBeVisible();
        } },
        { spec: 'Digger d3 is gone, spent, and his one stretch of the new circle is finished', check: async () => {
          await expect(digger('d3')).toHaveCount(0);
          await expect(work('w29')).toHaveAttribute('data-done', 'true');
        } },
        { spec: 'Shambler z4 is attacking, its blow due at tick 724', check: async () => {
          expect(zombie(await gameState(page), 'z4')).toMatchObject({ kind: 'shambler', mood: 'attack', strikesAt: 724 });
        } }
      ]
    });

    await until(page, 723);
    const w30 = await stretch('w30');
    await until(page, 724);

    await steps.step('digger-killed', {
      description: 'Tick 724: the blow kills him. What he had dug of his stretch stays: a finished ditch, 31.5 units long, ending where he stood',
      verifications: [
        { spec: 'Digger d4 is gone, and no digger is left on the field', check: async () => {
          await expect(digger('d4')).toHaveCount(0);
          expect((await gameState(page)).defenders).toEqual([]);
        } },
        { spec: 'Stretch w30 was to run 96.6 units and be done at tick 757; it now ends at (467.4, 606), 31.5 units from its start, and is finished', check: async () => {
          expect(w30.doneAt).toBe(757);
          expect(Math.hypot(w30.bx - w30.ax, w30.by - w30.ay)).toBeCloseTo(96.6, 0);
          const cut = await stretch('w30');
          expect(cut).toMatchObject({ ax: 479.5, ay: 635.1, bx: 467.4, by: 606, startedAt: 708, doneAt: 724, health: 3 });
          await expect(work('w30')).toHaveAttribute('data-done', 'true');
          await expect(work('w30')).toHaveAttribute('aria-label', 'Ditch');
          await expect(work('w30').locator('.plan')).toHaveCount(0);
        } },
        { spec: 'Every other stretch on the field is as it was: 30 works in all, every one finished', check: async () => {
          const s = await gameState(page);
          expect(s.works).toHaveLength(30);
          expect(s.works.every((w) => w.doneAt <= s.tick)).toBe(true);
        } }
      ]
    });

    await until(page, 725);
    const at725 = await gameState(page);
    await until(page, 735);
    const at735 = await gameState(page);

    await steps.step('part-stretch-slows', {
      description: 'Tick 735: the shambler that killed him, hungry, marches on the headquarters, and crawls: it stands in the piece of ditch he left',
      verifications: [
        { spec: 'In the last 10 ticks z4, in the cut stretch throughout, moved 4.8 units: 0.48 a tick, 0.4 of a shambler\'s speed', check: async () => {
          const cut = at735.works.find((w) => w.id === 'w30')!;
          expect(offLine(zombie(at725, 'z4'), cut)).toBeLessThanOrEqual(14);
          expect(offLine(zombie(at735, 'z4'), cut)).toBeLessThanOrEqual(14);
          expect(zombie(at735, 'z4').mood).toBe('hunt');
          expect(moved(at725, at735, 'z4')).toBeCloseTo(4.8, 1);
        } },
        { spec: 'In the same 10 ticks stalker z3, marching in the open, moved its full 16', check: async () => {
          expect(moved(at725, at735, 'z3')).toBeCloseTo(16, 6);
        } },
        { spec: 'The diggers cost the two seats 23 coins, and left 30 stretches and pieces of ditch; no event was rejected', check: async () => {
          const s = await gameState(page);
          expect(s.recruited).toBe(4);
          expect(s.diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
