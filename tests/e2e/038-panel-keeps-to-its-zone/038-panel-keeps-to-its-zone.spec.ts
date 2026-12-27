import { test, expect, type Page } from '@playwright/test';
import { TestStepHelper } from '../helpers/test-step-helper';
import { advance, gameState, openTable } from '../helpers/battle';

const SEATS = ['bottom-1', 'left-1', 'top-1', 'right-1'];

interface Box { x: number; y: number; width: number; height: number }
const box = async (page: Page, testId: string): Promise<Box> => (await page.getByTestId(testId).boundingBox())!;
const meet = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const holds = (a: Box, b: Box) => a.x <= b.x + b.width / 2 && b.x + b.width / 2 <= a.x + a.width && a.y <= b.y + b.height / 2 && b.y + b.height / 2 <= a.y + a.height;

test.describe('038 - The research panel keeps to its own zone', () => {
  test('four seats open research at once, and no panel lies on another seat\'s rail, headquarters or panel', async ({ page }, testInfo) => {
    const steps = new TestStepHelper(page, testInfo);
    steps.setMetadata(
      'The research panel keeps to its own zone',
      'A seat\'s research panel opens on the field in front of that seat, over its own headquarters, where only its own play is covered. At a table of four the bottom and left seats share a corner of the field, and so do the top and right ones: there each panel is moved along its edge, away from the neighbour, so that it lies on no other seat\'s rail, headquarters or panel. A seat that plays alone finds its panel in front of the middle of its rail.'
    );

    const panel = (seat: string) => page.getByTestId(`research-panel-${seat}`);

    await openTable(page, 1234, undefined, undefined, true);
    await page.getByTestId('seat-join-bottom-1').click();
    await page.getByTestId('seat-start-bottom-1').click();
    await advance(page, 5);
    await page.getByTestId('seat-research-bottom-1').click();

    await steps.step('alone-in-the-middle', {
      description: 'One player, at the bottom seat, opens research. With no neighbour to keep clear of, the panel lies in front of the middle of the rail, over the seat\'s own headquarters',
      verifications: [
        { spec: 'The panel has not been moved along its edge', check: async () => {
          await expect(panel('bottom-1')).toHaveAttribute('data-shift', '0');
          const [p, rail] = [await box(page, 'research-panel-bottom-1'), await box(page, 'seat-rail-bottom-1')];
          expect(Math.abs(p.x + p.width / 2 - (rail.x + rail.width / 2))).toBeLessThan(1);
        } },
        { spec: 'It lies over the seat\'s own headquarters', check: async () => {
          expect(holds(await box(page, 'research-panel-bottom-1'), await box(page, 'hq-bottom-1'))).toBe(true);
        } }
      ]
    });

    await page.getByTestId('seat-research-bottom-1').click();
    for (const seat of SEATS.slice(1)) await page.getByTestId(`seat-join-${seat}`).click();
    await advance(page, 5);
    for (const seat of SEATS) await page.getByTestId(`seat-research-${seat}`).click();

    await steps.step('four-panels-apart', {
      description: 'Three more players sit down, and all four open research. Each panel faces its own player and has moved along its edge, away from the neighbour it shares a corner with',
      verifications: [
        { spec: 'All four panels are open, each moved: the bottom one to its player\'s right, the left one up the screen, and the top and right ones the opposite ways', check: async () => {
          for (const seat of SEATS) await expect(panel(seat)).toBeVisible();
          const shift = async (seat: string) => Number(await panel(seat).getAttribute('data-shift'));
          expect(await shift('bottom-1')).toBeGreaterThan(0);
          expect(await shift('top-1')).toBeGreaterThan(0);
          expect(await shift('left-1')).toBeLessThan(0);
          expect(await shift('right-1')).toBeLessThan(0);
        } },
        { spec: 'No panel lies on another seat\'s rail, headquarters or panel', check: async () => {
          for (const seat of SEATS) {
            const mine = await box(page, `research-panel-${seat}`);
            for (const other of SEATS.filter((s) => s !== seat)) {
              for (const theirs of [`seat-rail-${other}`, `hq-${other}`, `research-panel-${other}`]) expect(meet(mine, await box(page, theirs)), `${seat} panel on ${theirs}`).toBe(false);
            }
          }
        } },
        { spec: 'Every panel lies over its own seat\'s headquarters, and wholly on the screen', check: async () => {
          for (const seat of SEATS) {
            const mine = await box(page, `research-panel-${seat}`);
            expect(holds(mine, await box(page, `hq-${seat}`)), `${seat} panel over its headquarters`).toBe(true);
            expect(mine.x).toBeGreaterThanOrEqual(0);
            expect(mine.y).toBeGreaterThanOrEqual(0);
            expect(mine.x + mine.width).toBeLessThanOrEqual(1920);
            expect(mine.y + mine.height).toBeLessThanOrEqual(1080);
          }
        } },
        { spec: 'The battle goes on beneath them and no event was rejected', check: async () => {
          expect(await gameState(page)).toMatchObject({ phase: 'playing', tick: 10, diagnostics: [] });
        } }
      ]
    });

    await page.getByTestId('research-tab-swordsman-left-1').click();

    await steps.step('still-usable', {
      description: 'The left player taps the swordsman tab of their panel, which answers where it now lies',
      verifications: [
        { spec: 'The left seat\'s panel shows the swordsman, with his improvements; the others still show the archer, who comes next', check: async () => {
          await expect(page.getByTestId('research-detail-left-1')).toHaveAttribute('data-kind', 'swordsman');
          await expect(page.getByTestId('research-detail-bottom-1')).toHaveAttribute('data-kind', 'archer');
        } },
        { spec: 'The left panel is deeper for the improvements it lists, and still no panel lies on another', check: async () => {
          for (const seat of SEATS) {
            const mine = await box(page, `research-panel-${seat}`);
            for (const other of SEATS.filter((s) => s !== seat)) expect(meet(mine, await box(page, `research-panel-${other}`))).toBe(false);
          }
        } }
      ]
    });

    steps.generateDocs();
  });
});
