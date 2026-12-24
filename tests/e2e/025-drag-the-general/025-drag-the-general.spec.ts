import { test, expect, type CDPSession, type Page } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, tapField } from '../helpers/battle';

/** Fingers on the table at points given in world units. `touchStart` and `touchMove` name every finger that is down; `touchEnd` names the ones lifted. Each finger has its own id, as on a real touchscreen. */
async function finger(page: Page, cdp: CDPSession, type: 'touchStart' | 'touchMove' | 'touchEnd', fingers: { id: number; x: number; y: number }[]) {
  const box = (await page.getByTestId('board').boundingBox())!;
  await cdp.send('Input.dispatchTouchEvent', {
    type,
    touchPoints: fingers.map((f) => ({ id: f.id, x: box.x + (f.x / 1600) * box.width, y: box.y + (f.y / 900) * box.height }))
  });
}

const eventTypes = (page: Page) => page.evaluate(() => window.__TABLETOP__!.getEvents().map((e) => e.type));

test.describe('025 - Drag the general', () => {
  // The table is a touchscreen: this scenario drives it with fingers, which a mouse cannot stand in for (one pointer, and no drag held across a step).
  test.use({ hasTouch: true });

  test('a finger dragged from a general sends it where the finger is lifted; two players drag at once; a tap still chooses', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Drag the general',
      'A shortcut for the two taps: put a finger on your general, drag, and lift it where the general should go. While the finger is down a dashed line runs from the general to it. Every finger is followed by itself, so two players can drag their generals at the same moment. A touch that never leaves the general is still a tap and chooses it, and tap-then-tap works as before.'
    );

    const cdp = await page.context().newCDPSession(page);
    const mine = page.getByTestId('general-bottom-1');
    const theirs = page.getByTestId('general-left-1');

    await openTable(page);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-join-left-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await finger(page, cdp, 'touchStart', [{ id: 1, x: 223, y: 660 }]);
    await finger(page, cdp, 'touchMove', [{ id: 1, x: 400, y: 600 }]);

    await steps.step('dragging', {
      description: 'Two players are seated and the battle has begun. The bottom player has put a finger on their general and dragged it to (400, 600), and has not let go',
      verifications: [
        { spec: 'A line runs from the general of bottom-1 to the finger', check: async () => {
          await expect(page.getByTestId('general-aim-bottom-1')).toBeVisible();
          await expect(page.getByTestId('general-aim-bottom-1').locator('circle')).toHaveAttribute('cx', '400');
          await expect(page.getByTestId('general-aim-bottom-1').locator('circle')).toHaveAttribute('cy', '600');
        } },
        { spec: 'Nothing has been ordered yet, and the general is not marked as chosen', check: async () => {
          expect(await eventTypes(page)).toEqual(['game/created', 'seat/taken', 'seat/taken', 'game/started']);
          await expect(mine).toHaveAttribute('data-chosen', 'false');
        } }
      ]
    });

    await finger(page, cdp, 'touchStart', [{ id: 1, x: 400, y: 600 }, { id: 2, x: 240, y: 450 }]);
    await finger(page, cdp, 'touchMove', [{ id: 1, x: 523, y: 500 }, { id: 2, x: 420, y: 300 }]);

    await steps.step('two-drags-at-once', {
      description: 'The left player puts a finger on their own general and drags too, while the bottom player drags on to (523, 500)',
      verifications: [
        { spec: 'Each general has its own line, to its own player\'s finger', check: async () => {
          await expect(page.getByTestId('general-aim-bottom-1').locator('circle')).toHaveAttribute('cx', '523');
          await expect(page.getByTestId('general-aim-left-1').locator('circle')).toHaveAttribute('cx', '420');
          await expect(page.getByTestId('general-aim-left-1').locator('circle')).toHaveAttribute('cy', '300');
        } },
        { spec: 'Still nothing has been ordered', check: async () => {
          expect(await eventTypes(page)).toHaveLength(4);
        } }
      ]
    });

    await finger(page, cdp, 'touchEnd', [{ id: 1, x: 523, y: 500 }]);

    await steps.step('first-finger-lifted', {
      description: 'The bottom player lifts their finger: their general has its orders. The left player is still dragging',
      verifications: [
        { spec: 'The order is recorded for bottom-1 at (523, 500), stamped with tick 0', check: async () => {
          const events = await page.evaluate(() => window.__TABLETOP__!.getEvents());
          expect(events.at(-1)).toMatchObject({ type: 'general/ordered', payload: { seat: 'bottom-1', x: 523, y: 500, tick: 0 } });
        } },
        { spec: 'Its line is gone and a marker shows where it is going; it was never marked as chosen', check: async () => {
          await expect(page.getByTestId('general-aim-bottom-1')).toHaveCount(0);
          await expect(page.getByTestId('general-destination-bottom-1')).toBeVisible();
          await expect(mine).toHaveAttribute('data-chosen', 'false');
        } },
        { spec: 'The left player\'s line is still there', check: async () => {
          await expect(page.getByTestId('general-aim-left-1')).toBeVisible();
        } }
      ]
    });

    await finger(page, cdp, 'touchEnd', [{ id: 2, x: 420, y: 300 }]);
    await advance(page, 120);

    await steps.step('both-arrived', {
      description: 'The left player lifts their finger too. At tick 120 both generals stand where the fingers were lifted',
      verifications: [
        { spec: 'The general of bottom-1 is at (523, 500) and the general of left-1 at (420, 300)', check: async () => {
          const s = await gameState(page);
          expect(s.generals.find((g) => g.seat === 'bottom-1')).toMatchObject({ x: 523, y: 500 });
          expect(s.generals.find((g) => g.seat === 'left-1')).toMatchObject({ x: 420, y: 300 });
        } },
        { spec: 'Two orders were recorded, one for each seat', check: async () => {
          expect((await eventTypes(page)).filter((t) => t === 'general/ordered')).toHaveLength(2);
        } }
      ]
    });

    await finger(page, cdp, 'touchStart', [{ id: 3, x: 420, y: 300 }]);
    await finger(page, cdp, 'touchMove', [{ id: 3, x: 432, y: 308 }]);
    await finger(page, cdp, 'touchEnd', [{ id: 3, x: 432, y: 308 }]);
    await mine.click();

    await steps.step('taps-still-choose', {
      description: 'A finger that slips a little but is lifted while still on the general has ordered nothing. And the bottom player taps their general: it is chosen, as before',
      verifications: [
        { spec: 'The left general has no new orders', check: async () => {
          expect((await eventTypes(page)).filter((t) => t === 'general/ordered')).toHaveLength(2);
          await expect(page.getByTestId('general-destination-left-1')).toHaveCount(0);
        } },
        { spec: 'The bottom general shows the chosen ring', check: async () => {
          await expect(mine).toHaveAttribute('data-chosen', 'true');
          await expect(theirs).toHaveAttribute('data-chosen', 'false');
        } }
      ]
    });

    await tapField(page, 223, 660);
    await advance(page, 120);

    await steps.step('tap-then-tap', {
      description: 'The second tap, on the field, sends it home: tap-then-tap is untouched by the shortcut',
      verifications: [
        { spec: 'The general of bottom-1 is back at (223, 660)', check: async () => {
          expect((await gameState(page)).generals.find((g) => g.seat === 'bottom-1')).toMatchObject({ x: 223, y: 660 });
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
