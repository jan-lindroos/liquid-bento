<script lang="ts">
	import { onDestroy, onMount, untrack } from 'svelte';
	import { fly, slide } from 'svelte/transition';
	import { add, today } from '$lib/days';
	import { ask, saver } from '$lib/send';
	import { newId } from '$lib/tiles/clean';
	import type { Collected, Free, Range, Settings } from '$lib/types';
	import Choice from '$lib/ui/Choice.svelte';
	import { colours, paint } from '$lib/ui/colours';
	import Days from '$lib/ui/Days.svelte';
	import Delete from '$lib/ui/Delete.svelte';
	import Icon from '$lib/ui/Icon.svelte';

	// The settings of a calendar tile, beside it: the calendars that the owner's put together
	// for it, each from any number of others, and how much is shown of them. A heatmap has only
	// its days, and the people who've put themselves in it.
	let { free = [], ...props }: { path: string; free?: Free[] } = $props();
	const path = untrack(() => props.path);

	// With what the calendars at each address call themselves.
	let all = $state<Settings & { names: Record<string, string | undefined> }>();
	// The calendar that's gone into, or new to add one.
	let at = $state('');
	const calendar = $derived(all?.calendars.find(({ id }) => id === at));
	let problem = $state('');
	const { send, soon, flush } = saver(
		() => path,
		() => all,
		(text) => (problem = text)
	);
	onMount(async () => {
		const answer = await fetch(path).catch(() => undefined);
		if (!answer?.ok) return (problem = 'The settings can’t be read just now.');
		all = await answer.json();
	});
	onDestroy(flush);
	function go(to = '') {
		problem = changing = '';
		at = to;
	}

	const names = { off: 'Off', busy: 'Busy', details: 'Details' } as const;
	const hows = Object.keys(names) as Collected['show'][];
	const means = {
		off: 'It isn’t on this page.',
		busy: 'Others only see when you’re busy.',
		details: 'Others see titles and who’s invited.'
	};

	// The days of a heatmap, a week from today until they're chosen.
	let range: Range | undefined;
	function span(from: string, to: string) {
		all!.heatmap = range = { from, to };
		send();
	}
	async function forget(id: string) {
		const answer = await fetch(`${path.replace('/calendar', '/times')}&person=${id}`, { method: 'DELETE' }).catch(() => undefined);
		problem = answer?.ok ? '' : 'Not taken out. Try again.';
	}

	function make(name = '', from: string[] = []) {
		const id = newId();
		const taken = all!.calendars.map(({ colour }) => colour);
		const colour = Object.keys(colours).find((one) => !taken.includes(one)) ?? 'stone';
		all!.calendars.push({ id, name, colour, from, show: 'busy' });
		go(id);
		send();
	}

	function remove(id: string) {
		all!.calendars = all!.calendars.filter((one) => one.id !== id);
		send();
	}

	// Adds a calendar by its address, to one that's here, there in place of another, or as a new
	// one.
	let looking = $state(false);
	// The address that's being changed, or new to add one.
	let changing = $state('');
	async function find(address: string, into?: Collected, instead?: string) {
		if (!address.trim() || looking) return;
		looking = true;
		problem = '';
		try {
			const found = await ask<{ address: string; name?: string }>(path, address);
			all!.names[found.address] = found.name;
			if (!into) make(found.name, [found.address]);
			else if (into.from.includes(found.address)) {
				if (found.address !== instead) throw new Error('That one’s already here.');
			} else {
				if (instead) into.from = into.from.map((one) => (one === instead ? found.address : one));
				else into.from.push(found.address);
				send();
			}
			changing = '';
		} catch (what) {
			problem = (what as Error).message;
		} finally {
			looking = false;
		}
	}
</script>

<svelte:window onpagehide={flush} />

{#snippet back()}
	<button class="bead" aria-label="Back to the calendars" title="Back" onclick={() => go()}><Icon name="left" /></button>
{/snippet}
{#snippet address(label: string, into?: Collected, from = '')}
	<!-- svelte-ignore a11y_autofocus -->
	<input
		class="field"
		class:looking
		aria-label={label}
		placeholder="iCal address"
		autocomplete="off"
		spellcheck="false"
		value={from}
		autofocus
		onfocus={({ currentTarget }) => currentTarget.select()}
		onchange={({ currentTarget }) => find(currentTarget.value, into, from)}
		onblur={({ currentTarget }) => [from, ''].includes(currentTarget.value.trim()) && (changing = problem = '')}
		onkeydown={(event) => {
			if (event.key === 'Enter') event.currentTarget.blur();
			if (event.key !== 'Escape' || !into) return;
			// Only this is left, not all the settings.
			event.preventDefault();
			event.currentTarget.value = from;
			event.currentTarget.blur();
		}}
	/>
{/snippet}

<section>
	{#key at}
		<div in:fly={{ x: at ? 28 : -28, duration: 260 }}>
			{#if !all}
				<div class="row"></div>
			{:else if calendar}
				<header style={paint(calendar.colour)}>
					{@render back()}
					<input
						class="title"
						aria-label="Name"
						placeholder="Name"
						bind:value={() => calendar?.name, (name) => (calendar.name = name!)}
						oninput={soon}
						onkeydown={({ key }) => key === 'Enter' && go()}
						{@attach (input) => {
							if (!input.value) input.focus({ preventScroll: true });
						}}
					/>
				</header>
				<div class="colours">
					{#each Object.keys(colours) as colour}
						<label class="swatch" style={paint(colour)} title={colour}>
							<input
								type="radio"
								name="colour"
								value={colour}
								aria-label={colour}
								bind:group={calendar.colour}
								onchange={send}
							/>
						</label>
					{/each}
				</div>
				<Choice
					options={hows}
					value={calendar.show}
					label={(how) => names[how]}
					onchoose={(how) => {
						calendar.show = how;
						send();
					}}
				>
					{#snippet children(how)}{names[how]}{/snippet}
				</Choice>
				<p>{means[calendar.show]}</p>
				{#each calendar.from as from (from)}
					{@const name = all.names[from] || 'A calendar'}
					{#if changing === from}
						{@render address(`The iCal address of ${name}`, calendar, from)}
					{:else}
						<div class="row">
							<button class="change" title="Change its iCal address" onclick={() => (changing = from)}>
								<span>{name}</span><Icon name="edit" />
							</button>
							<Delete
								what={name}
								ondelete={() => {
									calendar.from = calendar.from.filter((one) => one !== from);
									send();
								}}
							/>
						</div>
					{/if}
				{/each}
				{#if changing === 'new'}
					{@render address('Another iCal address', calendar)}
				{:else}
					<button class="row off" onclick={() => (changing = 'new')}><Icon name="add" />New iCal address</button>
				{/if}
				<label class="field">
					Logo
					<input
						aria-label="Website to take the logo from"
						placeholder="example.com"
						bind:value={calendar.site}
						onchange={send}
					/>
				</label>
			{:else if at}
				<header>
					{@render back()}
					<h2>New calendar</h2>
				</header>
				<p>
					In Google Calendar it’s the secret address, under a calendar’s settings. In Apple’s and Outlook it’s the
					link you get by publishing a calendar.
				</p>
				{@render address('Its iCal address')}
			{:else}
				<div class="kind">
					<Choice
						options={['Events', 'Heatmap']}
						value={all.heatmap ? 'Heatmap' : 'Events'}
						onchoose={(name) => {
							if (name === 'Heatmap') return span(range?.from ?? today(), range?.to ?? add(today(), 6));
							all!.heatmap = undefined;
							send();
						}}
					/>
				</div>
				{#if all.heatmap}
					{@const { from, to } = all.heatmap}
					<Days {from} {to} most={31} onchoose={span} />
					{#each free as { id, name } (id)}
						<div class="row">
							<span>{name}</span>
							<Delete what={name} ondelete={() => forget(id)} />
						</div>
					{/each}
				{:else}
					{#each all.calendars as { id, name, colour, from, show } (id)}
						<div class="one" out:slide={{ duration: 240 }}>
							<button class="row" class:off={show === 'off'} style={paint(colour)} title="Change it" onclick={() => go(id)}>
								<span class="swatch"></span>
								<span>{name || 'No name'}</span>
								{#if show === 'off'}<small>Off</small>{:else if !from.length}<small>Empty</small>{/if}
							</button>
							<div class="end"><Delete what={name || 'No name'} ondelete={() => remove(id)} /></div>
						</div>
					{/each}
					<button class="row off" onclick={() => go('new')}><Icon name="add" />New calendar</button>
					<label class="field">
						Booking link
						<input placeholder="None" bind:value={all.reserve} onchange={send} />
					</label>
				{/if}
			{/if}
		</div>
	{/key}
	{#if problem}<p class="problem" role="status" transition:slide={{ duration: 200 }}>{problem}</p>{/if}
</section>

<style>
	h2 {
		margin: 0;
	}
	/* The way back is where a calendar's colour is in the list. */
	header {
		display: flex;
		align-items: center;
		gap: 5px;
		min-height: 32px;
		margin: 0 4px;
	}
	header h2:first-child {
		margin-left: 6px;
	}
	.title {
		flex: 1;
		min-width: 0;
		font-size: 15px;
		font-weight: 600;
		line-height: 20px;
		text-overflow: ellipsis;
	}
	button.row {
		font-weight: 500;
	}
	:is(button.row, .row:has(.change)):hover {
		background: var(--fill);
	}
	.row > span:not(.swatch) {
		flex: 1;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.row > :global(.icon) {
		width: 14px;
		margin: 0 -1px;
	}
	/* What it's deleted by is under the one above. */
	.row > :global(.delete) {
		margin-right: -7px;
	}
	/* Its name is what it's changed by, up to what it's deleted by. */
	.change {
		flex: 1;
		display: flex;
		align-items: center;
		gap: 8px;
		min-width: 0;
		min-height: inherit;
		text-align: left;
	}
	.change span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.change > :global(.icon) {
		width: 13px;
		height: 13px;
		color: var(--grey);
	}
	@media (hover: hover) {
		.row:not(:hover) .change:not(:focus-visible) > :global(.icon) {
			opacity: 0;
		}
	}
	.looking {
		opacity: 0.5;
	}
	.kind {
		margin-bottom: 4px;
	}
	small {
		font-size: 14px;
		font-weight: 400;
	}
	.off .swatch {
		opacity: 0.35;
	}
	.field {
		display: flex;
		align-items: center;
		gap: 8px;
		box-sizing: border-box;
		width: 100%;
		min-height: 32px;
		margin-top: 4px;
		padding: 0 10px;
		border-radius: 16px;
		background: var(--fill);
		color: var(--grey);
		text-overflow: ellipsis;
		white-space: nowrap;
		transition: background 0.15s;
	}
	/* In place of a row. */
	input.field {
		margin-top: 0;
	}
	.field input {
		flex: 1;
		min-width: 0;
		text-overflow: ellipsis;
	}
	.field ::selection,
	.field::selection {
		background: var(--mark);
	}
	.field:is(:focus, :focus-within) {
		background: var(--line);
	}
	input {
		color: var(--ink);
	}
	.colours {
		display: flex;
		justify-content: space-between;
		padding: 4px 10px 8px;
	}
	.colours .swatch {
		position: relative;
		width: 18px;
		height: 18px;
		cursor: pointer;
		transition: 0.35s var(--spring);
		transition-property: box-shadow, scale;
	}
	.colours .swatch::after {
		content: '';
		position: absolute;
		inset: -10px -4px;
	}
	.colours .swatch:hover {
		scale: 1.12;
	}
	.colours .swatch:has(:checked) {
		box-shadow:
			0 0 0 2.5px var(--bg),
			0 0 0 4.5px var(--to);
		scale: 0.9;
	}
	.colours .swatch:has(:focus-visible) {
		outline: 2px solid var(--blue);
		outline-offset: 5px;
	}
	[type='radio'] {
		appearance: none;
		outline: 0;
	}
	p {
		margin: 5px 10px 4px;
		color: var(--grey);
		font-size: 14px;
		line-height: 18px;
	}
	/* As far from the bottom as from the sides. */
	.problem {
		margin: 6px 10px;
		color: var(--red);
	}
	@media (hover: none) {
		.field,
		header {
			min-height: 42px;
		}
	}
</style>
