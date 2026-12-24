import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, tapField } from '../helpers/battle';

test.describe('009 - General strikes', () => {
  test('a general cuts down a zombie that comes within reach, as a swordsman does', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'General strikes',
      'A general fights like a swordsman: any zombie within 25 units is struck for 1 damage every 5 ticks, the first blow 5 ticks after it comes into reach. A general does not chase; the player sends them where the zombies are. Shamblers do not notice a general, so they walk right into one. The kill pays the bounty and counts on the tally like any other.'
    );

    const general = page.getByTestId('general-bottom-1');
    const purse = page.getByTestId('seat-purse-bottom-1');
    const tally = page.getByTestId('seat-tally-bottom-1');

    await openTable(page);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await advance(page, 100);
    await general.click();
    await tapField(page, 668, 563);

    await steps.step('general-sent-to-meet-them', {
      description: 'At tick 100 the first zombies are out and the player sends their general towards the hole',
      verifications: [
        { spec: 'The general has orders for (668, 563) and is not fighting', check: async () => {
          expect((await gameState(page)).generals[0]).toMatchObject({ x: 223, y: 660, tx: 668, ty: 563, strikesAt: 0 });
          await expect(general).toHaveAttribute('data-striking', 'false');
        } },
        { spec: 'Nothing has been defeated: tally 0, purse 10', check: async () => {
          await expect(tally).toHaveText('0');
          await expect(purse).toHaveText('10');
        } }
      ]
    });

    await advance(page, 200);

    await steps.step('general-fights', {
      description: 'At tick 300 the general stands where they were sent and a wandering zombie has walked into reach',
      verifications: [
        { spec: 'The general has arrived and shows the red blaze of a fight', check: async () => {
          expect((await gameState(page)).generals[0]).toMatchObject({ x: 668, y: 563 });
          await expect(general).toHaveAttribute('data-striking', 'true');
        } },
        { spec: 'A zombie is within 25 units of the general, still unhurt and still wandering: it has not noticed', check: async () => {
          const s = await gameState(page);
          const near = s.zombies.filter((z) => Math.hypot(z.x - 668, z.y - 563) <= 25);
          expect(near).toMatchObject([{ id: 'z5', health: 2, mood: 'wander' }]);
        } },
        { spec: 'The first blow is due at tick 301, 5 ticks after the zombie came into reach', check: async () => {
          expect((await gameState(page)).generals[0].strikesAt).toBe(301);
        } }
      ]
    });

    await advance(page, 7);

    await steps.step('zombie-cut-down', {
      description: 'Two blows later (ticks 301 and 306) the zombie is cut down; this is tick 307',
      verifications: [
        { spec: 'The zombie is gone from the field', check: async () => {
          await expect(page.getByTestId('zombie-z5')).toHaveCount(0);
          expect((await gameState(page)).defeated).toBe(1);
        } },
        { spec: 'The tally shows 1 and the bounty of 2 coins is in the purse: 12', check: async () => {
          await expect(tally).toHaveText('1');
          await expect(purse).toHaveText('12');
        } },
        { spec: 'With nothing in reach the general is no longer fighting, and has not moved', check: async () => {
          await expect(general).toHaveAttribute('data-striking', 'false');
          expect((await gameState(page)).generals[0]).toMatchObject({ x: 668, y: 563, strikesAt: 0 });
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
