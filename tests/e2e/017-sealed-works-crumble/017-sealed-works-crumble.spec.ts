import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, tapField } from '../helpers/battle';

test.describe('017 - Sealed works crumble', () => {
  test('the stretch of wall that would shut the zombies off from a headquarters crumbles as it is finished', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Sealed works crumble',
      'The zombies must always have a way from the hole to every headquarters. A builder never closes a ring round the hole, but walls can shut the way all the same: the fourth ring comes within a zombie\'s width of the top and bottom edges of the field, so an arc of it from edge to edge cuts the left of the field off. Two players set three wall builders to raise that arc between them. The stretch that would complete it crumbles on the tick it is finished, leaving rubble for ten seconds; the stretches before it stand, and its builder goes on, a stretch the poorer.'
    );

    const order = async (seat: string, x: number, y: number) => {
      await page.getByTestId(`general-${seat}`).click();
      await tapField(page, x, y);
    };
    const walls = async () => (await gameState(page)).works.filter((w) => w.kind === 'wall');

    // Twenty coins a seat, so that the left seat can pay for two builders.
    await openTable(page, 1234, 1, undefined, false, false, 20);
    for (const seat of ['bottom-1', 'left-1']) await page.getByTestId(`seat-join-${seat}`).click();
    await page.getByTestId('seat-start-bottom-1').click();
    await order('bottom-1', 689, 865);
    await order('left-1', 428, 665);
    await advance(page, 62);
    await page.getByTestId('seat-recruit-waller-left-1').click();
    await order('left-1', 428, 235);
    await advance(page, 109);
    await page.getByTestId('seat-recruit-waller-bottom-1').click();
    await order('bottom-1', 223, 660);
    await advance(page, 39);
    await page.getByTestId('seat-recruit-waller-left-1').click();
    await order('left-1', 240, 450);
    await advance(page, 1);

    await steps.step('builders-at-work', {
      description: 'At tick 211 three wall builders are at work on the fourth ring, 430 units from the hole. The left player recruited one on the way down the field (tick 62) and one at the top (tick 210); the bottom player recruited one at the bottom edge (tick 171), where the ring comes within 35 units of it',
      verifications: [
        { spec: 'Three builders are on ring 3: at stretch 12 on the left, stretch 7 at the bottom edge, and stretch 14 at the top', check: async () => {
          const s = await gameState(page);
          expect(s.defenders.map((d) => [d.id, d.seat, d.kind, d.ring, d.sector])).toEqual([['d1', 'left-1', 'waller', 3, 12], ['d2', 'bottom-1', 'waller', 3, 7], ['d3', 'left-1', 'waller', 3, 14]]);
        } },
        { spec: 'One stretch stands and three are going up; the bottom builder\'s begins at (689, 865), 35 units from the edge', check: async () => {
          const s = await gameState(page);
          expect(s.works.map((w) => [w.id, w.sector, w.doneAt <= s.tick])).toEqual([['w1', 11, true], ['w2', 7, false], ['w3', 12, false], ['w4', 14, false]]);
          expect(s.works[1]).toMatchObject({ ax: 689, ay: 865 });
        } },
        { spec: 'Each builder cost 8 coins: the purses hold 12 and 4', check: async () => {
          expect((await gameState(page)).purses).toEqual({ 'bottom-1': 12, 'left-1': 4 });
        } }
      ]
    });

    await advance(page, 412);

    await steps.step('arc-almost-closed', {
      description: 'At tick 623 the arc stands from the bottom edge round to the top but for one stretch, the bottom player\'s, which is a tick from done. The first builder met the third one\'s wall at tick 416, moved out a ring, built one stretch there and left where that ring runs off the field',
      verifications: [
        { spec: 'Stretches 7 to 9 and 11 to 16 of ring 3 stand; stretch 10, from (428, 665) to (385, 561), will be done at tick 624', check: async () => {
          const s = await gameState(page);
          const ring = s.works.filter((w) => w.ring === 3);
          expect(ring.filter((w) => w.doneAt <= s.tick).map((w) => w.sector).sort((a, b) => a! - b!)).toEqual([7, 8, 9, 11, 12, 13, 14, 15, 16]);
          expect(s.works.find((w) => w.id === 'w11')).toMatchObject({ ring: 3, sector: 10, ax: 428, ay: 665, bx: 385, by: 561, doneAt: 624 });
          await expect(page.getByTestId('work-w11')).toHaveAttribute('data-done', 'false');
        } },
        { spec: 'Nothing has crumbled yet', check: async () => {
          expect((await gameState(page)).rubble).toEqual([]);
        } }
      ]
    });

    await advance(page, 1);

    await steps.step('closing-stretch-crumbles', {
      description: 'At tick 624 it is finished. With the rest of the arc it would shut both headquarters off from the hole, so it falls down on the spot. Its builder is a stretch the poorer, and since the stretch ahead of him is built, he moves out a ring',
      verifications: [
        { spec: 'Stretch 10 is gone and its rubble lies where it stood; every other stretch stands', check: async () => {
          const s = await gameState(page);
          expect(s.works.find((w) => w.id === 'w11')).toBeUndefined();
          expect(s.rubble).toEqual([{ id: 'w11', seat: 'bottom-1', ax: 428, ay: 665, bx: 385, by: 561, at: 624 }]);
          await expect(page.getByTestId('rubble-w11')).toBeVisible();
          await expect(page.getByTestId('work-w11')).toHaveCount(0);
          expect((await walls()).filter((w) => w.ring === 3 && w.doneAt <= s.tick)).toHaveLength(9);
        } },
        { spec: 'The builder has 8 stretches left of the 9 he had, and is bound for ring 4', check: async () => {
          const s = await gameState(page);
          expect(s.defenders.find((d) => d.id === 'd2')).toMatchObject({ x: 385, y: 561, supply: 8, ring: 4, sector: 11, quarry: null });
        } },
        { spec: 'The builder cost its seat 8 coins and the stretch nothing more: the purse still holds 12', check: async () => {
          expect((await gameState(page)).purses['bottom-1']).toBe(12);
        } }
      ]
    });

    await advance(page, 100);

    await steps.step('rubble-cleared', {
      description: 'Ten seconds later (tick 724) the rubble is gone, and the way through the arc is open where the stretch fell',
      verifications: [
        { spec: 'No rubble is left', check: async () => {
          expect((await gameState(page)).rubble).toEqual([]);
          await expect(page.getByTestId('rubble-w11')).toHaveCount(0);
        } },
        { spec: 'No stretch lies between (428, 665) and (385, 561), and no event was rejected', check: async () => {
          const s = await gameState(page);
          expect(s.works.filter((w) => w.ring === 3 && w.sector === 10)).toEqual([]);
          expect(s.diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
