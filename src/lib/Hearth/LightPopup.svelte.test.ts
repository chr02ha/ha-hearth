import { fireEvent, render, screen } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import { states } from '$lib/core/ha/entities';
import { hassEntity } from '$lib/core/ha/testing';
import LightPopup from './LightPopup.svelte';

describe('LightPopup', () => {
	it('drops a tab choice the next light does not support', async () => {
		states.set({
			'light.both': hassEntity('light.both', 'on', {
				supported_color_modes: ['color_temp', 'hs'],
				color_mode: 'hs',
				rgb_color: [255, 0, 0]
			}),
			'light.color': hassEntity('light.color', 'on', {
				supported_color_modes: ['hs'],
				color_mode: 'hs',
				rgb_color: [255, 0, 0]
			})
		});
		const { rerender, container } = render(LightPopup, { entity: 'light.both' });
		await fireEvent.click(screen.getByRole('button', { name: 'Temperature' }));
		expect(container.querySelector('.temp-bar')).not.toBeNull();

		await rerender({ entity: 'light.color' });
		expect(screen.queryByRole('button', { name: 'Temperature' })).toBeNull();
		expect(container.querySelector('.temp-bar')).toBeNull();
		expect(container.querySelector('.swatches')).not.toBeNull();
	});
});
