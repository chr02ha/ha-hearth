import { fireEvent, render, screen } from '@testing-library/svelte';
import { tick } from 'svelte';
import { get } from 'svelte/store';
import { afterEach, describe, expect, it } from 'vitest';
import { setScreenOverride } from '$lib/core/app/screen';
import { states } from '$lib/core/ha/entities';
import { hassEntity } from '$lib/core/ha/testing';
import { english as en } from '$lib/core/i18n/testing';
import ControlPopup from './ControlPopup.svelte';
import { popup } from './store';
import { favorites } from './favorites';

async function openFan() {
	states.set({ 'fan.ceiling': hassEntity('fan.ceiling', 'off', { friendly_name: 'Ceiling' }) });
	const opener = document.createElement('button');
	document.body.append(opener);
	opener.focus();
	const view = render(ControlPopup);
	popup.set({ kind: 'fan', entity: 'fan.ceiling', name: 'Ceiling' });
	await tick();
	return { ...view, opener, overlay: view.container.querySelector('.overlay') as HTMLElement };
}

describe('ControlPopup', () => {
	afterEach(() => {
		popup.set(null);
		document.body.innerHTML = '';
	});

	it('grows with the picture for a camera only', async () => {
		states.set({
			'camera.door': hassEntity('camera.door', 'idle', { friendly_name: 'Door' }),
			'switch.pump': hassEntity('switch.pump', 'off', { friendly_name: 'Pump' })
		});
		render(ControlPopup);
		const wide = async (next: NonNullable<Parameters<typeof popup.set>[0]>) => {
			popup.set(next);
			await tick();
			return screen.getByRole('dialog').classList.contains('wide');
		};
		expect(await wide({ kind: 'detail', entity: 'camera.door', name: 'Door' })).toBe(true);
		// a read-only sheet shows no picture
		expect(
			await wide({ kind: 'detail', entity: 'camera.door', name: 'Door', readonly: true })
		).toBe(false);
		expect(await wide({ kind: 'detail', entity: 'switch.pump', name: 'Pump' })).toBe(false);
	});

	it('is a named modal dialog that takes focus and hands it back on close', async () => {
		const { opener } = await openFan();
		const dialog = screen.getByRole('dialog', { name: 'Ceiling' });
		expect(dialog.getAttribute('aria-modal')).toBe('true');
		const close = screen.getByRole('button', { name: en.hearth_close });
		expect(document.activeElement).toBe(close);

		await fireEvent.click(close);
		expect(get(popup)).toBeNull();
		expect(document.activeElement).toBe(opener);
	});

	it('keeps Tab inside the popup', async () => {
		await openFan();
		const dialog = screen.getByRole('dialog');
		screen.getByRole('button', { name: en.hearth_close }).focus();
		window.dispatchEvent(
			new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, cancelable: true })
		);
		expect(dialog.contains(document.activeElement)).toBe(true);
	});

	it('closes on a backdrop tap but not on a drag that started inside the panel', async () => {
		const { overlay } = await openFan();
		const dialog = screen.getByRole('dialog');

		await fireEvent.pointerDown(dialog);
		await fireEvent.click(overlay);
		expect(get(popup)).not.toBeNull();

		await fireEvent.pointerDown(overlay);
		await fireEvent.click(overlay);
		expect(get(popup)).toBeNull();
	});

	it('closes on Escape', async () => {
		await openFan();
		window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
		expect(get(popup)).toBeNull();
	});

	it('gives the light popup a switch', async () => {
		states.set({ 'light.desk': hassEntity('light.desk', 'on', { friendly_name: 'Desk' }) });
		render(ControlPopup);
		popup.set({ kind: 'light', entity: 'light.desk', name: 'Desk' });
		await tick();
		const toggle = screen.getByRole('switch', { name: en.hearth_toggle_light });
		expect(toggle.getAttribute('aria-checked')).toBe('true');
	});

	it('captions every sheet with the translated domain name, never a guess or a raw id', async () => {
		states.set({
			'fan.desk': hassEntity('fan.desk', 'off', { friendly_name: 'Desk fan' }),
			'binary_sensor.door': hassEntity('binary_sensor.door', 'off', { friendly_name: 'Door' })
		});
		const { container } = render(ControlPopup);
		popup.set({ kind: 'fan', entity: 'fan.desk', name: 'Desk fan' });
		await tick();
		expect(container.querySelector('.sub')?.textContent).toBe(en.hearth_domain_fan);
		popup.set({ kind: 'detail', entity: 'binary_sensor.door', name: 'Door' });
		await tick();
		expect(container.querySelector('.sub')?.textContent).toBe(en.hearth_domain_binary_sensor);
	});

	it('shows the icon configured on the tile that opened it', async () => {
		states.set({ 'switch.pump': hassEntity('switch.pump', 'on') });
		const { container } = render(ControlPopup);
		popup.set({ kind: 'detail', entity: 'switch.pump', name: 'Pump', icon: 'water_pump' });
		await tick();
		expect(container.querySelector('.icon-tile')?.textContent).toContain('water_pump');
	});

	it('gives the fan popup a header switch', async () => {
		states.set({ 'fan.desk': hassEntity('fan.desk', 'on', { percentage: 66 }) });
		render(ControlPopup);
		popup.set({ kind: 'fan', entity: 'fan.desk', name: 'Desk fan' });
		await tick();
		const toggle = screen.getByRole('switch', { name: en.hearth_toggle_fan });
		expect(toggle.getAttribute('aria-checked')).toBe('true');
	});

	it('has no star on a screen that does not offer favorites', async () => {
		states.set({ 'switch.pump': hassEntity('switch.pump', 'on') });
		render(ControlPopup);
		popup.set({ kind: 'detail', entity: 'switch.pump', name: 'Pump' });
		await tick();
		// favorites are for phone width unless set otherwise, and the test screen is wide
		expect(screen.queryByRole('button', { name: en.hearth_favorite })).toBeNull();
	});

	it('stars the entity for this browser and unstars it again', async () => {
		states.set({ 'switch.pump': hassEntity('switch.pump', 'on') });
		setScreenOverride('favorites', 'all');
		render(ControlPopup);
		popup.set({ kind: 'detail', entity: 'switch.pump', name: 'Pump' });
		await tick();
		const star = screen.getByRole('button', { name: en.hearth_favorite });
		expect(star.getAttribute('aria-pressed')).toBe('false');

		await fireEvent.click(star);
		expect(get(favorites).entities).toContain('switch.pump');
		expect(star.getAttribute('aria-pressed')).toBe('true');

		await fireEvent.click(star);
		expect(get(favorites).entities).not.toContain('switch.pump');
		setScreenOverride('favorites', undefined);
		localStorage.clear();
	});
});
