import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, sendGeneral, tapField } from '../helpers/battle';

test.describe('020 - Stalkers avoid death sites', () => {
  test('a stalker will not step within 50 units of where a zombie died, and goes round', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Stalkers avoid death sites',
      'Tier 3. Every zombie that is struck down leaves a death site on the field for 600 ticks: a pale cross inside a dotted ring of 50 units. Shamblers and runners walk over it. A stalker (violet; 1.6 units a tick, notices at 160 units, worth 4 coins) will not step inside the ring: wandering, it turns away; going for a target, it goes round. Stalkers are every third zombie of the third wave, which this battle begins with.'
    );

    const stalker = page.getByTestId('zombie-z3');
    const tally = page.getByTestId('seat-tally-bottom-1');
    const purse = page.getByTestId('seat-purse-bottom-1');
    const z3 = async () => (await gameState(page)).zombies.find((z) => z.id === 'z3')!;

    await openTable(page, 1234, undefined, 3);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await sendGeneral(page, 'bottom-1', 700, 520, 62);

    await steps.step('stalker-emerges', {
      description: 'A battle begun at the third wave. At tick 62 its third zombie climbs out: a stalker',
      verifications: [
        { spec: 'The seat shows wave 3 of 5', check: async () => {
          await expect(page.getByTestId('seat-wave-bottom-1')).toHaveText('3/5');
        } },
        { spec: 'The first three zombies are a shambler, a runner and a stalker', check: async () => {
          expect((await gameState(page)).zombies.map((z) => z.kind)).toEqual(['shambler', 'runner', 'stalker']);
          await expect(stalker).toHaveAttribute('data-kind', 'stalker');
        } },
        { spec: 'Nobody has died: there is no death site on the field', check: async () => {
          await expect(page.locator('[data-testid^="grave-"]')).toHaveCount(0);
        } }
      ]
    });

    await advance(page, 123);

    await steps.step('death-site-left', {
      description: 'At tick 185 the general, standing at (700, 520), cuts down zombie z4. A death site marks the place',
      verifications: [
        { spec: 'Zombie z4 is gone and a death site lies where it fell, about (712, 498), remembered from tick 185', check: async () => {
          await expect(page.getByTestId('zombie-z4')).toHaveCount(0);
          await expect(page.getByTestId('grave-z4')).toBeVisible();
          const graves = (await gameState(page)).graves;
          expect(graves).toMatchObject([{ id: 'z4', at: 185 }]);
          expect(Math.hypot(graves[0].x - 712, graves[0].y - 498)).toBeLessThan(1);
        } },
        { spec: 'The tally is 1 and the purse 12', check: async () => {
          await expect(tally).toHaveText('1');
          await expect(purse).toHaveText('12');
        } },
        { spec: 'The stalker has noticed the general and is coming for them', check: async () => {
          await expect(stalker).toHaveAttribute('data-mood', 'approach');
        } }
      ]
    });

    await page.getByTestId('general-bottom-1').click();
    await tapField(page, 680, 600);
    await advance(page, 19);
    const grave = (await gameState(page)).graves[0];
    const fromGrave = (z: { x: number; y: number }) => Math.hypot(z.x - grave.x, z.y - grave.y);
    const atRing = await z3();

    await steps.step('stalker-stopped-at-the-ring', {
      description: 'The player sends the general on to (680, 600), so that the death site lies between them and the stalker. At tick 204 the stalker has come down to the ring',
      verifications: [
        { spec: 'The stalker is 50 units from the death site, to the nearest unit, and no nearer', check: async () => {
          expect(fromGrave(atRing)).toBeGreaterThanOrEqual(50 - 1e-6);
          expect(fromGrave(atRing)).toBeLessThan(51);
        } },
        { spec: 'It is still going for the general', check: async () => {
          await expect(stalker).toHaveAttribute('data-mood', 'approach');
        } }
      ]
    });

    const distances: number[] = [];
    for (let i = 0; i < 6; i++) {
      await advance(page, 6);
      distances.push(fromGrave(await z3()));
    }
    const round = await z3();

    await steps.step('stalker-goes-round', {
      description: 'At tick 240 the stalker has walked a quarter of the way round the ring, never inside it',
      verifications: [
        { spec: 'Every 6 ticks from 210 to 240 it was between 50 and 51 units from the death site', check: async () => {
          expect(distances).toHaveLength(6);
          for (const d of distances) {
            expect(d).toBeGreaterThanOrEqual(50 - 1e-6);
            expect(d).toBeLessThan(51);
          }
        } },
        { spec: 'It has moved more than 50 units along the ring, and is nearer the general than it was', check: async () => {
          expect(Math.hypot(round.x - atRing.x, round.y - atRing.y)).toBeGreaterThan(50);
          expect(Math.hypot(round.x - 680, round.y - 600)).toBeLessThan(Math.hypot(atRing.x - 680, atRing.y - 600));
        } }
      ]
    });

    await advance(page, 74);

    await steps.step('stalker-cut-down', {
      description: 'Past the ring, the stalker went straight for the general, who cut it down at tick 314. A second stalker and a runner had fallen before it',
      verifications: [
        { spec: 'The stalker is gone and has left a death site of its own, beside the general', check: async () => {
          await expect(stalker).toHaveCount(0);
          await expect(page.getByTestId('grave-z3')).toBeVisible();
          const own = (await gameState(page)).graves.find((g) => g.id === 'z3')!;
          expect(own.at).toBe(314);
          expect(Math.hypot(own.x - 680, own.y - 600)).toBeLessThan(26);
        } },
        { spec: 'Four zombies are down. The bounties were 2 for the shambler, 3 for the runner and 4 for each stalker: the purse is 23', check: async () => {
          await expect(tally).toHaveText('4');
          await expect(purse).toHaveText('23');
          await expect(page.locator('[data-testid^="grave-"]')).toHaveCount(4);
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
