import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable } from '../helpers/battle';

test.describe('007 - Swordsman defeats zombies', () => {
  test('a swordsman runs down zombies in the circle he guards and every kill pays the team', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Swordsman defeats zombies',
      'A battle of the first wave alone. A swordsman guards the circle around his post. Zombies that notice him run; he is faster, catches them and cuts them down. Each zombie defeated pays 2 coins into every purse and adds to the tally at each seat. With one swordsman in front of it, the headquarters that fell at tick 2239 in scenario 004 is still standing.'
    );

    const swordsman = page.getByTestId('defender-d1');
    const purse = page.getByTestId('seat-purse-bottom-1');
    const tally = page.getByTestId('seat-tally-bottom-1');

    await openTable(page, 1234, 1);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await page.getByTestId('seat-recruit-swordsman-bottom-1').click();
    await advance(page, 1100);

    await steps.step('swordsman-gives-chase', {
      description: 'At tick 1100 a zombie has wandered into the swordsman\'s circle; he is after it and it is running',
      verifications: [
        { spec: 'The swordsman has left his post, and his circle is still drawn around it', check: async () => {
          await expect(swordsman).toHaveAttribute('data-away', 'true');
          await expect(page.getByTestId('guard-d1')).toBeVisible();
        } },
        { spec: 'The zombie he is after has noticed him and flees (white eyes)', check: async () => {
          const s = await gameState(page);
          const quarry = s.zombies.find((z) => z.id === s.defenders[0].quarry)!;
          expect(quarry.mood).toBe('flee');
          await expect(page.getByTestId(`zombie-${quarry.id}`)).toHaveAttribute('data-mood', 'flee');
        } },
        { spec: 'Nothing has been defeated yet: tally 0, purse 5 after paying for the swordsman', check: async () => {
          await expect(tally).toHaveText('0');
          await expect(purse).toHaveText('5');
        } }
      ]
    });

    await advance(page, 50);

    await steps.step('zombie-defeated', {
      description: 'At tick 1150 the swordsman cuts down his first zombie',
      verifications: [
        { spec: 'The tally at the seat shows 1', check: async () => {
          await expect(tally).toHaveText('1');
        } },
        { spec: 'The bounty of 2 coins is in the purse: 7', check: async () => {
          await expect(purse).toHaveText('7');
        } },
        { spec: 'The zombie is gone from the field: one fewer remains than have emerged', check: async () => {
          const s = await gameState(page);
          expect(s.zombies).toHaveLength(s.emerged - 1);
          await expect(page.locator('[data-testid^="zombie-"]')).toHaveCount(s.emerged - 1);
        } }
      ]
    });

    await advance(page, 80);

    await steps.step('swordsman-back-at-post', {
      description: 'With his circle clear, the swordsman has walked back to his post by tick 1230',
      verifications: [
        { spec: 'He stands exactly on his post again', check: async () => {
          await expect(swordsman).toHaveAttribute('data-away', 'false');
          expect((await gameState(page)).defenders[0]).toMatchObject({ x: 223, y: 660, quarry: null });
        } }
      ]
    });

    await advance(page, 1020);

    await steps.step('headquarters-holds', {
      description: 'At tick 2250 the headquarters is untouched, where undefended it had fallen',
      verifications: [
        { spec: 'The battle goes on and the headquarters has all 20 health', check: async () => {
          await expect(page.getByTestId('table')).toHaveAttribute('data-phase', 'playing');
          await expect(page.getByTestId('hq-bottom-1')).toHaveAttribute('data-health', '20');
        } },
        { spec: 'Three zombies defeated; the purse has grown to 11, enough for a swordsman or an archer', check: async () => {
          await expect(tally).toHaveText('3');
          await expect(purse).toHaveText('11');
          await expect(page.getByTestId('seat-recruit-swordsman-bottom-1')).toHaveAttribute('aria-disabled', 'false');
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
