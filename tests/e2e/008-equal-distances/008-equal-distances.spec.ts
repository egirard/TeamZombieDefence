import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { gameState } from '../helpers/battle';

const SEATS = ['bottom-1', 'right-1', 'top-1', 'left-1'];

test.describe('008 - Equal distances', () => {
  test('every seat and its headquarters is the same distance from the hole', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Equal distances',
      'The field is wider than it is tall, so a headquarters at the middle of a long edge would be less than half as far from the hole as one on a short edge. The seats on the long edges are therefore part-way along them, each to its own player\'s left, and all four headquarters stand 650 units from the hole.'
    );

    const centre = async (testId: string) => {
      const box = (await page.getByTestId(testId).boundingBox())!;
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    };

    await page.goto('/table/?new=1&gameId=ABCDE&seed=1234&seats=4');

    await steps.step('long-edge-seats-off-centre', {
      description: 'On the empty table the bottom seat is towards the left and the top seat towards the right; the side seats are at the middle of their edges',
      verifications: [
        { spec: 'The bottom seat is 223 of 1600 units along its edge (268 px of 1920) and the top seat mirrors it (1652 px)', check: async () => {
          expect((await centre('seat-join-bottom-1')).x).toBeCloseTo(267.6, 0);
          expect((await centre('seat-join-top-1')).x).toBeCloseTo(1652.4, 0);
        } },
        { spec: 'The left and right seats are half-way down the screen', check: async () => {
          expect((await centre('seat-join-left-1')).y).toBeCloseTo(540, 0);
          expect((await centre('seat-join-right-1')).y).toBeCloseTo(540, 0);
        } }
      ]
    });

    for (const seat of SEATS) await page.getByTestId(`seat-join-${seat}`).click();

    await steps.step('four-headquarters-equally-far', {
      description: 'All four players sit down: their headquarters ring the hole at one distance',
      verifications: [
        { spec: 'Each headquarters is 650 units from the hole, to within a unit', check: async () => {
          const s = await gameState(page);
          expect(s.hqs.map((h) => h.seat)).toEqual(SEATS);
          for (const hq of s.hqs) expect(Math.abs(Math.hypot(hq.x - 800, hq.y - 450) - 650)).toBeLessThan(1);
        } },
        { spec: 'The bottom and top headquarters are opposite each other across the hole', check: async () => {
          const s = await gameState(page);
          const at = (seat: string) => s.hqs.find((h) => h.seat === seat)!;
          expect(at('bottom-1').x + at('top-1').x).toBe(1600);
          expect(at('bottom-1').y + at('top-1').y).toBe(900);
        } },
        { spec: 'Each headquarters is drawn in line with its own seat', check: async () => {
          for (const seat of SEATS) {
            const hq = await centre(`hq-${seat}`);
            const rail = await centre(`seat-rail-${seat}`);
            if (seat.startsWith('bottom') || seat.startsWith('top')) expect(Math.abs(hq.x - rail.x)).toBeLessThan(2);
            else expect(Math.abs(hq.y - rail.y)).toBeLessThan(2);
          }
        } },
        { spec: 'Every general starts 90 units in front of their headquarters', check: async () => {
          const s = await gameState(page);
          expect(s.generals.map((g) => [g.seat, g.x, g.y])).toEqual([['bottom-1', 223, 660], ['right-1', 1360, 450], ['top-1', 1377, 240], ['left-1', 240, 450]]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
