import { test, expect, type Page } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable } from '../helpers/battle';

type Heading = { dx: number; dy: number };

test.describe('054 - Zombies wander in turns', () => {
  test('a wandering zombie turns no more than 60 degrees from its way, stops at the edge of the field and sets off from there on any heading', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Zombies wander in turns',
      'A wandering zombie no longer takes a fresh heading at the end of every leg. It keeps to its way: at the end of a leg (40 to 120 ticks) it turns from the heading it had, by anything up to 60 degrees to either side. So it gets somewhere. When it comes to a limit (here the edge of the field) it stops, and on its next tick sets off on a heading that owes nothing to the one that brought it there. The story is the first zombie of a quiet one-wave battle (no hunger), from the hole to the top edge and back off it.'
    );

    const z1 = async (page: Page) => (await gameState(page)).zombies.find((z) => z.id === 'z1')!;
    /** The angle between two headings, in degrees. */
    const between = (a: Heading, b: Heading) => (Math.acos(Math.min(1, Math.max(-1, a.dx * b.dx + a.dy * b.dy))) * 180) / Math.PI;
    const to = async (tick: number) => advance(page, tick - (await gameState(page)).tick);

    // One wave, no hunger, and wandering as the game has it (the other scenarios wander aimlessly, as zombies used to).
    await openTable(page, 1234, 1, undefined, false, false, undefined, false, false, false, false, false, true);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await to(89);
    const first = await z1(page);

    await steps.step('first-leg', {
      description: 'Tick 89. The first zombie came out of the hole at tick 10 on a heading a little to the right of straight up, and has held it for 79 ticks: it is 95 units above the hole. Its first leg ends on the next tick',
      verifications: [
        { spec: 'The battle wanders in turns: it was not created with aimless wandering', check: async () => {
          expect((await gameState(page)).aimless).toBe(false);
        } },
        { spec: 'z1 is wandering at (810, 356), on the heading (0.105, -0.994), until tick 90', check: async () => {
          await expect(page.getByTestId('zombie-z1')).toHaveAttribute('data-mood', 'wander');
          expect(first).toMatchObject({ born: 10, legEnds: 90 });
          expect([Math.round(first.x), Math.round(first.y)]).toEqual([810, 356]);
          expect(first.dx).toBeCloseTo(0.105, 3);
          expect(first.dy).toBeCloseTo(-0.994, 3);
        } }
      ]
    });

    await to(90);
    const second = await z1(page);

    await steps.step('first-turn', {
      description: 'Tick 90. The leg is over and the zombie turns: 58 degrees to the right of the way it was going, nearly as far as it can. It does not take a fresh heading',
      verifications: [
        { spec: 'Its new heading is (0.899, -0.438): 58 degrees from the old one, within the 60 it may turn', check: async () => {
          expect(second.dx).toBeCloseTo(0.899, 3);
          expect(second.dy).toBeCloseTo(-0.438, 3);
          expect(between(first, second)).toBeCloseTo(58.01, 2);
          expect(between(first, second)).toBeLessThanOrEqual(60);
        } },
        { spec: 'The new leg lasts 60 ticks, to tick 150', check: async () => {
          expect(second.legEnds).toBe(150);
        } }
      ]
    });

    // The ends of its next four legs: at each it turns again.
    const turns: number[] = [];
    let last: Heading = second;
    for (const tick of [150, 198, 297, 357]) {
      await to(tick);
      const now = await z1(page);
      turns.push(Math.round(between(last, now) * 10) / 10);
      last = now;
    }
    await to(436);
    const fifth = await z1(page);

    await steps.step('to-the-edge', {
      description: 'Tick 436. Four more legs ended at ticks 150, 198, 297 and 357, and at each the zombie turned again: by 8.7, 35.8, 27.4 and 3.6 degrees. No turn undid the ones before it, so it has kept on up the field and is at the top edge, 438 units from the hole. All ten zombies of the wave are out, spread over the field',
      verifications: [
        { spec: 'The four turns were of 8.7, 35.8, 27.4 and 3.6 degrees: none more than 60', check: async () => {
          expect(turns).toEqual([8.7, 35.8, 27.4, 3.6]);
          for (const turn of turns) expect(turn).toBeLessThanOrEqual(60);
        } },
        { spec: 'z1 is at (945, 12), less than a step from the top edge, still on the heading of its fifth turn and with 17 ticks of the leg to go', check: async () => {
          expect([Math.round(fifth.x), Math.round(fifth.y)]).toEqual([945, 12]);
          expect(between(last, fifth)).toBeCloseTo(0, 6);
          expect(fifth.legEnds).toBe(453);
        } },
        { spec: 'Ten zombies are on the field, all wandering', check: async () => {
          expect((await gameState(page)).zombies.map((z) => z.mood)).toEqual(Array(10).fill('wander'));
        } }
      ]
    });

    await to(437);

    await steps.step('stopped-at-the-edge', {
      description: 'Tick 437. Its next step would have taken it off the field. It stops at the edge: the leg is over 16 ticks early, and it has no heading',
      verifications: [
        { spec: 'z1 is against the top edge (its centre 12 units in, its own radius) with no heading, and its leg ended this tick', check: async () => {
          const z = await z1(page);
          expect(z).toMatchObject({ y: 12, dx: 0, dy: 0, legEnds: 437, mood: 'wander' });
        } }
      ]
    });

    await to(507);
    const off = await z1(page);

    await steps.step('off-on-any-heading', {
      description: 'Tick 507. At tick 438 it set off again, on a heading that has nothing to do with the one that brought it to the edge: down and to the left, 147 degrees round from it. It has held that for 69 ticks and is 74 units back in the field. The next turn, at tick 508, will again be within 60 degrees',
      verifications: [
        { spec: 'Its heading is (-0.474, 0.880), 147 degrees from the one it came on: more than a wanderer turns at the end of a leg', check: async () => {
          expect(off.dx).toBeCloseTo(-0.474, 3);
          expect(off.dy).toBeCloseTo(0.88, 3);
          expect(Math.round(between(fifth, off))).toBe(147);
        } },
        { spec: 'z1 is at (905, 86), wandering, on a leg that ends at tick 508', check: async () => {
          expect([Math.round(off.x), Math.round(off.y)]).toEqual([905, 86]);
          expect(off).toMatchObject({ mood: 'wander', legEnds: 508 });
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
