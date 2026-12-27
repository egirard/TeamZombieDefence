import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, sendGeneral, tapField } from '../helpers/battle';

test.describe('023 - Breakers break walls', () => {
  test('breakers make for a standing stretch of wall and break it down blow by blow', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Breakers break walls',
      'The sixth wave brings breakers: every third zombie of it. A breaker that notices a standing stretch of wall within 140 units walks to the nearest point of it, stops 20 units from its line and strikes it every 20 ticks. A stretch takes 5 blows; then it falls, leaving rubble for ten seconds, and the breakers go on to the next. A stretch still going up does not interest them.'
    );

    const wall = page.getByTestId('work-w1');
    const stretch = async (id: string) => (await gameState(page)).works.find((w) => w.id === id);
    const zombie = async (id: string) => (await gameState(page)).zombies.find((z) => z.id === id)!;
    // The first stretch runs from (488, 630) to (452, 543.1): how far a point is from its line.
    const fromLine = (p: { x: number; y: number }) => Math.abs((452 - 488) * (p.y - 630) - (543.1 - 630) * (p.x - 488)) / Math.hypot(36, 86.9);

    await openTable(page, 1234, undefined, 6);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await sendGeneral(page, 'bottom-1', 488, 630, 100);
    await page.getByTestId('seat-recruit-waller-bottom-1').click();
    await page.getByTestId('general-bottom-1').click();
    await tapField(page, 223, 660);
    await advance(page, 95);

    await steps.step('wall-finished', {
      description: 'A battle begun at the sixth wave. The player recruited a wall builder at (488, 630) at tick 100 and sent the general home; he began his wall there on that tick, at tick 195 his first stretch stands and he has begun the second',
      verifications: [
        { spec: 'The first stretch, from (488, 630) to (452, 543.1), is done and takes 5 blows; the second is going up', check: async () => {
          const s = await gameState(page);
          expect(s.works).toMatchObject([{ id: 'w1', kind: 'wall', ax: 488, ay: 630, bx: 452, by: 543.1, startedAt: 100, doneAt: 195, health: 5 }, { id: 'w2', kind: 'wall', startedAt: 195, doneAt: 289 }]);
          await expect(wall).toHaveAttribute('data-done', 'true');
          await expect(wall).toHaveAttribute('data-health', '5');
        } },
        { spec: 'The battle is in its sixth wave and breakers are out', check: async () => {
          await expect(page.getByTestId('seat-wave-bottom-1')).toContainText('6');
          expect((await gameState(page)).zombies.filter((z) => z.kind === 'breaker').length).toBeGreaterThan(0);
        } }
      ]
    });

    await advance(page, 240);

    await steps.step('breaker-notices-the-wall', {
      description: 'At tick 435 breaker z6 has wandered within 140 units of the first stretch and turns towards it',
      verifications: [
        { spec: 'z6 is approaching (red eyes), between 20 and 140 units from the wall', check: async () => {
          await expect(page.getByTestId('zombie-z6')).toHaveAttribute('data-mood', 'approach');
          const z = await zombie('z6');
          expect(fromLine(z)).toBeLessThanOrEqual(140);
          expect(fromLine(z)).toBeGreaterThan(100);
        } },
        { spec: 'The wall has not been touched', check: async () => {
          expect((await stretch('w1'))!.health).toBe(5);
        } }
      ]
    });

    await advance(page, 112);

    await steps.step('first-blow', {
      description: 'The breaker reached the wall at tick 527. At tick 547 it lands its first blow; a second breaker, z11, has come up beside it',
      verifications: [
        { spec: 'z6 stands 20 units from the wall\'s line, attacking, and its next blow is due at tick 567', check: async () => {
          const z = await zombie('z6');
          expect(fromLine(z)).toBeCloseTo(20, 6);
          expect(z).toMatchObject({ mood: 'attack', strikesAt: 567 });
        } },
        { spec: 'The wall has 4 of 5 left and shows a breach', check: async () => {
          await expect(wall).toHaveAttribute('data-health', '4');
          await expect(page.getByTestId('work-breach-w1')).toBeVisible();
        } },
        { spec: 'z11 is at the wall too, its first blow due at tick 565', check: async () => {
          expect(await zombie('z11')).toMatchObject({ kind: 'breaker', mood: 'attack', strikesAt: 565 });
        } }
      ]
    });

    await advance(page, 38);

    await steps.step('wall-nearly-down', {
      description: 'At tick 585, after four blows from the two of them, the stretch has 1 of 5 left. It still stands',
      verifications: [
        { spec: 'The wall has 1 left and is still a wall', check: async () => {
          await expect(wall).toHaveAttribute('data-health', '1');
          await expect(wall).toHaveAttribute('data-done', 'true');
        } }
      ]
    });

    await advance(page, 2);

    await steps.step('wall-broken-down', {
      description: 'At tick 587, the fifth blow: the stretch falls. The stretches beyond it stand',
      verifications: [
        { spec: 'The stretch is gone and its rubble lies where it stood', check: async () => {
          const s = await gameState(page);
          expect(s.works.find((w) => w.id === 'w1')).toBeUndefined();
          expect(s.rubble).toEqual([{ id: 'w1', seat: 'bottom-1', ax: 488, ay: 630, bx: 452, by: 543.1, at: 587 }]);
          await expect(wall).toHaveCount(0);
          await expect(page.getByTestId('rubble-w1')).toBeVisible();
        } },
        { spec: 'Four stretches stand beyond it and the builder is at work on a sixth', check: async () => {
          const s = await gameState(page);
          expect(s.works.map((w) => [w.id, w.doneAt <= s.tick])).toEqual([['w2', true], ['w3', true], ['w4', true], ['w5', true], ['w6', false]]);
          expect(s.defenders[0]).toMatchObject({ kind: 'waller', supply: 7, quarry: 'w6' });
        } }
      ]
    });

    await advance(page, 100);

    await steps.step('rubble-cleared', {
      description: 'At tick 687 the rubble has been cleared away. The breakers went on to the next stretch and brought that down as well (tick 674); other zombies have killed the builder, and the stretch he was at went with him',
      verifications: [
        { spec: 'The first stretch\'s rubble is gone; the second\'s lies', check: async () => {
          const s = await gameState(page);
          expect(s.rubble.map((r) => [r.id, r.at])).toEqual([['w2', 674]]);
          await expect(page.getByTestId('rubble-w1')).toHaveCount(0);
          await expect(page.getByTestId('rubble-w2')).toBeVisible();
        } },
        { spec: 'Three stretches stand, the builder is gone, and no event was rejected', check: async () => {
          const s = await gameState(page);
          expect(s.works.map((w) => w.id)).toEqual(['w3', 'w4', 'w5']);
          expect(s.defenders).toEqual([]);
          expect(s.diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
