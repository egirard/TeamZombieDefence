import { test, expect, type Page } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, advanceUntilLost, advanceUntilWon, gameState, holdJoin, openTable, tapField } from '../helpers/battle';

const events = (page: Page) => page.evaluate(() => window.__TABLETOP__!.getEvents());
/** The commands given so far, as "type seat tick", in the order they were recorded. */
const commands = async (page: Page) =>
  (await events(page)).filter((e) => ['general/ordered', 'defender/recruited', 'kind/learned', 'improvement/bought'].includes(e.type)).map((e) => `${e.type} ${e.payload.seat} ${e.payload.tick}`);
const ais = async (page: Page) => (await gameState(page)).seats.map((s) => [s.id, s.ai ?? null]);

test.describe('044 - AI players', () => {
  test('a held join control seats an AI player, the table plays for it, and a canned address starts a battle of AI players alone', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'AI players',
      'A tap on a seat\'s join control seats a person, as ever. Held down for a moment instead, it offers that seat the two AI players, each with its name facing the seat: the careless one, which keeps its general at home and posts sentries at the door, and the careful one, which takes its general 230 units out towards the hole, posts two sentries there, learns, fills its line and improves it. An AI player holds its seat as a person does (headquarters, general, purse), and the table plays for it: every ten ticks it appends what the AI decides as ordinary commands, once, so a reload replays the same battle and carries on. Its rail shows a robot and its name, what it has, and the controls for the battle itself, but none to recruit or research, and its general takes no orders from a finger. Then two canned addresses, with nobody touching the table: `?ai=careful` seats the careful AI at every seat of a fresh table and starts the battle (here one wave, on seed 1234, won at tick 1250), and `?ai=careful,careless,careful,careless` seats both kinds in turn (the full battle on seed 1234, lost in the fourth wave when a careless headquarters falls).'
    );

    const table = page.getByTestId('table');

    await openTable(page);
    for (const seat of ['bottom-1', 'right-1', 'top-1', 'left-1']) await holdJoin(page, seat);

    await steps.step('held-join-offers-ai-players', {
      description: 'Each seat\'s join control has been held down in turn. Each now offers the two AI players and a way to choose neither, facing its own seat',
      verifications: [
        { spec: 'Every seat shows its chooser in place of its join control: careless, careful, and neither', check: async () => {
          for (const seat of ['bottom-1', 'right-1', 'top-1', 'left-1']) {
            await expect(page.getByTestId(`seat-ai-menu-${seat}`)).toBeVisible();
            await expect(page.getByTestId(`seat-ai-careless-${seat}`)).toHaveText('Careless');
            await expect(page.getByTestId(`seat-ai-careful-${seat}`)).toHaveText('Careful');
            await expect(page.getByTestId(`seat-ai-none-${seat}`)).toBeVisible();
            await expect(page.getByTestId(`seat-join-${seat}`)).toHaveCount(0);
          }
        } },
        { spec: 'Each chooser is turned to its seat, as its rail is', check: async () => {
          await expect(page.getByTestId('seat-ai-menu-top-1').locator('..')).toHaveCSS('rotate', '180deg');
          await expect(page.getByTestId('seat-ai-menu-left-1').locator('..')).toHaveCSS('rotate', '90deg');
        } },
        { spec: 'Lifting the finger chose nothing: nobody is seated', check: async () => {
          expect((await gameState(page)).seats.filter((s) => s.uid)).toEqual([]);
        } },
        { spec: 'What a finger must hit is as wide as every other control', check: async () => {
          const target = Number(await page.getByTestId('screen-size').getAttribute('data-target'));
          const box = (await page.getByTestId('seat-ai-careful-bottom-1').boundingBox())!;
          expect(box.width).toBeGreaterThanOrEqual(target);
          expect(box.height).toBeGreaterThanOrEqual(target);
        } }
      ]
    });

    await page.getByTestId('seat-ai-none-bottom-1').click();
    await expect(page.getByTestId('seat-join-bottom-1')).toBeVisible();
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-ai-careful-top-1').click();
    await page.getByTestId('seat-ai-careless-left-1').click();
    await page.getByTestId('seat-ai-none-right-1').click();

    await steps.step('ai-players-seated', {
      description: 'The bottom seat chose neither and then tapped its join control: a person sits there. The top seat chose the careful AI, the left seat the careless one, and the right seat put its chooser down',
      verifications: [
        { spec: 'A short tap still seats a person: the bottom seat is taken, and not by an AI', check: async () => {
          await expect(page.getByTestId('seat-rail-bottom-1')).toHaveAttribute('data-taken', 'true');
          await expect(page.getByTestId('seat-rail-bottom-1')).toHaveAttribute('data-ai', '');
        } },
        { spec: 'The top seat is held by the careful AI and the left seat by the careless one', check: async () => {
          expect(await ais(page)).toEqual([['bottom-1', null], ['right-1', null], ['top-1', 'careful'], ['left-1', 'careless']]);
          await expect(page.getByTestId('seat-rail-top-1')).toHaveAttribute('data-ai', 'careful');
          await expect(page.getByTestId('seat-name-top-1')).toHaveText('Careful');
          await expect(page.getByTestId('seat-name-left-1')).toHaveText('Careless');
          await expect(page.getByTestId('seat-name-left-1')).toHaveAttribute('aria-label', 'Seat left-1 played by the careless AI player');
        } },
        { spec: 'Each AI has what a player has: a headquarters, a general and a purse of 10', check: async () => {
          const state = await gameState(page);
          expect(state.hqs.map((h) => h.seat)).toEqual(['bottom-1', 'top-1', 'left-1']);
          expect(state.generals.map((g) => g.seat)).toEqual(['bottom-1', 'top-1', 'left-1']);
          expect(state.purses).toEqual({ 'bottom-1': 10, 'top-1': 10, 'left-1': 10 });
        } },
        { spec: 'The right seat is empty and has its join control back', check: async () => {
          await expect(page.getByTestId('seat-join-right-1')).toBeVisible();
          await expect(page.getByTestId('seat-ai-menu-right-1')).toHaveCount(0);
        } },
        { spec: 'The battle can be started from an AI\'s rail as from the person\'s', check: async () => {
          for (const seat of ['bottom-1', 'top-1', 'left-1']) await expect(page.getByTestId(`seat-start-${seat}`)).toBeVisible();
        } }
      ]
    });

    await page.getByTestId('seat-start-bottom-1').click();
    await expect.poll(() => commands(page)).toEqual(['general/ordered top-1 0']);
    await advance(page, 130);

    await steps.step('ai-players-at-work', {
      description: 'The person started the battle and has done nothing since; 130 ticks on, the careful AI\'s general stands at its post with two sentries and the careless AI has two sentries at its door',
      verifications: [
        { spec: 'The careful AI sent its general out at tick 0, to a post 230 units in front of its headquarters, and he is there', check: async () => {
          const state = await gameState(page);
          const hq = state.hqs.find((h) => h.seat === 'top-1')!;
          const general = state.generals.find((g) => g.seat === 'top-1')!;
          expect([general.x, general.y]).toEqual([1173, 256]);
          expect(Math.round(Math.hypot(general.x - hq.x, general.y - hq.y))).toBe(230);
        } },
        { spec: 'It recruited two sentries there, at ticks 70 and 80; the careless AI recruited two beside its headquarters, at ticks 10 and 20, and its general has not moved', check: async () => {
          expect(await commands(page)).toEqual(['general/ordered top-1 0', 'defender/recruited left-1 10', 'defender/recruited left-1 20', 'defender/recruited top-1 70', 'defender/recruited top-1 80']);
          const state = await gameState(page);
          expect(state.defenders.map((d) => [d.seat, d.kind, d.px, d.py])).toEqual([['left-1', 'sentry', 240, 450], ['left-1', 'sentry', 240, 450], ['top-1', 'sentry', 1173, 256], ['top-1', 'sentry', 1173, 256]]);
          expect(state.generals.find((g) => g.seat === 'left-1')).toMatchObject({ x: 240, y: 450 });
          expect(state.purses).toEqual({ 'bottom-1': 10, 'top-1': 0, 'left-1': 0 });
        } },
        { spec: 'One step of 130 ticks passed thirteen of the ticks they think on, and each thought was had once: no command is recorded twice and none was refused', check: async () => {
          const given = await commands(page);
          expect(new Set(given).size).toBe(given.length);
          expect((await gameState(page)).diagnostics).toEqual([]);
        } },
        { spec: 'The AI rails show a robot, the name, purse, tally and wave, and the pause, but nothing to recruit or research with; the person\'s rail has its recruits', check: async () => {
          for (const seat of ['top-1', 'left-1']) {
            await expect(page.getByTestId(`seat-purse-${seat}`)).toHaveText('0');
            await expect(page.getByTestId(`seat-wave-${seat}`)).toBeVisible();
            await expect(page.getByTestId(`seat-pause-${seat}`)).toBeVisible();
            await expect(page.getByTestId(`seat-rail-${seat}`).locator('.recruit')).toHaveCount(0);
          }
          await expect(page.getByTestId('seat-recruit-sentry-bottom-1')).toBeVisible();
        } }
      ]
    });

    // A finger on an AI's general is no order.
    await page.getByTestId('general-top-1').click({ force: true });
    await tapField(page, 800, 200);
    await page.reload();
    await expect(table).toHaveAttribute('data-tick', '130');
    const recorded = (await events(page)).length;
    const before = await gameState(page);

    await steps.step('reloaded-mid-battle', {
      description: 'A finger tapped the careful AI\'s general and then the field, and the table was reloaded. The battle is where it was',
      verifications: [
        { spec: 'The AI\'s general took no order from the finger', check: async () => {
          expect(before.generals.find((g) => g.seat === 'top-1')).toMatchObject({ x: 1173, y: 256, tx: 1173, ty: 256 });
        } },
        { spec: 'Reloading recorded nothing and thought nothing again: the same five commands, the same defenders', check: async () => {
          expect(await commands(page)).toHaveLength(5);
          expect((await events(page)).length).toBe(recorded);
          expect(before.defenders).toHaveLength(4);
          expect(before.diagnostics).toEqual([]);
        } },
        { spec: 'The seats are still held by the same AI players', check: async () => {
          expect(await ais(page)).toEqual([['bottom-1', null], ['right-1', null], ['top-1', 'careful'], ['left-1', 'careless']]);
          await expect(page.getByTestId('seat-name-top-1')).toHaveText('Careful');
        } }
      ]
    });

    // Paused from an AI's rail, nothing is decided however far the clock is asked to run.
    await page.getByTestId('seat-pause-top-1').click();
    await expect(page.getByTestId('paused')).toBeVisible();
    await page.evaluate(() => window.__TABLETOP__!.advance(200));
    await expect.poll(async () => (await events(page)).at(-1)!.type).toBe('time/advanced');

    await steps.step('paused-from-an-ai-rail', {
      description: 'The pause on the careful AI\'s rail was tapped, and the clock asked to run 200 ticks. Nothing moved and nobody decided anything',
      verifications: [
        { spec: 'The battle is paused at tick 130', check: async () => {
          expect(await gameState(page)).toMatchObject({ paused: true, tick: 130 });
        } },
        { spec: 'No command was given while it was paused', check: async () => {
          expect(await commands(page)).toHaveLength(5);
          expect((await gameState(page)).diagnostics).toEqual([]);
        } },
        { spec: 'The AI rails offer to carry on or give up, as the person\'s does', check: async () => {
          for (const seat of ['bottom-1', 'top-1', 'left-1']) {
            await expect(page.getByTestId(`seat-resume-${seat}`)).toBeVisible();
            await expect(page.getByTestId(`seat-abandon-${seat}`)).toBeVisible();
          }
        } }
      ]
    });

    // The canned address: a fresh table, the careful AI at every seat, the battle started. One wave, to see it through.
    await page.goto('/table/?ai=careful&seats=4&gameId=ABCDE&seed=1234&waves=1&courage=off&arrows=counted&archers=feared&wander=aimless&packs=loose&programme=tiers&payout=full&prices=waves&clock=manual');
    await expect(table).toHaveAttribute('data-phase', 'playing');
    await expect.poll(() => commands(page)).toHaveLength(4);

    await steps.step('canned-careful-battle', {
      description: 'The table was opened at `/table/?ai=careful&seed=1234&waves=1`. It is a fresh table with the careful AI at all four seats, and the battle has begun',
      verifications: [
        { spec: 'Every seat is held by the careful AI', check: async () => {
          expect(await ais(page)).toEqual([['bottom-1', 'careful'], ['right-1', 'careful'], ['top-1', 'careful'], ['left-1', 'careful']]);
          for (const seat of ['bottom-1', 'right-1', 'top-1', 'left-1']) await expect(page.getByTestId(`seat-name-${seat}`)).toHaveText('Careful');
        } },
        { spec: 'The battle is running at tick 0, a battle of one wave on seed 1234, and every general has been sent to its post', check: async () => {
          expect(await gameState(page)).toMatchObject({ phase: 'playing', tick: 0, seed: 1234, waves: 1 });
          expect(await commands(page)).toEqual(['general/ordered bottom-1 0', 'general/ordered right-1 0', 'general/ordered top-1 0', 'general/ordered left-1 0']);
        } },
        { spec: 'The one-shot parts of the address are gone, so a reload resumes this battle and does not begin another', check: async () => {
          expect(new URL(page.url()).search).toBe('?clock=manual');
        } },
        { spec: 'No seat has anything to recruit or research with; every seat can pause', check: async () => {
          await expect(page.locator('.recruit')).toHaveCount(0);
          await expect(page.getByTestId(/^seat-pause-/)).toHaveCount(4);
        } }
      ]
    });

    await advance(page, 400);

    await steps.step('canned-careful-battle-at-400', {
      description: 'At tick 400, with nobody touching the table, each AI has its general out at its post with the sentries its purse has paid for (in the game as it is played, the second of a kind costs more than the first)',
      verifications: [
        { spec: 'Every general stands 230 units in front of its headquarters', check: async () => {
          const state = await gameState(page);
          for (const general of state.generals) {
            const hq = state.hqs.find((h) => h.seat === general.seat)!;
            expect(Math.round(Math.hypot(general.x - hq.x, general.y - hq.y))).toBe(230);
          }
        } },
        { spec: 'Every seat has recruited, and no command was refused or given twice', check: async () => {
          const state = await gameState(page);
          for (const seat of ['bottom-1', 'right-1', 'top-1', 'left-1']) expect(state.defenders.filter((d) => d.seat === seat).length).toBeGreaterThanOrEqual(1);
          const given = await commands(page);
          expect(new Set(given).size).toBe(given.length);
          expect(state.diagnostics).toEqual([]);
        } }
      ]
    });

    await page.reload();
    await expect(table).toHaveAttribute('data-tick', '400');
    await advanceUntilWon(page, 900);

    await steps.step('canned-careful-battle-won', {
      description: 'The table was reloaded at tick 400 and the clock run on. The four careful AIs hunted the wave down: the battle is won at tick 1250',
      verifications: [
        { spec: 'The battle is won at tick 1250 with all 25 zombies of the wave defeated and every headquarters whole', check: async () => {
          const state = await gameState(page);
          expect(state).toMatchObject({ phase: 'won', tick: 1250, defeated: 25, zombies: [] });
          expect(state.hqs.map((h) => h.health)).toEqual([20, 20, 20, 20]);
          await expect(page.getByTestId('victory')).toBeVisible();
        } },
        { spec: 'It is the battle the AIs play without a reload: no command refused, none given twice', check: async () => {
          const state = await gameState(page);
          const given = await commands(page);
          expect(new Set(given).size).toBe(given.length);
          expect(state.diagnostics).toEqual([]);
        } },
        { spec: 'Every seat offers a new game', check: async () => {
          await expect(page.getByTestId(/^seat-again-/)).toHaveCount(4);
        } }
      ]
    });

    // Both AI players at one table, seat by seat, in the full battle.
    await page.goto('/table/?ai=careful,careless,careful,careless&seats=4&gameId=ABCDE&seed=1234&courage=off&arrows=counted&archers=feared&wander=aimless&packs=loose&programme=tiers&payout=full&prices=waves&clock=manual');
    await expect(table).toHaveAttribute('data-phase', 'playing');
    await advance(page, 600);

    await steps.step('canned-both-ai-players', {
      description: 'The table was opened at `/table/?ai=careful,careless,careful,careless&seed=1234`: the seats in order (bottom, right, top, left) are careful, careless, careful, careless. At tick 600 the careful generals are out at their posts and the careless ones at home',
      verifications: [
        { spec: 'The seats are held by the two AI players in turn', check: async () => {
          expect(await ais(page)).toEqual([['bottom-1', 'careful'], ['right-1', 'careless'], ['top-1', 'careful'], ['left-1', 'careless']]);
          await expect(page.getByTestId('seat-name-bottom-1')).toHaveText('Careful');
          await expect(page.getByTestId('seat-name-right-1')).toHaveText('Careless');
        } },
        { spec: 'It is the full battle of seven waves', check: async () => {
          expect(await gameState(page)).toMatchObject({ phase: 'playing', tick: 600, waves: 7, seed: 1234 });
        } },
        { spec: 'Only the careful AIs have ordered their generals; every seat has recruited', check: async () => {
          const given = await commands(page);
          expect(given.filter((c) => c.startsWith('general/ordered')).map((c) => c.split(' ')[1]).filter((seat, i, all) => all.indexOf(seat) === i).sort()).toEqual(['bottom-1', 'top-1']);
          for (const seat of ['bottom-1', 'right-1', 'top-1', 'left-1']) expect(given.some((c) => c.startsWith(`defender/recruited ${seat} `))).toBe(true);
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    await advanceUntilLost(page, 2000);

    await steps.step('canned-both-battle-lost', {
      description: 'The clock was run on. In the fourth wave the careless AI at the right seat loses its headquarters, and with it the battle, at tick 2172',
      verifications: [
        { spec: 'The battle is lost at tick 2172, in wave 4 of 7', check: async () => {
          expect(await gameState(page)).toMatchObject({ phase: 'lost', tick: 2172, wave: 4, waves: 7 });
          await expect(page.getByTestId('defeat')).toBeVisible();
        } },
        { spec: 'It is a careless seat\'s headquarters that fell: the right one. The careful seats\' stand', check: async () => {
          const state = await gameState(page);
          expect(state.hqs.filter((h) => h.health <= 0).map((h) => h.seat)).toEqual(['right-1']);
          expect(state.hqs.filter((h) => h.seat === 'bottom-1' || h.seat === 'top-1').every((h) => h.health > 0)).toBe(true);
        } },
        { spec: 'No command was refused in the whole battle', check: async () => {
          expect((await gameState(page)).diagnostics).toEqual([]);
        } }
      ]
    });

    steps.generateDocs();
  });
});
