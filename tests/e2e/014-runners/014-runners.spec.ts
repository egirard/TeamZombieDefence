import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, sendGeneral } from '../helpers/battle';

test.describe('014 - Runners', () => {
  test('the second wave brings runners, which are faster and notice from further away', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Runners',
      'The second tier of zombie. A runner moves 1.5 units a tick where a shambler moves 1.2, and notices a headquarters, a general or a defender 140 units away where a shambler needs 90. Every third zombie of the second wave is one. Defeating a runner pays 3 coins. The battle here was opened to begin with the second wave (`?from=2`).'
    );

    const runner = page.getByTestId('zombie-z3');

    await openTable(page, 1234, undefined, 2);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await advance(page, 74);

    await steps.step('runner-emerges', {
      description: 'The battle begins with the second wave. At tick 74 its third zombie climbs out of the hole: a runner, yellow where the shamblers are green',
      verifications: [
        { spec: 'Every seat shows wave 2 of 5', check: async () => {
          await expect(page.getByTestId('seat-wave-bottom-1')).toHaveText('2/5');
        } },
        { spec: 'The third zombie is a runner at the hole; the two before it are shamblers', check: async () => {
          await expect(runner).toHaveAttribute('data-kind', 'runner');
          await expect(page.getByTestId('zombie-z1')).toHaveAttribute('data-kind', 'shambler');
          await expect(page.getByTestId('zombie-z2')).toHaveAttribute('data-kind', 'shambler');
          expect((await gameState(page)).zombies[2]).toMatchObject({ id: 'z3', kind: 'runner', x: 800, y: 450 });
        } }
      ]
    });

    const before = await gameState(page);
    await advance(page, 40);

    await steps.step('runner-is-faster', {
      description: 'Forty ticks later the runner has gone further than a shambler does in the same time',
      verifications: [
        { spec: 'The runner has covered 60 units in 40 ticks (1.5 a tick); a shambler walking a straight leg has covered 48 (1.2 a tick)', check: async () => {
          const after = await gameState(page);
          const moved = (id: string) => {
            const a = before.zombies.find((z) => z.id === id)!;
            const b = after.zombies.find((z) => z.id === id)!;
            return Math.hypot(b.x - a.x, b.y - a.y);
          };
          expect(moved('z3')).toBeCloseTo(60, 6);
          expect(moved('z2')).toBeCloseTo(48, 6);
        } }
      ]
    });

    await sendGeneral(page, 'bottom-1', 640, 620, 226);

    await steps.step('runner-notices-from-afar', {
      description: 'The general has walked out to (640, 620). At tick 340 a runner has noticed them from further away than any shambler could, and is coming',
      verifications: [
        { spec: 'One zombie is approaching (red eyes), and it is a runner', check: async () => {
          const coming = page.locator('[data-testid^="zombie-"][data-mood="approach"]');
          await expect(coming).toHaveCount(1);
          await expect(coming).toHaveAttribute('data-kind', 'runner');
        } },
        { spec: 'It is more than 90 units from the general, beyond a shambler\'s notice, and within a runner\'s 140', check: async () => {
          const s = await gameState(page);
          const z = s.zombies.find((x) => x.mood === 'approach')!;
          const d = Math.hypot(z.x - 640, z.y - 620);
          expect(d).toBeGreaterThan(90);
          expect(d).toBeLessThanOrEqual(140);
        } }
      ]
    });

    await advance(page, 77);

    await steps.step('runner-cut-down', {
      description: 'The runner reached the general at tick 407 and was cut down in two blows; this is tick 417',
      verifications: [
        { spec: 'The tally shows 1 and the runner\'s bounty of 3 coins is in the purse: 13', check: async () => {
          await expect(page.getByTestId('seat-tally-bottom-1')).toHaveText('1');
          await expect(page.getByTestId('seat-purse-bottom-1')).toHaveText('13');
        } },
        { spec: 'The general was not caught and no event was rejected', check: async () => {
          const s = await gameState(page);
          expect(s.generals[0]).toMatchObject({ x: 640, y: 620, outUntil: 0 });
          expect(s.diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
