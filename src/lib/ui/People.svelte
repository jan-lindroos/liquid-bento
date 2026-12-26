<script lang="ts">
	import { hue, paint } from './colours';

	// Each is a round of their own colour with their initial, over the one before. Those who are
	// away fade.
	let { names, away = [] }: { names: string[]; away?: string[] } = $props();
</script>

{#each names as name}<i class:away={away.includes(name)} style={paint(hue(name))}>{[...name][0]}</i>{/each}

<style>
	i {
		--mixed: color-mix(in oklab, var(--from), var(--to));
		display: inline-grid;
		place-content: center;
		width: var(--round, 15px);
		height: var(--round, 15px);
		border-radius: 50%;
		background: color-mix(in oklab, var(--mixed) 50%, var(--bg));
		box-shadow: 0 0 0 1.5px var(--bg);
		color: oklch(from var(--mixed) 0.36 c h);
		font-size: calc(0.6 * var(--round, 15px));
		font-style: normal;
		font-weight: 500;
		line-height: var(--round, 15px);
		vertical-align: 1px;
		transition: opacity 0.2s;
	}
	.away {
		opacity: 0.3;
	}
	i + i {
		margin-left: -3px;
	}
	i:first-child {
		margin-left: 1.5px;
	}
</style>
