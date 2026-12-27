import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, sendGeneral } from '../helpers/battle';

test.describe('015 - Ditches', () => {
  test('a ditch digger digs a ditch a stretch at a time, and zombies in a finished stretch are slowed', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Ditches',
      'The first of the works. For 5 coins a seat recruits a ditch digger where its general stands. He walks to the nearest corner of the rings round the hole and digs a ditch along the ring, a stretch at a time, at 2 units a tick. A stretch does nothing until it is finished; after that a zombie in it moves at 0.4 of its speed. The digger is no fighter: zombies do not run from him, they go for him.'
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
      description: 'The player taps the control. For 5 coins a ditch digger appears where the general stands (for this tick he is beneath the general\'s token); nothing is dug yet',
      verifications: [
        { spec: 'Ditch digger d1 stands at (680, 680) with 2 health and 12 stretches in him, bound for the corner of ring 1, sector 8; with all his stretches in him he has no supply ring yet', check: async () => {
          expect((await gameState(page)).defenders).toEqual([{ id: 'd1', seat: 'bottom-1', kind: 'ditcher', px: 680, py: 680, x: 680, y: 680, strikesAt: 0, quarry: null, health: 2, supply: 12, ring: 1, sector: 8 }]);
          await expect(digger).toHaveAttribute('data-kind', 'ditcher');
          await expect(digger).toHaveAttribute('data-digging', 'false');
          await expect(page.getByTestId('supply-d1')).toHaveCount(0);
        } },
        { spec: 'He cost 5 coins, and no work is on the field', check: async () => {
          await expect(purse).toHaveText('5');
          expect((await gameState(page)).works).toEqual([]);
        } }
      ]
    });

    await advance(page, 14);

    await steps.step('stretch-marked-out', {
      description: 'At tick 169 he has walked out from under the general to his corner at (655, 701) and marks out his first stretch: a dotted line to the next corner, clockwise round the hole',
      verifications: [
        { spec: 'A ditch runs from (655, 701) to (595, 655) on ring 1, sector 8; it was started at tick 169 and will be finished at tick 207: 75.6 units at 2 a tick', check: async () => {
          expect((await gameState(page)).works).toEqual([{ id: 'w1', seat: 'bottom-1', kind: 'ditch', ax: 655, ay: 701, bx: 595, by: 655, startedAt: 169, doneAt: 207, health: 3, ring: 1, sector: 8 }]);
          await expect(first).toHaveAttribute('data-ring', '1');
          await expect(first).toHaveAttribute('data-sector', '8');
        } },
        { spec: 'None of it is dug yet: 0% done, only the marking-out line', check: async () => {
          await expect(first).toHaveAttribute('aria-label', 'Ditch being dug, 0% done');
          await expect(first).toHaveAttribute('data-done', 'false');
          await expect(first.locator('.plan')).toHaveCount(1);
          await expect(first.locator('.trench')).toHaveCount(0);
        } },
        { spec: 'The digger is at the corner, digging it; the stretch costs nothing more', check: async () => {
          expect((await gameState(page)).defenders[0]).toMatchObject({ x: 655, y: 701, quarry: 'w1' });
          await expect(digger).toHaveAttribute('data-digging', 'true');
          await expect(digger).toHaveAttribute('data-work', 'w1');
          await expect(purse).toHaveText('5');
        } }
      ]
    });

    await advance(page, 19);

    await steps.step('stretch-half-dug', {
      description: 'Nineteen ticks later half of it is dug, and the digger stands at the end of what is dug',
      verifications: [
        { spec: 'The stretch is 50% done and not yet finished', check: async () => {
          await expect(first).toHaveAttribute('aria-label', 'Ditch being dug, 50% done');
          await expect(first).toHaveAttribute('data-done', 'false');
        } },
        { spec: 'The digger is halfway along it, at (625, 678)', check: async () => {
          expect((await gameState(page)).defenders[0]).toMatchObject({ x: 625, y: 678, quarry: 'w1', supply: 12 });
        } }
      ]
    });

    await advance(page, 19);

    await steps.step('stretch-finished', {
      description: 'At tick 207 the stretch is finished, and in the same tick the digger starts on the next',
      verifications: [
        { spec: 'The first stretch is done: its banks are lighter and the marking-out line is gone', check: async () => {
          await expect(first).toHaveAttribute('data-done', 'true');
          await expect(first).toHaveAttribute('aria-label', 'Ditch');
          await expect(first.locator('.plan')).toHaveCount(0);
        } },
        { spec: 'The digger is at its far corner (595, 655) with 11 stretches left, which his supply ring now shows, and a second stretch is marked out from there', check: async () => {
          const s = await gameState(page);
          expect(s.defenders[0]).toMatchObject({ x: 595, y: 655, quarry: 'w2', supply: 11, sector: 9 });
          expect(s.works[1]).toMatchObject({ id: 'w2', ax: 595, ay: 655, startedAt: 207, doneAt: 245, ring: 1, sector: 9 });
          await expect(page.getByTestId('work-w2')).toHaveAttribute('data-done', 'false');
          await expect(page.getByTestId('supply-d1')).toHaveAttribute('data-supply', '11');
        } }
      ]
    });

    await advance(page, 255);
    const at462 = await gameState(page);
    await advance(page, 10);
    const at472 = await gameState(page);

    await steps.step('unfinished-stretch-does-nothing', {
      description: 'At tick 472 seven stretches are finished and the eighth is all but dug. A zombie (z1) went for the digger and struck him once at tick 456; he has dug on out of its reach, and it follows him along the unfinished stretch at full speed, while another (z5) crawls in the second stretch, long finished',
      verifications: [
        { spec: 'Seven stretches are done; the eighth is 97% done and not finished', check: async () => {
          await expect(page.locator('[data-kind="ditch"][data-done="true"]')).toHaveCount(7);
          await expect(eighth).toHaveAttribute('aria-label', 'Ditch being dug, 97% done');
          await expect(eighth).toHaveAttribute('data-done', 'false');
        } },
        { spec: 'The digger has 1 health of 2 left, and 5 stretches', check: async () => {
          expect(at472.defenders[0]).toMatchObject({ id: 'd1', health: 1, supply: 5, quarry: 'w8' });
        } },
        { spec: 'In the last 10 ticks z1, in the unfinished eighth stretch throughout, moved 12 units: 1.2 a tick, a shambler\'s full speed', check: async () => {
          const w8 = at472.works.find((w) => w.id === 'w8')!;
          expect(offLine(zombie(at462, 'z1'), w8)).toBeLessThanOrEqual(14);
          expect(offLine(zombie(at472, 'z1'), w8)).toBeLessThanOrEqual(14);
          await expect(page.getByTestId('zombie-z1')).toHaveAttribute('data-mood', 'approach');
          // It turns a little as it follows him, so the straight line between its two places is a hair under 12.
          expect(moved(at462, at472, 'z1')).toBeCloseTo(12, 1);
        } },
        { spec: 'In the same 10 ticks z5, in the finished second stretch, moved 4.8 units, 0.48 a tick, and z2, in the open, moved 12', check: async () => {
          const w2 = at472.works.find((w) => w.id === 'w2')!;
          expect(offLine(zombie(at462, 'z5'), w2)).toBeLessThanOrEqual(14);
          expect(offLine(zombie(at472, 'z5'), w2)).toBeLessThanOrEqual(14);
          expect(moved(at462, at472, 'z5')).toBeCloseTo(4.8, 6);
          expect(moved(at462, at472, 'z2')).toBeCloseTo(12, 6);
        } }
      ]
    });

    await advance(page, 1);
    const at473 = await gameState(page);
    await advance(page, 10);
    const at483 = await gameState(page);

    await steps.step('finished-stretch-slows', {
      description: 'The eighth stretch was finished at tick 473. At tick 483 the same zombie, still in it and still after the digger, is crawling',
      verifications: [
        { spec: 'The eighth stretch is done, and the digger is at work on the ninth', check: async () => {
          await expect(eighth).toHaveAttribute('data-done', 'true');
          expect(at483.works.find((w) => w.id === 'w8')).toMatchObject({ doneAt: 473 });
          expect(at483.defenders[0]).toMatchObject({ quarry: 'w9', supply: 4 });
        } },
        { spec: 'In the 10 ticks since it was finished z1, in it throughout, moved 4.8 units, 0.48 a tick: 0.4 of its speed', check: async () => {
          const w8 = at483.works.find((w) => w.id === 'w8')!;
          expect(offLine(zombie(at473, 'z1'), w8)).toBeLessThanOrEqual(14);
          expect(offLine(zombie(at483, 'z1'), w8)).toBeLessThanOrEqual(14);
          // Again a hair under, for the turn in its path.
          expect(moved(at473, at483, 'z1')).toBeCloseTo(4.8, 1);
        } },
        { spec: 'In the same 10 ticks z2, in the open, moved 12', check: async () => {
          expect(moved(at473, at483, 'z2')).toBeCloseTo(12, 6);
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
