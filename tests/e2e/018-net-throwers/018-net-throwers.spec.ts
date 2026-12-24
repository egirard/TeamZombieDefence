import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, sendGeneral, tapField } from '../helpers/battle';

test.describe('018 - Net-throwers', () => {
  test('a player posts a net-thrower, whose nets hold zombies where they stand', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Net-throwers',
      'A third defender. A net-thrower costs 6 coins and never leaves his post. He picks the nearest zombie within 140 units that is not already in a net and, 30 ticks later, throws: the zombie neither moves nor attacks for 60 ticks. A net does no harm, but it holds a zombie for an archer, a swordsman or a general, or simply keeps it off a headquarters.'
    );

    const control = page.getByTestId('seat-recruit-netter-bottom-1');
    const netter = page.getByTestId('defender-d1');
    const z3 = page.getByTestId('zombie-z3');

    await openTable(page, 1234, 1);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await sendGeneral(page, 'bottom-1', 620, 640, 140);
    await expect(control).toContainText('6');
    await control.click();
    await page.getByTestId('general-bottom-1').click();
    await tapField(page, 225, 660);

    await steps.step('net-thrower-posted', {
      description: 'The seat now offers a net-thrower for 6 coins. The player posts one at (620, 640) and sends the general home',
      verifications: [
        { spec: 'A net-thrower stands where the general stood, with the dotted circle of his throw (140 units) around him', check: async () => {
          expect((await gameState(page)).defenders).toMatchObject([{ id: 'd1', kind: 'netter', px: 620, py: 640 }]);
          await expect(netter).toHaveAttribute('data-kind', 'netter');
          await expect(page.getByTestId('range-d1')).toHaveAttribute('r', '140');
        } },
        { spec: 'He cost 6 coins: the purse shows 4', check: async () => {
          await expect(page.getByTestId('seat-purse-bottom-1')).toHaveText('4');
        } }
      ]
    });

    await advance(page, 75);

    await steps.step('net-thrower-picks-his-mark', {
      description: 'At tick 215 a zombie has wandered within his throw and he is swinging the net',
      verifications: [
        { spec: 'A dashed line runs from the net-thrower to his mark, zombie z3; the net is due at tick 245', check: async () => {
          await expect(netter).toHaveAttribute('data-aiming', 'true');
          await expect(page.getByTestId('aim-d1')).toBeVisible();
          expect((await gameState(page)).defenders[0]).toMatchObject({ quarry: 'z3', strikesAt: 245 });
        } },
        { spec: 'The zombie is free and walking', check: async () => {
          await expect(z3).toHaveAttribute('data-held', 'false');
        } }
      ]
    });

    await advance(page, 30);
    const netted = (await gameState(page)).zombies.find((z) => z.id === 'z3')!;

    await steps.step('zombie-netted', {
      description: 'At tick 245 the net lands: the zombie is caught, 118 units from the post',
      verifications: [
        { spec: 'The zombie is drawn under a net and will be held until tick 305', check: async () => {
          await expect(z3).toHaveAttribute('data-held', 'true');
          expect(netted.heldUntil).toBe(305);
          expect(netted.health).toBe(2);
        } },
        { spec: 'The net-thrower is looking for his next mark', check: async () => {
          expect((await gameState(page)).defenders[0]).toMatchObject({ quarry: null, strikesAt: 0, x: 620, y: 640 });
        } }
      ]
    });

    await advance(page, 59);

    await steps.step('held-fast', {
      description: 'At tick 304, the last tick of the net, the zombie has not moved, and the net-thrower is about to throw at another',
      verifications: [
        { spec: 'The netted zombie is exactly where it was caught', check: async () => {
          const z = (await gameState(page)).zombies.find((x) => x.id === 'z3')!;
          expect([z.x, z.y]).toEqual([netted.x, netted.y]);
          await expect(z3).toHaveAttribute('data-held', 'true');
        } },
        { spec: 'His next mark is zombie z5, due at tick 305', check: async () => {
          expect((await gameState(page)).defenders[0]).toMatchObject({ quarry: 'z5', strikesAt: 305 });
        } }
      ]
    });

    await advance(page, 10);

    await steps.step('net-gives', {
      description: 'At tick 314 the first net has given and its zombie walks again; the second zombie is in a net',
      verifications: [
        { spec: 'Zombie z3 is free and has moved', check: async () => {
          const z = (await gameState(page)).zombies.find((x) => x.id === 'z3')!;
          expect(z.heldUntil).toBe(0);
          expect(Math.hypot(z.x - netted.x, z.y - netted.y)).toBeGreaterThan(5);
          await expect(z3).toHaveAttribute('data-held', 'false');
        } },
        { spec: 'Zombie z5 is held until tick 365', check: async () => {
          await expect(page.getByTestId('zombie-z5')).toHaveAttribute('data-held', 'true');
          expect((await gameState(page)).zombies.find((x) => x.id === 'z5')!.heldUntil).toBe(365);
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
