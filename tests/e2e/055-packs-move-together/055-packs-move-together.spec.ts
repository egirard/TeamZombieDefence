import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, orderGeneral } from '../helpers/battle';

type Zombie = { id: string; x: number; y: number; mood: string };

test.describe('055 - Packs move together', () => {
  test('a pack strung out from the hole goes for the sentry one of its zombies notices, all of it, and brings him down', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Packs move together',
      'A pack is no longer just what gives a zombie courage. Zombies within 80 units of one another, and those joined to them through others, are one pack from three up, however long the chain; and when one of them notices a fighter the whole pack goes for him, those that are far out of their own notice range too. The story is the first wave at a table of four, with hunger, courage and wandering as the game has them: a sentry is posted 215 units from the hole, where a single shambler notices him, and nine come for him.'
    );

    /** The zombies of the pack `id` is in: everything joined to it through zombies within 80 units of one another. Fewer than three is no pack. */
    const packOf = (zombies: Zombie[], id: string) => {
      const found = new Set([id]);
      const queue = [zombies.find((z) => z.id === id)!];
      while (queue.length) {
        const z = queue.pop()!;
        for (const o of zombies) {
          if (found.has(o.id) || Math.hypot(o.x - z.x, o.y - z.y) > 80) continue;
          found.add(o.id);
          queue.push(o);
        }
      }
      return zombies.filter((z) => found.has(z.id)).map((z) => z.id);
    };
    const ids = (zombies: Zombie[], mood: string) => zombies.filter((z) => z.mood === mood).map((z) => z.id);
    const to = async (tick: number) => advance(page, tick - (await gameState(page)).tick);
    const NINE = ['z3', 'z4', 'z5', 'z6', 'z7', 'z8', 'z9', 'z10', 'z11'];

    // The first wave alone, with hunger, courage, pits, archers and wandering as the game has them, and packs that move together.
    await openTable(page, 1234, 1, undefined, false, true, 30, false, true, true, true, true, true, true);
    for (const seat of ['bottom-1', 'top-1', 'left-1', 'right-1']) await page.getByTestId(`seat-join-${seat}`).click();
    await page.getByTestId('seat-start-bottom-1').click();
    await orderGeneral(page, 'bottom-1', 648, 602);
    await to(179);

    await steps.step('a-pack-by-the-hole', {
      description: 'Tick 179. Four seats are taken, so the first wave is 25 shamblers, one every 16 ticks, and eleven are out. Nine of them (z3 to z11) are one pack: each is within 80 units of another of the nine, in a chain from the hole down towards the bottom general, who stands at (648, 602). The first two have wandered off up the field, a pair by themselves: two are no pack. All eleven wander',
      verifications: [
        { spec: 'Eleven zombies are out and all are wandering; nobody is posted', check: async () => {
          const s = await gameState(page);
          expect(s.zombies.map((z) => z.mood)).toEqual(Array(11).fill('wander'));
          expect(s.defenders).toEqual([]);
          expect(s.waveSize).toBe(25);
        } },
        { spec: 'z3 to z11 are one pack of nine; z1 and z2 are joined only to each other, and two are no pack', check: async () => {
          const s = await gameState(page);
          expect(packOf(s.zombies, 'z4')).toEqual(NINE);
          expect(packOf(s.zombies, 'z1')).toEqual(['z1', 'z2']);
        } },
        { spec: 'The battle has packs that move together: it was not created with loose packs', check: async () => {
          expect((await gameState(page)).loosePacks).toBe(false);
        } }
      ]
    });

    await to(180);
    await page.getByTestId('seat-recruit-sentry-bottom-1').click();
    await advance(page, 1);

    await steps.step('the-whole-pack-turns', {
      description: 'A sentry is recruited where the general stands. One zombie of the pack, z4, is within the 90 units a shambler notices at. On the next tick all nine are going for the sentry: z6, up beyond the hole, is 305 units from him. The two that are in no pack wander on',
      verifications: [
        { spec: 'The sentry is on the field with his 4 health, and has turned on z4', check: async () => {
          await expect(page.getByTestId('defender-d1')).toBeVisible();
          expect((await gameState(page)).defenders[0]).toMatchObject({ kind: 'sentry', health: 4, quarry: 'z4' });
        } },
        { spec: 'Only z4 is within 90 units of him (85); the other eight are between 144 and 305 units off', check: async () => {
          const s = await gameState(page);
          const d = s.defenders[0];
          const far = (id: string) => Math.round(Math.hypot(s.zombies.find((z) => z.id === id)!.x - d.x, s.zombies.find((z) => z.id === id)!.y - d.y));
          expect(far('z4')).toBe(85);
          expect(NINE.filter((id) => far(id) <= 90)).toEqual(['z4']);
          expect(far('z3')).toBe(144);
          expect(far('z6')).toBe(305);
        } },
        { spec: 'All nine of the pack are going for him, and z1 and z2 are wandering', check: async () => {
          const s = await gameState(page);
          expect(ids(s.zombies, 'approach')).toEqual(NINE);
          expect(ids(s.zombies, 'wander')).toEqual(['z1', 'z2']);
          for (const id of NINE) await expect(page.getByTestId(`zombie-${id}`)).toHaveAttribute('data-mood', 'approach');
        } }
      ]
    });

    await to(240);

    await steps.step('the-pack-closes-in', {
      description: 'Tick 240. The sentry has gone to meet them and cut down z4 (tick 208) and z3 (tick 232), and z8 has reached him and is winding up. The rest keep coming, and so do the four that have come out of the hole since (z12 to z15): they came out into the pack, so they are of it',
      verifications: [
        { spec: 'Two zombies are defeated and the sentry is unhurt', check: async () => {
          const s = await gameState(page);
          expect(s.defeated).toBe(2);
          expect(s.defenders[0]).toMatchObject({ id: 'd1', health: 4 });
          expect(s.zombies.some((z) => z.id === 'z3' || z.id === 'z4')).toBe(false);
        } },
        { spec: 'z8 is attacking him; ten more are going for him, z12 to z15 among them; z1 and z2 wander', check: async () => {
          const s = await gameState(page);
          expect(ids(s.zombies, 'attack')).toEqual(['z8']);
          expect(ids(s.zombies, 'approach')).toEqual(['z5', 'z6', 'z7', 'z9', 'z10', 'z11', 'z12', 'z13', 'z14', 'z15']);
          expect(ids(s.zombies, 'wander')).toEqual(['z1', 'z2']);
        } }
      ]
    });

    await to(300);

    await steps.step('sentry-surrounded', {
      description: 'Tick 300. He has cut down six, but they come faster than he strikes: two blows have landed on him and three zombies are at him, with eight more coming up behind',
      verifications: [
        { spec: 'Six zombies are defeated and the sentry has 2 health of 4', check: async () => {
          const s = await gameState(page);
          expect(s.defeated).toBe(6);
          expect(s.defenders[0]).toMatchObject({ id: 'd1', health: 2 });
        } },
        { spec: 'z9, z10 and z14 are attacking him; eight more are going for him', check: async () => {
          const s = await gameState(page);
          expect(ids(s.zombies, 'attack')).toEqual(['z9', 'z10', 'z14']);
          expect(ids(s.zombies, 'approach')).toEqual(['z5', 'z6', 'z7', 'z15', 'z16', 'z17', 'z18', 'z19']);
        } }
      ]
    });

    await to(311);

    await steps.step('sentry-down', {
      description: 'Tick 311. He cut down a seventh at tick 304, and was struck down at tick 310. With no fighter to go for, the pack is wandering again; the general, 116 units away, is out of their sight',
      verifications: [
        { spec: 'The sentry is gone from the field, and seven zombies are defeated', check: async () => {
          await expect(page.getByTestId('defender-d1')).toHaveCount(0);
          const s = await gameState(page);
          expect(s.defenders).toEqual([]);
          expect(s.defeated).toBe(7);
        } },
        { spec: 'No zombie is going for anybody or attacking: ten of the pack wander, and the bottom general is still in action', check: async () => {
          const s = await gameState(page);
          expect(ids(s.zombies, 'approach')).toEqual([]);
          expect(ids(s.zombies, 'attack')).toEqual([]);
          expect(packOf(s.zombies, 'z5')).toHaveLength(10);
          expect(s.generals.find((g) => g.seat === 'bottom-1')).toMatchObject({ x: 648, y: 602, outUntil: 0 });
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
