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
      'The disruption scenario. Four players fight a battle begun at the sixth wave, which for four seats is 75 zombies, one every 5 ticks. Between them they post two sentries, an archer and later a flamethrower, and send out a ditch digger and a wall builder, who dig a ditch and raise a wall stretch by stretch round the hole, each from where his general stood; brutes cut defenders down, diggers and breakers undo the works, generals are caught and carried home, death sites are marked and one general is on the march. The table is reloaded. Nothing of the battle is stored except what the players did and how far the clock ran, so the reload replays it from the first event and must arrive at exactly the same battle: the same state, drawn the same. Then it is reloaded again while paused, and carries on as the same battle would have without any reload.'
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
      description: 'Tick 300 of a four-player battle begun at the sixth wave. Each general walked out towards the hole; the seats have posted two sentries and an archer and sent out a ditch digger and a wall builder. The digger has dug six stretches of ditch round the hole and is a tick from finishing the seventh; the builder has raised two stretches of wall and is at work on the third. Brutes have killed the archer and the first sentry, two generals have been caught, and the left general is on the march',
      verifications: [
        { spec: 'Five defenders were recruited; the ditch digger, the wall builder and a fresh sentry still stand, unhurt', check: async () => {
          expect(before.recruited).toBe(5);
          expect(before.defenders.map((d) => [d.id, d.kind, d.health])).toEqual([['d2', 'ditcher', 2], ['d4', 'waller', 2], ['d5', 'sentry', 4]]);
        } },
        { spec: 'Six stretches of ditch and two of wall are finished; the digger, with 7 of his 12 stretches left in him, is digging the seventh, which will be done at tick 301, and the builder, with 10 left, is raising the third, due at tick 334', check: async () => {
          expect(kinds(before.works)).toEqual(['ditch', 'wall']);
          expect(before.works.map((w) => `${w.id} ${w.kind}` + (w.doneAt <= before.tick ? ' done' : ' begun'))).toEqual(['w1 ditch done', 'w2 ditch done', 'w3 wall done', 'w4 ditch done', 'w5 ditch done', 'w6 wall done', 'w7 ditch done', 'w8 ditch begun', 'w9 wall begun']);
          expect(before.defenders[0]).toMatchObject({ id: 'd2', kind: 'ditcher', supply: 7, quarry: 'w8', sx: 1051, sy: 450, turned: 5, doing: 'stretch' });
          expect(before.defenders[1]).toMatchObject({ id: 'd4', kind: 'waller', supply: 10, quarry: 'w9', sx: 639.5, sy: 640, turned: 2, doing: 'stretch' });
          expect(before.works.find((w) => w.id === 'w8')).toMatchObject({ kind: 'ditch', doneAt: 301 });
          expect(before.works.find((w) => w.id === 'w9')).toMatchObject({ kind: 'wall', doneAt: 334 });
          await expect(page.getByTestId('work-w6')).toHaveAttribute('data-done', 'true');
          await expect(page.getByTestId('work-w7')).toHaveAttribute('data-done', 'true');
          await expect(page.getByTestId('work-w8')).toHaveAttribute('aria-label', 'Ditch being dug, 97% done');
          await expect(page.getByTestId('work-w9')).toHaveAttribute('data-done', 'false');
        } },
        { spec: 'Fifty-five zombies of five kinds are out, four have been cut down and their death sites are marked', check: async () => {
          expect(before.waveSize).toBe(75);
          expect(before.zombies).toHaveLength(55);
          expect(kinds(before.zombies)).toEqual(['breaker', 'brute', 'digger', 'runner', 'stalker']);
          expect(before.defeated).toBe(4);
          expect(before.graves).toHaveLength(4);
        } },
        { spec: 'The left general has walked 15 units of the way from (560, 450) to (480, 520); the bottom and top generals were caught and are out of action until ticks 399 and 348', check: async () => {
          expect(before.generals[1]).toMatchObject({ seat: 'left-1', tx: 480, ty: 520 });
          expect(Math.hypot(before.generals[1].x - 560, before.generals[1].y - 450)).toBeCloseTo(15, 6);
          expect(before.generals.map((g) => g.outUntil)).toEqual([399, 0, 0, 348]);
          await expect(page.getByTestId('general-destination-left-1')).toBeVisible();
        } },
        { spec: 'The purses hold 6, 1, 4 and 14; of the bounty, 3 coins have not gone round four purses yet', check: async () => {
          expect(before.purses).toEqual({ 'bottom-1': 6, 'left-1': 1, 'right-1': 4, 'top-1': 14 });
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
      description: 'The battle runs on. At tick 401 a brute kills the second sentry, and at tick 424 zombies kill the wall builder; the stretch he was at work on goes with him. At tick 365 the top general is back in action and the top player posts a flamethrower. At tick 465 the top player pauses it, and the table is reloaded a second time: it comes back paused',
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
        { spec: 'It is where a battle never reloaded would be: the flamethrower stands with his tank full and the ditch digger digs on with 2 stretches left in him; both sentries, the archer and the wall builder are dead. Nine stretches of ditch are dug and a tenth is being dug, the zombies having filled two in and begun on a third; four stretches of wall stand, and the breakers have struck one of them once', check: async () => {
          const s = await gameState(page);
          expect(s.defeated).toBe(5);
          expect(s.zombies).toHaveLength(70);
          expect(s.defenders.map((d) => [d.kind, d.supply])).toEqual([['ditcher', 2], ['flamer', 30]]);
          expect(s.works.map((w) => `${w.id} ${w.kind}`)).toEqual(['w1 ditch', 'w2 ditch', 'w3 wall', 'w4 ditch', 'w5 ditch', 'w6 wall', 'w7 ditch', 'w8 ditch', 'w9 wall', 'w12 wall', 'w13 ditch', 'w15 ditch', 'w16 ditch']);
          expect(s.works.find((w) => w.id === 'w1')).toMatchObject({ kind: 'ditch', health: 2 });
          expect(s.works.find((w) => w.id === 'w12')).toMatchObject({ kind: 'wall', health: 4 });
          expect(s.rubble).toEqual([]);
        } }
      ]
    });

    await page.getByTestId('seat-resume-left-1').click();
    await advance(page, 15);

    await steps.step('carries-on', {
      description: 'The left player lets it run again. At tick 480 the battle is where the same battle is without any reload: the ditch digger has finished another stretch and begun his last, and a digger has thrown a second spadeful into his first',
      verifications: [
        { spec: 'The battle is at tick 480; the purses hold 7, 2, 5 and 3, the flamethrower having cost the top seat 12', check: async () => {
          const s = await gameState(page);
          expect(s.tick).toBe(480);
          expect(s.purses).toEqual({ 'bottom-1': 7, 'left-1': 2, 'right-1': 5, 'top-1': 3 });
        } },
        { spec: 'Ten stretches of ditch are dug, the first of them with 1 spadeful left of 3, and an eleventh is being dug; four stretches of wall stand; the right general, caught at tick 381, is out of action for one tick more', check: async () => {
          const s = await gameState(page);
          expect(s.works.map((w) => `${w.id} ${w.kind} ${w.health}`)).toEqual(['w1 ditch 1', 'w2 ditch 3', 'w3 wall 5', 'w4 ditch 3', 'w5 ditch 3', 'w6 wall 5', 'w7 ditch 3', 'w8 ditch 3', 'w9 wall 5', 'w12 wall 4', 'w13 ditch 3', 'w15 ditch 3', 'w16 ditch 3', 'w17 ditch 3']);
          expect(s.defenders[0]).toMatchObject({ id: 'd2', supply: 1, quarry: 'w17' });
          expect(s.rubble).toEqual([]);
          expect(s.generals.map((g) => g.outUntil)).toEqual([0, 0, 481, 0]);
        } },
        { spec: 'The ditch digger, the flamethrower and all four headquarters still stand', check: async () => {
          const s = await gameState(page);
          expect(s.defenders).toHaveLength(2);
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
