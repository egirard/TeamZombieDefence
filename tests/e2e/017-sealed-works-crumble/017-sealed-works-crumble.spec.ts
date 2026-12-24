import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, tapField } from '../helpers/battle';

test.describe('017 - Sealed works crumble', () => {
  test('three players wall in the hole, and the wall that would close the ring falls down as it is finished', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Sealed works crumble',
      'The zombies must always have a way from the hole to every headquarters. When a wall is finished the field is searched: if, with the walls already standing, some headquarters can no longer be reached, that wall crumbles at once and its rubble lies there for 10 seconds. Here three players (this scenario needs three purses) each raise one side of a triangle round the hole.'
    );

    // Each general walks to a corner of the triangle and raises a wall to the next corner.
    const plan = [
      { seat: 'bottom-1', corner: [705, 505], next: [895, 505], home: [225, 660] },
      { seat: 'left-1', corner: [800, 340], next: [705, 505], home: [240, 450] },
      { seat: 'right-1', corner: [895, 505], next: [800, 340], home: [1360, 450] }
    ] as const;

    await openTable(page, 1234, 1);
    for (const { seat } of plan) await page.getByTestId(`seat-join-${seat}`).click();
    await page.getByTestId('seat-start-bottom-1').click();
    for (const { seat, corner } of plan) {
      await page.getByTestId(`general-${seat}`).click();
      await tapField(page, corner[0], corner[1]);
    }
    await advance(page, 195);
    for (const { seat, next, home } of plan) {
      await page.getByTestId(`seat-work-wall-${seat}`).click();
      await tapField(page, next[0], next[1]);
      await page.getByTestId(`general-${seat}`).click();
      await tapField(page, home[0], home[1]);
    }

    await steps.step('ring-marked-out', {
      description: 'At tick 195 three generals stand at the corners of a triangle round the hole. Each player starts a wall to the next corner and sends their general home',
      verifications: [
        { spec: 'Three walls are marked out, one from each seat, each 190 units long', check: async () => {
          const s = await gameState(page);
          expect(s.works.map((w) => [w.id, w.seat, w.kind])).toEqual([['w1', 'bottom-1', 'wall'], ['w2', 'left-1', 'wall'], ['w3', 'right-1', 'wall']]);
          for (const w of s.works) expect(Math.round(Math.hypot(w.bx - w.ax, w.by - w.ay))).toBe(190);
        } },
        { spec: 'The bottom wall will be finished at tick 385 and the other two at tick 386', check: async () => {
          expect((await gameState(page)).works.map((w) => w.doneAt)).toEqual([385, 386, 386]);
        } }
      ]
    });

    await advance(page, 190);

    await steps.step('ring-almost-closed', {
      description: 'At tick 385 the bottom wall is finished and the other two are a tick from meeting at the top',
      verifications: [
        { spec: 'One wall stands; two are still going up', check: async () => {
          await expect(page.getByTestId('work-w1')).toHaveAttribute('data-done', 'true');
          await expect(page.getByTestId('work-w2')).toHaveAttribute('data-done', 'false');
          await expect(page.getByTestId('work-w3')).toHaveAttribute('data-done', 'false');
        } },
        { spec: 'Nothing has crumbled', check: async () => {
          await expect(page.locator('[data-testid^="rubble-"]')).toHaveCount(0);
        } }
      ]
    });

    await advance(page, 1);

    await steps.step('closing-wall-crumbles', {
      description: 'At tick 386 both are finished. Together with the bottom wall they would shut the zombies in, so the first of them to be checked, the left player\'s, falls down',
      verifications: [
        { spec: 'The left player\'s wall is gone and rubble lies along its line', check: async () => {
          await expect(page.getByTestId('work-w2')).toHaveCount(0);
          await expect(page.getByTestId('rubble-w2')).toBeVisible();
          expect((await gameState(page)).rubble).toEqual([{ id: 'w2', seat: 'left-1', ax: 800, ay: 340, bx: 705, by: 505, at: 386 }]);
        } },
        { spec: 'The other two walls stand, finished, and leave the left side open', check: async () => {
          expect((await gameState(page)).works.map((w) => w.id)).toEqual(['w1', 'w3']);
          await expect(page.getByTestId('work-w1')).toHaveAttribute('data-done', 'true');
          await expect(page.getByTestId('work-w3')).toHaveAttribute('data-done', 'true');
        } },
        { spec: 'The coins spent on it are not given back: no purse grew on this tick', check: async () => {
          const s = await gameState(page);
          expect(new Set(Object.values(s.purses)).size).toBe(1);
        } }
      ]
    });

    await advance(page, 100);

    await steps.step('rubble-cleared', {
      description: 'Ten seconds later (tick 486) the rubble is gone and the battle goes on round two walls',
      verifications: [
        { spec: 'No rubble is left on the field or in the game', check: async () => {
          await expect(page.locator('[data-testid^="rubble-"]')).toHaveCount(0);
          expect((await gameState(page)).rubble).toEqual([]);
        } },
        { spec: 'Two walls stand, the battle is being played and no event was rejected', check: async () => {
          const s = await gameState(page);
          expect(s.works).toHaveLength(2);
          expect(s.phase).toBe('playing');
          expect(s.diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
