import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, orderGeneral } from '../helpers/battle';

type Work = { ax: number; ay: number; bx: number; by: number };
type At = { x: number; y: number };

test.describe('046 - Pits', () => {
  test('a ditch is a pit: a zombie that walks into it is caught and wanders its length, round the corners where stretches join, until another falls in for it to climb out over', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Pits',
      'A ditch no longer only slows zombies: it is a pit. A zombie that walks into one cannot get out by itself. It wanders the length of the pit instead, at a ditch\'s pace, drawn half sunk with a broken rim, and does nothing else. Stretches that touch are one pit, drawn as one trench, so it wanders round the corners from one stretch into the next. It gets out by standing on another zombie: one that fell into the same pit before it and that it can reach. The one stood on stays where it is.'
    );

    const mood = (id: string) => page.getByTestId(`zombie-${id}`);
    const zombie = async (id: string) => (await gameState(page)).zombies.find((z) => z.id === id)!;
    /** How far a point is from the line of a stretch. */
    const off = (p: At, w: Work) => {
      const l2 = (w.bx - w.ax) ** 2 + (w.by - w.ay) ** 2;
      const t = Math.min(1, Math.max(0, ((p.x - w.ax) * (w.bx - w.ax) + (p.y - w.ay) * (w.by - w.ay)) / l2));
      return Math.hypot(p.x - (w.ax + (w.bx - w.ax) * t), p.y - (w.ay + (w.by - w.ay) * t));
    };
    /** The stretch a zombie is in (within 14 units of its line), by its place in the ditch, or -1 on open ground. */
    const stretchOf = (p: At, works: Work[]) => works.findIndex((w) => off(p, w) <= 14);

    // A battle of the first wave, with hunger, courage and pits as the game has them, and 30 coins to start with.
    await openTable(page, 1234, 1, undefined, false, true, 30, false, true, true);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await orderGeneral(page, 'bottom-1', 534, 588);
    await advance(page, 100);
    await page.getByTestId('seat-recruit-ditcher-bottom-1').click();
    await advance(page, 279);

    await steps.step('first-zombie-caught', {
      description: 'A ditch digger was recruited at tick 100, between the hole and the headquarters, and has dug six stretches round the hole. The first zombie came at him from behind, along his ditch, and at tick 378 it walked into it. At tick 379 it is caught: half sunk, with a broken rim',
      verifications: [
        { spec: 'The digger is at work on his seventh stretch', check: async () => {
          const s = await gameState(page);
          expect(s.defenders).toHaveLength(1);
          expect(s.defenders[0]).toMatchObject({ kind: 'ditcher', supply: 6 });
          expect(s.works).toHaveLength(7);
        } },
        { spec: 'z1 is trapped, and fell in at tick 378', check: async () => {
          await expect(mood('z1')).toHaveAttribute('data-mood', 'trapped');
          expect(await zombie('z1')).toMatchObject({ mood: 'trapped', fell: 378 });
        } },
        { spec: 'It is within 14 units of the line of a stretch of the ditch', check: async () => {
          const s = await gameState(page);
          expect(stretchOf(s.zombies.find((z) => z.id === 'z1')!, s.works)).toBeGreaterThanOrEqual(0);
        } }
      ]
    });

    const caughtAt = stretchOf(await zombie('z1'), (await gameState(page)).works);
    const fellAt = { x: (await zombie('z1')).x, y: (await zombie('z1')).y };
    await advance(page, 226);

    await steps.step('wanders-the-joined-pit', {
      description: 'At tick 605 the digger has dug his twelve stretches and gone. They are one pit, drawn as one trench with no bank across the corners. The zombie has wandered about 100 units along it, round the corners from the stretch it fell into to an earlier one, and has not got out',
      verifications: [
        { spec: 'Twelve stretches, each beginning at the corner where the one before it ends', check: async () => {
          const s = await gameState(page);
          expect(s.defenders).toEqual([]);
          expect(s.works).toHaveLength(12);
          for (let i = 1; i < s.works.length; i++) expect([s.works[i].ax, s.works[i].ay]).toEqual([s.works[i - 1].bx, s.works[i - 1].by]);
          await expect(page.locator('[data-testid^="work-w"][data-kind="ditch"][data-done="true"]')).toHaveCount(12);
        } },
        { spec: 'z1 is still trapped, in another stretch than the one it fell into and more than 90 units from where it fell', check: async () => {
          const s = await gameState(page);
          const z = s.zombies.find((o) => o.id === 'z1')!;
          expect(z).toMatchObject({ mood: 'trapped', fell: 378 });
          const now = stretchOf(z, s.works);
          expect(now).toBeGreaterThanOrEqual(0);
          expect(now).not.toBe(caughtAt);
          expect(Math.hypot(z.x - fellAt.x, z.y - fellAt.y)).toBeGreaterThan(90);
        } }
      ]
    });

    await advance(page, 293);

    await steps.step('three-in-the-pit', {
      description: 'The zombies are hungry now and march on the headquarters, straight across the ditch. One walked into it at tick 761 (z6) and another at tick 897 (z9). At tick 898 three are caught in the one pit, each too far from the others to climb',
      verifications: [
        { spec: 'z1, z6 and z9 are trapped, having fallen in at ticks 378, 761 and 897', check: async () => {
          for (const id of ['z1', 'z6', 'z9']) await expect(mood(id)).toHaveAttribute('data-mood', 'trapped');
          const s = await gameState(page);
          expect(['z1', 'z6', 'z9'].map((id) => s.zombies.find((z) => z.id === id)!.fell)).toEqual([378, 761, 897]);
        } },
        { spec: 'No two of them are within 24 units of each other, which is what it takes to climb', check: async () => {
          const s = await gameState(page);
          const in3 = ['z1', 'z6', 'z9'].map((id) => s.zombies.find((z) => z.id === id)!);
          for (const a of in3) for (const b of in3) if (a !== b) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(24);
        } },
        { spec: 'z7 is on open ground, marching on the headquarters', check: async () => {
          await expect(mood('z7')).toHaveAttribute('data-mood', 'hunt');
          expect((await zombie('z7')).fell).toBeUndefined();
        } }
      ]
    });

    await advance(page, 83);

    await steps.step('climbs-over-another', {
      description: 'At tick 981 z7 walks into the pit right beside z9, which fell in before it. It is up on its back at once: in the ditch still, but not trapped, and going on its way',
      verifications: [
        { spec: 'z7 fell in at tick 981 and has climbed: it is marching, not trapped', check: async () => {
          expect(await zombie('z7')).toMatchObject({ fell: 981, climbed: true, mood: 'hunt' });
          await expect(mood('z7')).toHaveAttribute('data-mood', 'hunt');
        } },
        { spec: 'It is within 24 units of z9 (two shamblers\' bodies), and in the ditch', check: async () => {
          const s = await gameState(page);
          const z7 = s.zombies.find((z) => z.id === 'z7')!;
          const z9 = s.zombies.find((z) => z.id === 'z9')!;
          expect(Math.hypot(z7.x - z9.x, z7.y - z9.y)).toBeLessThanOrEqual(24);
          expect(stretchOf(z7, s.works)).toBeGreaterThanOrEqual(0);
        } },
        { spec: 'z9, the one stood on, is still trapped, and so are z1 and z6', check: async () => {
          for (const id of ['z1', 'z6', 'z9']) await expect(mood(id)).toHaveAttribute('data-mood', 'trapped');
        } }
      ]
    });

    await advance(page, 59);

    await steps.step('out-of-the-pit', {
      description: 'At tick 1040 z7 is out on the far side, a zombie on open ground again, and marches on to the headquarters. The three it left behind wander the pit still',
      verifications: [
        { spec: 'z7 is out of the ditch: nothing is left of its fall', check: async () => {
          const s = await gameState(page);
          const z7 = s.zombies.find((z) => z.id === 'z7')!;
          expect(stretchOf(z7, s.works)).toBe(-1);
          expect(z7.fell).toBeUndefined();
          expect(z7.climbed).toBeUndefined();
          expect(z7.mood).toBe('hunt');
        } },
        { spec: 'z1, z6 and z9 are trapped in it yet', check: async () => {
          for (const id of ['z1', 'z6', 'z9']) await expect(mood(id)).toHaveAttribute('data-mood', 'trapped');
          const s = await gameState(page);
          for (const id of ['z1', 'z6', 'z9']) expect(stretchOf(s.zombies.find((z) => z.id === id)!, s.works)).toBeGreaterThanOrEqual(0);
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
