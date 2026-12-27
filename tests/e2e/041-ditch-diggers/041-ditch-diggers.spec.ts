import { test, expect, type Page } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable } from '../helpers/battle';

/** Lets the battle run on to a given tick. */
async function until(page: Page, tick: number) {
  await advance(page, tick - (await gameState(page)).tick);
}

/**
 * Chooses the bottom seat's general and orders him to a point in world units (the field is 1600 by 900).
 * The order must be for exactly that point, since every tick the scenario names follows from it: a tap lands on a whole pixel,
 * and a pixel is less than a world unit, so the tap goes to the pixel nearest the point and the table rounds it back to the point.
 */
async function order(page: Page, x: number, y: number) {
  await page.getByTestId('general-bottom-1').click();
  const box = (await page.getByTestId('board').boundingBox())!;
  await page.mouse.click(Math.round(box.x + (x / 1600) * box.width), Math.round(box.y + (y / 900) * box.height));
  await expect.poll(async () => {
    const g = (await gameState(page)).generals[0];
    return [g.tx, g.ty];
  }).toEqual([x, y]);
}

test.describe('041 - Ditch diggers', () => {
  test('ditch diggers are learned and recruited, dig their ring a stretch at a time, move outward at dug ground, fall to zombies, and leave when spent or at the edge', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Ditch diggers',
      'Ditches are no longer placed by tapping the field: they are dug by a troop. A ditch digger is learned for 30 coins from wave 3 and recruited for 5 coins (one more with each recruit) where the general stands. He walks to the nearest corner of the rings round the hole and digs clockwise, one stretch of 15 degrees at a time, a pale ring about him counting the twelve stretches he has in him. Where the stretch ahead is already dug he moves outward to the next ring. He frightens no zombie and every zombie goes for him: two blows kill him, and the stretch he had not finished goes with him. He leaves when his twelfth stretch is dug, or where his ring runs off the field. The battle is the real game: research, hunger and rising prices, beginning with wave 3, with 50 coins in the purse.'
    );

    const recruit = page.getByTestId('seat-recruit-ditcher-bottom-1');
    const purse = page.getByTestId('seat-purse-bottom-1');
    const research = page.getByTestId('seat-research-bottom-1');
    const tab = page.getByTestId('research-tab-ditcher-bottom-1');
    const detail = page.getByTestId('research-detail-bottom-1');
    const learn = page.getByTestId('research-learn-bottom-1');
    const digger = (id: string) => page.getByTestId(`defender-${id}`);
    const supply = (id: string) => page.getByTestId(`supply-${id}`);
    const work = (id: string) => page.getByTestId(`work-${id}`);
    const defender = async (id: string) => (await gameState(page)).defenders.find((d) => d.id === id)!;
    const stretch = async (id: string) => (await gameState(page)).works.find((w) => w.id === id)!;

    await openTable(page, 1234, undefined, 3, true, true, 50, true);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await research.click();
    await tab.click();

    await steps.step('digger-on-offer', {
      description: 'Wave 3 brings the ditch digger on offer. Before the first tick the player opens the research panel on his tab: he can be learned for 30 coins, and the panel says what he and his ditches do',
      verifications: [
        { spec: 'The tab carries the ditch icon and can be used: the seat has 50 coins', check: async () => {
          await expect(tab).toHaveAttribute('data-state', 'ready');
          await expect(tab).toHaveAttribute('aria-label', 'Ditch digger: can be learned for 30 coins');
          await expect(purse).toHaveText('50');
        } },
        { spec: 'The panel calls him "Ditch digger": 5 coins for the next, 2 health, 12 stretches, a ditch that slows zombies to 40% and takes 3 spadefuls to fill', check: async () => {
          await expect(detail).toHaveAttribute('data-kind', 'ditcher');
          await expect(detail).toContainText('Ditch digger');
          await expect(detail.locator('dt')).toHaveText(['Next costs', 'Health', 'Stretches', 'Ditch slows to', 'Spadefuls to fill']);
          await expect(detail.locator('dd')).toHaveText(['5 coins', '2', '12', '40%', '3']);
          await expect(learn).toHaveAttribute('aria-label', 'Learn the ditch digger for 30 coins');
        } },
        { spec: 'There is no control to recruit him yet, and none to place a ditch by hand', check: async () => {
          await expect(recruit).toHaveCount(0);
          await expect(page.getByTestId(/^seat-work-ditch-/)).toHaveCount(0);
        } }
      ]
    });

    await learn.click();
    await research.click();

    await steps.step('digger-learned', {
      description: 'The player learns him and closes the panel. His control, with the ditch icon and his price of 5, is now at the seat',
      verifications: [
        { spec: 'The seat knows the ditch digger and has 20 coins left', check: async () => {
          expect((await gameState(page)).purses['bottom-1']).toBe(20);
          await expect(purse).toHaveText('20');
        } },
        { spec: 'The control recruits a ditch digger for 5 coins', check: async () => {
          await expect(recruit).toContainText('5');
          await expect(recruit).toHaveAttribute('aria-label', 'Recruit a ditch digger for 5 coins');
          await expect(recruit).toHaveAttribute('aria-disabled', 'false');
        } }
      ]
    });

    await recruit.click();

    await steps.step('digger-recruited', {
      description: 'The player taps the control. A digger appears where the general stands, at home (for this one tick he is beneath the general\'s token), and is given the nearest corner of the rings: ring 6, corner 11',
      verifications: [
        { spec: 'Digger d1 stands at (223, 660) with 2 health and 12 stretches, bound for ring 6 corner 11 and not digging yet', check: async () => {
          expect((await gameState(page)).defenders).toEqual([{ id: 'd1', seat: 'bottom-1', kind: 'ditcher', px: 223, py: 660, x: 223, y: 660, strikesAt: 0, quarry: null, health: 2, supply: 12, ring: 6, sector: 11 }]);
          await expect(digger('d1')).toHaveAttribute('data-kind', 'ditcher');
          await expect(digger('d1')).toHaveAttribute('data-digging', 'false');
          await expect(digger('d1')).toHaveAttribute('aria-label', 'Ditch digger of seat bottom-1');
        } },
        { spec: 'The purse is down to 15, and the next digger would cost 6', check: async () => {
          await expect(purse).toHaveText('15');
          await expect(recruit).toContainText('6');
        } },
        { spec: 'Nothing is dug yet', check: async () => {
          await expect(page.getByTestId(/^work-w/)).toHaveCount(0);
        } }
      ]
    });

    // The general sets out for the innermost ring; the digger goes his own way.
    await order(page, 609, 560);
    await until(page, 12);

    await steps.step('walks-to-the-corner', {
      description: 'The general is sent towards the hole, and the digger (a square with a trench on it) goes his own way: at tick 12 he is halfway to his corner, walking 2.5 units a tick',
      verifications: [
        { spec: 'He is 30 units from where he was recruited, on the straight line to the corner at (182, 616)', check: async () => {
          const d = await defender('d1');
          expect(Math.hypot(d.x - 223, d.y - 660)).toBeCloseTo(30, 5);
          expect(Math.hypot(d.x - 223, d.y - 660) + Math.hypot(d.x - 182, d.y - 616)).toBeCloseTo(Math.hypot(223 - 182, 660 - 616), 5);
        } },
        { spec: 'He is not digging, and nothing is dug', check: async () => {
          await expect(digger('d1')).toHaveAttribute('data-digging', 'false');
          await expect(digger('d1')).toHaveAttribute('data-work', '');
          expect((await gameState(page)).works).toEqual([]);
        } },
        { spec: 'The general is on his way to (609, 560)', check: async () => {
          const g = (await gameState(page)).generals[0];
          expect([g.tx, g.ty]).toEqual([609, 560]);
          expect(g.x).toBeGreaterThan(223);
        } }
      ]
    });

    await until(page, 25);

    await steps.step('at-the-corner', {
      description: 'By tick 25 the digger has reached his corner at (182, 616) and marks out his first stretch: a dotted line to the next corner, clockwise round the hole',
      verifications: [
        { spec: 'He is at the corner and has begun stretch w1', check: async () => {
          const d = await defender('d1');
          expect([d.x, d.y, d.quarry]).toEqual([182, 616, 'w1']);
          await expect(digger('d1')).toHaveAttribute('data-digging', 'true');
          await expect(digger('d1')).toHaveAttribute('data-work', 'w1');
        } },
        { spec: 'The stretch lies on ring 6 from (182, 616) to (160, 450), and will take from tick 25 to tick 109', check: async () => {
          expect(await stretch('w1')).toMatchObject({ kind: 'ditch', seat: 'bottom-1', ring: 6, sector: 11, ax: 182, ay: 616, bx: 160, by: 450, startedAt: 25, doneAt: 109 });
          await expect(work('w1')).toHaveAttribute('data-done', 'false');
          await expect(work('w1')).toHaveAttribute('aria-label', 'Ditch being dug, 0% done');
        } }
      ]
    });

    await until(page, 67);

    await steps.step('first-stretch-half-dug', {
      description: 'Tick 67: half the stretch is dug, pale while unfinished, and the digger stands at the end of what he has dug',
      verifications: [
        { spec: 'The stretch is 50% done', check: async () => {
          await expect(work('w1')).toHaveAttribute('aria-label', 'Ditch being dug, 50% done');
          await expect(work('w1')).toHaveAttribute('data-done', 'false');
        } },
        { spec: 'The digger is halfway along it, at (171, 533), with all 12 stretches still in him: no ring is drawn about him until one is used', check: async () => {
          const d = await defender('d1');
          expect([d.x, d.y, d.supply]).toEqual([171, 533, 12]);
          await expect(supply('d1')).toHaveCount(0);
        } }
      ]
    });

    await until(page, 109);

    await steps.step('first-stretch-done', {
      description: 'Tick 109: the stretch is done and is a ditch like any other. The digger is at the next corner, one stretch the poorer, and has begun the next at once',
      verifications: [
        { spec: 'Stretch w1 is a finished ditch with its full health of 3', check: async () => {
          await expect(work('w1')).toHaveAttribute('data-done', 'true');
          await expect(work('w1')).toHaveAttribute('data-health', '3');
          await expect(work('w1')).toHaveAttribute('aria-label', 'Ditch');
        } },
        { spec: 'The ring about the digger shows 11 of 12', check: async () => {
          expect((await defender('d1')).supply).toBe(11);
          await expect(supply('d1')).toHaveAttribute('data-supply', '11');
          await expect(supply('d1')).toHaveAttribute('aria-label', 'Supply 11 of 12');
        } },
        { spec: 'He is at (160, 450) and has begun w2, the next stretch of ring 6', check: async () => {
          const d = await defender('d1');
          expect([d.x, d.y, d.sector, d.quarry]).toEqual([160, 450, 12, 'w2']);
          expect(await stretch('w2')).toMatchObject({ ring: 6, sector: 12, startedAt: 109, doneAt: 193 });
        } }
      ]
    });

    await until(page, 133);
    await recruit.click();

    await steps.step('second-digger', {
      description: 'Tick 133: the general has reached (609, 560), a corner of the innermost ring, and the player recruits a second digger there for 6 coins (he too starts beneath the general\'s token)',
      verifications: [
        { spec: 'Digger d2 stands on ring 0 at corner 10, where the general is', check: async () => {
          const s = await gameState(page);
          expect([s.generals[0].x, s.generals[0].y]).toEqual([609, 560]);
          expect(s.defenders.find((d) => d.id === 'd2')).toMatchObject({ kind: 'ditcher', x: 609, y: 560, ring: 0, sector: 10, supply: 12, health: 2 });
          await expect(digger('d2')).toHaveAttribute('data-ring', '0');
          await expect(digger('d2')).toHaveAttribute('data-sector', '10');
        } },
        { spec: 'The purse is down to 9, and the next digger would cost 7', check: async () => {
          await expect(purse).toHaveText('9');
          await expect(recruit).toContainText('7');
        } }
      ]
    });

    // One corner back along the same ring, so that the third digger digs towards the second's ground.
    await order(page, 644, 606);
    await until(page, 153);
    await recruit.click();
    await order(page, 223, 660);

    await steps.step('third-digger-behind', {
      description: 'Tick 153: the general has stepped one corner back along the same ring, to (644, 606), and a third digger is recruited there for 7 coins (he is beneath the general\'s token, who is ordered home). The second is already well into the stretch between them and the next corner',
      verifications: [
        { spec: 'Digger d3 stands on ring 0 at corner 9, one corner behind where d2 began', check: async () => {
          expect(await defender('d3')).toMatchObject({ kind: 'ditcher', x: 644, y: 606, ring: 0, sector: 9, supply: 12 });
          await expect(digger('d3')).toHaveAttribute('data-sector', '9');
        } },
        { spec: 'Digger d2 is digging w3, the stretch of ring 0 that begins at corner 10', check: async () => {
          await expect(digger('d2')).toHaveAttribute('data-work', 'w3');
          expect(await stretch('w3')).toMatchObject({ ring: 0, sector: 10, ax: 609, ay: 560, startedAt: 134, doneAt: 163 });
        } },
        { spec: 'The purse is down to 2: no more diggers', check: async () => {
          await expect(purse).toHaveText('2');
          await expect(recruit).toContainText('8');
          await expect(recruit).toHaveAttribute('aria-disabled', 'true');
        } }
      ]
    });

    await until(page, 183);

    await steps.step('meets-dug-ground', {
      description: 'Tick 183: the third digger has dug his stretch and stands at corner 10, where the second began. The stretch ahead is already a ditch, so he does not dig it again: he is given the same corner of the next ring out',
      verifications: [
        { spec: 'His stretch w4 (ring 0, corner 9 to corner 10) is done and he has 11 stretches left', check: async () => {
          await expect(work('w4')).toHaveAttribute('data-done', 'true');
          expect(await stretch('w4')).toMatchObject({ ring: 0, sector: 9, bx: 609, by: 560, doneAt: 183 });
          await expect(supply('d3')).toHaveAttribute('aria-label', 'Supply 11 of 12');
        } },
        { spec: 'The stretch ahead of him, w3, is dug', check: async () => {
          await expect(work('w3')).toHaveAttribute('data-done', 'true');
          await expect(work('w3')).toHaveAttribute('data-sector', '10');
        } },
        { spec: 'He stands at (609, 560), bound for ring 1 at corner 10, and is not digging', check: async () => {
          const d = await defender('d3');
          expect([d.x, d.y, d.ring, d.sector, d.quarry]).toEqual([609, 560, 1, 10, null]);
          await expect(digger('d3')).toHaveAttribute('data-ring', '1');
          await expect(digger('d3')).toHaveAttribute('data-digging', 'false');
        } }
      ]
    });

    await until(page, 211);

    await steps.step('digs-the-next-ring', {
      description: 'Tick 211: he has walked 70 units outward to (549, 595) and begins a stretch of ring 1; the walk cost him no stretch. Meanwhile two zombies, a runner and a stalker, have gone for the second digger: diggers frighten nobody',
      verifications: [
        { spec: 'Digger d3 is at (549, 595) on ring 1 and digs w8, still with 11 stretches', check: async () => {
          const d = await defender('d3');
          expect([d.x, d.y, d.ring, d.sector, d.quarry, d.supply]).toEqual([549, 595, 1, 10, 'w8', 11]);
          await expect(work('w8')).toHaveAttribute('data-ring', '1');
          await expect(work('w8')).toHaveAttribute('data-done', 'false');
        } },
        { spec: 'Zombies z2 (a runner) and z3 (a stalker) are within reach of d2 and winding up: their first blows are due at tick 230', check: async () => {
          const s = await gameState(page);
          const d = s.defenders.find((x) => x.id === 'd2')!;
          for (const [id, kind] of [['z2', 'runner'], ['z3', 'stalker']]) {
            const z = s.zombies.find((x) => x.id === id)!;
            expect(z.kind).toBe(kind);
            expect(z.mood).toBe('attack');
            expect(z.strikesAt).toBe(230);
            expect(Math.hypot(z.x - d.x, z.y - d.y)).toBeLessThan(40);
            await expect(page.getByTestId(`zombie-${id}`)).toHaveAttribute('data-mood', 'attack');
          }
        } },
        { spec: 'Digger d2 is unhurt so far and digs on', check: async () => {
          expect(await defender('d2')).toMatchObject({ health: 2, quarry: 'w6' });
          await expect(page.getByTestId('wounds-d2')).toHaveCount(0);
        } }
      ]
    });

    await until(page, 230);

    await steps.step('digger-struck', {
      description: 'Tick 230: the runner fell behind as the digger dug on, but the stalker kept up and lands its blow. The digger wears a red ring: one more blow will kill him',
      verifications: [
        { spec: 'Digger d2 has 1 health of 2, shown as a ring', check: async () => {
          expect((await defender('d2')).health).toBe(1);
          await expect(page.getByTestId('wounds-d2')).toHaveAttribute('aria-label', 'Hurt: health 1 of 2');
        } },
        { spec: 'He digs on regardless: w9 is his fourth stretch, and 9 are left in him', check: async () => {
          expect(await defender('d2')).toMatchObject({ quarry: 'w9', supply: 9, ring: 0, sector: 13 });
          await expect(supply('d2')).toHaveAttribute('aria-label', 'Supply 9 of 12');
        } }
      ]
    });

    await until(page, 277);

    await steps.step('leaves-at-the-edge', {
      description: 'Tick 277: far to the left, the first digger finishes his third stretch at (246, 130). The corner after next of ring 6 lies off the field, so there is no stretch for him to dig: he leaves, with nine stretches unused',
      verifications: [
        { spec: 'Digger d1 is gone; d2 and d3 dig on', check: async () => {
          expect((await gameState(page)).defenders.map((d) => d.id)).toEqual(['d2', 'd3']);
          await expect(digger('d1')).toHaveCount(0);
          await expect(supply('d1')).toHaveCount(0);
        } },
        { spec: 'His three stretches of ring 6 stay, all finished, ending at (246, 130)', check: async () => {
          const ring6 = (await gameState(page)).works.filter((w) => w.ring === 6);
          expect(ring6.map((w) => [w.id, w.sector])).toEqual([['w1', 11], ['w2', 12], ['w7', 13]]);
          expect([ring6[2].bx, ring6[2].by, ring6[2].doneAt]).toEqual([246, 130, 277]);
          for (const id of ['w1', 'w2', 'w7']) await expect(work(id)).toHaveAttribute('data-done', 'true');
        } }
      ]
    });

    await until(page, 390);

    await steps.step('zombie-on-the-digger', {
      description: 'Tick 390: the wounded digger has dug eight stretches round the top of the hole and is most of the way along his ninth, w18. A runner has been at his side for nineteen ticks and strikes on the next',
      verifications: [
        { spec: 'Digger d2 has 1 health and 4 stretches left, and is digging w18', check: async () => {
          expect(await defender('d2')).toMatchObject({ health: 1, supply: 4, quarry: 'w18', ring: 0, sector: 18 });
          await expect(supply('d2')).toHaveAttribute('aria-label', 'Supply 4 of 12');
        } },
        { spec: 'Stretch w18 is unfinished: it would be done at tick 395', check: async () => {
          expect(await stretch('w18')).toMatchObject({ ring: 0, sector: 18, startedAt: 366, doneAt: 395 });
          await expect(work('w18')).toHaveAttribute('data-done', 'false');
        } },
        { spec: 'Runner z5 is attacking, its blow due at tick 391', check: async () => {
          const z = (await gameState(page)).zombies.find((x) => x.id === 'z5')!;
          expect([z.kind, z.mood, z.strikesAt]).toEqual(['runner', 'attack', 391]);
        } }
      ]
    });

    await until(page, 391);

    await steps.step('digger-killed', {
      description: 'Tick 391: the blow kills him. The stretch he had not finished vanishes with him; the eight he finished stay',
      verifications: [
        { spec: 'Digger d2 is gone: only d3 is left', check: async () => {
          expect((await gameState(page)).defenders.map((d) => d.id)).toEqual(['d3']);
          await expect(digger('d2')).toHaveCount(0);
        } },
        { spec: 'Stretch w18 is gone', check: async () => {
          expect((await gameState(page)).works.some((w) => w.id === 'w18')).toBe(false);
          await expect(work('w18')).toHaveCount(0);
        } },
        { spec: 'Ring 0 keeps nine finished stretches, corners 9 to 18: one by d3 and eight by d2', check: async () => {
          const ring0 = (await gameState(page)).works.filter((w) => w.ring === 0);
          expect(ring0.map((w) => w.sector ?? -1).sort((a, b) => a - b)).toEqual([9, 10, 11, 12, 13, 14, 15, 16, 17]);
          expect(ring0.every((w) => w.doneAt <= 391)).toBe(true);
        } }
      ]
    });

    // As he was one tick before the end, to say what he left with.
    await until(page, 628);
    const last = await defender('d3');
    await until(page, 629);

    await steps.step('digger-spent', {
      description: 'Tick 629: the third digger, whom no zombie managed to strike, has dug his twelfth stretch (one on ring 0, eleven on ring 1) and leaves the field. Twenty-three stretches of ditch remain, for 18 coins of diggers',
      verifications: [
        { spec: 'No digger is left on the field, and the last was never hurt', check: async () => {
          expect(last).toMatchObject({ health: 2, supply: 1, quarry: 'w24' });
          expect((await gameState(page)).defenders).toEqual([]);
          await expect(page.locator('[data-kind="ditcher"]')).toHaveCount(0);
        } },
        { spec: 'Ring 1 has eleven finished stretches, corners 10 to 20, the last done at tick 629', check: async () => {
          const ring1 = (await gameState(page)).works.filter((w) => w.ring === 1);
          expect(ring1.map((w) => w.sector)).toEqual([10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
          expect(ring1.at(-1)).toMatchObject({ id: 'w24', bx: 1005, by: 245, doneAt: 629 });
        } },
        { spec: 'Twenty-three ditches lie on the field, every one finished', check: async () => {
          await expect(page.locator('[data-kind="ditch"]')).toHaveCount(23);
          await expect(page.locator('[data-kind="ditch"][data-done="true"]')).toHaveCount(23);
        } },
        { spec: 'The battle goes on, and no event was rejected', check: async () => {
          const s = await gameState(page);
          expect(s.phase).toBe('playing');
          expect(s.purses['bottom-1']).toBe(2);
          expect(s.diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
