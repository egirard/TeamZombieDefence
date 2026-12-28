import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable } from '../helpers/battle';

test.describe('037 - Each recruit costs more', () => {
  test('a seat\'s sentries cost 5, 6 and 7 coins while its first archer still costs 8, and the next wave does not bring the prices back', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Each recruit costs more',
      'Every defender a seat recruits makes its next one of the same kind dearer, by a fifth of what the first cost: sentries 5, 6, 7, archers 8, 10, 12. The other kinds, and the other seats, are not affected, so a line of several kinds is cheaper than a line of one. The prices never fall back: a new wave finds them where the last one left them. Here two seats begin with 40 coins each in a battle without research, where every kind can be posted from the start.'
    );

    const purse = (seat: string) => page.getByTestId(`seat-purse-${seat}`);
    const recruit = (kind: string, seat = 'bottom-1') => page.getByTestId(`seat-recruit-${kind}-${seat}`);

    await openTable(page, 1234, undefined, undefined, false, false, 40, true);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-join-top-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await advance(page, 5);

    await steps.step('first-prices', {
      description: 'The battle has started and nobody has recruited. Each control shows what the first of its kind costs: sentry 5, archer 8, net-thrower 6, flamethrower 12',
      verifications: [
        { spec: 'The bottom seat\'s controls show 5, 8, 6 and 12', check: async () => {
          await expect(recruit('sentry')).toContainText('5');
          await expect(recruit('archer')).toContainText('8');
          await expect(recruit('netter')).toContainText('6');
          await expect(recruit('flamer')).toContainText('12');
        } },
        { spec: 'Both purses hold 40 coins', check: async () => {
          await expect(purse('bottom-1')).toHaveText('40');
          await expect(purse('top-1')).toHaveText('40');
        } }
      ]
    });

    await recruit('sentry').click();
    await recruit('sentry').click();

    await steps.step('sentries-dearer', {
      description: 'The bottom player recruits two sentries, for 5 and then 6 coins. Their sentry control now shows 7. Nothing else has changed price, at this seat or the other',
      verifications: [
        { spec: 'The purse is down 11 coins, to 29, and the next sentry costs 7', check: async () => {
          await expect(purse('bottom-1')).toHaveText('29');
          await expect(recruit('sentry')).toContainText('7');
          await expect(recruit('sentry')).toHaveAttribute('aria-label', 'Recruit a sentry for 7 coins');
        } },
        { spec: 'The bottom seat\'s archer is still 8, its net-thrower 6 and its flamethrower 12', check: async () => {
          await expect(recruit('archer')).toContainText('8');
          await expect(recruit('netter')).toContainText('6');
          await expect(recruit('flamer')).toContainText('12');
        } },
        { spec: 'The top seat, which has recruited nobody, still pays 5 for a sentry', check: async () => {
          await expect(recruit('sentry', 'top-1')).toContainText('5');
          expect((await gameState(page)).bought).toEqual({ 'bottom-1': { sentry: 2 } });
        } }
      ]
    });

    await recruit('archer').click();
    await recruit('archer').click();

    await steps.step('archers-dearer', {
      description: 'They recruit two archers, for 8 and then 10 coins. The archer control shows 12, more than the 11 coins left; a third sentry at 7 can still be had',
      verifications: [
        { spec: 'The purse is down 18 more, to 11', check: async () => {
          await expect(purse('bottom-1')).toHaveText('11');
        } },
        { spec: 'The next archer costs 12 and the control is marked short of coins', check: async () => {
          await expect(recruit('archer')).toContainText('12');
          await expect(recruit('archer')).toHaveAttribute('data-blocked', 'coins');
        } },
        { spec: 'The sentry control, at 7, is not', check: async () => {
          await expect(recruit('sentry')).toContainText('7');
          await expect(recruit('sentry')).not.toHaveAttribute('data-blocked', 'coins');
        } },
        { spec: 'Four defenders stand by the general', check: async () => {
          expect((await gameState(page)).defenders.map((d) => d.kind)).toEqual(['sentry', 'sentry', 'archer', 'archer']);
        } }
      ]
    });

    await advance(page, 583);

    await steps.step('next-wave-same-prices', {
      description: 'Tick 588: the first zombie of wave 2 is out of the hole, and the prices stand where they were. The bottom seat\'s next sentry is still 7 and its next archer 12',
      verifications: [
        { spec: 'Wave 2 has begun', check: async () => {
          await expect(page.getByTestId('seat-wave-bottom-1')).toHaveText('2/7');
          expect((await gameState(page)).tick).toBe(588);
        } },
        { spec: 'The bottom seat\'s controls show 7 for a sentry and 12 for an archer, as before the wave; the kinds it has not recruited are at their first prices, 6 and 12', check: async () => {
          await expect(recruit('sentry')).toContainText('7');
          await expect(recruit('archer')).toContainText('12');
          await expect(recruit('netter')).toContainText('6');
          await expect(recruit('flamer')).toContainText('12');
          expect((await gameState(page)).bought['bottom-1']).toEqual({ sentry: 2, archer: 2 });
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
