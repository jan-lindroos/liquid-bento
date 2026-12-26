<script module lang="ts">
	// The list with one of it taken to another place.
	export function moved<T extends string | { id: string }>(all: T[], id: string, to: number) {
		const is = (one: T) => (typeof one === 'string' ? one : one.id) === id;
		return all.filter((one) => !is(one)).toSpliced(to, 0, all.find(is)!);
	}
</script>

<script lang="ts">
	import { tick } from 'svelte';
	import { track } from '../page/track';
	import Icon from './Icon.svelte';
	import { lasting } from './motion';

	// What a row of a list is moved by, with a pointer or the arrow keys. The list is all the rows
	// beside it that have one too, and it's only changed once the row is let go. In the heading
	// of a table it's the column that's moved, from side to side.
	let {
		what,
		onmove,
		onbusy,
		onpress
	}: {
		what: string;
		onmove: (to: number) => void;
		onbusy?: (on: boolean) => void;
		// When it's pressed and nothing's been moved by that.
		onpress?: () => void;
	} = $props();
	let grip: HTMLElement;
	let dragged = false;

	const rowOf = () => grip.closest<HTMLElement>('li, th, tr, .one')!;
	const rowsOf = (row: HTMLElement) =>
		([...row.parentElement!.children] as HTMLElement[]).filter((one) => one.querySelector('.grip'));
	// All that goes along with one: itself, or the cells of a column.
	const partsOf = (row: HTMLElement) =>
		row instanceof HTMLTableCellElement ? [...row.closest('table')!.rows].map(({ cells }) => cells[row.cellIndex]) : [row];
	const ways = {
		down: { start: 'top', end: 'bottom', at: 'clientY', scroll: 'scrollTop', whole: 'scrollHeight', seen: 'clientHeight', over: 'overflowY', inner: 'innerHeight' },
		across: { start: 'left', end: 'right', at: 'clientX', scroll: 'scrollLeft', whole: 'scrollWidth', seen: 'clientWidth', over: 'overflowX', inner: 'innerWidth' }
	} as const;
	const wayOf = (row: HTMLElement) => (row.matches('th') ? 'across' : 'down');

	async function step(event: KeyboardEvent) {
		const keys = { down: ['ArrowUp', 'ArrowDown'], across: ['ArrowLeft', 'ArrowRight'] }[wayOf(rowOf())];
		const by = { [keys[0]]: -1, [keys[1]]: 1 }[event.key];
		if (!by) return;
		event.preventDefault();
		const rows = rowsOf(rowOf());
		const to = rows.indexOf(rowOf()) + by;
		if (to < 0 || to >= rows.length) return;
		onmove(to);
		await tick();
		grip.focus();
	}

	function grab(event: PointerEvent) {
		if (event.button) return;
		// Nothing's selected, and what's being written in keeps the focus.
		event.preventDefault();
		dragged = false;
		grip.setPointerCapture(event.pointerId);
		const row = rowOf();
		const rows = rowsOf(row);
		const parts = rows.map(partsOf);
		const from = rows.indexOf(row);
		const { start, end, at, scroll, whole, seen, over: flow, inner } = ways[wayOf(row)];
		const go = (by: number) => (start === 'top' ? `0 ${by}px` : `${by}px 0`);
		const spots = rows.map((one) => one.getBoundingClientRect());
		const held = spots[from];
		// How far the others go to close up behind it.
		const room =
			from + 1 < rows.length ? spots[from + 1][start] - held[start] : from ? held[end] - spots[from - 1][end] : 0;

		let scroller = row.parentElement;
		while (scroller && !(scroller[whole] > scroller[seen] && /auto|scroll/.test(getComputedStyle(scroller)[flow])))
			scroller = scroller.parentElement;
		const scrolled = scroller ?? document.scrollingElement!;
		const was = scrolled[scroll];

		let last = event;
		let to = from;
		let on = false;
		function follow() {
			const far = last[at] - event[at] + scrolled[scroll] - was;
			const by = Math.min(Math.max(far, spots[0][start] - held[start]), spots.at(-1)![end] - held[end]);
			const passed = (spot: DOMRect, n: number) => {
				const middle = (spot[start] + spot[end]) / 2;
				return n > from ? held[end] + by > middle : n < from && held[start] + by < middle;
			};
			to = from + spots.reduce((sum, spot, n) => sum + (passed(spot, n) ? Math.sign(n - from) : 0), 0);
			parts.forEach((all, n) => {
				const translate = n === from ? go(by) : passed(spots[n], n) ? go(n > from ? -room : room) : '';
				for (const { style } of all) {
					if (n !== from) style.transition = 'translate 0.2s';
					style.translate = translate;
				}
			});
		}
		// Near the ends of what it's in, that goes along.
		const scrolling = setInterval(() => {
			if (!on) return;
			const box = scrolled.getBoundingClientRect();
			const over =
				Math.max(0, last[at] - Math.min(box[end], window[inner]) + 30) +
				Math.min(0, last[at] - Math.max(box[start], 0) - 30);
			if (over) scrolled[scroll] += Math.min(Math.max(over / 3, -10), 10);
			follow();
		}, 16);

		onbusy?.(true);
		const { signal, give } = track(
			(now) => {
				last = now;
				if (!now.buttons) return give();
				if (!on && Math.abs(now[at] - event[at]) < 4) return;
				on = dragged = true;
				for (const one of parts[from]) one.classList.add('moving');
				follow();
			},
			async (stay) => {
				clearInterval(scrolling);
				const left = row.getBoundingClientRect()[start];
				for (const one of parts.flat()) one.style.translate = one.style.transition = '';
				if (stay && to !== from && row.isConnected) onmove(to);
				onbusy?.(false);
				await tick();
				// From where it was let go to its place.
				const by = left - row.getBoundingClientRect()[start];
				const timing = { duration: lasting(200), easing: 'ease-out' };
				for (const one of parts[from])
					one.animate({ translate: [go(by), '0 0'] }, timing).onfinish = () => one.classList.remove('moving');
			}
		);
		// Only the move is given up, not what the list is in.
		addEventListener('keydown', (event) => event.key === 'Escape' && event.preventDefault(), { signal, capture: true });
	}
</script>

<button
	bind:this={grip}
	type="button"
	class="grip"
	aria-label="Move {what}, with the arrow keys"
	title="Drag to move"
	onpointerdown={grab}
	onkeydown={step}
	onclick={() => {
		if (!dragged) onpress?.();
		dragged = false;
	}}
>
	<Icon name="grip" />
</button>

<style>
	button {
		display: flex;
		align-items: center;
		justify-content: center;
		border-radius: 8px;
		outline-offset: -2px;
		color: var(--mark);
		cursor: grab;
		touch-action: none;
		transition: color 0.15s;
	}
	button:hover,
	:global(.moving) button {
		color: var(--grey);
	}
	:global(.moving) button {
		cursor: grabbing;
	}
	button :global(.icon) {
		width: 14px;
		height: 14px;
		animation: none;
	}
</style>
