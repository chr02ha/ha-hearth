import { readFileSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { clickEditEntry, clickScreenEntry } from './edit-entry';

/* The sidebar column follows `rail_width`, and one screen can keep a width of its own. */

const HEARTH_FILE = new URL('./fixture/data/hearth.yaml', import.meta.url);
const HEARTH_FIXTURE = readFileSync(HEARTH_FILE, 'utf8');

const withSettings = (settings: string) => HEARTH_FIXTURE.replace('rail:\n', `${settings}rail:\n`);

async function open(page: Page) {
	await page.goto('/');
	await expect(page.getByRole('button', { name: /Desk lamp/ })).toBeVisible();
}

/** Laid-out widths of the sidebar columns; the scroll box bleeds 32px past each side. */
async function railWidths(page: Page) {
	return page
		.locator('.rail-scroll')
		.evaluateAll((rails) => rails.map((rail) => (rail as HTMLElement).offsetWidth - 64));
}

async function seedScreen(page: Page, overrides: Record<string, number>) {
	await page.addInitScript((stored) => {
		if (!sessionStorage.getItem('seeded')) {
			localStorage.setItem('hearthScreen', stored);
			sessionStorage.setItem('seeded', '1');
		}
	}, JSON.stringify(overrides));
}

test.afterEach(() => writeFileSync(HEARTH_FILE, HEARTH_FIXTURE));

test('the sidebar is 300px wide until the dashboard names a width', async ({ page }) => {
	await open(page);
	expect(await railWidths(page)).toEqual([300]);

	writeFileSync(HEARTH_FILE, withSettings('rail_width: 240\n'));
	await open(page);
	expect(await railWidths(page)).toEqual([240]);
	const main = (await page.locator('.main').boundingBox())!;
	expect(main.x).toBeLessThan(330);
});

test('two sidebars share the width', async ({ page }) => {
	// an empty second sidebar gives its column back to the page
	writeFileSync(
		HEARTH_FILE,
		withSettings('rail_position: both\nrail_width: 260\n').replace(
			'    type: nav\n',
			'    type: nav\n    side: right\n'
		)
	);
	await open(page);
	expect(await railWidths(page)).toEqual([260, 260]);
});

test('the interface scale multiplies the width', async ({ page }) => {
	writeFileSync(HEARTH_FILE, withSettings('rail_width: 240\nscale: 125\n'));
	await open(page);
	expect(await railWidths(page)).toEqual([240]);
	const onScreen = await page
		.locator('.rail-scroll')
		.evaluate((rail) => rail.getBoundingClientRect().width);
	expect(Math.round(onScreen)).toBe((240 + 64) * 1.25);
});

test('the stepper in Settings narrows the sidebar', async ({ page }) => {
	await open(page);
	await clickEditEntry(page);
	await page.getByRole('button', { name: 'Settings', exact: true }).click();
	const sheet = page.getByRole('dialog', { name: 'Settings' });
	const width = sheet.getByRole('spinbutton', { name: 'Sidebar width' });
	await expect(width).toHaveValue('300');
	await sheet.getByRole('button', { name: 'Decrease sidebar width' }).click();
	await expect(width).toHaveValue('290');
	expect(await railWidths(page)).toEqual([290]);

	await width.fill('120');
	await width.blur();
	await expect(width).toHaveValue('240');
	expect(await railWidths(page)).toEqual([240]);
});

test('a screen keeps its own width until it is reset to the dashboard', async ({ page }) => {
	writeFileSync(HEARTH_FILE, withSettings('rail_width: 260\n'));
	await seedScreen(page, { rail_width: 360 });
	await open(page);
	expect(await railWidths(page)).toEqual([360]);

	await clickScreenEntry(page);
	const sheet = page.getByRole('dialog', { name: 'This screen' });
	await expect(sheet.getByLabel('Sidebar width')).toHaveValue('360');
	await sheet.getByRole('button', { name: 'Reset to dashboard (260 px)' }).click();
	await expect(sheet.getByLabel('Sidebar width')).toHaveValue('260');
	expect(await railWidths(page)).toEqual([260]);
	expect(await page.evaluate(() => localStorage.getItem('hearthScreen'))).toBeNull();
});

test.describe('folded', () => {
	test.use({ viewport: { width: 800, height: 900 } });

	test('the width does nothing once the sidebar folds under the page', async ({ page }) => {
		writeFileSync(HEARTH_FILE, withSettings('rail_width: 400\n'));
		await open(page);
		const overflow = await page.evaluate(
			() => document.documentElement.scrollWidth - window.innerWidth
		);
		expect(overflow).toBeLessThanOrEqual(0);
		await expect(page.locator('.rail-scroll')).toHaveCount(0);
	});
});

test('the clock with seconds stays inside the narrowest sidebar', async ({ page }) => {
	writeFileSync(
		HEARTH_FILE,
		withSettings('rail_width: 240\n').replace(
			'    type: clock\n',
			'    type: clock\n    show_seconds: true\n    hour_format: "24"\n'
		)
	);
	await open(page);
	const clock = (await page.locator('.rail-scroll [data-id="clock"] .clock').boundingBox())!;
	const digits = (await page
		.locator('.rail-scroll [data-id="clock"] .clock span')
		.first()
		.boundingBox())!;
	expect(digits.x + digits.width).toBeLessThanOrEqual(clock.x + 240 + 1);
});
