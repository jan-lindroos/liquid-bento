<script lang="ts">
	import { onMount, tick } from 'svelte';
	import { same, together } from '../../names';
	import { teller } from '../../send';
	import type { Poll, Shown, Vote } from '../../types';
	import Delete from '../../ui/Delete.svelte';
	import Icon from '../../ui/Icon.svelte';
	import { tick as mark } from '../../ui/marks';
	import { recall, remember } from '../../ui/memory';
	import Name from '../../ui/Name.svelte';
	import People from '../../ui/People.svelte';
	import { newId } from '../clean';
	import { most } from './poll';

	// A question, and some options that anyone chooses from by pressing them.
	let {
		page,
		tile,
		fixed,
		owner,
		writing,
		onwrite,
		onchange,
		onclose,
		onvotes
	}: {
		// The id of the page it's on.
		page: string;
		tile: Shown;
		fixed: boolean;
		owner: boolean;
		// Whether the question and the options are being written.
		writing: boolean;
		onwrite: () => void;
		onchange: (words: Partial<Poll>) => void;
		onclose: () => void;
		onvotes: (votes: Vote[]) => void;
	} = $props();
	const { question, options, many } = $derived(tile as Poll);
	const shown = $derived(options.filter(({ text }) => text.trim()));

	// The browser remembers the name that somebody goes by here, and the last they gave in any
	// poll, which is only suggested.
	let name = $state('');
	const key = $derived(`votes-${tile.id}`);
	function goBy(to: string) {
		name = to;
		remember(key, to);
		if (to) remember('name', to);
	}
	onMount(() => {
		name = recall(key);
	});

	// What's been chosen here and isn't in what everyone sees yet goes over that.
	const votes = $derived(tile.votes ?? []);
	const find = (called: string) => votes.find(({ name }) => same(name, called));
	const known = $derived(name ? find(name) : undefined);
	let picked = $state.raw<string[]>();
	const chosen = $derived((picked ?? known?.chosen ?? []).filter((id) => shown.some((one) => one.id === id)));
	const all = $derived.by(() => {
		const now = chosen.length ? [{ id: '', name, ...known, chosen }] : [];
		return known ? votes.flatMap((one) => (one === known ? now : [one])) : [...votes, ...now];
	});
	const whose = (id: string) => all.filter(({ chosen }) => chosen.includes(id));

	// A name is only asked for once something's been chosen, beside that.
	let naming = $state<string>();
	function press(id: string) {
		const others = many ? chosen.filter((one) => one !== id) : [];
		picked = chosen.includes(id) ? others : [...others, id];
		if (name) send();
		else naming = picked.length ? id : undefined;
	}
	function call(said: string, taken: boolean) {
		naming = undefined;
		if (name && !taken) return known ? send(said) : goBy(said);
		// Somebody who's already here goes on from what they had chosen.
		if (name) picked = undefined;
		else if (taken && many) picked = [...new Set([...find(said)!.chosen, ...chosen])];
		goBy(said);
		if (picked) send();
	}
	function forget() {
		naming = undefined;
		if (!name) picked = undefined;
	}

	const path = $derived(`/shared/votes?magic=${page}&tile=${tile.id}`);
	let problem = $state('');
	const tell = teller<Vote[]>((text) => (problem = text));
	// If it can't be sent, it's as it was before.
	async function send(to?: string) {
		const now = picked;
		await tell(path, { name: to ?? name, was: to && name, chosen }, (votes) => {
			onvotes(votes);
			if (to) goBy(to);
		});
		if (picked === now) picked = undefined;
	}
	// A page that's only for reading doesn't hear of what others do.
	$effect(() => {
		if (!fixed) return;
		const timer = setInterval(async () => {
			if (document.hidden || picked) return;
			const answer = await fetch(path).catch(() => undefined);
			if (answer?.ok && !picked) onvotes(await answer.json());
		}, 5000);
		return () => clearInterval(timer);
	});

	let list = $state<HTMLElement>();
	const alter = (id: string, text: string) =>
		onchange({ options: options.map((one) => (one.id === id ? { ...one, text } : one)) });
	async function add() {
		onchange({ options: [...options, { id: newId(), text: '' }] });
		await tick();
		list!.querySelector<HTMLElement>('.row:last-child textarea')!.focus();
	}
	// Enter goes to the next, which after the last is a new one.
	function down(event: KeyboardEvent, n: number) {
		if (event.key === 'Escape') onclose();
		if (event.key !== 'Enter' || event.isComposing) return;
		event.preventDefault();
		const next = list!.querySelectorAll('textarea')[n];
		if (next) next.focus();
		else if (options.at(-1)?.text.trim()) add();
	}
</script>

{#snippet box(label: string, hint: string, value: string, n: number, onwrite: (text: string) => void)}
	<textarea
		rows="1"
		maxlength={most}
		aria-label={label}
		placeholder={hint}
		{value}
		oninput={({ currentTarget }) => onwrite(currentTarget.value.replace(/\s*\n\s*/g, ' '))}
		onkeydown={(event) => down(event, n)}
	></textarea>
{/snippet}

<svelte:window
	onclick={({ target }) => naming && !(target as Element).closest?.('.option, .as, [popover]') && forget()}
/>

<section
	{@attach (section) => {
		// Each way of seeing it starts at its top.
		void writing;
		section.scrollTop = 0;
	}}
>
	<header>
		{#if writing}
			<h2>{@render box('Question', 'Ask something', question, 0, (question) => onchange({ question }))}</h2>
		{:else}
			<h2 class:blank={!question.trim()}>{question.trim() || 'New poll'}</h2>
		{/if}
	</header>
	<div class="options">
		{#if writing}
			<ul bind:this={list}>
				{#each options as { id, text }, n (id)}
					<li class="row">
						<i class="ring"></i>
						{@render box(`Option ${n + 1}`, `Option ${n + 1}`, text, n + 1, (text) => alter(id, text))}
						<Delete
							what={text || `option ${n + 1}`}
							ondelete={() => onchange({ options: options.filter((one) => one.id !== id) })}
						/>
					</li>
				{/each}
			</ul>
			<button class="new" onclick={add}><Icon name="add" />New option</button>
			<label class="many">
				Several can be chosen
				<input
					type="checkbox"
					role="switch"
					checked={many === true}
					onchange={({ currentTarget }) => onchange({ many: currentTarget.checked || undefined })}
				/>
			</label>
			{#if owner}
				{#each votes as { id, name } (id)}
					<div class="voter">
						<People names={[name]} />
						<span>{name}</span>
						<Delete what="{name}’s vote" ondelete={() => fetch(`${path}&person=${id}`, { method: 'DELETE' })} />
					</div>
				{/each}
			{/if}
		{:else}
			{#each shown as { id, text } (id)}
				{@const people = whose(id)}
				{@const called = people.flatMap(({ name }) => name || [])}
				<button
					class="row option"
					class:asked={naming === id}
					style:--share={people.length / (all.length || 1)}
					aria-pressed={chosen.includes(id)}
					aria-label="{text}, {people.length} {people.length === 1 ? 'vote' : 'votes'}"
					title={called.length ? together(called) : undefined}
					onclick={() => press(id)}
				>
					<i class="ring">{@html mark}</i>
					<span>{text}</span>
					{#if people.length}
						<span class="people"><People names={called.slice(0, 4)} /></span>
						<b>{people.length}</b>
					{/if}
				</button>
			{:else}
				{#if !fixed}<button class="new" onclick={onwrite}><Icon name="add" />Write the options</button>{/if}
			{/each}
			{#if problem}
				<p class="problem" role="alert">{problem}</p>
			{:else if shown.length && (many || name)}
				<p>
					{#if many}<span>Choose any you like</span>{/if}
					{#if name}
						<button class="as" class:asked={naming === ''} onclick={() => (naming === '' ? forget() : (naming = ''))}>
							You’re {known?.name ?? name}
						</button>
					{/if}
				</p>
			{/if}
		{/if}
	</div>
	{#if naming !== undefined && !writing}
		<Name
			name={known?.name ?? name}
			first={name ? (known?.name ?? name) : recall('name')}
			others={votes.map(({ name }) => name)}
			adds={many ? 'This adds to their votes.' : 'This moves their vote.'}
			renames={(to) => `This changes ${known?.name ?? name} to ${to}.`}
			onname={call}
			onleave={() => {
				naming = undefined;
				goBy('');
			}}
			onclose={forget}
		/>
	{/if}
</section>

<style>
	section {
		--gutter: 26px;
		container: poll / inline-size;
		anchor-scope: --name;
		height: 100%;
		overflow: auto;
		scrollbar-width: none;
		/* What scrolls fades out at its ends, before it meets the round corners. */
		mask: linear-gradient(transparent, #000 16px calc(100% - 22px), transparent);
	}
	/* Level with a note's. */
	header {
		padding: 23.5px var(--gutter) 7.5px;
	}
	h2 {
		overflow-wrap: anywhere;
		text-wrap: pretty;
	}
	.blank {
		color: var(--grey);
	}
	textarea {
		display: block;
		flex: 1;
		width: 100%;
		min-width: 0;
		field-sizing: content;
		resize: none;
		overflow: hidden;
		overflow-wrap: anywhere;
		outline: 0;
	}
	/* Their text is under the question's. */
	.options {
		padding: 6px calc(var(--gutter) - 12px) 22px;
	}
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.row {
		position: relative;
		display: flex;
		align-items: center;
		gap: 10px;
		box-sizing: border-box;
		width: 100%;
		min-height: 42px;
		margin-bottom: 6px;
		padding: 9px 14px 9px 12px;
		border-radius: 21px;
		background: var(--fill);
		text-align: left;
		overflow: clip;
	}
	.row > span:not(.people) {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.row:has(textarea:focus) {
		box-shadow: inset 0 0 0 2px var(--line);
	}
	.option {
		isolation: isolate;
		transition: scale 0.35s var(--spring);
	}
	.option:active {
		scale: 0.98;
	}
	.option:focus-visible {
		outline-offset: -2px;
	}
	/* How many of those who've voted chose it, as a drop that runs along behind it. */
	.option::before {
		content: '';
		position: absolute;
		z-index: -1;
		inset: 0 auto 0 0;
		width: calc(var(--share) * 100%);
		border-radius: inherit;
		background: color-mix(in srgb, var(--blue) 12%, var(--bg));
		transition:
			width 0.6s var(--spring),
			background 0.25s;
	}
	.option[aria-pressed='true']::before {
		background: color-mix(in srgb, var(--blue) 26%, var(--bg));
	}
	.asked {
		anchor-name: --name;
	}

	/* As a to-do's, in blue. */
	.ring {
		flex: none;
		align-self: start;
		box-sizing: border-box;
		width: 20px;
		height: 20px;
		margin: 2px 0;
		border-radius: 50%;
		background: var(--bg);
		box-shadow: inset 0 0 0 1.5px var(--mark);
		transition: box-shadow 0.22s ease-out;
	}
	.ring :global(svg) {
		display: block;
		fill: none;
		stroke: #fff;
		stroke-width: 2;
		stroke-linecap: round;
		stroke-linejoin: round;
		stroke-dasharray: 1 2;
		stroke-dashoffset: 1.2;
		transition: stroke-dashoffset 0.15s;
	}
	[aria-pressed='true'] .ring {
		box-shadow: inset 0 0 0 12px var(--blue);
		animation: pop 0.4s;
	}
	[aria-pressed='true'] .ring :global(svg) {
		stroke-dashoffset: 0;
		transition: stroke-dashoffset 0.25s 0.16s ease-out;
	}
	.people {
		--round: 20px;
		flex: none;
		display: flex;
	}
	b {
		min-width: 1ch;
		color: var(--grey);
		font-size: 14px;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
		text-align: right;
	}
	[aria-pressed='true'] b {
		color: var(--blue);
	}

	.new,
	.many,
	.voter {
		display: flex;
		align-items: center;
		gap: 10px;
		box-sizing: border-box;
		width: 100%;
		min-height: 38px;
		padding: 0 12px;
	}
	.new {
		gap: 13px;
		padding-left: 15px;
	}
	.many {
		justify-content: space-between;
	}
	.voter {
		--round: 20px;
	}
	.voter > span {
		flex: 1;
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	p {
		display: flex;
		flex-wrap: wrap;
		gap: 0 12px;
		justify-content: space-between;
		margin: 8px 12px 0;
		color: var(--grey);
		font-size: 14px;
		line-height: 18px;
		overflow-wrap: anywhere;
	}
	.problem {
		color: var(--red);
	}
	.as {
		position: relative;
		text-align: left;
	}
	.as::after {
		content: '';
		position: absolute;
		inset: -10px;
	}
	@media (hover: hover) {
		.option:hover:not([aria-pressed='true']) .ring {
			box-shadow: inset 0 0 0 1.5px var(--blue);
		}
		:is(.new, .as):hover {
			color: var(--ink);
		}
	}
	@media (hover: none) {
		.row {
			min-height: 46px;
			padding-block: 11px;
			border-radius: 23px;
		}
		.new,
		.many,
		.voter {
			min-height: 44px;
		}
		textarea {
			font-size: 16px;
		}
	}
	/* In a small one there's only room for the number. */
	@container poll (max-width: 260px) {
		header,
		.options {
			--gutter: 20px;
		}
		.people {
			display: none;
		}
	}
</style>
