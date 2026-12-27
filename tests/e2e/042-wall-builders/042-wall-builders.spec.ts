import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, sendGeneral, tapField } from '../helpers/battle';

test.describe('042 - Wall builders', () => {
  test('wall builders ring the hole with wall, never closing it, and the zombies find their way out by the gap', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Wall builders, and zombies find their way',
      'A wall is no longer tapped onto the field: the wall\'s control recruits a wall builder, for 8 coins and 2 more each time. Like the ditch digger he walks to the nearest corner of the rings round the hole and builds clockwise, a stretch at a time; where a wall already stands ahead, or the stretch ahead is the last that would close the ring, he moves out a ring; after 12 stretches, half the way round, he leaves. Zombies do not run from him but go for him, and two blows kill him. Three builders ring the hole here, all but one stretch, and half ring it again outside that. The zombies are not trapped: a hungry one walks to the gap, out through it and round the end of the outer wall to the headquarters. (Every kind is known from the start in this battle, so that the builders can work in the quiet of the first wave; zombies are hungry and prices rise as in any battle; the seat starts with 60 coins.)'
    );

    const control = page.getByTestId('seat-recruit-waller-bottom-1');
    const purse = page.getByTestId('seat-purse-bottom-1');
    const state = () => gameState(page);
    const builder = async (id: string) => (await state()).defenders.find((d) => d.id === id);
    const zombie = async (id: string) => (await state()).zombies.find((z) => z.id === id)!;
    /** How far a point is from the hole. */
    const out = (p: { x: number; y: number }) => Math.hypot(p.x - 800, p.y - 450);
    /** The stretches of wall of a ring that stand, in order. */
    const standing = async (ring: number) => {
      const s = await state();
      return s.works.filter((w) => w.kind === 'wall' && w.ring === ring && w.doneAt <= s.tick).map((w) => w.sector!).sort((a, b) => a - b);
    };
    const all = (but: number[]) => Array.from({ length: 24 }, (_, j) => j).filter((j) => !but.includes(j));

    await openTable(page, 10, 2, undefined, false, true, 60, true);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await page.getByTestId('seat-recruit-sentry-bottom-1').click();
    await page.getByTestId('seat-recruit-sentry-bottom-1').click();
    await sendGeneral(page, 'bottom-1', 587, 507, 132);
    await control.click();
    await control.click();

    await steps.step('two-builders-recruited', {
      description: 'The player posted two sentries at home and walked the general out to (587, 507), a corner of the innermost ring, 220 units from the hole. There, at tick 132, the player recruits two wall builders, one after the other; they stand under the general until the next tick',
      verifications: [
        { spec: 'The first cost 8 coins and the second 10; the purse, 60 less 11 for the sentries, holds 31, and a third will cost 12', check: async () => {
          await expect(purse).toHaveText('31');
          await expect(control).toContainText('12');
        } },
        { spec: 'Both stand where the general stands, on corner 11 of ring 0, with 12 stretches and 2 health each', check: async () => {
          const s = await state();
          expect(s.defenders.slice(2)).toEqual([3, 4].map((n) => ({ id: `d${n}`, seat: 'bottom-1', kind: 'waller', px: 587, py: 507, x: 587, y: 507, strikesAt: 0, quarry: null, health: 2, supply: 12, ring: 0, sector: 11 })));
          await expect(page.getByTestId('defender-d3')).toHaveAttribute('data-kind', 'waller');
        } },
        { spec: 'The wall control is where the wall\'s control always was, after the ditch digger\'s, and no wall is on the field', check: async () => {
          await expect(page.locator('[data-testid^="seat-recruit-"][data-testid$="-bottom-1"]').last()).toHaveAttribute('data-testid', 'seat-recruit-waller-bottom-1');
          await expect(page.getByTestId(/^work-w/)).toHaveCount(0);
        } }
      ]
    });

    await page.getByTestId('general-bottom-1').click();
    await tapField(page, 1013, 393);
    await advance(page, 15);

    await steps.step('second-builder-moves-outward', {
      description: 'The general walks on, across the field. At tick 147 the first builder is raising the stretch ahead of the corner. The second found that stretch taken and is walking out to the next ring, 70 units further from the hole',
      verifications: [
        { spec: 'The first builder is at work on stretch 11 of ring 0, begun at tick 133 and due at tick 191', check: async () => {
          const s = await state();
          expect(s.works).toEqual([{ id: 'w1', seat: 'bottom-1', kind: 'wall', ax: 587, ay: 507, bx: 580, by: 450, startedAt: 133, doneAt: 191, health: 5, ring: 0, sector: 11 }]);
          expect(await builder('d3')).toMatchObject({ quarry: 'w1', ring: 0, sector: 11 });
          await expect(page.getByTestId('defender-d3')).toHaveAttribute('data-building', 'true');
        } },
        { spec: 'The second is bound for corner 11 of ring 1, between the rings, building nothing and with all 12 stretches in him', check: async () => {
          const d = (await builder('d4'))!;
          expect(d).toMatchObject({ quarry: null, ring: 1, sector: 11, supply: 12 });
          expect(out(d)).toBeGreaterThan(220);
          expect(out(d)).toBeLessThan(290);
          await expect(page.getByTestId('defender-d4')).toHaveAttribute('data-building', 'false');
        } }
      ]
    });

    await advance(page, 132);
    await control.click();
    await page.getByTestId('general-bottom-1').click();
    await tapField(page, 223, 660);

    await steps.step('third-builder-opposite', {
      description: 'At tick 279 the general, who cut down a zombie on the way past the hole, is at (1013, 393), the opposite corner of the innermost ring. The player recruits a third builder there for 12 coins and sends the general home',
      verifications: [
        { spec: 'The third builder stands on corner 23 of ring 0, half the ring away from where the first began; the purse holds 21', check: async () => {
          expect(await builder('d5')).toMatchObject({ kind: 'waller', x: 1013, y: 393, ring: 0, sector: 23, supply: 12, quarry: null });
          await expect(purse).toHaveText('21');
        } },
        { spec: 'The first builder has raised two stretches of ring 0 and the second one of ring 1; each is at work on his next', check: async () => {
          expect(await standing(0)).toEqual([11, 12]);
          expect(await standing(1)).toEqual([11]);
          expect(await builder('d3')).toMatchObject({ supply: 10, ring: 0, sector: 13 });
          expect(await builder('d4')).toMatchObject({ supply: 11, ring: 1, sector: 12 });
        } }
      ]
    });

    await advance(page, 551);

    await steps.step('first-builder-leaves', {
      description: 'At tick 830 the first builder has raised his 12 stretches, half the ring, and has left the field: he finished the last a tick ago, at the corner where the third began. The second wave has begun',
      verifications: [
        { spec: 'The first builder is gone; stretches 11 to 22 of ring 0 are his', check: async () => {
          const s = await state();
          expect(s.defenders.map((d) => d.id)).toEqual(['d1', 'd2', 'd4', 'd5']);
          expect(s.works.filter((w) => w.ring === 0 && w.sector! >= 11 && w.sector! <= 22 && w.doneAt <= 829)).toHaveLength(12);
        } },
        { spec: 'The third has raised nine from the far side and has 3 stretches left; two stretches of ring 0 are still open besides the one he is at', check: async () => {
          expect(await standing(0)).toEqual(all([8, 9, 10]));
          expect(await builder('d5')).toMatchObject({ supply: 3, ring: 0, sector: 8 });
          await expect(page.getByTestId('supply-d5')).toHaveAttribute('data-supply', '3');
        } },
        { spec: 'The battle is in its second wave and the headquarters is whole', check: async () => {
          await expect(page.getByTestId('seat-wave-bottom-1')).toContainText('2');
          await expect(page.getByTestId('hq-bottom-1')).toHaveAttribute('data-health', '20');
        } }
      ]
    });

    await advance(page, 88);

    await steps.step('ring-is-not-closed', {
      description: 'At tick 918 the third builder has come to the corner at (609, 560) with one stretch left in him. The stretch ahead is the last one open: it would close the ring. He does not build it; he moves out to the next ring. A runner, z16, is already at him',
      verifications: [
        { spec: 'Ring 0 stands all the way round but for stretch 10, from (609, 560) to (587, 507): 23 stretches of 24', check: async () => {
          expect(await standing(0)).toEqual(all([10]));
          expect((await state()).works.filter((w) => w.ring === 0)).toHaveLength(23);
        } },
        { spec: 'The builder is bound for corner 10 of ring 1, building nothing, his last stretch still in him', check: async () => {
          expect(await builder('d5')).toMatchObject({ x: 609, y: 560, ring: 1, sector: 10, supply: 1, quarry: null });
        } },
        { spec: 'Nothing crumbled: no rubble lies', check: async () => {
          expect((await state()).rubble).toEqual([]);
        } },
        { spec: 'Runner z16 is within reach of him, winding up its blow', check: async () => {
          const z = await zombie('z16');
          const d = (await builder('d5'))!;
          expect(z).toMatchObject({ kind: 'runner', mood: 'attack' });
          expect(Math.hypot(z.x - d.x, z.y - d.y)).toBeLessThanOrEqual(12 + 16 + 1e-6);
        } }
      ]
    });

    await advance(page, 71);

    await steps.step('builder-struck', {
      description: 'He outwalked the runner on his way out and began a stretch on ring 1, beside the second builder\'s wall. The runner caught him up at work on it: at tick 989 it lands its first blow',
      verifications: [
        { spec: 'The builder has 1 health left of 2, and his wounds show', check: async () => {
          expect(await builder('d5')).toMatchObject({ health: 1, ring: 1, sector: 10, quarry: 'w35' });
          await expect(page.getByTestId('wounds-d5')).toBeVisible();
        } },
        { spec: 'His stretch, from (549, 595) to (520, 525), is going up', check: async () => {
          const s = await state();
          expect(s.works.find((w) => w.id === 'w35')).toMatchObject({ kind: 'wall', ring: 1, sector: 10, ax: 549, ay: 595, bx: 520, by: 525 });
          await expect(page.getByTestId('work-w35')).toHaveAttribute('data-done', 'false');
        } },
        { spec: 'The runner\'s next blow is due at tick 1009', check: async () => {
          expect(await zombie('z16')).toMatchObject({ mood: 'attack', strikesAt: 1009 });
        } }
      ]
    });

    await advance(page, 20);

    await steps.step('builder-killed', {
      description: 'At tick 1009 the second blow kills him, and the stretch he had not finished goes with him. What was finished stands',
      verifications: [
        { spec: 'The builder is gone and so is his unfinished stretch, leaving no rubble', check: async () => {
          const s = await state();
          expect(s.defenders.map((d) => d.id)).toEqual(['d1', 'd2', 'd4']);
          expect(s.works.find((w) => w.id === 'w35')).toBeUndefined();
          expect(s.rubble).toEqual([]);
          await expect(page.getByTestId('defender-d5')).toHaveCount(0);
          await expect(page.getByTestId('work-w35')).toHaveCount(0);
        } },
        { spec: 'Ring 0 still stands for 23 stretches of 24', check: async () => {
          expect(await standing(0)).toEqual(all([10]));
        } }
      ]
    });

    await advance(page, 113);

    await steps.step('zombie-in-the-gap', {
      description: 'The second builder raised his 12 stretches of ring 1 and left at tick 1073. Zombie z11 turned hungry at tick 870 on the far side of the hole from the headquarters, with the wall across its straight way there. It did not stand at the wall: at tick 1122 it is walking out through the gap',
      verifications: [
        { spec: 'Ring 1 stands from stretch 11 to stretch 22, outside the wall of ring 0, and no builder is left', check: async () => {
          expect(await standing(1)).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22]);
          expect((await state()).defenders.map((d) => d.kind)).toEqual(['sentry', 'sentry']);
        } },
        { spec: 'z11 is marching on the headquarters and is in the gap: on the ring, 220 units from the hole, between the corners at (609, 560) and (587, 507), at least 19 units from each', check: async () => {
          const z = await zombie('z11');
          expect(z.mood).toBe('hunt');
          expect(out(z)).toBeGreaterThan(215);
          expect(out(z)).toBeLessThan(225);
          expect(Math.hypot(z.x - 609, z.y - 560)).toBeGreaterThanOrEqual(19);
          expect(Math.hypot(z.x - 587, z.y - 507)).toBeGreaterThanOrEqual(19);
          expect(Math.hypot(z.x - 609, z.y - 560) + Math.hypot(z.x - 587, z.y - 507)).toBeLessThan(60);
        } }
      ]
    });

    await advance(page, 62);

    await steps.step('out-between-the-walls', {
      description: 'At tick 1184 it has come out between the walls: past the end of the outer wall at (520, 525) and beyond the second ring, with open field between it and the headquarters',
      verifications: [
        { spec: 'z11 is 290 units from the hole, outside both rings, still marching', check: async () => {
          const z = await zombie('z11');
          expect(z.mood).toBe('hunt');
          expect(out(z)).toBeGreaterThanOrEqual(290);
          expect(out(z)).toBeLessThan(293);
        } },
        { spec: 'It passed the end of the outer wall at (520, 525) no nearer than 19 units', check: async () => {
          const z = await zombie('z11');
          expect(Math.hypot(z.x - 520, z.y - 525)).toBeGreaterThan(19);
          expect(z.y).toBeGreaterThan(525);
        } }
      ]
    });

    await advance(page, 195);

    await steps.step('zombie-reaches-the-defence', {
      description: 'At tick 1379 it has crossed the field to the headquarters, where the sentries are waiting: it turns and runs from them.',
      verifications: [
        { spec: 'z11 is within 140 units of the headquarters at (223, 750), running from a sentry', check: async () => {
          const z = await zombie('z11');
          expect(z.mood).toBe('flee');
          expect(Math.hypot(z.x - 223, z.y - 750)).toBeLessThan(140);
          await expect(page.getByTestId('zombie-z11')).toHaveAttribute('data-mood', 'flee');
        } },
        { spec: 'The headquarters has not been touched, both sentries stand, and no event was rejected', check: async () => {
          const s = await state();
          expect(s.hqs[0].health).toBe(20);
          expect(s.defenders.map((d) => d.kind)).toEqual(['sentry', 'sentry']);
          expect(s.diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
