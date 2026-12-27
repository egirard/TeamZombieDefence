import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, orderGeneral } from '../helpers/battle';

test.describe('017 - Sealed works crumble', () => {
  test('the stretch of wall that would shut the zombies off from a headquarters crumbles as it is finished', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Sealed works crumble',
      'The zombies must always have a way from the hole to every headquarters. A builder never closes a circle round the hole, but walls can shut the way all the same: a circle 430 units from the hole comes within a zombie\'s width of the top and bottom edges of the field, so an arc of it from edge to edge cuts the left of the field off. Two players set four wall builders to raise that arc between them, each starting where his general stands, a quarter of the way round from the next. The stretch that would complete it crumbles on the tick it is finished, leaving rubble for ten seconds; the stretches already standing stay, and the builder goes on, one stretch the poorer.'
    );

    const order = (seat: string, x: number, y: number) => orderGeneral(page, seat, x, y);
    const walls = async () => (await gameState(page)).works.filter((w) => w.kind === 'wall');

    // Twenty coins a seat, so that each can pay for two builders.
    await openTable(page, 1234, 1, undefined, false, false, 20);
    for (const seat of ['bottom-1', 'left-1']) await page.getByTestId(`seat-join-${seat}`).click();
    await page.getByTestId('seat-start-bottom-1').click();
    await order('bottom-1', 496, 754);
    await order('left-1', 370, 450);
    await advance(page, 70);
    await page.getByTestId('seat-recruit-waller-left-1').click();
    await order('left-1', 496, 146);
    await advance(page, 30);
    await page.getByTestId('seat-recruit-waller-bottom-1').click();
    await order('bottom-1', 800, 878);
    await advance(page, 90);
    await page.getByTestId('seat-recruit-waller-left-1').click();
    await order('left-1', 240, 450);
    await advance(page, 25);
    await page.getByTestId('seat-recruit-waller-bottom-1').click();
    await order('bottom-1', 223, 660);
    await advance(page, 1);

    await steps.step('builders-at-work', {
      description: 'At tick 216 four wall builders are at work on one circle, 430 units from the hole, each from the spot where his general stood when he was recruited: the left player\'s at the far left (tick 70) and at the upper left (tick 190), the bottom player\'s at the lower left (tick 100) and at the bottom edge (tick 215), where the circle comes within 22 units of it',
      verifications: [
        { spec: 'Four builders, each on the circle that starts where he was recruited: (370, 450), (496, 754), (496, 146) and (800, 878)', check: async () => {
          const s = await gameState(page);
          expect(s.defenders.map((d) => [d.id, d.seat, d.kind, d.sx, d.sy, d.doing])).toEqual([['d1', 'left-1', 'waller', 370, 450, 'stretch'], ['d2', 'bottom-1', 'waller', 496, 754, 'stretch'], ['d3', 'left-1', 'waller', 496, 146, 'stretch'], ['d4', 'bottom-1', 'waller', 800, 878, 'stretch']]);
          for (const d of s.defenders) expect(Math.abs(Math.hypot(d.sx! - 800, d.sy! - 450) - 430)).toBeLessThanOrEqual(2);
        } },
        { spec: 'Two stretches stand and four are going up; the last builder\'s begins at (800, 878), 22 units from the edge', check: async () => {
          const s = await gameState(page);
          expect(s.works.map((w) => [w.id, w.doneAt <= s.tick])).toEqual([['w1', true], ['w2', true], ['w3', false], ['w4', false], ['w5', false], ['w6', false]]);
          expect(s.works[5]).toMatchObject({ ax: 800, ay: 878, bx: 689.2, by: 863.4, startedAt: 215 });
        } },
        { spec: 'Each builder cost 8 coins: the purses hold 4 and 4', check: async () => {
          expect((await gameState(page)).purses).toEqual({ 'bottom-1': 4, 'left-1': 4 });
        } }
      ]
    });

    await advance(page, 334);

    await steps.step('arc-almost-closed', {
      description: 'At tick 550 the arc stands from the bottom edge round to the top but for one stretch, the bottom player\'s, which is a tick from done. Two of the builders came to where another\'s wall began after three stretches, and are walking along it, building nothing; the upper one has gone on round the top',
      verifications: [
        { spec: 'Eleven stretches of the arc stand, from (800, 878) round the left to (800, 20.1); the twelfth, from (586, 820.7) to (497.4, 752.6), will be done at tick 551', check: async () => {
          const s = await gameState(page);
          const standing = s.works.filter((w) => w.doneAt <= s.tick);
          expect(standing.map((w) => w.id)).toEqual(['w1', 'w2', 'w3', 'w4', 'w5', 'w6', 'w7', 'w8', 'w9', 'w10', 'w11']);
          expect(standing.every((w) => w.ax <= 800 && w.bx <= 800)).toBe(true);
          expect(s.works.find((w) => w.id === 'w11')).toMatchObject({ bx: 800, by: 20.1 });
          expect(s.works.find((w) => w.id === 'w12')).toMatchObject({ ax: 586, ay: 820.7, bx: 497.4, by: 752.6, doneAt: 551 });
          await expect(page.getByTestId('work-w12')).toHaveAttribute('data-done', 'false');
        } },
        { spec: 'Builders d1 and d2 walk along walls that stand, with the 9 stretches they had when they came to them', check: async () => {
          const s = await gameState(page);
          expect(s.defenders.map((d) => [d.id, d.doing, d.supply])).toEqual([['d1', 'walk', 9], ['d2', 'walk', 9], ['d3', 'stretch', 9], ['d4', 'stretch', 10]]);
          await expect(page.getByTestId('defender-d1')).toHaveAttribute('data-doing', 'walk');
        } },
        { spec: 'Nothing has crumbled yet', check: async () => {
          expect((await gameState(page)).rubble).toEqual([]);
        } }
      ]
    });

    await advance(page, 1);

    await steps.step('closing-stretch-crumbles', {
      description: 'At tick 551 it is finished. With the rest of the arc it would shut both headquarters off from the hole, so it falls down on the spot. Its builder is a stretch the poorer, and since a wall stands ahead of him he walks on along it',
      verifications: [
        { spec: 'The twelfth stretch is gone and its rubble lies where it stood; every other stretch stands', check: async () => {
          const s = await gameState(page);
          expect(s.works.find((w) => w.id === 'w12')).toBeUndefined();
          expect(s.rubble).toEqual([{ id: 'w12', seat: 'bottom-1', ax: 586, ay: 820.7, bx: 497.4, by: 752.6, at: 551 }]);
          await expect(page.getByTestId('rubble-w12')).toBeVisible();
          await expect(page.getByTestId('work-w12')).toHaveCount(0);
          expect((await walls()).filter((w) => w.doneAt <= s.tick)).toHaveLength(11);
        } },
        { spec: 'The builder has 9 stretches left of the 10 he had, and walks on from its far corner', check: async () => {
          const s = await gameState(page);
          expect(s.defenders.find((d) => d.id === 'd4')).toMatchObject({ x: 497.4, y: 752.6, supply: 9, turned: 3, doing: 'walk', quarry: null });
        } },
        { spec: 'The builder cost its seat 8 coins and the stretch nothing more: the purse still holds 4', check: async () => {
          expect((await gameState(page)).purses['bottom-1']).toBe(4);
        } }
      ]
    });

    await advance(page, 100);

    await steps.step('rubble-cleared', {
      description: 'Ten seconds later (tick 651) the rubble is gone, and the way through the arc is open where the stretch fell',
      verifications: [
        { spec: 'No rubble is left', check: async () => {
          expect((await gameState(page)).rubble).toEqual([]);
          await expect(page.getByTestId('rubble-w12')).toHaveCount(0);
        } },
        { spec: 'No wall begins at (586, 820.7), and no event was rejected', check: async () => {
          const s = await gameState(page);
          expect(s.works.filter((w) => w.ax === 586 && w.ay === 820.7)).toEqual([]);
          expect(s.diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
