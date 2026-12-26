<script lang="ts">
	import { untrack } from 'svelte';
	import { add, format, monday, month as later, today as now } from '../days';
	import Icon from './Icon.svelte';

	// A month to choose a day from, or with more than one the first and last of some, either by
	// pressing both or by dragging from one to the other.
	let {
		from = '',
		to = from,
		most = 1,
		onchoose
	}: { from?: string; to?: string; most?: number; onchoose: (from: string, to: string) => void } = $props();

	const today = now();
	let month = $state(untrack(() => from || today).slice(0, 7));
	// Always six weeks, so that nothing moves from one month to the next.
	const all = $derived(Array.from({ length: 42 }, (_, n) => add(monday(`${month}-01`), n)));

	let start = $state('');
	let over = $state('');
	let dragging = false;
	const span = $derived.by(() => {
		if (!start) return { from, to };
		const end = [add(start, 1 - most), over, add(start, most - 1)].sort()[1];
		return start < end ? { from: start, to: end } : { from: end, to: start };
	});
	function finish() {
		const { from, to } = span;
		start = '';
		onchoose(from, to);
	}
	function press(day: string) {
		over = day;
		if (start) return finish();
		start = day;
		if (most === 1) finish();
	}
</script>

<svelte:window
	onpointerup={() => {
		if (dragging && start && over !== start) finish();
		dragging = false;
	}}
/>

<div class="days">
	<header>
		<b>{format(`${month}-01`, { month: 'long', year: 'numeric' })}</b>
		<button type="button" class="bead" aria-label="The month before" onclick={() => (month = later(month, -1))}><Icon name="left" /></button>
		<button type="button" class="bead" aria-label="The month after" onclick={() => (month = later(month, 1))}><Icon name="right" /></button>
	</header>
	<div class="grid">
		{#each all.slice(0, 7) as day}<small>{format(day, { weekday: 'narrow' })}</small>{/each}
		{#each all as day (day)}
			{@const within = !!span.from && day >= span.from && day <= span.to}
			<button
				type="button"
				class:outside={!day.startsWith(month)}
				class:today={day === today}
				class:in={within}
				class:first={day === span.from}
				class:last={day === span.to}
				aria-pressed={within}
				aria-label={format(day, { weekday: 'long', day: 'numeric', month: 'long' })}
				onpointerdown={({ button, pointerType }) => {
					if (button || pointerType === 'touch') return;
					dragging = !start;
					press(day);
				}}
				onpointerenter={() => (over = day)}
				onclick={(event) => {
					// With a mouse it's been done.
					if (!event.detail || (event as MouseEvent as PointerEvent).pointerType === 'touch') press(day);
				}}><span>{Number(day.slice(8))}</span></button
			>
		{/each}
	</div>
</div>

<style>
	.days {
		font: 400 var(--small);
		font-variant-numeric: tabular-nums;
		user-select: none;
		-webkit-user-select: none;
	}
	header {
		display: flex;
		align-items: center;
		gap: 4px;
		min-height: 32px;
		padding: 0 3px 0 10px;
	}
	b {
		flex: 1;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(7, 1fr);
		row-gap: 1px;
	}
	small {
		padding: 4px 0;
		color: var(--grey);
		font: 400 var(--small);
		text-align: center;
	}
	.grid button {
		--tint: color-mix(in srgb, var(--blue) 14%, var(--bg));
		height: 30px;
		font-weight: 500;
	}
	/* The days between run into one another, and round off at the end of each week. */
	.in {
		background: var(--tint);
		color: var(--blue);
	}
	.first,
	.in:nth-child(7n + 1) {
		border-top-left-radius: 16px;
		border-bottom-left-radius: 16px;
	}
	.last,
	.in:nth-child(7n) {
		border-top-right-radius: 16px;
		border-bottom-right-radius: 16px;
	}
	span {
		display: grid;
		place-content: center;
		width: 30px;
		height: 30px;
		margin: auto;
		border-radius: 50%;
		transition: 0.3s var(--spring);
		transition-property: background, scale;
	}
	.outside:not(.in) {
		color: var(--mark);
	}
	.today:not(.in) {
		color: var(--blue);
	}
	:is(.first, .last) span {
		background: var(--blue);
		color: var(--bg);
	}
	/* The two ends are as far out as what's between them. */
	.first:not(.last) span {
		margin-left: 0;
	}
	.last:not(.first) span {
		margin-right: 0;
	}
	@media (hover: hover) {
		button:not(.in):hover span {
			background: var(--line);
		}
	}
	button:active span {
		scale: 0.92;
	}
	.grid button:focus-visible {
		outline: 0;
	}
	.grid button:focus-visible span {
		outline: 2px solid var(--blue);
		outline-offset: 1px;
	}
	/* The space between the weeks can be pressed too. */
	@media (hover: none) {
		.grid {
			row-gap: 6px;
		}
		.grid button {
			position: relative;
		}
		.grid button::after {
			content: '';
			position: absolute;
			inset: -3px 0;
		}
	}
</style>
