import { fireEvent, render, screen } from '@testing-library/svelte';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { states } from '$lib/core/ha/entities';
import { hassEntity } from '$lib/core/ha/testing';
import VacuumPopover from './VacuumPopover.svelte';

vi.mock('$lib/core/ha/commands', async (importOriginal) => ({
	...(await importOriginal<typeof import('$lib/core/ha/commands')>()),
	callEntityService: vi.fn()
}));
import { callEntityService } from '$lib/core/ha/commands';

describe('VacuumPopover', () => {
	beforeEach(() => {
		vi.mocked(callEntityService).mockClear();
		states.set({
			'vacuum.robot': hassEntity('vacuum.robot', 'docked'),
			'button.clean_kitchen': hassEntity('button.clean_kitchen', 'unknown'),
			'input_button.clean_hallway': hassEntity('input_button.clean_hallway', 'unknown')
		});
	});

	const modes = [
		{ entity: 'button.clean_kitchen', name: 'Kitchen' },
		{ entity: 'input_button.clean_hallway', name: 'Hallway' }
	];

	it('presses a button entity mode with the button service', async () => {
		render(VacuumPopover, { entity: 'vacuum.robot', modes });
		await fireEvent.click(screen.getByRole('button', { name: /Kitchen/ }));
		expect(callEntityService).toHaveBeenCalledWith('button', 'press', 'button.clean_kitchen');
	});

	it('presses a button helper mode with the input_button service', async () => {
		render(VacuumPopover, { entity: 'vacuum.robot', modes });
		await fireEvent.click(screen.getByRole('button', { name: /Hallway/ }));
		expect(callEntityService).toHaveBeenCalledWith(
			'input_button',
			'press',
			'input_button.clean_hallway'
		);
	});
});
