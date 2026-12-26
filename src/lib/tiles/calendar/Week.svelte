<script lang="ts">
	import type { Snippet } from 'svelte';
	import { format } from '../../days';

	// Some days side by side, with the hours between two of them down the side.
	let { days, first, last, children }: { days: string[]; first: number; last: number; children: Snippet } = $props();
</script>

<div class="days" style:--days={days.length} style:--hours={last - first}>
	<div class="weekday"></div>
	{#each days as day}
		<div class="weekday"><b>{Number(day.slice(8))}</b> {format(day, { weekday: 'short' })}</div>
	{/each}
	<div class="hours">
		{#each { length: last - first + 1 }, n}
			<div>{String(first + n).padStart(2, '0')}<span>:00</span></div>
		{/each}
	</div>
	<div class="lines"></div>
	{@render children()}
</div>

<style>
	/* Each day has the space to the next one within it. */
	.days {
		display: grid;
		grid-template: auto minmax(var(--least, auto), 1fr) / 46px repeat(var(--days), minmax(0, 1fr));
		padding: 0 calc(var(--gutter) - var(--between)) 0 var(--gutter);
	}
	.weekday {
		padding-bottom: 10px;
		color: var(--grey);
		white-space: nowrap;
	}
	b {
		color: var(--ink);
	}
	.hours {
		display: flex;
		flex-direction: column;
		margin-top: 7px;
		color: var(--grey);
	}
	/* Each hour is written level with its line. */
	.hours div {
		flex: 1;
		min-height: var(--hour, auto);
		line-height: 1px;
	}
	.hours div:last-child {
		flex: none;
		min-height: 0;
		height: 0;
	}
	.lines {
		grid-area: 2 / 2 / auto / -1;
		margin: 7px var(--between) 0 0;
		box-shadow: 0 1px var(--line);
		background: linear-gradient(var(--line) 1px, transparent 1px) 0 0 / 100% calc(100% / var(--hours));
	}
	/* On a phone, or in a tile as narrow, all of them still fit. */
	@container (max-width: 470px) {
		.days {
			grid-template-columns: 24px repeat(var(--days), minmax(0, 1fr));
		}
		span {
			display: none;
		}
		b {
			display: block;
		}
	}
</style>
