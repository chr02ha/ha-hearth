import { readFileSync, writeFileSync } from 'node:fs';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { clickEditEntry } from './edit-entry';

const FAKE_HASS = `http://127.0.0.1:${process.env.E2E_HASS_PORT ?? 8124}`;
const HEARTH_FILE = new URL('./fixture/data/hearth.yaml', import.meta.url);
const HEARTH_FIXTURE = readFileSync(HEARTH_FILE, 'utf8');

// the shared fixture plus a notifications widget and one rule on the front door
const WITH_ALERTS = HEARTH_FIXTURE.replace(
	'  - id: nav\n    type: nav\n',
	'  - id: nav\n    type: nav\n  - id: notifications\n    type: notifications\n'
).replace(
	'rooms:\n',
	`alerts:
  - id: door
    title: Front door open
    message: Close the front door.
    severity: warning
    for_seconds: 3
    conditions:
      - entity: binary_sensor.door
        state: "on"
rooms:
`
);

function fire(request: APIRequestContext, data: Record<string, unknown>) {
	return request.post(`${FAKE_HASS}/_test/fire_event`, { data });
}

test.beforeEach(async ({ page, request }) => {
	writeFileSync(HEARTH_FILE, WITH_ALERTS);
	await request.post(`${FAKE_HASS}/_test/reset`);
	await page.goto('/');
	await expect(page.getByRole('button', { name: /Desk lamp/ })).toBeVisible();
	// the widget counts the fake server's one persistent notification
	await expect(page.getByRole('button', { name: 'Notifications (1)' })).toBeVisible();
});

test.afterEach(() => writeFileSync(HEARTH_FILE, HEARTH_FIXTURE));

test('a rule pops up once its condition has held and closes when it clears', async ({
	page,
	request
}) => {
	await request.post(`${FAKE_HASS}/_test/state`, {
		data: { entity_id: 'binary_sensor.door', state: 'on' }
	});
	const alert = page.getByRole('alertdialog', { name: 'Front door open' });
	await page.waitForTimeout(1000);
	await expect(alert).toHaveCount(0);
	await expect(alert).toBeVisible({ timeout: 5000 });
	await expect(alert).toContainText('Close the front door.');
	await expect(page.getByRole('button', { name: 'Notifications (2)' })).toBeAttached();

	await request.post(`${FAKE_HASS}/_test/state`, {
		data: { entity_id: 'binary_sensor.door', state: 'off' }
	});
	await expect(alert).toHaveCount(0);
	await expect(page.getByRole('button', { name: 'Notifications (1)' })).toBeVisible();
});

test('a dismissed rule alert stays away while the condition holds', async ({ page, request }) => {
	await request.post(`${FAKE_HASS}/_test/state`, {
		data: { entity_id: 'binary_sensor.door', state: 'on' }
	});
	const alert = page.getByRole('alertdialog', { name: 'Front door open' });
	await expect(alert).toBeVisible({ timeout: 5000 });
	await alert.getByRole('button', { name: 'Dismiss' }).click();
	await expect(alert).toHaveCount(0);
	await request.post(`${FAKE_HASS}/_test/state`, {
		data: { entity_id: 'binary_sensor.door', state: 'on', attributes: { battery: 90 } }
	});
	await page.waitForTimeout(2500);
	await expect(alert).toHaveCount(0);
});

test('Home Assistant raises and clears an alert by tag', async ({ page, request }) => {
	await fire(request, {
		action: 'alert',
		tag: 'washer',
		title: 'Washer finished',
		message: 'Move the laundry to the dryer.',
		severity: 'info'
	});
	const alert = page.getByRole('alertdialog', { name: 'Washer finished' });
	await expect(alert).toBeVisible();
	await expect(alert).toContainText('Move the laundry to the dryer.');

	await fire(request, { action: 'dismiss_alert', tag: 'washer' });
	await expect(alert).toHaveCount(0);
});

test('an event for another device is ignored', async ({ page, request }) => {
	await fire(request, { action: 'alert', title: 'Somewhere else', device: 'garage' });
	await fire(request, { action: 'alert', title: 'Everywhere' });
	await expect(page.getByRole('alertdialog', { name: 'Everywhere' })).toBeVisible();
	await expect(page.getByRole('alertdialog', { name: 'Somewhere else' })).toHaveCount(0);
});

test('Home Assistant opens and closes an entity popup', async ({ page, request }) => {
	await fire(request, { action: 'open_popup', entity: 'light.desk' });
	const sheet = page.getByRole('dialog', { name: 'Desk lamp' });
	await expect(sheet).toBeVisible();
	await fire(request, { action: 'close_popup', entity: 'light.shelf' });
	await page.waitForTimeout(300);
	await expect(sheet).toBeVisible();
	await fire(request, { action: 'close_popup', entity: 'light.desk' });
	await expect(sheet).toHaveCount(0);
});

test('the notifications widget lists alerts and notifications', async ({ page, request }) => {
	await fire(request, { action: 'alert', tag: 'quiet', title: 'Quiet alert', popup: false });
	const summary = page.getByRole('button', { name: 'Notifications (2)' });
	await expect(summary).toContainText('Quiet alert');
	await expect(page.getByRole('alertdialog')).toHaveCount(0);

	await summary.click();
	const list = page.getByRole('dialog', { name: 'Notifications' });
	await expect(list).toContainText('Quiet alert');
	await expect(list).toContainText('Filter reminder');
	await list.locator('[data-alert="event:quiet"]').getByRole('button', { name: 'Dismiss' }).click();
	await expect(list).not.toContainText('Quiet alert');
	await expect(page.getByRole('button', { name: 'Notifications (1)' })).toBeAttached();
	await page.keyboard.press('Escape');
	await expect(list).toHaveCount(0);
});

test('an entity opened from an alert is usable above the other alerts', async ({
	page,
	request
}) => {
	await fire(request, { action: 'alert', tag: 'other', title: 'Other alert' });
	await fire(request, {
		action: 'alert',
		tag: 'lamp',
		title: 'Lamp left on',
		entity: 'light.desk'
	});
	const lamp = page.getByRole('alertdialog', { name: 'Lamp left on' });
	await lamp.getByRole('button', { name: 'Open' }).click();

	const sheet = page.getByRole('dialog', { name: 'Desk lamp' });
	await expect(sheet).toBeVisible();
	await expect(page.getByRole('alertdialog')).toHaveCount(0);
	// clickable, not under a backdrop: the header switch reaches the light
	await sheet.getByRole('switch').click();
	await expect
		.poll(async () =>
			((await (await request.get(`${FAKE_HASS}/_test/calls`)).json()) as { data: object }[]).some(
				(call) => JSON.stringify(call.data).includes('light.desk')
			)
		)
		.toBe(true);

	await page.keyboard.press('Escape');
	await expect(sheet).toHaveCount(0);
	await expect(page.getByRole('alertdialog', { name: 'Other alert' })).toBeVisible();
	await expect(lamp).toHaveCount(0);
});

test('a popup Home Assistant opens is usable while an alert card is up', async ({
	page,
	request
}) => {
	await fire(request, { action: 'alert', tag: 'other', title: 'Other alert' });
	const card = page.getByRole('alertdialog', { name: 'Other alert' });
	await expect(card).toBeVisible();

	await fire(request, { action: 'open_popup', entity: 'light.desk' });
	const sheet = page.getByRole('dialog', { name: 'Desk lamp' });
	await expect(sheet).toBeVisible();
	await expect(card).toHaveCount(0);
	await sheet.getByRole('switch').click();
	await expect
		.poll(async () =>
			((await (await request.get(`${FAKE_HASS}/_test/calls`)).json()) as { data: object }[]).some(
				(call) => JSON.stringify(call.data).includes('light.desk')
			)
		)
		.toBe(true);

	await page.keyboard.press('Escape');
	await expect(sheet).toHaveCount(0);
	await expect(card).toBeVisible();
});

test('a popup Home Assistant opens replaces the open notifications list', async ({
	page,
	request
}) => {
	await page.getByRole('button', { name: 'Notifications (1)' }).click();
	const list = page.getByRole('dialog', { name: 'Notifications' });
	await expect(list).toBeVisible();

	await fire(request, { action: 'open_popup', entity: 'light.desk' });
	const sheet = page.getByRole('dialog', { name: 'Desk lamp' });
	await expect(sheet).toBeVisible();
	await expect(list).toHaveCount(0);
	await sheet.getByRole('switch').click();
	await expect
		.poll(async () =>
			((await (await request.get(`${FAKE_HASS}/_test/calls`)).json()) as { data: object }[]).some(
				(call) => JSON.stringify(call.data).includes('light.desk')
			)
		)
		.toBe(true);
});

test('an alert without a tag is named by its multi-word title', async ({ page, request }) => {
	await fire(request, { action: 'alert', title: 'Garage door left open', severity: 'critical' });
	const alert = page.getByRole('alertdialog', { name: 'Garage door left open' });
	await expect(alert).toBeVisible();
	await fire(request, { action: 'dismiss_alert', tag: 'Garage door left open' });
	await expect(alert).toHaveCount(0);
});

async function openCameraPopup(
	page: Page,
	request: APIRequestContext,
	picture: { width: number; height: number },
	name = 'Front camera'
) {
	await page.route('**/camera-picture.svg*', (route) =>
		route.fulfill({
			contentType: 'image/svg+xml',
			body: `<svg xmlns="http://www.w3.org/2000/svg" width="${picture.width}" height="${picture.height}"><rect width="100%" height="100%" fill="teal"/></svg>`
		})
	);
	await request.post(`${FAKE_HASS}/_test/state`, {
		data: {
			entity_id: 'camera.front',
			attributes: { entity_picture: '/camera-picture.svg', brand: 'Acme', friendly_name: name }
		}
	});
	await fire(request, { action: 'open_popup', entity: 'camera.front' });
	const sheet = page.getByRole('dialog', { name });
	await expect(sheet).toBeVisible();
	const player = sheet.locator('.player');
	const shape = Math.round((picture.width / picture.height) * 100) / 100;
	await expect
		.poll(async () => {
			const box = await player.boundingBox();
			return box ? Math.round((box.width / box.height) * 100) / 100 : 0;
		})
		.toBe(shape);
	const measured = await sheet.evaluate((node) => {
		const box = node.getBoundingClientRect();
		const picture = node.querySelector('.player')!.getBoundingClientRect();
		return {
			box: { left: box.left, right: box.right, top: box.top, bottom: box.bottom },
			scrolls: node.scrollHeight > node.clientHeight,
			player: { width: picture.width, height: picture.height },
			viewport: { width: window.innerWidth, height: window.innerHeight }
		};
	});
	// the whole sheet is on screen with nothing to scroll to
	expect(measured.scrolls).toBe(false);
	expect(measured.box.left).toBeGreaterThanOrEqual(0);
	expect(measured.box.top).toBeGreaterThanOrEqual(0);
	expect(measured.box.right).toBeLessThanOrEqual(measured.viewport.width);
	expect(measured.box.bottom).toBeLessThanOrEqual(measured.viewport.height);
	await expect(sheet.getByRole('button', { name: 'Close' })).toBeInViewport();
	return { sheet, ...measured };
}

test('a camera popup takes the shape of the picture and shows all of it', async ({
	page,
	request
}) => {
	const { sheet } = await openCameraPopup(page, request, { width: 400, height: 300 });
	expect(
		await sheet.locator('.player img').evaluate((image) => getComputedStyle(image).objectFit)
	).toBe('contain');
});

test('a camera popup is as large as the screen allows', async ({ page, request }) => {
	const wide = await openCameraPopup(page, request, { width: 1920, height: 1080 });
	// the height limits a 16:9 picture here, and the sheet uses nearly all of it
	expect(wide.box.bottom - wide.box.top).toBeGreaterThan(wide.viewport.height - 60);
	expect(wide.player.width).toBeGreaterThan(800);
	expect(wide.box.right - wide.box.left).toBeLessThan(wide.player.width + 60);
});

test('a camera popup fits an upright picture by its height', async ({ page, request }) => {
	const upright = await openCameraPopup(page, request, { width: 300, height: 400 });
	expect(upright.box.bottom - upright.box.top).toBeGreaterThan(upright.viewport.height - 60);
	// the sheet never gets narrower than its usual width
	const width = upright.box.right - upright.box.left;
	expect(width).toBeGreaterThanOrEqual(440);
	expect(width).toBeLessThan(upright.player.width + 60);
});

test('a long camera name does not widen the sheet past the picture', async ({ page, request }) => {
	const name = 'Front door camera above the garage, facing the street and the driveway';
	const named = await openCameraPopup(page, request, { width: 300, height: 400 }, name);
	expect(named.box.right - named.box.left).toBeLessThan(named.player.width + 60);
});

test('a camera popup on a short narrow screen fits the picture to the height left', async ({
	page,
	request
}) => {
	await page.setViewportSize({ width: 880, height: 400 });
	const short = await openCameraPopup(page, request, { width: 1920, height: 1080 });
	expect(short.box.right - short.box.left).toBe(880);
	expect(short.player.width).toBeLessThan(800);
	expect(short.box.bottom - short.box.top).toBeGreaterThan(400 - 24 - 40);
});

test('a camera popup on a narrow screen stays a bottom sheet', async ({ page, request }) => {
	await page.setViewportSize({ width: 800, height: 600 });
	const narrow = await openCameraPopup(page, request, { width: 1920, height: 1080 });
	expect(narrow.box.right - narrow.box.left).toBe(800);
	expect(narrow.box.bottom).toBe(600);
});

test.describe('as a regular Home Assistant user', () => {
	test.beforeEach(async ({ request }) => {
		await request.post(`${FAKE_HASS}/_test/user`, { data: { is_admin: false } });
	});
	test.afterEach(async ({ request }) => {
		await request.post(`${FAKE_HASS}/_test/user`, { data: { is_admin: true } });
	});

	test('rule alerts still show and events from automations do not arrive', async ({
		page,
		request
	}) => {
		await page.goto('/');
		await expect(page.getByRole('button', { name: /Desk lamp/ })).toBeVisible();
		await fire(request, { action: 'alert', title: 'From an automation' });
		await request.post(`${FAKE_HASS}/_test/state`, {
			data: { entity_id: 'binary_sensor.door', state: 'on' }
		});
		await expect(page.getByRole('alertdialog', { name: 'Front door open' })).toBeVisible({
			timeout: 5000
		});
		await expect(page.getByRole('alertdialog', { name: 'From an automation' })).toHaveCount(0);
	});

	test('Settings says that automations cannot reach the screen', async ({ page }) => {
		await page.goto('/');
		await clickEditEntry(page);
		await page.getByRole('button', { name: 'Settings', exact: true }).click();
		const sheet = page.getByRole('dialog', { name: 'Settings' });
		await sheet
			.getByRole('navigation', { name: 'Settings sections' })
			.getByRole('button', { name: 'Alerts' })
			.click();
		await expect(sheet.getByText('Automations cannot reach this screen')).toBeVisible();
	});
});

test('Settings has no note about automations for an administrator', async ({ page }) => {
	await page.goto('/');
	await clickEditEntry(page);
	await page.getByRole('button', { name: 'Settings', exact: true }).click();
	const sheet = page.getByRole('dialog', { name: 'Settings' });
	await sheet
		.getByRole('navigation', { name: 'Settings sections' })
		.getByRole('button', { name: 'Alerts' })
		.click();
	await expect(sheet.getByText('Add alert')).toBeVisible();
	await expect(sheet.getByText('Automations cannot reach this screen')).toHaveCount(0);
});
