import { describe, expect, it } from 'vitest';
import { hearthConfigIssues, normalizeHearthConfig } from '../../normalize';
import { floorplanCard } from './floorplan';

function withCard(card: Record<string, unknown>) {
	return {
		version: 5,
		rail: [],
		rooms: [{ id: 'home', name: 'Home', cards: [[{ id: 'plan', type: 'floorplan', ...card }]] }]
	};
}

describe('floorplan card', () => {
	it('normalizes a floor list and exposes all hotspot entities to the agent schema', () => {
		const config = normalizeHearthConfig(
			withCard({
				floors: [
					{
						name: ' Parter ',
						image: ' /_api/hearth_images/ground-floor.png ',
						hotspots: [
							{ entity: ' light.kitchen ', x: 13.5, y: 82, label: ' Kitchen ', icon: 'lightbulb' },
							{ entity: 'sensor.temp', x: -1, y: 22 },
							{ entity: '', x: 20, y: 20 }
						]
					},
					{
						name: ' Etaj ',
						image: '/_api/hearth_images/upper-floor.png',
						hotspots: [{ entity: 'light.bedroom', x: 40, y: 55 }]
					}
				]
			})
		);
		const card = config.rooms[0].cards[0][0];
		expect(card).toMatchObject({
			floors: [
				{
					name: 'Parter',
					image: '/_api/hearth_images/ground-floor.png',
					hotspots: [
						{ entity: 'light.kitchen', x: 13.5, y: 82, label: 'Kitchen', icon: 'lightbulb' }
					]
				},
				{
					name: 'Etaj',
					image: '/_api/hearth_images/upper-floor.png',
					hotspots: [{ entity: 'light.bedroom', x: 40, y: 55 }]
				}
			]
		});
		expect(floorplanCard.entityIds(card as never)).toEqual(['light.kitchen', 'light.bedroom']);
	});

	it('upgrades the earlier single image shape to one floor', () => {
		const card = normalizeHearthConfig(
			withCard({
				image: '/plan.png',
				title: 'Ground floor',
				hotspots: [{ entity: 'light.a', x: 20, y: 30 }]
			})
		).rooms[0].cards[0][0];
		expect(card).toMatchObject({
			floors: [{ name: 'Ground floor', image: '/plan.png', hotspots: [{ entity: 'light.a' }] }]
		});
	});

	it('rejects hotspot coordinates outside the image bounds through dashboard validation', () => {
		const issues = hearthConfigIssues(
			withCard({ image: '/plan.png', hotspots: [{ entity: 'light.a', x: 101, y: 5 }] })
		);
		expect(issues.some((issue) => issue.includes('x must be from 0 to 100'))).toBe(true);
	});

	it('requires an image before the card is considered configured', () => {
		expect(floorplanCard.needsConfiguration({ id: 'plan', type: 'floorplan' })).toBe(true);
		expect(
			floorplanCard.needsConfiguration({ id: 'plan', type: 'floorplan', image: '/plan.png' })
		).toBe(false);
	});
});
