import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, orderGeneral } from '../helpers/battle';

type Work = { ax: number; ay: number; bx: number; by: number };
type At = { x: number; y: number };

test.describe('050 - Sentries keep out of pits', () => {
  test('a sentry after a zombie caught in a pit goes to the lip of the pit and strikes it from there', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Sentries keep out of pits',
      'A zombie caught in a pit strikes nobody, and a sentry no longer walks into the pit after it. He goes to the lip instead: 2 units outside the edge of the trench, straight across from the zombie, on his own side. From there he reaches it wherever it is across the trench, up to 30 units off where on open ground he reaches 25, and strikes it every 5 ticks as he always does. This is the battle of scenario 046: the first wave, a ditch digger digging round the hole, and the first zombie caught in his ditch at tick 378.'
    );

    const purse = page.getByTestId('seat-purse-bottom-1');
    const zombie = async (id: string) => (await gameState(page)).zombies.find((z) => z.id === id);
    const sentry = async () => (await gameState(page)).defenders.find((d) => d.kind === 'sentry')!;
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
    await page.getByTestId('seat-recruit-sentry-bottom-1').click();

    await steps.step('sentry-posted', {
      description: 'Tick 400. A ditch digger recruited at tick 100 has dug seven stretches round the hole, and the first zombie walked into his ditch at tick 378. The general has gone round to the far side of the ditch and a sentry is posted there, at (610, 150)',
      verifications: [
        { spec: 'z1 is caught in the pit: within 14 units of the line of the ditch, half sunk', check: async () => {
          expect(await zombie('z1')).toMatchObject({ mood: 'trapped', fell: 378, health: 2 });
          expect(await fromDitch((await zombie('z1'))!)).toBeLessThanOrEqual(14);
          await expect(page.getByTestId('zombie-z1')).toHaveAttribute('data-mood', 'trapped');
        } },
        { spec: 'The sentry stands at his post on open ground, 65 units from it, with all 24 of his blows', check: async () => {
          const s = await gameState(page);
          expect(s.tick).toBe(400);
          expect(await sentry()).toMatchObject({ id: 'd2', px: 610, py: 150, x: 610, y: 150, supply: 24, health: 4 });
          expect(await fromDitch(await sentry())).toBeGreaterThan(14);
        } },
        { spec: 'The digger and the sentry cost 5 coins each: the purse holds 20', check: async () => {
          await expect(purse).toHaveText('20');
        } }
      ]
    });

    await advance(page, 18);

    await steps.step('at-the-lip', {
      description: 'Tick 418. The sentry ran at the zombie and stopped at the lip of the pit at tick 416. He stands outside the trench, straight across from it, winding up his first blow',
      verifications: [
        { spec: 'He is 16 units from the line of the ditch: 2 outside its edge, and not in the pit', check: async () => {
          expect((await gameState(page)).tick).toBe(418);
          expect(await fromDitch(await sentry())).toBeCloseTo(16, 1);
        } },
        { spec: 'He is after z1, and his first blow is due at tick 421, 5 ticks after he got there', check: async () => {
          expect(await sentry()).toMatchObject({ quarry: 'z1', strikesAt: 421, supply: 24 });
        } },
        { spec: 'The zombie is on the far side of the trench from him: more than the 25 units he reaches on open ground, and within the 30 he reaches from the lip', check: async () => {
          const d = await sentry();
          const z = (await zombie('z1'))!;
          const apart = Math.hypot(z.x - d.x, z.y - d.y);
          expect(apart).toBeGreaterThan(25);
          expect(apart).toBeLessThanOrEqual(30);
        } }
      ]
    });

    await advance(page, 3);

    await steps.step('struck-from-the-lip', {
      description: 'Tick 421. His first blow has landed, from the lip',
      verifications: [
        { spec: 'z1 has 1 health left of 2 and is still caught', check: async () => {
          expect(await zombie('z1')).toMatchObject({ mood: 'trapped', health: 1 });
        } },
        { spec: 'The blow took one from his supply, and he is still outside the pit, keeping beside the zombie as it wanders', check: async () => {
          expect(await sentry()).toMatchObject({ quarry: 'z1', supply: 23, strikesAt: 426 });
          expect(await fromDitch(await sentry())).toBeCloseTo(16, 1);
        } },
        { spec: 'The caught zombie has not struck him: he has all 4 of his health', check: async () => {
          expect((await sentry()).health).toBe(4);
          await expect(page.getByTestId('wounds-d2')).toHaveCount(0);
        } }
      ]
    });

    await advance(page, 5);

    await steps.step('struck-down', {
      description: 'Tick 426. The second blow has struck the zombie down in the pit, where its death site is marked',
      verifications: [
        { spec: 'z1 is gone and one zombie is defeated; its bounty of 2 makes the purse 22', check: async () => {
          const s = await gameState(page);
          expect(s.tick).toBe(426);
          expect(s.zombies.find((z) => z.id === 'z1')).toBeUndefined();
          expect(s.defeated).toBe(1);
          await expect(purse).toHaveText('22');
        } },
        { spec: 'The sentry never set foot in the pit: he is 16 units from the ditch, unhurt, with 22 blows left', check: async () => {
          expect(await sentry()).toMatchObject({ supply: 22, health: 4 });
          expect(await fromDitch(await sentry())).toBeCloseTo(16, 1);
        } }
      ]
    });

    await advance(page, 24);

    await steps.step('back-at-his-post', {
      description: 'Tick 450. With nothing else in his circle the sentry has walked back to his post',
      verifications: [
        { spec: 'He stands at (610, 150) again, after nothing', check: async () => {
          const s = await gameState(page);
          expect(s.tick).toBe(450);
          expect(await sentry()).toMatchObject({ x: 610, y: 150, quarry: null, strikesAt: 0 });
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
