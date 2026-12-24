import { test, expect, type Page } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, sendGeneral, tapField } from '../helpers/battle';

/** How far a zombie is from the line of the wall from (480, 480) to (420, 340): positive on the hole's side, negative on the general's. */
async function fromWall(page: Page, id: string) {
  const z = (await gameState(page)).zombies.find((x) => x.id === id)!;
  return (-60 * (z.y - 480) + 140 * (z.x - 480)) / Math.hypot(60, 140);
}

test.describe('024 - Ladder zombies', () => {
  test('a ladder zombie stands at a wall and another zombie climbs over where it stands', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Ladder zombies',
      'Tier 7. A ladder zombie (dark teal with a pale wooden rim; 1.3 units a tick, worth 4 coins) that notices a standing wall within 140 units walks to the nearest point of it and stands there, holding a ladder over it. A zombie that the wall stops on its way to a target follows the wall to the ladder instead of to its end, climbs over and carries on. The ladder is down the moment the ladder zombie is cut down, netted or scared off. Ladder zombies are the first zombie of the seventh wave, which this battle begins with, and every fifth after.'
    );

    const wall = page.getByTestId('work-w1');
    const holder = page.getByTestId('zombie-z1');
    const ladder = page.getByTestId('ladder-z1');
    const digger = page.getByTestId('zombie-z19');

    await openTable(page, 1234, undefined, 7);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await sendGeneral(page, 'bottom-1', 480, 480, 105);
    await page.getByTestId('seat-work-wall-bottom-1').click();
    await tapField(page, 420, 340);
    await page.getByTestId('general-bottom-1').click();
    await tapField(page, 418, 424);
    await advance(page, 153);

    await steps.step('wall-finished', {
      description: 'A battle begun at the seventh wave. The player started a wall from (480, 480) to (420, 340) at tick 105 and sent the general behind it; at tick 258 it stands between the general and the hole',
      verifications: [
        { spec: 'The seat shows wave 7 of 7; the first zombie out is a ladder zombie', check: async () => {
          await expect(page.getByTestId('seat-wave-bottom-1')).toHaveText('7/7');
          await expect(holder).toHaveAttribute('data-kind', 'ladder');
        } },
        { spec: 'The wall is finished; no ladder is up', check: async () => {
          await expect(wall).toHaveAttribute('data-done', 'true');
          await expect(page.locator('[data-testid^="ladder-"]')).toHaveCount(0);
        } },
        { spec: 'It cost 8 coins: the purse shows 2', check: async () => {
          await expect(page.getByTestId('seat-purse-bottom-1')).toHaveText('2');
        } }
      ]
    });

    await advance(page, 240);

    await steps.step('ladder-up', {
      description: 'Ladder zombie z1 noticed the wall and walked up to it. At tick 498 it is in place, 20 units from the wall, and its ladder lies over the wall',
      verifications: [
        { spec: 'The ladder zombie is in place and a ladder is drawn over wall w1', check: async () => {
          await expect(holder).toHaveAttribute('data-mood', 'attack');
          await expect(ladder).toBeVisible();
          await expect(ladder).toHaveAttribute('data-wall', 'w1');
          expect(await fromWall(page, 'z1')).toBeCloseTo(20, 6);
        } },
        { spec: 'It does the wall no harm: 5 of 5', check: async () => {
          await expect(wall).toHaveAttribute('data-health', '5');
        } }
      ]
    });

    await advance(page, 48);

    await steps.step('digger-follows-the-wall', {
      description: 'Digger z19 has noticed the general beyond the wall. At tick 546 the wall has stopped it and it is following the wall down to the ladder, not up to the nearer end',
      verifications: [
        { spec: 'The digger is after its target and still on the hole\'s side, kept 19 units from the wall', check: async () => {
          await expect(digger).toHaveAttribute('data-kind', 'digger');
          await expect(digger).toHaveAttribute('data-mood', 'approach');
          expect(await fromWall(page, 'z19')).toBeGreaterThanOrEqual(19 - 1e-6);
        } }
      ]
    });

    await advance(page, 22);

    await steps.step('digger-on-the-ladder', {
      description: 'At tick 568 the digger is on the ladder, over the wall itself',
      verifications: [
        { spec: 'The digger is within 5 units of the wall\'s line, where a wall lets no zombie nearer than 19', check: async () => {
          expect(Math.abs(await fromWall(page, 'z19'))).toBeLessThan(5);
        } },
        { spec: 'The wall still stands, whole', check: async () => {
          await expect(wall).toHaveAttribute('data-health', '5');
        } }
      ]
    });

    await advance(page, 35);

    await steps.step('digger-over-the-wall', {
      description: 'At tick 603 the digger is down on the far side and has the general in its grasp',
      verifications: [
        { spec: 'The digger is on the general\'s side of the wall, attacking', check: async () => {
          expect(await fromWall(page, 'z19')).toBeLessThan(0);
          await expect(digger).toHaveAttribute('data-mood', 'attack');
        } },
        { spec: 'The ladder is still up', check: async () => {
          await expect(ladder).toBeVisible();
        } }
      ]
    });

    await advance(page, 10);

    await steps.step('digger-cut-down', {
      description: 'At tick 613 the general has cut the digger down. The ladder zombie stands at the wall yet, for the next one',
      verifications: [
        { spec: 'The digger is gone and its bounty paid: the purse shows 10', check: async () => {
          await expect(digger).toHaveCount(0);
          await expect(page.getByTestId('seat-purse-bottom-1')).toHaveText('10');
        } },
        { spec: 'The ladder is still up', check: async () => {
          await expect(ladder).toBeVisible();
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
