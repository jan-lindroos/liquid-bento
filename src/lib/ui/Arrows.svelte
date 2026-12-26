<script lang="ts">
	import Icon from './Icon.svelte';

	// Goes a step back or forward, from none to the last.
	let { at, last, onstep }: { at: number; last: number; onstep: (to: number) => void } = $props();
</script>

<div class="arrows">
	<button aria-label="Back" disabled={at === 0} onclick={() => onstep(at - 1)}><Icon name="left" /></button>
	<button aria-label="Forward" disabled={at === last} onclick={() => onstep(at + 1)}><Icon name="right" /></button>
</div>

<style>
	div {
		display: flex;
	}
	button {
		padding: 5px;
		border-radius: 99px;
		color: var(--grey);
		transition: 0.15s;
		transition-property: color, background;
	}
	button:disabled {
		color: var(--mark);
		cursor: default;
	}
	@media (hover: hover) {
		button:enabled:hover {
			background: var(--fill);
			color: var(--ink);
		}
	}
	@media (hover: none) {
		button {
			padding: 13px;
			margin: -8px 0;
		}
	}
</style>
