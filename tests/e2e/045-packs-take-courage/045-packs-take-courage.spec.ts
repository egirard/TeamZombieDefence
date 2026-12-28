import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, orderGeneral } from '../helpers/battle';

type Zombie = { id: string; x: number; y: number; mood: string };

test.describe('045 - Packs take courage', () => {
  test('zombies with two others about them go for the archer they would have run from and bring him down; one left by itself runs', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Packs take courage',
      'Zombies are less afraid of the defenders. One by itself runs from a fighter only when he is within two thirds of its notice range, and lets one further off be. One with numbers, at least two other zombies within 80 units of it, does not run at all: it goes for the fighter, walks up to him and strikes him as a brute does. When its numbers fall it loses heart and runs. The story is the third wave at a table of four, where the horde comes out of the hole thick enough to make packs.'
    );

    const archer = page.getByTestId('defender-d1');
    const mood = (id: string) => page.getByTestId(`zombie-${id}`);
    /** How many other zombies are within 80 units of this one. */
    const company = (zombies: Zombie[], id: string) => {
      const z = zombies.find((o) => o.id === id)!;
      return zombies.filter((o) => o.id !== id && Math.hypot(o.x - z.x, o.y - z.y) <= 80).length;
    };
    const far = (z: { x: number; y: number }) => Math.hypot(z.x - 800, z.y - 655);

    // A battle of the third wave alone (shamblers, runners and stalkers), with hunger and with courage, as the game has them.
    await openTable(page, 1234, 3, 3, false, true, undefined, false, true);
    for (const seat of ['bottom-1', 'top-1', 'left-1', 'right-1']) await page.getByTestId(`seat-join-${seat}`).click();
    await page.getByTestId('seat-start-bottom-1').click();
    await orderGeneral(page, 'bottom-1', 800, 655);
    await advance(page, 260);

    await steps.step('general-by-the-hole', {
      description: 'Four seats are taken, so the third wave is 45 zombies, one every 10 ticks. At tick 260 the bottom general stands at (800, 655), just outside the ring round the hole, and four zombies are coming for him',
      verifications: [
        { spec: 'The general is at (800, 655) and nobody is posted yet', check: async () => {
          const s = await gameState(page);
          expect(s.generals.find((g) => g.seat === 'bottom-1')).toMatchObject({ x: 800, y: 655 });
          expect(s.defenders).toEqual([]);
          expect(s.waveSize).toBe(45);
        } },
        { spec: 'A shambler (z4), two stalkers (z6, z9) and a runner (z17) are going for him', check: async () => {
          for (const id of ['z4', 'z6', 'z9', 'z17']) await expect(mood(id)).toHaveAttribute('data-mood', 'approach');
          await expect(mood('z6')).toHaveAttribute('data-kind', 'stalker');
          await expect(mood('z17')).toHaveAttribute('data-kind', 'runner');
        } }
      ]
    });

    await page.getByTestId('seat-recruit-archer-bottom-1').click();
    await advance(page, 1);

    await steps.step('pack-goes-for-the-archer', {
      description: 'An archer is recruited where the general stands. The stalker z6 is 75 units from him and the runner z17 81: well inside the range they run from a fighter at (107 and 93). Neither runs. Each has at least two other zombies within 80 units, and they keep coming',
      verifications: [
        { spec: 'The archer is on the field with his 2 health, for 8 coins: the purse is at 3', check: async () => {
          await expect(archer).toHaveAttribute('data-kind', 'archer');
          const s = await gameState(page);
          expect(s.defenders[0]).toMatchObject({ kind: 'archer', x: 800, y: 655, health: 2 });
          await expect(page.getByTestId('seat-purse-bottom-1')).toHaveText('3');
        } },
        { spec: 'z6 and z17 are inside the range they would run from him at, and each of the four has two or more zombies within 80 units', check: async () => {
          const s = await gameState(page);
          const of = (id: string) => s.zombies.find((z) => z.id === id)!;
          expect(far(of('z6'))).toBeLessThan(107);
          expect(far(of('z17'))).toBeLessThan(93);
          for (const id of ['z4', 'z6', 'z9', 'z17']) expect(company(s.zombies, id)).toBeGreaterThanOrEqual(2);
        } },
        { spec: 'All four are still coming on, and no zombie on the field is running', check: async () => {
          for (const id of ['z4', 'z6', 'z9', 'z17']) await expect(mood(id)).toHaveAttribute('data-mood', 'approach');
          await expect(page.locator('[data-testid^="zombie-"][data-mood="flee"]')).toHaveCount(0);
        } }
      ]
    });

    await advance(page, 34);

    await steps.step('one-left-alone-runs', {
      description: 'By tick 295 the archer has shot the shambler z4 down, and the stalker z6 has drifted off to the left of the others. With only one zombie left within 80 units of it, it loses heart 60 units from the archer and runs, with wide white eyes. The runner z17 still has company and comes on',
      verifications: [
        { spec: 'z4 is gone: three zombies are defeated', check: async () => {
          await expect(mood('z4')).toHaveCount(0);
          expect((await gameState(page)).defeated).toBe(3);
        } },
        { spec: 'z6 has fewer than two zombies within 80 units, and is running', check: async () => {
          const s = await gameState(page);
          expect(company(s.zombies, 'z6')).toBeLessThan(2);
          await expect(mood('z6')).toHaveAttribute('data-mood', 'flee');
        } },
        { spec: 'z17 has two or more, and is 30 units from the archer, still coming', check: async () => {
          const s = await gameState(page);
          expect(company(s.zombies, 'z17')).toBeGreaterThanOrEqual(2);
          expect(Math.round(far(s.zombies.find((z) => z.id === 'z17')!))).toBe(30);
          await expect(mood('z17')).toHaveAttribute('data-mood', 'approach');
        } }
      ]
    });

    await advance(page, 23);

    await steps.step('archer-struck', {
      description: 'The runner reached the archer at tick 298, 28 units from him (its body and his), and wound up. At tick 318 its blow lands: the archer has 1 health left. He has put an arrow into it meanwhile',
      verifications: [
        { spec: 'The archer has 1 health of 2', check: async () => {
          expect((await gameState(page)).defenders[0]).toMatchObject({ id: 'd1', health: 1 });
        } },
        { spec: 'z17 is attacking, 28 units from him, and has 1 health left itself', check: async () => {
          const s = await gameState(page);
          const z = s.zombies.find((o) => o.id === 'z17')!;
          expect(z).toMatchObject({ mood: 'attack', health: 1, strikesAt: 338 });
          expect(far(z)).toBeCloseTo(28, 6);
        } },
        { spec: 'z6 is still running, now 97 units off', check: async () => {
          await expect(mood('z6')).toHaveAttribute('data-mood', 'flee');
          expect(Math.round(far((await gameState(page)).zombies.find((z) => z.id === 'z6')!))).toBe(97);
        } }
      ]
    });

    await advance(page, 82);

    await steps.step('archer-down', {
      description: 'The archer shot z17 and the next one down, but the pack kept coming. At tick 400 a second runner, z26, lands its blow and the archer is struck down, with 11 arrows still in his quiver. Three more are coming for the general behind him',
      verifications: [
        { spec: 'The archer is gone from the field', check: async () => {
          await expect(archer).toHaveCount(0);
          expect((await gameState(page)).defenders).toEqual([]);
        } },
        { spec: 'Six zombies are defeated in all, and the purse is at 6', check: async () => {
          expect((await gameState(page)).defeated).toBe(6);
          await expect(page.getByTestId('seat-purse-bottom-1')).toHaveText('6');
        } },
        { spec: 'z26 struck the blow; z29, z30 and z32 are coming on', check: async () => {
          const s = await gameState(page);
          expect(s.zombies.find((z) => z.id === 'z26')).toMatchObject({ kind: 'runner', mood: 'attack', strikesAt: 420 });
          for (const id of ['z29', 'z30', 'z32']) await expect(mood(id)).toHaveAttribute('data-mood', 'approach');
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
