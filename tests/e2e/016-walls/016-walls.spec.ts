import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, sendGeneral, tapField } from '../helpers/battle';

test.describe('016 - Walls', () => {
  test('a wall builder raises a wall, and a zombie making for the headquarters finds its way round it', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Walls',
      'The second of the works. A wall is raised by a wall builder, recruited for 8 coins where the general stands: he walks to the nearest corner of the rings round the hole and builds clockwise, a stretch at a time, at 1 unit a tick. Once a stretch is finished no zombie can cross it: one that wanders into it turns away, and one that is marching on a headquarters behind it finds its way round the end. Generals and defenders pass through, and arrows fly over. (Zombies are hungry in this battle: 300 ticks out of the hole they march on the headquarters.)'
    );

    const control = page.getByTestId('seat-recruit-waller-bottom-1');
    const purse = page.getByTestId('seat-purse-bottom-1');
    const wall = page.getByTestId('work-w1');
    const builder = page.getByTestId('defender-d1');
    // The first stretch runs from (306, 735) to (249, 598), between the hole and the headquarters at (223, 750); this is how far a point is from its line, and on which side (the hole's side is positive).
    const side = (p: { x: number; y: number }) => ((249 - 306) * (p.y - 735) - (598 - 735) * (p.x - 306)) / Math.hypot(57, 137);

    await openTable(page, 1234, 1, undefined, false, true);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await sendGeneral(page, 'bottom-1', 306, 735, 45);
    await control.click();
    await page.getByTestId('general-bottom-1').click();
    await tapField(page, 223, 660);

    await advance(page, 20);

    await steps.step('builder-recruited', {
      description: 'The general stepped out to (306, 735), a corner of the sixth ring from the hole, and at tick 45 the player recruited a wall builder there for 8 coins and sent the general home. Twenty ticks later the general has left him by his corner, the first few units of wall begun',
      verifications: [
        { spec: 'The wall control shows its price, and the purse is down from 10 to 2', check: async () => {
          await expect(control).toContainText('8');
          await expect(purse).toHaveText('2');
        } },
        { spec: 'The builder is a few units out from corner 10 of ring 5, where the general stood, with 12 stretches in him', check: async () => {
          const d = (await gameState(page)).defenders[0];
          expect(d).toMatchObject({ id: 'd1', seat: 'bottom-1', kind: 'waller', px: 306, py: 735, health: 2, supply: 12, ring: 5, sector: 10 });
          expect(Math.hypot(d.x - 306, d.y - 735)).toBeLessThan(22);
          await expect(builder).toHaveAttribute('data-kind', 'waller');
        } },
        { spec: 'The stretch ahead of him is marked out and begun: he started on it the tick after he was recruited', check: async () => {
          expect((await gameState(page)).works).toMatchObject([{ id: 'w1', kind: 'wall', startedAt: 46 }]);
          await expect(wall).toHaveAttribute('data-done', 'false');
        } }
      ]
    });

    await advance(page, 56);

    await steps.step('wall-half-built', {
      description: 'At tick 121 half of the stretch stands, grey while it goes up, and he stands at the end of what is built',
      verifications: [
        { spec: 'A wall runs from (306, 735) to (249, 598), 148 units, started at tick 46 and due at tick 195; it is 50% done', check: async () => {
          expect((await gameState(page)).works).toEqual([{ id: 'w1', seat: 'bottom-1', kind: 'wall', ax: 306, ay: 735, bx: 249, by: 598, startedAt: 46, doneAt: 195, health: 5, ring: 5, sector: 10 }]);
          await expect(wall).toHaveAttribute('aria-label', 'Wall being built, 50% done');
        } },
        { spec: 'The builder is half way along it, at work on it', check: async () => {
          const d = (await gameState(page)).defenders[0];
          expect(d).toMatchObject({ quarry: 'w1', supply: 12 });
          expect(Math.hypot(d.x - 306, d.y - 735)).toBeCloseTo((148.4 * 75) / 149, 1);
          await expect(builder).toHaveAttribute('data-building', 'true');
        } }
      ]
    });

    await advance(page, 74);

    await steps.step('wall-finished', {
      description: 'At tick 195 the stretch is finished: pale stone. The builder, a stretch the poorer, has begun the next one, on towards (230, 450)',
      verifications: [
        { spec: 'The first stretch is done and its marking-out line is gone', check: async () => {
          await expect(wall).toHaveAttribute('data-done', 'true');
          await expect(wall.locator('.plan')).toHaveCount(0);
        } },
        { spec: 'The builder stands at its far corner with 11 stretches left, at work on the second', check: async () => {
          const s = await gameState(page);
          expect(s.defenders[0]).toMatchObject({ x: 249, y: 598, supply: 11, ring: 5, sector: 11, quarry: 'w2' });
          expect(s.works[1]).toMatchObject({ id: 'w2', ax: 249, ay: 598, bx: 230, by: 450, startedAt: 195, doneAt: 345 });
          await expect(page.getByTestId('supply-d1')).toHaveAttribute('data-supply', '11');
        } }
      ]
    });

    await advance(page, 615);

    await steps.step('zombie-rounds-the-wall', {
      description: 'The builder raised five stretches, up the left of the field, and left where the ring runs off it. At tick 810 zombie z5, hungry and marching on the headquarters, has come to the wall that lies across its way and is walking round the lower end of it',
      verifications: [
        { spec: 'Five stretches stand and the builder is gone', check: async () => {
          const s = await gameState(page);
          expect(s.works.map((w) => [w.sector, w.doneAt <= s.tick])).toEqual([[10, true], [11, true], [12, true], [13, true], [14, true]]);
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
