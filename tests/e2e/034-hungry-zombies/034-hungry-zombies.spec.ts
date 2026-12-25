import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, advanceUntilLost, gameState, openTable } from '../helpers/battle';

test.describe('034 - Hungry zombies march on the headquarters', () => {
  test('a zombie wanders for 300 ticks, then marches on the nearest headquarters', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Hungry zombies march on the headquarters',
      'A zombie wanders for 300 ticks after it comes out of the hole. Then it is hungry: with nothing in its notice range, it marches straight on the nearest standing headquarters, its eyes amber, until it notices something to run from or go for. So every zombie comes to a headquarters in the end, and an undefended one falls to the first wave. This is a battle of the first wave alone, with one seat taken and nobody posted.'
    );

    const z1 = page.getByTestId('zombie-z1');
    const hq = page.getByTestId('hq-bottom-1');
    const moods = async () => (await gameState(page)).zombies.map((z) => z.mood);
    const toHq = async (id: string) => {
      const z = (await gameState(page)).zombies.find((z) => z.id === id)!;
      return Math.hypot(z.x - 223, z.y - 750);
    };

    await openTable(page, 1234, 1, undefined, false, true);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await advance(page, 309);

    await steps.step('all-wandering', {
      description: 'Tick 309. Eight zombies are out of the hole, the first for 299 ticks. All of them wander',
      verifications: [
        { spec: 'Eight zombies are on the field and every one is wandering', check: async () => {
          expect(await moods()).toEqual(Array(8).fill('wander'));
        } },
        { spec: 'The first, z1, came out at tick 10 and has wandered away from the headquarters at (223, 750): it is 743 units off, further than the hole', check: async () => {
          expect((await gameState(page)).zombies[0]).toMatchObject({ id: 'z1', born: 10 });
          expect(Math.round(await toHq('z1'))).toBe(743);
        } }
      ]
    });

    await advance(page, 1);
    const hungryAt = await toHq('z1');

    await steps.step('first-zombie-hungry', {
      description: 'Tick 310. Zombie z1 has been out for 300 ticks: it is hungry, and turns towards the headquarters with amber eyes',
      verifications: [
        { spec: 'Zombie z1 is marching (its mood is hunt); the seven behind it still wander', check: async () => {
          await expect(z1).toHaveAttribute('data-mood', 'hunt');
          expect(await moods()).toEqual(['hunt', ...Array(7).fill('wander')]);
        } },
        { spec: 'Its first step was 1.2 units straight towards the headquarters', check: async () => {
          expect(hungryAt).toBeGreaterThan(742);
          expect(hungryAt).toBeLessThan(742.2);
        } }
      ]
    });

    await advance(page, 40);

    await steps.step('marching', {
      description: 'Tick 350. It has marched 40 ticks in a straight line, and the second zombie, out since tick 50, has turned too',
      verifications: [
        { spec: 'Zombie z1 is 48 units nearer the headquarters than at tick 310: 40 steps of 1.2', check: async () => {
          expect(hungryAt - (await toHq('z1'))).toBeCloseTo(48, 6);
        } },
        { spec: 'Zombies z1 and z2 march; the seven after them wander', check: async () => {
          expect(await moods()).toEqual(['hunt', 'hunt', ...Array(7).fill('wander')]);
        } }
      ]
    });

    await advance(page, 320);

    await steps.step('whole-wave-marching', {
      description: 'Tick 670. The tenth and last zombie of the wave, out since tick 370, is hungry: the whole wave is closing on the headquarters',
      verifications: [
        { spec: 'All ten zombies march', check: async () => {
          expect(await moods()).toEqual(Array(10).fill('hunt'));
        } },
        { spec: 'Every one is nearer the headquarters than the hole is, or was at the moment it turned', check: async () => {
          const state = await gameState(page);
          expect(state.zombies.filter((z) => z.id !== 'z10').every((z) => Math.hypot(z.x - 223, z.y - 750) < 650)).toBe(true);
        } },
        { spec: 'The headquarters is untouched', check: async () => {
          await expect(hq).toHaveAttribute('data-health', '20');
        } }
      ]
    });

    await advance(page, 86);

    await steps.step('headquarters-noticed', {
      description: 'Tick 756. Zombie z5 has come within 90 units of the walls. It has noticed the headquarters and goes for it as any zombie does, red-eyed',
      verifications: [
        { spec: 'Zombie z5 is approaching; the other nine still march', check: async () => {
          await expect(page.getByTestId('zombie-z5')).toHaveAttribute('data-mood', 'approach');
          expect((await moods()).filter((m) => m === 'hunt')).toHaveLength(9);
        } },
        { spec: 'It is 133 units from the centre of the headquarters: 88 from its walls', check: async () => {
          expect(Math.round(await toHq('z5'))).toBe(133);
        } }
      ]
    });

    await advance(page, 85);

    await steps.step('first-blow', {
      description: 'Tick 841. Zombie z5 reached the walls at tick 821 and lands the first blow',
      verifications: [
        { spec: 'The headquarters has 19 of its 20 health', check: async () => {
          await expect(hq).toHaveAttribute('data-health', '19');
        } },
        { spec: 'Zombie z5 is attacking', check: async () => {
          await expect(page.getByTestId('zombie-z5')).toHaveAttribute('data-mood', 'attack');
        } }
      ]
    });

    await advanceUntilLost(page, 200);

    await steps.step('headquarters-falls', {
      description: 'Tick 961. Four zombies at the walls bring the headquarters down two minutes sooner than wanderers used to find it. The general, left at home, cut down one that came within reach',
      verifications: [
        { spec: 'The battle is lost at tick 961', check: async () => {
          await expect(page.getByTestId('table')).toHaveAttribute('data-phase', 'lost');
          expect((await gameState(page)).tick).toBe(961);
        } },
        { spec: 'One zombie was defeated and nine are left', check: async () => {
          await expect(page.getByTestId('seat-tally-bottom-1')).toHaveText('1');
          expect((await gameState(page)).zombies).toHaveLength(9);
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
