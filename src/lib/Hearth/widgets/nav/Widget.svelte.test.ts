import { fireEvent, render, screen } from '@testing-library/svelte';
import { get } from 'svelte/store';
import { setScreenOverride } from '$lib/core/app/screen';
import { english as en } from '$lib/core/i18n/testing';
import { favorites, favoritesOpen, toggleFavorite } from '../../favorites';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_HEARTH_CONFIG } from '../../config';
import { currentRoom, hearthConfig, hearthEditMode } from '../../store';
import Widget from './Widget.svelte';

describe('nav widget reordering', () => {
	afterEach(() => {
		hearthEditMode.set(false);
		hearthConfig.set(structuredClone(DEFAULT_HEARTH_CONFIG));
	});

	it('gives every page the drag handle cards and widgets use while editing', () => {
		hearthEditMode.set(true);
		const { container } = render(Widget, { widget: { id: 'nav', type: 'nav' } });
		const pages = container.querySelectorAll('.nav-item[data-id]');
		expect(pages.length).toBeGreaterThan(0);
		for (const page of pages) expect(page.querySelector('.drag-handle')).toBeTruthy();
	});

	it('leads with the favorites page on a screen that offers it', async () => {
		render(Widget, { widget: { id: 'nav', type: 'nav' } });
		expect(screen.queryByRole('button', { name: en.hearth_favorites })).toBeNull();

		setScreenOverride('favorites', 'all');
		toggleFavorite('light.desk');
		const entry = await screen.findByRole('button', { name: en.hearth_favorites });
		const current = () => document.querySelector('[aria-current="page"]');
		expect(current()).not.toBe(entry);

		await fireEvent.click(entry);
		expect(get(favoritesOpen)).toBe(true);
		expect(current()).toBe(entry);

		// no favorites page in edit mode, which arranges shared pages only
		hearthEditMode.set(true);
		await Promise.resolve();
		expect(screen.queryByRole('button', { name: en.hearth_favorites })).toBeNull();

		for (const entity of get(favorites).entities) toggleFavorite(entity);
		setScreenOverride('favorites', undefined);
		currentRoom.set('home');
		localStorage.clear();
	});

	it('shows no handle outside edit mode', () => {
		const { container } = render(Widget, { widget: { id: 'nav', type: 'nav' } });
		expect(container.querySelector('.drag-handle')).toBeNull();
	});
});
