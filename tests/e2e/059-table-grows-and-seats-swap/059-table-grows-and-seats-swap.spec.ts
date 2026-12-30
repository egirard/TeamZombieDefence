import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState } from '../helpers/battle';

test.describe('059 - The table grows and seats swap', () => {
  test('a table opens with four seats, becomes one of six when a long edge is sat at, and a player there moves to the other place on that side', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'The table grows and seats swap',
      'A table opens with four seats and nothing to choose about them. While only the short edges are sat at it stays at four. When a seat on a long edge is taken, a second place opens on each long edge: six seats, and nobody has moved. A player on a long edge may move to the other place on that side while it is free and the battle has not begun; headquarters, general and purse go along.'
    );

    await page.goto('/table/?new=1&gameId=ABCDE&seed=1234&clock=manual&waves=1&research=off');

    await steps.step('four-seats', {
      description: 'The table as it opens: four seats, and at the hole only the control that says how big the screen is',
      verifications: [
        { spec: 'There are four seats, one on each edge, all free', check: async () => {
          await expect(page.locator('[data-testid^="seat-join-"]')).toHaveCount(4);
        } },
        { spec: 'No control offers to lay the table for six', check: async () => {
          await expect(page.getByTestId('seats-toggle')).toHaveCount(0);
          await expect(page.getByTestId('screen-size')).toBeVisible();
        } }
      ]
    });

    await page.getByTestId('seat-join-left-1').click();

    await steps.step('short-edge-taken', {
      description: 'A player sits at a short edge: the table stays at four',
      verifications: [
        { spec: 'Four seat rails, one taken', check: async () => {
          await expect(page.locator('[data-testid^="seat-rail-"]')).toHaveCount(4);
          await expect(page.getByTestId('seat-rail-left-1')).toHaveAttribute('data-taken', 'true');
        } },
        { spec: 'A short edge has one place: no swap is offered there', check: async () => {
          await expect(page.getByTestId('seat-swap-left-1')).toHaveCount(0);
        } }
      ]
    });

    await page.getByTestId('seat-join-top-1').click();

    await steps.step('long-edge-taken', {
      description: 'A player sits at the top edge: a second place opens on each long edge, and the player is offered the other place on their side',
      verifications: [
        { spec: 'Six seat rails: two on the top edge and two on the bottom', check: async () => {
          await expect(page.locator('[data-testid^="seat-rail-"]')).toHaveCount(6);
          await expect(page.getByTestId('seat-join-top-2')).toBeVisible();
          await expect(page.getByTestId('seat-join-bottom-2')).toBeVisible();
        } },
        { spec: 'Nobody moved: the two headquarters are where they were raised', check: async () => {
          const state = await gameState(page);
          expect(state.hqs.map((h) => [h.seat, h.x, h.y])).toEqual([['left-1', 150, 450], ['top-1', 1377, 150]]);
        } },
        { spec: 'The player at the top is offered a swap', check: async () => {
          await expect(page.getByTestId('seat-swap-top-1')).toBeVisible();
        } }
      ]
    });

    await page.getByTestId('seat-swap-top-1').click();

    await steps.step('swapped', {
      description: 'The player taps the swap: they sit at the other place on the top edge, with their headquarters, general and coins',
      verifications: [
        { spec: 'The second place on the top edge is taken and the first is free again', check: async () => {
          await expect(page.getByTestId('seat-rail-top-2')).toHaveAttribute('data-taken', 'true');
          await expect(page.getByTestId('seat-join-top-1')).toBeVisible();
        } },
        { spec: 'The headquarters stands in front of the new place, as far from the hole as before, with its general and 10 coins', check: async () => {
          const state = await gameState(page);
          expect(state.hqs.map((h) => [h.seat, h.x, h.y])).toEqual([['left-1', 150, 450], ['top-2', 223, 150]]);
          expect(state.generals.map((g) => g.seat)).toEqual(['left-1', 'top-2']);
          expect(state.purses).toEqual({ 'left-1': 10, 'top-2': 10 });
        } },
        { spec: 'The swap is offered again, back the other way', check: async () => {
          await expect(page.getByTestId('seat-swap-top-2')).toBeVisible();
        } }
      ]
    });

    await page.getByTestId('seat-join-top-1').click();

    await steps.step('other-place-taken', {
      description: 'Another player takes the place that was left: with both places on the top edge taken, neither is offered a swap',
      verifications: [
        { spec: 'Both places on the top edge are taken', check: async () => {
          await expect(page.getByTestId('seat-rail-top-1')).toHaveAttribute('data-taken', 'true');
          await expect(page.getByTestId('seat-rail-top-2')).toHaveAttribute('data-taken', 'true');
        } },
        { spec: 'No swap at either', check: async () => {
          await expect(page.locator('[data-testid^="seat-swap-"]')).toHaveCount(0);
        } }
      ]
    });

    await page.getByTestId('seat-join-bottom-2').click();
    await expect(page.getByTestId('seat-swap-bottom-2')).toBeVisible();
    await page.getByTestId('seat-start-bottom-2').click();
    await advance(page, 60);

    await steps.step('battle-begun', {
      description: 'A fourth player sits at the bottom edge with a free place beside them and starts the battle: once it has begun nobody changes places',
      verifications: [
        { spec: 'The battle is running with four seats taken of six', check: async () => {
          const state = await gameState(page);
          expect(state.phase).toBe('playing');
          expect(state.seats.filter((s) => s.uid).map((s) => s.id)).toEqual(['bottom-2', 'top-1', 'top-2', 'left-1']);
        } },
        { spec: 'No swap is offered, though the place beside the bottom player is free', check: async () => {
          await expect(page.getByTestId('seat-join-bottom-1')).toBeVisible();
          await expect(page.locator('[data-testid^="seat-swap-"]')).toHaveCount(0);
        } },
        { spec: 'Nothing was refused', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
