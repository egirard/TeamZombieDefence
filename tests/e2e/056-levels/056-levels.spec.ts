import { test, expect } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable } from '../helpers/battle';

test.describe('056 - Levels', () => {
  test('a battle goes through the levels, and plays a level again for each answer to what the players have built: ladder zombies and breakers for a wall, diggers for a ditch', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Levels',
      'A battle is now nine levels: shamblers; shamblers twice as fast; stalkers; shamblers and stalkers; those with brutes; stalkers and brutes; brutes; then three times the shamblers and three times the brutes. Ladder zombies, breakers and diggers are in none of them. They come as answers: when a level of the first seven is over and a wall is on the field, that level is played again with ladder zombies, and then again with breakers; when a ditch is on the field it is played again with diggers. Each answer comes once in a battle and makes it a wave longer. The story is a lone seat that sets a wall builder and a ditch digger to work at the start, behind two sentries, in a quiet battle (no hunger).'
    );

    const banner = page.getByTestId('wave-banner-bottom');
    const rail = page.getByTestId('seat-wave-bottom-1');
    const to = async (tick: number) => advance(page, tick - (await gameState(page)).tick);
    /** The kinds of the zombies of the wave that is out, in the order they came out of the hole. */
    const out = async (first: number) => (await gameState(page)).zombies.filter((z) => Number(z.id.slice(1)) >= first).map((z) => z.kind);

    // The levels, with wandering and packs as the game has them (the earlier scenarios are battles by tiers), and 60 coins to build with.
    await openTable(page, 1234, undefined, undefined, false, false, 60, false, false, false, false, false, true, true, true);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    for (const kind of ['waller', 'ditcher', 'sentry', 'sentry']) await page.getByTestId(`seat-recruit-${kind}-bottom-1`).click();
    await to(30);

    await steps.step('first-level', {
      description: 'Tick 30. The battle is nine levels, and the first is announced as ever: shamblers. A wall builder and a ditch digger were recruited at the start and are at work in front of the headquarters, with two sentries',
      verifications: [
        { spec: 'The rail shows wave 1 of 9, and the banner introduces the shambler', check: async () => {
          await expect(rail).toHaveText('1/9');
          await expect(banner).toHaveAttribute('aria-label', 'Wave 1: introducing the shambler');
        } },
        { spec: 'It is the first level, with nothing added; ten shamblers, one every 40 ticks', check: async () => {
          expect(await gameState(page)).toMatchObject({ tiered: false, wave: 1, level: 1, extra: null, met: [], waves: 9, waveSize: 10 });
        } },
        { spec: 'A wall and a ditch are on the field', check: async () => {
          const kinds = (await gameState(page)).works.map((w) => w.kind);
          expect(kinds).toContain('wall');
          expect(kinds).toContain('ditch');
        } }
      ]
    });

    await to(580);

    await steps.step('again-with-ladder-zombies', {
      description: 'Tick 580. The lull ended at tick 570, and with a wall on the field the second wave is not the second level: it is the first level again, with ladder zombies. The battle is a wave longer, 10 in all. The first out of the hole is a ladder zombie, and every fourth after it will be',
      verifications: [
        { spec: 'The rail shows wave 2 of 10, and the banner introduces the ladder zombie', check: async () => {
          await expect(rail).toHaveText('2/10');
          await expect(banner).toHaveAttribute('aria-label', 'Wave 2: introducing the ladder zombie');
          await expect(banner).toHaveAttribute('data-made', 'ladder shambler');
        } },
        { spec: 'It is the first level played again with ladder zombies, ten strong as the first was', check: async () => {
          expect(await gameState(page)).toMatchObject({ wave: 2, level: 1, extra: 'ladder', met: ['ladder'], waves: 10, waveSize: 10, waveBegan: 570 });
        } },
        { spec: 'The first zombie of the wave, z11, is a ladder zombie', check: async () => {
          expect(await out(11)).toEqual(['ladder']);
          await expect(page.getByTestId('zombie-z11')).toHaveAttribute('data-kind', 'ladder');
        } }
      ]
    });

    await to(1140);

    await steps.step('again-with-breakers', {
      description: 'Tick 1140. That wave came out as ladder zombie, three shamblers, ladder zombie, and so on. The wall still stands, so the third wave is the first level once more, now with breakers: 11 waves in all',
      verifications: [
        { spec: 'The rail shows wave 3 of 11, and the banner introduces the breaker', check: async () => {
          await expect(rail).toHaveText('3/11');
          await expect(banner).toHaveAttribute('aria-label', 'Wave 3: introducing the breaker');
        } },
        { spec: 'It is the first level played again with breakers, and the first zombie of the wave, z21, is a breaker', check: async () => {
          expect(await gameState(page)).toMatchObject({ wave: 3, level: 1, extra: 'breaker', met: ['ladder', 'breaker'], waves: 11, waveBegan: 1130 });
          expect(await out(21)).toEqual(['breaker']);
        } }
      ]
    });

    await to(1700);

    await steps.step('again-with-diggers', {
      description: 'Tick 1700. Walls have had their two answers. There is a ditch on the field too, so the fourth wave is the first level a fourth time, with diggers: 12 waves in all',
      verifications: [
        { spec: 'The rail shows wave 4 of 12, and the banner introduces the digger', check: async () => {
          await expect(rail).toHaveText('4/12');
          await expect(banner).toHaveAttribute('aria-label', 'Wave 4: introducing the digger');
        } },
        { spec: 'It is the first level played again with diggers, and the first zombie of the wave, z31, is a digger', check: async () => {
          expect(await gameState(page)).toMatchObject({ wave: 4, level: 1, extra: 'digger', met: ['ladder', 'breaker', 'digger'], waves: 12, waveBegan: 1690 });
          expect(await out(31)).toEqual(['digger']);
        } }
      ]
    });

    await to(2270);

    await steps.step('second-level', {
      description: 'Tick 2270. Every answer has been given, so the battle goes on: the fifth wave is the second level, shamblers at twice the rate of the first (twenty, one every 20 ticks). It brings nothing new, so the banner shows what it is made of and names nothing. The battle stays at 12 waves, and no level will be played again',
      verifications: [
        { spec: 'The rail shows wave 5 of 12, and the banner shows shamblers and introduces nothing', check: async () => {
          await expect(rail).toHaveText('5/12');
          await expect(banner).toHaveAttribute('aria-label', 'Wave 5: shamblers');
          await expect(banner).toHaveAttribute('data-kinds', '');
          await expect(banner).toHaveAttribute('data-made', 'shambler');
        } },
        { spec: 'It is the second level, twenty strong, and its first two zombies came out 20 ticks apart: both shamblers', check: async () => {
          const s = await gameState(page);
          expect(s).toMatchObject({ wave: 5, level: 2, extra: null, waves: 12, waveSize: 20, waveBegan: 2250, nextEmergence: 2290 });
          expect(await out(41)).toEqual(['shambler', 'shambler']);
          expect(s.zombies.filter((z) => z.id === 'z41' || z.id === 'z42').map((z) => z.born)).toEqual([2250, 2270]);
        } },
        { spec: 'The headquarters is unhurt, and no event was rejected', check: async () => {
          const s = await gameState(page);
          expect(s.hqs[0].health).toBe(20);
          expect(s.diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
