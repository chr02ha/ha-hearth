import { get } from 'svelte/store';
import { lang } from '$lib/core/i18n';
import type { OverviewCard, OverviewItem } from '../types';
import { isStack } from '../config';
import type { CardDescriptor } from './types';
import { cameraCard } from './camera/descriptor';
import { chartCard } from './chart/descriptor';
import { climateCard } from './climate/descriptor';
import { conditionalMediaCard } from './conditional_media/descriptor';
import { daysSinceCard } from './days_since/descriptor';
import { entitiesCard } from './entities/descriptor';
import { gaugeCard } from './gauge/descriptor';
import { headerCard } from './header/descriptor';
import { iframeCard } from './iframe/descriptor';
import { imageCard } from './image/descriptor';
import { floorplanCard } from './floorplan/descriptor';
import { mediaCard } from './media/descriptor';
import { scenesCard } from './scenes/descriptor';
import { temperatureCard } from './temperature/descriptor';
import { templateCard } from './template/descriptor';
import { todoCard } from './todo/descriptor';
import { vacuumCard } from './vacuum/descriptor';

export type { CardDescriptor, CardDraft, CardEditorProps, CardFields } from './types';

const REGISTERED = [
	entitiesCard,
	climateCard,
	vacuumCard,
	scenesCard,
	todoCard,
	headerCard,
	temperatureCard,
	gaugeCard,
	chartCard,
	daysSinceCard,
	templateCard,
	mediaCard,
	conditionalMediaCard,
	cameraCard,
	imageCard,
	floorplanCard,
	iframeCard
] as const;

// a card shape in types.ts without a descriptor (or the reverse) fails here
type RegisteredType = (typeof REGISTERED)[number]['type'];
type Unregistered =
	Exclude<OverviewCard['type'], RegisteredType> | Exclude<RegisteredType, OverviewCard['type']>;
const everyCardTypeRegistered: [Unregistered] extends [never] ? true : never = true;
void everyCardTypeRegistered;

/** Every card type, in gallery order within its group. Register a new type here and nowhere else. */
export const CARD_TYPES: CardDescriptor<any>[] = [...REGISTERED];

const BY_TYPE = new Map<string, CardDescriptor<any>>(CARD_TYPES.map((card) => [card.type, card]));

export function cardDescriptor<T extends OverviewCard>(type: T['type']): CardDescriptor<T>;
export function cardDescriptor(type: string): CardDescriptor<any> | undefined;
export function cardDescriptor(type: string) {
	return BY_TYPE.get(type);
}

export function cardNeedsConfiguration(card: OverviewCard): boolean {
	return cardDescriptor(card.type).needsConfiguration(card);
}

export function cardConfigurationLabel(card: OverviewCard): string {
	return get(lang)(cardDescriptor(card.type).name);
}

/** Every entity id a card refers to. */
export function cardEntityIds(card: OverviewCard): string[] {
	return cardDescriptor(card.type).entityIds(card);
}

/**
 * How many shares of its column's leftover height an item takes. 0 means it
 * sizes to its content.
 */
export function fillWeight(item: OverviewItem): number {
	if (!isStack(item) && 'height' in item && item.height) return 0;
	if (typeof item.fill === 'number') return Math.max(0, item.fill);
	return !isStack(item) && cardDescriptor(item.type).fillByDefault ? 1 : 0;
}
