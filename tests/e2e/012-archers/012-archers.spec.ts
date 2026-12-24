import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, tapField } from '../helpers/battle';

test.describe('012 - Archers', () => {
  test('a player posts an archer, who shoots zombies down from his post', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Archers',
      'A second defender. An archer costs 8 coins, never leaves his post, and shoots at a zombie within 180 units of it: one arrow every 15 ticks, the first 15 ticks after taking aim. He is slower than a swordsman but reaches further, and the zombies he shoots never get near him.'
    );

    const swordsman = page.getByTestId('seat-recruit-swordsman-bottom-1');
    const archer = page.getByTestId('seat-recruit-archer-bottom-1');
    const purse = page.getByTestId('seat-purse-bottom-1');
    const posted = page.getByTestId('defender-d1');

    await openTable(page);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await page.getByTestId('general-bottom-1').click();
    await tapField(page, 620, 640);
    await advance(page, 140);

    await steps.step('archer-on-offer', {
      description: 'The general has walked out towards the hole. The seat offers two defenders: a swordsman for 5 and an archer for 8',
      verifications: [
        { spec: 'Both controls are shown with their prices and can be used', check: async () => {
          await expect(swordsman).toContainText('5');
          await expect(archer).toContainText('8');
          await expect(swordsman).toHaveAttribute('aria-disabled', 'false');
          await expect(archer).toHaveAttribute('aria-disabled', 'false');
        } },
        { spec: 'The general stands at (620, 640), outside the ring around the hole', check: async () => {
          expect((await gameState(page)).generals[0]).toMatchObject({ x: 620, y: 640 });
        } }
      ]
    });

    await archer.click();
    await page.getByTestId('general-bottom-1').click();
    await tapField(page, 223, 660);

    await steps.step('archer-posted', {
      description: 'The player recruits an archer and sends the general home',
      verifications: [
        { spec: 'An archer stands where the general stood, with the dashed circle of his range (180 units) around him', check: async () => {
          expect((await gameState(page)).defenders).toMatchObject([{ id: 'd1', kind: 'archer', px: 620, py: 640 }]);
          await expect(posted).toHaveAttribute('data-kind', 'archer');
          await expect(page.getByTestId('range-d1')).toBeVisible();
        } },
        { spec: 'He cost 8 coins: the purse shows 2 in red, and neither defender can be afforded', check: async () => {
          await expect(purse).toHaveText('2');
          await expect(purse).toHaveClass(/short/);
          await expect(swordsman).toHaveAttribute('data-blocked', 'coins');
          await expect(archer).toHaveAttribute('data-blocked', 'coins');
        } }
      ]
    });

    await advance(page, 40);

    await steps.step('archer-takes-aim', {
      description: 'At tick 180 a zombie has wandered into range and the archer is aiming at it',
      verifications: [
        { spec: 'A dotted line runs from the archer to his mark', check: async () => {
          await expect(posted).toHaveAttribute('data-aiming', 'true');
          await expect(page.getByTestId('aim-d1')).toBeVisible();
        } },
        { spec: 'The mark is within 180 units of the post and not yet hit; the first arrow is due at tick 186', check: async () => {
          const s = await gameState(page);
          const mark = s.zombies.find((z) => z.id === s.defenders[0].quarry)!;
          expect(Math.hypot(mark.x - 620, mark.y - 640)).toBeLessThanOrEqual(180);
          expect(mark.health).toBe(2);
          expect(s.defenders[0].strikesAt).toBe(186);
        } }
      ]
    });

    await advance(page, 22);

    await steps.step('zombie-shot-down', {
      description: 'Two arrows later (ticks 186 and 201) the zombie is down; this is tick 202',
      verifications: [
        { spec: 'The tally shows 1 and the bounty is in the purse: 4', check: async () => {
          await expect(page.getByTestId('seat-tally-bottom-1')).toHaveText('1');
          await expect(purse).toHaveText('4');
        } },
        { spec: 'The archer has not moved from his post and is no longer aiming', check: async () => {
          expect((await gameState(page)).defenders[0]).toMatchObject({ x: 620, y: 640, quarry: null });
          await expect(posted).toHaveAttribute('data-aiming', 'false');
          await expect(page.getByTestId('aim-d1')).toHaveCount(0);
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
