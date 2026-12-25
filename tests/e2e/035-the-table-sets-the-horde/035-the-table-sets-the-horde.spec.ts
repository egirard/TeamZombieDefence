import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, tapField } from '../helpers/battle';

const SEATS = ['bottom-1', 'left-1', 'right-1'];

test.describe('035 - The table sets the horde', () => {
  test('three seats bring a wave twice the size, twice as fast, and share every bounty in whole coins', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'The table sets the horde',
      'A wave is half as large again for every seat taken after the first, and comes as much faster, so each headquarters has as much to do at a full table as a lone player has. And a bounty is shared between the purses in whole coins; what does not go round is kept and paid with the next. Here three players sit down to a battle of the first wave alone: twenty zombies, not ten, one every 20 ticks, not every 40. Two generals go to the hole to fight; the third player does nothing and is paid the same.'
    );

    const purse = (seat: string) => page.getByTestId(`seat-purse-${seat}`);
    const tally = (seat: string) => page.getByTestId(`seat-tally-${seat}`);
    const order = async (seat: string, x: number, y: number) => {
      await page.getByTestId(`general-${seat}`).click();
      await tapField(page, x, y);
    };
    const paid = async (coins: number, kept: number, defeated: number) => {
      const s = await gameState(page);
      expect(s.purses).toEqual({ 'bottom-1': coins, 'left-1': coins, 'right-1': coins });
      expect(s.spoils).toBe(kept);
      for (const seat of SEATS) {
        await expect(purse(seat)).toHaveText(String(coins));
        await expect(tally(seat)).toHaveText(String(defeated));
      }
    };

    await openTable(page, 1234, 1, undefined, false, true);
    for (const seat of SEATS) await page.getByTestId(`seat-join-${seat}`).click();
    await page.getByTestId('seat-start-bottom-1').click();
    await order('bottom-1', 760, 560);
    await order('left-1', 690, 450);
    await advance(page, 50);

    await steps.step('a-wave-for-three', {
      description: 'Three seats are taken and the battle is at tick 50. The first wave is sized for three: twenty zombies, and the third is already out',
      verifications: [
        { spec: 'The wave is 20 zombies, twice the 10 a lone seat faces, and 17 are still in the hole', check: async () => {
          expect(await gameState(page)).toMatchObject({ wave: 1, waveSize: 20, waveLeft: 17 });
        } },
        { spec: 'Three zombies are on the field: they came out at ticks 10, 30 and 50, one every 20 ticks and not every 40', check: async () => {
          expect((await gameState(page)).zombies.map((z) => z.born)).toEqual([10, 30, 50]);
          await expect(page.locator('[data-testid^="zombie-"]')).toHaveCount(3);
        } },
        { spec: 'Every purse holds its 10 coins', check: async () => {
          await paid(10, 0, 0);
        } }
      ]
    });

    await advance(page, 114);

    await steps.step('bounty-kept', {
      description: 'Tick 164. A general cuts down the first zombie. Its bounty of 2 coins does not go round three purses, so it is kept',
      verifications: [
        { spec: 'One zombie is defeated, on every tally', check: async () => {
          expect((await gameState(page)).defeated).toBe(1);
        } },
        { spec: 'Every purse still holds 10 coins; 2 coins are kept for the next bounty', check: async () => {
          await paid(10, 2, 1);
        } }
      ]
    });

    await advance(page, 17);

    await steps.step('bounty-shared', {
      description: 'Tick 181. A second zombie falls: with the 2 coins kept there are 4 to share, one for each purse and one over',
      verifications: [
        { spec: 'Every purse holds 11 coins, the idle right seat like the two that fight; 1 coin is kept', check: async () => {
          await paid(11, 1, 2);
        } }
      ]
    });

    await advance(page, 10);

    await steps.step('nothing-over', {
      description: 'Tick 191. A third falls: 3 coins, one for each purse and none over. Three shamblers have paid 6 coins in all, 2 to each of three purses',
      verifications: [
        { spec: 'Every purse holds 12 coins and nothing is kept', check: async () => {
          await paid(12, 0, 3);
        } }
      ]
    });

    await advance(page, 199);

    await steps.step('whole-wave-out', {
      description: 'Tick 390. The twentieth and last zombie of the wave climbs out, 20 ticks after a lone seat\'s tenth would have. Nine have been cut down by now',
      verifications: [
        { spec: 'Twenty zombies have come out of the hole and none is left in it', check: async () => {
          expect(await gameState(page)).toMatchObject({ emerged: 20, waveLeft: 0 });
        } },
        { spec: 'Nine are defeated: 18 coins, 6 to each purse, which hold 16', check: async () => {
          await paid(16, 0, 9);
        } },
        { spec: 'All three headquarters are untouched and no event was rejected', check: async () => {
          const s = await gameState(page);
          expect(s.hqs.map((h) => h.health)).toEqual([20, 20, 20]);
          expect(s.diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
