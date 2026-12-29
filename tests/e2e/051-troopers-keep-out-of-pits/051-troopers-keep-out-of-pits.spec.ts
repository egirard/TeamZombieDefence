import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, orderGeneral } from '../helpers/battle';

type Work = { ax: number; ay: number; bx: number; by: number };
type At = { x: number; y: number };

test.describe('051 - Troopers keep out of pits', () => {
  test('a trooper after a zombie caught in a pit goes to the lip of the pit and strikes it from there', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Troopers keep out of pits',
      'A trooper keeps out of pits as a sentry does (scenario 050). He marches on the nearest zombie, and when that zombie is caught in a pit he does not march in after it: he goes to the lip, 2 units outside the edge of the trench, straight across from it, and strikes it from there, up to 30 units off where on open ground he reaches 25. This is the battle of scenarios 046 and 050: the first wave, a ditch digger digging round the hole, and the first zombie caught in his ditch at tick 378.'
    );

    const purse = page.getByTestId('seat-purse-bottom-1');
    const zombie = async (id: string) => (await gameState(page)).zombies.find((z) => z.id === id);
    const trooper = async () => (await gameState(page)).defenders.find((d) => d.kind === 'trooper')!;
    /** How far a point is from the line of a stretch. */
    const off = (p: At, w: Work) => {
      const l2 = (w.bx - w.ax) ** 2 + (w.by - w.ay) ** 2;
      const t = Math.min(1, Math.max(0, ((p.x - w.ax) * (w.bx - w.ax) + (p.y - w.ay) * (w.by - w.ay)) / l2));
      return Math.hypot(p.x - (w.ax + (w.bx - w.ax) * t), p.y - (w.ay + (w.by - w.ay) * t));
    };
    /** How far a point is from the line of the nearest stretch of ditch: 14 units or less is in the pit. */
    const fromDitch = async (p: At) => Math.min(...(await gameState(page)).works.map((w) => off(p, w)));

    // A battle of the first wave, with hunger, courage and pits as the game has them, and 30 coins to start with.
    await openTable(page, 1234, 1, undefined, false, true, 30, false, true, true);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await orderGeneral(page, 'bottom-1', 534, 588);
    await advance(page, 100);
    await page.getByTestId('seat-recruit-ditcher-bottom-1').click();
    await orderGeneral(page, 'bottom-1', 610, 150);
    await advance(page, 300);
    await page.getByTestId('seat-recruit-trooper-bottom-1').click();

    await steps.step('trooper-recruited', {
      description: 'Tick 400. A ditch digger recruited at tick 100 has dug seven stretches round the hole, and the first zombie walked into his ditch at tick 378. The general has gone round to the far side of the ditch and a trooper is recruited there, at (610, 150)',
      verifications: [
        { spec: 'z1 is caught in the pit: within 14 units of the line of the ditch, half sunk', check: async () => {
          expect(await zombie('z1')).toMatchObject({ mood: 'trapped', fell: 378, health: 2 });
          expect(await fromDitch((await zombie('z1'))!)).toBeLessThanOrEqual(14);
        } },
        { spec: 'The trooper stands on open ground with all 8 of his blows', check: async () => {
          expect((await gameState(page)).tick).toBe(400);
          expect(await trooper()).toMatchObject({ id: 'd2', x: 610, y: 150, supply: 8, health: 2 });
          expect(await fromDitch(await trooper())).toBeGreaterThan(14);
        } },
        { spec: 'The digger cost 5 coins and the trooper 3: the purse holds 22', check: async () => {
          await expect(purse).toHaveText('22');
        } }
      ]
    });

    await advance(page, 19);

    await steps.step('at-the-lip', {
      description: 'Tick 419. The caught zombie is the nearest to him, so he marched on it, and stopped at the lip of the pit at tick 417. He stands outside the trench, straight across from it, winding up his first blow',
      verifications: [
        { spec: 'He is 16 units from the line of the ditch: 2 outside its edge, and not in the pit', check: async () => {
          expect((await gameState(page)).tick).toBe(419);
          expect(await fromDitch(await trooper())).toBeCloseTo(16, 1);
        } },
        { spec: 'He is after z1, and his first blow is due at tick 422, 5 ticks after he got there', check: async () => {
          expect(await trooper()).toMatchObject({ quarry: 'z1', strikesAt: 422, supply: 8 });
        } },
        { spec: 'The zombie is more than the 25 units he reaches on open ground from him, and within the 30 he reaches from the lip', check: async () => {
          const d = await trooper();
          const z = (await zombie('z1'))!;
          const apart = Math.hypot(z.x - d.x, z.y - d.y);
          expect(apart).toBeGreaterThan(25);
          expect(apart).toBeLessThanOrEqual(30);
        } }
      ]
    });

    await advance(page, 3);

    await steps.step('struck-from-the-lip', {
      description: 'Tick 422. His first blow has landed, from the lip',
      verifications: [
        { spec: 'z1 has 1 health left of 2 and is still caught', check: async () => {
          expect(await zombie('z1')).toMatchObject({ mood: 'trapped', health: 1 });
        } },
        { spec: 'The blow took one from his supply, and he is still outside the pit', check: async () => {
          expect(await trooper()).toMatchObject({ quarry: 'z1', supply: 7, strikesAt: 427, health: 2 });
          expect(await fromDitch(await trooper())).toBeCloseTo(16, 1);
        } }
      ]
    });

    await advance(page, 5);

    await steps.step('struck-down', {
      description: 'Tick 427. The second blow has struck the zombie down in the pit',
      verifications: [
        { spec: 'z1 is gone and one zombie is defeated; its bounty of 2 makes the purse 24', check: async () => {
          const s = await gameState(page);
          expect(s.tick).toBe(427);
          expect(s.zombies.find((z) => z.id === 'z1')).toBeUndefined();
          expect(s.defeated).toBe(1);
          await expect(purse).toHaveText('24');
        } },
        { spec: 'The trooper did not set foot in the pit to do it: he is 16 units from the ditch, unhurt, with 6 blows left', check: async () => {
          expect(await trooper()).toMatchObject({ supply: 6, health: 2 });
          expect(await fromDitch(await trooper())).toBeCloseTo(16, 1);
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
