<script lang="ts">
	import { same, spaced } from '../names';
	import Icon from './Icon.svelte';

	// Asks who somebody is, in a bubble beside what they've done. That's anchored as --name, or
	// it's at a place in what the bubble's in, as a share of that across and down.
	let {
		name,
		first = name,
		others,
		adds,
		renames,
		at,
		onname,
		onleave,
		onclose
	}: {
		// What they go by here already, if they do, and what's written in it to start with.
		name: string;
		first?: string;
		// What everyone who's in it already goes by.
		others: string[];
		// What comes of going on as somebody who is, and of going by another name.
		adds: string;
		renames?: (to: string) => string;
		at?: { x: number; y: number; up?: boolean };
		onname: (name: string, taken: boolean) => void;
		onleave: () => void;
		onclose: () => void;
	} = $props();

	let typed = $derived(first);
	const said = $derived(spaced(typed));
	const own = $derived(!!name && same(name, typed));
	const other = $derived(said && !own ? others.find((one) => same(one, typed)) : undefined);
	const id = $props.id();
</script>

<form
	class="name pop"
	class:within={at}
	class:up={at?.up}
	style={at && `--x: ${at.x}; --y: ${at.y}`}
	popover={at ? undefined : 'manual'}
	aria-label="Your name"
	{@attach (form) => {
		if (form.popover) form.showPopover();
	}}
	onsubmit={(event) => {
		event.preventDefault();
		if (said) onname(other ?? said, !!other);
	}}
>
	<!-- svelte-ignore a11y_autofocus -->
	<input
		name="name"
		aria-label="Your name"
		aria-describedby={id}
		placeholder="Your name"
		maxlength="100"
		autocomplete="given-name"
		bind:value={typed}
		onkeydown={({ key }) => key === 'Escape' && onclose()}
		autofocus
	/>
	<button class="bead" aria-label="Done" title="Done"><Icon name="tick" /></button>
	<button type="button" class="bead" aria-label="Never mind" title="Never mind" onclick={onclose}>
		<Icon name="close" />
	</button>
	<small {id} aria-live="polite">
		{#if other}
			<b>{other}’s already here.</b>
			{name ? 'Go on if that’s you.' : adds} Somebody else? Use another name.
		{:else if own}
			Everyone sees it. <button type="button" onclick={onleave}>Not you?</button>
		{:else if renames && said}
			{renames(said)}
		{:else}
			Everyone on this page sees it.
		{/if}
	</small>
</form>

<style>
	form {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 6px;
		width: 248px;
		border-radius: 26px;
		transform-origin: 30px 0;
		transition: 0.35s var(--spring);
		transition-property: opacity, scale;

		@starting-style {
			opacity: 0;
			scale: 0.6;
		}
	}
	form[popover] {
		position-anchor: --name;
		inset: calc(anchor(bottom) + 6px) auto auto calc(anchor(left) + 8px);
	}
	/* It stays in what it's in. */
	.within {
		position: absolute;
		z-index: 4;
		top: calc(var(--y) * 100% + 6px);
		left: clamp(0px, var(--x) * 100%, 100% - 216px);
		width: 216px;
	}
	.up {
		top: auto;
		bottom: calc((1 - var(--y)) * 100% + 6px);
		transform-origin: 30px 100%;
	}
	input {
		flex: 1;
		min-width: 0;
		height: 36px;
		padding: 0 14px;
		border-radius: 18px;
		background: var(--fill);
		font-size: 15px;
		user-select: text;
		-webkit-user-select: text;
	}
	small {
		flex-basis: 100%;
		margin: 0 14px 4px;
		color: var(--grey);
		font-size: 14px;
		line-height: 18px;
		overflow-wrap: anywhere;
	}
	small :is(b, button) {
		color: var(--ink);
		font-weight: 500;
	}
	small button {
		text-decoration: underline;
		text-underline-offset: 3px;
	}
	@media (hover: none) {
		input {
			font-size: 16px;
		}
	}
</style>
