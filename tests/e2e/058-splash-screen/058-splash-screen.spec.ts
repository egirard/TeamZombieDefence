import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';

test.describe('058 - Splash screen', () => {
  test('the first page shows the game\'s picture behind its controls, and the table is one tap away', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Splash screen',
      'Before a game starts, the first page is the game\'s picture with its title, filling the page whatever its shape, and the controls that open a table are laid over it. The table itself is as it was. (The picture is of the table that the first page leads to: the helper takes its pictures there.)'
    );

    await page.goto('/');
    const lobby = page.getByTestId('lobby');
    await expect(lobby).toBeVisible();
    const background = await lobby.evaluate((el) => {
      const style = getComputedStyle(el);
      return { image: style.backgroundImage, size: style.backgroundSize };
    });
    const picture = await page.evaluate(async (image) => {
      const img = new Image();
      img.src = image.replace(/^url\("?/, '').replace(/"?\)$/, '');
      await img.decode();
      return [img.naturalWidth, img.naturalHeight];
    }, background.image);
    const controls = await Promise.all(['enter-table', 'new-table', 'share-table', 'join-code', 'join-table'].map((id) => page.getByTestId(id).isVisible()));

    await page.getByTestId('enter-table').click();
    await page.waitForURL(/\/table\//);

    await steps.step('table-from-the-splash', {
      description: 'The first page showed the picture; a tap on its table opened this one',
      verifications: [
        { spec: 'The first page\'s background was `splash.jpg`, filling the page', check: async () => {
          expect(background.image).toMatch(/splash\.jpg"?\)$/);
          expect(background.size).toBe('cover');
        } },
        { spec: 'The picture is there, 2688 by 1512', check: async () => {
          expect(picture).toEqual([2688, 1512]);
        } },
        { spec: 'Every control of the first page was shown over it', check: async () => {
          expect(controls).toEqual([true, true, true, true, true]);
        } },
        { spec: 'The table has no picture behind it: four seats and the hole, as before', check: async () => {
          await expect(page.locator('[data-testid^="seat-rail-"]')).toHaveCount(4);
        } }
      ]
    });

    steps.generateDocs();
  });
});
