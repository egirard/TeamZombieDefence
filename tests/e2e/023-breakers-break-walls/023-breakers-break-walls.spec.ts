import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, sendGeneral, tapField } from '../helpers/battle';

test.describe('023 - Breakers break walls', () => {
  test('a breaker notices a standing wall, walks up to it and brings it down', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Breakers break walls',
      'Tier 6. A breaker (stone-grey with a white rim; 1.3 units a tick, worth 4 coins) that notices a standing wall within 140 units walks to the nearest point of it and breaks it down: one blow every 20 ticks, and five are enough. Black breaches open along the wall, closer together with every blow; when it falls its rubble lies for 100 ticks and zombies walk through. A breaker still runs from a defender, so a wall worth keeping wants a guard. Breakers are the first zombie of the sixth wave, which this battle begins with, and every fifth after.'
    );

    const wall = page.getByTestId('work-w1');
    const breaker = page.getByTestId('zombie-z6');
    const breach = page.getByTestId('work-breach-w1');

    await openTable(page, 1234, undefined, 6);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await sendGeneral(page, 'bottom-1', 420, 560, 74);
    await page.getByTestId('seat-work-wall-bottom-1').click();
    await tapField(page, 510, 470);
    await page.getByTestId('general-bottom-1').click();
    await tapField(page, 223, 660);
    await advance(page, 128);

    await steps.step('wall-finished', {
      description: 'A battle begun at the sixth wave. The player started a wall from (420, 560) to (510, 470) at tick 74 and sent the general home; at tick 202 it stands',
      verifications: [
        { spec: 'The seat shows wave 6 of 7; the sixth zombie out, like the first, is a breaker', check: async () => {
          await expect(page.getByTestId('seat-wave-bottom-1')).toHaveText('6/7');
          await expect(page.getByTestId('zombie-z1')).toHaveAttribute('data-kind', 'breaker');
          await expect(breaker).toHaveAttribute('data-kind', 'breaker');
        } },
        { spec: 'The wall is finished and whole: 5 of 5, no breach', check: async () => {
          await expect(wall).toHaveAttribute('data-done', 'true');
          await expect(wall).toHaveAttribute('data-health', '5');
          await expect(breach).toHaveCount(0);
        } },
        { spec: 'It cost 8 coins: the purse shows 2', check: async () => {
          await expect(page.getByTestId('seat-purse-bottom-1')).toHaveText('2');
        } }
      ]
    });

    await advance(page, 66);

    await steps.step('breaker-notices-the-wall', {
      description: 'At tick 268 breaker z6 has wandered within 140 units of the wall and turns towards it',
      verifications: [
        { spec: 'The breaker is approaching', check: async () => {
          await expect(breaker).toHaveAttribute('data-mood', 'approach');
        } },
        { spec: 'The wall is untouched', check: async () => {
          await expect(wall).toHaveAttribute('data-health', '5');
        } }
      ]
    });

    await advance(page, 112);

    await steps.step('first-blow', {
      description: 'The breaker reached the wall at tick 360. At tick 380 it lands its first blow',
      verifications: [
        { spec: 'The breaker is at the wall, at work', check: async () => {
          await expect(breaker).toHaveAttribute('data-mood', 'attack');
        } },
        { spec: 'The wall has 4 of 5 left and shows breaches', check: async () => {
          expect((await gameState(page)).works[0].health).toBe(4);
          await expect(wall).toHaveAttribute('data-health', '4');
          await expect(breach).toBeVisible();
        } }
      ]
    });

    await advance(page, 60);

    await steps.step('wall-nearly-down', {
      description: 'At tick 440, after four blows, the wall has 1 of 5 left. It still stands and still stops zombies',
      verifications: [
        { spec: 'The wall has 1 of 5 left', check: async () => {
          await expect(wall).toHaveAttribute('data-health', '1');
        } }
      ]
    });

    await advance(page, 20);

    await steps.step('wall-broken-down', {
      description: 'At tick 460, the fifth blow: the wall falls',
      verifications: [
        { spec: 'There is no work on the field; rubble lies where the wall stood, from tick 460', check: async () => {
          await expect(wall).toHaveCount(0);
          const s = await gameState(page);
          expect(s.works).toEqual([]);
          expect(s.rubble).toMatchObject([{ id: 'w1', at: 460 }]);
          await expect(page.getByTestId('rubble-w1')).toBeVisible();
        } },
        { spec: 'The coins are not given back: the purse still shows 2', check: async () => {
          await expect(page.getByTestId('seat-purse-bottom-1')).toHaveText('2');
        } }
      ]
    });

    await advance(page, 100);

    await steps.step('rubble-cleared', {
      description: 'At tick 560 the rubble has been cleared away',
      verifications: [
        { spec: 'Nothing is left of the wall', check: async () => {
          await expect(page.getByTestId('rubble-w1')).toHaveCount(0);
          expect((await gameState(page)).rubble).toEqual([]);
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
