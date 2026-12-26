<script lang="ts">
	import { prefersReducedMotion } from 'svelte/motion';
	import { fade } from 'svelte/transition';
	import type { Media } from '../../types';
	import Icon from '../../ui/Icon.svelte';
	import { shownOnceThere } from '../../ui/marks';
	import { dither, tweaks, type Tweaks } from './dither';

	// A picture or a video that was uploaded, and at the bottom of it where it leads, if it
	// leads anywhere. Without onchange it's only for looking at.
	let {
		tile,
		leading,
		onchange,
		onclose,
		onupload
	}: {
		tile: Media & { id: string; icon?: string };
		// Whether where it leads is being written.
		leading: boolean;
		onchange?: (words: Partial<Media> & { icon?: string }) => void;
		onclose: () => void;
		// Takes an upload, and gives its address.
		onupload?: (file: File) => Promise<string>;
	} = $props();
	const { picture, to, icon, dots } = $derived(tile);
	// Each on its own, so that it's only drawn again when one of them changes.
	const { variance, vibrancy } = $derived(tile.tweaks ?? {});
	const url = $derived(to ? new URL(to) : undefined);

	// What's gone wrong, for a while, or what's going on.
	let said = $state('');
	let timer: ReturnType<typeof setTimeout>;
	function say(text: string, lasting = false) {
		said = text;
		clearTimeout(timer);
		if (!lasting) timer = setTimeout(() => (said = ''), 5000);
	}

	function save(event: SubmitEvent & { currentTarget: HTMLFormElement }) {
		event.preventDefault();
		const text = String(new FormData(event.currentTarget).get('to')).trim();
		const found = URL.parse(/^[a-z]+:/i.test(text) ? text : `https://${text}`);
		const good = found?.protocol === 'https:' && found.hostname.includes('.');
		if (text && !good) return say('That isn’t a link.');
		onchange?.({ to: good ? found.href : undefined, icon: undefined });
		onclose();
	}

	// Whether this browser can show it, as it's no use uploading one that it can't.
	async function works(file: File) {
		if (!file.type.startsWith('video/'))
			return createImageBitmap(file).then(
				(image) => {
					image.close();
					return true;
				},
				() => false
			);
		const src = URL.createObjectURL(file);
		const works = await new Promise<boolean>((done) => {
			const video = Object.assign(document.createElement('video'), { muted: true, src });
			video.onloadedmetadata = () => done(video.videoWidth > 0);
			video.onerror = () => done(false);
			setTimeout(done, 10_000, false);
		});
		URL.revokeObjectURL(src);
		return works;
	}
	let over = $state(false);
	async function choose(files?: FileList | null) {
		over = false;
		const file = files?.[0];
		if (!file) return;
		say('Uploading…', true);
		try {
			if (!(await works(file))) return say('Your browser can’t show that file.');
			onchange?.({ picture: await onupload!(file) });
			say('');
		} catch ({ message }: any) {
			say(message);
		}
	}

	// The picture or video itself, once there's something of it to draw.
	let source = $state.raw<HTMLImageElement | HTMLVideoElement>();
	function look(image: HTMLImageElement) {
		source = undefined;
		image.decode().then(
			() => image.isConnected && (source = image),
			() => {}
		);
	}
	// It plays for as long as it can be seen.
	function play(video: HTMLVideoElement) {
		const still = prefersReducedMotion.current;
		let seen = false;
		const update = () => {
			if (still || !seen || document.hidden) video.pause();
			else video.play().catch(() => {});
		};
		const watch = new IntersectionObserver(([{ isIntersecting }]) => {
			seen = isIntersecting;
			update();
		});
		watch.observe(video);
		document.addEventListener('visibilitychange', update);
		const ready = () => (source = video);
		source = undefined;
		if (video.readyState > 1) ready();
		else video.addEventListener('loadeddata', ready);
		return () => {
			watch.disconnect();
			document.removeEventListener('visibilitychange', update);
			video.removeEventListener('loadeddata', ready);
		};
	}

	let [width, height] = $state([0, 0]);
	function draw(canvas: HTMLCanvasElement) {
		const from = source!;
		const scale = devicePixelRatio;
		const size = { width: Math.round(width * scale), height: Math.round(height * scale), scale };
		const changed = { variance, vibrancy };
		dither(from, canvas, size, changed);
		if (!('videoWidth' in from)) return;
		// Up to twenty times a second, and no more than a third of the time goes on it.
		let [next, rest] = [0, 0];
		const again = () => (next = from.requestVideoFrameCallback(frame));
		function frame() {
			const now = performance.now();
			if (now >= rest) {
				dither(from, canvas, size, changed);
				rest = now + Math.max(45, 3 * (performance.now() - now));
			}
			again();
		}
		again();
		return () => from.cancelVideoFrameCallback(next);
	}

	function tweak(what: keyof Tweaks, n: number) {
		const now = { ...tile.tweaks, [what]: n };
		if (n === tweaks[what].usual) delete now[what];
		onchange?.({ tweaks: Object.keys(now).length ? now : undefined });
	}
</script>

<section bind:clientWidth={width} bind:clientHeight={height}>
	{#if onchange}
		<!-- Once there's something here, one of the tile's buttons opens it instead. -->
		<label
			class="upload"
			class:over
			hidden={!!picture}
			ondragover={(event) => {
				event.preventDefault();
				over = true;
			}}
			ondragleave={() => (over = false)}
			ondrop={(event) => {
				event.preventDefault();
				choose(event.dataTransfer?.files);
			}}
		>
			<Icon name="upload" />
			<span role="status">{said || 'Upload a picture or video'}</span>
			<input
				id="file-{tile.id}"
				type="file"
				accept="image/png,image/jpeg,image/webp,video/mp4,video/webm"
				onchange={({ currentTarget }) => {
					choose(currentTarget.files).then(() => (currentTarget.value = ''));
				}}
			/>
		</label>
	{/if}
	{#if picture}
		{#key picture}
			{#if /\.(mp4|webm)$/.test(picture)}
				<!-- From a moment in, as Safari shows nothing of one that hasn't started. -->
				<video class="picture" class:dots src="{picture}#t=0.001" muted loop playsinline preload="auto" {@attach play}></video>
			{:else}
				<img class="picture" class:dots src={picture} alt="" {@attach look} />
			{/if}
		{/key}
		{#if dots && source && width}
			<canvas class="picture" {@attach draw}></canvas>
		{/if}
		<div class="foot">
			{#if said}<p class="bubble" role="status" transition:fade={{ duration: 150 }}>{said}</p>{/if}
			{#if dots && onchange}
				<div class="tweaks bubble">
					{#each Object.entries(tweaks) as [what, { name, usual, ...range }]}
						{@const n = tile.tweaks?.[what as keyof Tweaks] ?? usual}
						<label style="--at: {(n - range.min) / (range.max - range.min)}">
							{name}
							<input
								type="range"
								{...range}
								value={n}
								oninput={({ currentTarget }) => tweak(what as keyof Tweaks, currentTarget.valueAsNumber)}
							/>
						</label>
					{/each}
				</div>
			{/if}
			{#if leading}
				<form class="bubble" id="to-{tile.id}" onsubmit={save}>
					<input
						name="to"
						aria-label="Where it leads"
						placeholder="Link to somewhere"
						autocomplete="off"
						value={to ?? ''}
						onkeydown={({ key }) => key === 'Escape' && onclose()}
						{@attach (input) => {
							input.focus({ preventScroll: true });
							input.select();
						}}
					/>
				</form>
			{:else if url}
				<a class="bubble" href={to} title={to} target="_blank" rel="noopener noreferrer">
					<!-- Where the site usually has it, if that isn't known. -->
					{#key url.origin}
						<img
							src={icon ?? `${url.origin}/favicon.ico`}
							alt=""
							referrerpolicy="no-referrer"
							hidden={!icon}
							{@attach shownOnceThere}
						/>
					{/key}
					<span>{url.hostname.replace(/^www\./, '')}</span>
				</a>
			{/if}
		</div>
	{/if}
</section>

<style>
	/* Fills its tile, whose page sets the colours. */
	section {
		position: relative;
		height: 100%;
	}
	[hidden] {
		display: none !important;
	}
	/* It's only seen as it's drawn over it, from the start. */
	.dots {
		opacity: 0;
	}
	.upload {
		position: absolute;
		inset: 0;
		display: grid;
		place-content: center;
		justify-items: center;
		gap: 10px;
		padding: 16px;
		font-weight: 500;
		text-align: center;
		text-wrap: balance;
		transition: background 0.2s;
	}
	.upload:is(:hover, .over) {
		background: var(--fill);
	}
	.upload:has(:focus-visible) {
		border-radius: 32px;
		box-shadow: inset 0 0 0 2px var(--blue);
	}
	.upload > :global(.icon) {
		width: 24px;
		height: 24px;
		color: var(--grey);
		transition: scale 0.35s var(--spring);
	}
	.upload:is(:hover, .over) > :global(.icon) {
		scale: 1.2;
	}
	.upload > * {
		pointer-events: none;
	}
	[type='file'] {
		position: absolute;
		opacity: 0;
	}
	.picture {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}

	/* One above another along the bottom, clear of the marks that the tile's resized by. */
	.foot {
		position: absolute;
		inset: auto 20px 20px;
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		justify-items: center;
		gap: 8px;
	}
	p {
		margin: 0;
		padding: 7px 14px;
		border-radius: 16px;
		color: var(--grey);
		font: 400 var(--small);
	}
	form,
	a {
		display: flex;
		align-items: center;
		gap: 8px;
		box-sizing: border-box;
		max-width: 100%;
		height: 32px;
		padding: 0 14px;
		color: inherit;
		font: 500 var(--small);
		text-decoration: none;
		transition: scale 0.35s var(--spring);
	}
	a:hover {
		scale: 1.05;
	}
	a img {
		width: 16px;
		height: 16px;
		border-radius: 4px;
	}
	a span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	form {
		width: 320px;
	}
	form input {
		width: 100%;
	}
	.tweaks {
		display: flex;
		flex-wrap: wrap;
		gap: 4px;
		box-sizing: border-box;
		width: 100%;
		max-width: 320px;
		padding: 4px;
		border-radius: 16px;
		cursor: default;
		transition: 0.35s var(--spring);
	}
	:global(.tile):not(:hover) .tweaks:not(:has(:focus-visible, :active)) {
		opacity: 0;
		translate: 0 10px;
		scale: 0.9;
		transition: 0.15s 0.1s;
	}
	/* A groove that fills up, a little past where it's going and back. */
	.tweaks label {
		position: relative;
		z-index: 0;
		flex: 1;
		min-width: max-content;
		box-sizing: border-box;
		padding: 3px 10px;
		border-radius: 99px;
		background: var(--fill);
		overflow: hidden;
		font: 500 var(--small);
		white-space: nowrap;
	}
	.tweaks label:has(:focus-visible) {
		outline: 2px solid var(--blue);
	}
	.tweaks label::before {
		content: '';
		position: absolute;
		z-index: -1;
		inset: 0 auto 0 0;
		width: calc(24px + var(--at) * (100% - 24px));
		border-radius: 99px;
		background: color-mix(in srgb, var(--blue) 22%, var(--bg));
		transition: width 0.35s var(--spring);
	}
	[type='range'] {
		position: absolute;
		inset: 0;
		width: 100%;
		opacity: 0;
		cursor: ew-resize;
	}
	/* Smaller than that a phone zooms in to it. */
	@media (hover: none) {
		form input {
			font-size: 16px;
		}
	}
	@media (max-width: 860px), (hover: none) {
		.tweaks {
			display: none;
		}
	}
	/* There it's as wide as the window, and as tall as that makes it. */
	@container page (max-width: 860px) {
		:global(.flow) section {
			aspect-ratio: var(--w) / var(--h);
		}
	}
</style>
