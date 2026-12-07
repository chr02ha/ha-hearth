<script lang="ts">
	import { onMount } from 'svelte';
	import { connection } from '$lib/core/ha/connection';
	import { states } from '$lib/core/ha/entities';
	import { lang } from '$lib/core/i18n';
	import { hearthEditMode } from './store';

	let {
		entity,
		stream = false,
		controls = false,
		fit = 'cover'
	}: {
		entity: string;
		stream?: boolean;
		controls?: boolean;
		/** cover crops the picture to 16:9; contain takes the picture's own shape and shows all of it */
		fit?: 'cover' | 'contain';
	} = $props();
	let video = $state<HTMLVideoElement>();
	let playing = $state(false);
	let failed = $state(false);
	let attempt = $state(0);
	let refreshed = $state(0);
	let pictureSize = $state<{ entity: string; width: number; height: number }>();
	const shape = $derived(
		fit === 'contain' && pictureSize?.entity === entity ? pictureSize : undefined
	);

	function measure(width: number, height: number) {
		if (width > 0 && height > 0) pictureSize = { entity, width, height };
	}
	const picture = $derived($states?.[entity]?.attributes?.entity_picture as string | undefined);
	const poster = $derived(
		picture ? `${picture}${picture.includes('?') ? '&' : '?'}t=${refreshed}` : undefined
	);
	onMount(() => {
		const timer = setInterval(() => (refreshed = Date.now()), 30_000);
		return () => clearInterval(timer);
	});
	$effect(() => {
		const target = video;
		const conn = $connection;
		const id = entity;
		void attempt;
		playing = false;
		failed = false;
		if (!target || !conn || !stream || $hearthEditMode) return;
		const controller = new AbortController();
		void import('$lib/core/ha/camera')
			.then(({ playCamera }) =>
				playCamera(conn, target, id, controller.signal, () => {
					playing = false;
					failed = true;
				})
			)
			.catch(() => {
				if (!controller.signal.aborted) failed = true;
			});
		return () => controller.abort();
	});
</script>

<!-- video controls scrub sideways; a page swipe must not start here -->
<div
	class="player"
	class:contain={fit === 'contain'}
	style:aspect-ratio={shape ? `${shape.width} / ${shape.height}` : undefined}
	style:--camera-ratio={shape ? shape.width / shape.height : undefined}
	data-no-swipe
>
	{#if poster && !playing}
		<img
			src={poster}
			alt=""
			onload={(event) => {
				const image = event.currentTarget as HTMLImageElement;
				measure(image.naturalWidth, image.naturalHeight);
			}}
		/>
	{/if}
	<video
		bind:this={video}
		class:playing
		muted
		autoplay
		playsinline
		{controls}
		onloadedmetadata={(event) =>
			measure(event.currentTarget.videoWidth, event.currentTarget.videoHeight)}
		onplaying={() => (playing = true)}
		onerror={() => {
			playing = false;
			failed = true;
		}}
	></video>
	{#if failed}
		<button type="button" onclick={() => (attempt += 1)}>{$lang('hearth_retry')}</button>
	{:else if !poster && !playing}
		<span>{$lang('hearth_image_unavailable')}</span>
	{/if}
</div>

<style>
	.player {
		position: relative;
		aspect-ratio: 16 / 9;
		background: var(--h-bg-1);
	}
	img,
	video {
		position: absolute;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	/*
	 * As wide as the room allows in the picture's own shape: the width limit,
	 * or the width the picture has at the height limit, whichever is less.
	 */
	.contain {
		width: min(
			var(--camera-max-width, 100%),
			var(--camera-max-height, calc(70 * var(--h-dvh))) * var(--camera-ratio, 1.7778)
		);
		margin-inline: auto;
		border-radius: var(--h-radius-sm);
		overflow: hidden;
	}
	.contain img,
	.contain video {
		object-fit: contain;
	}
	video {
		visibility: hidden;
	}
	video.playing {
		visibility: visible;
	}
	button,
	span {
		position: absolute;
		bottom: 12px;
		left: 12px;
		color: var(--h-text-2);
		font: inherit;
		font-size: var(--h-type-body);
	}
	button {
		padding: 8px 12px;
		background: var(--h-sheet-0);
		border: 1px solid var(--h-text-6);
		border-radius: var(--h-radius-xs);
		cursor: pointer;
	}
</style>
