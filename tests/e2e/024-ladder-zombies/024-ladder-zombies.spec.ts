import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, sendGeneral, tapField } from '../helpers/battle';

test.describe('024 - Ladder zombies', () => {
  test('a ladder zombie holds a ladder over a wall, and a zombie on the march takes it as its way', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Ladder zombies',
      'The seventh wave brings ladder zombies: every fifth zombie of it, beginning with the first. One that notices a standing wall within 140 units walks to the nearest point of it, stops 20 units from its line and holds a ladder over it for as long as it stands there. The ladder is part of the ways the zombies find: a zombie marching on a headquarters walks to the ladder and over the wall where that is shorter than going round. (Zombies are hungry in this battle: 300 ticks out of the hole they march on the headquarters.)'
    );

    const zombie = async (id: string) => (await gameState(page)).zombies.find((z) => z.id === id)!;
    // The second stretch runs from (548.9, 595) to (520, 525). How far a point is from its line, positive on the hole's side.
    const side = (p: { x: number; y: number }) => ((520 - 548.9) * (p.y - 595) - (525 - 595) * (p.x - 548.9)) / Math.hypot(28.9, 70);

    await openTable(page, 1234, undefined, 7, false, true);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await sendGeneral(page, 'bottom-1', 595, 655, 125);
    await page.getByTestId('seat-recruit-waller-bottom-1').click();
    await page.getByTestId('general-bottom-1').click();
    await tapField(page, 223, 660);
    await advance(page, 152);

    await steps.step('wall-finished', {
      description: 'A battle begun at the seventh wave. The player recruited a wall builder at (595, 655) at tick 125 and sent the general home; at tick 277 two stretches stand between the hole and the headquarters and he has begun a third',
      verifications: [
        { spec: 'Two stretches of his circle, 290 units from the hole, stand, from (595, 655) by (548.9, 595) to (520, 525)', check: async () => {
          const s = await gameState(page);
          expect(s.works).toMatchObject([{ id: 'w1', kind: 'wall', ax: 595, ay: 655, bx: 548.9, by: 595, startedAt: 125, doneAt: 201 }, { id: 'w2', kind: 'wall', ax: 548.9, ay: 595, bx: 520, by: 525, doneAt: 277 }, { id: 'w3', startedAt: 277 }]);
          await expect(page.getByTestId('work-w2')).toHaveAttribute('data-done', 'true');
        } },
        { spec: 'The battle is in its seventh wave and ladder zombie z1 is out, wandering', check: async () => {
          await expect(page.getByTestId('seat-wave-bottom-1')).toContainText('7');
          expect(await zombie('z1')).toMatchObject({ kind: 'ladder', mood: 'wander' });
        } },
        { spec: 'No ladder is up', check: async () => {
          await expect(page.locator('[data-testid^="ladder-"]')).toHaveCount(0);
        } }
      ]
    });

    await advance(page, 177);

    await steps.step('ladder-up', {
      description: 'Zombies killed the builder at tick 346, and his unfinished third stretch went with him. Ladder zombie z1 noticed the wall and walked up to it. At tick 454 it is in place, 20 units from the second stretch, and its ladder lies over the wall',
      verifications: [
        { spec: 'The builder is gone and two stretches are left', check: async () => {
          const s = await gameState(page);
          expect(s.defenders).toEqual([]);
          expect(s.works.map((w) => w.id)).toEqual(['w1', 'w2']);
        } },
        { spec: 'z1 stands 20 units from the end of the second stretch at (520, 525), on the hole\'s side, in place', check: async () => {
          const z = await zombie('z1');
          expect(Math.hypot(z.x - 520, z.y - 525)).toBeCloseTo(20, 6);
          expect(z.mood).toBe('attack');
        } },
        { spec: 'One ladder is drawn, over the second stretch', check: async () => {
          await expect(page.locator('[data-testid^="ladder-"]')).toHaveCount(1);
          await expect(page.getByTestId('ladder-z1')).toHaveAttribute('data-wall', 'w2');
        } }
      ]
    });

    await advance(page, 103);

    await steps.step('zombie-comes-to-the-ladder', {
      description: 'At tick 557 stalker z17, hungry and marching on the headquarters, has come to the foot of the ladder: its way lies over the wall here, not round the end of it. (Breakers are at work on both stretches in the meantime.)',
      verifications: [
        { spec: 'z17 is marching (not gone for anything it sees) and is at the wall on the hole\'s side, within 30 units of the ladder zombie', check: async () => {
          const z = await zombie('z17');
          const holder = await zombie('z1');
          expect(z).toMatchObject({ kind: 'stalker', mood: 'hunt' });
          expect(side(z)).toBeGreaterThan(0);
          expect(side(z)).toBeLessThan(19);
          expect(Math.hypot(z.x - holder.x, z.y - holder.y)).toBeLessThan(30);
        } },
        { spec: 'The ladder is still up over the second stretch, which stands with 4 of 5 left', check: async () => {
          await expect(page.getByTestId('ladder-z1')).toHaveAttribute('data-wall', 'w2');
          await expect(page.getByTestId('work-w2')).toHaveAttribute('data-health', '4');
        } }
      ]
    });

    await advance(page, 10);

    await steps.step('zombie-on-the-ladder', {
      description: 'At tick 567 the stalker is on the ladder, over the wall itself',
      verifications: [
        { spec: 'z17 is within 8 units of the wall\'s line, where no zombie can stand without a ladder', check: async () => {
          expect(Math.abs(side(await zombie('z17')))).toBeLessThan(8);
        } }
      ]
    });

    await advance(page, 20);

    await steps.step('zombie-over-the-wall', {
      description: 'At tick 587 the stalker is down on the far side and marching on towards the headquarters. The ladder zombie stands at the wall yet, for the next one',
      verifications: [
        { spec: 'z17 is beyond the wall, more than 19 units from its line, still marching', check: async () => {
          const z = await zombie('z17');
          expect(side(z)).toBeLessThan(-19);
          expect(z.mood).toBe('hunt');
        } },
        { spec: 'The ladder zombie has not moved and its ladder is still up', check: async () => {
          expect(await zombie('z1')).toMatchObject({ mood: 'attack' });
          await expect(page.getByTestId('ladder-z1')).toBeVisible();
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
