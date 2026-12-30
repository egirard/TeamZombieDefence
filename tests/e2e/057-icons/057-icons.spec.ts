import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';

test.describe('057 - Icons', () => {
  test('the game has a favicon, icons for a home screen, and a larger icon at an address of its own', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Icons',
      'The game has a badge for a browser tab and a home screen: a zombie\'s head on a shield, cut out of its white ground. A larger picture of the game is kept beside it at an address of its own, for a catalogue to show.'
    );

    const size = (address: string) => page.evaluate(async (src) => {
      const picture = new Image();
      picture.src = src;
      await picture.decode();
      return [picture.naturalWidth, picture.naturalHeight];
    }, address);

    await page.goto('/table/?new=1&gameId=ICONS&seed=1234');

    await steps.step('table', {
      description: 'The table names its icons, and the larger icon is beside them',
      verifications: [
        { spec: 'The page\'s icon is `favicon.png`, a picture 48 units square', check: async () => {
          const href = await page.locator('link[rel="icon"]').getAttribute('href');
          expect(href).toMatch(/favicon\.png$/);
          expect(await size(href!)).toEqual([48, 48]);
        } },
        { spec: 'A home screen is given `icons/apple-touch-icon.png`, 180 units square', check: async () => {
          const href = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href');
          expect(href).toMatch(/icons\/apple-touch-icon\.png$/);
          expect(await size(href!)).toEqual([180, 180]);
        } },
        { spec: 'The manifest offers the badge at 192 and 512 units, and both are there', check: async () => {
          const href = await page.locator('link[rel="manifest"]').getAttribute('href');
          const manifest = await (await page.request.get(new URL(href!, page.url()).href)).json();
          expect(manifest.icons.map((icon: { sizes: string }) => icon.sizes)).toEqual(['192x192', '512x512']);
          for (const icon of manifest.icons) {
            const side = Number(icon.sizes.split('x')[0]);
            expect(await size(new URL(icon.src, new URL(href!, page.url())).href)).toEqual([side, side]);
          }
        } },
        { spec: 'The larger icon is at `icons/icon-1024.jpg`, 1024 units square', check: async () => {
          expect(await size(new URL('../icons/icon-1024.jpg', page.url()).href)).toEqual([1024, 1024]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
