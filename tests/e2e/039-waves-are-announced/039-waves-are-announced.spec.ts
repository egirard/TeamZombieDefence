import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable } from '../helpers/battle';

test.describe('039 - Waves are announced', () => {
  test('each wave is announced beside the hole with the zombie it brings for the first time, facing every side that has a player', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Waves are announced',
      'Every wave brings one kind of zombie that no wave before it had: shamblers, then runners, stalkers, brutes, diggers, breakers and ladder zombies. For the first six seconds of a wave a banner beside the hole says which wave it is and names the newcomer, with its picture as it is drawn on the field, so that players learn what each zombie is called. There is a banner for each side of the table that has a player, facing that player. It lies inside the ring around the hole where nobody can be posted, and taps go through it.'
    );

    const banner = (edge: string) => page.getByTestId(`wave-banner-${edge}`);

    await openTable(page, 1234);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-join-right-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await advance(page, 5);

    await steps.step('wave-one', {
      description: 'The battle has just started with players at the bottom and the right. Beside the hole, facing each of them, a banner reads "Wave 1: introducing the shambler", with a green shambler drawn on it',
      verifications: [
        { spec: 'There is a banner for the bottom and one for the right, and none for the empty top and left', check: async () => {
          await expect(banner('bottom')).toBeVisible();
          await expect(banner('right')).toBeVisible();
          await expect(banner('top')).toHaveCount(0);
          await expect(banner('left')).toHaveCount(0);
        } },
        { spec: 'Each says wave 1 and names the shambler, and carries its picture', check: async () => {
          for (const edge of ['bottom', 'right']) {
            await expect(banner(edge)).toHaveAttribute('aria-label', 'Wave 1: introducing the shambler');
            await expect(banner(edge)).toContainText('Wave 1: introducing');
            await expect(banner(edge)).toContainText('the shambler');
            await expect(banner(edge).locator('[data-kind="shambler"]')).toHaveCount(1);
          }
        } },
        { spec: 'The banners lie inside the ring around the hole where nobody can be posted', check: async () => {
          const ring = (await page.getByTestId('no-post-zone').boundingBox())!;
          for (const edge of ['bottom', 'right']) {
            const b = (await banner(edge).boundingBox())!;
            expect(b.x).toBeGreaterThanOrEqual(ring.x);
            expect(b.y).toBeGreaterThanOrEqual(ring.y);
            expect(b.x + b.width).toBeLessThanOrEqual(ring.x + ring.width);
            expect(b.y + b.height).toBeLessThanOrEqual(ring.y + ring.height);
          }
        } }
      ]
    });

    await advance(page, 55);

    await steps.step('banner-gone', {
      description: 'Tick 60: six seconds into the wave the banners are gone, and the first shamblers are out of the hole',
      verifications: [
        { spec: 'No banner is shown', check: async () => {
          await expect(page.locator('[data-testid^="wave-banner-"]')).toHaveCount(0);
        } },
        { spec: 'Wave 1 goes on: zombies are on the field, all of them shamblers', check: async () => {
          const s = await gameState(page);
          expect(s.wave).toBe(1);
          expect(s.zombies.length).toBeGreaterThan(0);
          expect(s.zombies.every((z) => z.kind === 'shambler')).toBe(true);
        } }
      ]
    });

    await advance(page, 528);

    await steps.step('wave-two', {
      description: 'Tick 588: the lull is over and wave 2 begins. The banners are back: "Wave 2: introducing the runner", with a yellow runner on them',
      verifications: [
        { spec: 'The game is in wave 2, begun at this tick', check: async () => {
          expect(await gameState(page)).toMatchObject({ wave: 2, tick: 588, waveBegan: 588 });
          await expect(page.getByTestId('seat-wave-bottom-1')).toHaveText('2/7');
        } },
        { spec: 'Both banners say wave 2 and name the runner, with its picture', check: async () => {
          for (const edge of ['bottom', 'right']) {
            await expect(banner(edge)).toHaveAttribute('aria-label', 'Wave 2: introducing the runner');
            await expect(banner(edge)).toContainText('the runner');
            await expect(banner(edge).locator('[data-kind="runner"]')).toHaveCount(1);
          }
        } }
      ]
    });

    await advance(page, 59);

    await steps.step('last-tick-of-the-banner', {
      description: 'Tick 647, the last of the six seconds: the banner is still up while the first zombies of wave 2 leave the hole beneath it',
      verifications: [
        { spec: 'The banners are still shown', check: async () => {
          await expect(banner('bottom')).toBeVisible();
          await expect(banner('right')).toBeVisible();
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
