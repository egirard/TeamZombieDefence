import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, sendGeneral, tapField } from '../helpers/battle';

test.describe('022 - Diggers fill ditches', () => {
  test('a digger notices a stretch of ditch, walks into it and fills it in', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Diggers fill ditches',
      'Tier 5. A digger (a zombie: earth-brown with a pale rim; 1.3 units a tick, worth 4 coins) that notices a stretch of ditch within 140 units (a stretch still being dug as far as it is dug) walks to the nearest point of it and fills it in: one spadeful every 20 ticks, and three are enough. The stretch is drawn filling up from its near end and then it is gone, leaving a gap in the ditch; the coins paid for the ditch digger who dug it are not given back. A finished ditch comes before anything else a digger notices, the ditch digger included. Diggers are the first zombie of the fifth wave, which this battle begins with, and every fourth after.'
    );

    const fourth = page.getByTestId('work-w4');
    const digger = page.getByTestId('zombie-z1');
    const ditcher = page.getByTestId('defender-d1');
    const purse = page.getByTestId('seat-purse-bottom-1');
    const finished = page.locator('[data-kind="ditch"][data-done="true"]');

    /** How far a point is from the straight line of a stretch, between its ends. */
    const offLine = (p: { x: number; y: number }, w: { ax: number; ay: number; bx: number; by: number }) => {
      const vx = w.bx - w.ax;
      const vy = w.by - w.ay;
      const t = Math.min(1, Math.max(0, ((p.x - w.ax) * vx + (p.y - w.ay) * vy) / (vx * vx + vy * vy)));
      return Math.hypot(p.x - (w.ax + vx * t), p.y - (w.ay + vy * t));
    };

    await openTable(page, 1234, undefined, 5);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await sendGeneral(page, 'bottom-1', 540, 600, 108);
    await page.getByTestId('seat-recruit-ditcher-bottom-1').click();
    await page.getByTestId('general-bottom-1').click();
    await tapField(page, 223, 660);
    await advance(page, 120);

    await steps.step('three-stretches-dug', {
      description: 'A battle begun at the fifth wave. At tick 108 the player recruited a ditch digger with the general at (540, 600), 300 units from the hole, and sent the general home. At tick 228 the ditch digger has finished three stretches of the circle through that spot and starts on a fourth',
      verifications: [
        { spec: 'The seat shows wave 5 of 7; the first zombie out was a digger, and it is wandering', check: async () => {
          await expect(page.getByTestId('seat-wave-bottom-1')).toHaveText('5/7');
          await expect(digger).toHaveAttribute('data-kind', 'digger');
          await expect(digger).toHaveAttribute('data-mood', 'wander');
        } },
        { spec: 'Stretches w1, w2 and w3 are finished and whole, 3 of 3; the fourth is only marked out', check: async () => {
          await expect(finished).toHaveCount(3);
          for (const id of ['w1', 'w2', 'w3']) {
            await expect(page.getByTestId(`work-${id}`)).toHaveAttribute('data-done', 'true');
            await expect(page.getByTestId(`work-${id}`)).toHaveAttribute('data-health', '3');
            await expect(page.getByTestId(`work-fill-${id}`)).toHaveCount(0);
          }
          expect((await gameState(page)).works.map((w) => [w.id, w.ax, w.ay, w.doneAt])).toEqual([['w1', 540, 600, 148], ['w2', 510, 527.6, 188], ['w3', 499.8, 449.9, 228], ['w4', 510.1, 372.2, 268]]);
          await expect(fourth).toHaveAttribute('aria-label', 'Ditch being dug, 0% done');
        } },
        { spec: 'The ditch digger is unhurt, at (510.1, 372.2), with 9 stretches left; he cost 5 coins and the purse shows 5', check: async () => {
          expect((await gameState(page)).defenders).toEqual([{ id: 'd1', seat: 'bottom-1', kind: 'ditcher', px: 540, py: 600, x: 510.1, y: 372.2, strikesAt: 0, quarry: 'w4', health: 2, supply: 9, sx: 540, sy: 600, turned: 3, lap: 0, doing: 'stretch' }]);
          await expect(purse).toHaveText('5');
        } }
      ]
    });

    await advance(page, 14);

    await steps.step('digger-notices-the-ditch', {
      description: 'At tick 241 the digger wandered within 140 units of the fourth stretch, which the ditch digger has dug a third of. It is a ditch as far as it is dug, and the digger turned towards it; the finished third stretch is still out of its notice',
      verifications: [
        { spec: 'The digger is approaching; it is 136 units from the dug end of the fourth stretch, which is 35% done, and more than 140 from the line of finished stretch w3', check: async () => {
          await expect(digger).toHaveAttribute('data-mood', 'approach');
          await expect(fourth).toHaveAttribute('aria-label', 'Ditch being dug, 35% done');
          const s = await gameState(page);
          const z = s.zombies.find((x) => x.id === 'z1')!;
          const d = s.defenders[0];
          const w4 = s.works.find((w) => w.id === 'w4')!;
          // The ditch digger stands at the end of what is dug.
          expect(Math.round(offLine(z, { ...w4, bx: d.x, by: d.y }))).toBe(136);
          expect(offLine(z, s.works.find((w) => w.id === 'w3')!)).toBeGreaterThan(140);
        } },
        { spec: 'The ditch digger is at work on it and still unhurt', check: async () => {
          expect((await gameState(page)).defenders[0]).toMatchObject({ quarry: 'w4', health: 2 });
        } }
      ]
    });

    await advance(page, 113);

    await steps.step('first-spadeful', {
      description: 'The fourth stretch was finished at tick 268. The digger walked on to it, stood in it at tick 335 and let the ditch digger dig on. At tick 355 it throws in its first spadeful. (The ditch digger is alive, but a stalker struck him once at tick 262)',
      verifications: [
        { spec: 'The digger is in the fourth stretch, within 14 units of its line, at work', check: async () => {
          await expect(digger).toHaveAttribute('data-mood', 'attack');
          const s = await gameState(page);
          expect(offLine(s.zombies.find((x) => x.id === 'z1')!, s.works.find((w) => w.id === 'w4')!)).toBeLessThanOrEqual(14 + 1e-9);
        } },
        { spec: 'The stretch is finished and has 2 of 3 left, and a third of it is drawn filled in', check: async () => {
          expect((await gameState(page)).works.find((w) => w.id === 'w4')).toMatchObject({ ax: 510.1, ay: 372.2, doneAt: 268, health: 2 });
          await expect(fourth).toHaveAttribute('data-done', 'true');
          await expect(fourth).toHaveAttribute('data-health', '2');
          await expect(page.getByTestId('work-fill-w4')).toBeVisible();
        } },
        { spec: 'The ditch digger is on the field with 1 health of 2, digging his seventh stretch, out of the digger\'s notice; the other five finished stretches are whole', check: async () => {
          const s = await gameState(page);
          const z = s.zombies.find((x) => x.id === 'z1')!;
          expect(s.defenders[0]).toMatchObject({ id: 'd1', health: 1, quarry: 'w7', supply: 6 });
          expect(Math.hypot(s.defenders[0].x - z.x, s.defenders[0].y - z.y)).toBeGreaterThan(140);
          await expect(ditcher).toHaveAttribute('data-work', 'w7');
          await expect(finished).toHaveCount(6);
          await expect(page.locator('[data-kind="ditch"][data-health="3"]')).toHaveCount(6);
        } }
      ]
    });

    await advance(page, 20);

    await steps.step('second-spadeful', {
      description: 'At tick 375, the second: the stretch still slows whatever crosses it, but it has 1 of 3 left',
      verifications: [
        { spec: 'The fourth stretch has 1 of 3 left', check: async () => {
          expect((await gameState(page)).works.find((w) => w.id === 'w4')!.health).toBe(1);
          await expect(fourth).toHaveAttribute('data-health', '1');
        } }
      ]
    });

    await advance(page, 20);

    await steps.step('stretch-filled-in', {
      description: 'At tick 395, the third: the fourth stretch is gone, and the ditch has a gap where it was. The ditch digger, still alive, is digging his eighth stretch further round',
      verifications: [
        { spec: 'There is no stretch w4 on the field: from (510.1, 372.2) to (540.1, 299.8) is open ground between w3 and w5', check: async () => {
          await expect(fourth).toHaveCount(0);
          const works = (await gameState(page)).works;
          expect(works.map((w) => w.id)).toEqual(['w1', 'w2', 'w3', 'w5', 'w6', 'w7', 'w8']);
          expect([works[2].bx, works[2].by, works[3].ax, works[3].ay]).toEqual([510.1, 372.2, 540.1, 299.8]);
        } },
        { spec: 'The six other finished stretches are whole, and the one being dug is untouched', check: async () => {
          await expect(finished).toHaveCount(6);
          await expect(page.locator('[data-kind="ditch"][data-health="3"]')).toHaveCount(7);
          await expect(page.getByTestId('work-w8')).toHaveAttribute('data-done', 'false');
        } },
        { spec: 'The ditch digger is on the field with 1 health and 5 stretches left', check: async () => {
          expect((await gameState(page)).defenders[0]).toMatchObject({ id: 'd1', health: 1, quarry: 'w8', supply: 5 });
          await expect(page.getByTestId('supply-d1')).toHaveAttribute('data-supply', '5');
        } },
        { spec: 'The coins are not given back: the purse still shows 5', check: async () => {
          await expect(purse).toHaveText('5');
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
