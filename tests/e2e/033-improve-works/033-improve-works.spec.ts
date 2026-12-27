import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, tapField } from '../helpers/battle';

test.describe('033 - Improve the works', () => {
  test('a seat learns the wall, buys long walls, and raises a wall 300 units long', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Improve the works',
      'Ditches and walls can be improved like defenders. A seat that knows the ditch digger can have him dig deeper (zombies in his ditches move at a quarter of their speed, not 0.4) or line the banks (6 spadefuls to fill a stretch, not 3); one that knows the wall can thicken it (10 blows to break, not 5) or lengthen it (up to 300 units, not 200). Thicker walls and lined banks are added to the works already on the field. Research is dear: the seat starts with 60 coins.'
    );

    const research = page.getByTestId('seat-research-bottom-1');
    const detail = page.getByTestId('research-detail-bottom-1');
    const purse = page.getByTestId('seat-purse-bottom-1');
    const wall = page.getByTestId('seat-work-wall-bottom-1');
    const row = (id: string) => page.getByTestId(`improvement-${id}-bottom-1`);

    // A battle begun at the fifth wave with 60 coins in the purse: both works are on offer from the start, and research is dear.
    await openTable(page, 42, undefined, 5, true, false, 60);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await page.getByTestId('general-bottom-1').click();
    await tapField(page, 500, 600);
    await advance(page, 940);
    await research.click();
    await page.getByTestId('research-tab-wall-bottom-1').click();

    await steps.step('wall-on-offer', {
      description: 'Tick 940 of a battle begun at wave 5. The general has stood at (500, 600) and cut down the zombies that came for them; the purse, 60 at the start, holds 84. The wall tab of the panel offers the wall for 45 coins',
      verifications: [
        { spec: 'The purse holds 84 coins and the wall can be learned', check: async () => {
          await expect(purse).toHaveText('84');
          await expect(detail).toHaveAttribute('data-kind', 'wall');
          await expect(detail).toHaveAttribute('data-state', 'ready');
          await expect(page.getByTestId('research-learn-bottom-1')).toContainText('45');
        } },
        { spec: 'No improvement is offered for a work the seat does not know, and the seat has no wall control', check: async () => {
          await expect(page.locator('[data-testid^="improvement-wall-"]')).toHaveCount(0);
          await expect(wall).toHaveCount(0);
        } }
      ]
    });

    await page.getByTestId('research-learn-bottom-1').click();

    await steps.step('wall-learned', {
      description: 'The player learns the wall. Its control appears at the seat and the panel lists two improvements',
      verifications: [
        { spec: 'The purse is down to 39 and the seat has a wall control for 8 coins', check: async () => {
          await expect(purse).toHaveText('39');
          await expect(wall).toContainText('8');
        } },
        { spec: 'Thick walls (blows to break 5 to 10) and long walls (longest 200 to 300) are on offer for 30 coins each', check: async () => {
          await expect(row('wall-thick')).toHaveAttribute('data-state', 'ready');
          await expect(row('wall-thick')).toContainText(/Blows to break 5\s+10/);
          await expect(row('wall-long')).toHaveAttribute('data-state', 'ready');
          await expect(row('wall-long')).toContainText(/Longest 200\s+300/);
        } }
      ]
    });

    await page.getByTestId('improvement-buy-wall-long-bottom-1').click();

    await steps.step('long-walls-bought', {
      description: 'The player buys long walls',
      verifications: [
        { spec: 'The purse is down to 9, the improvement is marked bought, and the panel gives a wall\'s greatest length as 300', check: async () => {
          await expect(purse).toHaveText('9');
          await expect(row('wall-long')).toHaveAttribute('data-state', 'known');
          await expect(detail).toContainText('300');
          expect((await gameState(page)).research).toEqual(['wall', 'wall-long']);
        } },
        { spec: 'Thick walls cannot be afforded as well', check: async () => {
          await expect(row('wall-thick')).toHaveAttribute('data-state', 'coins');
        } }
      ]
    });

    await research.click();
    await wall.click();

    await steps.step('reach-is-longer', {
      description: 'The player closes the panel and taps the wall control. The circle around the general that shows how far the wall can reach is 300 units wide',
      verifications: [
        { spec: 'The reach circle has a radius of 300 units', check: async () => {
          await expect(page.getByTestId('work-reach-bottom-1')).toHaveAttribute('r', '300');
          await expect(wall).toHaveAttribute('data-armed', 'true');
        } }
      ]
    });

    await tapField(page, 1000, 600);
    await advance(page, 10);

    await steps.step('long-wall-started', {
      description: 'The player taps the field 500 units to the general\'s right. A wall is begun that will run the full 300 units',
      verifications: [
        { spec: 'The wall runs from (500, 600) to (800, 600), 300 units, and will take 300 ticks to raise', check: async () => {
          const s = await gameState(page);
          expect(s.works).toMatchObject([{ id: 'w1', kind: 'wall', ax: 500, ay: 600, bx: 800, by: 600, health: 5 }]);
          expect(s.works[0].doneAt - s.works[0].startedAt).toBe(300);
          await expect(page.getByTestId('work-w1')).toHaveAttribute('data-done', 'false');
        } },
        { spec: 'It cost 8 coins like any wall, which leaves less than a wall costs', check: async () => {
          expect((await gameState(page)).purses['bottom-1']).toBeLessThan(8);
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
