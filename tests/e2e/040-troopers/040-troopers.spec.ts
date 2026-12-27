import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, sendGeneral } from '../helpers/battle';

test.describe('040 - Troopers', () => {
  test('a trooper is recruited for 3 coins, marches on the nearest zombie wherever it is, and leaves with his eighth blow', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Troopers',
      'The cheapest defender. A trooper costs 3 coins and is known from the start, like the sentry (who was called the swordsman until this slice). He has no post: from where he is recruited he marches on the nearest zombie on the field, however far off, strikes it as a sentry does, and goes on to the next. He has eight blows in him and leaves the field with the last.'
    );

    const recruit = page.getByTestId('seat-recruit-trooper-bottom-1');
    const purse = page.getByTestId('seat-purse-bottom-1');
    const trooper = page.getByTestId('defender-d1');
    const detail = page.getByTestId('research-detail-bottom-1');

    // A real battle of one wave: research, hunger and rising prices are all as the game has them.
    await openTable(page, 1234, 1, undefined, true, true, undefined, true);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await sendGeneral(page, 'bottom-1', 520, 560, 120);

    await steps.step('trooper-on-offer', {
      description: 'The general has walked out to (520, 560). The seat offers two defenders from the start: a trooper for 3 coins and a sentry for 5',
      verifications: [
        { spec: 'The trooper control comes first and shows 3; the sentry control shows 5', check: async () => {
          await expect(recruit).toContainText('3');
          await expect(recruit).toHaveAttribute('aria-label', 'Recruit a trooper for 3 coins');
          await expect(recruit).toHaveAttribute('aria-disabled', 'false');
          await expect(page.getByTestId('seat-recruit-sentry-bottom-1')).toContainText('5');
        } },
        { spec: 'Nobody is on the field yet, and three zombies are out', check: async () => {
          const s = await gameState(page);
          expect(s.defenders).toEqual([]);
          expect(s.zombies.map((z) => z.id)).toEqual(['z1', 'z2', 'z3']);
        } }
      ]
    });

    await page.getByTestId('seat-research-bottom-1').click();
    await page.getByTestId('research-tab-trooper-bottom-1').click();

    await steps.step('trooper-in-the-panel', {
      description: 'The research panel has a tab for the trooper, first of seven: what he costs and what he can do',
      verifications: [
        { spec: 'There are seven tabs, and the trooper and the sentry are known', check: async () => {
          await expect(page.getByTestId(/^research-tab-.*-bottom-1$/)).toHaveCount(7);
          await expect(page.getByTestId('research-tab-trooper-bottom-1')).toHaveAttribute('data-state', 'known');
          await expect(page.getByTestId('research-tab-sentry-bottom-1')).toHaveAttribute('data-state', 'known');
        } },
        { spec: 'The panel names the trooper: 3 coins, 2 health, 8 blows, marching at 2.2 units a tick', check: async () => {
          await expect(detail).toHaveAttribute('data-kind', 'trooper');
          await expect(detail).toContainText('Trooper');
          await expect(detail).toContainText('3 coins');
          await expect(detail.locator('dd')).toHaveText(['3 coins', '2', '8', '1', '0.5 s', '2.2']);
        } }
      ]
    });

    await page.getByTestId('seat-research-bottom-1').click();
    await recruit.click();

    await steps.step('trooper-recruited', {
      description: 'The panel is closed and the player taps the trooper. He appears where the general stands, for 3 coins, with no circle around him: he has no post to guard',
      verifications: [
        { spec: 'A trooper d1 stands at (520, 560) with 2 health and 8 blows', check: async () => {
          expect((await gameState(page)).defenders).toEqual([{ id: 'd1', seat: 'bottom-1', kind: 'trooper', px: 520, py: 560, x: 520, y: 560, strikesAt: 0, quarry: null, health: 2, supply: 8 }]);
          await expect(trooper).toHaveAttribute('data-kind', 'trooper');
          await expect(page.getByTestId('guard-d1')).toHaveCount(0);
        } },
        { spec: 'The purse is down to 7, and the next trooper would cost 4', check: async () => {
          await expect(purse).toHaveText('7');
          await expect(recruit).toContainText('4');
        } }
      ]
    });

    await advance(page, 60);

    await steps.step('trooper-marches', {
      description: 'Sixty ticks later he is 132 units from where he was recruited, marching on the nearest zombie (z3), which runs from him',
      verifications: [
        { spec: 'He is after z3 and has moved 2.2 units a tick', check: async () => {
          const d = (await gameState(page)).defenders[0];
          expect(d.quarry).toBe('z3');
          expect(Math.hypot(d.x - 520, d.y - 560)).toBeCloseTo(132, 0);
          await expect(trooper).toHaveAttribute('data-marching', 'true');
        } },
        { spec: 'The zombie has noticed him and is running', check: async () => {
          const s = await gameState(page);
          const z = s.zombies.find((x) => x.id === 'z3')!;
          expect(Math.hypot(z.x - s.defenders[0].x, z.y - s.defenders[0].y)).toBeLessThanOrEqual(90);
          expect(z.mood).toBe('flee');
        } }
      ]
    });

    await advance(page, 67);

    await steps.step('first-zombie-down', {
      description: 'At tick 247 he has caught it beside the hole and cut it down with two blows. A pale ring about him shows the six he has left',
      verifications: [
        { spec: 'One zombie is defeated and its bounty of 2 is in the purse', check: async () => {
          const s = await gameState(page);
          expect(s.defeated).toBe(1);
          expect(s.zombies.some((z) => z.id === 'z3')).toBe(false);
          await expect(purse).toHaveText('9');
        } },
        { spec: 'He has 6 blows left, shown as a ring', check: async () => {
          expect((await gameState(page)).defenders[0].supply).toBe(6);
          await expect(page.getByTestId('supply-d1')).toHaveAttribute('aria-label', 'Supply 6 of 8');
        } }
      ]
    });

    await advance(page, 56);

    await steps.step('on-to-the-next', {
      description: 'He does not go back anywhere: by tick 303 he has gone on to two more and cut them down too',
      verifications: [
        { spec: 'Three zombies are defeated and he has 2 blows left', check: async () => {
          const s = await gameState(page);
          expect(s.defeated).toBe(3);
          expect(s.defenders[0].supply).toBe(2);
          await expect(purse).toHaveText('13');
        } },
        { spec: 'He is more than 300 units from where he was recruited', check: async () => {
          const d = (await gameState(page)).defenders[0];
          expect(Math.hypot(d.x - 520, d.y - 560)).toBeGreaterThan(300);
        } }
      ]
    });

    await advance(page, 56);

    await steps.step('trooper-spent', {
      description: 'At tick 359 his eighth blow brings down a fourth zombie, and he leaves the field',
      verifications: [
        { spec: 'Four zombies are defeated and nobody is left on the field', check: async () => {
          const s = await gameState(page);
          expect(s.defeated).toBe(4);
          expect(s.defenders).toEqual([]);
          await expect(trooper).toHaveCount(0);
        } },
        { spec: 'For 3 coins he earned 8: the purse is at 15', check: async () => {
          await expect(purse).toHaveText('15');
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
