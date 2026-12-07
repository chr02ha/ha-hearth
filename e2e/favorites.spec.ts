import { readFileSync, writeFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { clickScreenEntry } from './edit-entry';

/* Where the star and the favorites page are offered follows `favorites`, and one screen can pick its own. */

const HEARTH_FILE = new URL('./fixture/data/hearth.yaml', import.meta.url);
const HEARTH_FIXTURE = readFileSync(HEARTH_FILE, 'utf8');

const withSettings = (settings: string) => HEARTH_FIXTURE.replace('rail:\n', `${settings}rail:\n`);

async function open(page: Page) {
	await page.goto('/');
	await expect(page.getByRole('button', { name: /Desk lamp/ })).toBeVisible();
}

async function openLampPopup(page: Page) {
	await page.getByRole('button', { name: /Desk lamp/ }).click({ delay: 700 });
	const sheet = page.getByRole('dialog', { name: 'Desk lamp' });
	await expect(sheet).toBeVisible();
	return sheet;
}

test.afterEach(() => writeFileSync(HEARTH_FILE, HEARTH_FIXTURE));

test('a wide screen has no star and no favorites page by default', async ({ page }) => {
	await page.addInitScript(() =>
		localStorage.setItem('hearthFavorites', JSON.stringify({ entities: ['light.shelf'] }))
	);
	await open(page);
	await expect(page.getByRole('button', { name: 'Favorites' })).toHaveCount(0);
	const sheet = await openLampPopup(page);
	await expect(sheet.getByRole('button', { name: 'Favorite', exact: true })).toHaveCount(0);
});

test('with favorites on every screen, the sidebar leads to the starred entities', async ({
	page
}) => {
	writeFileSync(HEARTH_FILE, withSettings('favorites: all\n'));
	await open(page);
	const entry = page.getByRole('button', { name: 'Favorites' });
	await expect(entry).toHaveCount(0);

	const sheet = await openLampPopup(page);
	await sheet.getByRole('button', { name: 'Favorite', exact: true }).click();
	await sheet.getByRole('button', { name: 'Close' }).click();

	await entry.click();
	await expect(entry).toHaveAttribute('aria-current', 'page');
	await expect(page.getByRole('button', { name: 'Edit favorites' })).toBeVisible();
	await expect(page.getByRole('button', { name: /Desk lamp/ })).toBeVisible();

	// this screen turns them off for itself
	await clickScreenEntry(page);
	await page.getByLabel('Favorites', { exact: true }).selectOption('none');
	await expect(entry).toHaveCount(0);
});

test('with favorites off, a phone-width screen offers neither', async ({ page }) => {
	writeFileSync(HEARTH_FILE, withSettings('favorites: none\n'));
	await page.setViewportSize({ width: 600, height: 800 });
	await page.addInitScript(() =>
		localStorage.setItem('hearthFavorites', JSON.stringify({ entities: ['light.shelf'] }))
	);
	await open(page);
	await expect(page.getByRole('button', { name: 'Favorites' })).toHaveCount(0);
	const sheet = await openLampPopup(page);
	await expect(sheet.getByRole('button', { name: 'Favorite', exact: true })).toHaveCount(0);
});
