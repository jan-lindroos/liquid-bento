<script lang="ts">
	import Icon from './Icon.svelte';

	// Pressed once it opens out to ask, and only pressed again does it delete. It closes when
	// something else is pressed, or soon after the pointer has left it.
	let { what, ondelete }: { what: string; ondelete: () => void } = $props();
	let sure = $state(false);
	let button: HTMLElement;
	let wait: ReturnType<typeof setTimeout> | undefined;
</script>

<svelte:window
	onpointerdown={({ target }) => !button.contains(target as Node) && (sure = false)}
	onkeydown={({ key }) => key === 'Escape' && (sure = false)}
/>
<button
	bind:this={button}
	class="bead delete"
	class:sure
	title={sure ? undefined : 'Delete'}
	aria-label="Delete {what}{sure ? ', for good' : ''}"
	onblur={() => (sure = false)}
	onpointerenter={() => clearTimeout(wait)}
	onpointerleave={() => (wait = setTimeout(() => (sure = false), 600))}
	onclick={({ detail }) => {
		if (!sure) sure = true;
		// The second half of a double click isn't an answer.
		else if (detail < 2) ondelete();
	}}
>
	<Icon name="close" /><span><b>Delete?</b></span>
</button>

<style>
	button:is(:hover, .sure) {
		background: var(--blush);
		color: var(--red);
	}
	/* The cross turns away as the word pushes the sides apart. */
	.sure {
		padding: 0 10px;
		animation: pop 0.45s;
	}
	.sure :global(.icon) {
		width: 0;
		opacity: 0;
		rotate: 90deg;
	}
	span {
		display: grid;
		grid-template-columns: 0fr;
		transition: inherit;
	}
	.sure span {
		grid-template-columns: 1fr;
	}
	b {
		min-width: 0;
		overflow: hidden;
		font-size: 14px;
		font-weight: 500;
		line-height: 18px;
		white-space: nowrap;
	}
</style>
