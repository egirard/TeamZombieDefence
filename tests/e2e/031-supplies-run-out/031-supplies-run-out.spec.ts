import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, sendGeneral, tapField } from '../helpers/battle';

test.describe('031 - Supplies run out', () => {
  test('a net-thrower throws his eight nets, his supply ring running down, and then leaves the field', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Supplies run out',
      'No defender lasts for ever. Each has a supply that every use takes one from: a swordsman 24 blows, an archer 20 arrows, a net-thrower 8 nets, a flamethrower 30 bursts. Once he has used some, a pale ring close about him shows what is left. With the last of it he leaves the field, and the player must post another.'
    );

    const netter = page.getByTestId('defender-d1');
    const ring = page.getByTestId('supply-d1');
    const held = (s: Awaited<ReturnType<typeof gameState>>) => s.zombies.filter((z) => z.heldUntil > s.tick).map((z) => z.id);

    await openTable(page);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await sendGeneral(page, 'bottom-1', 620, 640, 140);
    await page.getByTestId('seat-recruit-netter-bottom-1').click();
    await page.getByTestId('general-bottom-1').click();
    await tapField(page, 223, 660);

    await steps.step('fresh-net-thrower', {
      description: 'A net-thrower has just been posted at (620, 640) and the general sent home. He has thrown nothing yet',
      verifications: [
        { spec: 'He carries 8 nets', check: async () => {
          expect((await gameState(page)).defenders).toMatchObject([{ id: 'd1', kind: 'netter', supply: 8 }]);
        } },
        { spec: 'A defender with his full supply wears no ring', check: async () => {
          await expect(netter).toBeVisible();
          await expect(ring).toHaveCount(0);
        } }
      ]
    });

    await advance(page, 105);

    await steps.step('first-net-thrown', {
      description: 'Tick 245: he has thrown his first net. A pale ring appears about him, with a gap where the net was',
      verifications: [
        { spec: 'A zombie is held in the net, and 7 nets are left', check: async () => {
          const s = await gameState(page);
          expect(held(s)).toEqual(['z3']);
          expect(s.defenders[0].supply).toBe(7);
        } },
        { spec: 'The supply ring is drawn and says 7', check: async () => {
          await expect(ring).toBeVisible();
          await expect(ring).toHaveAttribute('data-supply', '7');
        } }
      ]
    });

    await advance(page, 364);

    await steps.step('one-net-left', {
      description: 'Tick 609: seven nets thrown. The ring is down to an eighth',
      verifications: [
        { spec: 'One net is left', check: async () => {
          expect((await gameState(page)).defenders[0].supply).toBe(1);
          await expect(ring).toHaveAttribute('data-supply', '1');
        } },
        { spec: 'He is still at his post, and two zombies stand in his nets', check: async () => {
          const s = await gameState(page);
          expect(s.defenders[0]).toMatchObject({ x: 620, y: 640 });
          expect(held(s)).toEqual(['z5', 'z6']);
        } }
      ]
    });

    await advance(page, 52);

    await steps.step('spent-and-gone', {
      description: 'Tick 661: he throws his last net and leaves the field. The zombie it caught is still held',
      verifications: [
        { spec: 'There is no defender on the field, and nothing is drawn where he stood', check: async () => {
          expect((await gameState(page)).defenders).toEqual([]);
          await expect(netter).toHaveCount(0);
          await expect(ring).toHaveCount(0);
          await expect(page.getByTestId('range-d1')).toHaveCount(0);
        } },
        { spec: 'The last net landed: zombie z5 is held until tick 721', check: async () => {
          const s = await gameState(page);
          expect(s.zombies.find((z) => z.id === 'z5')!.heldUntil).toBe(721);
        } },
        { spec: 'The seat can post another: the net-thrower control is still there', check: async () => {
          await expect(page.getByTestId('seat-recruit-netter-bottom-1')).toBeVisible();
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
