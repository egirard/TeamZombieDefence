import { test, expect, type Page } from '@playwright/test';
import { ScenarioJournal, TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState } from '../helpers/battle';

test.describe('053 - A Gameroom launches the game', () => {
  test('a member told to join is there first and waits; the member told to create lays the game; both are in it, and opening the same addresses again changes nothing', async ({ page, context, request }, testInfo) => {
    const journal = new ScenarioJournal();
    const robin = new TestStepHelper(page, testInfo, journal, 'Robin (join)');
    robin.setMetadata(
      'A Gameroom launches the game',
      'A Gameroom (github.com/anicolao/gameroom) opens the game for every member of its room at the same address with the same `table` code: `launch=create` for the member who makes the game, `launch=join` for the others, and each member\'s `name`. Every one of those addresses lands in one game, in whatever order they are opened and however often. The game is kept in Firestore under the table code, and each screen signs in to Firebase anonymously, which needs no page of its own and so works inside the Gameroom\'s frame. This scenario uses the Firebase emulators.'
    );
    const other = await context.newPage();
    const alex = new TestStepHelper(other, testInfo, journal, 'Alex (create)');
    const options = 'clock=manual';
    const created = (p: Page) => p.evaluate(() => window.__TABLETOP__!.getEvents().filter((e) => e.type === 'game/created').length);

    await page.goto(`/?launch=join&table=0A10B203&name=Robin&${options}`);
    await expect(page.getByTestId('awaiting-game')).toBeVisible();

    await robin.step('guest-waits', {
      description: 'Robin\'s address is opened first, at the game\'s first page as a Gameroom opens it: `?launch=join&table=0A10B203&name=Robin`. The member who makes the game has not arrived',
      verifications: [
        { spec: 'The game declares the launch contract where a Gameroom looks for it: `gameroom-launch.json` beside the first page', check: async () => {
          const manifest = await request.get('/gameroom-launch.json');
          expect(manifest.ok()).toBe(true);
          expect(await manifest.json()).toEqual({ game: 'teamzombiedefence', protocol: 'gameroom-url', version: 1 });
        } },
        { spec: 'Robin is taken straight to the table, with everything the Gameroom sent', check: async () => {
          const url = new URL(page.url());
          expect(url.pathname).toBe('/table/');
          expect(Object.fromEntries(url.searchParams)).toMatchObject({ launch: 'join', table: '0A10B203', name: 'Robin' });
        } },
        { spec: 'The table shows the game of the Gameroom\'s table code, GR-0A10B203', check: async () => {
          await expect(page.getByTestId('room-code')).toHaveText('GR-0A10B203');
        } },
        { spec: 'Robin made no game: there is none yet, no seat to take, and a sign that the table is waiting', check: async () => {
          expect(await created(page)).toBe(0);
          await expect(page.locator('[data-testid^="seat-join-"]')).toHaveCount(0);
          await expect(page.getByTestId('awaiting-game')).toBeVisible();
        } },
        { spec: 'No QR code is shown: the Gameroom brings the players', check: async () => {
          await expect(page.getByTestId('join-qr')).toHaveCount(0);
        } }
      ]
    });

    await other.goto(`/?launch=create&table=0A10B203&name=Alex&${options}&seats=4&seed=1234&waves=1&research=off&hunger=off&prices=flat&courage=off&pits=off&arrows=counted&archers=feared&wander=aimless&packs=loose&programme=tiers&payout=full`);
    await expect(other.getByTestId('seat-join-top-1')).toBeVisible();
    await expect(page.getByTestId('seat-join-bottom-1')).toBeVisible();

    await alex.step('host-lays-the-game', {
      description: 'Alex\'s address is opened: `?launch=create&table=0A10B203&name=Alex`. Alex lays the game, and Robin\'s table shows it',
      verifications: [
        { spec: 'There is one game, Alex\'s, at both: the same code, the same seed', check: async () => {
          for (const p of [page, other]) {
            await expect.poll(() => created(p)).toBe(1);
            expect(await gameState(p)).toMatchObject({ gameId: 'GR-0A10B203', seed: 1234, phase: 'lobby' });
          }
        } },
        { spec: 'Robin\'s sign is gone and the seats are there to take', check: async () => {
          await expect(page.getByTestId('awaiting-game')).toHaveCount(0);
          await expect(page.locator('[data-testid^="seat-join-"]')).toHaveCount(4);
        } },
        { spec: 'Alex\'s address still says what the Gameroom sent, so the Gameroom can open it again', check: async () => {
          expect(Object.fromEntries(new URL(other.url()).searchParams)).toMatchObject({ launch: 'create', table: '0A10B203', name: 'Alex' });
        } }
      ]
    });

    await page.getByTestId('seat-join-bottom-1').click();
    await other.getByTestId('seat-join-top-1').click();
    await other.getByTestId('seat-start-top-1').click();
    await expect(page.getByTestId('table')).toHaveAttribute('data-phase', 'playing');
    await advance(page, 100);
    await expect(other.getByTestId('table')).toHaveAttribute('data-tick', '100');

    await robin.step('one-battle', {
      description: 'Robin takes the bottom seat and Alex the top one, each at their own screen. Alex starts the battle, and Robin\'s clock is let run to tick 100',
      verifications: [
        { spec: 'Both screens show both seats taken and the same battle at tick 100', check: async () => {
          const a = await gameState(page);
          const b = await gameState(other);
          expect(a.seats.filter((seat) => seat.uid).map((seat) => seat.id).sort()).toEqual(['bottom-1', 'top-1']);
          expect(a).toMatchObject({ phase: 'playing', tick: 100 });
          expect(a.zombies.length).toBeGreaterThan(0);
          expect({ tick: b.tick, seats: b.seats, zombies: b.zombies, generals: b.generals, purses: b.purses }).toEqual({ tick: a.tick, seats: a.seats, zombies: a.zombies, generals: a.generals, purses: a.purses });
        } },
        { spec: 'Neither screen refused an event', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
          expect((await gameState(other)).diagnostics).toEqual([]);
        } }
      ]
    });

    await other.goto(`/?launch=create&table=0A10B203&name=Alex&${options}`);
    await expect(other.getByTestId('table')).toHaveAttribute('data-tick', '100');
    await page.reload();
    await expect(page.getByTestId('table')).toHaveAttribute('data-tick', '100');

    await alex.step('opened-again', {
      description: 'The Gameroom opens Alex\'s address again, as it does when a member reloads or the game is reopened, and Robin reloads',
      verifications: [
        { spec: 'Alex is back in the battle, not in a new game: still one game in the record, at tick 100, with both seats taken', check: async () => {
          for (const p of [page, other]) {
            expect(await created(p)).toBe(1);
            const s = await gameState(p);
            expect(s).toMatchObject({ gameId: 'GR-0A10B203', seed: 1234, phase: 'playing', tick: 100 });
            expect(s.seats.filter((seat) => seat.uid)).toHaveLength(2);
          }
        } }
      ]
    });

    robin.generateDocs();
  });
});
