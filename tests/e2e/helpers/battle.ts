import { expect, type Page } from '@playwright/test';

/** Opens a fresh table with a pinned room code and seed and the manual clock, so the battle only moves when the scenario says so. `waves` asks for a shorter battle, `from` for one that begins with a later wave. `purse` is the coins every seat starts with, when not the usual 10. Prices are flat unless `dearer` is asked for: `true` for prices that rise with every recruit for the whole battle, `'waves'` for prices that fall back when the next wave begins. Unless `research` is asked for, every kind is known from the start; unless `hunger` is, zombies only wander and never march on a headquarters; unless `bold` is, they take no courage from a pack and run from every fighter they notice; unless `pits` is, ditches only slow zombies and catch none; unless `endless` is, archers have counted arrows (a quiver of 20, one every 15 ticks); unless `prey` is, zombies run from an archer as from any fighter and do not go for him; unless `turning` is, a wanderer takes a fresh heading every leg and does not turn from the one it had; unless `together` is, a pack is loose: each of its zombies goes for the fighter it notices itself, and the pack does not go for one together; unless `levels` is, the battle is the seven waves by tiers, each bringing a new kind, and not the levels. A table of any size is paid every bounty whole (`payout=full`). The table is one of four seats that stays at four (`seats=4`). */
export async function openTable(page: Page, seed = 1234, waves?: number, from?: number, research = false, hunger = false, purse?: number, dearer: boolean | 'waves' = false, bold = false, pits = false, endless = false, prey = false, turning = false, together = false, levels = false) {
  await page.goto(`/table/?new=1&seats=4&payout=full&gameId=ABCDE&seed=${seed}&clock=manual${waves ? `&waves=${waves}` : ''}${from ? `&from=${from}` : ''}${research ? '' : '&research=off'}${hunger ? '' : '&hunger=off'}${purse === undefined ? '' : `&purse=${purse}`}${dearer === 'waves' ? '&prices=waves' : dearer ? '' : '&prices=flat'}${bold ? '' : '&courage=off'}${pits ? '' : '&pits=off'}${endless ? '' : '&arrows=counted'}${prey ? '' : '&archers=feared'}${turning ? '' : '&wander=aimless'}${together ? '' : '&packs=loose'}${levels ? '' : '&programme=tiers'}`);
}

export const gameState = (page: Page) => page.evaluate(() => window.__TABLETOP__!.getState());

/** Lets `ticks` ticks of the battle pass (a tick is a tenth of a second) and waits for the table to show it. */
export async function advance(page: Page, ticks: number) {
  const target = (await gameState(page)).tick + ticks;
  await page.evaluate((n) => window.__TABLETOP__!.advance(n), ticks);
  await expect(page.getByTestId('table')).toHaveAttribute('data-tick', String(target));
}

/** Lets up to `ticks` ticks pass and waits for the battle to be lost on the way. */
export async function advanceUntilLost(page: Page, ticks: number) {
  await page.evaluate((n) => window.__TABLETOP__!.advance(n), ticks);
  await expect(page.getByTestId('table')).toHaveAttribute('data-phase', 'lost');
}

/** Lets up to `ticks` ticks pass and waits for the battle to be won on the way. */
export async function advanceUntilWon(page: Page, ticks: number) {
  await page.evaluate((n) => window.__TABLETOP__!.advance(n), ticks);
  await expect(page.getByTestId('table')).toHaveAttribute('data-phase', 'won');
}

/** Taps the field at a point given in world units (the field is 1600 by 900). */
export async function tapField(page: Page, x: number, y: number) {
  const box = (await page.getByTestId('board').boundingBox())!;
  await page.mouse.click(box.x + (x / 1600) * box.width, box.y + (y / 900) * box.height);
}

/** Chooses a seat's general and sends it to a point in world units, then lets `ticks` ticks pass. */
export async function sendGeneral(page: Page, seat: string, x: number, y: number, ticks: number) {
  await page.getByTestId(`general-${seat}`).click();
  await tapField(page, x, y);
  await advance(page, ticks);
}

/**
 * Chooses a seat's general and orders him to a point in world units (the field is 1600 by 900), exactly.
 * A tap lands on a whole pixel, and a pixel is less than a world unit, so the tap goes to the pixel nearest
 * the point and the table rounds it back to the point. For stories in which every tick follows from where the general stands.
 */
export async function orderGeneral(page: Page, seat: string, x: number, y: number) {
  await page.getByTestId(`general-${seat}`).click();
  const box = (await page.getByTestId('board').boundingBox())!;
  await page.mouse.click(Math.round(box.x + (x / 1600) * box.width), Math.round(box.y + (y / 900) * box.height));
  await expect.poll(async () => {
    const general = (await gameState(page)).generals.find((g) => g.seat === seat)!;
    return [general.tx, general.ty];
  }).toEqual([x, y]);
}

/**
 * Holds a finger on a seat's join control until the table offers the AI players there, then lifts it.
 * The hold is as long as the table asks for: the wait is for the chooser, not for a length of time.
 */
export async function holdJoin(page: Page, seat: string) {
  const box = (await page.getByTestId(`seat-join-${seat}`).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(page.getByTestId(`seat-ai-menu-${seat}`)).toBeVisible();
  await page.mouse.up();
}
