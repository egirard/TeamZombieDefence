import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable } from '../helpers/battle';

test.describe('026 - Pause and abandon', () => {
  test('any seat pauses and restarts the battle; giving it up is asked again at the seat that asked', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Pause and abandon',
      'Every seat has a pause control during the battle. Paused, nothing moves and no orders are taken; a pause sign lies over the field, and every seat can let the battle run again or give it up. Giving up is a consequential tap on a table where touches go astray, so the seat that taps the flag is asked again, at that seat only: yes or no. An abandoned battle is over, with no winner, and the seats offer a new game.'
    );

    const table = page.getByTestId('table');
    const places = async () => (await gameState(page)).zombies.map((z) => [z.id, z.x, z.y]);

    await openTable(page);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-join-left-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await advance(page, 60);

    await steps.step('battle-running', {
      description: 'Two players are in a battle, at tick 60. Each seat has a pause control at the end of its controls',
      verifications: [
        { spec: 'Both taken seats show a pause control; nothing says the battle is paused', check: async () => {
          await expect(page.getByTestId('seat-pause-bottom-1')).toBeVisible();
          await expect(page.getByTestId('seat-pause-left-1')).toBeVisible();
          await expect(page.getByTestId('paused')).toHaveCount(0);
          expect((await gameState(page)).paused).toBe(false);
        } }
      ]
    });

    await page.getByTestId('seat-pause-left-1').click();
    const before = await places();
    await page.evaluate(() => window.__TABLETOP__!.advance(50));
    await page.getByTestId('general-bottom-1').click({ force: true });

    await steps.step('paused', {
      description: 'The left player pauses. Five seconds of clock are then asked for and the bottom player taps their general: nothing happens',
      verifications: [
        { spec: 'The pause was recorded for left-1 at tick 60 and a pause sign lies over the field', check: async () => {
          const events = await page.evaluate(() => window.__TABLETOP__!.getEvents());
          expect(events.find((e) => e.type === 'game/paused')).toMatchObject({ payload: { seat: 'left-1', tick: 60 } });
          await expect(page.getByTestId('paused')).toBeVisible();
        } },
        { spec: 'The battle is still at tick 60 and every zombie is where it was', check: async () => {
          await expect(table).toHaveAttribute('data-tick', '60');
          expect((await gameState(page)).tick).toBe(60);
          expect(await places()).toEqual(before);
        } },
        { spec: 'The general cannot be chosen, and no seat offers recruits, works or pause', check: async () => {
          await expect(page.getByTestId('general-bottom-1')).toHaveAttribute('aria-disabled', 'true');
          await expect(page.getByTestId('general-bottom-1')).toHaveAttribute('data-chosen', 'false');
          await expect(page.locator('[data-testid^="seat-recruit-"], [data-testid^="seat-work-"], [data-testid^="seat-pause-"]')).toHaveCount(0);
        } },
        { spec: 'Both seats, not only the one that paused, can carry on or give up', check: async () => {
          for (const seat of ['bottom-1', 'left-1']) {
            await expect(page.getByTestId(`seat-resume-${seat}`)).toBeVisible();
            await expect(page.getByTestId(`seat-abandon-${seat}`)).toBeVisible();
          }
        } }
      ]
    });

    await page.getByTestId('seat-resume-bottom-1').click();
    await advance(page, 40);

    await steps.step('running-again', {
      description: 'The bottom player lets the battle run again; 40 ticks later it is at tick 100, as if it had never stopped',
      verifications: [
        { spec: 'The battle is at tick 100 and the zombies have moved on', check: async () => {
          expect((await gameState(page)).tick).toBe(100);
          expect(await places()).not.toEqual(before);
        } },
        { spec: 'The pause sign is gone and the seats have their controls back', check: async () => {
          await expect(page.getByTestId('paused')).toHaveCount(0);
          await expect(page.getByTestId('seat-recruit-swordsman-bottom-1')).toBeVisible();
          await expect(page.getByTestId('seat-pause-left-1')).toBeVisible();
        } }
      ]
    });

    await page.getByTestId('seat-pause-bottom-1').click();
    await page.getByTestId('seat-abandon-bottom-1').click();

    await steps.step('asked-to-confirm', {
      description: 'The bottom player pauses and taps the flag to give the battle up. Their own seat asks: really?',
      verifications: [
        { spec: 'The bottom seat shows the question with a yes and a no, and nothing else to tap', check: async () => {
          await expect(page.getByTestId('seat-abandon-asking-bottom-1')).toBeVisible();
          await expect(page.getByTestId('seat-abandon-yes-bottom-1')).toBeVisible();
          await expect(page.getByTestId('seat-abandon-no-bottom-1')).toBeVisible();
          await expect(page.getByTestId('seat-resume-bottom-1')).toHaveCount(0);
        } },
        { spec: 'The left seat is not asked: it can still carry on, or ask for itself', check: async () => {
          await expect(page.getByTestId('seat-resume-left-1')).toBeVisible();
          await expect(page.getByTestId('seat-abandon-left-1')).toBeVisible();
          await expect(page.getByTestId('seat-abandon-yes-left-1')).toHaveCount(0);
        } },
        { spec: 'Nothing has been given up: the battle is paused at tick 100', check: async () => {
          expect(await gameState(page)).toMatchObject({ phase: 'playing', paused: true, tick: 100 });
        } }
      ]
    });

    await page.getByTestId('seat-abandon-no-bottom-1').click();

    await steps.step('answered-no', {
      description: 'The bottom player answers no: the question is withdrawn and the battle is still theirs to carry on',
      verifications: [
        { spec: 'The bottom seat offers carry on and the flag again', check: async () => {
          await expect(page.getByTestId('seat-resume-bottom-1')).toBeVisible();
          await expect(page.getByTestId('seat-abandon-bottom-1')).toBeVisible();
          await expect(page.getByTestId('seat-abandon-yes-bottom-1')).toHaveCount(0);
        } },
        { spec: 'The battle is still paused, not abandoned', check: async () => {
          expect(await gameState(page)).toMatchObject({ phase: 'playing', paused: true });
        } }
      ]
    });

    await page.getByTestId('seat-abandon-bottom-1').click();
    await page.getByTestId('seat-abandon-yes-bottom-1').click();

    await steps.step('abandoned', {
      description: 'The bottom player taps the flag again and answers yes: the battle is abandoned',
      verifications: [
        { spec: 'The battle is over at tick 100, abandoned, recorded for bottom-1', check: async () => {
          await expect(table).toHaveAttribute('data-phase', 'abandoned');
          const events = await page.evaluate(() => window.__TABLETOP__!.getEvents());
          expect(events.at(-1)).toMatchObject({ type: 'game/abandoned', payload: { seat: 'bottom-1', tick: 100 } });
        } },
        { spec: 'The field is greyed over; no headquarters fell', check: async () => {
          await expect(page.getByTestId('abandoned')).toBeVisible();
          await expect(page.getByTestId('defeat')).toHaveCount(0);
          expect((await gameState(page)).hqs.every((h) => h.health === 20)).toBe(true);
        } },
        { spec: 'Both seats are offered a new game; empty seats can no longer be taken', check: async () => {
          await expect(page.getByTestId('seat-again-bottom-1')).toBeVisible();
          await expect(page.getByTestId('seat-again-left-1')).toBeVisible();
          await expect(page.getByTestId('seat-join-top-1')).toBeDisabled();
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    await page.getByTestId('seat-again-left-1').click();

    await steps.step('new-game', {
      description: 'The left player asks for a new game and the table is cleared',
      verifications: [
        { spec: 'All four seats are free to take; a different game waits in the lobby', check: async () => {
          await expect(page.locator('[data-testid^="seat-join-"]:enabled')).toHaveCount(4);
          const s = await gameState(page);
          expect(s.gameId).not.toBe('ABCDE');
          expect(s).toMatchObject({ phase: 'lobby', paused: false, tick: 0 });
        } }
      ]
    });

    steps.generateDocs();
  });
});
