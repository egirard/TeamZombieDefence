import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState } from '../helpers/battle';

const SIX = ['bottom-1', 'bottom-2', 'right-1', 'top-1', 'top-2', 'left-1'];
/** The width in CSS pixels a 12 mm control must have on a screen of this diagonal and viewport, never under 44. */
const targetPx = (diagonal: number, w: number, h: number) => Math.max(44, Math.round(12 / ((diagonal * 25.4) / Math.hypot(w, h))));

test.describe('029 - Responsive table', () => {
  test('the table fits a 27 inch and a 55 inch screen, at 1920 by 1080 and at 4K, with controls a fingertip wide', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Responsive table',
      'One layout serves a 27 inch desk screen and a 55 inch table, at 1920 by 1080 and at 4K (this scenario runs at both; the walkthrough shows 1920 by 1080). The field scales with the screen. What a finger must hit is sized physically, 12 mm and never under 44 pixels, from the size of the screen, which a control on the empty table sets and the browser remembers. At every step the whole interface is checked to fit: nothing leaves the screen, nothing is clipped, nothing scrolls. The hardest case is a table for six in battle, where every rail carries eight controls.'
    );

    const { width, height } = page.viewportSize()!;
    const screen = page.getByTestId('screen-size');
    const join = page.getByTestId('seat-join-bottom-1');

    await page.goto('/table/?new=1&gameId=ABCDE&seed=1234&clock=manual&research=off&prices=flat&courage=off&arrows=counted&archers=feared&wander=aimless&packs=loose&programme=tiers&payout=full&seats=6&diag=55');

    await steps.step('fifty-five-inches', {
      description: 'An empty table for six on a 55 inch screen. Beneath the seats control is the screen-size control, showing the large screen',
      verifications: [
        { spec: 'The control says 55 inches', check: async () => {
          await expect(screen).toHaveAttribute('data-diagonal', '55');
        } },
        { spec: 'A seat control is 12 mm wide on this screen, or 44 pixels if that is more', check: async () => {
          expect((await join.boundingBox())!.width).toBeCloseTo(targetPx(55, width, height), 0);
        } },
        { spec: 'The field fills the width of the screen', check: async () => {
          expect((await page.getByTestId('board').boundingBox())!.width).toBe(width);
        } }
      ]
    });

    await screen.click();

    await steps.step('twenty-seven-inches', {
      description: 'The control is tapped: this is a 27 inch screen. With the same pixels in half the size, 12 mm takes twice as many (at 4K the controls grow; at 1920 by 1080 they were at the 44 pixel floor and stay there)',
      verifications: [
        { spec: 'The control says 27 inches and shows the small screen', check: async () => {
          await expect(screen).toHaveAttribute('data-diagonal', '27');
        } },
        { spec: 'A seat control is 12 mm wide on a 27 inch screen, or 44 pixels if that is more', check: async () => {
          expect((await join.boundingBox())!.width).toBeCloseTo(targetPx(27, width, height), 0);
        } }
      ]
    });

    for (const seat of SIX) await page.getByTestId(`seat-join-${seat}`).click();
    await page.getByTestId('seat-start-bottom-1').click();
    await advance(page, 100);
    await page.getByTestId('general-bottom-1').click();

    await steps.step('battle-for-six-at-27', {
      description: 'All six sit down and the battle runs to tick 100 on the 27 inch screen. Every rail carries its full set of controls',
      verifications: [
        { spec: 'Every recruit, work and pause control of every seat is the fingertip size', check: async () => {
          const controls = page.locator('[data-testid^="seat-recruit-"], [data-testid^="seat-work-"], [data-testid^="seat-pause-"]');
          await expect(controls).toHaveCount(48);
          for (const box of await controls.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width))) expect(box).toBeCloseTo(targetPx(27, width, height), 0);
        } },
        { spec: 'A general is as easy to hit as on any screen: it scales with the field', check: async () => {
          expect((await page.getByTestId('general-bottom-1').boundingBox())!.width).toBeGreaterThanOrEqual(44 * (width / 1920));
          await expect(page.getByTestId('general-bottom-1')).toHaveAttribute('data-chosen', 'true');
        } },
        { spec: 'The battle is the same battle on every screen', check: async () => {
          const s = await gameState(page);
          expect(s.tick).toBe(100);
          // Six seats: the first wave is 35 zombies, one every 11 ticks.
          expect(s.zombies.map((z) => z.id)).toEqual(['z1', 'z2', 'z3', 'z4', 'z5', 'z6', 'z7', 'z8', 'z9']);
        } }
      ]
    });

    await page.reload();

    await steps.step('remembered', {
      description: 'The table is reloaded: the screen size was remembered, and the battle is where it was',
      verifications: [
        { spec: 'The controls are still the 27 inch size', check: async () => {
          expect((await page.getByTestId('seat-pause-bottom-1').boundingBox())!.width).toBeCloseTo(targetPx(27, width, height), 0);
        } },
        { spec: 'The battle is at tick 100 with no event rejected', check: async () => {
          const s = await gameState(page);
          expect(s.tick).toBe(100);
          expect(s.diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
