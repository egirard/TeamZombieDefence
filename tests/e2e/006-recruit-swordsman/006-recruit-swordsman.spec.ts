import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { gameState, openTable, sendGeneral } from '../helpers/battle';

test.describe('006 - Recruit a swordsman', () => {
  test('a player spends coins from their purse to post swordsmen where their general stands', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Recruit a swordsman',
      'Each seat has a purse of coins. During the battle the recruit control at the seat posts a swordsman where that player\'s general is standing, for 5 coins. The control is dimmed, and says why, when the general is too near the hole or the purse is short.'
    );

    const recruit = page.getByTestId('seat-recruit-swordsman-bottom-1');
    const purse = page.getByTestId('seat-purse-bottom-1');

    await openTable(page);
    await page.getByTestId('seat-join-bottom-1').click();

    await steps.step('purse-shown', {
      description: 'A seated player sees their purse of 10 coins at their seat',
      verifications: [
        { spec: 'The bottom rail shows 10 coins', check: async () => {
          await expect(purse).toHaveText('10');
        } },
        { spec: 'There is nothing to recruit before the battle', check: async () => {
          await expect(recruit).toHaveCount(0);
        } }
      ]
    });

    await page.getByTestId('seat-start-bottom-1').click();
    await recruit.click();

    await steps.step('swordsman-posted', {
      description: 'The battle starts and the player recruits: a swordsman is posted where the general stands',
      verifications: [
        { spec: 'One swordsman in the seat\'s colour is posted at the general\'s position (223, 660)', check: async () => {
          await expect(page.getByTestId('defender-d1')).toHaveAttribute('data-seat', 'bottom-1');
          expect((await gameState(page)).defenders).toMatchObject([{ id: 'd1', seat: 'bottom-1', kind: 'swordsman', px: 223, py: 660 }]);
        } },
        { spec: 'It cost 5 coins: the purse shows 5', check: async () => {
          await expect(purse).toHaveText('5');
        } },
        { spec: 'The recruit control shows its price and can be used again', check: async () => {
          await expect(recruit).toContainText('5');
          await expect(recruit).toHaveAttribute('aria-disabled', 'false');
        } }
      ]
    });

    await sendGeneral(page, 'bottom-1', 800, 560, 200);
    await recruit.click({ force: true });

    await steps.step('too-near-the-hole', {
      description: 'The general walks inside the dotted ring around the hole: nobody can be posted there',
      verifications: [
        { spec: 'The general is 110 units from the hole, inside the 200-unit ring', check: async () => {
          expect((await gameState(page)).generals[0]).toMatchObject({ x: 800, y: 560 });
          await expect(page.getByTestId('no-post-zone')).toBeVisible();
        } },
        { spec: 'The recruit control is dimmed because of the hole, not the purse: a red hole-and-ring sign appears beside it and the purse is not red', check: async () => {
          await expect(recruit).toHaveAttribute('aria-disabled', 'true');
          await expect(recruit).toHaveAttribute('data-blocked', 'hole');
          await expect(page.getByTestId('seat-recruit-barred-bottom-1')).toBeVisible();
          await expect(purse).not.toHaveClass(/short/);
        } },
        { spec: 'Tapping it did nothing: still one swordsman and 5 coins', check: async () => {
          await expect(page.locator('[data-testid^="defender-"]')).toHaveCount(1);
          await expect(purse).toHaveText('5');
        } }
      ]
    });

    await sendGeneral(page, 'bottom-1', 500, 600, 110);
    await recruit.click();
    await recruit.click({ force: true });
    await sendGeneral(page, 'bottom-1', 650, 640, 60);

    await steps.step('purse-empty', {
      description: 'The general walks out to the left, the player recruits a second swordsman with their last coins, and the general steps aside',
      verifications: [
        { spec: 'A second swordsman is posted where the general stood (500, 600)', check: async () => {
          expect((await gameState(page)).defenders[1]).toMatchObject({ id: 'd2', seat: 'bottom-1', kind: 'swordsman', px: 500, py: 600 });
        } },
        { spec: 'The purse is empty and shown in red', check: async () => {
          await expect(purse).toHaveText('0');
          await expect(purse).toHaveClass(/short/);
        } },
        { spec: 'The recruit control is dimmed for want of coins, and a further tap did nothing', check: async () => {
          await expect(recruit).toHaveAttribute('data-blocked', 'coins');
          await expect(page.getByTestId('seat-recruit-barred-bottom-1')).toHaveCount(0);
          await expect(page.locator('[data-testid^="defender-"]')).toHaveCount(2);
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
