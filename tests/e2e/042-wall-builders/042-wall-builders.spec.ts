import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, orderGeneral } from '../helpers/battle';

test.describe('042 - Wall builders', () => {
  test('wall builders start where they are made, walk walled ground for nothing, never close a circle, and the zombies find their way out by the gap', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Wall builders, and zombies find their way',
      'The wall\'s control recruits a wall builder, for 8 coins and 2 more each time in a wave. Like the ditch digger he starts on the spot where he is made, on the tick he is recruited, and builds clockwise round the circle through that spot, a stretch of 15 degrees at a time, at 1 unit a tick. A wall stops nothing until its stretch is finished. Ground that is walled already he walks, building nothing and spending nothing. He never closes a circle: at the last open stretch he walks 70 units outward, building nothing on the way so that the way out stays open, and starts a new circle. After 12 stretches he leaves. Zombies do not run from him but go for him, two blows kill him, and his unfinished stretch goes with him. Four builders wall the hole in here, all but one stretch, and begin a second circle outside it. Since slice 42 a zombie going to a headquarters finds its way round walls: one that turns hungry inside the circle walks out by the gap, round the end of the outer wall and across the field to the headquarters.'
    );

    const control = page.getByTestId('seat-recruit-waller-bottom-1');
    const purse = page.getByTestId('seat-purse-bottom-1');
    const state = () => gameState(page);
    const builder = async (id: string) => (await state()).defenders.find((d) => d.id === id);
    const wall = async (id: string) => (await state()).works.find((w) => w.id === id);
    const zombie = async (id: string) => (await state()).zombies.find((z) => z.id === id)!;
    /** How far a point is from the hole. */
    const out = (p: { x: number; y: number }) => Math.hypot(p.x - 800, p.y - 450);
    /** The stretches of wall of the inner circle (215 units from the hole) that stand. */
    const inner = async () => {
      const s = await state();
      return s.works.filter((w) => w.kind === 'wall' && w.doneAt <= s.tick && Math.abs(out({ x: w.ax, y: w.ay }) - 215) < 1 && Math.abs(out({ x: w.bx, y: w.by }) - 215) < 1);
    };
    /** Lets the battle run to a tick. */
    const until = async (tick: number) => advance(page, tick - (await state()).tick);
    const order = (x: number, y: number) => orderGeneral(page, 'bottom-1', x, y);

    await openTable(page, 10, 2, undefined, false, true, 60, 'waves');
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await page.getByTestId('seat-recruit-sentry-bottom-1').click();
    await page.getByTestId('seat-recruit-sentry-bottom-1').click();
    await order(614, 558);
    await until(135);
    await control.click();

    await steps.step('builder-recruited', {
      description: 'The player posted two sentries at home and walked the general out to (614, 558), 215 units from the hole. There, at tick 135, the player recruits a wall builder (he is beneath the general\'s token). He walks nowhere: his first stretch is marked out from that spot on the same tick, clockwise round the hole at the general\'s own distance from it',
      verifications: [
        { spec: 'He cost 8 coins: the purse, 60 less 11 for the sentries, holds 41, and the next will cost 10', check: async () => {
          await expect(purse).toHaveText('41');
          await expect(control).toContainText('10');
        } },
        { spec: 'Builder d3 stands where the general stands with 12 stretches and 2 health, at work on stretch w1 of the circle that starts there', check: async () => {
          const s = await state();
          expect(s.tick).toBe(135);
          expect(s.defenders[2]).toEqual({ id: 'd3', seat: 'bottom-1', kind: 'waller', px: 614, py: 558, x: 614, y: 558, strikesAt: 0, quarry: 'w1', health: 2, supply: 12, sx: 614, sy: 558, turned: 0, lap: 0, doing: 'stretch' });
          await expect(page.getByTestId('defender-d3')).toHaveAttribute('data-kind', 'waller');
          await expect(page.getByTestId('defender-d3')).toHaveAttribute('data-building', 'true');
        } },
        { spec: 'The stretch runs from (614, 558) to (592.4, 506.2), both 215 units from the hole, begun at tick 135 and due at tick 192', check: async () => {
          expect((await state()).works).toEqual([{ id: 'w1', seat: 'bottom-1', kind: 'wall', ax: 614, ay: 558, bx: 592.4, by: 506.2, startedAt: 135, doneAt: 192, health: 5 }]);
          expect(out({ x: 614, y: 558 })).toBeCloseTo(215, 0);
          expect(out({ x: 592.4, y: 506.2 })).toBeCloseTo(215, 0);
          await expect(page.getByTestId('work-w1')).toHaveAttribute('data-done', 'false');
        } },
        { spec: 'The wall control is where the wall\'s control always was, last on the rail', check: async () => {
          await expect(page.locator('[data-testid^="seat-recruit-"][data-testid$="-bottom-1"]').last()).toHaveAttribute('data-testid', 'seat-recruit-waller-bottom-1');
        } }
      ]
    });

    await order(986, 342);
    await until(279);
    await control.click();
    await order(693, 637);

    await steps.step('second-builder-opposite', {
      description: 'The general walked on across the field, cutting down a zombie on the way past the hole. At tick 279 they are at (986, 342), the point of the same circle opposite the first. The player recruits a second builder there for 10 coins and sends the general on. The first has raised two stretches and is on his third',
      verifications: [
        { spec: 'Builder d4 begins at (986, 342), 215 units from the hole on the far side, with stretch w4; the purse holds 33', check: async () => {
          expect(await builder('d4')).toMatchObject({ kind: 'waller', x: 986, y: 342, sx: 986, sy: 342, doing: 'stretch', quarry: 'w4', supply: 12 });
          expect(await wall('w4')).toMatchObject({ ax: 986, ay: 342, bx: 1007.6, by: 393.8, startedAt: 279, doneAt: 336 });
          expect([1600 - 614, 900 - 558]).toEqual([986, 342]);
          await expect(purse).toHaveText('33');
        } },
        { spec: 'Builder d3 has 10 stretches left and stands at the end of what is built of his third, 53% of it', check: async () => {
          expect(await builder('d3')).toMatchObject({ supply: 10, turned: 2, quarry: 'w3' });
          expect(await inner()).toHaveLength(2);
          await expect(page.getByTestId('work-w3')).toHaveAttribute('aria-label', 'Wall being built, 53% done');
          await expect(page.getByTestId('supply-d3')).toHaveAttribute('data-supply', '10');
        } }
      ]
    });

    await until(817);

    await steps.step('builder-struck', {
      description: 'Tick 817: the second wave is out. The first builder is two ticks from finishing his twelfth stretch when a shambler that walked up to him lands a blow: he has 1 health left and wears a red ring. Zombies do not run from a builder. The general has been standing at (693, 637), on the line the second builder\'s wall will take, cutting down what came for them',
      verifications: [
        { spec: 'Builder d3 has 1 health of 2 and 1 stretch left; his last stretch, w21, is 96% built', check: async () => {
          expect(await builder('d3')).toMatchObject({ health: 1, supply: 1, turned: 11, quarry: 'w21' });
          await expect(page.getByTestId('wounds-d3')).toBeVisible();
          await expect(page.getByTestId('work-w21')).toHaveAttribute('aria-label', 'Wall being built, 96% done');
        } },
        { spec: 'Shambler z12 is at him, attacking', check: async () => {
          const z = await zombie('z12');
          const d = (await builder('d3'))!;
          expect(z).toMatchObject({ kind: 'shambler', mood: 'attack' });
          expect(Math.hypot(z.x - d.x, z.y - d.y)).toBeLessThanOrEqual(12 + 16 + 1);
        } },
        { spec: 'The battle is in its second wave and the headquarters is whole', check: async () => {
          await expect(page.getByTestId('seat-wave-bottom-1')).toContainText('2');
          await expect(page.getByTestId('hq-bottom-1')).toHaveAttribute('data-health', '20');
        } }
      ]
    });

    await until(819);

    await steps.step('first-builder-leaves', {
      description: 'Tick 819: he finishes the stretch before the next blow and leaves the field, spent. His twelve stretches stand, half the circle, from where he was made to where the second builder was made',
      verifications: [
        { spec: 'Builder d3 is gone; his twelfth stretch ends at (986, 342), where d4 began', check: async () => {
          expect((await state()).defenders.map((d) => d.id)).toEqual(['d1', 'd2', 'd4']);
          expect(await wall('w21')).toMatchObject({ bx: 986, by: 342, doneAt: 819 });
          await expect(page.getByTestId('work-w21')).toHaveAttribute('data-done', 'true');
        } },
        { spec: 'Of the circle 21 stretches stand: his twelve and nine of d4\'s, who is on his tenth with 3 left', check: async () => {
          expect(await inner()).toHaveLength(21);
          expect(await builder('d4')).toMatchObject({ supply: 3, turned: 9, quarry: 'w22' });
        } }
      ]
    });

    await until(869);
    await control.click();
    await order(900, 720);

    await steps.step('recruited-on-the-wall', {
      description: 'Tick 869: the second builder is raising his eleventh stretch, which starts where the general stands. The player recruits a third builder there, for 8 coins: the price starts again with each wave. The stretch ahead of him is walled already, or going up, so he builds nothing: he walks it, behind the second builder. The general is sent on to (900, 720)',
      verifications: [
        { spec: 'Builder d5 stands at (693, 637) with 12 stretches, walking, with no work of his own', check: async () => {
          expect(await builder('d5')).toMatchObject({ kind: 'waller', x: 693, y: 637, sx: 693, sy: 637, doing: 'walk', quarry: null, supply: 12, turned: 0 });
          await expect(page.getByTestId('defender-d5')).toHaveAttribute('data-doing', 'walk');
          await expect(page.getByTestId('defender-d5')).toHaveAttribute('data-building', 'false');
        } },
        { spec: 'No stretch was begun for him: the last on the field is still w23, d4\'s, from (692.9, 636.5), 35% built', check: async () => {
          const s = await state();
          expect(s.worksStarted).toBe(23);
          expect(await wall('w23')).toMatchObject({ ax: 692.9, ay: 636.5, bx: 648.3, by: 602.5, startedAt: 849, doneAt: 906 });
          expect(await builder('d4')).toMatchObject({ quarry: 'w23', supply: 2 });
        } },
        { spec: 'The purse, 49 with the bounties of nine zombies, holds 41', check: async () => {
          expect((await state()).defeated).toBe(9);
          await expect(purse).toHaveText('41');
        } }
      ]
    });

    await until(906);

    await steps.step('circle-is-not-closed', {
      description: 'Tick 906: the second builder has finished his eleventh stretch, at (648.3, 602.5), with one stretch left in him. The stretch ahead, to where the first builder began, is the last one open: it would close the circle. He does not build it; he turns outward. The third builder is walking the stretch behind him',
      verifications: [
        { spec: 'The circle stands all the way round but for the stretch from (648.3, 602.5) to (614, 558): 23 stretches of 24', check: async () => {
          const walls = await inner();
          expect(walls).toHaveLength(23);
          expect((await state()).works).toHaveLength(23);
          expect(walls.some((w) => Math.hypot(w.ax - 648.3, w.ay - 602.5) < 1)).toBe(false);
          expect(walls.some((w) => Math.hypot(w.bx - 648.3, w.by - 602.5) < 1)).toBe(true);
          expect(walls.some((w) => w.ax === 614 && w.ay === 558)).toBe(true);
        } },
        { spec: 'Builder d4 is bound outward for (598.9, 652.1), 285 units from the hole, building nothing, his last stretch still in him', check: async () => {
          expect(await builder('d4')).toMatchObject({ x: 648.3, y: 602.5, doing: 'out', quarry: null, supply: 1, sx: 598.9, sy: 652.1, turned: 0 });
          expect(out({ x: 598.9, y: 652.1 })).toBeCloseTo(285, 0);
          await expect(page.getByTestId('defender-d4')).toHaveAttribute('data-doing', 'out');
        } },
        { spec: 'Builder d5 is 20 units behind on the walled stretch, with all 12 stretches in him and no supply ring', check: async () => {
          const d = (await builder('d5'))!;
          expect(d).toMatchObject({ doing: 'walk', quarry: null, supply: 12 });
          expect(Math.hypot(d.x - 648.3, d.y - 602.5)).toBeCloseTo(19.5, 0);
          await expect(page.getByTestId('supply-d5')).toHaveCount(0);
        } },
        { spec: 'Nothing crumbled: no rubble lies', check: async () => {
          expect((await state()).rubble).toEqual([]);
        } }
      ]
    });

    await until(935);

    await steps.step('outward-without-a-wall', {
      description: 'Tick 935: the second builder walked the 70 units out at 2.5 units a tick and built nothing on the way: a wall there would shut the way out. At (598.9, 652.1) he begins the first stretch of a new circle, 285 units from the hole. The third builder came to the gap at tick 926, would not close the circle either, and is following him out',
      verifications: [
        { spec: 'Builder d4 is at work on w24, from (598.9, 652.1) to (553.4, 593.2), due at tick 1010', check: async () => {
          expect(await builder('d4')).toMatchObject({ x: 598.9, y: 652.1, doing: 'stretch', quarry: 'w24', supply: 1 });
          expect(await wall('w24')).toMatchObject({ ax: 598.9, ay: 652.1, bx: 553.4, by: 593.2, startedAt: 935, doneAt: 1010 });
        } },
        { spec: 'No wall joins the circles: w24 is the 24th work begun, and the 23 before it are the inner circle', check: async () => {
          const s = await state();
          expect(s.worksStarted).toBe(24);
          expect(s.works).toHaveLength(24);
          expect(await inner()).toHaveLength(23);
        } },
        { spec: 'Builder d5 is on his way out between the circles, building nothing, with 12 stretches', check: async () => {
          const d = (await builder('d5'))!;
          expect(d).toMatchObject({ doing: 'out', quarry: null, supply: 12 });
          expect(out(d)).toBeGreaterThan(215);
          expect(out(d)).toBeLessThan(285);
        } }
      ]
    });

    await until(960);
    await control.click();
    await order(223, 660);

    await steps.step('fourth-builder', {
      description: 'Tick 960: the general reached (900, 720) at tick 944, below the hole and 288 units from it. The player recruits a fourth builder there for 10 coins and sends the general home. This one is on open ground and builds from the first tick',
      verifications: [
        { spec: 'Builder d6 begins at (900, 720) with stretch w25, to (826.7, 736.7); the purse holds 31', check: async () => {
          expect(await builder('d6')).toMatchObject({ x: 900, y: 720, sx: 900, sy: 720, doing: 'stretch', quarry: 'w25', supply: 12 });
          expect(await wall('w25')).toMatchObject({ ax: 900, ay: 720, bx: 826.7, by: 736.7, startedAt: 960, doneAt: 1036 });
          await expect(purse).toHaveText('31');
        } },
        { spec: 'Builder d5 has come to the new circle and walks the stretch d4 is raising, still with 12 stretches', check: async () => {
          expect(await builder('d5')).toMatchObject({ doing: 'walk', quarry: null, supply: 12, sx: 598.9, sy: 652.6 });
        } }
      ]
    });

    await until(1030);

    await steps.step('builds-on-beyond', {
      description: 'Tick 1030: the second builder finished his twelfth stretch at tick 1010 and left. The third walked it to its end and, where the wall stops, begins to build, his 12 stretches untouched',
      verifications: [
        { spec: 'Builder d4 is gone and his stretch of the new circle stands', check: async () => {
          expect((await state()).defenders.map((d) => d.id)).toEqual(['d1', 'd2', 'd5', 'd6']);
          await expect(page.getByTestId('work-w24')).toHaveAttribute('data-done', 'true');
        } },
        { spec: 'Builder d5 raises his first stretch, w26, from (553.3, 593.6), with 12 stretches', check: async () => {
          expect(await builder('d5')).toMatchObject({ x: 553.3, y: 593.6, doing: 'stretch', quarry: 'w26', supply: 12, turned: 1 });
          expect(await wall('w26')).toMatchObject({ ax: 553.3, ay: 593.6, bx: 524.5, by: 524.9, startedAt: 1030, doneAt: 1105 });
          await expect(page.getByTestId('supply-d5')).toHaveCount(0);
        } }
      ]
    });

    await until(1090);

    await steps.step('zombie-in-the-gap', {
      description: 'Shambler z14 turned hungry at tick 966 inside the circle, with the wall across its straight way to the headquarters. It did not stand at the wall: at tick 1090 it is walking out through the gap',
      verifications: [
        { spec: 'z14 is marching on the headquarters and is in the gap: 216 units from the hole, between the wall ends at (648.3, 602.5) and (614, 558), at least 19 units from each', check: async () => {
          const z = await zombie('z14');
          expect(z).toMatchObject({ kind: 'shambler', mood: 'hunt' });
          expect(out(z)).toBeGreaterThan(210);
          expect(out(z)).toBeLessThan(220);
          expect(Math.hypot(z.x - 648.3, z.y - 602.5)).toBeGreaterThanOrEqual(19);
          expect(Math.hypot(z.x - 614, z.y - 558)).toBeGreaterThanOrEqual(19);
          expect(Math.hypot(z.x - 648.3, z.y - 602.5) + Math.hypot(z.x - 614, z.y - 558)).toBeLessThan(60);
        } },
        { spec: 'The inner circle still stands for 23 stretches of 24', check: async () => {
          expect(await inner()).toHaveLength(23);
        } }
      ]
    });

    await until(1170);

    await steps.step('out-between-the-walls', {
      description: 'Tick 1170: it turned along the inside of the outer wall and has come out past its end at (598.9, 652.1), with open field between it and the headquarters. The fourth builder is raising his fourth stretch a little way off',
      verifications: [
        { spec: 'z14 is 273 units from the hole, outside the inner circle, still marching', check: async () => {
          const z = await zombie('z14');
          expect(z.mood).toBe('hunt');
          expect(out(z)).toBeGreaterThan(268);
          expect(out(z)).toBeLessThan(278);
        } },
        { spec: 'It passed the end of the outer wall at (598.9, 652.1) no nearer than 19 units, and is beyond it', check: async () => {
          const z = await zombie('z14');
          expect(Math.hypot(z.x - 598.9, z.y - 652.1)).toBeGreaterThan(19);
          expect(z.y).toBeGreaterThan(652.1);
        } },
        { spec: 'Builder d6 has raised two stretches and is 76% through his third, w29, with 10 left', check: async () => {
          expect(await builder('d6')).toMatchObject({ supply: 10, turned: 2, quarry: 'w29' });
          await expect(page.getByTestId('work-w29')).toHaveAttribute('aria-label', 'Wall being built, 76% done');
        } }
      ]
    });

    await until(1222);

    await steps.step('zombies-at-the-builder', {
      description: 'It noticed the fourth builder at tick 1174 and went for him, and so did shambler z11 behind it. Both reached him at tick 1203. At tick 1222 he is still building towards them, unhurt, his fourth stretch 45% up; both blows are due on the next tick',
      verifications: [
        { spec: 'Builder d6 has 2 health and 9 stretches left, at work on w31 from (679.8, 711.6)', check: async () => {
          expect(await builder('d6')).toMatchObject({ health: 2, supply: 9, turned: 3, quarry: 'w31' });
          expect(await wall('w31')).toMatchObject({ ax: 679.8, ay: 711.6, bx: 616.2, by: 671.6, startedAt: 1188, doneAt: 1264 });
          await expect(page.getByTestId('work-w31')).toHaveAttribute('aria-label', 'Wall being built, 45% done');
        } },
        { spec: 'Shamblers z11 and z14 are attacking, each with a blow due at tick 1223', check: async () => {
          expect(await zombie('z11')).toMatchObject({ kind: 'shambler', mood: 'attack', strikesAt: 1223 });
          expect(await zombie('z14')).toMatchObject({ kind: 'shambler', mood: 'attack', strikesAt: 1223 });
        } }
      ]
    });

    await until(1223);

    await steps.step('builder-killed', {
      description: 'Tick 1223: the two blows land together and kill him, and the stretch he had not finished goes with him: a wall is nothing until its stretch is finished. What was finished stands',
      verifications: [
        { spec: 'The builder is gone and so is his unfinished stretch, leaving no rubble', check: async () => {
          const s = await state();
          expect(s.defenders.map((d) => d.id)).toEqual(['d1', 'd2', 'd5']);
          expect(s.works.find((w) => w.id === 'w31')).toBeUndefined();
          expect(s.rubble).toEqual([]);
          await expect(page.getByTestId('defender-d6')).toHaveCount(0);
          await expect(page.getByTestId('work-w31')).toHaveCount(0);
        } },
        { spec: 'His three finished stretches stand, from (900, 720) to (679.8, 711.6)', check: async () => {
          for (const id of ['w25', 'w27', 'w29']) await expect(page.getByTestId(`work-${id}`)).toHaveAttribute('data-done', 'true');
          expect(await wall('w29')).toMatchObject({ bx: 679.8, by: 711.6 });
        } },
        { spec: 'The inner circle still stands for 23 stretches of 24', check: async () => {
          expect(await inner()).toHaveLength(23);
        } }
      ]
    });

    await until(1462);

    await steps.step('zombie-reaches-the-defence', {
      description: 'With nobody left to go for, z14 marched on. At tick 1462 it has crossed the field to the headquarters, where the sentries are waiting: it turns and runs from them. The third builder is still at work on the outer circle, with 7 stretches left',
      verifications: [
        { spec: 'z14 is within 160 units of the headquarters at (223, 750), running from a sentry', check: async () => {
          const z = await zombie('z14');
          expect(z.mood).toBe('flee');
          expect(Math.hypot(z.x - 223, z.y - 750)).toBeLessThan(160);
          await expect(page.getByTestId('zombie-z14')).toHaveAttribute('data-mood', 'flee');
        } },
        { spec: 'Builder d5 has raised five stretches of the outer circle and has 7 left', check: async () => {
          expect(await builder('d5')).toMatchObject({ supply: 7, doing: 'stretch', quarry: 'w34' });
          await expect(page.getByTestId('supply-d5')).toHaveAttribute('data-supply', '7');
        } },
        { spec: 'The headquarters has not been touched, both sentries stand, and no event was rejected', check: async () => {
          const s = await state();
          expect(s.hqs[0].health).toBe(20);
          expect(s.defenders.map((d) => d.kind)).toEqual(['sentry', 'sentry', 'waller']);
          expect(s.diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
