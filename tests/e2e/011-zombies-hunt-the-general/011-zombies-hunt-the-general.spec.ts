import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, tapField } from '../helpers/battle';

test.describe('011 - Zombies hunt the general', () => {
  test('a general who stands in the horde is caught, carried home and out of action for a while', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Zombies hunt the general',
      'A shambler that notices a general within 90 units goes for them as it would for a headquarters. One at a time the general cuts them down, but a zombie that has had hold of the general for 12 ticks carries them off: the general is put back beside their headquarters and is out of action for 100 ticks (10 seconds), faded, deaf to orders and unable to post anyone.'
    );

    const general = page.getByTestId('general-bottom-1');
    const recruit = page.getByTestId('seat-recruit-swordsman-bottom-1');

    await openTable(page);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await advance(page, 300);
    await general.click();
    await tapField(page, 800, 450);
    await advance(page, 235);

    await steps.step('general-in-the-horde', {
      description: 'The player sends their general to stand on the hole itself. At tick 535 two zombies are down and more are closing in',
      verifications: [
        { spec: 'The general stands on the hole, fighting', check: async () => {
          expect((await gameState(page)).generals[0]).toMatchObject({ x: 800, y: 450, outUntil: 0 });
          await expect(general).toHaveAttribute('data-striking', 'true');
        } },
        { spec: 'Two zombies have been cut down', check: async () => {
          await expect(page.getByTestId('seat-tally-bottom-1')).toHaveText('2');
        } },
        { spec: 'More than one zombie has hold of the general (red eyes, within reach)', check: async () => {
          const s = await gameState(page);
          expect(s.zombies.filter((z) => z.mood === 'attack' && Math.hypot(z.x - 800, z.y - 450) <= 26).length).toBeGreaterThan(1);
        } }
      ]
    });

    await advance(page, 6);
    await general.click({ force: true });
    await recruit.click({ force: true });

    await steps.step('general-caught', {
      description: 'At tick 540 one of them had held on for 12 ticks and carried the general back to their headquarters, out of action; this is the tick after',
      verifications: [
        { spec: 'The general is back beside the headquarters at (223, 660), faded, and out until tick 640', check: async () => {
          expect((await gameState(page)).generals[0]).toEqual({ seat: 'bottom-1', x: 223, y: 660, tx: 223, ty: 660, strikesAt: 0, outUntil: 640 });
          await expect(general).toHaveAttribute('data-out', 'true');
        } },
        { spec: 'The general cannot be chosen: the tap did nothing', check: async () => {
          await expect(general).toHaveAttribute('aria-disabled', 'true');
          await expect(general).toHaveAttribute('data-chosen', 'false');
        } },
        { spec: 'Nobody can be posted: the recruit control is dimmed because the general is out, and the tap did nothing', check: async () => {
          await expect(recruit).toHaveAttribute('data-blocked', 'out');
          await expect(page.locator('[data-testid^="defender-"]')).toHaveCount(0);
          expect((await gameState(page)).diagnostics).toEqual([]);
        } },
        { spec: 'The zombies at the hole have lost their prey and none is attacking', check: async () => {
          await expect(page.locator('[data-testid^="zombie-"][data-mood="attack"]')).toHaveCount(0);
        } }
      ]
    });

    await advance(page, 99);
    await recruit.click();
    await general.click();

    await steps.step('back-in-action', {
      description: 'Ten seconds later (tick 640) the general is back in action: the player posts a swordsman and chooses the general again',
      verifications: [
        { spec: 'The general is no longer faded and is chosen', check: async () => {
          await expect(general).toHaveAttribute('data-out', 'false');
          await expect(general).toHaveAttribute('data-chosen', 'true');
        } },
        { spec: 'A swordsman is posted where the general stands', check: async () => {
          expect((await gameState(page)).defenders).toMatchObject([{ seat: 'bottom-1', px: 223, py: 660 }]);
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
