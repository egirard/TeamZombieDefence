import { test, expect, type Page } from '@playwright/test';
import { ScenarioJournal, TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, orderGeneral } from '../helpers/battle';

test.describe('052 - Tables share a battle', () => {
  test('two tables join one Lobby room: what a seat does at either is seen at both, and both replay the same battle', async ({ page, context }, testInfo) => {
    const journal = new ScenarioJournal();
    const first = new TestStepHelper(page, testInfo, journal, 'First table');
    first.setMetadata(
      'Tables share a battle',
      'A table opened with a Lobby room in its address (`?lobby=<code>`, or `?lobby=new` for a new room) shares its game with every other table that opens the same room. Each table appends what its players do to the room\'s one ordered record and replays it, so all of them show the same battle. The room\'s code is shown in the corner of the table for the next one to join with. This scenario joins two tables through a stand-in for Lobby that connects the tabs of one browser (`lobbySdk=loopback`); the hosted Lobby service is not called.'
    );
    const other = await context.newPage();
    const second = new TestStepHelper(other, testInfo, journal, 'Second table');
    const options = 'clock=manual&lobbySdk=loopback';
    const battle = async (p: Page) => {
      const s = await gameState(p);
      return { phase: s.phase, tick: s.tick, seats: s.seats, zombies: s.zombies, generals: s.generals, defenders: s.defenders, purses: s.purses, hqs: s.hqs, diagnostics: s.diagnostics };
    };

    await page.goto(`/table/?lobby=new&${options}&seed=1234&waves=1&research=off&hunger=off&prices=flat&courage=off&pits=off&arrows=counted&archers=feared`);
    await expect(page.getByTestId('seat-join-bottom-1')).toBeVisible();

    await first.step('room-opened', {
      description: 'The first table is opened with `?lobby=new`. A room is made, LOOPAA, and since nobody else is in it the table lays a new game there: four empty seats',
      verifications: [
        { spec: 'The table shows the room\'s code in its corner', check: async () => {
          await expect(page.getByTestId('room-code')).toHaveText('LOOPAA');
        } },
        { spec: 'The game is the room\'s, with the seed asked for, and nobody is seated', check: async () => {
          const s = await gameState(page);
          expect(s).toMatchObject({ gameId: 'LOOPAA', seed: 1234, phase: 'lobby' });
          expect(s.seats.filter((seat) => seat.uid)).toEqual([]);
        } },
        { spec: 'The room\'s code has taken the place of `new` in the address, so a reload or another table opens the same room; the one-time options are gone from it', check: async () => {
          const query = new URL(page.url()).searchParams;
          expect(query.get('lobby')).toBe('LOOPAA');
          expect(query.has('seed')).toBe(false);
        } }
      ]
    });

    await other.goto(`/table/?lobby=LOOPAA&${options}`);
    await expect(other.getByTestId('seat-join-top-1')).toBeVisible();
    await other.getByTestId('seat-join-top-1').click();
    await page.getByTestId('seat-join-bottom-1').click();

    await second.step('both-seated', {
      description: 'The second table opens the same room and finds the game there. A player sits down at its top edge, and one at the bottom edge of the first table',
      verifications: [
        { spec: 'The second table made no game of its own: there is still one, with the first table\'s seed', check: async () => {
          const events = await other.evaluate(() => window.__TABLETOP__!.getEvents());
          expect(events.filter((e) => e.type === 'game/created')).toHaveLength(1);
          expect((await gameState(other)).seed).toBe(1234);
        } },
        { spec: 'Each table shows both seats taken, the one taken at the other table too', check: async () => {
          for (const p of [page, other]) {
            await expect.poll(async () => (await gameState(p)).seats.filter((seat) => seat.uid).map((seat) => seat.id).sort()).toEqual(['bottom-1', 'top-1']);
            await expect(p.getByTestId('seat-join-bottom-1')).toHaveCount(0);
            await expect(p.getByTestId('seat-join-top-1')).toHaveCount(0);
          }
        } },
        { spec: 'The two seats were taken by two tables: the record names a different table for each', check: async () => {
          const events = await page.evaluate(() => window.__TABLETOP__!.getEvents());
          const takers = events.filter((e) => e.type === 'seat/taken').map((e) => e.actorUid);
          expect(new Set(takers).size).toBe(2);
        } }
      ]
    });

    await other.getByTestId('seat-start-top-1').click();
    await expect(page.getByTestId('table')).toHaveAttribute('data-phase', 'playing');
    await advance(page, 100);
    await expect(other.getByTestId('table')).toHaveAttribute('data-tick', '100');

    await first.step('battle-at-both', {
      description: 'The seat at the second table starts the battle, and it starts at both. The first table\'s clock is let run to tick 100',
      verifications: [
        { spec: 'Both tables are at tick 100 of the same battle: the same zombies in the same places, the same purses', check: async () => {
          const a = await battle(page);
          expect(a).toMatchObject({ phase: 'playing', tick: 100 });
          expect(a.zombies.length).toBeGreaterThan(0);
          expect(await battle(other)).toEqual(a);
        } }
      ]
    });

    await orderGeneral(other, 'top-1', 700, 300);
    await other.getByTestId('seat-recruit-sentry-top-1').click();
    await advance(other, 60);
    await expect(page.getByTestId('table')).toHaveAttribute('data-tick', '160');
    await orderGeneral(page, 'bottom-1', 500, 600);
    await advance(page, 40);
    await expect(other.getByTestId('table')).toHaveAttribute('data-tick', '200');

    await second.step('orders-from-both', {
      description: 'The seat at the second table posts a sentry and sends its general out; 60 ticks on, the seat at the first table sends its general out too. Tick 200',
      verifications: [
        { spec: 'The sentry posted at the second table stands on the first table\'s field, and both generals are where they were sent', check: async () => {
          const a = await battle(page);
          expect(a.defenders).toMatchObject([{ kind: 'sentry', seat: 'top-1' }]);
          await expect(page.getByTestId('defender-d1')).toBeVisible();
          expect(a.generals.find((g) => g.seat === 'top-1')).toMatchObject({ tx: 700, ty: 300 });
          expect(a.generals.find((g) => g.seat === 'bottom-1')).toMatchObject({ tx: 500, ty: 600 });
        } },
        { spec: 'The two tables still show one battle, and neither refused an event', check: async () => {
          const a = await battle(page);
          expect(a.tick).toBe(200);
          expect(a.diagnostics).toEqual([]);
          expect(await battle(other)).toEqual(a);
        } }
      ]
    });

    const before = await battle(page);
    await page.reload();
    await expect(page.getByTestId('table')).toHaveAttribute('data-tick', '200');

    await first.step('first-table-reloaded', {
      description: 'The first table is reloaded. It opens the room in its address again and is where it was',
      verifications: [
        { spec: 'It shows the battle it showed before the reload, at tick 200, and the room\'s code', check: async () => {
          expect(await battle(page)).toEqual(before);
          await expect(page.getByTestId('room-code')).toHaveText('LOOPAA');
        } },
        { spec: 'It is the same table in the record: an order it gives now is numbered on from its earlier ones', check: async () => {
          await orderGeneral(page, 'bottom-1', 520, 620);
          const events = await page.evaluate(() => window.__TABLETOP__!.getEvents());
          const mine = events.filter((e) => e.actorUid === events.at(-1)!.actorUid).map((e) => e.clientSeq);
          expect(mine).toEqual(mine.map((_, i) => i + 1));
          expect(mine.length).toBeGreaterThan(3);
          await expect.poll(async () => (await gameState(other)).generals.find((g) => g.seat === 'bottom-1')).toMatchObject({ tx: 520, ty: 620 });
        } }
      ]
    });

    first.generateDocs();
  });
});
