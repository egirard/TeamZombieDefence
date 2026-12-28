import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, tapField } from '../helpers/battle';

test.describe('048 - Zombies go for archers', () => {
  test('zombies walk up to an archer instead of running from him; he shoots some down and is struck down by the rest', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Zombies go for archers',
      'An archer is vulnerable. Zombies do not run from him as they run from a sentry: one that notices him goes for him, as it goes for a general, a builder or a headquarters, and strikes him for 1 damage every 20 ticks. He has 2 health and one arrow every 45 ticks, so he stops a zombie that comes alone and from far enough, and not the ones that come together. This battle begins with the third wave (shamblers, runners and stalkers), and nobody guards him.'
    );

    const posted = page.getByTestId('defender-d1');
    const zombie = (id: string) => page.getByTestId(`zombie-${id}`);
    const far = (z: { x: number; y: number }) => Math.hypot(z.x - 620, z.y - 640);

    await openTable(page, 1234, undefined, 3, false, false, undefined, false, false, false, true, true);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await page.getByTestId('general-bottom-1').click();
    await tapField(page, 620, 640);
    await advance(page, 140);
    await page.getByTestId('seat-recruit-archer-bottom-1').click();
    await page.getByTestId('general-bottom-1').click();
    await tapField(page, 223, 660);
    await advance(page, 300);

    await steps.step('runner-comes-for-him', {
      description: 'An archer was posted at (620, 640) at tick 140 and the general sent home. This is tick 440: a runner noticed the archer at tick 433, from 137 units, and is walking at him',
      verifications: [
        { spec: 'The runner z14 is going for him (its eyes are those of a zombie with a target), where it used to run from any defender it noticed', check: async () => {
          await expect(zombie('z14')).toHaveAttribute('data-kind', 'runner');
          await expect(zombie('z14')).toHaveAttribute('data-mood', 'approach');
          const s = await gameState(page);
          expect(s.tick).toBe(440);
          expect(far(s.zombies.find((z) => z.id === 'z14')!)).toBeLessThan(137);
        } },
        { spec: 'The archer is aiming at it, and his arrow is due at tick 449', check: async () => {
          expect((await gameState(page)).defenders).toMatchObject([{ id: 'd1', kind: 'archer', quarry: 'z14', strikesAt: 449, health: 2 }]);
          await expect(posted).toHaveAttribute('data-aiming', 'true');
        } }
      ]
    });

    await advance(page, 54);

    await steps.step('shot-down-on-the-way', {
      description: 'Tick 494. Two arrows, at ticks 449 and 494, have brought the runner down before it reached him: it came alone, from far enough',
      verifications: [
        { spec: 'The runner is gone and two zombies are down in all; the archer is unhurt', check: async () => {
          await expect(zombie('z14')).toHaveCount(0);
          const s = await gameState(page);
          expect(s.defeated).toBe(2);
          expect(s.defenders[0]).toMatchObject({ health: 2 });
          await expect(page.getByTestId('wounds-d1')).toHaveCount(0);
        } }
      ]
    });

    await advance(page, 349);

    await steps.step('struck', {
      description: 'Tick 843. A stalker reached him at tick 823 with one arrow in it, and 20 ticks later has struck him. A runner is 7 ticks from getting there too',
      verifications: [
        { spec: 'The stalker z18 stands 28 units from him, attacking; the archer has 1 health left and wears the red ring of his wound', check: async () => {
          await expect(zombie('z18')).toHaveAttribute('data-kind', 'stalker');
          await expect(zombie('z18')).toHaveAttribute('data-mood', 'attack');
          const s = await gameState(page);
          expect(far(s.zombies.find((z) => z.id === 'z18')!)).toBeCloseTo(28, 6);
          expect(s.defenders[0]).toMatchObject({ id: 'd1', health: 1 });
          await expect(page.getByTestId('wounds-d1')).toHaveAttribute('data-health', '1');
        } },
        { spec: 'The runner z20 is coming for him as well', check: async () => {
          await expect(zombie('z20')).toHaveAttribute('data-kind', 'runner');
          await expect(zombie('z20')).toHaveAttribute('data-mood', 'approach');
        } }
      ]
    });

    await advance(page, 27);

    await steps.step('struck-down', {
      description: 'Tick 870. His arrow at tick 854 finished the stalker, but the runner got to him at tick 850 and has struck him down',
      verifications: [
        { spec: 'The archer is gone from the field for good, and nobody is posted', check: async () => {
          await expect(posted).toHaveCount(0);
          const s = await gameState(page);
          expect(s.tick).toBe(870);
          expect(s.defenders).toEqual([]);
        } },
        { spec: 'The stalker is down, and the runner that struck him is still standing', check: async () => {
          await expect(zombie('z18')).toHaveCount(0);
          await expect(zombie('z20')).toBeVisible();
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
