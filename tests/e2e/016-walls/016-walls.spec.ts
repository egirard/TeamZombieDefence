import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, sendGeneral, tapField } from '../helpers/battle';

test.describe('016 - Walls', () => {
  test('a wall builder raises a wall, and a zombie making for the headquarters finds its way round it', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Walls',
      'The second of the works. A wall is raised by a wall builder, recruited for 8 coins where the general stands: he starts building there and then, clockwise round the hole on the circle through that spot, a stretch (a twenty-fourth of the way round) at a time, at 1 unit a tick. Once a stretch is finished no zombie can cross it: one that wanders into it turns away, and one that is marching on a headquarters behind it finds its way round the end. Generals and defenders pass through, and arrows fly over. (Zombies are hungry in this battle: 300 ticks out of the hole they march on the headquarters.)'
    );

    const control = page.getByTestId('seat-recruit-waller-bottom-1');
    const purse = page.getByTestId('seat-purse-bottom-1');
    const wall = page.getByTestId('work-w1');
    const builder = page.getByTestId('defender-d1');
    // The first stretch runs from (306, 735) to (249.1, 597.4), between the hole and the headquarters at (223, 750); this is how far a point is from its line, and on which side (the hole's side is positive).
    const side = (p: { x: number; y: number }) => ((249.1 - 306) * (p.y - 735) - (597.4 - 735) * (p.x - 306)) / Math.hypot(56.9, 137.6);

    await openTable(page, 1234, 1, undefined, false, true);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await sendGeneral(page, 'bottom-1', 306, 735, 45);
    await control.click();
    await page.getByTestId('general-bottom-1').click();
    await tapField(page, 223, 660);

    await advance(page, 20);

    await steps.step('builder-recruited', {
      description: 'The general stepped out to (306, 735), 570 units from the hole, and at tick 45 the player recruited a wall builder there for 8 coins and sent the general home. The builder began his wall on that spot on that tick; twenty ticks later the general has left him to it, the first twenty units of wall begun',
      verifications: [
        { spec: 'The wall control shows its price, and the purse is down from 10 to 2', check: async () => {
          await expect(control).toContainText('8');
          await expect(purse).toHaveText('2');
        } },
        { spec: 'The builder is 20 units out from where the general stood, the start of his circle, with 12 stretches in him', check: async () => {
          const d = (await gameState(page)).defenders[0];
          expect(d).toMatchObject({ id: 'd1', seat: 'bottom-1', kind: 'waller', px: 306, py: 735, health: 2, supply: 12, sx: 306, sy: 735, turned: 0, doing: 'stretch', quarry: 'w1' });
          expect(Math.hypot(d.x - 306, d.y - 735)).toBeCloseTo((148.9 * 20) / 149, 1);
          await expect(builder).toHaveAttribute('data-kind', 'waller');
        } },
        { spec: 'The stretch ahead of him is marked out and begun: he started on it the tick he was recruited', check: async () => {
          expect((await gameState(page)).works).toMatchObject([{ id: 'w1', kind: 'wall', ax: 306, ay: 735, startedAt: 45 }]);
          await expect(wall).toHaveAttribute('data-done', 'false');
        } }
      ]
    });

    await advance(page, 55);

    await steps.step('wall-half-built', {
      description: 'At tick 120 half of the stretch stands, grey while it goes up, and he stands at the end of what is built',
      verifications: [
        { spec: 'A wall runs from (306, 735) to (249.1, 597.4), 149 units along the circle 570 units from the hole, started at tick 45 and due at tick 194; it is 50% done', check: async () => {
          expect((await gameState(page)).works).toEqual([{ id: 'w1', seat: 'bottom-1', kind: 'wall', ax: 306, ay: 735, bx: 249.1, by: 597.4, startedAt: 45, doneAt: 194, health: 5 }]);
          await expect(wall).toHaveAttribute('aria-label', 'Wall being built, 50% done');
        } },
        { spec: 'The builder is half way along it, at work on it', check: async () => {
          const d = (await gameState(page)).defenders[0];
          expect(d).toMatchObject({ quarry: 'w1', supply: 12 });
          expect(Math.hypot(d.x - 306, d.y - 735)).toBeCloseTo((148.9 * 75) / 149, 1);
          await expect(builder).toHaveAttribute('data-building', 'true');
        } }
      ]
    });

    await advance(page, 74);

    await steps.step('wall-finished', {
      description: 'At tick 194 the stretch is finished: pale stone. The builder, a stretch the poorer, has begun the next one, on towards (229.7, 449.8)',
      verifications: [
        { spec: 'The first stretch is done and its marking-out line is gone', check: async () => {
          await expect(wall).toHaveAttribute('data-done', 'true');
          await expect(wall.locator('.plan')).toHaveCount(0);
        } },
        { spec: 'The builder stands at its far corner with 11 stretches left, at work on the second', check: async () => {
          const s = await gameState(page);
          expect(s.defenders[0]).toMatchObject({ x: 249.1, y: 597.4, supply: 11, turned: 1, quarry: 'w2' });
          expect(s.works[1]).toMatchObject({ id: 'w2', ax: 249.1, ay: 597.4, bx: 229.7, by: 449.8, startedAt: 194, doneAt: 343 });
          await expect(page.getByTestId('supply-d1')).toHaveAttribute('data-supply', '11');
        } }
      ]
    });

    await advance(page, 616);

    await steps.step('zombie-rounds-the-wall', {
      description: 'The builder raised five stretches, up the left of the field, and left where his circle runs off it. At tick 810 zombie z5, hungry and marching on the headquarters, has come to the wall that lies across its way and is walking round the lower end of it',
      verifications: [
        { spec: 'Five stretches stand and the builder is gone', check: async () => {
          const s = await gameState(page);
          expect(s.works.map((w) => [w.id, w.kind, w.doneAt <= s.tick])).toEqual([1, 2, 3, 4, 5].map((n) => [`w${n}`, 'wall', true]));
          expect([s.works[4].bx, s.works[4].by, s.works[4].doneAt]).toEqual([396.9, 46.6, 790]);
          expect(s.defenders).toEqual([]);
        } },
        { spec: 'z5 has seen the headquarters (red eyes); it is below the end of the wall at (306, 735), no nearer to it than 19 units, and has not gone through', check: async () => {
          const z = (await gameState(page)).zombies.find((x) => x.id === 'z5')!;
          await expect(page.getByTestId('zombie-z5')).toHaveAttribute('data-mood', 'approach');
          expect(z.y).toBeGreaterThan(735 + 19);
          expect(Math.hypot(z.x - 306, z.y - 735)).toBeGreaterThanOrEqual(19);
          expect(Math.hypot(z.x - 306, z.y - 735)).toBeLessThan(35);
        } }
      ]
    });

    await advance(page, 35);

    await steps.step('zombie-at-the-headquarters', {
      description: 'At tick 845 it has come round the end and reached the headquarters behind the wall',
      verifications: [
        { spec: 'The zombie is on the headquarters\' side of the wall, touching the headquarters and attacking', check: async () => {
          const z = (await gameState(page)).zombies.find((x) => x.id === 'z5')!;
          expect(side(z)).toBeLessThan(0);
          expect(Math.hypot(z.x - 223, z.y - 750)).toBeCloseTo(57, 6);
          await expect(page.getByTestId('zombie-z5')).toHaveAttribute('data-mood', 'attack');
        } },
        { spec: 'The headquarters has not been hit yet and no event was rejected', check: async () => {
          await expect(page.getByTestId('hq-bottom-1')).toHaveAttribute('data-health', '20');
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
