import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, tapField } from '../helpers/battle';

const SEATS = ['bottom-1', 'left-1'];

test.describe('060 - A smaller payout for a larger table', () => {
  test('two players are paid 80% of every bounty between them', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'A smaller payout for a larger table',
      'A table of two is paid 80% of every bounty, shared between its purses (70% at three seats, 60% at four, half at five and six; a lone player is paid it all). This is the battle of scenario 010, which is paid every bounty whole: the same two players, the same four sentries, the same six shamblers cut down by tick 320. There each purse had 6 coins by then; here each has 4.'
    );

    const recruit = (seat: string) => page.getByTestId(`seat-recruit-sentry-${seat}`);
    const purse = (seat: string) => page.getByTestId(`seat-purse-${seat}`);
    const order = async (seat: string, x: number, y: number) => {
      await page.getByTestId(`general-${seat}`).click();
      await tapField(page, x, y);
    };

    // Scenario 010's table, but for the payout: every other option is the one the earlier scenarios ask for.
    await page.goto('/table/?new=1&seats=4&gameId=ABCDE&seed=1234&clock=manual&research=off&hunger=off&prices=flat&courage=off&pits=off&arrows=counted&archers=feared&wander=aimless&packs=loose&programme=tiers');
    for (const seat of SEATS) await page.getByTestId(`seat-join-${seat}`).click();
    await page.getByTestId('seat-start-bottom-1').click();
    for (const seat of SEATS) {
      await recruit(seat).click();
      await recruit(seat).click();
    }

    await steps.step('both-purses-spent', {
      description: 'Both players recruit two sentries each as the battle starts, and both purses are empty',
      verifications: [
        { spec: 'Four sentries stand and both purses show 0', check: async () => {
          expect((await gameState(page)).defenders).toHaveLength(4);
          for (const seat of SEATS) await expect(purse(seat)).toHaveText('0');
        } }
      ]
    });

    await order('bottom-1', 740, 600);
    await order('left-1', 690, 450);
    await advance(page, 320);

    await steps.step('paid-in-part', {
      description: 'Both generals go to the hole. By tick 320 six shamblers have been cut down: 12 coins of bounty, of which the table is paid 9',
      verifications: [
        { spec: 'Six zombies defeated, shown on both tallies', check: async () => {
          expect((await gameState(page)).defeated).toBe(6);
          for (const seat of SEATS) await expect(page.getByTestId(`seat-tally-${seat}`)).toHaveText('6');
        } },
        { spec: 'Each purse holds 4 coins, where with whole bounties it held 6', check: async () => {
          expect((await gameState(page)).purses).toEqual({ 'bottom-1': 4, 'left-1': 4 });
          for (const seat of SEATS) await expect(purse(seat)).toHaveText('4');
        } },
        { spec: 'Nothing is lost: the ninth coin and six tenths of a coin are kept for the next bounty', check: async () => {
          const state = await gameState(page);
          expect([state.spoils, state.dust]).toEqual([1, 6]);
        } },
        { spec: 'A sentry costs 5: neither player can recruit yet, as both could in scenario 010', check: async () => {
          for (const seat of SEATS) await expect(recruit(seat)).toHaveAttribute('data-blocked', 'coins');
        } }
      ]
    });

    steps.generateDocs();
  });
});
