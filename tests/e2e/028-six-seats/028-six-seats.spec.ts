import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable } from '../helpers/battle';

const SIX = ['bottom-1', 'bottom-2', 'right-1', 'top-1', 'top-2', 'left-1'];

test.describe('028 - Six seats', () => {
  test('the table can be laid for six, two on each long edge, all six headquarters the same distance from the hole', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Six seats',
      'Before anyone sits down, a control in the middle of the table lays it for six players instead of four: a second seat on each long edge. The four seats of the smaller table stay where they were; the two new ones are as far to the other side of the hole, so all six headquarters are 650 units from it. Each new seat has its own colour, rail, general, purse and controls, and a new game after a battle is laid for six again.'
    );

    const toggle = page.getByTestId('seats-toggle');

    await openTable(page);

    await steps.step('table-for-four', {
      description: 'A fresh table has four seats, one on each edge. In the middle, over the hole, is the control that lays it for six',
      verifications: [
        { spec: 'Four seats can be taken', check: async () => {
          await expect(page.locator('[data-testid^="seat-join-"]')).toHaveCount(4);
        } },
        { spec: 'The control is shown and says the table is laid for four', check: async () => {
          await expect(toggle).toBeVisible();
          await expect(toggle).toHaveAttribute('data-seats', '4');
          await expect(toggle).toHaveAttribute('aria-label', 'Lay the table for six seats');
        } }
      ]
    });

    await toggle.click();

    await steps.step('table-for-six', {
      description: 'The control is tapped: the table is cleared and laid for six, with a second seat on each long edge',
      verifications: [
        { spec: 'Six seats can be taken: two at the bottom, two at the top, one at each side', check: async () => {
          await expect(page.locator('[data-testid^="seat-join-"]')).toHaveCount(6);
          for (const seat of SIX) await expect(page.getByTestId(`seat-join-${seat}`)).toBeVisible();
          expect((await gameState(page)).seats.map((s) => s.id)).toEqual(SIX);
        } },
        { spec: 'The control now offers to lay the table for four again', check: async () => {
          await expect(toggle).toHaveAttribute('data-seats', '6');
          await expect(toggle).toHaveAttribute('aria-label', 'Lay the table for four seats');
        } }
      ]
    });

    for (const seat of SIX) await page.getByTestId(`seat-join-${seat}`).click();

    await steps.step('six-headquarters', {
      description: 'All six players sit down. Each has a headquarters and a general in front of their seat, in their own colour',
      verifications: [
        { spec: 'Six headquarters stand, every one 650 units from the hole to within a unit', check: async () => {
          const s = await gameState(page);
          expect(s.hqs.map((h) => h.seat)).toEqual(SIX);
          for (const hq of s.hqs) expect(Math.abs(Math.hypot(hq.x - 800, hq.y - 450) - 650)).toBeLessThan(1);
        } },
        { spec: 'The first seat of each long edge is where it is on a table for four; the second is opposite it across the middle of the edge', check: async () => {
          const at = Object.fromEntries((await gameState(page)).hqs.map((h) => [h.seat, [h.x, h.y]]));
          expect(at).toMatchObject({ 'bottom-1': [223, 750], 'bottom-2': [1377, 750], 'top-1': [1377, 150], 'top-2': [223, 150] });
        } },
        { spec: 'Once someone has sat down the table can no longer be laid differently', check: async () => {
          await expect(toggle).toHaveCount(0);
        } }
      ]
    });

    // The same table of six, opened with a pinned seed so that the battle is the same every time.
    await page.goto('/table/?new=1&gameId=ABCDE&seed=1234&clock=manual&research=off&prices=flat&courage=off&arrows=counted&archers=feared&wander=aimless&packs=loose&programme=tiers&payout=full&seats=6');
    for (const seat of SIX) await page.getByTestId(`seat-join-${seat}`).click();
    await page.getByTestId('seat-start-bottom-2').click();
    await advance(page, 100);
    await page.getByTestId('seat-recruit-sentry-bottom-2').click();
    await page.getByTestId('seat-recruit-archer-top-2').click();

    await steps.step('battle-for-six', {
      description: 'A table for six opened with a pinned seed (`?seats=6`). One of the new seats starts the battle; at tick 100 both new seats recruit',
      verifications: [
        { spec: 'The battle is running with six generals and six purses', check: async () => {
          const s = await gameState(page);
          expect(s).toMatchObject({ phase: 'playing', tick: 100 });
          expect(s.generals.map((g) => g.seat)).toEqual(SIX);
          expect(Object.keys(s.purses)).toEqual(SIX);
        } },
        { spec: 'The sentry of bottom-2 and the archer of top-2 are posted at their own generals and paid from their own purses', check: async () => {
          const s = await gameState(page);
          expect(s.defenders).toMatchObject([{ seat: 'bottom-2', kind: 'sentry', px: 1377, py: 660 }, { seat: 'top-2', kind: 'archer', px: 223, py: 240 }]);
          await expect(page.getByTestId('seat-purse-bottom-2')).toHaveText('5');
          await expect(page.getByTestId('seat-purse-top-2')).toHaveText('2');
          await expect(page.getByTestId('seat-purse-bottom-1')).toHaveText('10');
        } },
        { spec: 'Every one of the six rails has its controls, and all of them fit on the screen', check: async () => {
          for (const seat of SIX) await expect(page.getByTestId(`seat-pause-${seat}`)).toBeVisible();
        } }
      ]
    });

    await page.getByTestId('seat-pause-top-2').click();
    await page.getByTestId('seat-abandon-top-2').click();
    await page.getByTestId('seat-abandon-yes-top-2').click();
    await page.getByTestId('seat-again-top-2').click();

    await steps.step('new-game-for-six', {
      description: 'The battle is given up from a new seat and a new game asked for: the table is laid for six again',
      verifications: [
        { spec: 'Six seats are free to take in a new game', check: async () => {
          await expect(page.locator('[data-testid^="seat-join-"]:enabled')).toHaveCount(6);
          const s = await gameState(page);
          expect(s.gameId).not.toBe('ABCDE');
          expect(s.phase).toBe('lobby');
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
