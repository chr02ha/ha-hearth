import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import { states } from '$lib/core/ha/entities';
import { hassEntity } from '$lib/core/ha/testing';
import CardRenderer from '../../CardRenderer.svelte';

describe('floorplan card', () => {
	it('switches floors and shows only that floor’s image and hotspots', async () => {
		states.set({
			'light.kitchen': hassEntity('light.kitchen', 'on', { friendly_name: 'Bucătărie' }),
			'switch.hall': hassEntity('switch.hall', 'off', { friendly_name: 'Hol' }),
			'light.bedroom': hassEntity('light.bedroom', 'off', { friendly_name: 'Dormitor' })
		});
		render(CardRenderer, {
			card: {
				id: 'plan',
				type: 'floorplan',
				title: 'Planul casei',
				floors: [
					{
						name: 'Parter',
						image: 'hearth-images/parter.png',
						hotspots: [
							{ entity: 'light.kitchen', x: 42, y: 58, label: 'Bucătărie' },
							{ entity: 'switch.hall', x: 72, y: 28, label: 'Hol' }
						]
					},
					{
						name: 'Etaj',
						image: 'hearth-images/etaj.png',
						hotspots: [{ entity: 'light.bedroom', x: 68, y: 41, label: 'Dormitor' }]
					}
				]
			}
		});

		const ground = screen.getByRole('button', { name: 'Parter' });
		expect(ground.getAttribute('aria-pressed')).toBe('true');
		expect(screen.getByAltText('Parter').getAttribute('src')).toContain('parter.png');
		expect(screen.getByRole('button', { name: /Bucătărie/ })).toBeTruthy();
		expect(screen.getByRole('button', { name: /Hol/ })).toBeTruthy();
		expect(screen.queryByRole('button', { name: /Dormitor/ })).toBeNull();

		await fireEvent.click(screen.getByRole('button', { name: 'Etaj' }));
		expect(screen.getByRole('button', { name: 'Etaj' }).getAttribute('aria-pressed')).toBe('true');
		expect(screen.getByAltText('Etaj').getAttribute('src')).toContain('etaj.png');
		expect(screen.getByRole('button', { name: /Dormitor/ })).toBeTruthy();
		expect(screen.queryByRole('button', { name: /Bucătărie/ })).toBeNull();
	});
});
