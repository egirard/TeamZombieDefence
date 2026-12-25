import { test, expect, type Page } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable, tapField } from '../helpers/battle';

const order = async (page: Page, seat: string, x: number, y: number) => {
  await page.getByTestId(`general-${seat}`).click();
  await tapField(page, x, y);
};
/** Everything drawn on the field, as markup. */
const drawn = (page: Page) => page.getByTestId('board').innerHTML();
const kinds = (list: { kind: string }[]) => [...new Set(list.map((x) => x.kind))].sort();

test.describe('027 - Reload in the middle of a battle', () => {
  test('a busy battle is exactly where it was after a reload, running or paused, and carries on the same', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'Reload in the middle of a battle',
      'The disruption scenario. Four players fight a battle begun at the sixth wave with every kind of defender and work on the field: a swordsman, an archer, a net-thrower, a flamethrower, a ditch and a wall, with death sites, wounded defenders, and a general on the march. The table is reloaded. Nothing of the battle is stored except what the players did and how far the clock ran, so the reload replays it from the first event, and it must come out exactly where it was. It is then paused and reloaded again, and carries on to the same ticks, coins and breaches as a battle never interrupted.'
    );

    const table = page.getByTestId('table');

    await openTable(page, 1234, undefined, 6);
    for (const seat of ['bottom-1', 'left-1', 'right-1', 'top-1']) await page.getByTestId(`seat-join-${seat}`).click();
    await page.getByTestId('seat-start-bottom-1').click();
    await order(page, 'bottom-1', 640, 640);
    await order(page, 'left-1', 560, 450);
    await order(page, 'right-1', 1050, 450);
    await order(page, 'top-1', 900, 230);
    await advance(page, 103);
    await page.getByTestId('seat-recruit-swordsman-right-1').click();
    await page.getByTestId('seat-work-ditch-right-1').click();
    await tapField(page, 1050, 600);
    await advance(page, 4);
    await page.getByTestId('seat-recruit-archer-left-1').click();
    await advance(page, 32);
    await page.getByTestId('seat-work-wall-bottom-1').click();
    await tapField(page, 760, 700);
    await advance(page, 21);
    await page.getByTestId('seat-recruit-netter-top-1').click();
    await advance(page, 102);
    await page.getByTestId('seat-recruit-flamer-bottom-1').click();
    await advance(page, 23);
    await order(page, 'bottom-1', 520, 700);
    await advance(page, 15);

    const before = await gameState(page);
    const beforeDrawn = await drawn(page);
    const beforeEvents = await page.evaluate(() => window.__TABLETOP__!.getEvents().length);

    await steps.step('busy-battle', {
      description: 'Tick 300 of a four-player battle begun at the sixth wave. Each general walked out towards the hole; between them the seats have posted one of every defender and built both works, and the bottom general is on the march again',
      verifications: [
        { spec: 'A swordsman, an archer, a net-thrower and a flamethrower are posted; the archer has been hurt by a brute', check: async () => {
          expect(kinds(before.defenders)).toEqual(['archer', 'flamer', 'netter', 'swordsman']);
          expect(before.defenders.find((d) => d.kind === 'archer')!.health).toBe(1);
          await expect(page.getByTestId('wounds-d2')).toBeVisible();
        } },
        { spec: 'A ditch and a wall are both finished', check: async () => {
          expect(kinds(before.works)).toEqual(['ditch', 'wall']);
          await expect(page.getByTestId('work-w1')).toHaveAttribute('data-done', 'true');
          await expect(page.getByTestId('work-w2')).toHaveAttribute('data-done', 'true');
        } },
        { spec: 'Twenty-one zombies of five kinds are out, four have been cut down and their death sites are marked', check: async () => {
          expect(before.zombies).toHaveLength(21);
          expect(kinds(before.zombies)).toEqual(['breaker', 'brute', 'digger', 'runner', 'stalker']);
          expect(before.defeated).toBe(4);
          expect(before.graves).toHaveLength(4);
        } },
        { spec: 'The bottom general has walked 45 units of the way from (640, 640) to (520, 700); the purses hold 7, 19, 17 and 21', check: async () => {
          expect(before.generals[0]).toMatchObject({ seat: 'bottom-1', tx: 520, ty: 700 });
          expect(Math.hypot(before.generals[0].x - 640, before.generals[0].y - 640)).toBeCloseTo(45, 6);
          expect(before.purses).toEqual({ 'bottom-1': 7, 'left-1': 19, 'right-1': 17, 'top-1': 21 });
          await expect(page.getByTestId('general-destination-bottom-1')).toBeVisible();
        } }
      ]
    });

    await page.reload();

    await steps.step('same-battle-after-reload', {
      description: 'The table is reloaded. The battle is replayed from its events and is exactly where it was',
      verifications: [
        { spec: 'The battle is at tick 300 again and still being played', check: async () => {
          await expect(table).toHaveAttribute('data-tick', '300');
          await expect(table).toHaveAttribute('data-phase', 'playing');
        } },
        { spec: 'The whole state of the game is equal to what it was: every zombie, defender, work, death site, general, purse and the position of the random stream', check: async () => {
          expect(await gameState(page)).toEqual(before);
        } },
        { spec: 'The field is drawn exactly as it was, element for element', check: async () => {
          expect(await drawn(page)).toBe(beforeDrawn);
        } },
        { spec: 'The reload stored nothing and lost nothing: the same number of events, none rejected', check: async () => {
          expect(await page.evaluate(() => window.__TABLETOP__!.getEvents().length)).toBe(beforeEvents);
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    await advance(page, 165);
    await page.getByTestId('seat-pause-top-1').click();
    await expect(page.getByTestId('paused')).toBeVisible();
    const paused = await gameState(page);
    await page.reload();

    await steps.step('paused-after-reload', {
      description: 'The battle runs on to tick 465, where the top player pauses it, and the table is reloaded a second time: it comes back paused',
      verifications: [
        { spec: 'The battle is paused at tick 465 under the pause sign, and every seat can carry on or give up', check: async () => {
          await expect(table).toHaveAttribute('data-tick', '465');
          await expect(page.getByTestId('paused')).toBeVisible();
          await expect(page.locator('[data-testid^="seat-resume-"]')).toHaveCount(4);
        } },
        { spec: 'The whole state is equal to what it was before this reload too', check: async () => {
          expect(paused).toMatchObject({ paused: true, tick: 465 });
          expect(await gameState(page)).toEqual(paused);
        } },
        { spec: 'It is where a battle never reloaded would be: seven zombies defeated, two zombies in nets, the wall breached once (4 of 5), and the archer gone, his twenty arrows shot', check: async () => {
          const s = await gameState(page);
          expect(s.defeated).toBe(7);
          expect(s.zombies.filter((z) => z.heldUntil > s.tick)).toHaveLength(2);
          expect(s.defenders.map((d) => [d.kind, d.supply])).toEqual([['swordsman', 24], ['netter', 4], ['flamer', 20]]);
          await expect(page.getByTestId('work-w2')).toHaveAttribute('data-health', '4');
        } }
      ]
    });

    await page.getByTestId('seat-resume-left-1').click();
    await advance(page, 15);

    await steps.step('carries-on', {
      description: 'The left player lets it run again. At tick 480 the battle is where the same battle is without any reload',
      verifications: [
        { spec: 'The breakers have struck the wall again (3 of 5); the purses hold 21, 33, 31 and 35', check: async () => {
          const s = await gameState(page);
          expect(s.tick).toBe(480);
          expect(s.works.find((w) => w.kind === 'wall')!.health).toBe(3);
          expect(s.purses).toEqual({ 'bottom-1': 21, 'left-1': 33, 'right-1': 31, 'top-1': 35 });
        } },
        { spec: 'The three defenders left and all four headquarters still stand', check: async () => {
          const s = await gameState(page);
          expect(s.defenders).toHaveLength(3);
          expect(s.hqs.map((h) => h.health)).toEqual([20, 20, 20, 20]);
        } },
        { spec: 'No event was rejected', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
