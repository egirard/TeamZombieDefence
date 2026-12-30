import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';

test.describe('002 - Headquarters', () => {
  test('taking a seat raises that player\'s headquarters in front of them', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Headquarters',
      'The zombie hole is in the centre of the field. When a player takes a seat, their headquarters rises on the field in front of them, in their colour and at full health. Every headquarters is the same distance from the hole, so the one on a long edge stands part-way along it.'
    );

    await page.goto('/table/?new=1&gameId=ABCDE&seed=1234&seats=4');

    await steps.step('hole-in-the-centre', {
      description: 'The zombie hole is in the centre of an empty field',
      verifications: [
        { spec: 'The hole is drawn at the centre of the screen', check: async () => {
          const box = (await page.getByTestId('hole-mouth').boundingBox())!;
          expect(Math.round(box.x + box.width / 2)).toBe(960);
          expect(Math.round(box.y + box.height / 2)).toBe(540);
        } },
        { spec: 'No headquarters stands yet', check: async () => {
          await expect(page.locator('[data-testid^="hq-"]')).toHaveCount(0);
        } }
      ]
    });

    await page.getByTestId('seat-join-bottom-1').click();

    await steps.step('bottom-hq-raised', {
      description: 'The bottom player sits down and their headquarters rises in front of them',
      verifications: [
        { spec: 'One headquarters stands, belonging to bottom-1, at full health (20)', check: async () => {
          await expect(page.locator('[data-testid^="hq-"]')).toHaveCount(1);
          await expect(page.getByTestId('hq-bottom-1')).toHaveAttribute('data-health', '20');
        } },
        { spec: 'It stands 150 units in from the bottom edge and part-way along it, 650 units from the hole', check: async () => {
          const state = await page.evaluate(() => window.__TABLETOP__!.getState());
          expect(state.hqs).toEqual([{ seat: 'bottom-1', x: 223, y: 750, health: 20 }]);
          expect(Math.hypot(223 - 800, 750 - 450)).toBeCloseTo(650, 0);
        } },
        { spec: 'It is drawn below the hole, above the bottom rail and in line with it', check: async () => {
          const hq = (await page.getByTestId('hq-bottom-1').boundingBox())!;
          const hole = (await page.getByTestId('hole').boundingBox())!;
          const rail = (await page.getByTestId('seat-name-bottom-1').boundingBox())!;
          expect(hq.y).toBeGreaterThan(hole.y + hole.height);
          expect(hq.y + hq.height).toBeLessThan(rail.y);
          expect(hq.x).toBeLessThan(rail.x + rail.width / 2);
          expect(hq.x + hq.width).toBeGreaterThan(rail.x + rail.width / 2);
        } }
      ]
    });

    await page.getByTestId('seat-join-right-1').click();

    await steps.step('second-hq-raised', {
      description: 'A second player sits at the right edge and gets their own headquarters in their own colour',
      verifications: [
        { spec: 'Two headquarters stand: bottom-1 and right-1', check: async () => {
          await expect(page.locator('[data-testid^="hq-"]')).toHaveCount(2);
          await expect(page.getByTestId('hq-right-1')).toHaveAttribute('data-health', '20');
        } },
        { spec: 'The right headquarters stands in front of the right seat, also 650 units from the hole', check: async () => {
          const state = await page.evaluate(() => window.__TABLETOP__!.getState());
          expect(state.hqs[1]).toEqual({ seat: 'right-1', x: 1450, y: 450, health: 20 });
        } },
        { spec: 'The two headquarters have different colours, each matching its seat', check: async () => {
          const colour = (id: string) => page.getByTestId(id).evaluate((el) => getComputedStyle(el).getPropertyValue('--seat'));
          expect(await colour('hq-bottom-1')).not.toBe(await colour('hq-right-1'));
          expect(await colour('hq-bottom-1')).toBe(await colour('seat-rail-bottom-1'));
          expect(await colour('hq-right-1')).toBe(await colour('seat-rail-right-1'));
        } }
      ]
    });

    steps.generateDocs();
  });
});
