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
      'The disruption scenario. Four players fight a battle begun at the sixth wave, which for four seats is 75 zombies, one every 5 ticks. Between them they post a sentry, an archer, a net-thrower and later a flamethrower, send out a ditch digger, who digs a ditch stretch by stretch round the hole, and build a wall; brutes cut defenders down, generals are caught and carried home, death sites are marked and one general is on the march. The table is reloaded. Nothing of the battle is stored except what the players did and how far the clock ran, so the reload replays it from the first event and must arrive at exactly the same battle: the same state, drawn the same. Then it is reloaded again while paused, and carries on as the same battle would have without any reload.'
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
    await page.getByTestId('seat-work-wall-bottom-1').click();
    await tapField(page, 760, 700);
    await advance(page, 151);
    await page.getByTestId('seat-recruit-netter-left-1').click();
    await advance(page, 5);
    await order(page, 'left-1', 480, 520);
    await advance(page, 5);

    const before = await gameState(page);
    const beforeDrawn = await drawn(page);
    const beforeEvents = await page.evaluate(() => window.__TABLETOP__!.getEvents().length);

    await steps.step('busy-battle', {
      description: 'Tick 300 of a four-player battle begun at the sixth wave. Each general walked out towards the hole; the seats have posted a sentry, an archer and a net-thrower, sent out a ditch digger and built a wall. The digger has dug six stretches of ditch round the hole and is at work on the seventh. Brutes have killed the archer and hurt the sentry, two generals have been caught, and the left general is on the march',
      verifications: [
        { spec: 'Four defenders were recruited; a sentry with two health left of four, the ditch digger and a fresh net-thrower still stand', check: async () => {
          expect(before.recruited).toBe(4);
          expect(before.defenders.map((d) => [d.kind, d.health])).toEqual([['sentry', 2], ['ditcher', 2], ['netter', 2]]);
          await expect(page.getByTestId('wounds-d1')).toBeVisible();
        } },
        { spec: 'The wall is finished, and so are six stretches of ditch; the digger, with 6 of his 12 stretches left in him, is digging the seventh, which will be done at tick 319', check: async () => {
          expect(kinds(before.works)).toEqual(['ditch', 'wall']);
          expect(before.works.map((w) => w.id + (w.doneAt <= before.tick ? ' done' : ' begun'))).toEqual(['w1 done', 'w2 done', 'w3 done', 'w4 done', 'w5 done', 'w6 done', 'w7 done', 'w8 begun']);
          expect(before.works.find((w) => w.id === 'w2')).toMatchObject({ kind: 'wall' });
          expect(before.defenders[1]).toMatchObject({ id: 'd2', kind: 'ditcher', supply: 6, quarry: 'w8' });
          expect(before.works.find((w) => w.id === 'w8')).toMatchObject({ kind: 'ditch', doneAt: 319 });
          await expect(page.getByTestId('work-w2')).toHaveAttribute('data-done', 'true');
          await expect(page.getByTestId('work-w7')).toHaveAttribute('data-done', 'true');
          await expect(page.getByTestId('work-w8')).toHaveAttribute('data-done', 'false');
        } },
        { spec: 'Fifty-four zombies of five kinds are out, five have been cut down and their death sites are marked', check: async () => {
          expect(before.waveSize).toBe(75);
          expect(before.zombies).toHaveLength(54);
          expect(kinds(before.zombies)).toEqual(['breaker', 'brute', 'digger', 'runner', 'stalker']);
          expect(before.defeated).toBe(5);
          expect(before.graves).toHaveLength(5);
        } },
        { spec: 'The left general has walked 15 units of the way from (560, 450) to (480, 520); the bottom and top generals were caught and are out of action until ticks 386 and 361', check: async () => {
          expect(before.generals[1]).toMatchObject({ seat: 'left-1', tx: 480, ty: 520 });
          expect(Math.hypot(before.generals[1].x - 560, before.generals[1].y - 450)).toBeCloseTo(15, 6);
          expect(before.generals.map((g) => g.outUntil)).toEqual([386, 0, 0, 361]);
          await expect(page.getByTestId('general-destination-left-1')).toBeVisible();
        } },
        { spec: 'The purses hold 7, 1, 5 and 15; of the bounty, 3 coins have not gone round four purses yet', check: async () => {
          expect(before.purses).toEqual({ 'bottom-1': 7, 'left-1': 1, 'right-1': 5, 'top-1': 15 });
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
      description: 'The battle runs on. At tick 343 a brute and a runner kill the ditch digger, and the stretch he was digging goes with him. At tick 365 the top general is back in action and the top player posts a flamethrower. At tick 465 the top player pauses it, and the table is reloaded a second time: it comes back paused',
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
        { spec: 'It is where a battle never reloaded would be: the flamethrower stands with his tank full, the ditch digger, the sentry and the net-thrower are dead, and one zombie is in a net. Six stretches of ditch are left, the zombies having filled one in, and the wall stands with 2 blows left in it of 5', check: async () => {
          const s = await gameState(page);
          expect(s.defeated).toBe(5);
          expect(s.zombies).toHaveLength(70);
          expect(s.zombies.filter((z) => z.heldUntil > s.tick)).toHaveLength(1);
          expect(s.defenders.map((d) => [d.kind, d.supply])).toEqual([['flamer', 30]]);
          expect(s.works.map((w) => `${w.id} ${w.kind}`)).toEqual(['w1 ditch', 'w2 wall', 'w3 ditch', 'w4 ditch', 'w5 ditch', 'w6 ditch', 'w7 ditch']);
          expect(s.works.find((w) => w.id === 'w2')).toMatchObject({ kind: 'wall', health: 2 });
          expect(s.rubble).toHaveLength(0);
        } }
      ]
    });

    await page.getByTestId('seat-resume-left-1').click();
    await advance(page, 15);

    await steps.step('carries-on', {
      description: 'The left player lets it run again. At tick 480 the battle is where the same battle is without any reload: the breakers have brought the wall down, a second stretch of ditch has been filled in, and the right general has been caught',
      verifications: [
        { spec: 'The battle is at tick 480; the purses hold 7, 1, 5 and 3, the flamethrower having cost the top seat 12', check: async () => {
          const s = await gameState(page);
          expect(s.tick).toBe(480);
          expect(s.purses).toEqual({ 'bottom-1': 7, 'left-1': 1, 'right-1': 5, 'top-1': 3 });
        } },
        { spec: 'The wall is down and its rubble lies; five stretches of ditch are left; the right general is out of action until tick 579', check: async () => {
          const s = await gameState(page);
          expect(s.works.map((w) => `${w.id} ${w.kind}`)).toEqual(['w1 ditch', 'w3 ditch', 'w4 ditch', 'w5 ditch', 'w6 ditch']);
          expect(s.rubble).toHaveLength(1);
          expect(s.generals.map((g) => g.outUntil)).toEqual([0, 0, 579, 0]);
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
