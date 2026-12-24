import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable } from '../helpers/battle';

test.describe('003 - Zombies emerge', () => {
  test('a seated player starts the battle and zombies climb out of the hole and wander', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Zombies emerge',
      'A seated player starts the battle. Zombies climb out of the hole one at a time and wander the field. The battle is a seeded simulation, so a reload shows exactly the same battle. The scenario steps the clock itself: a tick is a tenth of a second.'
    );

    await openTable(page);
    await page.getByTestId('seat-join-bottom-1').click();

    await steps.step('ready-to-start', {
      description: 'A seated player is offered the start control at their seat',
      verifications: [
        { spec: 'The bottom rail shows a start control; empty seats do not', check: async () => {
          await expect(page.getByTestId('seat-start-bottom-1')).toBeVisible();
          await expect(page.locator('[data-testid^="seat-start-"]')).toHaveCount(1);
        } },
        { spec: 'The battle has not begun: lobby, tick 0, no zombies', check: async () => {
          await expect(page.getByTestId('table')).toHaveAttribute('data-phase', 'lobby');
          expect((await gameState(page)).zombies).toEqual([]);
        } }
      ]
    });

    await page.getByTestId('seat-start-bottom-1').click();

    await steps.step('battle-started', {
      description: 'The battle starts; the field is still quiet',
      verifications: [
        { spec: 'The battle is being played and stands at tick 0', check: async () => {
          await expect(page.getByTestId('table')).toHaveAttribute('data-phase', 'playing');
          await expect(page.getByTestId('table')).toHaveAttribute('data-tick', '0');
        } },
        { spec: 'The start control is gone', check: async () => {
          await expect(page.locator('[data-testid^="seat-start-"]')).toHaveCount(0);
        } },
        { spec: 'No zombie has emerged yet', check: async () => {
          await expect(page.locator('[data-testid^="zombie-"]')).toHaveCount(0);
        } }
      ]
    });

    await advance(page, 10);

    await steps.step('first-zombie-emerges', {
      description: 'One second in (tick 10), the first zombie climbs out of the hole',
      verifications: [
        { spec: 'Exactly one zombie is on the field', check: async () => {
          await expect(page.locator('[data-testid^="zombie-"]')).toHaveCount(1);
        } },
        { spec: 'It is at the hole in the centre of the field', check: async () => {
          const [z] = (await gameState(page)).zombies;
          expect({ id: z.id, x: z.x, y: z.y }).toEqual({ id: 'z1', x: 800, y: 450 });
          const box = (await page.getByTestId('zombie-z1').boundingBox())!;
          expect(Math.round(box.x + box.width / 2)).toBe(960);
          expect(Math.round(box.y + box.height / 2)).toBe(540);
        } }
      ]
    });

    await advance(page, 590);
    const before = await gameState(page);

    await steps.step('zombies-wander', {
      description: 'A minute in (tick 600), the ten zombies of the first wave have wandered off in all directions and the second wave has begun',
      verifications: [
        { spec: 'Eleven zombies are on the field: ten of the first wave, one every 4 seconds, and after a lull of 20 seconds the first of the second', check: async () => {
          await expect(page.locator('[data-testid^="zombie-"]')).toHaveCount(11);
          await expect(page.getByTestId('seat-wave-bottom-1')).toHaveText('2/7');
        } },
        { spec: 'Every zombie is inside the field', check: async () => {
          for (const z of before.zombies) {
            expect(z.x).toBeGreaterThanOrEqual(12);
            expect(z.x).toBeLessThanOrEqual(1588);
            expect(z.y).toBeGreaterThanOrEqual(12);
            expect(z.y).toBeLessThanOrEqual(888);
          }
        } },
        { spec: 'They have spread out: several are more than 150 units from the hole, on different sides of it', check: async () => {
          const far = before.zombies.filter((z) => Math.hypot(z.x - 800, z.y - 450) > 150);
          expect(far.length).toBeGreaterThanOrEqual(4);
          expect(far.some((z) => z.x < 800)).toBe(true);
          expect(far.some((z) => z.x > 800)).toBe(true);
        } }
      ]
    });

    await page.reload();

    await steps.step('same-battle-after-reload', {
      description: 'After a reload the battle is replayed from its events and is exactly where it was',
      verifications: [
        { spec: 'The battle is at tick 600 again and still being played', check: async () => {
          await expect(page.getByTestId('table')).toHaveAttribute('data-tick', '600');
          await expect(page.getByTestId('table')).toHaveAttribute('data-phase', 'playing');
        } },
        { spec: 'Every zombie is exactly where it was before the reload', check: async () => {
          expect((await gameState(page)).zombies).toEqual(before.zombies);
        } },
        { spec: 'Only commands and clock records were stored, not the zombies', check: async () => {
          const events = await page.evaluate(() => window.__TABLETOP__!.getEvents());
          expect(events.map((e) => e.type)).toEqual(['game/created', 'seat/taken', 'game/started', 'time/advanced', 'time/advanced']);
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
