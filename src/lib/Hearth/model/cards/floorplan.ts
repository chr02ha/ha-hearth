import * as v from 'valibot';
import type { OverviewCard } from '../../types';
import { trimmedOrUndefined } from '../../normalizers';
import type { CardDefinition } from '../types';
import { EntityIdSchema, OptionalText } from '../../schema';

export type FloorplanCard = Extract<OverviewCard, { type: 'floorplan' }>;

const HotspotSchema = v.looseObject({
	entity: EntityIdSchema,
	x: v.pipe(
		v.number('must be a number'),
		v.minValue(0, 'must be from 0 to 100'),
		v.maxValue(100, 'must be from 0 to 100')
	),
	y: v.pipe(
		v.number('must be a number'),
		v.minValue(0, 'must be from 0 to 100'),
		v.maxValue(100, 'must be from 0 to 100')
	),
	label: OptionalText,
	icon: OptionalText
});

const FloorSchema = v.looseObject({
	name: OptionalText,
	image: v.pipe(v.string('must be text'), v.trim(), v.minLength(1, 'must not be empty')),
	hotspots: v.optional(v.array(HotspotSchema, 'must be a list of hotspots'))
});

function normalizedHotspots(hotspots: unknown) {
	return Array.isArray(hotspots)
		? hotspots.flatMap((hotspot) => {
				if (
					!hotspot ||
					typeof hotspot.entity !== 'string' ||
					!hotspot.entity.trim() ||
					!Number.isFinite(hotspot.x) ||
					!Number.isFinite(hotspot.y) ||
					hotspot.x < 0 ||
					hotspot.x > 100 ||
					hotspot.y < 0 ||
					hotspot.y > 100
				)
					return [];
				return [
					{
						entity: hotspot.entity.trim(),
						x: hotspot.x,
						y: hotspot.y,
						label: trimmedOrUndefined(hotspot.label),
						icon: trimmedOrUndefined(hotspot.icon)
					}
				];
			})
		: undefined;
}

function normalizedFloor(floor: { name?: unknown; image?: unknown; hotspots?: unknown }) {
	return {
		name: trimmedOrUndefined(floor.name),
		image: trimmedOrUndefined(floor.image),
		hotspots: normalizedHotspots(floor.hotspots)
	};
}

export const floorplanCard: CardDefinition<FloorplanCard> = {
	type: 'floorplan',
	// Reuse existing image strings until Hearth's translation catalogue is extended.
	label: 'hearth_card_image_label',
	name: 'hearth_card_image_name',
	sub: 'hearth_card_image_sub',
	icon: 'map',
	group: 'information',
	fillByDefault: true,
	normalize: (card) => ({
		title: trimmedOrUndefined(card.title),
		floors: Array.isArray(card.floors)
			? card.floors.map(normalizedFloor)
			: card.image
				? [normalizedFloor({ name: card.title, image: card.image, hotspots: card.hotspots })]
				: undefined
	}),
	schema: v.looseObject({
		title: OptionalText,
		image: OptionalText,
		hotspots: v.optional(v.array(HotspotSchema, 'must be a list of hotspots')),
		floors: v.optional(v.array(FloorSchema, 'must be a list of floors'))
	}),
	needsConfiguration: (card) => !(card.floors?.some((floor) => floor.image) ?? Boolean(card.image)),
	entityIds: (card) =>
		card.floors?.flatMap((floor) => (floor.hotspots ?? []).map((hotspot) => hotspot.entity)) ??
		(card.hotspots ?? []).map((hotspot) => hotspot.entity)
};
