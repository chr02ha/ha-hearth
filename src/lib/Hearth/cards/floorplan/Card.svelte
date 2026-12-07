<script lang="ts">
	import { lang } from '$lib/core/i18n';
	import { states, entityActive, entityControllable } from '$lib/core/ha/entities';
	import { runSurfaceAction } from '../../actions';
	import { getHearthInteractionMode } from '../../interaction';
	import type { FloorplanCard } from './descriptor';
	import EmptyState from '../../EmptyState.svelte';
	import Icon from '../../Icon.svelte';

	let { card }: { card: FloorplanCard } = $props();
	const preview = getHearthInteractionMode() === 'preview';
	let imageFailed = $state(false);
	let selectedFloor = $state(0);
	let floors = $derived(
		card.floors ??
			(card.image ? [{ name: card.title, image: card.image, hotspots: card.hotspots }] : [])
	);
	let floor = $derived(floors[selectedFloor]);

	$effect(() => {
		if (selectedFloor >= floors.length) selectedFloor = 0;
		imageFailed = false;
	});

	function toggle(entityId: string) {
		if (preview) return;
		const entity = $states?.[entityId];
		runSurfaceAction(undefined, {
			entity: entityId,
			name:
				floor?.hotspots?.find((hotspot) => hotspot.entity === entityId)?.label ??
				entity?.attributes?.friendly_name,
			fallback: () => {},
			fallbackToggles: true
		});
	}
</script>

<section class="floorplan-card" aria-label={card.title ?? 'Floor plan'}>
	{#if card.title}<h2>{card.title}</h2>{/if}
	{#if floors.length > 1}
		<div
			class="floor-switch"
			role="group"
			aria-label={card.title ??
				floors.map((option, index) => option.name ?? `Floor ${index + 1}`).join(', ')}
		>
			{#each floors as option, index (`${index}-${option.name ?? ''}`)}
				<button
					type="button"
					class:chosen={index === selectedFloor}
					aria-pressed={index === selectedFloor}
					onclick={() => {
						selectedFloor = index;
						imageFailed = false;
					}}
				>
					{option.name ?? `Floor ${index + 1}`}
				</button>
			{/each}
		</div>
	{/if}
	{#if !floor?.image || imageFailed}
		<EmptyState text={$lang('hearth_image_unavailable')} />
	{:else}
		<div class="plan">
			<img
				src={floor.image}
				alt={floor.name ?? card.title ?? 'Floor plan'}
				onerror={() => (imageFailed = true)}
			/>
			{#each floor.hotspots ?? [] as hotspot, index (`${hotspot.entity}-${index}`)}
				{@const entity = $states?.[hotspot.entity]}
				{@const active = entityActive(hotspot.entity, entity)}
				<button
					type="button"
					class="hotspot"
					class:active
					class:unavailable={!entity || entity.state === 'unavailable'}
					style:left="{hotspot.x}%"
					style:top="{hotspot.y}%"
					aria-label={`${hotspot.label ?? entity?.attributes?.friendly_name ?? hotspot.entity}: ${entity?.state ?? 'unknown'}`}
					disabled={!entityControllable(entity) || preview}
					onclick={() => toggle(hotspot.entity)}
				>
					<span class="icon"
						><Icon name={hotspot.icon ?? 'lightbulb'} size={21} fill={active} /></span
					>
					<span class="copy">
						<span class="label"
							>{hotspot.label ?? entity?.attributes?.friendly_name ?? hotspot.entity}</span
						>
						<span class="state">{entity?.state ?? 'unknown'}</span>
					</span>
				</button>
			{/each}
		</div>
	{/if}
</section>

<style>
	.floorplan-card {
		min-width: 0;
		width: 100%;
	}
	h2 {
		margin: 0 0 10px;
		color: var(--h-text-2);
		font-size: var(--h-type-title);
		font-weight: 600;
	}
	.floor-switch {
		display: flex;
		flex-wrap: wrap;
		gap: 8px;
		margin-bottom: 12px;
	}
	.floor-switch button {
		min-height: 44px;
		padding: 8px 18px;
		border: 1px solid rgb(var(--h-line-rgb) / 0.2);
		border-radius: 999px;
		background: var(--h-inset);
		color: var(--h-text-3);
		font: inherit;
		cursor: pointer;
	}
	.floor-switch button.chosen {
		color: var(--h-accent-dim-text);
		border-color: rgb(var(--h-accent-rgb) / 0.7);
		background: rgb(var(--h-accent-rgb) / 0.17);
	}
	.plan {
		position: relative;
		display: grid;
		place-items: center;
		overflow: hidden;
		border-radius: var(--h-radius-card);
		background: var(--h-inset);
	}
	.plan > img {
		display: block;
		width: 100%;
		height: auto;
		max-height: min(calc(68 * var(--h-dvh)), 780px);
		object-fit: contain;
	}
	.hotspot {
		position: absolute;
		transform: translate(-50%, -50%);
		display: flex;
		align-items: center;
		gap: 8px;
		max-width: min(220px, 42vw);
		min-height: 48px;
		padding: 6px 12px 6px 7px;
		color: var(--h-text-2);
		text-align: left;
		border: 1px solid rgb(var(--h-line-rgb) / 0.2);
		border-radius: 999px;
		background: rgb(var(--h-surface-rgb) / 0.92);
		backdrop-filter: blur(12px);
		box-shadow: var(--h-card-shadow);
		cursor: pointer;
	}
	.hotspot.active {
		border-color: rgb(var(--h-accent-rgb) / 0.75);
		background: rgb(var(--h-accent-rgb) / 0.2);
	}
	.hotspot:disabled {
		cursor: default;
	}
	.hotspot.unavailable {
		opacity: 0.58;
	}
	.icon {
		display: grid;
		flex: 0 0 34px;
		width: 34px;
		height: 34px;
		place-items: center;
		border-radius: 50%;
		color: var(--h-text-3);
		background: rgb(var(--h-line-rgb) / 0.09);
	}
	.active .icon {
		color: var(--h-accent-dim-text);
		background: rgb(var(--h-accent-rgb) / 0.22);
	}
	.copy {
		display: grid;
		min-width: 0;
		gap: 1px;
	}
	.label {
		overflow: hidden;
		font-size: var(--h-type-small);
		font-weight: 600;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.state {
		color: var(--h-text-4);
		font-size: var(--h-type-tiny);
		text-transform: capitalize;
	}
	@media (max-width: 760px) {
		.hotspot {
			min-height: 42px;
			gap: 5px;
			padding-right: 8px;
		}
		.icon {
			flex-basis: 30px;
			width: 30px;
			height: 30px;
		}
		.state {
			display: none;
		}
	}
</style>
