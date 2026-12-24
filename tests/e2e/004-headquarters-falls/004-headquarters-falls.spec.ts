import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, advanceUntilLost, gameState, openTable } from '../helpers/battle';

test.describe('004 - Headquarters falls', () => {
  test('zombies that notice an undefended headquarters attack it until it falls and the battle is lost', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Headquarters falls',
      'A battle of the first wave alone. No defender is posted and the general stays beside the headquarters. A wandering zombie notices the headquarters, walks up to it and attacks; the ring of health empties; when it is gone the battle is lost for the whole team and each seat can clear the table for a new game.'
    );

    await openTable(page, 1234, 1);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await advance(page, 1930);

    await steps.step('zombie-notices-hq', {
      description: 'At tick 1930 a wandering zombie has noticed the headquarters and is walking to it',
      verifications: [
        { spec: 'One zombie is approaching (red eyes); the rest still wander', check: async () => {
          await expect(page.locator('[data-testid^="zombie-"][data-mood="approach"]')).toHaveCount(1);
          const all = (await gameState(page)).zombies.length;
          await expect(page.locator('[data-testid^="zombie-"][data-mood="wander"]')).toHaveCount(all - 1);
        } },
        { spec: 'It is within notice range: no more than 90 units from the walls', check: async () => {
          const s = await gameState(page);
          const z = s.zombies.find((x) => x.mood === 'approach')!;
          expect(Math.hypot(z.x - 223, z.y - 750) - 45).toBeLessThanOrEqual(90);
        } },
        { spec: 'The headquarters is unharmed (20)', check: async () => {
          await expect(page.getByTestId('hq-bottom-1')).toHaveAttribute('data-health', '20');
        } }
      ]
    });

    await advance(page, 70);

    await steps.step('hq-under-attack', {
      description: 'At tick 2000 the zombie is at the walls and has landed its first blow',
      verifications: [
        { spec: 'A zombie is attacking, touching the headquarters', check: async () => {
          await expect(page.locator('[data-testid^="zombie-"][data-mood="attack"]')).toHaveCount(1);
          const s = await gameState(page);
          const z = s.zombies.find((x) => x.mood === 'attack')!;
          expect(Math.hypot(z.x - 223, z.y - 750)).toBeCloseTo(57, 6);
        } },
        { spec: 'The headquarters has lost one health (19) and its ring has a gap', check: async () => {
          await expect(page.getByTestId('hq-bottom-1')).toHaveAttribute('data-health', '19');
        } },
        { spec: 'The battle goes on', check: async () => {
          await expect(page.getByTestId('table')).toHaveAttribute('data-phase', 'playing');
        } }
      ]
    });

    await advanceUntilLost(page, 500);
    await page.evaluate(() => window.__TABLETOP__!.advance(100));

    await steps.step('hq-falls', {
      description: 'At tick 2239 the headquarters falls and the battle is lost',
      verifications: [
        { spec: 'The battle is lost and stopped at tick 2239, however much more time passes', check: async () => {
          await expect(page.getByTestId('table')).toHaveAttribute('data-phase', 'lost');
          await expect(page.getByTestId('table')).toHaveAttribute('data-tick', '2239');
          expect((await gameState(page)).tick).toBe(2239);
        } },
        { spec: 'The headquarters has no health left and is shown fallen over a darkened field', check: async () => {
          await expect(page.getByTestId('hq-bottom-1').last()).toHaveAttribute('data-health', '0');
          await expect(page.getByTestId('hq-bottom-1').last()).toHaveAttribute('data-fallen', 'true');
          await expect(page.getByTestId('defeat')).toBeVisible();
        } },
        { spec: 'The seated player is offered a new game; empty seats can no longer be taken', check: async () => {
          await expect(page.getByTestId('seat-again-bottom-1')).toBeVisible();
          await expect(page.getByTestId('seat-join-top-1')).toBeDisabled();
        } }
      ]
    });

    await page.getByTestId('seat-again-bottom-1').click();

    await steps.step('new-game', {
      description: 'The player asks for a new game and the table is cleared',
      verifications: [
        { spec: 'All four seats are free to take and no headquarters stands', check: async () => {
          await expect(page.locator('[data-testid^="seat-join-"]:enabled')).toHaveCount(4);
          await expect(page.locator('[data-testid^="hq-"]')).toHaveCount(0);
        } },
        { spec: 'It is a different game, waiting in the lobby at tick 0 with no zombies', check: async () => {
          const s = await gameState(page);
          expect(s.gameId).not.toBe('ABCDE');
          expect(s).toMatchObject({ phase: 'lobby', tick: 0, zombies: [] });
        } }
      ]
    });

    steps.generateDocs();
  });
});
