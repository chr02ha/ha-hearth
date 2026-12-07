import type {
	EditLock,
	HearthConfig,
	HearthRoom,
	MobileSlot,
	OverviewCard,
	OverviewItem,
	OverviewStack,
	RailPosition,
	RailSide,
	RailWidget,
	VisibilityCondition
} from './types';

export type * from './types';

export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type Weekday = (typeof WEEKDAYS)[number];

/** A time of day as HH:MM on the 24 hour clock. */
export const CLOCK_TIME = /^([01]?\d|2[0-3]):[0-5]\d$/;

const MONTH_LENGTHS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** A day of the year as MM-DD; 02-29 counts, for the years that have it. */
export function isMonthDay(value: unknown): value is string {
	const match = typeof value === 'string' ? /^(\d\d)-(\d\d)$/.exec(value) : null;
	if (!match) return false;
	const [month, day] = [Number(match[1]), Number(match[2])];
	return month >= 1 && month <= 12 && day >= 1 && day <= MONTH_LENGTHS[month - 1];
}

/** A gap with no height is the one that absorbs the rail's leftover space. */
function isFlexibleGap(widget: RailWidget): boolean {
	return widget.type === 'spacer' && !widget.height;
}

/*
 * Short, ambient widgets - the ones worth reading before the page rather than
 * after it, and cheap enough in height to put there. Search is not among them:
 * the folded layout's page switcher carries it.
 */
const GLANCE_TYPES = new Set<RailWidget['type']>(['clock', 'weather']);

/*
 * The widgets the folded layout's header strip stands in for. Left on their
 * automatic slot they stay off phones; placing one above or below the page
 * by hand brings the full widget back.
 */
const HEADER_TYPES = new Set<RailWidget['type']>(['clock', 'weather']);

/** A widget left off phones because the header strip stands in for it. */
export function headerStandIn(widget: RailWidget): boolean {
	return !widget.mobile && !widget.hide_mobile && HEADER_TYPES.has(widget.type);
}

/**
 * The gap that divides the rail's two folded runs: a flexible gap with
 * widgets after it. A trailing one divides nothing - it only says the rail
 * keeps its widgets at the top of its own column - so it reports -1. With
 * two rails, trailing means last on its own side: the other rail's widgets
 * stored after it are not below it on screen.
 */
export function railDividerIndex(rail: RailWidget[], position: RailPosition = 'left'): number {
	const index = rail.findIndex(isFlexibleGap);
	if (index === -1) return -1;
	const after = rail.slice(index + 1);
	const side = railSideOf(rail[index]);
	const divides =
		position === 'both' ? after.some((widget) => railSideOf(widget) === side) : after.length > 0;
	return divides ? index : -1;
}

/**
 * Where a widget lands when it has not been told. A rail that divides itself
 * is taken at its word; otherwise only the glance widgets ride above the
 * page, since everything else would push the page itself out of reach.
 */
function defaultSlot(
	widget: RailWidget,
	index: number,
	dividerIndex: number
): Exclude<MobileSlot, 'hidden'> {
	if (dividerIndex !== -1) return index < dividerIndex ? 'top' : 'bottom';
	return GLANCE_TYPES.has(widget.type) ? 'top' : 'bottom';
}

/** Which side of the page a widget lands on once the rail folds. */
export function mobileSlotOf(widget: RailWidget, index: number, dividerIndex: number): MobileSlot {
	if (widget.mobile) return widget.mobile;
	if (widget.hide_mobile || headerStandIn(widget)) return 'hidden';
	return defaultSlot(widget, index, dividerIndex);
}

/**
 * The rail split into the run that rides above the page and the run below it.
 * Hidden widgets drop out unless `includeHidden`, which the editor passes so
 * they stay reachable (dimmed) while the layout is being arranged. `compact`
 * is for a screen with no height to spare - a phone held sideways - where
 * only a widget that asked for the top keeps it.
 */
export function railSlots(
	rail: RailWidget[],
	{
		includeHidden = false,
		compact = false,
		position
	}: { includeHidden?: boolean; compact?: boolean; position?: RailPosition } = {}
): { top: RailWidget[]; bottom: RailWidget[] } {
	const dividerIndex = railDividerIndex(rail, position);
	const top: RailWidget[] = [];
	const bottom: RailWidget[] = [];
	rail.forEach((widget, index) => {
		const slot = mobileSlotOf(widget, index, dividerIndex);
		if (slot === 'hidden' && !includeHidden) return;
		// a shown-anyway hidden widget sits where it would have without the flag
		const placed = slot === 'hidden' ? defaultSlot(widget, index, dividerIndex) : slot;
		const demoted = compact && widget.mobile !== 'top';
		(placed === 'top' && !demoted ? top : bottom).push(widget);
	});
	return { top, bottom };
}

/**
 * How many widgets the run above the folded page actually draws. The page
 * switcher carries the pages and search itself, so a run holding only those
 * would render as an empty band everywhere but the editor, which shows them.
 */
export function foldedTopCount(
	rail: RailWidget[],
	{
		editing = false,
		compact = false,
		position
	}: { editing?: boolean; compact?: boolean; position?: RailPosition } = {}
): number {
	const { top } = railSlots(rail, { includeHidden: editing, compact, position });
	if (editing) return top.length;
	return top.filter((widget) => widget.type !== 'nav' && widget.type !== 'search').length;
}

/**
 * What the folded layout's header strip shows: the time unless a clock widget
 * rides above the page anyway, and the weather of the first weather widget
 * left on its automatic slot.
 */
export function phoneHeader(
	rail: RailWidget[],
	{ compact = false, position }: { compact?: boolean; position?: RailPosition } = {}
): { time: boolean; weather?: string } {
	const folded = foldedRail(rail, position ?? 'left');
	const { top } = railSlots(folded, { compact, position });
	const weather = folded.find((widget) => widget.type === 'weather' && headerStandIn(widget));
	return {
		time: !top.some((widget) => widget.type === 'clock'),
		weather: weather?.type === 'weather' ? weather.entity : undefined
	};
}

/** Bounds of `rail_width` in px; the narrowest is what the clock and weather widgets still fit. */
export const RAIL_WIDTH = { min: 240, max: 400, fallback: 300, step: 10 } as const;

export function railPositionOf(config: Pick<HearthConfig, 'rail_position'>): RailPosition {
	return config.rail_position ?? 'left';
}

/** The lock the edit toggle applies; a PIN lock with no valid PIN still asks for a hold. */
export function editLockOf(config: Pick<HearthConfig, 'edit_lock' | 'edit_pin'>): EditLock | 'off' {
	if (config.edit_lock === 'pin') return config.edit_pin ? 'pin' : 'hold';
	return config.edit_lock ?? 'off';
}

export function railSideOf(widget: RailWidget): RailSide {
	return widget.side === 'right' ? 'right' : 'left';
}

/**
 * The widgets each wide rail draws. A single rail holds every widget whatever
 * side it was given, so switching back to one rail loses nothing; `none`
 * draws neither.
 */
export function railSides(
	rail: RailWidget[],
	position: RailPosition
): { left: RailWidget[]; right: RailWidget[] } {
	switch (position) {
		case 'left':
			return { left: rail, right: [] };
		case 'right':
			return { left: [], right: rail };
		case 'none':
			return { left: [], right: [] };
		case 'both':
			return {
				left: rail.filter((widget) => railSideOf(widget) === 'left'),
				right: rail.filter((widget) => railSideOf(widget) === 'right')
			};
	}
}

/**
 * The rail as the folded layout reads it: every widget in stored order, which
 * is the order dragging in the folded runs writes. No rail folds to nothing.
 */
export function foldedRail(rail: RailWidget[], position: RailPosition): RailWidget[] {
	return position === 'none' ? [] : rail;
}

export function isStack(item: OverviewItem): item is OverviewStack {
	return 'kind' in item && item.kind === 'stack';
}

/** Columns a top-level item covers on a page of `columns`; stacks and plain cards cover one. */
export function cardSpan(item: OverviewItem, columns: number): number {
	if (isStack(item) || !item.span || columns < 2) return 1;
	return item.span === 'full' ? columns : Math.min(columns, item.span);
}

/** Whether any card on a page of these columns covers more than its own. */
export function hasSpans(columns: OverviewItem[][]): boolean {
	return columns.some((column) => column.some((item) => cardSpan(item, columns.length) > 1));
}

/**
 * One block of the spanned layout, placed on the page grid: a run of a
 * column's items between its spanning cards, or one spanning card. Rows and
 * columns count from 1, as CSS grid lines do.
 */
export type SpanCell =
	| { kind: 'run'; column: number; row: number; items: OverviewItem[] }
	| {
			kind: 'span';
			column: number;
			row: number;
			card: OverviewCard;
			start: number;
			span: number;
	  };

/**
 * Lays out a page whose cards span columns. Every column is cut at its
 * spanning cards into runs. The n-th runs of all columns share a grid row,
 * and below it the n-th spanning card of each column takes a row of its own,
 * in column order; then the columns resume. A spanning card starts at its own
 * column, moved left as far as it needs to fit. The cells come in reading
 * order: column by column, every card where it is stored, as the page reads
 * folded to one column and as focus and screen readers walk it on any width.
 * `rows` says which grid rows hold runs and which hold spans.
 */
export function spanLayout(columns: OverviewItem[][]): {
	cells: SpanCell[];
	rows: ('run' | 'span')[];
} {
	const count = columns.length;
	const bands = columns.map((column) => {
		const runs: OverviewItem[][] = [[]];
		const spans: OverviewCard[] = [];
		for (const item of column) {
			if (cardSpan(item, count) > 1) {
				spans.push(item as OverviewCard);
				runs.push([]);
			} else runs[runs.length - 1].push(item);
		}
		return { runs, spans };
	});

	const cells: SpanCell[] = [];
	const rows: ('run' | 'span')[] = [];
	const depth = Math.max(...bands.map((band) => band.runs.length));
	for (let band = 0; band < depth; band++) {
		if (bands.some(({ runs }) => runs[band]?.length)) {
			rows.push('run');
			bands.forEach(({ runs }, column) => {
				const items = runs[band];
				if (items?.length) cells.push({ kind: 'run', column, row: rows.length, items });
			});
		}
		bands.forEach(({ spans }, column) => {
			const card = spans[band];
			if (!card) return;
			rows.push('span');
			const span = cardSpan(card, count);
			cells.push({
				kind: 'span',
				column,
				row: rows.length,
				card,
				start: Math.min(column, count - span) + 1,
				span
			});
		});
	}

	// within a column, rows already follow the stored order
	return { cells: cells.sort((a, b) => a.column - b.column || a.row - b.row), rows };
}

/** Mutable list containing an id-addressed card or stack. */
export function findOverviewItemList(
	config: HearthConfig,
	id: string,
	roomId?: string
): OverviewItem[] | undefined {
	for (const room of config.rooms) {
		if (roomId && room.id !== roomId) continue;
		for (const column of room.cards) {
			if (column.some((item) => item.id === id)) return column;
			for (const item of column) {
				if (isStack(item) && item.cards.some((card) => card.id === id)) return item.cards;
			}
		}
	}
	return undefined;
}

/**
 * Drops the stack whose card list `cards` is, once its last card moved out:
 * an empty stack shows nothing outside the editor.
 */
export function pruneEmptyStack(config: HearthConfig, cards: OverviewItem[]) {
	if (cards.length) return;
	for (const room of config.rooms) {
		for (const column of room.cards ?? []) {
			const index = column.findIndex((item) => isStack(item) && item.cards === cards);
			if (index >= 0) {
				column.splice(index, 1);
				return;
			}
		}
	}
}

export function findOverviewCard(
	config: HearthConfig,
	id: string,
	roomId?: string
): OverviewCard | undefined {
	const item = findOverviewItemList(config, id, roomId)?.find((entry) => entry.id === id);
	return item && !isStack(item) ? item : undefined;
}

/** Expands a simple `*` glob against entity ids. */
export function wildcardEntityIds(pattern: string | undefined, entityIds: string[]): string[] {
	if (!pattern?.trim()) return [];
	const source = pattern
		.trim()
		.split('*')
		.map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
		.join('.*');
	const regex = new RegExp(`^${source}$`);
	return entityIds.filter((entityId) => regex.test(entityId)).sort();
}

/** Card types that take a share of the leftover height unless told otherwise. */
/** The longest an alert rule may wait, one day; longer waits belong in Home Assistant. */
export const MAX_ALERT_SECONDS = 86_400;

/** How long after an arrival a greeting may still show, unless `greeting.minutes` says otherwise. */
export const GREETING_MINUTES = 10;

export const DEFAULT_HEARTH_CONFIG: HearthConfig = {
	// sun.sun is part of a standard Home Assistant installation; without a
	// configured night theme this switch is inert.
	day_night: { entity: 'sun.sun' },
	rail: [
		{ id: 'clock', type: 'clock' },
		{ id: 'divider', type: 'spacer', line: true, height: 24 },
		{ id: 'nav', type: 'nav' },
		{ id: 'spacer', type: 'spacer' }
	],
	rooms: [
		{
			id: 'home',
			name: 'Home',
			icon: 'home',
			hide_header: true,
			cards: [[]]
		}
	]
};

function normalizeVisibilityCondition(raw: any): VisibilityCondition | null {
	if (!raw || typeof raw !== 'object') return null;
	if (Array.isArray(raw.or)) {
		const nested = raw.or
			.map(normalizeVisibilityCondition)
			.filter(
				(condition: VisibilityCondition | null): condition is VisibilityCondition =>
					condition !== null
			);
		return nested.length ? { or: nested } : null;
	}
	if (typeof raw.media === 'string' && raw.media.trim()) {
		return { media: raw.media };
	}
	if ('device' in raw) {
		// the editor keeps a list as comma-separated text until it is saved
		const listed = typeof raw.device === 'string' ? raw.device.split(',') : raw.device;
		const names = (Array.isArray(listed) ? listed : [])
			.filter((name: unknown): name is string => typeof name === 'string')
			.map((name: string) => name.trim())
			.filter(Boolean);
		if (!names.length) return null;
		return { device: names.length === 1 && !Array.isArray(raw.device) ? names[0] : names };
	}
	/*
	 * A time window that cannot be read is kept as it is, so it holds never
	 * (see inTimeWindow): dropping it would show the item at every hour. The
	 * issue checker reports it.
	 */
	if ('time' in raw) {
		const source = raw.time && typeof raw.time === 'object' ? raw.time : {};
		const time: { after?: string; before?: string; weekdays?: Weekday[] } = {};
		for (const key of ['after', 'before'] as const) {
			if (source[key] !== undefined && source[key] !== null && source[key] !== '')
				time[key] = String(source[key]).trim();
		}
		if (Array.isArray(source.weekdays) && source.weekdays.length) {
			const days = source.weekdays.map((day: unknown) => String(day).trim().toLowerCase());
			time.weekdays = [
				...WEEKDAYS.filter((day) => days.includes(day)),
				...days.filter((day: string) => !(WEEKDAYS as readonly string[]).includes(day))
			];
		}
		return { time };
	}
	if (typeof raw.entity === 'string' && raw.entity.trim()) {
		const condition: VisibilityCondition = { entity: raw.entity };
		if (typeof raw.attribute === 'string' && raw.attribute.trim())
			condition.attribute = raw.attribute.trim();
		if (typeof raw.state === 'string' && raw.state !== '') condition.state = raw.state;
		if (typeof raw.state_not === 'string' && raw.state_not !== '')
			condition.state_not = raw.state_not;
		if (typeof raw.above === 'number' && Number.isFinite(raw.above)) condition.above = raw.above;
		if (typeof raw.below === 'number' && Number.isFinite(raw.below)) condition.below = raw.below;
		return condition;
	}
	return null;
}

export function usesMedia(conditions: VisibilityCondition[]): boolean {
	return conditions.some(
		(condition) => 'media' in condition || ('or' in condition && usesMedia(condition.or))
	);
}

/*
 * Alert rules are checked when states change, not when the window resizes,
 * so a media query would read whatever the screen was at the last state
 * change; style rules follow states the same way. Media conditions are left
 * out of both; an or-group left empty goes with them.
 */
export function withoutMedia(conditions: VisibilityCondition[]): VisibilityCondition[] {
	return conditions.flatMap((condition): VisibilityCondition[] => {
		if ('media' in condition) return [];
		if (!('or' in condition)) return [condition];
		const or = withoutMedia(condition.or);
		return or.length ? [{ or }] : [];
	});
}

// one class name or several, separated by spaces
const CLASS_LIST = /^-?[_a-zA-Z][\w-]*(\s+-?[_a-zA-Z][\w-]*)*$/;

/*
 * Classes Hearth itself puts on a tile, its wrapper and the grid around it.
 * A style rule that reused one would switch Hearth's own styling on or off.
 */
const RESERVED_CLASSES = new Set([
	'active',
	'compact',
	'content',
	'editing',
	'empty',
	'entity-slot',
	'fill',
	'fixed',
	'grid',
	'hidden',
	'on',
	'open',
	'openable',
	'pending',
	'pressable',
	'stat',
	'styled',
	'tile',
	'unreachable'
]);

/** What is wrong with a style rule's class list, or undefined when it is usable. */
export function classListProblem(value: string): 'format' | 'reserved' | undefined {
	const trimmed = value.trim();
	if (!CLASS_LIST.test(trimmed)) return 'format';
	return trimmed
		.split(/\s+/)
		.some((name) => RESERVED_CLASSES.has(name) || name.startsWith('svelte-'))
		? 'reserved'
		: undefined;
}

/** Drops the field entirely rather than keeping an empty array. */
export function normalizeVisibility(raw: unknown): VisibilityCondition[] | undefined {
	if (!Array.isArray(raw)) return undefined;
	const conditions = raw
		.map(normalizeVisibilityCondition)
		.filter((condition): condition is VisibilityCondition => condition !== null);
	return conditions.length ? conditions : undefined;
}

/**
 * Reshapes card columns to `count`: overflow columns merge into the last kept
 * one, missing columns are added empty. Cards are never dropped.
 */
export function resizeCardColumns(columns: OverviewItem[][], count: number): OverviewItem[][] {
	const next: OverviewItem[][] = Array.from({ length: count }, (_, index) => [
		...(columns[index] ?? [])
	]);
	for (const overflow of columns.slice(count)) next[count - 1].push(...overflow);
	return next;
}

export function slugify(name: string) {
	return (
		name
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-|-$/g, '') || 'item'
	);
}

/** Uppercases the first letter, e.g. for lowercase translation values. */
export function capitalize(text: string) {
	return text.charAt(0).toUpperCase() + text.slice(1);
}

export function uniqueId(base: string, taken: string[]) {
	let id = base;
	let counter = 2;
	while (taken.includes(id)) id = `${base}-${counter++}`;
	return id;
}

function overviewItemIds(item: OverviewItem): string[] {
	return isStack(item) ? [item.id, ...item.cards.flatMap(overviewItemIds)] : [item.id];
}

/** Every card id on every page, for generating a fresh unique one. */
export function takenCardIds(config: HearthConfig): string[] {
	return config.rooms.flatMap((room) => (room.cards ?? []).flat().flatMap(overviewItemIds));
}

export function overviewItemTypeKey(item: OverviewItem): string {
	return isStack(item) ? 'stack' : item.type;
}

/**
 * Deep clone with a fresh id for the item and, if it's a stack, every child -
 * so an Alt-drag duplicate never collides with an existing id anywhere in the
 * config. Mutates `taken` as it goes so nested clones stay unique against
 * each other too.
 */
export function cloneOverviewItem<T extends OverviewItem>(item: T, taken: string[]): T {
	const cloned = structuredClone(item);
	const assignIds = (node: OverviewItem) => {
		node.id = uniqueId(slugify(overviewItemTypeKey(node)), taken);
		taken.push(node.id);
		if (isStack(node)) node.cards.forEach(assignIds);
	};
	assignIds(cloned);
	return cloned;
}

export function moveItem<T>(list: T[], index: number, delta: number) {
	const target = index + delta;
	if (index < 0 || target < 0 || target >= list.length) return;
	const [item] = list.splice(index, 1);
	list.splice(target, 0, item);
}

/**
 * Map zoom range for the sleep screen radar. RainViewer serves radar tiles up
 * to zoom 7, and nothing below 3 shows weather at a useful scale.
 */
export const RADAR_ZOOM = { min: 3, max: 7, fallback: 6 } as const;

/** Seconds each sleep screen photo shows; shorter makes the slideshow restless. */
export const PHOTO_SECONDS = { min: 5, max: 86_400, fallback: 30 } as const;

// a stand-in origin, so a path can be told apart from an address on another host
const LINK_BASE = 'http://hearth.invalid';

/**
 * A link Hearth may open or embed: an absolute http(s) address, or a path on
 * this host starting with `/`. Backslashes, whitespace and control characters
 * are refused outright, since browsers repair them in ways that can move the
 * link to another host (`/\evil.com` reads as `//evil.com`).
 */
export function isLinkUrl(value: string): boolean {
	for (const char of value) {
		const code = char.charCodeAt(0);
		if (code <= 0x20 || code === 0x7f || char === '\\') return false;
	}
	let url: URL;
	try {
		url = new URL(value, LINK_BASE);
	} catch {
		return false;
	}
	if (url.protocol !== 'http:' && url.protocol !== 'https:') return false;
	return /^https?:\/\//i.test(value) || (value.startsWith('/') && url.origin === LINK_BASE);
}

/**
 * The page a link names: its id, its name, or the last segment of a Lovelace
 * path such as `/lovelace/kitchen`.
 */
export function resolvePage(
	rooms: Pick<HearthRoom, 'id' | 'name'>[],
	path: string
): string | undefined {
	const wanted = path.trim();
	const segment = wanted.split(/[?#]/)[0].split('/').filter(Boolean).at(-1) ?? '';
	for (const candidate of [wanted, segment]) {
		const match =
			rooms.find((room) => room.id === candidate) ??
			rooms.find((room) => room.name.toLowerCase() === candidate.toLowerCase());
		if (match) return match.id;
	}
	return undefined;
}

/** A Leaflet raster tile template: http(s) with {z}, {x} and {y} placeholders. */
export function isTileUrl(value: string): boolean {
	return /^https?:\/\//.test(value) && ['{z}', '{x}', '{y}'].every((part) => value.includes(part));
}

export const PRESS_RIPPLE = {
	color: 'rgb(var(--h-line-rgb) / calc(0.12 * var(--h-line-scale)))'
};

/** Initializes a page's card columns (matching its column count) on first use. */
export function ensureRoomCardColumns(room: HearthRoom): OverviewItem[][] {
	if (!room.cards?.length) {
		room.cards = Array.from({ length: room.columns ?? 1 }, (): OverviewItem[] => []);
	}
	return room.cards;
}
