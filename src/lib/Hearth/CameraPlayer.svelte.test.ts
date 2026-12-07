import { fireEvent, render } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import { states } from '$lib/core/ha/entities';
import { hassEntity } from '$lib/core/ha/testing';
import CameraPlayer from './CameraPlayer.svelte';

function renderPlayer(fit?: 'cover' | 'contain') {
	states.set({
		'camera.door': hassEntity('camera.door', 'idle', { entity_picture: '/api/camera.jpg' })
	});
	const { container } = render(CameraPlayer, { entity: 'camera.door', fit });
	const player = container.querySelector<HTMLElement>('.player')!;
	const image = container.querySelector('img')!;
	Object.defineProperty(image, 'naturalWidth', { value: 1200 });
	Object.defineProperty(image, 'naturalHeight', { value: 1600 });
	return { player, image };
}

describe('CameraPlayer', () => {
	it('takes the shape of the picture when it contains it', async () => {
		const { player, image } = renderPlayer('contain');
		await fireEvent.load(image);
		expect(player.style.aspectRatio).toBe('1200 / 1600');
		expect(player.style.getPropertyValue('--camera-ratio')).toBe('0.75');
		expect(player.classList.contains('contain')).toBe(true);
	});

	it('keeps its own shape by default', async () => {
		const { player, image } = renderPlayer();
		await fireEvent.load(image);
		expect(player.style.aspectRatio).toBe('');
		expect(player.style.getPropertyValue('--camera-ratio')).toBe('');
		expect(player.classList.contains('contain')).toBe(false);
	});
});
