import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, tapField } from '../helpers/battle';

const SEATS = ['bottom-1', 'left-1'];

test.describe('010 - Bounty for every seat', () => {
  test('two players spend their purses, both are paid for every zombie defeated, and both recruit again', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Bounty for every seat',
      'Two players, at the bottom and the left. Each spends their whole purse on two swordsmen, then sends their general to fight by the hole. Every zombie defeated pays both purses the same, whoever struck it: its bounty is shared between them. With two seats taken the first wave is fifteen zombies, not ten, and they come out one every 27 ticks. While a general stands inside the dotted ring around the hole, that seat cannot recruit however full its purse is, and a red hole-and-ring sign beside the control says so. Once the generals step out, both players recruit a third swordsman.'
    );

    const recruit = (seat: string) => page.getByTestId(`seat-recruit-swordsman-${seat}`);
    const purse = (seat: string) => page.getByTestId(`seat-purse-${seat}`);
    const barred = (seat: string) => page.getByTestId(`seat-recruit-barred-${seat}`);
    const order = async (seat: string, x: number, y: number) => {
      await page.getByTestId(`general-${seat}`).click();
      await tapField(page, x, y);
    };

    await openTable(page);
    for (const seat of SEATS) await page.getByTestId(`seat-join-${seat}`).click();
    await page.getByTestId('seat-start-bottom-1').click();
    for (const seat of SEATS) {
      await recruit(seat).click();
      await recruit(seat).click();
    }

    await steps.step('both-purses-spent', {
      description: 'Both players recruit two swordsmen each as the battle starts, and both purses are empty',
      verifications: [
        { spec: 'Four swordsmen stand, two for each seat', check: async () => {
          expect((await gameState(page)).defenders.map((d) => d.seat).sort()).toEqual(['bottom-1', 'bottom-1', 'left-1', 'left-1']);
        } },
        { spec: 'Both purses show 0 in red and both recruit controls are dimmed for want of coins', check: async () => {
          for (const seat of SEATS) {
            await expect(purse(seat)).toHaveText('0');
            await expect(purse(seat)).toHaveClass(/short/);
            await expect(recruit(seat)).toHaveAttribute('data-blocked', 'coins');
          }
        } }
      ]
    });

    await order('bottom-1', 740, 600);
    await order('left-1', 690, 450);
    await advance(page, 320);

    await steps.step('bounty-in-both-purses', {
      description: 'Both generals go to the hole, where the zombies come for them. By tick 320 six have been cut down and both purses have been paid',
      verifications: [
        { spec: 'Six zombies defeated, shown on both tallies', check: async () => {
          expect((await gameState(page)).defeated).toBe(6);
          for (const seat of SEATS) await expect(page.getByTestId(`seat-tally-${seat}`)).toHaveText('6');
        } },
        { spec: 'Each purse holds 6 coins (6 bounties of 2, shared between the two), enough for a swordsman, and neither is red', check: async () => {
          expect((await gameState(page)).purses).toEqual({ 'bottom-1': 6, 'left-1': 6 });
          for (const seat of SEATS) {
            await expect(purse(seat)).toHaveText('6');
            await expect(purse(seat)).not.toHaveClass(/short/);
          }
        } },
        { spec: 'Both generals stand inside the ring around the hole, so neither seat can recruit: each control is dimmed with the red hole-and-ring sign beside it', check: async () => {
          const s = await gameState(page);
          for (const g of s.generals) expect(Math.hypot(g.x - 800, g.y - 450)).toBeLessThan(200);
          for (const seat of SEATS) {
            await expect(recruit(seat)).toHaveAttribute('data-blocked', 'hole');
            await expect(barred(seat)).toBeVisible();
          }
        } }
      ]
    });

    await order('bottom-1', 620, 640);
    await order('left-1', 560, 380);
    await advance(page, 70);
    const before = await gameState(page);
    for (const seat of SEATS) await recruit(seat).click();

    await steps.step('both-recruit-again', {
      description: 'The generals step out of the ring and both players recruit a third swordsman',
      verifications: [
        { spec: 'Out of the ring the signs are gone', check: async () => {
          for (const seat of SEATS) await expect(barred(seat)).toHaveCount(0);
        } },
        { spec: 'Each seat now has three swordsmen, the new ones where the generals stand', check: async () => {
          const s = await gameState(page);
          expect(s.defenders.filter((d) => d.seat === 'bottom-1')).toHaveLength(3);
          expect(s.defenders.filter((d) => d.seat === 'left-1')).toHaveLength(3);
          expect(s.defenders.slice(-2)).toMatchObject([{ seat: 'bottom-1', px: 620, py: 640 }, { seat: 'left-1', px: 560, py: 380 }]);
        } },
        { spec: 'Each purse paid 5 coins and the two are still equal', check: async () => {
          const s = await gameState(page);
          expect(s.purses['bottom-1']).toBe(before.purses['bottom-1'] - 5);
          expect(s.purses['left-1']).toBe(before.purses['left-1'] - 5);
          expect(s.purses['bottom-1']).toBe(s.purses['left-1']);
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
