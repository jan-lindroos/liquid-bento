<script lang="ts">
	import { untrack } from 'svelte';
	import { beforeNavigate, invalidateAll } from '$app/navigation';
	import Bento from '$lib/page/Bento.svelte';
	import { saver, upload } from '$lib/send';
	import type { View } from '$lib/types';
	import Choice from '$lib/ui/Choice.svelte';
	import Icon from '$lib/ui/Icon.svelte';
	import Calendars from './Calendars.svelte';
	import Pages from './Pages.svelte';

	// A page with all there is to change it by, which only its owner gets.
	let { data, manage }: { data: View; manage: NonNullable<View['manage']> } = $props();
	const { id, today, dates } = $derived(data);
	const { address } = $derived(manage);
	const main = $derived(id === 'home');
	// With this one as it's being changed.
	const pages = $derived(manage.pages.map((page) => (page.id === id ? { ...page, ...settings } : page)));

	let settings = $state(untrack(() => manage.settings));
	let tiles = $state.raw(untrack(() => data.tiles));

	// The layout that's being arranged.
	let layout = $state<'Desktop' | 'Mobile'>('Desktop');

	// Only for what goes wrong, with a setting or with a tile.
	let failed = $state('');
	let problem = $state('');
	const { send, soon, flush } = saver(
		() => `/shared/settings?magic=${id}`,
		() => settings,
		(text) => (failed = text)
	);
	beforeNavigate(flush);

	let copied = $state(false);
	async function copy() {
		await navigator.clipboard.writeText(address);
		copied = true;
		setTimeout(() => (copied = false), 1500);
	}

	// A favicon is kept small and square, whatever picture it's from.
	async function choose(file?: File) {
		if (!file) return;
		const picture = new Image();
		picture.src = URL.createObjectURL(file);
		try {
			await picture.decode();
			const canvas = Object.assign(document.createElement('canvas'), { width: 128, height: 128 });
			const scale = 128 / Math.max(picture.width, picture.height);
			const [width, height] = [picture.width * scale, picture.height * scale];
			canvas.getContext('2d')!.drawImage(picture, (128 - width) / 2, (128 - height) / 2, width, height);
			const small = await new Promise<Blob | null>((done) => canvas.toBlob(done));
			await dress(await upload(`/shared/live?magic=${id}`, small!));
		} catch {
			failed = 'That picture didn’t work.';
		} finally {
			URL.revokeObjectURL(picture.src);
		}
	}
	async function dress(favicon?: string) {
		settings.favicon = favicon;
		await send();
		invalidateAll();
	}
</script>

<svelte:head>
	<title>{settings.name || 'No name'}</title>
</svelte:head>
<svelte:window onpagehide={flush} />

<Bento {id} bind:tiles {today} {dates} owner phone={layout === 'Mobile'} bind:problem>
	{#snippet settings(id)}<Calendars path="/shared/calendar?magic={data.id}&tile={id}" free={tiles.find((one) => one.id === id)?.free} />{/snippet}
</Bento>

<Pages {pages} current={id} onproblem={(text) => (failed = text)} />
<div class="manage">
	<span role="status">{failed || problem}</span>
	<div class="bubble">
		<div class="layout">
			<Choice options={['Desktop', 'Mobile'] as const} value={layout} onchoose={(to) => (layout = to)}>
				{#snippet children(to)}{to}{/snippet}
			</Choice>
		</div>
		<button popovertarget="settings" aria-label="Settings" title="Settings"><Icon name="settings" /></button>
		<button popovertarget="pages" aria-label="Pages" title="Pages"><Icon name="pages" /></button>
	</div>
</div>

{#snippet toggle(name: string, on: boolean, set: (on: boolean) => void)}
	<label class="row">
		{name}
		<input
			type="checkbox"
			role="switch"
			checked={on}
			onchange={({ currentTarget }) => {
				set(currentTarget.checked);
				send();
			}}
		/>
	</label>
{/snippet}

<div class="popup" popover id="settings">
	<h3>Name</h3>
	<input
		class="row field"
		aria-label="Name"
		placeholder={main ? 'Name of the site' : 'Name'}
		bind:value={settings.name}
		oninput={soon}
	/>
	<label class="row favicon">
		Favicon
		<input
			type="file"
			accept="image/*"
			onchange={({ currentTarget }) => {
				choose(currentTarget.files?.[0]);
				currentTarget.value = '';
			}}
		/>
		{#if settings.favicon}
			<button class="bead" aria-label="Remove the favicon" title="Remove" onclick={() => dress()}>
				<Icon name="close" />
			</button>
		{/if}
		<span class="face" title="Choose a picture">
			<img src={settings.favicon ?? '/favicon.svg'} alt="" />
			<Icon name="edit" />
		</span>
	</label>
	<h3>Sharing</h3>
	<div class="row link">
		<span>{address.replace(/^https?:\/\//, '')}</span>
		<button class="bead" aria-label="Copy the link" title="Copy the link" onclick={copy}>
			<Icon name={copied ? 'tick' : 'copy'} />
		</button>
	</div>
	{#if !main}
		{@render toggle('Link works', !settings.off, (on) => (settings.off = !on))}
		{@render toggle('Visitors can edit', !settings.fixed, (on) => (settings.fixed = !on))}
	{/if}
</div>

<style>
	/* Out of its button, which is the last but one in the bar. */
	#settings {
		transform-origin: calc(50% + 57px) 100%;
	}
	@media (max-width: 860px) {
		#settings {
			transform-origin: calc(50% - 22px) 100%;
		}
	}
	/* It floats above the tiles in the middle, level with the line at the bottom of every page,
	   which makes way for it. On a phone it's under the line. */
	.manage {
		--high: 38px;
		position: fixed;
		z-index: 5;
		inset: auto 0 14px;
		width: fit-content;
		margin: auto;
	}
	@media (max-width: 860px) {
		:global(body:has(.manage)) {
			--footer: 106px;
		}
		.manage {
			--high: 44px;
			bottom: 16px;
		}
	}
	/* What's in it is as far from its edge all round. */
	.bubble {
		display: flex;
		align-items: center;
		height: var(--high);
		transition: scale 0.35s var(--spring);
	}
	.bubble > button {
		display: flex;
		align-items: center;
		justify-content: center;
		min-width: calc(var(--high) - 6px);
		height: calc(var(--high) - 6px);
		margin: 3px;
		border-radius: 99px;
		transition: background 0.2s;
	}
	.bubble > button > :global(.icon) {
		width: 17px;
		height: 17px;
		color: var(--grey);
		transition: color 0.2s;
	}
	/* While what it opens is open it's as the chosen one beside it is. */
	:global(body:has(#pages:popover-open)) [popovertarget='pages'],
	:global(body:has(#settings:popover-open)) [popovertarget='settings'],
	.bubble > button:hover {
		background: var(--line);
	}
	:global(body:has(#pages:popover-open)) [popovertarget='pages'] > :global(.icon),
	:global(body:has(#settings:popover-open)) [popovertarget='settings'] > :global(.icon),
	.bubble > button:hover > :global(.icon) {
		color: var(--ink);
	}
	/* Pressed, it spreads as a drop does. */
	.bubble:has(> button:active) {
		scale: 1.05 1.02;
	}
	/* The bubble is its groove, and the drop's the grey one here. */
	.layout {
		--fill: transparent;
		--bg: var(--line);
		--raised: none;
		margin-right: -4px;
	}
	.layout :global(button) {
		padding: 7px 12px;
	}
	/* There it's only ever the one for phones. */
	@media (max-width: 860px) {
		.layout {
			display: none;
		}
	}
	/* Beside it, so that it stays in the middle. */
	[role='status'] {
		position: absolute;
		top: 50%;
		left: calc(100% + 12px);
		width: max-content;
		max-width: calc(50vw - 50% - 28px);
		translate: 0 -50%;
		color: var(--red);
		font: 400 var(--small);
	}

	.row > :global(:last-child) {
		flex: none;
		margin-left: auto;
	}
	.favicon input {
		position: absolute;
		opacity: 0;
		pointer-events: none;
	}
	.favicon .bead {
		margin-left: auto;
	}
	.face {
		position: relative;
		border-radius: 4px;
		overflow: hidden;
		transition: scale 0.35s var(--spring);
	}
	.face img {
		display: block;
		width: 18px;
		height: 18px;
		object-fit: contain;
	}
	.face :global(.icon) {
		position: absolute;
		inset: 0;
		box-sizing: border-box;
		width: 18px;
		height: 18px;
		padding: 3px;
		background: rgb(0 0 0 / 0.5);
		color: var(--bg);
		opacity: 0;
		transition: opacity 0.2s;
	}
	/* The x has something else to say. */
	.favicon:hover:not(:has(.bead:hover)) .face {
		scale: 1.25;
	}
	.favicon:hover:not(:has(.bead:hover)) .face :global(.icon) {
		opacity: 1;
	}
	.favicon :focus-visible ~ .face {
		outline: 2px solid var(--blue);
		outline-offset: 3px;
	}
	.favicon .bead + .face {
		margin-left: 0;
	}
	.link span {
		overflow: hidden;
		color: var(--grey);
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	/* In the middle of it is that of the favicon. */
	.link button {
		margin-right: -4px;
	}
</style>
