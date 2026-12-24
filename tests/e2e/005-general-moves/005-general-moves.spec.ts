import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, tapField } from '../helpers/battle';

test.describe('005 - General moves', () => {
  test('a player chooses their general with one tap and sends it across the field with another', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'General moves',
      'Each player has a general beside their headquarters. During the battle the player taps the general to choose it, then taps the field; the general walks there in a straight line.'
    );

    await openTable(page);
    await page.getByTestId('seat-join-bottom-1').click();

    await steps.step('general-beside-hq', {
      description: 'A seated player has a general beside their headquarters, in their colour',
      verifications: [
        { spec: 'The general of bottom-1 stands 90 units in front of the headquarters', check: async () => {
          await expect(page.getByTestId('general-bottom-1')).toBeVisible();
          expect((await gameState(page)).generals).toEqual([{ seat: 'bottom-1', x: 223, y: 660, tx: 223, ty: 660, strikesAt: 0, outUntil: 0 }]);
        } },
        { spec: 'Before the battle it cannot be chosen', check: async () => {
          await expect(page.getByTestId('general-bottom-1')).toHaveAttribute('aria-disabled', 'true');
          await page.getByTestId('general-bottom-1').click({ force: true });
          await expect(page.getByTestId('general-bottom-1')).toHaveAttribute('data-chosen', 'false');
        } }
      ]
    });

    await page.getByTestId('seat-start-bottom-1').click();
    await page.getByTestId('general-bottom-1').click();

    await steps.step('general-chosen', {
      description: 'The battle starts and the player taps their general: it is marked as chosen',
      verifications: [
        { spec: 'The general shows the chosen ring', check: async () => {
          await expect(page.getByTestId('general-bottom-1')).toHaveAttribute('data-chosen', 'true');
        } },
        { spec: 'Choosing is not a command: the general has no orders and nothing was recorded', check: async () => {
          const s = await gameState(page);
          expect(s.generals[0]).toMatchObject({ tx: 223, ty: 660 });
          const events = await page.evaluate(() => window.__TABLETOP__!.getEvents());
          expect(events.map((e) => e.type)).toEqual(['game/created', 'seat/taken', 'game/started']);
        } }
      ]
    });

    await tapField(page, 523, 500);

    await steps.step('general-ordered', {
      description: 'The player taps the field and the general has its orders',
      verifications: [
        { spec: 'The order is recorded for bottom-1 at the tapped point, stamped with tick 0', check: async () => {
          const events = await page.evaluate(() => window.__TABLETOP__!.getEvents());
          expect(events.at(-1)).toMatchObject({ type: 'general/ordered', payload: { seat: 'bottom-1', x: 523, y: 500, tick: 0 } });
        } },
        { spec: 'A marker shows where the general is going', check: async () => {
          await expect(page.getByTestId('general-destination-bottom-1')).toBeVisible();
        } },
        { spec: 'The general is no longer chosen and has not moved yet', check: async () => {
          await expect(page.getByTestId('general-bottom-1')).toHaveAttribute('data-chosen', 'false');
          expect((await gameState(page)).generals[0]).toMatchObject({ x: 223, y: 660 });
        } }
      ]
    });

    await advance(page, 50);

    await steps.step('general-on-the-way', {
      description: 'Five seconds later (tick 50) the general is part of the way there',
      verifications: [
        { spec: 'It has walked 150 units (3 a tick) along the straight line to the marker', check: async () => {
          const g = (await gameState(page)).generals[0];
          expect(Math.hypot(g.x - 223, g.y - 660)).toBeCloseTo(150, 6);
          expect((g.x - 223) / (g.y - 660)).toBeCloseTo(300 / -160, 6);
        } },
        { spec: 'The marker is still shown', check: async () => {
          await expect(page.getByTestId('general-destination-bottom-1')).toBeVisible();
        } }
      ]
    });

    await advance(page, 70);

    await steps.step('general-arrived', {
      description: 'By tick 120 the general has arrived and stands at the tapped point',
      verifications: [
        { spec: 'The general is exactly at (523, 500)', check: async () => {
          expect((await gameState(page)).generals[0]).toEqual({ seat: 'bottom-1', x: 523, y: 500, tx: 523, ty: 500, strikesAt: 0, outUntil: 0 });
        } },
        { spec: 'The marker is gone', check: async () => {
          await expect(page.getByTestId('general-destination-bottom-1')).toHaveCount(0);
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
