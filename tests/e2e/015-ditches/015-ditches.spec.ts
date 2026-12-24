import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, sendGeneral, tapField } from '../helpers/battle';

test.describe('015 - Ditches', () => {
  test('a general has a ditch dug, and zombies that walk into it are slowed', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Ditches',
      'The first of the works. A seat chooses the ditch at its rail and taps the field: for 5 coins a ditch is started from where its general stands towards the tap, up to 260 units long. It is dug at 2 units a tick and does nothing until it is finished; after that a zombie in it moves at 0.4 of its speed. The seat\'s rail now has two rows: what the seat has, and under it what the seat can do.'
    );

    const control = page.getByTestId('seat-work-ditch-bottom-1');
    const purse = page.getByTestId('seat-purse-bottom-1');
    const ditch = page.getByTestId('work-w1');

    await openTable(page, 1234, 1);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await sendGeneral(page, 'bottom-1', 680, 680, 155);

    await steps.step('ditch-on-offer', {
      description: 'The general has walked out to (680, 680). Beside the defenders, the seat offers a ditch for 5 coins',
      verifications: [
        { spec: 'The ditch control shows its price and can be used', check: async () => {
          await expect(control).toContainText('5');
          await expect(control).toHaveAttribute('aria-disabled', 'false');
          await expect(control).toHaveAttribute('data-armed', 'false');
        } },
        { spec: 'The general stands at (680, 680) and no work is on the field', check: async () => {
          const s = await gameState(page);
          expect(s.generals[0]).toMatchObject({ x: 680, y: 680 });
          expect(s.works).toEqual([]);
        } }
      ]
    });

    await control.click();

    await steps.step('ditch-chosen', {
      description: 'The player taps the ditch. The control lights up and a circle around the general shows how far a ditch can reach: 260 units',
      verifications: [
        { spec: 'The control is marked as chosen', check: async () => {
          await expect(control).toHaveAttribute('data-armed', 'true');
          await expect(control).toHaveAttribute('aria-pressed', 'true');
        } },
        { spec: 'The reach circle is drawn around the general; nothing has been paid or started yet', check: async () => {
          await expect(page.getByTestId('work-reach-bottom-1')).toHaveAttribute('r', '260');
          await expect(purse).toHaveText('10');
          expect((await gameState(page)).works).toEqual([]);
        } }
      ]
    });

    await tapField(page, 680, 480);
    await page.getByTestId('general-bottom-1').click();
    await tapField(page, 223, 660);

    await steps.step('ditch-started', {
      description: 'The player taps the field 200 units up from the general. The ditch is marked out and paid for, and the general is sent home',
      verifications: [
        { spec: 'A ditch runs from (680, 680) to (680, 480); it was started at tick 155 and will be finished at tick 255', check: async () => {
          expect((await gameState(page)).works).toEqual([{ id: 'w1', seat: 'bottom-1', kind: 'ditch', ax: 680, ay: 680, bx: 680, by: 480, startedAt: 155, doneAt: 255, health: 3 }]);
          await expect(ditch).toHaveAttribute('data-done', 'false');
        } },
        { spec: 'It cost 5 coins, and the control and the reach circle are back to rest', check: async () => {
          await expect(purse).toHaveText('5');
          await expect(control).toHaveAttribute('data-armed', 'false');
          await expect(page.getByTestId('work-reach-bottom-1')).toHaveCount(0);
        } }
      ]
    });

    await advance(page, 50);

    await steps.step('ditch-half-dug', {
      description: 'Fifty ticks later half of it is dug, from the end where the general stood',
      verifications: [
        { spec: 'The ditch is 50% done and not yet finished', check: async () => {
          await expect(ditch).toHaveAttribute('aria-label', 'Ditch being dug, 50% done');
          await expect(ditch).toHaveAttribute('data-done', 'false');
        } }
      ]
    });

    await advance(page, 50);

    await steps.step('ditch-finished', {
      description: 'At tick 255 the ditch is finished',
      verifications: [
        { spec: 'The ditch is done: its banks are lighter and the marking-out line is gone', check: async () => {
          await expect(ditch).toHaveAttribute('data-done', 'true');
          await expect(ditch.locator('.plan')).toHaveCount(0);
        } }
      ]
    });

    await advance(page, 35);
    const before = await gameState(page);
    await advance(page, 10);

    await steps.step('zombie-slowed', {
      description: 'At tick 300 two wandering zombies are in the ditch near its far end, and crawling',
      verifications: [
        { spec: 'In the last 10 ticks a zombie in the ditch (z5) moved 4.8 units, 0.48 a tick, while one in the open (z2) moved 12', check: async () => {
          const after = await gameState(page);
          const moved = (id: string) => {
            const a = before.zombies.find((z) => z.id === id)!;
            const b = after.zombies.find((z) => z.id === id)!;
            return Math.hypot(b.x - a.x, b.y - a.y);
          };
          expect(moved('z5')).toBeCloseTo(4.8, 6);
          expect(moved('z2')).toBeCloseTo(12, 6);
        } },
        { spec: 'The slowed zombie is within 14 units of the ditch\'s line', check: async () => {
          const z = (await gameState(page)).zombies.find((x) => x.id === 'z5')!;
          expect(Math.abs(z.x - 680)).toBeLessThanOrEqual(14);
          expect(z.y).toBeGreaterThan(480);
          expect(z.y).toBeLessThan(680);
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
