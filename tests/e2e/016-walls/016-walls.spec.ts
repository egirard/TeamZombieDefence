import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, sendGeneral, tapField } from '../helpers/battle';

test.describe('016 - Walls', () => {
  test('a general has a wall raised, and a zombie making for the headquarters has to go round it', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Walls',
      'The second of the works. A wall costs 8 coins, is 40 to 200 units long and is raised at 1 unit a tick, from the general towards the tap. Once it is finished no zombie can cross it: one that wanders into it turns away, and one that is making for something behind it follows the wall to its nearer end and comes round. Generals and defenders pass through, and arrows fly over.'
    );

    const control = page.getByTestId('seat-work-wall-bottom-1');
    const purse = page.getByTestId('seat-purse-bottom-1');
    const wall = page.getByTestId('work-w1');
    // The wall's line runs from (160, 660) to (300, 520); this is how far a point is from it.
    const fromLine = (p: { x: number; y: number }) => Math.abs(p.x - 160 + (p.y - 660)) / Math.SQRT2;

    await openTable(page, 1234, 1);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await sendGeneral(page, 'bottom-1', 160, 660, 23);
    await control.click();

    await steps.step('wall-chosen', {
      description: 'The general has stepped to the left of the headquarters, to (160, 660), and the player has chosen the wall: 8 coins, reaching 200 units',
      verifications: [
        { spec: 'The wall control shows its price and is marked as chosen', check: async () => {
          await expect(control).toContainText('8');
          await expect(control).toHaveAttribute('data-armed', 'true');
        } },
        { spec: 'The reach circle around the general has a radius of 200', check: async () => {
          await expect(page.getByTestId('work-reach-bottom-1')).toHaveAttribute('r', '200');
          expect((await gameState(page)).generals[0]).toMatchObject({ x: 160, y: 660 });
        } }
      ]
    });

    await tapField(page, 300, 520);
    await page.getByTestId('general-bottom-1').click();
    await tapField(page, 223, 660);
    await advance(page, 99);

    await steps.step('wall-half-built', {
      description: 'The player taps up and to the right; the wall is marked out across the way to the headquarters and, 99 ticks later, half of it stands',
      verifications: [
        { spec: 'A wall runs from (160, 660) to (300, 520), 198 units, started at tick 23 and due at tick 221; it is 50% done', check: async () => {
          expect((await gameState(page)).works).toEqual([{ id: 'w1', seat: 'bottom-1', kind: 'wall', ax: 160, ay: 660, bx: 300, by: 520, startedAt: 23, doneAt: 221, health: 5 }]);
          await expect(wall).toHaveAttribute('aria-label', 'Wall being built, 50% done');
        } },
        { spec: 'It cost 8 coins: the purse shows 2, in red', check: async () => {
          await expect(purse).toHaveText('2');
          await expect(purse).toHaveClass(/short/);
        } }
      ]
    });

    await advance(page, 99);

    await steps.step('wall-finished', {
      description: 'At tick 221 the wall is finished: pale stone, where it was grey while going up',
      verifications: [
        { spec: 'The wall is done and the marking-out line is gone', check: async () => {
          await expect(wall).toHaveAttribute('data-done', 'true');
          await expect(wall.locator('.plan')).toHaveCount(0);
        } }
      ]
    });

    await advance(page, 964);

    await steps.step('zombie-follows-the-wall', {
      description: 'At tick 1185 a zombie that noticed the general from the far side of the wall cannot get through. It is working its way down the wall towards the nearer end',
      verifications: [
        { spec: 'One zombie is approaching (red eyes)', check: async () => {
          await expect(page.locator('[data-testid^="zombie-"][data-mood="approach"]')).toHaveCount(1);
          await expect(page.getByTestId('zombie-z5')).toHaveAttribute('data-mood', 'approach');
        } },
        { spec: 'It is against the wall, its centre 19 units from the wall\'s line, on the side away from the headquarters', check: async () => {
          const z = (await gameState(page)).zombies.find((x) => x.id === 'z5')!;
          expect(fromLine(z)).toBeGreaterThanOrEqual(19 - 1e-6);
          expect(fromLine(z)).toBeLessThan(20.5);
          expect(z.x - 160 + (z.y - 660)).toBeLessThan(0);
        } }
      ]
    });

    await advance(page, 104);

    await steps.step('zombie-comes-round', {
      description: 'It went round the end of the wall and at tick 1289 has reached the headquarters, 165 ticks after it first noticed its prey 89 units away',
      verifications: [
        { spec: 'The zombie is on the headquarters\' side of the wall, touching the headquarters and attacking', check: async () => {
          const z = (await gameState(page)).zombies.find((x) => x.id === 'z5')!;
          expect(z.x - 160 + (z.y - 660)).toBeGreaterThan(0);
          expect(Math.hypot(z.x - 223, z.y - 750)).toBeCloseTo(57, 6);
          await expect(page.getByTestId('zombie-z5')).toHaveAttribute('data-mood', 'attack');
        } },
        { spec: 'The headquarters has not been hit yet and no event was rejected', check: async () => {
          await expect(page.getByTestId('hq-bottom-1')).toHaveAttribute('data-health', '20');
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
