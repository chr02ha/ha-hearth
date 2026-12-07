import { get } from 'svelte/store';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FOLD_QUERY } from './breakpoints';
import { parseFavorites } from './favorites';

async function freshModules() {
	vi.resetModules();
	const store = await import('./store');
	const screen = await import('$lib/core/app/screen');
	const favorites = await import('./favorites');
	return { ...store, ...screen, ...favorites };
}

function stubWidth(narrow: boolean) {
	vi.stubGlobal('matchMedia', (query: string) => ({
		matches: narrow && query === FOLD_QUERY,
		addEventListener() {},
		removeEventListener() {}
	}));
}

describe('parseFavorites', () => {
	it('keeps entity ids once each and drops the rest', () => {
		expect(
			parseFavorites(
				JSON.stringify({
					entities: ['light.desk', 'light.desk', 'not an id', 4, 'switch.fan'],
					page: false
				})
			)
		).toEqual({ entities: ['light.desk', 'switch.fan'], pageOff: true });
	});

	it('starts empty from a missing or broken entry', () => {
		const empty = { entities: [], pageOff: false };
		expect(parseFavorites(null)).toEqual(empty);
		expect(parseFavorites('{oops')).toEqual(empty);
		expect(parseFavorites('5')).toEqual(empty);
		expect(parseFavorites(JSON.stringify({ entities: 'light.desk' }))).toEqual(empty);
	});
});

describe('favorites', () => {
	afterEach(() => {
		vi.unstubAllGlobals();
		localStorage.clear();
	});

	it('starts from what this browser stored', async () => {
		localStorage.setItem('hearthFavorites', JSON.stringify({ entities: ['light.desk'] }));
		const { favorites } = await freshModules();
		expect(get(favorites)).toEqual({ entities: ['light.desk'] });
	});

	it('stars, unstars and stores the list', async () => {
		stubWidth(true);
		const { favorites, toggleFavorite, favoritesPageOffered } = await freshModules();
		expect(get(favoritesPageOffered)).toBe(false);

		toggleFavorite('light.desk');
		toggleFavorite('switch.fan');
		toggleFavorite('light.desk');

		expect(get(favorites).entities).toEqual(['switch.fan']);
		expect(JSON.parse(localStorage.getItem('hearthFavorites')!)).toEqual({
			entities: ['switch.fan']
		});
		expect(get(favoritesPageOffered)).toBe(true);
	});

	it('removes several favorites at once', async () => {
		const { favorites, removeFavorites, toggleFavorite } = await freshModules();
		toggleFavorite('light.desk');
		toggleFavorite('switch.fan');
		toggleFavorite('sensor.gone');
		removeFavorites(['sensor.gone', 'light.desk']);
		expect(get(favorites).entities).toEqual(['switch.fan']);
	});

	it('closes when a page is asked for, even the one it covers', async () => {
		const { currentRoom, favoritesOpen, goToPage, toggleFavorite } = await freshModules();
		toggleFavorite('light.desk');
		currentRoom.set('office');
		favoritesOpen.set(true);

		goToPage('office');
		expect(get(favoritesOpen)).toBe(false);
		expect(get(currentRoom)).toBe('office');
	});

	it('offers the star and the page at phone width only unless set otherwise', async () => {
		stubWidth(false);
		const { favoritesAvailable, favoritesPageOffered, setScreenOverride, toggleFavorite } =
			await freshModules();
		toggleFavorite('light.desk');
		expect(get(favoritesAvailable)).toBe(false);
		expect(get(favoritesPageOffered)).toBe(false);

		setScreenOverride('favorites', 'all');
		expect(get(favoritesAvailable)).toBe(true);
		expect(get(favoritesPageOffered)).toBe(true);
	});

	it('follows the dashboard setting until this screen picks its own', async () => {
		stubWidth(true);
		const { favoritesAvailable, hearthConfig, setScreenOverride } = await freshModules();
		expect(get(favoritesAvailable)).toBe(true);

		hearthConfig.update((config) => ({ ...config, favorites: 'none' }));
		expect(get(favoritesAvailable)).toBe(false);

		setScreenOverride('favorites', 'mobile');
		expect(get(favoritesAvailable)).toBe(true);
	});

	it('keeps the list and turns the page off for a screen that had hidden it', async () => {
		stubWidth(true);
		localStorage.setItem(
			'hearthFavorites',
			JSON.stringify({ entities: ['light.desk'], page: false })
		);
		const { favorites, favoritesPageOffered, screenOverrides } = await freshModules();
		expect(get(favorites)).toEqual({ entities: ['light.desk'] });
		expect(get(screenOverrides).favorites).toBe('none');
		expect(get(favoritesPageOffered)).toBe(false);
		expect(JSON.parse(localStorage.getItem('hearthFavorites')!)).toEqual({
			entities: ['light.desk']
		});
	});

	it('is not shown once the screen stops offering it, and stays away when offered again', async () => {
		stubWidth(true);
		const {
			favoritesOpen,
			favoritesShown,
			leaveWithdrawnFavorites,
			setScreenOverride,
			toggleFavorite
		} = await freshModules();
		const stop = leaveWithdrawnFavorites();
		toggleFavorite('light.desk');
		favoritesOpen.set(true);
		expect(get(favoritesShown)).toBe(true);

		setScreenOverride('favorites', 'none');
		expect(get(favoritesShown)).toBe(false);

		setScreenOverride('favorites', 'mobile');
		expect(get(favoritesShown)).toBe(false);
		stop();
	});

	it('keeps the old switch when storage refuses the choice that replaces it', async () => {
		stubWidth(true);
		const legacy = JSON.stringify({ entities: ['light.desk'], page: false });
		const written: Record<string, string> = {};
		vi.stubGlobal('localStorage', {
			getItem: (key: string) => (key === 'hearthFavorites' ? legacy : null),
			setItem: (key: string, value: string) => {
				if (key === 'hearthScreen') throw new Error('quota');
				written[key] = value;
			},
			removeItem: () => {}
		});
		const { favoritesPageOffered } = await freshModules();
		// off for this session, and still off after a reload
		expect(get(favoritesPageOffered)).toBe(false);
		expect(written.hearthFavorites).toBeUndefined();
	});

	it('works for the session when storage throws', async () => {
		vi.stubGlobal('localStorage', {
			getItem: () => {
				throw new Error('blocked');
			},
			setItem: () => {
				throw new Error('blocked');
			}
		});
		const { favorites, toggleFavorite } = await freshModules();
		expect(get(favorites)).toEqual({ entities: [] });
		toggleFavorite('light.desk');
		expect(get(favorites).entities).toEqual(['light.desk']);
	});

	it('closes the page when another page is picked, edit mode starts or the list empties', async () => {
		const { currentRoom, favoritesOpen, hearthEditMode, toggleFavorite } = await freshModules();
		toggleFavorite('light.desk');

		favoritesOpen.set(true);
		currentRoom.set('office');
		expect(get(favoritesOpen)).toBe(false);

		favoritesOpen.set(true);
		hearthEditMode.set(true);
		expect(get(favoritesOpen)).toBe(false);
		hearthEditMode.set(false);

		favoritesOpen.set(true);
		toggleFavorite('light.desk');
		expect(get(favoritesOpen)).toBe(false);
	});
});
