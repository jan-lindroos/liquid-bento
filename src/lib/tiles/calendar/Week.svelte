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
		font-weight: 600;
	}
	.hours {
		display: flex;
		flex-direction: column;
		margin-top: 7px;
		color: var(--grey);
		font-size: 11px;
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
	/* On a phone, or in a tile as narrow, all of them still fit. */
	@container (max-width: 440px) {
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
