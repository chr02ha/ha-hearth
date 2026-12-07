import { derived, get, readable, writable } from 'svelte/store';
import { screenOverrides, setScreenOverride, storedScreenOverrides } from '$lib/core/app/screen';
import { mediaQuery } from '$lib/ui/mediaQuery';
import { FOLD_QUERY } from './breakpoints';
import { screenSettings } from './screen';
import { currentRoom, favoritesOpen, hearthEditMode } from './store';

export { favoritesOpen };

/*
 * Entities this browser starred from their popup, shown on a page of their
 * own. Like the device name the list belongs to the browser and never
 * reaches hearth.yaml. Where the star and the page are offered is a
 * dashboard setting each screen can override: nowhere, at phone width only,
 * or on every screen.
 */

export interface Favorites {
	entities: string[];
}

const STORAGE_KEY = 'hearthFavorites';
const ENTITY_ID = /^[a-z0-9_]+\.[a-z0-9_]+$/;

/**
 * Reads the stored list, dropping whatever a hand edit or an older version
 * left malformed. `pageOff` is the switch older versions kept beside the
 * list, which hid the page on this screen.
 */
export function parseFavorites(raw: string | null): Favorites & { pageOff: boolean } {
	let stored: Record<string, unknown> | null = null;
	try {
		stored = JSON.parse(raw ?? 'null');
	} catch {
		// a malformed entry starts the list over
	}
	const entities = Array.isArray(stored?.entities)
		? stored.entities.filter(
				(entity): entity is string => typeof entity === 'string' && ENTITY_ID.test(entity)
			)
		: [];
	return { entities: [...new Set(entities)], pageOff: stored?.page === false };
}

function save(next: Favorites) {
	try {
		localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
	} catch {
		// storage blocked: the list still holds until the page reloads
	}
}

function load(): Favorites {
	let raw: string | null = null;
	try {
		raw = localStorage.getItem(STORAGE_KEY);
	} catch {
		// no window during SSR, or storage blocked by the browser
	}
	const { entities, pageOff } = parseFavorites(raw);
	if (pageOff) {
		// the old switch becomes this screen's own choice, unless it has made one since
		if (get(screenOverrides).favorites === undefined) setScreenOverride('favorites', 'none');
		// a full storage can refuse the new choice; the old switch then stays for the next load
		if (storedScreenOverrides().favorites !== undefined) save({ entities });
	}
	return { entities };
}

export const favorites = writable<Favorites>(load());

function store(change: (current: Favorites) => Favorites) {
	const next = change(get(favorites));
	favorites.set(next);
	save(next);
}

export function toggleFavorite(entity: string) {
	store((current) => ({
		...current,
		entities: current.entities.includes(entity)
			? current.entities.filter((entry) => entry !== entity)
			: [...current.entities, entity]
	}));
}

export function removeFavorites(entities: string[]) {
	store((current) => ({
		...current,
		entities: current.entities.filter((entry) => !entities.includes(entry))
	}));
}

// made on first subscription rather than at import, which can run before a window exists
const narrow = readable(false, (set) => mediaQuery(FOLD_QUERY).subscribe(set));

/** Whether this screen offers favorites at its current width: the star shows only then. */
export const favoritesAvailable = derived(
	[screenSettings, narrow],
	([$settings, $narrow]) =>
		$settings.favorites === 'all' || ($settings.favorites === 'mobile' && $narrow)
);

/** The page is offered while there is something on it; edit mode arranges shared pages only. */
export const favoritesPageOffered = derived(
	[favoritesAvailable, favorites, hearthEditMode],
	([$available, $favorites, $editing]) => $available && $favorites.entities.length > 0 && !$editing
);

/** The page is on screen in place of the current one. */
export const favoritesShown = derived(
	[favoritesPageOffered, favoritesOpen],
	([$offered, $open]) => $offered && $open
);

// another page being picked leaves it (goToPage covers the page it covers),
// and so do edit mode and an emptied list
const leave = (stay: unknown) => {
	if (!stay) favoritesOpen.set(false);
};
currentRoom.subscribe(() => leave(false));
hearthEditMode.subscribe((editing) => leave(!editing));
favorites.subscribe(($favorites) => leave($favorites.entities.length));

/**
 * Leaves the page once this screen stops offering it, so it does not come
 * back by itself when a setting or the width brings the offer back. The
 * dashboard runs this while mounted; at import it would ask for media
 * queries before a window exists.
 */
export const leaveWithdrawnFavorites = () => favoritesPageOffered.subscribe(leave);
