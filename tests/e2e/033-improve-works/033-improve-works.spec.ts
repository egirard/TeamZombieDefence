import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, tapField } from '../helpers/battle';

test.describe('033 - Improve the works', () => {
  test('a seat learns the wall builder, buys long walls, and recruits a builder with 18 stretches in him', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Improve the works',
      'Ditches and walls can be improved like defenders. A seat that knows the ditch digger can have him dig deeper (zombies in his ditches move at a quarter of their speed, not 0.4) or line the banks (6 spadefuls to fill a stretch, not 3); one that knows the wall builder can have him build thicker (10 blows to break a stretch, not 5) or longer (18 stretches before he is spent, not 12). Thicker walls and lined banks are added to the works already on the field, and longer walls to the builders already at work. Research is dear: the seat starts with 60 coins.'
    );

    const research = page.getByTestId('seat-research-bottom-1');
    const detail = page.getByTestId('research-detail-bottom-1');
    const purse = page.getByTestId('seat-purse-bottom-1');
    const wall = page.getByTestId('seat-recruit-waller-bottom-1');
    const row = (id: string) => page.getByTestId(`improvement-${id}-bottom-1`);

    // A battle begun at the fifth wave with 60 coins in the purse: both builders are on offer from the start, and research is dear.
    await openTable(page, 42, undefined, 5, true, false, 60);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await page.getByTestId('general-bottom-1').click();
    await tapField(page, 500, 600);
    await advance(page, 940);
    await research.click();
    await page.getByTestId('research-tab-waller-bottom-1').click();

    await steps.step('wall-on-offer', {
      description: 'Tick 940 of a battle begun at wave 5. The general has stood at (500, 600) and cut down the zombies that came for them; the purse, 60 at the start, holds 84. The wall builder\'s tab of the panel offers him for 45 coins',
      verifications: [
        { spec: 'The purse holds 84 coins and the wall builder can be learned', check: async () => {
          await expect(purse).toHaveText('84');
          await expect(detail).toHaveAttribute('data-kind', 'waller');
          await expect(detail).toHaveAttribute('data-state', 'ready');
          await expect(page.getByTestId('research-learn-bottom-1')).toContainText('45');
        } },
        { spec: 'No improvement is offered for a builder the seat does not know, and the seat has no wall control', check: async () => {
          await expect(page.locator('[data-testid^="improvement-wall-"]')).toHaveCount(0);
          await expect(wall).toHaveCount(0);
        } }
      ]
    });

    await page.getByTestId('research-learn-bottom-1').click();

    await steps.step('wall-learned', {
      description: 'The player learns the wall builder. His control appears at the seat and the panel lists two improvements',
      verifications: [
        { spec: 'The purse is down to 39 and the seat has a wall control for 8 coins', check: async () => {
          await expect(purse).toHaveText('39');
          await expect(wall).toContainText('8');
        } },
        { spec: 'Thick walls (blows to break 5 to 10) and long walls (stretches 12 to 18) are on offer for 30 coins each', check: async () => {
          await expect(row('wall-thick')).toHaveAttribute('data-state', 'ready');
          await expect(row('wall-thick')).toContainText(/Blows to break 5\s+10/);
          await expect(row('wall-long')).toHaveAttribute('data-state', 'ready');
          await expect(row('wall-long')).toContainText(/Stretches 12\s+18/);
        } }
      ]
    });

    await page.getByTestId('improvement-buy-wall-long-bottom-1').click();

    await steps.step('long-walls-bought', {
      description: 'The player buys long walls',
      verifications: [
        { spec: 'The purse is down to 9, the improvement is marked bought, and the panel gives a wall builder 18 stretches', check: async () => {
          await expect(purse).toHaveText('9');
          await expect(row('wall-long')).toHaveAttribute('data-state', 'known');
          await expect(detail).toContainText('18');
          expect((await gameState(page)).research).toEqual(['waller', 'wall-long']);
        } },
        { spec: 'Thick walls cannot be afforded as well', check: async () => {
          await expect(row('wall-thick')).toHaveAttribute('data-state', 'coins');
        } }
      ]
    });

    await research.click();
    await wall.click();

    await steps.step('builder-recruited', {
      description: 'The player closes the panel and recruits a wall builder where the general stands. He has 18 stretches in him, where he would have had 12, and begins the first there and then',
      verifications: [
        { spec: 'A wall builder stands at (500, 600) with 18 stretches, at work on the first stretch of the circle through that spot', check: async () => {
          expect((await gameState(page)).defenders).toMatchObject([{ id: 'd1', kind: 'waller', x: 500, y: 600, supply: 18, health: 2, sx: 500, sy: 600, turned: 0, doing: 'stretch', quarry: 'w1' }]);
          await expect(page.getByTestId('defender-d1')).toHaveAttribute('data-kind', 'waller');
        } },
        { spec: 'He cost 8 coins like any wall builder, which leaves 1', check: async () => {
          await expect(purse).toHaveText('1');
        } }
      ]
    });

    await advance(page, 15);

    await steps.step('long-wall-begun', {
      description: 'At tick 955 he is fifteen units along the first of his 18 stretches, out from under the general',
      verifications: [
        { spec: 'A wall is going up from (500, 600) to (471.4, 517.2), begun at tick 940 and taking 88 ticks; 17% of it stands', check: async () => {
          const s = await gameState(page);
          expect(s.works).toMatchObject([{ id: 'w1', kind: 'wall', ax: 500, ay: 600, bx: 471.4, by: 517.2, startedAt: 940, doneAt: 1028, health: 5 }]);
          await expect(page.getByTestId('work-w1')).toHaveAttribute('aria-label', 'Wall being built, 17% done');
        } },
        { spec: 'The builder is at work on it with all 18 stretches still in him', check: async () => {
          expect((await gameState(page)).defenders[0]).toMatchObject({ quarry: 'w1', supply: 18 });
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
