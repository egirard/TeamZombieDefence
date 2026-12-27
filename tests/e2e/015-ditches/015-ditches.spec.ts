import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, sendGeneral } from '../helpers/battle';

test.describe('015 - Ditches', () => {
  test('a ditch digger digs a ditch a stretch at a time, and zombies in a finished stretch are slowed', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Ditches',
      'The first of the works. For 5 coins a seat recruits a ditch digger where its general stands. He starts digging there and then, round the hole on the circle through that spot, a stretch (a twenty-fourth of the way round) at a time, at 2 units a tick. The ditch is a ditch as far as it is dug: a zombie in the dug part moves at 0.4 of its speed, in a finished stretch and in the one he is still digging alike. The digger is no fighter: zombies do not run from him, they go for him.'
    );

    const recruit = page.getByTestId('seat-recruit-ditcher-bottom-1');
    const purse = page.getByTestId('seat-purse-bottom-1');
    const digger = page.getByTestId('defender-d1');
    const first = page.getByTestId('work-w1');
    const eighth = page.getByTestId('work-w8');

    /** How far a point is from the straight line of a stretch, between its ends. */
    const offLine = (p: { x: number; y: number }, w: { ax: number; ay: number; bx: number; by: number }) => {
      const vx = w.bx - w.ax;
      const vy = w.by - w.ay;
      const t = Math.min(1, Math.max(0, ((p.x - w.ax) * vx + (p.y - w.ay) * vy) / (vx * vx + vy * vy)));
      return Math.hypot(p.x - (w.ax + vx * t), p.y - (w.ay + vy * t));
    };
    type State = Awaited<ReturnType<typeof gameState>>;
    const zombie = (s: State, id: string) => s.zombies.find((z) => z.id === id)!;
    const moved = (a: State, b: State, id: string) => Math.hypot(zombie(b, id).x - zombie(a, id).x, zombie(b, id).y - zombie(a, id).y);

    await openTable(page, 1234, 1);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await sendGeneral(page, 'bottom-1', 680, 680, 155);

    await steps.step('ditch-digger-on-offer', {
      description: 'The general has walked out to (680, 680). After the defenders, the seat offers a ditch digger for 5 coins',
      verifications: [
        { spec: 'The ditch digger control shows its price and can be used', check: async () => {
          await expect(recruit).toContainText('5');
          await expect(recruit).toHaveAttribute('aria-label', 'Recruit a ditch digger for 5 coins');
          await expect(recruit).toHaveAttribute('aria-disabled', 'false');
        } },
        { spec: 'The general stands at (680, 680); nobody is posted and no work is on the field', check: async () => {
          const s = await gameState(page);
          expect(s.generals[0]).toMatchObject({ x: 680, y: 680 });
          expect(s.defenders).toEqual([]);
          expect(s.works).toEqual([]);
          await expect(purse).toHaveText('10');
        } }
      ]
    });

    await recruit.click();

    await steps.step('ditch-digger-recruited', {
      description: 'The player taps the control. For 5 coins a ditch digger appears where the general stands (for this tick he is beneath the general\'s token) and marks out his first stretch on the same tick: a dotted line from that spot, clockwise round the hole at the general\'s own distance from it',
      verifications: [
        { spec: 'Ditch digger d1 stands at (680, 680) with 2 health and 12 stretches in him, at work on stretch w1 of the circle that starts there; with all his stretches in him he has no supply ring yet', check: async () => {
          expect((await gameState(page)).defenders).toEqual([{ id: 'd1', seat: 'bottom-1', kind: 'ditcher', px: 680, py: 680, x: 680, y: 680, strikesAt: 0, quarry: 'w1', health: 2, supply: 12, sx: 680, sy: 680, turned: 0, lap: 0, doing: 'stretch' }]);
          await expect(digger).toHaveAttribute('data-kind', 'ditcher');
          await expect(digger).toHaveAttribute('data-digging', 'true');
          await expect(digger).toHaveAttribute('data-doing', 'stretch');
          await expect(digger).toHaveAttribute('data-work', 'w1');
          await expect(page.getByTestId('supply-d1')).toHaveCount(0);
        } },
        { spec: 'A ditch runs from (680, 680) to (624.6, 641.1), both 259 units from the hole; it was started at tick 155, this tick, and will be finished at tick 189: 67.7 units at 2 a tick', check: async () => {
          const s = await gameState(page);
          expect(s.tick).toBe(155);
          expect(s.works).toEqual([{ id: 'w1', seat: 'bottom-1', kind: 'ditch', ax: 680, ay: 680, bx: 624.6, by: 641.1, startedAt: 155, doneAt: 189, health: 3 }]);
          expect(Math.hypot(624.6 - 800, 641.1 - 450)).toBeCloseTo(Math.hypot(680 - 800, 680 - 450), 0);
        } },
        { spec: 'None of it is dug yet: 0% done, only the marking-out line', check: async () => {
          await expect(first).toHaveAttribute('aria-label', 'Ditch being dug, 0% done');
          await expect(first).toHaveAttribute('data-done', 'false');
          await expect(first.locator('.plan')).toHaveCount(1);
          await expect(first.locator('.trench')).toHaveCount(0);
        } },
        { spec: 'He cost 5 coins; the stretch costs nothing more', check: async () => {
          await expect(purse).toHaveText('5');
        } }
      ]
    });

    await advance(page, 17);

    await steps.step('stretch-half-dug', {
      description: 'Seventeen ticks later half of it is dug, and the digger stands at the end of what is dug: he has walked out from under the general, and the trench behind him is drawn as a ditch already',
      verifications: [
        { spec: 'The stretch is 50% done and not yet finished: a trench as far as the digger, the marking-out line beyond', check: async () => {
          await expect(first).toHaveAttribute('aria-label', 'Ditch being dug, 50% done');
          await expect(first).toHaveAttribute('data-done', 'false');
          await expect(first.locator('.trench')).toHaveCount(1);
          await expect(first.locator('.plan')).toHaveCount(1);
        } },
        { spec: 'The digger is halfway along it, at (652.3, 660.6)', check: async () => {
          const d = (await gameState(page)).defenders[0];
          expect(d).toMatchObject({ quarry: 'w1', supply: 12, turned: 0 });
          expect(d.x).toBeCloseTo(652.3, 6);
          expect(d.y).toBeCloseTo(660.55, 6);
        } }
      ]
    });

    await advance(page, 17);

    await steps.step('stretch-finished', {
      description: 'At tick 189 the stretch is finished, and in the same tick the digger starts on the next',
      verifications: [
        { spec: 'The first stretch is done and the marking-out line is gone', check: async () => {
          await expect(first).toHaveAttribute('data-done', 'true');
          await expect(first).toHaveAttribute('aria-label', 'Ditch');
          await expect(first.locator('.plan')).toHaveCount(0);
        } },
        { spec: 'The digger is at its far corner (624.6, 641.1) with 11 stretches left, which his supply ring now shows, and a second stretch is marked out from there', check: async () => {
          const s = await gameState(page);
          expect(s.defenders[0]).toMatchObject({ x: 624.6, y: 641.1, quarry: 'w2', supply: 11, turned: 1 });
          expect(s.works[1]).toMatchObject({ id: 'w2', ax: 624.6, ay: 641.1, bx: 581.1, by: 589.2, startedAt: 189, doneAt: 223 });
          await expect(page.getByTestId('work-w2')).toHaveAttribute('data-done', 'false');
          await expect(digger).toHaveAttribute('data-turned', '1');
          await expect(page.getByTestId('supply-d1')).toHaveAttribute('data-supply', '11');
        } }
      ]
    });

    await advance(page, 161);
    const at350 = await gameState(page);
    await advance(page, 10);
    const at360 = await gameState(page);

    await steps.step('finished-stretch-slows', {
      description: 'At tick 360 six stretches are finished and the digger is on his seventh. A zombie (z3) has wandered into the fifth stretch and crawls there, while the others walk in the open',
      verifications: [
        { spec: 'Six stretches are done; the digger has 6 left', check: async () => {
          await expect(page.locator('[data-kind="ditch"][data-done="true"]')).toHaveCount(6);
          expect(at360.defenders[0]).toMatchObject({ id: 'd1', health: 2, supply: 6, quarry: 'w7' });
        } },
        { spec: 'In the last 10 ticks z3, in the fifth stretch throughout, moved 4.8 units: 0.48 a tick, 0.4 of a shambler\'s speed', check: async () => {
          const w5 = at360.works.find((w) => w.id === 'w5')!;
          expect(offLine(zombie(at350, 'z3'), w5)).toBeLessThanOrEqual(14);
          expect(offLine(zombie(at360, 'z3'), w5)).toBeLessThanOrEqual(14);
          expect(moved(at350, at360, 'z3')).toBeCloseTo(4.8, 6);
        } },
        { spec: 'In the same 10 ticks z1 and z4, in the open, moved 12 units each: 1.2 a tick', check: async () => {
          expect(moved(at350, at360, 'z1')).toBeCloseTo(12, 6);
          expect(moved(at350, at360, 'z4')).toBeCloseTo(12, 6);
        } }
      ]
    });

    await advance(page, 56);
    const at416 = await gameState(page);
    await advance(page, 10);
    const at426 = await gameState(page);

    await steps.step('stretch-being-dug-slows', {
      description: 'At tick 426 the eighth stretch is all but dug. A zombie (z1) went for the digger and reached him, but he dug on out of its reach before it could strike; it follows him along the stretch he is still digging, and crawls: the trench is a ditch as far as it is dug',
      verifications: [
        { spec: 'Seven stretches are done; the eighth is 97% done and not finished; the digger is unhurt', check: async () => {
          await expect(page.locator('[data-kind="ditch"][data-done="true"]')).toHaveCount(7);
          await expect(eighth).toHaveAttribute('aria-label', 'Ditch being dug, 97% done');
          await expect(eighth).toHaveAttribute('data-done', 'false');
          expect(at426.defenders[0]).toMatchObject({ id: 'd1', health: 2, supply: 5, quarry: 'w8' });
        } },
        { spec: 'In the last 10 ticks z1, after the digger and in the unfinished eighth stretch throughout, moved 4.8 units, 0.48 a tick', check: async () => {
          const w8 = at426.works.find((w) => w.id === 'w8')!;
          expect(w8.doneAt).toBe(427);
          expect(offLine(zombie(at416, 'z1'), w8)).toBeLessThanOrEqual(14);
          expect(offLine(zombie(at426, 'z1'), w8)).toBeLessThanOrEqual(14);
          await expect(page.getByTestId('zombie-z1')).toHaveAttribute('data-mood', 'approach');
          // It turns a little as it follows him, so the straight line between its two places is a hair under 4.8.
          expect(moved(at416, at426, 'z1')).toBeCloseTo(4.8, 1);
        } },
        { spec: 'In the same 10 ticks z2, in the open, moved 12', check: async () => {
          expect(moved(at416, at426, 'z2')).toBeCloseTo(12, 6);
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
