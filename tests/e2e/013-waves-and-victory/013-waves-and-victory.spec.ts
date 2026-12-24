import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, advanceUntilWon, gameState, openTable, tapField } from '../helpers/battle';

// Where the player sends the general, and on which tick, to run down the stragglers of the wave.
const HUNT: [tick: number, x: number, y: number][] = [
  [400, 700, 382], [440, 683, 412], [480, 668, 449], [520, 715, 445], [560, 719, 383], [600, 806, 447], [640, 862, 479],
  [680, 881, 569], [720, 726, 516], [800, 895, 113], [840, 919, 71], [880, 898, 98], [920, 873, 102]
];

test.describe('013 - Waves and victory', () => {
  test('zombies come in numbered waves and the team wins by clearing the last', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Waves and victory',
      'Zombies come out of the hole in waves, each larger and faster than the last, with a lull of 20 seconds between them; every seat shows which wave is out. When the last wave is out of the hole and no zombie is left standing, the team has won. A full battle has seven waves (154 zombies); this one was opened as a short battle of one wave (`?waves=1`), ten zombies, which one general can hunt down alone.'
    );

    const general = page.getByTestId('general-bottom-1');
    const wave = page.getByTestId('seat-wave-bottom-1');
    const tally = page.getByTestId('seat-tally-bottom-1');
    const send = async (x: number, y: number) => {
      await general.click();
      await tapField(page, x, y);
    };
    const advanceTo = async (tick: number) => advance(page, tick - (await gameState(page)).tick);

    await openTable(page, 1234, 1);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await send(800, 450);
    await advanceTo(100);

    await steps.step('first-wave-out', {
      description: 'The battle starts and the seat shows wave 1 of 1. The player sends their general to the hole',
      verifications: [
        { spec: 'The wave marker at the seat reads 1/1', check: async () => {
          await expect(wave).toHaveText('1/1');
        } },
        { spec: 'Three of the wave\'s ten zombies are out by tick 100', check: async () => {
          expect(await gameState(page)).toMatchObject({ wave: 1, waves: 1, emerged: 3, waveLeft: 7 });
        } }
      ]
    });

    for (const [tick, x, y] of HUNT) {
      await advanceTo(tick);
      await send(x, y);
    }
    await advanceTo(950);

    await steps.step('one-zombie-left', {
      description: 'The whole wave is out by tick 370. The general, caught once and back in action, hunts the stragglers: at tick 950 one is left',
      verifications: [
        { spec: 'All ten have emerged and nothing more is due from the hole', check: async () => {
          expect(await gameState(page)).toMatchObject({ emerged: 10, waveLeft: 0, nextEmergence: 0 });
        } },
        { spec: 'Nine are defeated and one zombie remains; the battle goes on', check: async () => {
          await expect(tally).toHaveText('9');
          await expect(page.locator('[data-testid^="zombie-"]')).toHaveCount(1);
          await expect(page.getByTestId('table')).toHaveAttribute('data-phase', 'playing');
        } }
      ]
    });

    await advanceUntilWon(page, 200);
    await page.evaluate(() => window.__TABLETOP__!.advance(100));

    await steps.step('battle-won', {
      description: 'At tick 953 the last zombie falls and the battle is won',
      verifications: [
        { spec: 'The battle is won and stopped at tick 953, however much more time passes', check: async () => {
          await expect(page.getByTestId('table')).toHaveAttribute('data-phase', 'won');
          await expect(page.getByTestId('table')).toHaveAttribute('data-tick', '953');
          expect((await gameState(page)).tick).toBe(953);
        } },
        { spec: 'No zombie is left, the tally shows all 10, and the field is framed in gold', check: async () => {
          await expect(page.locator('[data-testid^="zombie-"]')).toHaveCount(0);
          await expect(tally).toHaveText('10');
          await expect(page.getByTestId('victory')).toBeVisible();
        } },
        { spec: 'The headquarters still stands; the seat offers a new game, nothing more can be recruited and empty seats cannot be taken', check: async () => {
          await expect(page.getByTestId('hq-bottom-1')).toHaveAttribute('data-fallen', 'false');
          await expect(page.getByTestId('seat-again-bottom-1')).toBeVisible();
          await expect(page.locator('[data-testid^="seat-recruit-"]')).toHaveCount(0);
          await expect(page.getByTestId('seat-join-top-1')).toBeDisabled();
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    await page.getByTestId('seat-again-bottom-1').click();

    await steps.step('new-game', {
      description: 'The player asks for a new game: an empty table and a full battle of seven waves',
      verifications: [
        { spec: 'All four seats are free and the new game waits in the lobby with seven waves to come', check: async () => {
          await expect(page.locator('[data-testid^="seat-join-"]:enabled')).toHaveCount(4);
          const s = await gameState(page);
          expect(s.gameId).not.toBe('ABCDE');
          expect(s).toMatchObject({ phase: 'lobby', tick: 0, waves: 7, wave: 0 });
        } }
      ]
    });

    steps.generateDocs();
  });
});
