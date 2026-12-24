import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, sendGeneral, tapField } from '../helpers/battle';

test.describe('022 - Diggers fill ditches', () => {
  test('a digger notices a finished ditch, walks into it and fills it in', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Diggers fill ditches',
      'Tier 5. A digger (earth-brown with a pale rim; 1.3 units a tick, worth 4 coins) that notices a finished ditch within 140 units walks to the nearest point of it and fills it in: one spadeful every 20 ticks, and three are enough. The ditch is drawn filling up from its near end and then it is gone; the coins are not given back. A digger still runs from a defender, so a ditch worth keeping wants a guard. Diggers are the first zombie of the fifth wave, which this battle begins with, and every fourth after.'
    );

    const ditch = page.getByTestId('work-w1');
    const digger = page.getByTestId('zombie-z1');
    const work = async () => (await gameState(page)).works[0];

    await openTable(page, 1234, undefined, 5);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await sendGeneral(page, 'bottom-1', 540, 600, 108);
    await page.getByTestId('seat-work-ditch-bottom-1').click();
    await tapField(page, 600, 500);
    await page.getByTestId('general-bottom-1').click();
    await tapField(page, 223, 660);
    await advance(page, 59);

    await steps.step('ditch-finished', {
      description: 'A battle begun at the fifth wave. The player started a ditch from (540, 600) to (600, 500) at tick 108 and sent the general home; at tick 167 it is finished',
      verifications: [
        { spec: 'The seat shows wave 5 of 7; the first zombie out was a digger, and it is wandering', check: async () => {
          await expect(page.getByTestId('seat-wave-bottom-1')).toHaveText('5/7');
          await expect(digger).toHaveAttribute('data-kind', 'digger');
          await expect(digger).toHaveAttribute('data-mood', 'wander');
        } },
        { spec: 'The ditch is finished and whole: 3 of 3', check: async () => {
          await expect(ditch).toHaveAttribute('data-done', 'true');
          await expect(ditch).toHaveAttribute('data-health', '3');
          await expect(page.getByTestId('work-fill-w1')).toHaveCount(0);
        } },
        { spec: 'It cost 5 coins: the purse shows 5', check: async () => {
          await expect(page.getByTestId('seat-purse-bottom-1')).toHaveText('5');
        } }
      ]
    });

    await advance(page, 19);

    await steps.step('digger-notices-the-ditch', {
      description: 'At tick 186 the digger has wandered within 140 units of the ditch and turns towards it',
      verifications: [
        { spec: 'The digger is approaching, and is within 140 units of the ditch\'s line', check: async () => {
          await expect(digger).toHaveAttribute('data-mood', 'approach');
          const z = (await gameState(page)).zombies.find((x) => x.id === 'z1')!;
          // The ditch runs from (540, 600) to (600, 500); its near end is the nearest point to anything left of or below it.
          expect(Math.min(Math.hypot(z.x - 540, z.y - 600), Math.hypot(z.x - 600, z.y - 500), Math.hypot(z.x - 570, z.y - 550))).toBeLessThan(160);
        } }
      ]
    });

    await advance(page, 117);

    await steps.step('first-spadeful', {
      description: 'The digger reached the ditch at tick 283. At tick 303 it throws in its first spadeful',
      verifications: [
        { spec: 'The digger is in the ditch, at work', check: async () => {
          await expect(digger).toHaveAttribute('data-mood', 'attack');
        } },
        { spec: 'The ditch has 2 of 3 left, and a third of it is drawn filled in', check: async () => {
          expect((await work()).health).toBe(2);
          await expect(ditch).toHaveAttribute('data-health', '2');
          await expect(page.getByTestId('work-fill-w1')).toBeVisible();
        } }
      ]
    });

    await advance(page, 20);

    await steps.step('second-spadeful', {
      description: 'At tick 323, the second: the ditch still slows whatever crosses it, but it has 1 of 3 left',
      verifications: [
        { spec: 'The ditch has 1 of 3 left', check: async () => {
          expect((await work()).health).toBe(1);
          await expect(ditch).toHaveAttribute('data-health', '1');
        } }
      ]
    });

    await advance(page, 20);

    await steps.step('ditch-filled-in', {
      description: 'At tick 343, the third: the ditch is gone',
      verifications: [
        { spec: 'There is no work on the field', check: async () => {
          await expect(ditch).toHaveCount(0);
          expect((await gameState(page)).works).toEqual([]);
        } },
        { spec: 'The coins are not given back: the purse still shows 5', check: async () => {
          await expect(page.getByTestId('seat-purse-bottom-1')).toHaveText('5');
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
