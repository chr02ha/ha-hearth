import { readFileSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

/*
 * Cards with fixed-size controls in a page column near its narrowest: a small
 * tablet with the sidebar in place leaves two columns of about 280px, and a
 * card there must keep its controls inside its own box.
 */

const HEARTH_FILE = new URL('./fixture/data/hearth.yaml', import.meta.url);
const HEARTH_FIXTURE = readFileSync(HEARTH_FILE, 'utf8');

const NARROW_COLUMNS = `version: 5
revision: 1
rail:
  - id: clock
    type: clock
  - id: nav
    type: nav
rooms:
  - id: home
    name: Home
    icon: home
    cards:
      - - id: vacuum
          type: vacuum
          entity: vacuum.robot
          quick_action: true
        - id: reading
          type: temperature
          label: Living room
          entity: sensor.temperature
          unit: °C
          climate_entity: climate.living
      - - id: climate
          type: climate
          entity: climate.living
`;

/** How far any descendant reaches past the right edge of the card, in px. */
async function overflow(page: Page, id: string): Promise<number> {
	return page.locator(`[data-id="${id}"]`).evaluate((wrapper) => {
		const card = wrapper.firstElementChild ?? wrapper;
		const edge = card.getBoundingClientRect().right;
		let past = 0;
		for (const node of card.querySelectorAll('*')) {
			const box = node.getBoundingClientRect();
			if (box.width) past = Math.max(past, box.right - edge);
		}
		return Math.round(past);
	});
}

test.afterEach(() => writeFileSync(HEARTH_FILE, HEARTH_FIXTURE));

for (const width of [1005, 975]) {
	test(`cards keep their controls inside a narrow column at ${width}px`, async ({ page }) => {
		writeFileSync(HEARTH_FILE, NARROW_COLUMNS);
		await page.setViewportSize({ width, height: 600 });
		await page.goto('/');
		await expect(page.getByRole('button', { name: 'Start', exact: true })).toBeVisible();

		for (const id of ['climate', 'reading', 'vacuum']) {
			expect.soft(await overflow(page, id), id).toBeLessThanOrEqual(0);
		}
	});
}
