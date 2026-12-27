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
      'The disruption scenario. Four players fight a battle begun at the sixth wave, which for four seats is 75 zombies, one every 5 ticks. Between them they post two sentries, an archer and later a flamethrower, and send out a ditch digger and a wall builder, who dig a ditch and raise a wall stretch by stretch round the hole; brutes cut defenders down, breakers and diggers undo the works, generals are caught and carried home, death sites are marked and one general is on the march. The table is reloaded. Nothing of the battle is stored except what the players did and how far the clock ran, so the reload replays it from the first event and must arrive at exactly the same battle: the same state, drawn the same. Then it is reloaded again while paused, and carries on as the same battle would have without any reload.'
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
    await page.getByTestId('seat-recruit-sentry-right-1').click();
    await page.getByTestId('seat-recruit-ditcher-right-1').click();
    await advance(page, 4);
    await page.getByTestId('seat-recruit-archer-left-1').click();
    await advance(page, 32);
    await page.getByTestId('seat-recruit-waller-bottom-1').click();
    await advance(page, 151);
    await page.getByTestId('seat-recruit-sentry-left-1').click();
    await advance(page, 5);
    await order(page, 'left-1', 480, 520);
    await advance(page, 5);

    const before = await gameState(page);
    const beforeDrawn = await drawn(page);
    const beforeEvents = await page.evaluate(() => window.__TABLETOP__!.getEvents().length);

    await steps.step('busy-battle', {
      description: 'Tick 300 of a four-player battle begun at the sixth wave. Each general walked out towards the hole; the seats have posted two sentries and an archer and sent out a ditch digger and a wall builder. The digger has dug six stretches of ditch round the hole and is at work on the seventh; the builder has raised two stretches of wall and is at work on the third. Brutes have killed the archer and hurt the first sentry, a stalker has struck the builder, breakers have struck the wall, two generals have been caught, and the left general is on the march',
      verifications: [
        { spec: 'Five defenders were recruited; a sentry with two health left of four, the ditch digger, the wall builder with one health left of two and a fresh sentry still stand', check: async () => {
          expect(before.recruited).toBe(5);
          expect(before.defenders.map((d) => [d.kind, d.health])).toEqual([['sentry', 2], ['ditcher', 2], ['waller', 1], ['sentry', 4]]);
          await expect(page.getByTestId('wounds-d1')).toBeVisible();
          await expect(page.getByTestId('wounds-d4')).toBeVisible();
        } },
        { spec: 'Six stretches of ditch and two of wall are finished; the digger, with 6 of his 12 stretches left in him, is digging the seventh, which will be done at tick 319, and the builder, with 10 left, is raising the third, due at tick 327', check: async () => {
          expect(kinds(before.works)).toEqual(['ditch', 'wall']);
          expect(before.works.map((w) => `${w.id} ${w.kind}` + (w.doneAt <= before.tick ? ' done' : ' begun'))).toEqual(['w1 ditch done', 'w2 ditch done', 'w3 wall done', 'w4 ditch done', 'w5 ditch done', 'w6 wall done', 'w7 ditch done', 'w8 ditch done', 'w9 wall begun', 'w10 ditch begun']);
          expect(before.defenders[1]).toMatchObject({ id: 'd2', kind: 'ditcher', supply: 6, quarry: 'w10' });
          expect(before.defenders[2]).toMatchObject({ id: 'd4', kind: 'waller', supply: 10, quarry: 'w9' });
          expect(before.works.find((w) => w.id === 'w10')).toMatchObject({ kind: 'ditch', doneAt: 319 });
          expect(before.works.find((w) => w.id === 'w9')).toMatchObject({ kind: 'wall', doneAt: 327 });
          await expect(page.getByTestId('work-w6')).toHaveAttribute('data-done', 'true');
          await expect(page.getByTestId('work-w8')).toHaveAttribute('data-done', 'true');
          await expect(page.getByTestId('work-w9')).toHaveAttribute('data-done', 'false');
        } },
        { spec: 'The first stretch of wall has taken two of a breaker\'s blows: 3 left of 5', check: async () => {
          expect(before.works.find((w) => w.id === 'w3')).toMatchObject({ kind: 'wall', health: 3 });
          await expect(page.getByTestId('work-breach-w3')).toBeVisible();
        } },
        { spec: 'Fifty-six zombies of five kinds are out, three have been cut down and their death sites are marked', check: async () => {
          expect(before.waveSize).toBe(75);
          expect(before.zombies).toHaveLength(56);
          expect(kinds(before.zombies)).toEqual(['breaker', 'brute', 'digger', 'runner', 'stalker']);
          expect(before.defeated).toBe(3);
          expect(before.graves).toHaveLength(3);
        } },
        { spec: 'The left general has walked 15 units of the way from (560, 450) to (480, 520); the bottom and top generals were caught and are out of action until ticks 393 and 361', check: async () => {
          expect(before.generals[1]).toMatchObject({ seat: 'left-1', tx: 480, ty: 520 });
          expect(Math.hypot(before.generals[1].x - 560, before.generals[1].y - 450)).toBeCloseTo(15, 6);
          expect(before.generals.map((g) => g.outUntil)).toEqual([393, 0, 0, 361]);
          await expect(page.getByTestId('general-destination-left-1')).toBeVisible();
        } },
        { spec: 'The purses hold 5, 0, 3 and 13; of the bounty, 3 coins have not gone round four purses yet', check: async () => {
          expect(before.purses).toEqual({ 'bottom-1': 5, 'left-1': 0, 'right-1': 3, 'top-1': 13 });
          expect(before.spoils).toBe(3);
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

    await advance(page, 65);
    await page.getByTestId('seat-recruit-flamer-top-1').click();
    await advance(page, 100);
    await page.getByTestId('seat-pause-top-1').click();
    await expect(page.getByTestId('paused')).toBeVisible();
    const paused = await gameState(page);
    await page.reload();

    await steps.step('paused-after-reload', {
      description: 'The battle runs on. At tick 346 zombies kill the ditch digger, and at tick 432 the wall builder; the stretch each was at work on goes with him. At tick 365 the top general is back in action and the top player posts a flamethrower. At tick 465 the top player pauses it, and the table is reloaded a second time: it comes back paused',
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
        { spec: 'It is where a battle never reloaded would be: the flamethrower stands with his tank full, and both sentries and both builders are dead. Five stretches of ditch are left, the zombies having filled two in; of four stretches of wall the breakers have brought the first down, whose rubble lies, and the second has 2 blows left in it of 5', check: async () => {
          const s = await gameState(page);
          expect(s.defeated).toBe(4);
          expect(s.zombies).toHaveLength(71);
          expect(s.defenders.map((d) => [d.kind, d.supply])).toEqual([['flamer', 30]]);
          expect(s.works.map((w) => `${w.id} ${w.kind}`)).toEqual(['w1 ditch', 'w2 ditch', 'w4 ditch', 'w5 ditch', 'w6 wall', 'w7 ditch', 'w9 wall', 'w12 wall']);
          expect(s.works.find((w) => w.id === 'w6')).toMatchObject({ kind: 'wall', health: 2 });
          expect(s.rubble.map((r) => r.id)).toEqual(['w3']);
        } }
      ]
    });

    await page.getByTestId('seat-resume-left-1').click();
    await advance(page, 15);

    await steps.step('carries-on', {
      description: 'The left player lets it run again. At tick 480 the battle is where the same battle is without any reload: the breakers have brought a second stretch of wall down and begun on a third',
      verifications: [
        { spec: 'The battle is at tick 480; the purses hold 7, 2, 5 and 3, the flamethrower having cost the top seat 12', check: async () => {
          const s = await gameState(page);
          expect(s.tick).toBe(480);
          expect(s.purses).toEqual({ 'bottom-1': 7, 'left-1': 2, 'right-1': 5, 'top-1': 3 });
        } },
        { spec: 'Two stretches of wall are down and their rubble lies; of the two left, one has taken a blow; five stretches of ditch are left; every general is in action', check: async () => {
          const s = await gameState(page);
          expect(s.works.map((w) => `${w.id} ${w.kind} ${w.health}`)).toEqual(['w1 ditch 3', 'w2 ditch 3', 'w4 ditch 3', 'w5 ditch 3', 'w7 ditch 3', 'w9 wall 5', 'w12 wall 4']);
          expect(s.rubble.map((r) => r.id)).toEqual(['w3', 'w6']);
          expect(s.generals.map((g) => g.outUntil)).toEqual([0, 0, 0, 0]);
        } },
        { spec: 'The flamethrower and all four headquarters still stand', check: async () => {
          const s = await gameState(page);
          expect(s.defenders).toHaveLength(1);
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
